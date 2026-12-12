# Orvexa Status & Keep-Alive Monitor

Live operational status portal and keep-alive monitor for **Orvexa AI** (`https://api.getorvexa.in` and `https://www.getorvexa.in`), deployed on Vercel and backed by the `status_probe_logs` table in your main Supabase database.

## 1. Create the Database Table
Run `supabase_status_table.sql` once in your **Supabase → SQL Editor** to create `public.status_probe_logs`.

## 2. Deploy to Vercel
1. Import this repository in Vercel and select the `main` branch.
2. Vercel uses `vercel.json` for the Vite build and serverless API routes.
3. Add these environment variables in Vercel:
   - `NODE_ENV=production`
   - `PROBE_INTERVAL_MS=60000`
   - `TARGET_API_URL=https://api.getorvexa.in`
   - `TARGET_WEB_URL=https://www.getorvexa.in`
   - `SUPABASE_URL` *(same Supabase project URL as your main backend)*
   - `SUPABASE_SECRET_KEY` *(same server secret key as your main backend)*
   - `CRON_SECRET` *(recommended if the cron endpoint will be externally protected)*
   - `APP_URL=https://status.getorvexa.in`
4. Configure `status.getorvexa.in` as the Vercel project domain.
5. The `*/5 * * * *` Vercel Cron calls `/api/cron/pulse`. GitHub Actions can remain as an independent fallback.
6. The `Status monitor CI` workflow runs dependency installation, type-checking, and a production build on pushes and pull requests to `main`.

## Keep-Alive Behavior and Limits

- The status service probes the backend health endpoint every minute (`PROBE_INTERVAL_MS=60000`). The backend worker pings the status health endpoint and its own health endpoint every minute, deferring its self-ping when recent external traffic already kept it active.
- The backend worker retries failed requests and uses its configured fallback URL. The GitHub Actions workflows are an independent wake-up path: they check both services every five minutes.
- Either running service can wake its peer with an inbound health request. If both have stopped, only an external scheduler such as GitHub Actions can initiate a request; a sleeping process cannot run its own timer.
- Vercel serverless instances do not execute long-running timers between requests. The configured Vercel Cron job runs `/api/cron/pulse` every five minutes, while GitHub Actions provide an additional keep-alive path.
