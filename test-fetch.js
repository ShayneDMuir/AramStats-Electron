const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const BOOTS = new Set(['3006','3009','3020','3047','3111','3117','3158']);

// Load items from our cache to determine which are completed items (gold >= 2500)
const itemsCache = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'items.json'), 'utf-8'));
const completedItems = new Set();
for (const [id, item] of Object.entries(itemsCache.items)) {
    if (item.gold >= 2500 && !BOOTS.has(id)) {
        completedItems.add(id);
    }
}
console.log('Completed items count:', completedItems.size);

async function fetchBuilds(champName) {
    const res = await fetch(`https://www.op.gg/modes/aram/${champName}/build`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    const html = await res.text();

    // Find all item IDs from image URLs
    const itemPattern = /item\/(\d{4,5})\.png/g;
    const allItems = [];
    let match;
    while ((match = itemPattern.exec(html)) !== null) {
        allItems.push(match[1]);
    }

    // Items appear duplicated (SSR + hydration), take first half
    const items = allItems.slice(0, Math.ceil(allItems.length / 2));

    // Filter to completed items only (gold >= 2500, not boots)
    const coreItems = items.filter(id => completedItems.has(id));

    // Group into builds of 3
    const builds = [];
    for (let i = 0; i + 2 < coreItems.length; i += 3) {
        builds.push(coreItems.slice(i, i + 3));
    }

    return builds.slice(0, 3);
}

async function test() {
    const champions = ['ahri', 'jinx', 'darius', 'thresh', 'vayne', 'malphite', 'lux'];
    for (const name of champions) {
        console.log(`\n=== ${name.toUpperCase()} ===`);
        const builds = await fetchBuilds(name);
        builds.forEach((b, i) => {
            const names = b.map(id => itemsCache.items[id]?.name || id);
            console.log(`  Build ${i+1}: ${names.join(' > ')}`);
        });
    }
}

test().catch(e => console.error(e));
