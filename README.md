# Orvexa Status & Keep-Alive Monitor

Live operational status portal and 1-minute Render keep-alive monitor for **Orvexa AI** (`https://api.getorvexa.in` and `https://www.getorvexa.in`), backed by the `status_probe_logs` table in your main Supabase database.

## 1. Create the Database Table
Run `supabase_status_table.sql` once in your **Supabase → SQL Editor** to create `public.status_probe_logs`.

## 2. Deploy to Render
1. Push this repository to GitHub (`main` branch).
2. Create a **Render Web Service** connected to this repository:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `PROBE_INTERVAL_MS=60000`
     - `TARGET_API_URL=https://api.getorvexa.in`
     - `TARGET_WEB_URL=https://www.getorvexa.in`
     - `SUPABASE_URL` *(same Supabase project URL as your main backend)*
     - `SUPABASE_SECRET_KEY` *(same server secret key as your main backend)*
3. Copy your deployed Render URL and replace `YOUR-STATUS-SERVICE.onrender.com` inside `.github/workflows/keep-alive.yml`.
4. Open **GitHub → Actions → Orvexa Status & Backend Keep-Alive → Run workflow** once to activate the 5-minute schedule keeping both Render services awake 24/7.
