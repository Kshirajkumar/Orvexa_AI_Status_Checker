import { ExternalLink } from 'lucide-react';
import type { StatusCacheSnapshot } from '../types/status';
import { formatLatency, formatTimestamp, getStatusMeta } from '../utils/formatters';

interface EndpointsPageProps {
  snapshot: StatusCacheSnapshot;
}

export function EndpointsPage({ snapshot }: EndpointsPageProps) {
  return (
    <div className="space-y-9">
      <section className="pt-1">
        <p className="font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
          Target Host: api.getorvexa.in · Check cadence: {Math.round(snapshot.intervalMs / 60000)}m · Latency threshold: {snapshot.coldStartThresholdMs} ms
        </p>
        <h1 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] text-[var(--orvexa-ink)]">
          Monitored Endpoints
        </h1>
        <p className="mt-2 max-w-[68ch] text-[15px] leading-[1.65] text-[var(--orvexa-muted)]">
          Every {Math.max(1, Math.round(snapshot.intervalMs / 60000))} minute{Math.round(snapshot.intervalMs / 60000) === 1 ? '' : 's'}, the backend checks each live Orvexa URL directly and caches the real HTTP response.
        </p>
      </section>

      <section className="space-y-4">
        {snapshot.endpoints.map((ep) => {
          const meta = getStatusMeta(ep.status);
          return (
            <div
              key={ep.id}
              className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-4 sm:p-6"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-tabular rounded-[6px] bg-[var(--orvexa-blue-soft)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--orvexa-blue)]">
                      {ep.method}
                    </span>
                    <h2 className="text-[15px] font-semibold text-[var(--orvexa-ink)] sm:text-[16px]">
                      {ep.name}
                    </h2>
                    <span className={`text-[12.5px] font-semibold ${meta.textClass}`}>
                      · {meta.label}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono-tabular text-[12px] text-[var(--orvexa-muted)] sm:text-[12.5px]">
                    <a
                      href={ep.primaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-full items-center gap-1 break-all hover:text-[var(--orvexa-blue)] hover:underline"
                    >
                      <span>{ep.primaryUrl}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <p className="mt-2 text-[13.5px] text-[var(--orvexa-muted)]">{ep.description}</p>
                </div>

                <div className="grid w-full shrink-0 grid-cols-3 gap-3 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 py-3 text-center font-mono-tabular sm:gap-6 sm:px-4 md:w-auto md:text-right">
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
    </div>
  );
}
