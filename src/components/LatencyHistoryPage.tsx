import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, XCircle } from 'lucide-react';
import type { EndpointId, ProbeRecord, StatusCacheSnapshot } from '../types/status';
import { formatDateAndTime, formatLatency, formatTimestamp } from '../utils/formatters';

interface LatencyHistoryPageProps {
  snapshot: StatusCacheSnapshot;
}

type StatusFilter = 'all' | 'nominal' | 'cold-start' | 'failed';
type EndpointFilter = 'all' | EndpointId;

export function LatencyHistoryPage({ snapshot }: LatencyHistoryPageProps) {
  const [chartEndpoint, setChartEndpoint] = useState<EndpointId>('api-health');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tableEndpoint, setTableEndpoint] = useState<EndpointFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredRecord, setHoveredRecord] = useState<ProbeRecord | null>(null);

  const chartSeries = useMemo(() => {
    return snapshot.history
      .filter((r) => r.endpointId === chartEndpoint)
      .slice(0, 48)
      .reverse();
  }, [snapshot.history, chartEndpoint]);

  const chartMetrics = useMemo(() => {
    const okLatencies = chartSeries
      .filter((r) => r.ok)
      .map((r) => r.latencyMs)
      .sort((a, b) => a - b);

    if (okLatencies.length === 0) {
      return { p50: null, p95: null, avg: null, peak: null };
    }
    const p50 = okLatencies[Math.floor((okLatencies.length - 1) * 0.5)];
    const p95 = okLatencies[Math.min(okLatencies.length - 1, Math.ceil(okLatencies.length * 0.95) - 1)];
    const avg = Math.round(okLatencies.reduce((sum, n) => sum + n, 0) / okLatencies.length);
    const peak = okLatencies[okLatencies.length - 1];
    return { p50, p95, avg, peak };
  }, [chartSeries]);

  const maxChartMs = useMemo(() => {
    const peak = chartSeries.reduce((m, r) => Math.max(m, r.latencyMs), 0);
    return Math.max(500, Math.ceil((peak * 1.15) / 100) * 100);
  }, [chartSeries]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.history.filter((record) => {
      if (tableEndpoint !== 'all' && record.endpointId !== tableEndpoint) return false;
      if (statusFilter === 'nominal' && (!record.ok || record.coldStartDetected)) return false;
      if (statusFilter === 'cold-start' && (!record.ok || !record.coldStartDetected)) return false;
      if (statusFilter === 'failed' && record.ok) return false;
      if (q) {
        const hay = `${record.endpointName} ${record.resolvedUrl} ${record.trigger} ${
          record.error || ''
        } ${record.statusCode ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.history, tableEndpoint, statusFilter, searchQuery]);

  const thresholdRatio = Math.min(1, snapshot.coldStartThresholdMs / maxChartMs);
  const showThresholdLine = maxChartMs >= snapshot.coldStartThresholdMs * 0.75;

  return (
    <div className="space-y-9">
      <section className="flex flex-col justify-between gap-4 pt-1 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
            Rolling 24-hour cache · {snapshot.history.length} recorded probe events
          </p>
          <h1 className="font-display mt-2 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] text-[var(--orvexa-ink)]">
            Latency &amp; Cold-Start History
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-1">
          {snapshot.endpoints.map((ep) => {
            const active = chartEndpoint === ep.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => setChartEndpoint(ep.id)}
                className={`cursor-pointer whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[var(--orvexa-blue)] text-white dark:text-[#071124]'
                    : 'text-[var(--orvexa-muted)] hover:text-[var(--orvexa-ink)]'
                }`}
              >
                {ep.id === 'api-health'
                  ? 'API Health'
                  : ep.id === 'api-root'
                    ? 'API Gateway'
                    : 'Web Portal'}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-6">
        <div className="grid grid-cols-2 gap-4 border-b border-[var(--orvexa-line)] pb-5 sm:grid-cols-4">
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Median (p50)</span>
            <p className="font-mono-tabular mt-1 text-[20px] font-semibold text-[var(--orvexa-ink)]">
              {formatLatency(chartMetrics.p50)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">p95 Latency</span>
            <p className="font-mono-tabular mt-1 text-[20px] font-semibold text-[var(--orvexa-ink)]">
              {formatLatency(chartMetrics.p95)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Mean Response</span>
            <p className="font-mono-tabular mt-1 text-[20px] font-semibold text-[var(--orvexa-ink)]">
              {formatLatency(chartMetrics.avg)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Peak Observed</span>
            <p className="font-mono-tabular mt-1 text-[20px] font-semibold text-[var(--orvexa-ink)]">
              {formatLatency(chartMetrics.peak)}
            </p>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--orvexa-muted)]">
            <span>
              {chartSeries.length > 0
                ? `Last ${chartSeries.length} probes (chronological left to right)`
                : '--'}
            </span>
            <span className="font-mono-tabular">
              {hoveredRecord
                ? `${formatDateAndTime(hoveredRecord.timestamp)} · ${
                    hoveredRecord.ok ? formatLatency(hoveredRecord.latencyMs) : '--'
                  } · HTTP ${hoveredRecord.statusCode ?? '--'} · ${hoveredRecord.trigger}`
                : 'Hover any bar to inspect probe telemetry'}
            </span>
          </div>

          {chartSeries.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-[10px] border border-dashed border-[var(--orvexa-line)] font-mono-tabular text-[13px] text-[var(--orvexa-muted)]">
              --
            </div>
          ) : (
            <div
              className="relative flex h-52 items-end gap-1.5 rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-4 pt-6 pb-3"
              onMouseLeave={() => setHoveredRecord(null)}
            >
              {showThresholdLine && (
                <div
                  className="pointer-events-none absolute inset-x-4 border-t border-dashed border-[var(--orvexa-amber)] opacity-60"
                  style={{ bottom: `calc(${thresholdRatio * 100}% * 0.85 + 12px)` }}
                >
                  <span className="font-mono-tabular absolute -top-5 right-0 text-[10.5px] text-[var(--orvexa-amber)]">
                    3,000 ms cold-start threshold
                  </span>
                </div>
              )}

              {chartSeries.map((record) => {
                const heightPct = Math.max(6, Math.round((record.latencyMs / maxChartMs) * 100));
                const barTone = !record.ok
                  ? 'bg-[#ef4444]'
                  : record.coldStartDetected
                    ? 'bg-[#f59e0b]'
                    : 'bg-[#10b981]';

                return (
                  <button
                    key={record.id}
                    type="button"
                    onMouseEnter={() => setHoveredRecord(record)}
                    onFocus={() => setHoveredRecord(record)}
                    aria-label={`${formatTimestamp(record.timestamp)} ${record.ok ? `${record.latencyMs}ms` : 'Failed'}`}
                    className="group flex h-full flex-1 cursor-pointer items-end focus:outline-none"
                  >
                    <div
                      className={`w-full rounded-t-[2px] transition-opacity duration-150 group-hover:opacity-80 ${barTone}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--orvexa-line)] p-5 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'nominal', label: 'Nominal' },
                { id: 'cold-start', label: 'Cold Starts' },
                { id: 'failed', label: 'Failures' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`cursor-pointer whitespace-nowrap rounded-[8px] px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
                  statusFilter === tab.id
                    ? 'bg-[var(--orvexa-blue-soft)] text-[var(--orvexa-blue)]'
                    : 'text-[var(--orvexa-muted)] hover:bg-[var(--orvexa-card-subtle)] hover:text-[var(--orvexa-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by endpoint"
              value={tableEndpoint}
              onChange={(e) => setTableEndpoint(e.target.value as EndpointFilter)}
              className="h-9 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 text-[13px] text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none"
            >
              <option value="all">All Endpoints</option>
              <option value="api-health">Orvexa Backend Health</option>
              <option value="api-root">Orvexa API Gateway</option>
              <option value="web-portal">Orvexa Web Portal</option>
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--orvexa-faint)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search status, URL, trigger..."
                className="h-9 w-56 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] pr-3 pl-8 text-[13px] text-[var(--orvexa-ink)] placeholder:text-[var(--orvexa-faint)] focus:border-[var(--orvexa-blue)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center font-mono-tabular text-[14px] text-[var(--orvexa-muted)]">
            --
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--orvexa-line)] text-[12px] font-medium text-[var(--orvexa-muted)]">
                  <th className="py-3 pr-4 pl-5">Outcome</th>
                  <th className="px-4 py-3">Target Endpoint</th>
                  <th className="px-4 py-3">Trigger</th>
                  <th className="px-4 py-3 text-right">HTTP</th>
                  <th className="px-4 py-3 text-right">Latency</th>
                  <th className="py-3 pr-5 pl-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--orvexa-line)]">
                {filteredLogs.slice(0, 60).map((record) => {
                  const statusTone = !record.ok
                    ? 'text-[var(--orvexa-red)]'
                    : record.coldStartDetected
                      ? 'text-[var(--orvexa-amber)]'
                      : 'text-[var(--orvexa-green)]';
                  const statusLabel = !record.ok
                    ? 'Failed'
                    : record.coldStartDetected
                      ? 'Cold Wake'
                      : 'Healthy';

                  return (
                    <tr
                      key={record.id}
                      className="transition-colors duration-100 hover:bg-[var(--orvexa-card-subtle)]"
                    >
                      <td className={`py-3 pr-4 pl-5 font-medium ${statusTone}`}>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {!record.ok ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : record.coldStartDetected ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--orvexa-ink)]">
                          {record.endpointName}
                        </div>
                        <div className="font-mono-tabular text-[11.5px] text-[var(--orvexa-faint)]">
                          {record.resolvedUrl}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
                        {record.trigger}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[var(--orvexa-ink)]">
                        {record.statusCode ?? '--'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-medium text-[var(--orvexa-ink)]">
                        {record.ok ? formatLatency(record.latencyMs) : '--'}
                      </td>
                      <td className="py-3 pr-5 pl-4 text-right font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
                        {formatDateAndTime(record.timestamp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
