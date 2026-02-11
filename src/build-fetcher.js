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

        // Extract all item IDs from image URLs
        const itemPattern = /item\/(\d{4,5})\.png/g;
        const allItems = [];
        let match;
        while ((match = itemPattern.exec(html)) !== null) {
            allItems.push(match[1]);
        }

        if (allItems.length === 0) throw new Error(`No items found for ${slug}`);

        // Items appear duplicated (SSR + hydration), take first half
        const items = allItems.slice(0, Math.ceil(allItems.length / 2));

        // Filter to completed items only (gold >= 2500, not boots)
        const coreItems = items.filter(id => this.completedItems.has(id));

        // Group into builds of 3, deduplicating within each build and across builds
        const builds = [];
        const seenBuilds = new Set();
        let i = 0;
        while (i < coreItems.length && builds.length < 3) {
            const build = [];
            const seen = new Set();
            while (build.length < 3 && i < coreItems.length) {
                if (!seen.has(coreItems[i])) {
                    seen.add(coreItems[i]);
                    build.push(coreItems[i]);
                }
                i++;
            }
            if (build.length === 3) {
                // Deduplicate identical builds (same items regardless of order)
                const buildKey = [...build].sort().join(',');
                if (!seenBuilds.has(buildKey)) {
                    seenBuilds.add(buildKey);
                    builds.push(build);
                }
            }
        }

        return builds; // array of arrays of item IDs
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
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL && cached.builds) {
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

            // Cache raw item IDs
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
        const builds = rawBuilds.map((itemIds, idx) => ({
            buildName: `Build ${idx + 1}`,
            items: this.resolveItemIds(itemIds),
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
