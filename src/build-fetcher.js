// Fetches real ARAM builds from op.gg and caches them per champion.
// Falls back to hardcoded build templates on failure.

const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

// Use userData for packaged app (writable), local data folder for dev
const isPackaged = app && app.isPackaged;
const DATA_DIR = isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(__dirname, '..', 'data');
const BUILDS_CACHE = path.join(DATA_DIR, 'builds-cache.json');

const BOOTS = new Set(['3006','3009','3020','3047','3111','3117','3158']);
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

// op.gg uses lowercase Data Dragon champion IDs (e.g. MonkeyKing -> monkeyking); add exceptions here
const OPGG_NAME_OVERRIDES = {};

class BuildFetcher {
    constructor(dataDragon, fallbackGetBuild) {
        this.dataDragon = dataDragon;
        this.fallbackGetBuild = fallbackGetBuild; // getBuildByChampionKey from aram-builds.js
        this.cache = {};          // championId -> { builds, timestamp }
        this.completedItems = new Set();
        this.fetchQueue = {};     // championId -> Promise (dedup concurrent requests)
        this.loadCache();
        this.buildCompletedItemSet();
    }

    buildCompletedItemSet() {
        const items = this.dataDragon.getItemMap();
        this.completedItems.clear();
        for (const [id, item] of Object.entries(items)) {
            if (item.gold >= 2500 && !BOOTS.has(id)) {
                this.completedItems.add(id);
            }
        }
    }

    loadCache() {
        try {
            if (fs.existsSync(BUILDS_CACHE)) {
                this.cache = JSON.parse(fs.readFileSync(BUILDS_CACHE, 'utf-8'));
            }
        } catch (e) {
            this.cache = {};
        }
    }

    saveCache() {
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(BUILDS_CACHE, JSON.stringify(this.cache, null, 2));
        } catch (e) {
            console.error('Failed to save builds cache:', e.message);
        }
    }

    getOpggSlug(championStringId) {
        if (OPGG_NAME_OVERRIDES[championStringId]) {
            return OPGG_NAME_OVERRIDES[championStringId];
        }
        return championStringId.toLowerCase();
    }

    parseSection(html, captionName) {
        const regex = new RegExp(`<caption>${captionName}<\\/caption>(.*?)<\\/table>`, 's');
        const match = html.match(regex);
        if (!match) return [];

        const section = match[1];
        const rows = section.match(/<tr class="text-xs">(.*?)<\/tr>/gs) || [];
        const results = [];

        for (const row of rows) {
            const items = [...row.matchAll(/item\/(\d{4,6})\.png/g)].map(m => m[1]);
            if (items.length === 0) continue;

            const pcts = [...row.matchAll(/([\d.]+)(?:<!-- -->)?%/g)].map(m => parseFloat(m[1]));
            const pickRate = pcts[0] || 0;
            const winRate = pcts[1] || 0;

            results.push({ items, pickRate, winRate });
        }

        return results;
    }

    // Most popular skill order: { first3: 'Q W E', maxOrder: 'Q > E > W' }, or null if not found
    parseSkillOrder(html) {
        const match = html.match(/<caption>SkillOrder Table<\/caption>(.*?)<\/table>/s);
        if (!match) return null;

        // First data row is the most picked order (header row has no <td>)
        const row = (match[1].match(/<tr[^>]*>(?:(?!<\/tr>).)*<td.*?<\/tr>/s) || [])[0];
        if (!row) return null;

        // Skill icons carry an absolutely positioned key label; the level-by-level sequence uses plain labels
        const maxOrder = [...row.matchAll(/<strong[^>]*class="absolute[^"]*"[^>]*>([QWE])<\/strong>/g)].map(m => m[1]);
        const levels = [...row.matchAll(/<strong[^>]*class="inline-flex[^"]*"[^>]*>([QWER])<\/strong>/g)].map(m => m[1]);

        if (maxOrder.length !== 3 || levels.length < 3) return null;
        return { first3: levels.slice(0, 3).join(' '), maxOrder: maxOrder.join(' > ') };
    }

    async fetchFromOpgg(championStringId) {
        const slug = this.getOpggSlug(championStringId);
        const url = `https://op.gg/lol/modes/aram/${slug}/build`;

        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            timeout: 10000,
        });

        if (!res.ok) throw new Error(`op.gg returned ${res.status} for ${slug}`);

        const html = await res.text();

        const starters = this.parseSection(html, 'Items Table');
        const boots = this.parseSection(html, 'Boots Table');
        const builds = this.parseSection(html, 'Builds Table').slice(0, 5);

        const skillOrder = this.parseSkillOrder(html);

        if (builds.length === 0) throw new Error(`No core builds found for ${slug}`);
        return { builds, starters, boots, skillOrder };
    }

    resolveItemIds(itemIds) {
        return itemIds.map(id => {
            const item = this.dataDragon.getItem(id);
            return item
                ? { id, name: item.name, icon: item.icon }
                : { id, name: 'Unknown', icon: '' };
        });
    }

    async getBuild(championKey) {
        const champ = this.dataDragon.getChampion(championKey);
        if (!champ) return this.fallbackGetBuild(championKey, this.dataDragon);

        const champId = champ.id; // e.g. "Ahri"

        // Check cache
        const cached = this.cache[champId];
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL && cached.builds
            && cached.builds[0] && typeof cached.builds[0] === 'object' && !Array.isArray(cached.builds[0])) {
            return this.formatResult(cached, champId);
        }

        // Deduplicate concurrent requests for same champion
        if (!this.fetchQueue[champId]) {
            this.fetchQueue[champId] = this.doFetch(champId);
        }

        try {
            const result = await this.fetchQueue[champId];
            return result;
        } finally {
            delete this.fetchQueue[champId];
        }
    }

    async doFetch(champId) {
        try {
            const result = await this.fetchFromOpgg(champId);
            if (result.builds.length === 0) throw new Error('No builds parsed');

            // Cache all data
            this.cache[champId] = { ...result, timestamp: Date.now() };
            this.saveCache();

            console.log(`Fetched ${result.builds.length} builds for ${champId} from op.gg`);
            return this.formatResult(result, champId);
        } catch (e) {
            console.error(`op.gg fetch failed for ${champId}: ${e.message}, using fallback`);
            // Find champion key number for fallback
            const champMap = this.dataDragon.getChampionMap();
            const key = Object.keys(champMap).find(k => champMap[k].id === champId);
            return this.fallbackGetBuild(key ? parseInt(key) : 0, this.dataDragon);
        }
    }

    deduplicateBuilds(builds) {
        const unique = [];
        for (const build of builds) {
            const ids = build.items.map(i => i.id);
            const tooSimilar = unique.some(kept => {
                const keptSet = new Set(kept.items.map(i => i.id));
                const overlap = ids.filter(id => keptSet.has(id)).length;
                return overlap / ids.length >= 2 / 3;
            });
            if (!tooSimilar) unique.push(build);
        }
        return unique;
    }

    formatResult(rawData, champId) {
        // Support both old cache format (array) and new format (object with builds/starters/boots)
        const rawBuilds = Array.isArray(rawData) ? rawData : (rawData.builds || []);
        const rawStarters = Array.isArray(rawData) ? [] : (rawData.starters || []);
        const rawBoots = Array.isArray(rawData) ? [] : (rawData.boots || []);

        const builds = this.deduplicateBuilds(rawBuilds.map((build, idx) => ({
            buildName: `Build ${idx + 1}`,
            items: this.resolveItemIds(build.items),
            pickRate: build.pickRate || 0,
            winRate: build.winRate || 0,
        })));

        const starters = rawStarters.map(s => ({
            items: this.resolveItemIds(s.items),
            pickRate: s.pickRate || 0,
            winRate: s.winRate || 0,
        }));

        const bootsList = rawBoots.map(b => ({
            items: this.resolveItemIds(b.items),
            pickRate: b.pickRate || 0,
            winRate: b.winRate || 0,
        }));

        // Prefer op.gg's most popular skill order; fall back to hardcoded data (e.g. old caches)
        const { getBuilds, getRotation } = require('./aram-builds');
        const skillOrder = (!Array.isArray(rawData) && rawData.skillOrder)
            || getBuilds(champId, this.dataDragon).skillOrder;

        return {
            builds,
            starters,
            boots: bootsList,
            skillOrder,
            rotation: getRotation(champId, skillOrder.maxOrder),
        };
    }

    // Prefetch builds for a list of champion keys (e.g. during champ select)
    async prefetch(championKeys) {
        const promises = championKeys
            .filter(key => key > 0)
            .map(key => this.getBuild(key).catch(() => {}));
        await Promise.all(promises);
    }
}

module.exports = { BuildFetcher };
