# AramStats

Electron desktop app that auto-detects League of Legends ARAM champion select and provides real-time champion tier rankings, swap suggestions, and recommended builds.

## Features

- **Auto champ select detection** - Connects to the League Client (LCU) via WebSocket and detects when you enter ARAM champ select
- **Swap suggestions** - Compares your assigned champion's ARAM win rate against the bench and recommends whether to keep or swap
- **Champion tier list** - All champions ranked by ARAM win rate (S/A/B/C/D tiers) with pick rates
- **Build recommendations** - Item builds, runes, and skill orders fetched from op.gg
- **Personal stats tracking** - Tracks your ARAM match history via the League Client (kills, deaths, assists, damage, win rate per champion)
- **Post-game grades** - Automatically captures your performance grade (D+ to S+) after each ARAM game

## Setup

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- A League of Legends installation (for LCU auto-detection)
- Riot API key (optional, for personal stats) - set `RIOT_API_KEY` in a `.env` file

### Install

```bash
npm install
```

### Configure (optional)

Create a `.env` file for personal stats features:

```
RIOT_API_KEY=your-riot-api-key
REGION=oc1
```

### Run

```bash
npm start
```

> **Note:** If running from an environment that sets `ELECTRON_RUN_AS_NODE=1` (e.g. VS Code terminal), use the included PowerShell launcher instead:
> ```powershell
> powershell -ExecutionPolicy Bypass -File run.ps1
> ```

## How It Works

1. The app starts an Express + WebSocket server locally and renders the UI in an Electron BrowserWindow
2. It polls for the League Client process and connects via `league-connect`
3. When ARAM champ select starts, it subscribes to LCU WebSocket events and broadcasts champion data to the frontend
4. The frontend displays your team, the bench, tier rankings, and swap recommendations in real time
5. After each game, the app captures your performance grade from the end-of-game screen and saves it to your match history

## Tech Stack

- **Electron** - Desktop shell
- **Express + WebSocket** - Local backend server
- **league-connect** - League Client (LCU) authentication and WebSocket
- **Data Dragon** - Champion data and images from Riot's CDN
