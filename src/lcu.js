const EventEmitter = require('events');

class LcuClient extends EventEmitter {
    constructor() {
        super();
        this.polling = false;
        this.connected = false;
        this.currentPuuid = null;
        this.currentSummonerId = null;
        this.summonerName = null;
        this.credentials = null;
        this.ws = null;
    }

    start() {
        this.polling = true;
        this.poll();
    }

    stop() {
        this.polling = false;
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
    }

    getCurrentPuuid() {
        return this.currentPuuid;
    }

    getSummonerName() {
        return this.summonerName || null;
    }

    async getAramMatchHistory(knownMatchIds = null) {
        if (!this.currentPuuid) return [];
        const ARAM_QUEUES = new Set([450, 2400]);
        const PAGE_SIZE = 100;
        const allMatches = [];
        let begIndex = 0;
        let hitKnown = false;

        try {
            while (true) {
                const endIndex = begIndex + PAGE_SIZE - 1;
                console.log(`Fetching match history ${begIndex}-${endIndex}...`);
                const data = await this.lcuRequest(
                    `/lol-match-history/v1/products/lol/${this.currentPuuid}/matches?begIndex=${begIndex}&endIndex=${endIndex}`
                );
                if (!data || !data.games || !data.games.games || data.games.games.length === 0) break;

                for (const g of data.games.games) {
                    if (!ARAM_QUEUES.has(g.queueId)) continue;

                    // Stop if we've already cached this match
                    if (knownMatchIds && knownMatchIds.has(g.gameId)) {
                        hitKnown = true;
                        break;
                    }

                    const identity = g.participantIdentities.find(
                        pi => pi.player && pi.player.puuid === this.currentPuuid
                    );
                    if (!identity) continue;
                    const participant = g.participants.find(
                        p => p.participantId === identity.participantId
                    );
                    if (!participant) continue;

                    allMatches.push({
                        matchId: g.gameId,
                        championId: participant.championId,
                        win: participant.stats.win,
                        kills: participant.stats.kills,
                        deaths: participant.stats.deaths,
                        assists: participant.stats.assists,
                        damage: participant.stats.totalDamageDealtToChampions,
                        date: g.gameCreation,
                    });
                }

                if (hitKnown) break;
                // If we got fewer games than requested, we've reached the end
                if (data.games.games.length < PAGE_SIZE) break;
                begIndex += PAGE_SIZE;
            }

            if (knownMatchIds && knownMatchIds.size > 0) {
                console.log(`Found ${allMatches.length} new ARAM games`);
            } else {
                console.log(`Found ${allMatches.length} ARAM games total`);
            }
            return allMatches;
        } catch (e) {
            console.error('LCU match history error:', e.message);
            return allMatches; // Return whatever we got so far
        }
    }

    // Make a request to the LCU REST API
    async lcuRequest(endpoint) {
        if (!this.credentials) return null;
        const https = require('https');
        const agent = new https.Agent({ rejectUnauthorized: false });
        const fetch = require('node-fetch');
        const res = await fetch(
            `https://127.0.0.1:${this.credentials.port}${endpoint}`,
            {
                headers: { Authorization: `Basic ${Buffer.from(`riot:${this.credentials.password}`).toString('base64')}` },
                agent
            }
        );
        if (!res.ok) return null;
        return res.json();
    }

    async poll() {
        while (this.polling) {
            try {
                const { authenticate, createWebSocketConnection } = await import('league-connect');

                this.credentials = await authenticate({ awaitConnection: false });
                if (!this.connected) {
                    this.connected = true;
                    this.emit('connected');

                    // Get current summoner
                    try {
                        const summoner = await this.lcuRequest('/lol-summoner/v1/current-summoner');
                        if (summoner) {
                            this.currentPuuid = summoner.puuid;
                            this.currentSummonerId = summoner.summonerId;
                            this.summonerName = summoner.gameName || summoner.displayName || null;
                            console.log(`Logged in as: ${this.summonerName}`);
                        }
                    } catch (e) {
                        console.log('Could not get summoner info:', e.message);
                    }
                }

                // Set up WebSocket for champ select events
                if (!this.ws) {
                    try {
                        this.ws = await createWebSocketConnection(this.credentials);
                        let inChampSelect = false;

                        // Listen for end-of-game to capture grade
                        this.ws.subscribe('/lol-gameflow/v1/gameflow-phase', async (phase) => {
                            if (phase === 'EndOfGame') {
                                try {
                                    const mastery = await this.lcuRequest('/lol-end-of-game/v1/champion-mastery-updates');
                                    const eog = await this.lcuRequest('/lol-end-of-game/v1/eog-stats-block');
                                    if (mastery && eog) {
                                        this.emit('game-end', {
                                            gameId: eog.gameId,
                                            grade: mastery.grade || null,
                                        });
                                    }
                                } catch (e) {
                                    console.log('Failed to get end-of-game grade:', e.message);
                                }
                            }
                        });

                        this.ws.subscribe('/lol-champ-select/v1/session', (data, event) => {
                            if (event.eventType === 'Delete') {
                                if (inChampSelect) {
                                    inChampSelect = false;
                                    this.emit('champ-select-end');
                                }
                                return;
                            }

                            inChampSelect = true;

                            // Find which cell is the local player
                            const localCellId = data.localPlayerCellId;

                            const session = {
                                localCellId,
                                myTeam: (data.myTeam || []).map(p => ({
                                    championId: p.championId,
                                    summonerId: p.summonerId,
                                    cellId: p.cellId,
                                    isLocalPlayer: p.cellId === localCellId
                                })),
                                theirTeam: (data.theirTeam || []).map(p => ({
                                    championId: p.championId,
                                    summonerId: p.summonerId,
                                    cellId: p.cellId
                                })),
                                // Bench champions available to swap in ARAM
                                benchChampions: (data.benchChampions || []).map(b => ({
                                    championId: b.championId
                                })),
                                // Rerolls remaining
                                rerollsRemaining: data.rerollsRemaining || 0
                            };
                            this.emit('champ-select', session);
                        });

                        this.ws.on('close', () => {
                            this.ws = null;
                            this.connected = false;
                            this.emit('disconnected');
                        });
                    } catch (e) {
                        console.log('WebSocket connection failed:', e.message);
                    }
                }

                await new Promise(r => setTimeout(r, 5000));
            } catch (e) {
                if (this.connected) {
                    this.connected = false;
                    this.ws = null;
                    this.credentials = null;
                    this.emit('disconnected');
                }
                await new Promise(r => setTimeout(r, 5000));
            }
        }
    }
}

module.exports = { LcuClient };
