# ARAM Stats - Electron App

## Quick Reference
- **Run:** `npm start` (launches Electron app)
- **Platform:** Electron + Express server + vanilla JS frontend
- **No build step** — edit files directly, restart app to see changes

## Architecture
- `main.js` — Electron main process, starts Express server on port 3000, creates BrowserWindow
- `public/` — Frontend (vanilla HTML/CSS/JS, served by Express)
  - `app.js` — All UI logic, WebSocket client, view rendering
  - `index.html` — Single page with multiple views (tier list, champ detail, profile)
  - `style.css` — Dark theme styling
- `src/` — Backend modules
  - `lcu.js` — League Client (LCU) connection via league-connect, champ select detection, match history
  - `aram-stats.js` — Tier data, personal stats, match history processing, champion ranking
  - `build-fetcher.js` — Scrapes op.gg ARAM builds (core items, starters, boots, skill order)
  - `aram-builds.js` — Hardcoded fallback builds and skill orders
  - `data-dragon.js` — Riot DataDragon API for champion/item data
  - `riot-api.js` — Riot API client (used for tier data)
- `data/` — JSON caches (champions, items, tiers, builds, personal stats, match history)

## Key Patterns
- LCU client uses EventEmitter (`connected`, `disconnected`, `champ-select`, `champ-select-end`)
- Frontend communicates via REST (`/api/*`) and WebSocket for real-time champ select updates
- Build data scraped from op.gg HTML using regex parsing of table sections (Items Table, Boots Table, Builds Table)
- All stats cached to disk in `data/` directory as JSON
- Match history uses incremental fetch — only fetches new games not already cached

## Releasing
- Push a `v*` tag matching package.json's version; `.github/workflows/release.yml` builds the NSIS installer on Windows and publishes the release
- Release notes come from the version's `CHANGELOG` entry in main.js (`scripts/release-notes.js`)
- Installer is named `ARAM-Stats-Setup-<version>.exe` (no spaces) so uploaded asset names match `latest.yml` for auto-update
- `.env` is not bundled into the installer

## ARAM Queue IDs
- 450 (standard ARAM), 2400 (alternate ARAM queue)

## Environment
- `.env` has RIOT_API_KEY, REGION, PORT
- Electron cannot be launched from Claude Code CLI — must use VS Code terminal
