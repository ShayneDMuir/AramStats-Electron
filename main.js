const { app, BrowserWindow, screen } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const http = require('http');
const express = require('express');
const WebSocket = require('ws');
require('dotenv').config({ quiet: true });

// Auto-updater configuration
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

const { DataDragon } = require('./src/data-dragon');
const { RiotApi } = require('./src/riot-api');
const { AramStats } = require('./src/aram-stats');
const { LcuClient } = require('./src/lcu');
const { getBuildByChampionKey } = require('./src/aram-builds');
const { BuildFetcher } = require('./src/build-fetcher');
const { AugmentFetcher } = require('./src/augment-fetcher');

const CHANGELOG = {
    '1.0.9': [
        'New frosted-glass look, styled after the Howling Abyss',
        'Tier list cards are tinted with each champion\'s colours',
        'S-tier champions glow so they stand out at a glance',
        'Tier list cards can be opened with the keyboard',
    ],
    '1.0.8': [
        'Fixed live tier list and builds: op.gg moved its ARAM pages, so they had stopped loading',
        'Build pick/win rates show again (were showing 0% after an op.gg layout change)',
        'Skill orders now come from live op.gg data instead of a fixed list',
        'Fixed builds for Wukong, LeBlanc and Bel\'Veth, and added Ambessa, Locke, Yunara and Zaahen',
        'Fallback builds updated for the current patch (removed items replaced)',
        'Updated to Electron 45 and latest Express, dotenv and auto-updater',
        'App now starts even when Riot Data Dragon is unreachable, using cached champion data',
        'Fixed auto-update downloads (the update file name didn\'t match what the updater looked for)',
        'Item data refreshes when a new patch drops instead of waiting for the cache to expire',
    ],
    '1.0.7': [
        'Surrender (FF) indicator on losses in match history',
        'Single Refresh Stats button in profile now refreshes both tier data and match history',
        'Change notes popup on app update',
    ],
    '1.0.6': [
        'Team-balance-aware swap suggestions — considers damage type, roles, and frontline needs',
        'Suggestion banner now explains why to swap (e.g. "team is heavy AD, needs AP")',
        'Starter items shown in build recommendations',
        'Builds and augments displayed side-by-side',
        'Remakes flagged in match history instead of counting as losses',
    ],
    '1.0.5': [
        'Fixed zombie Electron processes on quit',
    ],
    '1.0.4': [
        'ARAM Mayhem augment suggestions per champion',
    ],
};

let mainWindow;
let overlayWindow;
let server;
let gameTimePoller = null;
let currentGameTime = null;

function startServer() {
    const expressApp = express();
    server = http.createServer(expressApp);
    const wss = new WebSocket.Server({ server });

    expressApp.use(express.static(path.join(__dirname, 'public')));

    // Serve shared champion-classes module for browser use
    expressApp.get('/champion-classes.js', (req, res) => {
        res.sendFile(path.join(__dirname, 'src', 'champion-classes.js'));
    });

    const dataDragon = new DataDragon();
    const riotApi = new RiotApi(process.env.RIOT_API_KEY, process.env.REGION || 'oc1');
    const aramStats = new AramStats(riotApi, dataDragon);
    const lcuClient = new LcuClient();

    function broadcast(type, data) {
        const msg = JSON.stringify({ type, data });
        wss.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) client.send(msg);
        });
    }

    lcuClient.on('connected', () => {
        broadcast('lcu:status', { connected: true });
        // Auto-refresh personal stats from LCU match history
        setTimeout(async () => {
            if (Object.keys(aramStats.getPersonalStats()).length === 0) {
                console.log('Auto-refreshing personal stats from LCU...');
                const matches = await lcuClient.getAramMatchHistory();
                if (matches.length > 0) {
                    aramStats.processMatches(matches);
                    console.log(`Loaded ${matches.length} ARAM games from League Client`);
                }
            }
        }, 2000);
    });

    lcuClient.on('disconnected', () => {
        broadcast('lcu:status', { connected: false });
        destroyOverlay();
    });
    lcuClient.on('champ-select', (session) => {
        const you = session.myTeam.find(p => p.isLocalPlayer);
        const yourChampId = you ? you.championId : 0;
        const benchIds = session.benchChampions.map(b => b.championId).filter(id => id > 0);
        const teamIds = session.myTeam.map(p => p.championId).filter(id => id > 0);
        session.suggestion = aramStats.getSuggestion(yourChampId, benchIds, teamIds);
        session.benchRanked = aramStats.rankChampions(benchIds);
        broadcast('champ-select:update', session);
    });
    lcuClient.on('champ-select-end', () => broadcast('champ-select:end', {}));
    lcuClient.on('game-end', async ({ gameId, grade }) => {
        destroyOverlay();
        // Fetch the just-completed game from match history before applying grade
        try {
            const matches = await lcuClient.getAramMatchHistory();
            if (matches.length > 0) {
                aramStats.processMatches(matches);
                console.log(`Auto-fetched ${matches.length} game(s) after match`);
            }
        } catch (e) {
            console.log('Failed to auto-fetch post-game match:', e.message);
        }
        if (grade) {
            aramStats.setMatchGrade(gameId, grade);
            console.log(`Game ${gameId} grade: ${grade}`);
        }
        broadcast('profile:updated', {});
    });
    // Overlay disabled for now
    // lcuClient.on('game-start', () => {
    //     console.log('Game started — launching relic timer overlay');
    //     createOverlay();
    //     startGameTimePolling();
    // });

    expressApp.get('/api/version', (req, res) => {
        const version = app.getVersion();
        res.json({ version, notes: CHANGELOG[version] || [] });
    });

    expressApp.get('/api/champions', (req, res) => res.json(dataDragon.getChampionMap()));
    expressApp.get('/api/tiers', async (req, res) => {
        try { res.json(await aramStats.getAllTiers()); }
        catch (e) { res.json({}); }
    });
    let buildFetcher = null;
    let augmentFetcher = null;

    expressApp.get('/api/augments/:championId', async (req, res) => {
        const champKey = parseInt(req.params.championId);
        if (augmentFetcher) {
            try {
                const augments = await augmentFetcher.getAugments(champKey);
                return res.json(augments);
            } catch (e) {
                console.error('AugmentFetcher error:', e.message);
            }
        }
        res.json({ prismatic: [], gold: [], silver: [] });
    });

    expressApp.get('/api/build/:championId', async (req, res) => {
        const champKey = parseInt(req.params.championId);
        if (buildFetcher) {
            try {
                const build = await buildFetcher.getBuild(champKey);
                return res.json(build);
            } catch (e) {
                console.error('BuildFetcher error:', e.message);
            }
        }
        res.json(getBuildByChampionKey(champKey, dataDragon));
    });

    expressApp.get('/api/profile', (req, res) => {
        const stats = aramStats.getPersonalStats();
        const matchHistory = aramStats.getMatchHistory();
        const summonerName = lcuClient.getSummonerName();
        const profileIconId = lcuClient.getProfileIconId();
        const summonerLevel = lcuClient.getSummonerLevel();
        const profileIconUrl = profileIconId ? dataDragon.getProfileIconUrl(profileIconId) : null;
        res.json({ stats, matchHistory, summonerName, profileIconUrl, summonerLevel });
    });

    expressApp.post('/api/profile/refresh', async (req, res) => {
        if (!lcuClient.connected) {
            return res.status(400).json({ error: 'Not connected to League Client' });
        }
        try {
            const matches = await lcuClient.getAramMatchHistory();
            const count = aramStats.processMatches(matches);
            const total = aramStats.getMatchHistory().length;
            res.json({ success: true, newGames: count, total });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    expressApp.get('/api/game-time', (req, res) => {
        if (currentGameTime !== null) {
            res.json({ gameTime: currentGameTime });
        } else {
            res.status(404).json({ error: 'Not in game' });
        }
    });

    expressApp.post('/api/refresh', async (req, res) => {
        try {
            // Clear build cache
            if (buildFetcher) buildFetcher.cache = {};
            // Fetch fresh tier data from op.gg
            const count = await aramStats.refreshTierData();
            res.json({ success: true, champions: count });
        } catch (e) {
            console.error('Refresh failed:', e.message);
            res.status(500).json({ success: false, error: e.message });
        }
    });

    return new Promise(async (resolve) => {
        console.log('Loading champion data...');
        try {
            await dataDragon.init();
            console.log(`Loaded ${Object.keys(dataDragon.getChampionMap()).length} champions`);
        } catch (e) {
            // Start anyway so the window isn't stuck blank; champion data loads on next launch
            console.error('Failed to load champion data:', e.message);
        }

        buildFetcher = new BuildFetcher(dataDragon, getBuildByChampionKey);
        console.log('Build fetcher ready (will fetch from op.gg on demand)');

        augmentFetcher = new AugmentFetcher(dataDragon);
        console.log('Augment fetcher ready (will fetch from arammayhem.com on demand)');

        // Fetch live tier data on startup if no cache exists
        if (Object.keys(aramStats.tierData).length === 0) {
            aramStats.refreshTierData().catch(e =>
                console.error('Initial tier fetch failed:', e.message)
            );
        }

        const port = process.env.PORT || 3000;
        server.listen(port, () => {
            console.log(`Server running on port ${port}`);
            resolve(port);
        });

        lcuClient.start();
        console.log('Watching for League Client...');
    });
}

function createWindow(port) {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        backgroundColor: '#030b12',
        title: 'ARAM Stats',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    mainWindow.loadURL(`http://localhost:${port}`);
    mainWindow.on('closed', () => { mainWindow = null; });
}

function createOverlay() {
    if (overlayWindow) return;
    const port = server?.address()?.port || process.env.PORT || 3000;
    const display = screen.getPrimaryDisplay();
    const { width } = display.workAreaSize;

    overlayWindow = new BrowserWindow({
        width: 140,
        height: 70,
        x: width - 160,
        y: 20,
        transparent: true,
        alwaysOnTop: true,
        frame: false,
        skipTaskbar: true,
        resizable: false,
        focusable: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    overlayWindow.setIgnoreMouseEvents(true);
    overlayWindow.loadURL(`http://localhost:${port}/overlay.html?port=${port}`);
    overlayWindow.on('closed', () => { overlayWindow = null; });
}

function destroyOverlay() {
    stopGameTimePolling();
    if (overlayWindow) {
        overlayWindow.close();
        overlayWindow = null;
    }
}

function startGameTimePolling() {
    stopGameTimePolling();
    const https = require('https');
    const agent = new https.Agent({ rejectUnauthorized: false });

    gameTimePoller = setInterval(async () => {
        try {
            const fetch = require('node-fetch');
            const res = await fetch('https://127.0.0.1:2999/liveclientdata/gamestats', { agent });
            if (res.ok) {
                const data = await res.json();
                currentGameTime = data.gameTime;
            }
        } catch (e) {
            // Game API not ready yet, keep polling
        }
    }, 1000);
}

function stopGameTimePolling() {
    if (gameTimePoller) {
        clearInterval(gameTimePoller);
        gameTimePoller = null;
    }
    currentGameTime = null;
}

app.whenReady().then(async () => {
    const port = await startServer();
    createWindow(port);

    // Check for updates after window is ready
    autoUpdater.checkForUpdatesAndNotify();
});

// Auto-updater events
autoUpdater.on('checking-for-update', () => {
    console.log('Checking for updates...');
});

autoUpdater.on('update-available', (info) => {
    console.log('Update available:', info.version);
});

autoUpdater.on('update-not-available', () => {
    console.log('App is up to date');
});

autoUpdater.on('download-progress', (progress) => {
    console.log(`Download progress: ${Math.round(progress.percent)}%`);
});

autoUpdater.on('update-downloaded', (info) => {
    console.log('Update downloaded. Will install on quit.');
});

autoUpdater.on('error', (err) => {
    console.log('Auto-updater error:', err.message);
});

app.on('window-all-closed', () => {
    if (server) server.close();
    app.quit();
});

// Force-exit on quit to prevent zombie Electron renderer/GPU processes
app.on('quit', () => {
    if (server) server.close();
    setTimeout(() => process.exit(0), 1000);
});
