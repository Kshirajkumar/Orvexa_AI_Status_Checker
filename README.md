# Orvexa Status & Keep-Alive Monitor

Live operational status portal and 1-minute Render keep-alive monitor for **Orvexa AI** (`https://api.getorvexa.in` and `https://www.getorvexa.in`).

## What It Does
- **1-Minute Background Worker**: Automatically probes `https://api.getorvexa.in/api/v1/health`, `https://api.getorvexa.in/`, and `https://www.getorvexa.in` every 60 seconds (`PROBE_INTERVAL_MS=60000`) to keep Render's main backend warm and prevent 15-minute idle spin-down.
- **Cached Telemetry**: Stores up to 24 hours of probe records in memory + `.cache/probe-cache.json` so page loads are instant.
- **3 Views**: Live Status, Latency History, and Endpoints & Deploy Guide.

## Deploy to Render (Standalone Repo)
1. Push this repository to GitHub (`main` branch).
2. Create a new **Render Web Service** connected to this repository:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `PROBE_INTERVAL_MS=60000`
     - `TARGET_API_URL=https://api.getorvexa.in`
     - `TARGET_WEB_URL=https://www.getorvexa.in`
3. Copy your deployed Render URL (e.g. `https://orvexa-status.onrender.com`) and replace `YOUR-STATUS-SERVICE.onrender.com` inside `.github/workflows/keep-alive.yml`.
4. Open **GitHub → Actions → Orvexa Status & Backend Keep-Alive → Run workflow** once to activate the 5-minute schedule keeping both Render services awake 24/7.
