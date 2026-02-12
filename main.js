const { app, BrowserWindow } = require('electron');
const path = require('path');
const http = require('http');
const express = require('express');
const WebSocket = require('ws');
require('dotenv').config();

const { DataDragon } = require('./src/data-dragon');
const { RiotApi } = require('./src/riot-api');
const { AramStats } = require('./src/aram-stats');
const { LcuClient } = require('./src/lcu');
const { getBuildByChampionKey } = require('./src/aram-builds');
const { BuildFetcher } = require('./src/build-fetcher');

let mainWindow;
let server;

function startServer() {
    const expressApp = express();
    server = http.createServer(expressApp);
    const wss = new WebSocket.Server({ server });

    expressApp.use(express.static(path.join(__dirname, 'public')));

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
                const matches = await lcuClient.getAramMatchHistory(100);
                if (matches.length > 0) {
                    aramStats.processMatches(matches);
                    console.log(`Loaded ${matches.length} ARAM games from League Client`);
                }
            }
        }, 2000);
    });
    lcuClient.on('disconnected', () => broadcast('lcu:status', { connected: false }));
    lcuClient.on('champ-select', (session) => {
        const you = session.myTeam.find(p => p.isLocalPlayer);
        const yourChampId = you ? you.championId : 0;
        const benchIds = session.benchChampions.map(b => b.championId).filter(id => id > 0);
        session.suggestion = aramStats.getSuggestion(yourChampId, benchIds);
        session.benchRanked = aramStats.rankChampions(benchIds);
        broadcast('champ-select:update', session);
    });
    lcuClient.on('champ-select-end', () => broadcast('champ-select:end', {}));

    expressApp.get('/api/champions', (req, res) => res.json(dataDragon.getChampionMap()));
    expressApp.get('/api/tiers', async (req, res) => {
        try { res.json(await aramStats.getAllTiers()); }
        catch (e) { res.json({}); }
    });
    let buildFetcher = null;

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
        res.json({ stats, matchHistory, summonerName });
    });

    expressApp.post('/api/profile/refresh', async (req, res) => {
        if (!lcuClient.connected) {
            return res.status(400).json({ error: 'Not connected to League Client' });
        }
        try {
            const matches = await lcuClient.getAramMatchHistory(100);
            if (matches.length === 0) {
                return res.json({ success: true, count: 0, message: 'No ARAM matches found' });
            }
            const count = aramStats.processMatches(matches);
            res.json({ success: true, count });
        } catch (e) {
            res.status(500).json({ error: e.message });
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
        await dataDragon.init();
        console.log(`Loaded ${Object.keys(dataDragon.getChampionMap()).length} champions`);

        buildFetcher = new BuildFetcher(dataDragon, getBuildByChampionKey);
        console.log('Build fetcher ready (will fetch from op.gg on demand)');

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
        backgroundColor: '#0f0f1a',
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

app.whenReady().then(async () => {
    const port = await startServer();
    createWindow(port);
});

app.on('window-all-closed', () => {
    if (server) server.close();
    app.quit();
});
