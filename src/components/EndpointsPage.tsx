import { useState } from 'react';
import { Check, Copy, ExternalLink, Server, ShieldCheck } from 'lucide-react';
import type { StatusCacheSnapshot } from '../types/status';
import { formatLatency, formatTimestamp, getStatusMeta } from '../utils/formatters';

interface EndpointsPageProps {
  snapshot: StatusCacheSnapshot;
}

const GITHUB_WORKFLOW_SNIPPET = `name: Orvexa Status & Backend Keep-Alive

on:
  schedule:
    # GitHub Actions fastest schedule is every 5 minutes
    - cron: '*/5 * * * *'
  workflow_dispatch:

jobs:
  keep-alive:
    runs-on: ubuntu-latest
    steps:
      - name: Ping Orvexa Main Backend (api.getorvexa.in)
        run: |
          curl -fsS --max-time 60 "https://api.getorvexa.in/api/v1/health"

      - name: Open Status Website Homepage (prevents 15-min Render sleep)
        continue-on-error: true
        run: |
          curl -fsS --max-time 60 "https://YOUR-STATUS-SERVICE.onrender.com/" > /dev/null

      - name: Trigger Status Backend Keep-Alive Pulse
        continue-on-error: true
        run: |
          curl -fsS --max-time 60 "https://YOUR-STATUS-SERVICE.onrender.com/api/cron/pulse"`;

const RENDER_SETTINGS_SNIPPET = `# Render Web Service Settings (Standalone Repository)
Root Directory:    (leave blank)
Build Command:     npm install --include=dev && npm run build
Start Command:     npm start
Health Check Path: /api/health
Env Vars:
  NODE_ENV=production
  PROBE_INTERVAL_MS=60000
  TARGET_API_URL=https://api.getorvexa.in
  TARGET_WEB_URL=https://www.getorvexa.in`;

function CopyBlock({ title, subtitle, code }: { title: string; subtitle: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[var(--orvexa-ink)]">{title}</h3>
          <p className="mt-1 text-[13px] text-[var(--orvexa-muted)]">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 text-[12.5px] font-medium text-[var(--orvexa-ink)] transition-colors duration-150 hover:border-[var(--orvexa-blue)] hover:text-[var(--orvexa-blue)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--orvexa-green)]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <pre className="font-mono-tabular mt-4 overflow-x-auto rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-4 text-[12px] leading-relaxed text-[var(--orvexa-ink)]">
        {code}
      </pre>
    </div>
  );
}

export function EndpointsPage({ snapshot }: EndpointsPageProps) {
  return (
    <div className="space-y-9">
      <section className="pt-1">
        <p className="font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
          Target Host: api.getorvexa.in · Interval: {Math.round(snapshot.intervalMs / 60000)}m · Cold-start threshold: {snapshot.coldStartThresholdMs} ms
        </p>
        <h1 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] text-[var(--orvexa-ink)]">
          Monitored Endpoints &amp; Render Keep-Alive
        </h1>
        <p className="mt-2 max-w-[68ch] text-[15px] leading-[1.65] text-[var(--orvexa-muted)]">
          Every {Math.max(1, Math.round(snapshot.intervalMs / 60000))} minute{Math.round(snapshot.intervalMs / 60000) === 1 ? '' : 's'}, the backend checks each live Orvexa URL directly, caches the real HTTP response, and keeps api.getorvexa.in warm inside Render&apos;s 15-minute idle timeout.
        </p>
      </section>

      <section className="space-y-4">
        {snapshot.endpoints.map((ep) => {
          const meta = getStatusMeta(ep.status);
          return (
            <div
              key={ep.id}
              className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-6"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-tabular rounded-[6px] bg-[var(--orvexa-blue-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--orvexa-blue)]">
                      {ep.method}
                    </span>
                    <h2 className="text-[16px] font-semibold text-[var(--orvexa-ink)]">{ep.name}</h2>
                    <span className={`text-[12.5px] font-semibold ${meta.textClass}`}>
                      · {meta.label}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono-tabular text-[12.5px] text-[var(--orvexa-muted)]">
                    <a
                      href={ep.primaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[var(--orvexa-blue)] hover:underline"
                    >
                      <span>{ep.primaryUrl}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mt-2 text-[13.5px] text-[var(--orvexa-muted)]">{ep.description}</p>
                </div>

                <div className="grid shrink-0 grid-cols-3 gap-6 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-4 py-3 text-right font-mono-tabular">
                  <div>
                    <div className="text-[11px] text-[var(--orvexa-faint)]">Latest</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[var(--orvexa-ink)]">
                      {formatLatency(ep.lastLatencyMs)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--orvexa-faint)]">p95</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[var(--orvexa-ink)]">
                      {formatLatency(ep.p95LatencyMs)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--orvexa-faint)]">Uptime</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[var(--orvexa-ink)]">
                      {ep.uptimePercent !== null ? `${ep.uptimePercent.toFixed(1)}%` : '--'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-[var(--orvexa-line)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--orvexa-faint)]">
                  <span>Cached payload preview</span>
                  <span className="font-mono-tabular">
                    HTTP {ep.statusCode ?? '--'} · Last checked {formatTimestamp(ep.lastCheckedAt)}
                  </span>
                </div>
                <pre className="font-mono-tabular mt-2 overflow-x-auto rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3.5 py-2.5 text-[12px] text-[var(--orvexa-ink)]">
                  {ep.lastError
                    ? `Error: ${ep.lastError}`
                    : ep.lastResponsePreview || '--'}
                </pre>
              </div>
            </div>
          );
        })}
      </section>

      <section className="space-y-5">
        <div className="flex items-start gap-3 rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-6">
          <Server className="mt-0.5 h-5 w-5 shrink-0 text-[var(--orvexa-blue)]" />
          <div>
            <h2 className="font-display text-[18px] font-semibold text-[var(--orvexa-ink)]">
              Keeping Both Render Services Awake 24/7
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--orvexa-muted)]">
              This repository already includes{' '}
              <span className="font-mono-tabular text-[var(--orvexa-ink)]">
                .github/workflows/keep-alive.yml
              </span>{' '}
              and{' '}
              <span className="font-mono-tabular text-[var(--orvexa-ink)]">render.yaml</span>.
              Once you deploy to Render, paste your live Render URL into the workflow file so GitHub opens this status website, hits{' '}
              <span className="font-mono-tabular text-[var(--orvexa-ink)]">/api/cron/pulse</span>, and pings{' '}
              <span className="font-mono-tabular text-[var(--orvexa-ink)]">api.getorvexa.in/api/v1/health</span>{' '}
              every 5 minutes—preventing 15-minute idle sleep on both services.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-[var(--orvexa-green)]">
              <ShieldCheck className="h-4 w-4" />
              <span>Local self-health endpoint active at /api/health · Cron pulse active at /api/cron/pulse</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <CopyBlock
            title="Render Web Service Configuration"
            subtitle="Deploy directly from your new standalone GitHub repository root (no subfolder needed)."
            code={RENDER_SETTINGS_SNIPPET}
          />
          <CopyBlock
            title="GitHub Actions Dual Keep-Alive (.github/workflows/keep-alive.yml)"
            subtitle="Already included in this repo—just swap YOUR-STATUS-SERVICE.onrender.com for your live Render URL."
            code={GITHUB_WORKFLOW_SNIPPET}
          />
        </div>
      </section>
    </div>
  );
}
