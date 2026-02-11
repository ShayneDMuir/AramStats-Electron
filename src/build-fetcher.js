// Fetches real ARAM builds from op.gg and caches them per champion.
// Falls back to hardcoded build templates on failure.

const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const APP_DIR = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');
const DATA_DIR = path.join(APP_DIR, 'data');
const BUILDS_CACHE = path.join(DATA_DIR, 'builds-cache.json');

const BOOTS = new Set(['3006','3009','3020','3047','3111','3117','3158']);
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

// op.gg uses lowercase champion IDs, but some need special mapping
const OPGG_NAME_OVERRIDES = {
    'MonkeyKing': 'wukong',
};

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

    async fetchFromOpgg(championStringId) {
        const slug = this.getOpggSlug(championStringId);
        const url = `https://www.op.gg/modes/aram/${slug}/build`;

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

        // Parse table rows - each <tr> contains items + pick rate + win rate
        const rows = html.match(/<tr class="te.*?<\/tr>/gs) || [];
        if (rows.length === 0) throw new Error(`No build rows found for ${slug}`);

        const builds = [];
        for (const row of rows) {
            const items = [...row.matchAll(/item\/(\d{4,5})\.png/g)].map(m => m[1]);
            // Core builds have exactly 3 items
            if (items.length !== 3) continue;

            const pcts = [...row.matchAll(/([\d.]+)<!-- -->%/g)].map(m => parseFloat(m[1]));
            const pickRate = pcts[0] || 0;
            const winRate = pcts[1] || 0;

            builds.push({ items, pickRate, winRate });
            if (builds.length >= 5) break;
        }

        if (builds.length === 0) throw new Error(`No core builds found for ${slug}`);
        return builds;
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

        // Check cache (invalidate old format entries that stored arrays of arrays)
        const cached = this.cache[champId];
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL && cached.builds
            && cached.builds[0] && typeof cached.builds[0] === 'object' && !Array.isArray(cached.builds[0])) {
            return this.formatResult(cached.builds, champId);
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
            const rawBuilds = await this.fetchFromOpgg(champId);
            if (rawBuilds.length === 0) throw new Error('No builds parsed');

            // Cache builds with pick/win rates
            this.cache[champId] = { builds: rawBuilds, timestamp: Date.now() };
            this.saveCache();

            console.log(`Fetched ${rawBuilds.length} builds for ${champId} from op.gg`);
            return this.formatResult(rawBuilds, champId);
        } catch (e) {
            console.error(`op.gg fetch failed for ${champId}: ${e.message}, using fallback`);
            // Find champion key number for fallback
            const champMap = this.dataDragon.getChampionMap();
            const key = Object.keys(champMap).find(k => champMap[k].id === champId);
            return this.fallbackGetBuild(key ? parseInt(key) : 0, this.dataDragon);
        }
    }

    formatResult(rawBuilds, champId) {
        const builds = rawBuilds.map((build, idx) => ({
            buildName: `Build ${idx + 1}`,
            items: this.resolveItemIds(build.items),
            pickRate: build.pickRate || 0,
            winRate: build.winRate || 0,
        }));

        // Get skill order from hardcoded data (op.gg doesn't easily expose this)
        const { getBuilds } = require('./aram-builds');
        const hardcoded = getBuilds(champId, this.dataDragon);

        return {
            builds,
            skillOrder: hardcoded.skillOrder,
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
