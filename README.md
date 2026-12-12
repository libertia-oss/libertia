# Libertia — Open-Source 3D Multiplayer Open-World Web Engine

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-black.svg)](https://threejs.org/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Durable%20Objects%20%2B%20D1-F38020.svg)](https://workers.cloudflare.com/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Procedural%203D%20Avatars-0097A7.svg)](https://developers.google.com/mediapipe)

**Libertia** (`libertia.online`) is a browser-based, serverless **3D multiplayer open-world city and social simulation engine** built with **Three.js / WebGL**, **MediaPipe**, and **Cloudflare Workers + Durable Objects + D1** (~93,000 lines of modular JavaScript).

Designed to run smoothly on **mobile browsers and low-end hardware** with zero native downloads, Libertia open-sources a complete real-time multiplayer architecture, procedural 3D avatar pipeline, multi-city world streaming, real-time sports physics, and a server-authoritative virtual economy.

---

## Key Technical Highlights

### 1. Real-Time Serverless Multiplayer Networking (20–30 Hz)
- **Cloudflare Durable Objects** manage per-city authoritative rooms over WebSockets (`villa-serveur/`).
- **Client-side prediction & adaptive interpolation** (`villa-client/interpolation.js`, `villa-client/reseau.js`) with ping compensation, velocity extrapolation capped at 300 ms, and smoothed reconciliation.
- **Measured perceived latency:** ~20–55 ms in dual-browser benchmarks (down from ~410–480 ms without prediction), with zero-drift vehicle passenger synchronization.
- Built-in rate limiting and flood protection (`40 packets/s` cap, burst window enforcement).

### 2. License-Clean Procedural 3D Avatars (CC0 / Apache-2.0)
- Procedural human meshes (`villa-client/humain.js`, `villa-client/tete-forme.js`, `villa-client/visage3d.js`) generated directly in code — **zero non-commercial FLAME/DECA dependencies**.
- Optional **478-point 3D facial landmark deformation** via **MediaPipe** in the browser with UV texture projection, automatic skin-tone matching, and dynamic LOD (~6,000 triangles close-up, ~1,500 triangles for distant players).
- Privacy-first design: raw user photos are never stored on the server; only compact parametric face data can be saved and deleted on demand.

### 3. Multi-City Open World & Dynamic Travel
- **4 distinct cities** (tropical, alpine snow, Asian metropolis, coastal Americas) with on-demand theme loading (`villa-client/themes/`), each running in its own Durable Object room.
- Inter-city travel via airports, maritime ports, and highway tolls with server-validated tickets (`villa-serveur/ville-aeroport.js`).

### 4. Server-Authoritative Economy, Careers, Vehicles & Sports
- **Virtual economy (`lib/jeux/`, `villa-serveur/ville-economie.js`, `ville-bourse.js`, `ville-dette.js`)**: jobs, player-owned businesses, dynamic stock exchange, bank loans with daily interest and collateral seizure, real estate, auctions, and Forbes-style wealth leaderboards.
- **Vehicles & Driving**: 10+ vehicle classes (sedans, SUVs, sports cars, taxis, scooters, yachts, helicopters, private jets) with shared client/server catalog, garages, damage, theft reporting, and multi-passenger seating.
- **Real-Time Multiplayer Sports**: football, basketball, tennis, volleyball, and table tennis with shared deterministic physics (`lib/jeux/ballon.js`, `lib/jeux/basket.js`).

---

## Architecture Overview

```mermaid
flowchart LR
    Browser["Browser Client (Three.js + WebGL + MediaPipe)"]
    Pages["Cloudflare Pages Functions (Auth & REST API)"]
    DO["Cloudflare Durable Objects (Real-Time City Rooms)"]
    D1["Cloudflare D1 (SQLite Persistent State)"]

    Browser <-->|"WebSockets (20-30 Hz State Sync)"| DO
    Browser <-->|"HTTPS JSON"| Pages
    Pages <--> D1
    DO <--> D1
```

### Repository Layout

| Directory | Description |
|---|---|
| `villa-client/` | Modular Three.js 3D client (rendering, camera, interpolation, procedural avatars, vehicles, city themes, UI) — 210+ modules |
| `villa-serveur/` | Cloudflare Durable Objects real-time server (authoritative state, economy, vehicles, sports, travel, anti-cheat) — 49 modules |
| `lib/` | Shared game rules, physics, vehicle catalogs, validation, and economic formulas used by both client and server |
| `libertia/` | Standalone Libertia web shell, auth functions, and distribution assets |
| `functions/` | Cloudflare Pages Functions REST endpoints (`/api/villa/*`, `/api/jeu/*`) |
| `outils/` | Build pipeline (`esbuild`) and automated headless verification suites (`essai_*.mjs`) |

---

## Quick Start

### Prerequisites
- **Node.js 20+**
- **Cloudflare Wrangler CLI** (for running Durable Objects & D1 locally)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Local Environment
Copy the example Wrangler configuration and fill in your local/dev bindings:
```bash
cp wrangler.example.toml wrangler.toml
```

### 3. Build Client Bundle & Run Tests
```bash
npm run build:client
npm run test:networking
npm run test:cities
npm run test:vehicles
npm run test:economy
npm run test:sports
```

### 4. Start Local Multiplayer Server
```bash
npm run dev:server
```

---

## Roadmap

- [ ] Extract the **Durable Objects 20–30 Hz interpolation & prediction engine** into a standalone reusable npm package.
- [ ] Extract the **MediaPipe CC0 procedural 3D avatar generator** into a standalone Three.js module with TypeScript definitions.
- [ ] Expand automated CI/CD regression suites, anti-exploit fuzzing, and mobile WebGL performance profiling.
- [ ] Full English developer documentation and starter templates for community-built mini-games inside Libertia.

---

## Contributing & Security

- Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and coding standards.
- To report a security issue or game exploit responsibly, please read [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).
