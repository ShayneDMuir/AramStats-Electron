let champions = {};
let allTiersCache = null;
let currentFilter = 'all';
let currentSort = 'winRate';
let ws;
let currentBuildChampId = null;

const champSelectView = document.getElementById('champ-select-view');
const tierListView = document.getElementById('tier-list-view');
const loadingView = document.getElementById('loading-view');
const connectionStatus = document.getElementById('connection-status');
const statusText = connectionStatus.querySelector('.status-text');
const myTeamEl = document.getElementById('my-team');
const theirTeamEl = document.getElementById('their-team');
const benchChampsEl = document.getElementById('bench-champs');
const yourChampEl = document.getElementById('your-champ');
const tierListEl = document.getElementById('tier-list');
const refreshBtn = document.getElementById('refresh-btn');
const suggestionBanner = document.getElementById('suggestion-banner');
const suggestionText = document.getElementById('suggestion-text');
const suggestionIcon = document.getElementById('suggestion-icon');
const rerollCount = document.getElementById('reroll-count');
const buildSection = document.getElementById('build-section');
const buildItemsEl = document.getElementById('build-items');
const champDetailView = document.getElementById('champ-detail-view');
const detailChampEl = document.getElementById('detail-champ');
const detailBuildItemsEl = document.getElementById('detail-build-items');
const backBtn = document.getElementById('back-btn');
const backToTierlistBtn = document.getElementById('back-to-tierlist-btn');

function connectWS() {
    ws = new WebSocket(`ws://${location.host}`);
    ws.onmessage = (event) => {
        const { type, data } = JSON.parse(event.data);
        if (type === 'lcu:status') {
            connectionStatus.className = data.connected ? 'status connected' : 'status disconnected';
            statusText.textContent = data.connected ? 'Connected to League Client' : 'Waiting for League Client...';
        } else if (type === 'champ-select:update') {
            showView('champ-select');
            backToTierlistBtn.classList.add('hidden');
            document.querySelector('.bench-section').style.display = '';
            document.querySelector('.teams-section').style.display = '';
            renderChampSelect(data);
        } else if (type === 'profile:updated') {
            // Auto-refresh profile view if it's currently visible
            if (!profileView.classList.contains('hidden')) {
                showProfile();
            }
        } else if (type === 'champ-select:end') {
            // Keep showing your champion + builds so you can reference during loading/game
            hideSuggestion();
            rerollCount.classList.add('hidden');
            backToTierlistBtn.classList.remove('hidden');
            document.querySelector('.bench-section').style.display = 'none';
            document.querySelector('.teams-section').style.display = 'none';
        }
    };
    ws.onclose = () => setTimeout(connectWS, 2000);
}

async function init() {
    const champRes = await fetch('/api/champions');
    champions = await champRes.json();

    const tiersRes = await fetch('/api/tiers');
    allTiersCache = await tiersRes.json();

    showView('tier-list');
    renderTierList();
    connectWS();
}

const profileView = document.getElementById('profile-view');
const profileBtn = document.getElementById('profile-btn');
const profileBackBtn = document.getElementById('profile-back-btn');

function showView(name) {
    champSelectView.classList.toggle('hidden', name !== 'champ-select');
    tierListView.classList.toggle('hidden', name !== 'tier-list');
    champDetailView.classList.toggle('hidden', name !== 'champ-detail');
    profileView.classList.toggle('hidden', name !== 'profile');
    loadingView.classList.toggle('hidden', name !== 'loading');
}

function showSuggestion(suggestion) {
    suggestionBanner.className = `suggestion ${suggestion.action}`;
    const icons = { swap: '>>>', consider: '~', keep: '<<<', wait: '...' };
    suggestionIcon.textContent = icons[suggestion.action] || '';
    suggestionText.textContent = suggestion.message;
}

function hideSuggestion() {
    suggestionBanner.className = 'suggestion hidden';
}

function getTierInfo(championId) {
    const data = allTiersCache[championId];
    if (data && data.tier) return data.tier;
    return { winRate: 50, pickRate: 0, tier: 'B' };
}

function createChampionCard(championId, opts = {}) {
    const card = document.createElement('div');
    card.className = 'champion-card';
    if (opts.isLocal) card.classList.add('local-player');
    if (opts.isBestSwap) card.classList.add('best-swap');

    const champ = champions[championId];
    if (!champ || championId === 0) {
        card.classList.add('no-champion');
        card.innerHTML = '<div class="champ-name">Picking...</div>';
        return card;
    }

    const tier = getTierInfo(championId);
    const tierClass = `tier-${tier.tier.toLowerCase()}`;

    card.innerHTML = `
        <img src="${champ.icon}" alt="${champ.name}" loading="lazy">
        <div class="champ-name">${champ.name}</div>
        <span class="tier-badge ${tierClass}">${tier.tier}</span>
        <div class="win-rate ${tierClass}">${tier.winRate}%</div>
        <div class="pick-rate">${tier.pickRate}% pick</div>
    `;
    return card;
}

function renderBuildsInto(container, builds, boots) {
    container.innerHTML = '';
    if (!builds || builds.length === 0) return false;

    // Get top boots to insert into build path
    const topBoot = (boots && boots.length > 0) ? boots[0].items[0] : null;

    for (const build of builds) {
        const row = document.createElement('div');
        row.className = 'build-row';

        const labelRow = document.createElement('div');
        labelRow.className = 'build-label-row';
        const label = document.createElement('div');
        label.className = 'build-label';
        label.textContent = build.buildName;
        labelRow.appendChild(label);
        if (build.pickRate) {
            const stats = document.createElement('div');
            stats.className = 'build-stats';
            stats.innerHTML = `<span class="build-pick-rate">${build.pickRate}% pick</span><span class="build-win-rate">${build.winRate}% wr</span>`;
            labelRow.appendChild(stats);
        }
        row.appendChild(labelRow);

        const itemsContainer = document.createElement('div');
        itemsContainer.className = 'build-items';

        // Build full item sequence: [item1] > [boots] > [item2] > [item3]
        const fullItems = [...build.items];
        if (topBoot) {
            fullItems.splice(1, 0, { ...topBoot, isBoot: true });
        }

        for (let i = 0; i < fullItems.length; i++) {
            const item = fullItems[i];
            if (i > 0) {
                const arrow = document.createElement('span');
                arrow.className = 'build-arrow';
                arrow.textContent = '\u203A';
                itemsContainer.appendChild(arrow);
            }
            const el = document.createElement('div');
            el.className = 'build-item' + (item.isBoot ? ' build-item-boot' : '');
            el.innerHTML = `
                <img src="${item.icon}" alt="${item.name}" loading="lazy">
                <div class="item-tooltip">${item.name}</div>
            `;
            itemsContainer.appendChild(el);
        }
        row.appendChild(itemsContainer);
        container.appendChild(row);
    }
    return true;
}

function renderSkillOrder(container, skillOrder) {
    if (!skillOrder) { container.innerHTML = ''; return; }
    const makeKey = (k) => `<span class="skill-key skill-${k}">${k}</span>`;
    const makeArrow = () => `<span class="skill-arrow">\u203A</span>`;

    const first3 = skillOrder.first3.split(' ').map(makeKey).join(makeArrow());
    const maxParts = skillOrder.maxOrder.split(' > ').map(makeKey).join(makeArrow());

    container.innerHTML = `
        <div>
            <span class="skill-label">Levels 1-3</span>
            <div class="skill-sequence">${first3}</div>
        </div>
        <div>
            <span class="skill-label">Max Order</span>
            <div class="skill-sequence">${maxParts}</div>
        </div>
    `;
}

function renderBuildExtras(container, starters, boots) {
    if ((!starters || starters.length === 0) && (!boots || boots.length === 0)) {
        container.innerHTML = '';
        return;
    }

    let html = '<div class="extras-row">';

    if (starters && starters.length > 0) {
        const s = starters[0]; // Top starter
        html += '<div class="extras-group"><span class="extras-label">Start</span><div class="extras-items">';
        for (const item of s.items) {
            html += `<img src="${item.icon}" alt="${item.name}" title="${item.name}" class="extras-icon">`;
        }
        html += `</div><span class="extras-rate">${s.pickRate}% pick</span></div>`;
    }

    if (boots && boots.length > 0) {
        const b = boots[0]; // Top boots
        const bootItem = b.items[0];
        html += '<div class="extras-group"><span class="extras-label">Boots</span><div class="extras-items">';
        html += `<img src="${bootItem.icon}" alt="${bootItem.name}" title="${bootItem.name}" class="extras-icon">`;
        html += `</div><span class="extras-rate">${b.pickRate}% pick</span></div>`;

        // Show 2nd boots option if notable pick rate
        if (boots.length > 1 && boots[1].pickRate >= 5) {
            const b2 = boots[1];
            const boot2 = b2.items[0];
            html += '<div class="extras-group extras-alt"><span class="extras-label">Alt</span><div class="extras-items">';
            html += `<img src="${boot2.icon}" alt="${boot2.name}" title="${boot2.name}" class="extras-icon">`;
            html += `</div><span class="extras-rate">${b2.pickRate}% pick</span></div>`;
        }
    }

    html += '</div>';
    container.innerHTML = html;
}

async function fetchBuild(championId) {
    if (championId === currentBuildChampId) return;
    currentBuildChampId = championId;
    try {
        const res = await fetch(`/api/build/${championId}`);
        const data = await res.json();
        if (renderBuildsInto(buildItemsEl, data.builds)) {
            renderBuildExtras(document.getElementById('build-starters'), data.starters, data.boots);
            renderSkillOrder(document.getElementById('skill-order'), data.skillOrder);
            buildSection.classList.remove('hidden');
        } else {
            buildSection.classList.add('hidden');
        }
    } catch (e) {
        console.error('Failed to fetch build:', e);
        buildSection.classList.add('hidden');
    }

    // Fetch augments in parallel (non-blocking)
    fetch(`/api/augments/${championId}`)
        .then(r => r.json())
        .then(augments => renderAugments(document.getElementById('augments-section'), augments))
        .catch(() => {});
}

async function showChampDetail(championId) {
    const champ = champions[championId];
    if (!champ) return;
    const tier = getTierInfo(championId);
    const tierClass = `tier-${tier.tier.toLowerCase()}`;

    detailChampEl.innerHTML = `
        <img src="${champ.icon}" alt="${champ.name}">
        <div>
            <div class="detail-name">${champ.name}</div>
            <div class="detail-wr ${tierClass}">
                <span class="tier-badge ${tierClass}">${tier.tier} Tier</span>
                ${tier.winRate}% Win Rate &middot; ${tier.pickRate}% Pick Rate
            </div>
        </div>
    `;

    detailBuildItemsEl.innerHTML = '<div style="color:#666;font-size:13px;">Loading builds...</div>';
    document.getElementById('detail-starters').innerHTML = '';
    document.getElementById('detail-augments').innerHTML = '';
    showView('champ-detail');

    try {
        const res = await fetch(`/api/build/${championId}`);
        const data = await res.json();
        renderBuildExtras(document.getElementById('detail-starters'), data.starters, data.boots);
        renderBuildsInto(detailBuildItemsEl, data.builds);
        renderSkillOrder(document.getElementById('detail-skill-order'), data.skillOrder);
    } catch (e) {
        detailBuildItemsEl.innerHTML = '<div style="color:#666;font-size:13px;">Could not load builds</div>';
    }

    // Fetch augments
    fetch(`/api/augments/${championId}`)
        .then(r => r.json())
        .then(augments => renderAugments(document.getElementById('detail-augments'), augments))
        .catch(() => {});
}

function renderAugments(container, augments) {
    if (!augments || (!augments.prismatic.length && !augments.gold.length && !augments.silver.length)) {
        container.innerHTML = '';
        return;
    }

    const tiers = [
        { key: 'prismatic', label: 'Prismatic', colorClass: 'augment-prismatic' },
        { key: 'gold', label: 'Gold', colorClass: 'augment-gold' },
        { key: 'silver', label: 'Silver', colorClass: 'augment-silver' },
    ];

    let html = '<h3>Best Augments</h3><div class="augments-grid">';

    for (const tier of tiers) {
        const items = augments[tier.key];
        if (!items || items.length === 0) continue;

        html += `<div class="augment-tier-group ${tier.colorClass}">`;
        html += `<div class="augment-tier-label">${tier.label}</div>`;

        for (const aug of items) {
            const gradeClass = `grade-${aug.grade.toLowerCase()}`;
            html += `<div class="augment-item">
                <span class="augment-name">${aug.name}</span>
                <span class="augment-grade ${gradeClass}">${aug.grade}</span>
                <span class="augment-rate">${aug.appearanceRate}%</span>
            </div>`;
        }

        html += '</div>';
    }

    html += '</div>';
    container.innerHTML = html;
}

// Damage type overrides for champions whose primary tag doesn't reflect their damage
const AP_CHAMPIONS = new Set([
    'Akali','Diana','Ekko','Evelynn','Fizz','Katarina','LeBlanc','Nidalee','Elise',  // AP assassins
    'Mordekaiser','Singed','Rumble','Lillia','Gwen','Sylas',                          // AP fighters
    'Amumu','Galio','Maokai','Nunu','Zac',                                            // AP tanks
]);
const MIXED_CHAMPIONS = new Set([
    'Corki','Kaisa','Shyvana','Jax','Volibear','Udyr','TwistedFate',
]);

function getDamageType(champ) {
    if (!champ) return 'unknown';
    if (AP_CHAMPIONS.has(champ.id)) return 'ap';
    if (MIXED_CHAMPIONS.has(champ.id)) return 'mixed';
    const primary = champ.tags && champ.tags[0];
    if (primary === 'Mage' || primary === 'Support') return 'ap';
    if (primary === 'Marksman' || primary === 'Assassin' || primary === 'Fighter') return 'ad';
    if (primary === 'Tank') return 'mixed';
    return 'ad';
}

function getRole(champ) {
    if (!champ || !champ.tags) return 'Unknown';
    return champ.tags[0] || 'Unknown';
}

function renderTeamComp(container, championIds) {
    const champs = championIds.map(id => champions[id]).filter(Boolean);
    if (champs.length === 0) { container.innerHTML = ''; return; }

    // Damage distribution
    let ap = 0, ad = 0, mixed = 0;
    for (const c of champs) {
        const dmg = getDamageType(c);
        if (dmg === 'ap') ap++;
        else if (dmg === 'ad') ad++;
        else mixed++;
    }
    const total = champs.length;
    const apPct = Math.round(ap / total * 100);
    const adPct = Math.round(ad / total * 100);
    const mixedPct = 100 - apPct - adPct;

    // Role counts
    const roles = {};
    for (const c of champs) {
        const role = getRole(c);
        roles[role] = (roles[role] || 0) + 1;
    }

    const roleOrder = ['Tank', 'Fighter', 'Mage', 'Assassin', 'Marksman', 'Support'];
    const roleColors = {
        Tank: '#4a9eff', Fighter: '#e8703a', Mage: '#9b59b6',
        Assassin: '#e74c3c', Marksman: '#2ecc71', Support: '#f1c40f',
    };
    const roleTags = roleOrder
        .filter(r => roles[r])
        .map(r => `<span class="role-tag" style="color:${roleColors[r]};border-color:${roleColors[r]}40;background:${roleColors[r]}15">${roles[r]} ${r}</span>`)
        .join('');

    container.innerHTML = `
        <div class="damage-bar-container">
            <div class="damage-bar">
                ${apPct > 0 ? `<div class="damage-segment ap" style="width:${apPct}%">${ap > 0 ? ap + ' AP' : ''}</div>` : ''}
                ${mixedPct > 0 ? `<div class="damage-segment mixed" style="width:${mixedPct}%">${mixed > 0 ? mixed + ' Mix' : ''}</div>` : ''}
                ${adPct > 0 ? `<div class="damage-segment ad" style="width:${adPct}%">${ad > 0 ? ad + ' AD' : ''}</div>` : ''}
            </div>
        </div>
        <div class="role-tags">${roleTags}</div>
    `;
}

function renderChampSelect(session) {
    // Your champion
    const you = session.myTeam.find(p => p.isLocalPlayer);
    const yourChampId = you ? you.championId : 0;
    const yourChamp = champions[yourChampId];
    const yourTier = getTierInfo(yourChampId);

    yourChampEl.innerHTML = '';
    if (yourChamp && yourChampId !== 0) {
        const tierClass = `tier-${yourTier.tier.toLowerCase()}`;
        yourChampEl.innerHTML = `
            <img src="${yourChamp.icon}" alt="${yourChamp.name}">
            <div class="champ-info">
                <div class="champ-name">${yourChamp.name}</div>
                <div class="champ-wr ${tierClass}">
                    <span class="tier-badge ${tierClass}">${yourTier.tier} Tier</span>
                    ${yourTier.winRate}% WR &middot; ${yourTier.pickRate}% Pick
                </div>
            </div>
        `;
        fetchBuild(yourChampId);
    } else {
        yourChampEl.innerHTML = '<div class="champ-info"><div class="champ-name">Waiting for champion...</div></div>';
        buildSection.classList.add('hidden');
        currentBuildChampId = null;
    }

    // Suggestion (computed server-side)
    if (session.suggestion) {
        showSuggestion(session.suggestion);
    }

    // Bench champions
    const benchIds = (session.benchChampions || []).map(b => b.championId).filter(id => id > 0);
    benchChampsEl.innerHTML = '';
    if (benchIds.length > 0) {
        const bestId = session.benchRanked && session.benchRanked.length > 0
            ? session.benchRanked[0].championId : null;
        const shouldHighlight = session.suggestion && session.suggestion.action !== 'keep';

        for (const id of benchIds) {
            const card = createChampionCard(id, { isBestSwap: shouldHighlight && id === bestId });
            benchChampsEl.appendChild(card);
        }
    } else {
        benchChampsEl.innerHTML = '<div style="color:#666; font-size:13px;">No bench champions yet</div>';
    }

    // Rerolls
    if (session.rerollsRemaining > 0) {
        rerollCount.textContent = `Rerolls: ${session.rerollsRemaining}`;
        rerollCount.classList.remove('hidden');
    } else {
        rerollCount.classList.add('hidden');
    }

    // Team (excluding you)
    myTeamEl.innerHTML = '';
    for (const player of session.myTeam) {
        if (player.isLocalPlayer) continue;
        myTeamEl.appendChild(createChampionCard(player.championId));
    }

    // Enemy
    theirTeamEl.innerHTML = '';
    if (session.theirTeam.length > 0) {
        for (const player of session.theirTeam) {
            theirTeamEl.appendChild(createChampionCard(player.championId));
        }
    } else {
        theirTeamEl.innerHTML = '<div style="color:#666; font-size:13px;">Not visible yet</div>';
    }

    // Team composition summaries
    const myTeamIds = session.myTeam.map(p => p.championId).filter(id => id > 0);
    const theirTeamIds = session.theirTeam.map(p => p.championId).filter(id => id > 0);
    renderTeamComp(document.getElementById('my-team-comp'), myTeamIds);
    renderTeamComp(document.getElementById('their-team-comp'), theirTeamIds);
}

function renderTierList() {
    if (!allTiersCache) return;
    tierListEl.innerHTML = '';

    const entries = Object.entries(allTiersCache)
        .filter(([, data]) => data.champion)
        .map(([id, data]) => ({ id, ...data }));

    if (currentSort === 'winRate') {
        entries.sort((a, b) => (b.tier?.winRate || 50) - (a.tier?.winRate || 50));
    } else if (currentSort === 'pickRate') {
        entries.sort((a, b) => (b.tier?.pickRate || 0) - (a.tier?.pickRate || 0));
    } else if (currentSort === 'name') {
        entries.sort((a, b) => (a.champion?.name || '').localeCompare(b.champion?.name || ''));
    }

    for (const entry of entries) {
        if (currentFilter !== 'all' && entry.tier?.tier !== currentFilter) continue;
        const card = document.createElement('div');
        card.className = 'champion-card';
        const tierClass = `tier-${(entry.tier?.tier || 'b').toLowerCase()}`;
        card.innerHTML = `
            <img src="${entry.champion.icon}" alt="${entry.champion.name}" loading="lazy">
            <div class="champ-name">${entry.champion.name}</div>
            <span class="tier-badge ${tierClass}">${entry.tier?.tier || 'B'}</span>
            <div class="win-rate ${tierClass}">${entry.tier?.winRate || 50}%</div>
            <div class="pick-rate">${entry.tier?.pickRate || 0}% pick</div>
        `;
        card.addEventListener('click', () => showChampDetail(parseInt(entry.id)));
        tierListEl.appendChild(card);
    }
}

refreshBtn.addEventListener('click', async () => {
    refreshBtn.textContent = 'Refreshing...';
    refreshBtn.disabled = true;
    try {
        // Refresh tier data + clear build cache on server
        await fetch('/api/refresh', { method: 'POST' });
        // Re-fetch updated tiers
        const res = await fetch('/api/tiers');
        allTiersCache = await res.json();
        renderTierList();
    } catch (e) { console.error('Refresh failed:', e); }
    refreshBtn.textContent = 'Refresh Stats';
    refreshBtn.disabled = false;
});

backBtn.addEventListener('click', () => showView('tier-list'));
backToTierlistBtn.addEventListener('click', () => {
    backToTierlistBtn.classList.add('hidden');
    currentBuildChampId = null;
    showView('tier-list');
});

document.querySelectorAll('.tier-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tier-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.tier;
        renderTierList();
    });
});

document.querySelectorAll('.sort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSort = btn.dataset.sort;
        renderTierList();
    });
});

// Profile view
profileBtn.addEventListener('click', () => showProfile());
profileBackBtn.addEventListener('click', () => showView('tier-list'));

async function showProfile() {
    showView('profile');
    const headerEl = document.getElementById('profile-header');
    const summaryEl = document.getElementById('profile-summary');
    const champsEl = document.getElementById('profile-champions');

    headerEl.innerHTML = '<h2>My ARAM Stats</h2>';
    summaryEl.innerHTML = '';
    champsEl.innerHTML = '<div style="color:#666;font-size:13px;">Loading stats...</div>';

    try {
        const res = await fetch('/api/profile');
        const data = await res.json();

        if (!data.stats || Object.keys(data.stats).length === 0) {
            champsEl.innerHTML = `<div style="color:#666;font-size:13px;">No personal stats yet. Connect to League Client to fetch your match history.</div>
                <button id="profile-fetch-btn" class="btn" style="margin-top:12px;">Fetch My Stats</button>`;
            const fetchBtn = document.getElementById('profile-fetch-btn');
            if (fetchBtn) fetchBtn.addEventListener('click', async () => {
                fetchBtn.textContent = 'Fetching...';
                fetchBtn.disabled = true;
                await fetch('/api/profile/refresh', { method: 'POST' });
                showProfile();
            });
            return;
        }

        const name = data.summonerName || 'My';
        headerEl.innerHTML = `<h2>${name === 'My' ? 'My' : name + "'s"} ARAM Stats</h2>
            <button id="profile-refresh-btn" class="btn" style="margin-left:auto;">Refresh Stats</button>`;

        const prBtn = document.getElementById('profile-refresh-btn');
        prBtn.addEventListener('click', async () => {
            prBtn.textContent = 'Refreshing...';
            prBtn.disabled = true;
            try {
                const r = await fetch('/api/profile/refresh', { method: 'POST' });
                const result = await r.json();
                if (result.newGames > 0) {
                    prBtn.textContent = `Found ${result.newGames} new games!`;
                    setTimeout(() => showProfile(), 1000);
                } else {
                    prBtn.textContent = 'Up to date!';
                    setTimeout(() => { prBtn.textContent = 'Refresh Stats'; prBtn.disabled = false; }, 2000);
                }
            } catch (e) {
                prBtn.textContent = 'Refresh failed';
                setTimeout(() => { prBtn.textContent = 'Refresh Stats'; prBtn.disabled = false; }, 2000);
            }
        });

        // Overall summary
        let totalGames = 0, totalWins = 0;
        const statEntries = Object.entries(data.stats);
        for (const [, s] of statEntries) {
            totalGames += s.games;
            totalWins += s.wins;
        }
        const overallWr = totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0;

        summaryEl.innerHTML = `
            <div class="profile-stat"><span class="profile-stat-value">${totalGames}</span><span class="profile-stat-label">Games</span></div>
            <div class="profile-stat"><span class="profile-stat-value">${overallWr}%</span><span class="profile-stat-label">Win Rate</span></div>
            <div class="profile-stat"><span class="profile-stat-value">${statEntries.length}</span><span class="profile-stat-label">Champions</span></div>
        `;

        // Champion table with sortable columns
        const rows = statEntries
            .map(([champId, s]) => ({ champId: parseInt(champId), ...s }));

        // Store rows for re-sorting
        window._profileRows = rows;
        window._profileSortCol = 'games';
        window._profileSortAsc = false;

        function renderChampTable(sortCol, sortAsc) {
            const sorted = [...window._profileRows].sort((a, b) => {
                let va, vb;
                if (sortCol === 'name') {
                    va = (champions[a.champId]?.name || '').toLowerCase();
                    vb = (champions[b.champId]?.name || '').toLowerCase();
                    return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
                } else if (sortCol === 'kda') {
                    va = a.avgKda === 'Perfect' ? 999 : parseFloat(a.avgKda);
                    vb = b.avgKda === 'Perfect' ? 999 : parseFloat(b.avgKda);
                } else if (sortCol === 'avgGradeNum') {
                    va = a.avgGradeNum ?? -1;
                    vb = b.avgGradeNum ?? -1;
                } else {
                    va = a[sortCol]; vb = b[sortCol];
                }
                return sortAsc ? va - vb : vb - va;
            });

            const cols = [
                { key: 'name', label: 'Champion' },
                { key: 'games', label: 'Games' },
                { key: 'winRate', label: 'Win Rate' },
                { key: 'kda', label: 'KDA' },
                { key: 'avgDamage', label: 'Avg Dmg' },
                { key: 'avgGradeNum', label: 'Grade' },
            ];
            const arrow = (key) => sortCol === key ? (sortAsc ? ' &#9650;' : ' &#9660;') : '';

            let html = `<div class="collapsible-section">
                <div class="collapsible-header" data-target="champs-body">
                    <span class="collapse-arrow">&#9660;</span>
                    <h2>Champion Stats</h2>
                    <span class="section-count">${sorted.length}</span>
                </div>
                <div class="collapsible-body" id="champs-body">
                    <div class="scrollable-content"><table class="profile-table">
                <thead><tr><th></th>${cols.map(c => `<th class="sortable-th" data-sort="${c.key}">${c.label}${arrow(c.key)}</th>`).join('')}</tr></thead>
                <tbody>`;

            for (const row of sorted) {
                const champ = champions[row.champId];
                if (!champ) continue;
                const wrClass = row.winRate >= 55 ? 'stat-good' : row.winRate < 45 ? 'stat-bad' : '';
                const gradeText = row.avgGrade || '-';
                const gradeClass = row.avgGrade ? 'grade-' + row.avgGrade[0].toLowerCase() : '';
                html += `<tr>
                    <td><img src="${champ.icon}" alt="${champ.name}" width="32" height="32" class="profile-champ-icon"></td>
                    <td>${champ.name}</td>
                    <td>${row.games}</td>
                    <td class="${wrClass}">${row.winRate}%</td>
                    <td>${row.avgKills}/${row.avgDeaths}/${row.avgAssists}</td>
                    <td>${row.avgDamage.toLocaleString()}</td>
                    <td class="${gradeClass}">${gradeText}</td>
                </tr>`;
            }

            html += '</tbody></table></div></div></div>';
            champsEl.innerHTML = html;

            // Wire up sort clicks
            champsEl.querySelectorAll('.sortable-th').forEach(th => {
                th.addEventListener('click', () => {
                    const col = th.dataset.sort;
                    if (window._profileSortCol === col) {
                        window._profileSortAsc = !window._profileSortAsc;
                    } else {
                        window._profileSortCol = col;
                        window._profileSortAsc = col === 'name'; // name defaults asc, numbers desc
                    }
                    renderChampTable(window._profileSortCol, window._profileSortAsc);
                });
            });

            // Re-wire collapsible header for champs section
            const champsHeader = champsEl.querySelector('.collapsible-header');
            if (champsHeader) {
                champsHeader.addEventListener('click', () => {
                    const body = document.getElementById(champsHeader.dataset.target);
                    const arrowEl = champsHeader.querySelector('.collapse-arrow');
                    const isCollapsed = body.classList.toggle('collapsed');
                    arrowEl.classList.toggle('collapsed', isCollapsed);
                });
            }
        }

        renderChampTable('games', false);

        // Match history
        const matchesEl = document.getElementById('profile-matches');
        const history = data.matchHistory || [];
        if (history.length > 0) {
            let matchHtml = `<div class="collapsible-section">
                <div class="collapsible-header" data-target="matches-body">
                    <span class="collapse-arrow">&#9660;</span>
                    <h2>Recent Games</h2>
                    <span class="section-count">${history.length}</span>
                </div>
                <div class="collapsible-body" id="matches-body"><div class="scrollable-content">`;
            for (const m of history) {
                const champ = champions[m.championId];
                const champName = champ ? champ.name : 'Unknown';
                const champIcon = champ ? champ.icon : '';
                const resultClass = m.win ? 'win' : 'loss';
                const resultText = m.win ? 'W' : 'L';
                const kda = `${m.kills}/${m.deaths}/${m.assists}`;
                const date = new Date(m.date);
                const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                const gradeHtml = m.grade ? `<span class="match-grade grade-${m.grade[0].toLowerCase()}">${m.grade}</span>` : '';

                matchHtml += `<div class="match-row ${resultClass}">
                    <span class="match-result ${resultClass}">${resultText}</span>
                    ${gradeHtml}
                    <img src="${champIcon}" alt="${champName}" width="32" height="32" class="profile-champ-icon">
                    <span class="match-champ">${champName}</span>
                    <span class="match-kda">${kda}</span>
                    <span class="match-damage">${m.damage.toLocaleString()} dmg</span>
                    <span class="match-date">${dateStr}</span>
                </div>`;
            }
            matchesEl.innerHTML = matchHtml + '</div></div></div>';
        } else {
            matchesEl.innerHTML = '';
        }

        // Wire up collapsible header for matches section
        const matchesHeader = document.querySelector('#profile-matches .collapsible-header');
        if (matchesHeader) {
            matchesHeader.addEventListener('click', () => {
                const body = document.getElementById(matchesHeader.dataset.target);
                const arrow = matchesHeader.querySelector('.collapse-arrow');
                const isCollapsed = body.classList.toggle('collapsed');
                arrow.classList.toggle('collapsed', isCollapsed);
            });
        }
    } catch (e) {
        console.error('Failed to load profile:', e);
        champsEl.innerHTML = '<div style="color:#666;font-size:13px;">Failed to load stats</div>';
    }
}

init();
