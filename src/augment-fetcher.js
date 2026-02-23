// Fetches ARAM Mayhem augment data from arammayhem.com and caches per champion.
// Returns top augments per tier (Prismatic, Gold, Silver) with grades and appearance rates.

const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const isPackaged = app && app.isPackaged;
const DATA_DIR = isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(__dirname, '..', 'data');
const AUGMENTS_CACHE = path.join(DATA_DIR, 'augments-cache.json');

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

class AugmentFetcher {
    constructor(dataDragon) {
        this.dataDragon = dataDragon;
        this.cache = {};          // championId -> { augments, timestamp }
        this.fetchQueue = {};     // championId -> Promise (dedup concurrent requests)
        this.loadCache();
    }

    loadCache() {
        try {
            if (fs.existsSync(AUGMENTS_CACHE)) {
                this.cache = JSON.parse(fs.readFileSync(AUGMENTS_CACHE, 'utf-8'));
            }
        } catch (e) {
            this.cache = {};
        }
    }

    saveCache() {
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(AUGMENTS_CACHE, JSON.stringify(this.cache, null, 2));
        } catch (e) {
            console.error('Failed to save augments cache:', e.message);
        }
    }

    getSlug(championStringId) {
        // arammayhem.com uses lowercase DataDragon champion IDs
        return championStringId.toLowerCase();
    }

    parseAugments(html) {
        // Each augment card: border-rarity-{tier}/60, name in text-rarity-{tier}, appearance rate
        const cardRegex = /border-rarity-(\w+)\/60.*?font-medium truncate text-rarity-\w+">\s*([^<]+?)\s*<\/span>.*?Appearance rate:.*?<span[^>]*>([\d.]+)%<\/span>/gs;

        const augments = { prismatic: [], gold: [], silver: [] };
        let match;

        while ((match = cardRegex.exec(html)) !== null) {
            const tier = match[1].toLowerCase();   // prismatic, gold, silver
            const name = match[2].trim().replace(/&#39;/g, "'").replace(/&amp;/g, '&');
            const appearanceRate = parseFloat(match[3]);

            if (augments[tier]) {
                // Grade by appearance rate within tier
                let grade;
                if (appearanceRate >= 12) grade = 'S';
                else if (appearanceRate >= 8) grade = 'A';
                else if (appearanceRate >= 5) grade = 'B';
                else grade = 'C';
                augments[tier].push({ name, grade, appearanceRate });
            }
        }

        return augments;
    }

    async fetchFromSite(championStringId) {
        const slug = this.getSlug(championStringId);
        const url = `https://arammayhem.com/champions/${slug}`;

        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            timeout: 10000,
            follow: 5,
        });

        if (!res.ok) throw new Error(`arammayhem returned ${res.status} for ${slug}`);

        const html = await res.text();
        const augments = this.parseAugments(html);

        const total = augments.prismatic.length + augments.gold.length + augments.silver.length;
        if (total === 0) throw new Error(`No augments found for ${slug}`);

        return augments;
    }

    async getAugments(championKey) {
        const champ = this.dataDragon.getChampion(championKey);
        if (!champ) return { prismatic: [], gold: [], silver: [] };

        const champId = champ.id; // e.g. "Ahri"

        // Check cache
        const cached = this.cache[champId];
        if (cached && (Date.now() - cached.timestamp) < CACHE_TTL && cached.augments) {
            return cached.augments;
        }

        // Deduplicate concurrent requests
        if (!this.fetchQueue[champId]) {
            this.fetchQueue[champId] = this.doFetch(champId);
        }

        try {
            return await this.fetchQueue[champId];
        } finally {
            delete this.fetchQueue[champId];
        }
    }

    async doFetch(champId) {
        try {
            const augments = await this.fetchFromSite(champId);

            this.cache[champId] = { augments, timestamp: Date.now() };
            this.saveCache();

            const total = augments.prismatic.length + augments.gold.length + augments.silver.length;
            console.log(`Fetched ${total} augments for ${champId} from arammayhem.com`);
            return augments;
        } catch (e) {
            console.error(`Augment fetch failed for ${champId}: ${e.message}`);
            return { prismatic: [], gold: [], silver: [] };
        }
    }
}

module.exports = { AugmentFetcher };
