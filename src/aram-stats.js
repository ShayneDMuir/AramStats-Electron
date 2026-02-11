const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PERSONAL_CACHE = path.join(DATA_DIR, 'personal-stats.json');

// ARAM win rates sourced from lolalytics patch 16.3
// Champion key (string ID like "Aatrox") -> win rate
const ARAM_WIN_RATES = {
    Aatrox:52.2,Ahri:51.8,Akali:49.5,Akshan:50.8,Alistar:53.9,Amumu:54.1,Anivia:53.5,
    Annie:52.3,Aphelios:50.1,Ashe:53.2,AurelionSol:51.6,Aurora:50.3,Azir:47.8,Bard:52.1,
    BelVeth:55.4,Blitzcrank:52.8,Brand:53.7,Braum:55.2,Briar:56.6,Caitlyn:51.2,Camille:50.5,
    Cassiopeia:51.4,Chogath:53.1,Corki:50.9,Darius:52.7,Diana:52.4,Draven:50.3,DrMundo:54.3,
    Ekko:50.8,Elise:49.1,Evelynn:47.5,Ezreal:50.2,Fiddlesticks:53.8,Fiora:49.8,Fizz:50.1,
    Galio:53.4,Gangplank:50.6,Garen:53.5,Gnar:51.7,Gragas:52.1,Graves:50.4,Gwen:55.8,
    Hecarim:53.2,Heimerdinger:52.6,Hwei:50.7,Illaoi:54.7,Irelia:54.2,Ivern:48.9,Janna:52.8,
    JarvanIV:52.5,Jax:55.3,Jayce:50.1,Jhin:52.4,Jinx:55.6,Kaisa:51.9,Kalista:53.8,
    Karma:51.3,Karthus:53.1,Kassadin:49.2,Katarina:50.4,Kayle:51.7,Kayn:51.8,Kennen:52.3,
    Khazix:50.9,Kindred:51.2,Kled:52.4,KogMaw:53.7,KSante:49.3,LeBlanc:48.7,LeeSin:49.8,
    Leona:54.5,Lillia:52.3,Lissandra:52.8,Lucian:50.6,Lulu:53.1,Lux:52.9,Malphite:54.8,
    Malzahar:53.2,Maokai:55.7,MasterYi:51.4,Milio:53.6,MissFortune:53.4,Mordekaiser:56.2,
    Morgana:53.1,Naafiri:51.2,Nami:56.3,Nasus:52.8,Nautilus:55.3,Neeko:53.1,Nidalee:49.4,
    Nilah:52.7,Nocturne:51.8,Nunu:52.1,Olaf:57.2,Orianna:51.3,Ornn:53.4,Pantheon:52.1,
    Poppy:53.8,Pyke:50.9,Qiyana:48.5,Quinn:50.7,Rakan:52.4,Rammus:51.2,RekSai:55.8,
    Rell:53.1,Renata:52.6,Renekton:52.8,Rengar:49.7,Riven:50.2,Rumble:52.5,Ryze:48.1,
    Samira:55.3,Sejuani:54.1,Senna:52.8,Seraphine:54.2,Sett:54.5,Shaco:49.3,Shen:53.7,
    Shyvana:52.4,Singed:52.1,Sion:54.6,Sivir:52.3,Skarner:51.8,Smolder:50.4,Sona:55.8,
    Soraka:56.0,Swain:54.3,Sylas:51.2,Syndra:50.8,TahmKench:55.6,Taliyah:50.3,Talon:49.6,
    Taric:54.8,Teemo:53.9,Thresh:51.7,Tristana:51.4,Trundle:53.2,Tryndamere:50.1,
    TwistedFate:50.4,Twitch:52.1,Udyr:52.3,Urgot:53.4,Varus:52.1,Vayne:50.3,Veigar:53.5,
    Velkoz:53.8,Vex:52.1,Vi:52.7,Viego:51.3,Viktor:55.4,Vladimir:51.8,Volibear:54.1,
    Warwick:53.5,Wukong:53.1,Xayah:55.2,Xerath:52.7,XinZhao:56.2,Yasuo:49.8,Yone:50.1,
    Yorick:53.4,Yuumi:50.3,Zac:53.9,Zed:48.9,Zeri:49.1,Ziggs:53.2,Zilean:54.3,
    Zoe:50.4,Zyra:53.7
};

// ARAM pick rates sourced from lolalytics patch 16.3 (percentage)
const ARAM_PICK_RATES = {
    Aatrox:7.1,Ahri:10.2,Akali:8.4,Akshan:3.8,Alistar:4.2,Amumu:4.5,Anivia:5.1,
    Annie:4.3,Aphelios:3.2,Ashe:9.8,AurelionSol:4.7,Aurora:5.3,Azir:3.1,Bard:3.9,
    BelVeth:4.8,Blitzcrank:7.6,Brand:8.9,Braum:3.4,Briar:6.2,Caitlyn:7.8,Camille:4.1,
    Cassiopeia:3.5,Chogath:4.2,Corki:3.6,Darius:6.8,Diana:6.4,Draven:5.1,DrMundo:4.3,
    Ekko:6.7,Elise:2.8,Evelynn:3.4,Ezreal:11.2,Fiddlesticks:5.6,Fiora:4.8,Fizz:6.1,
    Galio:4.7,Gangplank:4.2,Garen:5.9,Gnar:3.6,Gragas:4.1,Graves:5.3,Gwen:4.4,
    Hecarim:5.1,Heimerdinger:4.2,Hwei:5.8,Illaoi:4.6,Irelia:7.2,Ivern:2.1,Janna:4.8,
    JarvanIV:4.3,Jax:6.4,Jayce:5.2,Jhin:9.1,Jinx:10.8,Kaisa:9.5,Kalista:3.7,
    Karma:6.3,Karthus:7.4,Kassadin:4.6,Katarina:7.8,Kayle:3.9,Kayn:5.7,Kennen:3.8,
    Khazix:5.9,Kindred:3.4,Kled:2.9,KogMaw:4.8,KSante:3.2,LeBlanc:5.3,LeeSin:7.1,
    Leona:5.4,Lillia:4.7,Lissandra:4.5,Lucian:7.6,Lulu:5.8,Lux:13.4,Malphite:7.2,
    Malzahar:5.1,Maokai:4.3,MasterYi:6.8,Milio:4.5,MissFortune:9.3,Mordekaiser:5.6,
    Morgana:7.4,Naafiri:3.8,Nami:5.2,Nasus:5.7,Nautilus:4.9,Neeko:4.6,Nidalee:5.8,
    Nilah:3.9,Nocturne:4.1,Nunu:3.7,Olaf:3.4,Orianna:4.8,Ornn:3.1,Pantheon:5.6,
    Poppy:4.2,Pyke:7.3,Qiyana:3.5,Quinn:2.7,Rakan:4.1,Rammus:3.3,RekSai:2.4,
    Rell:3.2,Renata:3.6,Renekton:4.8,Rengar:4.3,Riven:5.4,Rumble:3.7,Ryze:3.9,
    Samira:7.8,Sejuani:3.6,Senna:6.7,Seraphine:7.1,Sett:6.2,Shaco:4.9,Shen:3.8,
    Shyvana:3.5,Singed:3.1,Sion:4.6,Sivir:5.3,Skarner:3.2,Smolder:5.4,Sona:8.7,
    Soraka:7.9,Swain:5.8,Sylas:6.4,Syndra:5.7,TahmKench:3.4,Taliyah:3.6,Talon:5.1,
    Taric:2.8,Teemo:8.3,Thresh:5.6,Tristana:5.9,Trundle:3.4,Tryndamere:5.1,
    TwistedFate:4.7,Twitch:5.8,Udyr:3.5,Urgot:3.8,Varus:7.6,Vayne:6.9,Veigar:8.2,
    Velkoz:5.4,Vex:5.1,Vi:4.7,Viego:5.3,Viktor:4.2,Vladimir:5.6,Volibear:4.3,
    Warwick:4.1,Wukong:4.4,Xayah:5.1,Xerath:7.8,XinZhao:3.2,Yasuo:9.6,Yone:8.4,
    Yorick:3.1,Yuumi:5.7,Zac:4.2,Zed:8.1,Zeri:3.7,Ziggs:6.8,Zilean:4.5,
    Zoe:4.8,Zyra:5.3
};

class AramStats {
    constructor(riotApi, dataDragon) {
        this.riotApi = riotApi;
        this.dataDragon = dataDragon;
        this.personalStats = {};

        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        if (fs.existsSync(PERSONAL_CACHE)) {
            this.personalStats = JSON.parse(fs.readFileSync(PERSONAL_CACHE, 'utf-8'));
        }
    }

    // Get tier for a champion by numeric key
    getTier(championId) {
        const champ = this.dataDragon.getChampion(championId);
        if (!champ) return { winRate: 50, pickRate: 0, tier: 'B' };

        const wr = ARAM_WIN_RATES[champ.id] || 50;
        const pr = ARAM_PICK_RATES[champ.id] || 0;
        const tier = wr >= 55 ? 'S' : wr >= 53 ? 'A' : wr >= 51 ? 'B' : wr >= 49 ? 'C' : 'D';
        return { winRate: wr, pickRate: pr, tier };
    }

    // Rank a list of champion IDs from best to worst
    rankChampions(championIds) {
        return championIds
            .map(id => ({ championId: id, ...this.getTier(id) }))
            .sort((a, b) => b.winRate - a.winRate);
    }

    // Get suggestion: should you keep your champ or swap?
    getSuggestion(yourChampId, benchChampIds) {
        const yours = this.getTier(yourChampId);
        const ranked = this.rankChampions(benchChampIds);
        const best = ranked[0];

        if (!best || yourChampId === 0) {
            return { action: 'wait', message: 'Waiting for champion...' };
        }

        const diff = best.winRate - yours.winRate;
        if (diff >= 3) {
            const champ = this.dataDragon.getChampion(best.championId);
            return {
                action: 'swap',
                message: `Swap to ${champ ? champ.name : 'Unknown'} (${best.winRate}% WR)`,
                target: best
            };
        } else if (diff >= 1) {
            const champ = this.dataDragon.getChampion(best.championId);
            return {
                action: 'consider',
                message: `Consider ${champ ? champ.name : 'Unknown'} (${best.winRate}% vs your ${yours.winRate}%)`,
                target: best
            };
        } else {
            return {
                action: 'keep',
                message: `Keep your champion (${yours.winRate}% WR)`,
                target: null
            };
        }
    }

    async getAllTiers() {
        const champions = this.dataDragon.getChampionMap();
        const result = {};

        for (const [id, champ] of Object.entries(champions)) {
            const personal = this.personalStats[id] || null;
            const tier = this.getTier(parseInt(id));

            result[id] = { champion: champ, tier, personal };
        }

        return result;
    }

    async refreshPersonalStats(puuid) {
        console.log('Fetching ARAM match history...');
        try {
            const matchIds = await this.riotApi.getAramMatchIds(puuid, 100);
            console.log(`Found ${matchIds.length} ARAM matches`);

            const champStats = {};
            for (let i = 0; i < matchIds.length; i++) {
                try {
                    const match = await this.riotApi.getMatch(matchIds[i]);
                    const participant = match.info.participants.find(p => p.puuid === puuid);
                    if (!participant) continue;

                    const champId = participant.championId;
                    if (!champStats[champId]) {
                        champStats[champId] = { wins: 0, games: 0, kills: 0, deaths: 0, assists: 0, damage: 0 };
                    }

                    const s = champStats[champId];
                    s.games++;
                    if (participant.win) s.wins++;
                    s.kills += participant.kills;
                    s.deaths += participant.deaths;
                    s.assists += participant.assists;
                    s.damage += participant.totalDamageDealtToChampions;

                    if ((i + 1) % 10 === 0) console.log(`Processed ${i + 1}/${matchIds.length} matches`);
                } catch (e) {
                    console.log(`Error fetching match ${matchIds[i]}: ${e.message}`);
                }
            }

            this.personalStats = {};
            for (const [champId, stats] of Object.entries(champStats)) {
                this.personalStats[champId] = {
                    games: stats.games,
                    wins: stats.wins,
                    winRate: Math.round((stats.wins / stats.games) * 100),
                    avgKda: stats.deaths > 0 ? ((stats.kills + stats.assists) / stats.deaths).toFixed(2) : 'Perfect',
                    avgKills: (stats.kills / stats.games).toFixed(1),
                    avgDeaths: (stats.deaths / stats.games).toFixed(1),
                    avgAssists: (stats.assists / stats.games).toFixed(1),
                    avgDamage: Math.round(stats.damage / stats.games)
                };
            }

            fs.writeFileSync(PERSONAL_CACHE, JSON.stringify(this.personalStats, null, 2));
            console.log('Personal stats updated');
        } catch (e) {
            console.error('Error refreshing personal stats:', e.message);
        }
    }
}

module.exports = { AramStats };
