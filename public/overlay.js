// ARAM Health Relic Timer Logic
// Outer relics: first spawn at 1:45 (105s), respawn every 90s
// Inner relics: first spawn at 2:30 (150s), respawn every 90s

const OUTER_FIRST_SPAWN = 105; // 1:45
const INNER_FIRST_SPAWN = 150; // 2:30
const RESPAWN_INTERVAL = 90;

const outerTimer = document.getElementById('outer-timer');
const innerTimer = document.getElementById('inner-timer');
const outerRow = document.getElementById('outer-row');
const innerRow = document.getElementById('inner-row');

function getRelicState(gameTime, firstSpawn) {
    if (gameTime < firstSpawn) {
        return { secondsUntil: firstSpawn - gameTime, state: 'not-spawned' };
    }
    const timeSinceFirst = gameTime - firstSpawn;
    const inCycle = timeSinceFirst % RESPAWN_INTERVAL;
    // Relic is "available" for the first 20s after spawn, then "waiting"
    if (inCycle < 20) {
        return { secondsUntil: 0, state: 'available' };
    }
    const remaining = RESPAWN_INTERVAL - inCycle;
    if (remaining <= 15) {
        return { secondsUntil: remaining, state: 'soon' };
    }
    return { secondsUntil: remaining, state: 'waiting' };
}

function formatTime(seconds) {
    const s = Math.ceil(seconds);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
}

function updateTimers(gameTime) {
    const outer = getRelicState(gameTime, OUTER_FIRST_SPAWN);
    const inner = getRelicState(gameTime, INNER_FIRST_SPAWN);

    outerRow.className = 'relic-row ' + outer.state;
    innerRow.className = 'relic-row ' + inner.state;

    outerTimer.textContent = outer.state === 'available' ? 'UP' : formatTime(outer.secondsUntil);
    innerTimer.textContent = inner.state === 'available' ? 'UP' : formatTime(inner.secondsUntil);
}

// Listen for game time updates from main process via query params or polling
// The overlay is loaded with ?port=X, we poll the Express server for game time
const params = new URLSearchParams(window.location.search);
const apiPort = params.get('port') || '3000';

async function pollGameTime() {
    try {
        const res = await fetch(`http://localhost:${apiPort}/api/game-time`);
        if (res.ok) {
            const { gameTime } = await res.json();
            if (typeof gameTime === 'number') {
                updateTimers(gameTime);
            }
        }
    } catch (e) {
        // Game might not be running yet
    }
    setTimeout(pollGameTime, 1000);
}

pollGameTime();
