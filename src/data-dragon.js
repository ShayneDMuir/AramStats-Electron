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

        // Check cache (valid for 24 hours)
        if (fs.existsSync(CACHE_FILE)) {
            const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
            const age = Date.now() - (cached.timestamp || 0);
            if (age < 24 * 60 * 60 * 1000) {
                this.version = cached.version;
                this.champions = cached.champions;
                await this.fetchItems();
                return;
            }
        }

        // Fetch latest version
        const versionsRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
        const versions = await versionsRes.json();
        this.version = versions[0];

        // Fetch champion data
        const champRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${this.version}/data/en_US/champion.json`);
        const champData = await champRes.json();

        this.champions = {};
        for (const [key, champ] of Object.entries(champData.data)) {
            this.champions[champ.key] = {
                id: key,
                name: champ.name,
                key: parseInt(champ.key),
                icon: `https://ddragon.leagueoflegends.com/cdn/${this.version}/img/champion/${key}.png`,
                tags: champ.tags
            };
        }

        // Save cache
        fs.writeFileSync(CACHE_FILE, JSON.stringify({
            version: this.version,
            champions: this.champions,
            timestamp: Date.now()
        }, null, 2));

        // Fetch item data
        await this.fetchItems();
    }

    async fetchItems() {
        if (fs.existsSync(ITEMS_CACHE)) {
            const cached = JSON.parse(fs.readFileSync(ITEMS_CACHE, 'utf-8'));
            const age = Date.now() - (cached.timestamp || 0);
            if (age < 24 * 60 * 60 * 1000) {
                this.items = cached.items;
                return;
            }
        }

        const itemRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${this.version}/data/en_US/item.json`);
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
            items: this.items,
            timestamp: Date.now()
        }, null, 2));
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
