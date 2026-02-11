const fetch = require('node-fetch');

class RiotApi {
    constructor(apiKey, region = 'oc1') {
        this.apiKey = apiKey;
        this.region = region;
        this.platformUrl = `https://${region}.api.riotgames.com`;
        // OCE uses SEA regional route for match-v5
        this.regionalUrl = 'https://sea.api.riotgames.com';
        this.lastRequestTime = 0;
        this.requestCount = 0;
        this.windowStart = Date.now();
    }

    async request(url) {
        // Rate limiting: max 20 req/s, 100 req/2min (dev key)
        const now = Date.now();

        // Reset 2-minute window
        if (now - this.windowStart > 120000) {
            this.requestCount = 0;
            this.windowStart = now;
        }

        // Wait if too many requests in window
        if (this.requestCount >= 95) {
            const waitTime = 120000 - (now - this.windowStart) + 1000;
            if (waitTime > 0) {
                await new Promise(r => setTimeout(r, waitTime));
                this.requestCount = 0;
                this.windowStart = Date.now();
            }
        }

        // Min 55ms between requests (< 20/s)
        const elapsed = Date.now() - this.lastRequestTime;
        if (elapsed < 55) {
            await new Promise(r => setTimeout(r, 55 - elapsed));
        }

        this.lastRequestTime = Date.now();
        this.requestCount++;

        const res = await fetch(url, {
            headers: { 'X-Riot-Token': this.apiKey }
        });

        if (res.status === 429) {
            const retryAfter = parseInt(res.headers.get('Retry-After') || '5') * 1000;
            console.log(`Rate limited, waiting ${retryAfter}ms`);
            await new Promise(r => setTimeout(r, retryAfter));
            return this.request(url);
        }

        if (!res.ok) {
            throw new Error(`Riot API ${res.status}: ${res.statusText} (${url})`);
        }

        return res.json();
    }

    async getSummonerByPuuid(puuid) {
        return this.request(`${this.platformUrl}/lol/summoner/v4/summoners/by-puuid/${puuid}`);
    }

    async getSummonerByRiotId(gameName, tagLine) {
        const account = await this.request(
            `${this.regionalUrl}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
        );
        return account;
    }

    async getAramMatchIds(puuid, count = 50) {
        return this.request(
            `${this.regionalUrl}/lol/match/v5/matches/by-puuid/${puuid}/ids?queue=450&count=${count}`
        );
    }

    async getMatch(matchId) {
        return this.request(`${this.regionalUrl}/lol/match/v5/matches/${matchId}`);
    }
}

module.exports = { RiotApi };
