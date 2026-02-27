const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const { app } = require('electron');
const { getDamageType, getRole, analyzeTeamComp } = require('./champion-classes');

// Use userData for packaged app (writable), local data folder for dev
const isPackaged = app && app.isPackaged;
const DATA_DIR = isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(__dirname, '..', 'data');
const PERSONAL_CACHE = path.join(DATA_DIR, 'personal-stats.json');
const MATCH_HISTORY_CACHE = path.join(DATA_DIR, 'match-history.json');
const TIERS_CACHE = path.join(DATA_DIR, 'tiers-cache.json');

// Migrate data from old app-bundled location to userData on update
function migrateOldData() {
    if (!isPackaged) return;
    const oldDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(oldDir) || oldDir === DATA_DIR) return;

    const oldMatchHistory = path.join(oldDir, 'match-history.json');
    if (!fs.existsSync(oldMatchHistory)) return;

    console.log('Found old data directory, migrating...');
    try {
        // Merge match history — keep whichever has more unique games
        const oldMatches = JSON.parse(fs.readFileSync(oldMatchHistory, 'utf-8'));
        let currentMatches = [];
        if (fs.existsSync(MATCH_HISTORY_CACHE)) {
            try { currentMatches = JSON.parse(fs.readFileSync(MATCH_HISTORY_CACHE, 'utf-8')); } catch (e) {}
        }

        // Merge by deduplicating on matchId
        const byId = new Map();
        for (const m of oldMatches) byId.set(m.matchId, m);
        for (const m of currentMatches) byId.set(m.matchId, m); // current wins ties (has newer grades etc)
        const merged = [...byId.values()].sort((a, b) => b.date - a.date);

        if (merged.length > currentMatches.length) {
            fs.writeFileSync(MATCH_HISTORY_CACHE, JSON.stringify(merged, null, 2));
            console.log(`Migrated match history: ${oldMatches.length} old + ${currentMatches.length} current = ${merged.length} unique games`);

            // Rebuild personal stats from merged matches
            const champStats = {};
            for (const m of merged) {
                const cid = m.championId;
                if (!champStats[cid]) champStats[cid] = { wins: 0, games: 0, kills: 0, deaths: 0, assists: 0, damage: 0 };
                const s = champStats[cid];
                s.games++;
                if (m.win) s.wins++;
                s.kills += m.kills;
                s.deaths += m.deaths;
                s.assists += m.assists;
                s.damage += m.damage;
            }
            const personalStats = {};
            for (const [champId, stats] of Object.entries(champStats)) {
                personalStats[champId] = {
                    games: stats.games,
                    wins: stats.wins,
                    winRate: Math.round((stats.wins / stats.games) * 100),
                    avgKda: stats.deaths > 0 ? ((stats.kills + stats.assists) / stats.deaths).toFixed(2) : 'Perfect',
                    avgKills: parseFloat((stats.kills / stats.games).toFixed(1)),
                    avgDeaths: parseFloat((stats.deaths / stats.games).toFixed(1)),
                    avgAssists: parseFloat((stats.assists / stats.games).toFixed(1)),
                    avgDamage: Math.round(stats.damage / stats.games)
                };
            }
            fs.writeFileSync(PERSONAL_CACHE, JSON.stringify(personalStats, null, 2));
        }

        // Remove old data dir so migration doesn't run again
        fs.renameSync(oldDir, oldDir + '-migrated');
        console.log('Migration complete');
    } catch (e) {
        console.error('Migration error:', e.message);
    }
}

// Op.gg tier values: 1=S, 2=A, 3=B, 4=C, 5=D
const OPGG_TIER_MAP = { 1: 'S', 2: 'A', 3: 'B', 4: 'C', 5: 'D' };

class AramStats {
    constructor(riotApi, dataDragon) {
        this.riotApi = riotApi;
        this.dataDragon = dataDragon;
        this.personalStats = {};
        this.matchHistory = [];
        // championStringId -> { winRate, pickRate, tier }
        this.tierData = {};

        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }

        migrateOldData();

        if (fs.existsSync(PERSONAL_CACHE)) {
            this.personalStats = JSON.parse(fs.readFileSync(PERSONAL_CACHE, 'utf-8'));
        }

        if (fs.existsSync(MATCH_HISTORY_CACHE)) {
            try {
                this.matchHistory = JSON.parse(fs.readFileSync(MATCH_HISTORY_CACHE, 'utf-8'));
            } catch (e) { /* ignore bad cache */ }
        }

        // Load cached tier data if available
        if (fs.existsSync(TIERS_CACHE)) {
            try {
                const cached = JSON.parse(fs.readFileSync(TIERS_CACHE, 'utf-8'));
                if (cached.data && cached.timestamp) {
                    this.tierData = cached.data;
                    console.log(`Loaded cached tier data (${Object.keys(this.tierData).length} champions)`);
                }
            } catch (e) { /* ignore bad cache */ }
        }
    }

    // Fetch live ARAM tier data from op.gg
    async refreshTierData() {
        console.log('Fetching ARAM tier data from op.gg...');
        const res = await fetch('https://www.op.gg/modes/aram', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            follow: 5,
            timeout: 15000,
        });

        if (!res.ok) throw new Error(`op.gg returned ${res.status}`);
        const html = await res.text();

        // Find the champions JSON array in the Next.js RSC data
        // Data is inside a JS string literal, so quotes are escaped as \"
        const marker = '\\"champions\\":[{\\"key\\":\\"aatrox\\"';
        const idx = html.indexOf(marker);
        if (idx === -1) throw new Error('Could not find champion data in page');

        // Extract the array by matching brackets
        const arrStart = html.indexOf('[', idx);
        let depth = 0;
        let end = arrStart;
        for (let i = arrStart; i < html.length; i++) {
            if (html[i] === '[') depth++;
            else if (html[i] === ']') {
                depth--;
                if (depth === 0) { end = i; break; }
            }
        }

        let arrStr = html.substring(arrStart, end + 1);
        // Unescape from JS string literal
        arrStr = arrStr.replace(/\\"/g, '"').replace(/\\n/g, '');
        const champions = JSON.parse(arrStr);

        // Build tier data map keyed by champion string ID (PascalCase)
        const newTierData = {};
        for (const c of champions) {
            // op.gg key is lowercase, name is display name
            // We need the Data Dragon string ID (PascalCase like "AurelionSol")
            // Match by numeric champion id
            const ddChamp = this.dataDragon.getChampion(c.id);
            const champKey = ddChamp ? ddChamp.id : c.name;

            newTierData[champKey] = {
                winRate: Math.round(c.win_rate * 10000) / 100, // 0.522893 -> 52.29
                pickRate: Math.round(c.pick_rate * 10000) / 100,
                tier: OPGG_TIER_MAP[c.tier] || 'B',
            };
        }

        this.tierData = newTierData;

        // Cache to disk
        fs.writeFileSync(TIERS_CACHE, JSON.stringify({
            data: this.tierData,
            timestamp: Date.now(),
        }, null, 2));

        console.log(`Updated tier data for ${Object.keys(this.tierData).length} champions from op.gg`);
        return Object.keys(this.tierData).length;
    }

    // Get tier for a champion by numeric key
    getTier(championId) {
        const champ = this.dataDragon.getChampion(championId);
        if (!champ) return { winRate: 50, pickRate: 0, tier: 'B' };

        const live = this.tierData[champ.id];
        if (live) return live;

        // No data available
        return { winRate: 0, pickRate: 0, tier: 'N/A' };
    }

    // Rank a list of champion IDs from best to worst
    rankChampions(championIds) {
        return championIds
            .map(id => ({ championId: id, ...this.getTier(id) }))
            .sort((a, b) => b.winRate - a.winRate);
    }

    // Get suggestion: should you keep your champ or swap?
    // Uses composite scoring: winRate + balance + role + synergy + personal skill bonuses
    getSuggestion(yourChampId, benchChampIds, teamChampIds) {
        const yours = this.getTier(yourChampId);

        if (!yourChampId || yourChampId === 0 || benchChampIds.length === 0) {
            return { action: 'wait', message: 'Waiting for champion...' };
        }

        const getChamp = (id) => this.dataDragon.getChampion(id);

        // Current team comp (all teammates including you)
        const currentComp = analyzeTeamComp(teamChampIds || [], getChamp);

        // Player's personal stats for their current champion (for relative comparisons)
        const MIN_SKILL_GAMES = 5;
        const yourPersonal = this.personalStats[yourChampId];

        // Score each bench champion
        let bestScore = -Infinity;
        let bestChampId = null;
        let bestReason = '';
        const allBenchScores = [];

        for (const benchId of benchChampIds) {
            const benchTier = this.getTier(benchId);
            const winRateScore = benchTier.winRate - yours.winRate;

            // Simulate swapping: replace your champ with bench champ
            const swappedTeam = (teamChampIds || []).map(id => id === yourChampId ? benchId : id);
            const swappedComp = analyzeTeamComp(swappedTeam, getChamp);

            const benchChamp = getChamp(benchId);
            const benchDmg = getDamageType(benchChamp);
            const benchRole = getRole(benchChamp);

            // Calculate bonuses and pick the most impactful reason
            let balanceBonus = 0;
            let balanceReason = '';
            if (currentComp.ad >= 4 && benchDmg === 'ap') {
                balanceBonus = 2;
                balanceReason = 'team is heavy AD, needs AP';
            } else if (currentComp.ap >= 4 && benchDmg === 'ad') {
                balanceBonus = 2;
                balanceReason = 'team is heavy AP, needs AD';
            }

            let roleBonus = 0;
            let roleReason = '';
            if (!currentComp.hasFrontline) {
                if (benchRole === 'Tank') {
                    roleBonus = 1.5;
                    roleReason = 'team needs a frontline';
                } else if (benchRole === 'Fighter') {
                    roleBonus = 1;
                    roleReason = 'team needs a frontline';
                }
            } else if (!currentComp.hasTank && benchRole === 'Tank') {
                roleBonus = 1;
                roleReason = 'team needs a tank';
            }

            let synergyBonus = 0;
            let synergyReason = '';
            const RANGED_ROLES = new Set(['Mage', 'Marksman', 'Support']);
            const MELEE_ROLES = new Set(['Tank', 'Fighter', 'Assassin']);
            if (currentComp.allMelee && RANGED_ROLES.has(benchRole)) {
                synergyBonus = 0.5;
                synergyReason = 'team is all melee';
            } else if (currentComp.allRanged && MELEE_ROLES.has(benchRole)) {
                synergyBonus = 0.5;
                synergyReason = 'team is all ranged, needs engage';
            }

            // Personal skill bonus: factor in the player's own performance data
            let skillBonus = 0;
            let skillReason = '';
            const benchPersonal = this.personalStats[benchId];

            if (benchPersonal && benchPersonal.games >= MIN_SKILL_GAMES) {
                // How much better/worse does the player perform vs the op.gg baseline?
                const deviation = benchPersonal.winRate - benchTier.winRate;
                const confidence = Math.min(benchPersonal.games, 20) / 20;
                skillBonus += (deviation / 10) * confidence;

                if (skillBonus > 0.3) {
                    skillReason = `your ${benchPersonal.winRate}% WR on this champion`;
                }
            }

            // Extra nudge if player personally outperforms their current champion
            if (yourPersonal && yourPersonal.games >= MIN_SKILL_GAMES &&
                benchPersonal && benchPersonal.games >= MIN_SKILL_GAMES) {
                const personalDiff = benchPersonal.winRate - yourPersonal.winRate;
                if (personalDiff >= 15) {
                    skillBonus += 0.8;
                    skillReason = `you win ${benchPersonal.winRate}% here vs ${yourPersonal.winRate}% on yours`;
                } else if (personalDiff >= 8) {
                    skillBonus += 0.4;
                    if (!skillReason) skillReason = `you perform better on this champion personally`;
                }
            }

            // Cap skill influence so it doesn't completely override team comp factors
            skillBonus = Math.max(-1.5, Math.min(1.5, skillBonus));

            const composite = winRateScore + balanceBonus + roleBonus + synergyBonus + skillBonus;

            allBenchScores.push({ championId: benchId, score: composite, winRate: benchTier.winRate });

            if (composite > bestScore) {
                bestScore = composite;
                bestChampId = benchId;
                // Pick the highest-value reason, or fall back to skill/win rate
                if (balanceBonus >= roleBonus && balanceBonus > 0) {
                    bestReason = balanceReason;
                } else if (roleBonus > 0) {
                    bestReason = roleReason;
                } else if (synergyBonus > 0) {
                    bestReason = synergyReason;
                } else if (skillReason) {
                    bestReason = skillReason;
                } else {
                    bestReason = '';
                }
            }
        }

        if (bestChampId === null) {
            return { action: 'keep', message: `Keep your champion (${yours.winRate}% WR)`, target: null };
        }

        const bestTier = this.getTier(bestChampId);
        const bestChamp = getChamp(bestChampId);
        const bestName = bestChamp ? bestChamp.name : 'Unknown';
        const reasonSuffix = bestReason ? ` \u2014 ${bestReason}` : '';

        if (bestScore >= 3) {
            return {
                action: 'swap',
                message: `Swap to ${bestName} (${bestTier.winRate}% WR)${reasonSuffix}`,
                target: { championId: bestChampId, ...bestTier }
            };
        } else if (bestScore >= 1.5) {
            return {
                action: 'consider',
                message: `Consider ${bestName} (${bestTier.winRate}% vs your ${yours.winRate}%)${reasonSuffix}`,
                target: { championId: bestChampId, ...bestTier }
            };
        } else {
            const safeSwaps = allBenchScores
                .filter(s => s.score >= -1.5)
                .sort((a, b) => b.score - a.score)
                .slice(0, 4)
                .map(s => ({ championId: s.championId, winRate: s.winRate }));
            return {
                action: 'keep',
                message: `Keep your champion (${yours.winRate}% WR)`,
                target: null,
                safeSwaps,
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

    getPersonalStats() {
        return this.personalStats;
    }

    getMatchHistory() {
        return this.matchHistory;
    }

    setMatchGrade(gameId, grade) {
        const match = this.matchHistory.find(m => m.matchId === gameId);
        if (match) {
            match.grade = grade;
            fs.writeFileSync(MATCH_HISTORY_CACHE, JSON.stringify(this.matchHistory, null, 2));
        }
    }

    getKnownMatchIds() {
        return new Set(this.matchHistory.map(m => m.matchId));
    }

    // Process match data from LCU client (no API key needed)
    // Merges new matches with existing cached data
    processMatches(newMatches) {
        if (newMatches.length === 0 && this.matchHistory.length > 0) {
            return 0; // No new matches, keep existing data
        }

        // Merge: add new matches to existing, dedup by matchId
        const existingIds = this.getKnownMatchIds();
        const merged = [...this.matchHistory];
        let added = 0;
        for (const m of newMatches) {
            if (!existingIds.has(m.matchId)) {
                merged.push(m);
                existingIds.add(m.matchId);
                added++;
            }
        }

        // Grade numeric values for averaging (S+=9, S=8, S-=7, A+=6, A=5, A-=4, B+=3, B=2, B-=1, C/D=0)
        const GRADE_VALUES = { 'S+': 9, 'S': 8, 'S-': 7, 'A+': 6, 'A': 5, 'A-': 4, 'B+': 3, 'B': 2, 'B-': 1, 'C+': 0, 'C': 0, 'C-': 0, 'D+': 0, 'D': 0, 'D-': 0 };
        const GRADE_LABELS = ['D', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S-', 'S', 'S+'];

        // Rebuild stats from all matches (excluding remakes)
        const champStats = {};
        for (const m of merged) {
            // Skip remakes: gameDuration < 300s, or for old cached matches without
            // gameDuration use heuristic: zero KDA and very low damage
            if (m.gameDuration && m.gameDuration < 300) continue;
            if (!m.gameDuration && m.kills === 0 && m.deaths === 0 && m.assists === 0 && m.damage < 500) continue;

            const champId = m.championId;
            if (!champStats[champId]) {
                champStats[champId] = { wins: 0, games: 0, kills: 0, deaths: 0, assists: 0, damage: 0, gradeTotal: 0, gradeCount: 0 };
            }
            const s = champStats[champId];
            s.games++;
            if (m.win) s.wins++;
            s.kills += m.kills;
            s.deaths += m.deaths;
            s.assists += m.assists;
            s.damage += m.damage;
            if (m.grade && GRADE_VALUES[m.grade] !== undefined) {
                s.gradeTotal += GRADE_VALUES[m.grade];
                s.gradeCount++;
            }
        }

        this.personalStats = {};
        for (const [champId, stats] of Object.entries(champStats)) {
            const avgGradeNum = stats.gradeCount > 0 ? stats.gradeTotal / stats.gradeCount : null;
            this.personalStats[champId] = {
                games: stats.games,
                wins: stats.wins,
                winRate: Math.round((stats.wins / stats.games) * 100),
                avgKda: stats.deaths > 0 ? ((stats.kills + stats.assists) / stats.deaths).toFixed(2) : 'Perfect',
                avgKills: parseFloat((stats.kills / stats.games).toFixed(1)),
                avgDeaths: parseFloat((stats.deaths / stats.games).toFixed(1)),
                avgAssists: parseFloat((stats.assists / stats.games).toFixed(1)),
                avgDamage: Math.round(stats.damage / stats.games),
                avgGrade: avgGradeNum !== null ? GRADE_LABELS[Math.round(avgGradeNum)] || null : null,
                avgGradeNum: avgGradeNum !== null ? parseFloat(avgGradeNum.toFixed(1)) : null,
            };
        }

        this.matchHistory = merged.sort((a, b) => b.date - a.date);

        fs.writeFileSync(PERSONAL_CACHE, JSON.stringify(this.personalStats, null, 2));
        fs.writeFileSync(MATCH_HISTORY_CACHE, JSON.stringify(this.matchHistory, null, 2));
        console.log(`Personal stats updated (${added} new, ${merged.length} total games)`);
        return added;
    }

    async refreshPersonalStats(puuid) {
        console.log('Fetching ARAM match history...');
        try {
            const matchIds = await this.riotApi.getAramMatchIds(puuid, 100);
            console.log(`Found ${matchIds.length} ARAM matches`);

            const champStats = {};
            const matches = [];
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

                    matches.push({
                        matchId: matchIds[i],
                        championId: champId,
                        win: participant.win,
                        kills: participant.kills,
                        deaths: participant.deaths,
                        assists: participant.assists,
                        damage: participant.totalDamageDealtToChampions,
                        date: match.info.gameCreation,
                    });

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
                    avgKills: parseFloat((stats.kills / stats.games).toFixed(1)),
                    avgDeaths: parseFloat((stats.deaths / stats.games).toFixed(1)),
                    avgAssists: parseFloat((stats.assists / stats.games).toFixed(1)),
                    avgDamage: Math.round(stats.damage / stats.games)
                };
            }

            this.matchHistory = matches.sort((a, b) => b.date - a.date);

            fs.writeFileSync(PERSONAL_CACHE, JSON.stringify(this.personalStats, null, 2));
            fs.writeFileSync(MATCH_HISTORY_CACHE, JSON.stringify(this.matchHistory, null, 2));
            console.log(`Personal stats updated (${matches.length} games saved)`);
        } catch (e) {
            console.error('Error refreshing personal stats:', e.message);
        }
    }
}

module.exports = { AramStats };
