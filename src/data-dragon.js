const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

// Use userData for packaged app (writable), local data folder for dev
const isPackaged = app && app.isPackaged;
const DATA_DIR = isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(__dirname, '..', 'data');
const CACHE_FILE = path.join(DATA_DIR, 'champions.json');
const ITEMS_CACHE = path.join(DATA_DIR, 'items.json');
const CACHE_TTL = 24 * 60 * 60 * 1000;

function readJson(file) {
    try {
        return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) : null;
    } catch {
        return null;
    }
}

class DataDragon {
    constructor() {
        this.version = null;
        this.champions = {}; // id (number) -> { id, name, key, icon, tags }
        this.items = {};     // id (string) -> { name, icon }
    }

    async init() {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        const cached = readJson(CACHE_FILE);
        const fresh = cached && Date.now() - (cached.timestamp || 0) < CACHE_TTL;

        if (fresh) {
            this.version = cached.version;
            this.champions = cached.champions;
        } else {
            try {
                await this.fetchChampions();
            } catch (e) {
                // Offline or Data Dragon down: fall back to a stale cache rather than failing startup
                if (!cached) throw e;
                console.warn(`Data Dragon unreachable (${e.message}); using cached champions from ${cached.version}`);
                this.version = cached.version;
                this.champions = cached.champions;
            }
        }

        try {
            await this.fetchItems();
        } catch (e) {
            console.warn(`Item data unavailable: ${e.message}`);
        }
    }

    async fetchChampions() {
        const versionsRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
        if (!versionsRes.ok) throw new Error(`Data Dragon versions ${versionsRes.status}`);
        const versions = await versionsRes.json();
        const version = versions[0];

        const champRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`);
        if (!champRes.ok) throw new Error(`Data Dragon champions ${champRes.status}`);
        const champData = await champRes.json();

        const champions = {};
        for (const [key, champ] of Object.entries(champData.data)) {
            champions[champ.key] = {
                id: key,
                name: champ.name,
                key: parseInt(champ.key),
                icon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${key}.png`,
                tags: champ.tags
            };
        }

        this.version = version;
        this.champions = champions;
        fs.writeFileSync(CACHE_FILE, JSON.stringify({
            version,
            champions,
            timestamp: Date.now()
        }, null, 2));
    }

    async fetchItems() {
        const cached = readJson(ITEMS_CACHE);
        // Reuse the item cache only if it is recent and from the same patch as the champion data
        if (cached && cached.version === this.version && Date.now() - (cached.timestamp || 0) < CACHE_TTL) {
            this.items = cached.items;
            return;
        }

        try {
            const itemRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${this.version}/data/en_US/item.json`);
            if (!itemRes.ok) throw new Error(`Data Dragon items ${itemRes.status}`);
            const itemData = await itemRes.json();

            this.items = {};
            for (const [id, item] of Object.entries(itemData.data)) {
                this.items[id] = {
                    name: item.name,
                    icon: `https://ddragon.leagueoflegends.com/cdn/${this.version}/img/item/${id}.png`,
                    gold: item.gold ? item.gold.total : 0
                };
            }

            fs.writeFileSync(ITEMS_CACHE, JSON.stringify({
                version: this.version,
                items: this.items,
                timestamp: Date.now()
            }, null, 2));
        } catch (e) {
            if (!cached) throw e;
            this.items = cached.items;
        }
    }

    getChampionMap() {
        return this.champions;
    }

    getChampion(id) {
        return this.champions[id] || null;
    }

    getItem(id) {
        return this.items[id] || null;
    }

    getItemMap() {
        return this.items;
    }

    getProfileIconUrl(iconId) {
        return `https://ddragon.leagueoflegends.com/cdn/${this.version}/img/profileicon/${iconId}.png`;
    }
}

module.exports = { DataDragon };
