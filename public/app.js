let champions = {};
let allTiersCache = null;
let currentFilter = 'all';
let currentSort = 'winRate';
let ws;
let currentBuildChampId = null;

function isRemake(match) {
    if (match.gameDuration && match.gameDuration < 300) return true;
    if (!match.gameDuration && match.kills === 0 && match.deaths === 0 && match.assists === 0 && match.damage < 500) return true;
    return false;
}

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
    checkChangelog();
}

async function checkChangelog() {
    try {
        const res = await fetch('/api/version');
        const { version, notes } = await res.json();
        if (notes.length === 0) return;
        const lastSeen = localStorage.getItem('lastSeenVersion');
        if (lastSeen === version) return;

        document.getElementById('changelog-version').textContent = version;
        document.getElementById('changelog-notes').innerHTML = notes.map(n => `<li>${n}</li>`).join('');
        document.getElementById('changelog-modal').style.display = 'flex';
        document.getElementById('changelog-close').addEventListener('click', () => {
            document.getElementById('changelog-modal').style.display = 'none';
            localStorage.setItem('lastSeenVersion', version);
        });
    } catch (e) { /* ignore */ }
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
    refreshBtn.classList.toggle('hidden', name === 'profile');
}

function showSuggestion(suggestion) {
    suggestionBanner.className = `suggestion ${suggestion.action}`;
    const icons = { swap: '>>>', consider: '~', keep: '<<<', wait: '...' };
    suggestionIcon.textContent = icons[suggestion.action] || '';
    suggestionText.textContent = suggestion.message;

    const safeSwapsEl = document.getElementById('suggestion-safe-swaps');
    if (suggestion.safeSwaps && suggestion.safeSwaps.length > 0) {
        const items = suggestion.safeSwaps.map(s => {
            const champ = champions[s.championId];
            if (!champ) return '';
            return `<span class="suggestion-safe-swap">
                <img src="${champ.icon}" alt="${champ.name}">
                ${champ.name} ${s.winRate}%
            </span>`;
        }).join('');
        safeSwapsEl.innerHTML = `<span class="safe-swaps-label">Also safe:</span>${items}`;
        safeSwapsEl.classList.remove('hidden');
    } else {
        safeSwapsEl.classList.add('hidden');
        safeSwapsEl.innerHTML = '';
    }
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
    card.style.setProperty('--art', `url("${champ.icon}")`);

    card.innerHTML = `
        <img src="${champ.icon}" alt="${champ.name}" loading="lazy">
        <div class="champ-name">${champ.name}</div>
        <span class="tier-badge ${tierClass}">${tier.tier}</span>
        <div class="win-rate ${tierClass}">${tier.winRate}%</div>
        <div class="pick-rate">${tier.pickRate}% pick</div>
    `;
    return card;
}

function renderBuildsInto(container, builds, starters, boots) {
    container.innerHTML = '';
    if (!builds || builds.length === 0) return false;

    const topStarter = (starters && starters.length > 0) ? starters[0].items : [];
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

        // Full build: [starters] > [boots] > [core items]
        const fullItems = [];
        for (const s of topStarter) {
            fullItems.push({ ...s, isStarter: true });
        }
        if (topBoot) {
            fullItems.push({ ...topBoot, isBoot: true });
        }
        for (const item of build.items) {
            fullItems.push(item);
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
            el.className = 'build-item' + (item.isBoot ? ' build-item-boot' : '') + (item.isStarter ? ' build-item-starter' : '');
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

function renderSkillOrder(container, skillOrder, rotation) {
    if (!skillOrder) { container.innerHTML = ''; return; }
    const makeKey = (k) => `<span class="skill-key skill-${k}">${k}</span>`;
    const makeArrow = () => `<span class="skill-arrow">\u203A</span>`;

    const first3 = skillOrder.first3.split(' ').map(makeKey).join(makeArrow());
    const maxParts = skillOrder.maxOrder.split(' > ').map(makeKey).join(makeArrow());

    let rotHtml = '';
    if (rotation) {
        rotHtml = rotation.split(' → ').map(part => {
            const p = part.trim();
            return ['Q', 'W', 'E', 'R'].includes(p) ? makeKey(p) : `<span class="skill-arrow skill-note">${p}</span>`;
        }).join(makeArrow());
    }

    container.innerHTML = `
        <div>
            <span class="skill-label">Levels 1-3</span>
            <div class="skill-sequence">${first3}</div>
        </div>
        <div>
            <span class="skill-label">Max order</span>
            <div class="skill-sequence">${maxParts}</div>
        </div>
        ${rotation ? `<div>
            <span class="skill-label">Rotation</span>
            <div class="skill-sequence">${rotHtml}</div>
        </div>` : ''}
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
    if (championId !== currentBuildChampId) {
        currentBuildChampId = championId;
        try {
            const res = await fetch(`/api/build/${championId}`);
            const data = await res.json();
            if (renderBuildsInto(buildItemsEl, data.builds, data.starters, data.boots)) {
                renderBuildExtras(document.getElementById('build-starters'), data.starters, data.boots);
                renderSkillOrder(document.getElementById('skill-order'), data.skillOrder, data.rotation);
                buildSection.classList.remove('hidden');
            } else {
                buildSection.classList.add('hidden');
            }
        } catch (e) {
            console.error('Failed to fetch build:', e);
            buildSection.classList.add('hidden');
        }

        // Fetch augments
        fetch(`/api/augments/${championId}`)
            .then(r => r.json())
            .then(augments => renderAugments(document.getElementById('augments-section'), augments))
            .catch(() => {});
    }
}

async function showChampDetail(championId) {
    const champ = champions[championId];
    if (!champ) return;
    const tier = getTierInfo(championId);
    const tierClass = `tier-${tier.tier.toLowerCase()}`;

    detailChampEl.style.setProperty('--art', `url("${champ.icon}")`);
    detailChampEl.innerHTML = `
        <img src="${champ.icon}" alt="${champ.name}">
        <div>
            <div class="detail-name">${champ.name}</div>
            <div class="detail-wr ${tierClass}">
                <span class="tier-badge ${tierClass}">${tier.tier} Tier</span>
                <span class="detail-stat"><b>${tier.winRate}%</b> win rate</span><span class="detail-stat"><b>${tier.pickRate}%</b> pick rate</span>
            </div>
        </div>
    `;

    detailBuildItemsEl.innerHTML = '<div class="empty-note">Loading builds…</div>';
    document.getElementById('detail-starters').innerHTML = '';
    document.getElementById('detail-augments').innerHTML = '';
    showView('champ-detail');

    try {
        const res = await fetch(`/api/build/${championId}`);
        const data = await res.json();
        renderBuildExtras(document.getElementById('detail-starters'), data.starters, data.boots);
        renderBuildsInto(detailBuildItemsEl, data.builds, data.starters, data.boots);
        renderSkillOrder(document.getElementById('detail-skill-order'), data.skillOrder, data.rotation);
    } catch (e) {
        detailBuildItemsEl.innerHTML = '<div class="empty-note">Couldn\'t load builds. Check your connection, then open this champion again.</div>';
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

    let html = '<h3>Best augments</h3><div class="augments-grid">';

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

// Use shared champion classification module (loaded via <script src="/champion-classes.js">)
const { getDamageType, getRole } = ChampionClasses;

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
    yourChampEl.style.setProperty('--art', yourChamp && yourChampId !== 0 ? `url("${yourChamp.icon}")` : 'none');
    if (yourChamp && yourChampId !== 0) {
        const tierClass = `tier-${yourTier.tier.toLowerCase()}`;
        yourChampEl.innerHTML = `
            <img src="${yourChamp.icon}" alt="${yourChamp.name}">
            <div class="champ-info">
                <div class="champ-name">${yourChamp.name}</div>
                <div class="champ-wr ${tierClass}">
                    <span class="tier-badge ${tierClass}">${yourTier.tier} Tier</span>
                    <span class="detail-stat"><b>${yourTier.winRate}%</b> win rate</span><span class="detail-stat"><b>${yourTier.pickRate}%</b> pick rate</span>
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
        benchChampsEl.innerHTML = '<div class="empty-note">No bench champions yet</div>';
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
        theirTeamEl.innerHTML = '<div class="empty-note">Enemy picks stay hidden until the game loads</div>';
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
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.style.setProperty('--art', `url("${entry.champion.icon}")`);
        const tierClass = `tier-${(entry.tier?.tier || 'b').toLowerCase()}`;
        card.innerHTML = `
            <img src="${entry.champion.icon}" alt="${entry.champion.name}" loading="lazy">
            <div class="champ-name">${entry.champion.name}</div>
            <span class="tier-badge ${tierClass}">${entry.tier?.tier || 'B'}</span>
            <div class="win-rate ${tierClass}">${entry.tier?.winRate || 50}%</div>
            <div class="pick-rate">${entry.tier?.pickRate || 0}% pick</div>
        `;
        card.addEventListener('click', () => showChampDetail(parseInt(entry.id)));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showChampDetail(parseInt(entry.id)); }
        });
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
    refreshBtn.textContent = 'Refresh stats';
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

    headerEl.innerHTML = '<h2>My ARAM stats</h2>';
    summaryEl.innerHTML = '';
    champsEl.innerHTML = '<div class="empty-note">Loading stats…</div>';

    try {
        const res = await fetch('/api/profile');
        const data = await res.json();

        if (!data.stats || Object.keys(data.stats).length === 0) {
            champsEl.innerHTML = `<div class="empty-note">No games yet. Open the League Client, then load your ARAM history.</div>
                <button id="profile-fetch-btn" class="btn btn-primary empty-action">Load my games</button>`;
            const fetchBtn = document.getElementById('profile-fetch-btn');
            if (fetchBtn) fetchBtn.addEventListener('click', async () => {
                fetchBtn.textContent = 'Loading…';
                fetchBtn.disabled = true;
                await fetch('/api/profile/refresh', { method: 'POST' });
                showProfile();
            });
            return;
        }

        const name = data.summonerName || 'My';
        const iconHtml = data.profileIconUrl ? (() => {
            const lvl = data.summonerLevel || 0;
            const tier = lvl >= 500 ? 'challenger' : lvl >= 300 ? 'master' : lvl >= 200 ? 'diamond' : lvl >= 100 ? 'gold' : lvl >= 50 ? 'silver' : 'bronze';
            return `<div class="profile-icon-wrap level-${tier}">
                <img src="${data.profileIconUrl}" class="profile-icon-img" alt="Profile Icon">
                <span class="profile-level-badge">${lvl}</span>
            </div>`;
        })() : '';

        const MIN_GAMES = 10;
        const top3 = Object.entries(data.stats || {})
            .filter(([, s]) => s.games >= MIN_GAMES)
            .sort((a, b) => b[1].winRate - a[1].winRate)
            .slice(0, 3);

        // Podium order: 2nd (left), 1st (centre), 3rd (right)
        const podiumOrder = top3.length >= 2
            ? [top3[1], top3[0], top3[2]].filter(Boolean)
            : top3;
        const podiumRanks = top3.length >= 2 ? [2, 1, 3] : [1, 2, 3];

        const top3Html = top3.length > 0 ? `<div class="profile-top3">
            <span class="top3-label">Top champions</span>
            <div class="podium">${podiumOrder.map(([champId, s], i) => {
                const rank = podiumRanks[i];
                const champ = champions[champId];
                if (!champ) return '';
                const wrClass = s.winRate >= 55 ? 'wr-high' : s.winRate >= 50 ? 'wr-mid' : 'wr-low';
                return `<div class="podium-slot rank-${rank}">
                    <div class="podium-champ-name">${champ.name}</div>
                    <div class="podium-champ-wr ${wrClass}">${s.winRate}%</div>
                    <div class="podium-games">${s.games}g</div>
                    <img src="${champ.icon}" alt="${champ.name}" class="podium-icon">
                    <div class="podium-base"><span class="podium-rank">${rank}</span></div>
                </div>`;
            }).join('')}</div>
        </div>` : '';

        headerEl.innerHTML = `${iconHtml}<h2>${name === 'My' ? 'My' : name + "'s"} ARAM stats</h2>${top3Html}`;

        // Overall summary (exclude remakes)
        const history = data.matchHistory || [];
        const nonRemakeHistory = history.filter(m => !isRemake(m));
        let totalGames = 0, totalWins = 0;
        const statEntries = Object.entries(data.stats);
        for (const [, s] of statEntries) {
            totalGames += s.games;
            totalWins += s.wins;
        }
        const overallWr = totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0;

        summaryEl.innerHTML = `
            <div class="profile-stat"><span class="profile-stat-value">${totalGames}</span><span class="profile-stat-label">Games</span></div>
            <div class="profile-stat"><span class="profile-stat-value">${overallWr}%</span><span class="profile-stat-label">Win rate</span></div>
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
                { key: 'winRate', label: 'Win rate' },
                { key: 'kda', label: 'KDA' },
                { key: 'avgDamage', label: 'Avg damage' },
                { key: 'avgGradeNum', label: 'Grade' },
            ];
            const arrow = (key) => sortCol === key ? (sortAsc ? ' &#9650;' : ' &#9660;') : '';

            let html = `<div class="collapsible-section">
                <div class="collapsible-header" data-target="champs-body">
                    <span class="collapse-arrow">&#9660;</span>
                    <h2>Champion stats</h2>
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
        if (history.length > 0) {
            let matchHtml = `<div class="collapsible-section">
                <div class="collapsible-header" data-target="matches-body">
                    <span class="collapse-arrow">&#9660;</span>
                    <h2>Recent games</h2>
                    <span class="section-count">${history.length}</span>
                </div>
                <div class="collapsible-body" id="matches-body"><div class="scrollable-content">`;
            for (const m of history) {
                const champ = champions[m.championId];
                const champName = champ ? champ.name : 'Unknown';
                const champIcon = champ ? champ.icon : '';
                const remake = isRemake(m);
                const resultClass = remake ? 'remake' : (m.win ? 'win' : 'loss');
                const resultText = remake ? 'R' : (m.win ? 'W' : 'L');
                const kda = `${m.kills}/${m.deaths}/${m.assists}`;
                const date = new Date(m.date);
                const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                const gradeHtml = m.grade ? `<span class="match-grade grade-${m.grade[0].toLowerCase()}">${m.grade}</span>` : '';
                const surrenderHtml = (!remake && !m.win && m.surrender) ? `<span class="match-surrender">FF</span>` : '';

                matchHtml += `<div class="match-row ${resultClass}">
                    <span class="match-result ${resultClass}">${resultText}</span>
                    ${surrenderHtml}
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
        champsEl.innerHTML = '<div class="empty-note">Couldn\'t load your stats. Make sure the League Client is open, then try again.</div>';
    }
}

init();
