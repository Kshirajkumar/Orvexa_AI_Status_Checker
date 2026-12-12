# Orvexa Status & Keep-Alive Monitor

Live operational status portal and 1-minute Render keep-alive monitor for **Orvexa AI** (`https://api.getorvexa.in` and `https://www.getorvexa.in`), backed by the `status_probe_logs` table in your main Supabase database.

## 1. Create the Database Table
Run `supabase_status_table.sql` once in your **Supabase → SQL Editor** to create `public.status_probe_logs`.

## 2. Deploy to Render
1. Push this repository to GitHub (`main` branch).
2. Create a **Render Web Service** connected to this repository:
   - **Runtime:** `Bun`
   - **Build Command:** `bun install --frozen-lockfile && bun run build`
   - **Start Command:** `bun run start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `PROBE_INTERVAL_MS=60000`
     - `TARGET_API_URL=https://api.getorvexa.in`
     - `TARGET_WEB_URL=https://www.getorvexa.in`
     - `SUPABASE_URL` *(same Supabase project URL as your main backend)*
     - `SUPABASE_SECRET_KEY` *(same server secret key as your main backend)*
3. Keep the Render service names aligned with the fallback URLs in both repositories' `.github/workflows/keep-alive.yml` files. The configured fallbacks are `orvexa-ai-status-checker.onrender.com` and `orvexa-ai-8vbc.onrender.com`; update them if your Render service URLs differ.
4. Ensure GitHub Actions is enabled for both repositories and that each workflow is present on its default branch. The scheduled job checks both services every five minutes; use **GitHub → Actions → Orvexa Status & Backend Keep-Alive → Run workflow** to test it immediately.
5. The `Status monitor CI` workflow runs dependency installation, type-checking, and a production build on pushes and pull requests to `main`.

## Keep-Alive Behavior and Limits

- The status service probes the backend health endpoint every minute (`PROBE_INTERVAL_MS=60000`). The backend worker pings the status health endpoint and its own health endpoint every minute, deferring its self-ping when recent external traffic already kept it active.
- The backend worker retries failed requests and uses the direct Render URL as a fallback. The GitHub Actions workflows are an independent wake-up path: they check both services every five minutes and try the Render URL if the custom domain fails.
- Either running service can wake its peer with an inbound health request. If both have stopped, only an external scheduler such as GitHub Actions can initiate a request; a sleeping process cannot run its own timer.
- This is best-effort on Render's free plan, not an always-on guarantee. Scheduled workflows can be delayed or disabled, and Render's free instance-hour limits or platform incidents can still stop a service. Use an always-on plan or an independent uptime-monitoring provider if uninterrupted availability is required.
