import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, XCircle } from 'lucide-react';
import type { EndpointId, ProbeRecord, StatusCacheSnapshot } from '../types/status';
import { formatDateAndTime, formatLatency, formatTimestamp, formatTriggerLabel } from '../utils/formatters';
import { UptimeCalendar } from './UptimeCalendar';

interface LatencyHistoryPageProps {
  snapshot: StatusCacheSnapshot;
}

type StatusFilter = 'all' | 'nominal' | 'cold-start' | 'failed';
type EndpointFilter = 'all' | EndpointId;
type HistoryLimit = 'latest-only' | '15' | '30' | '60' | 'all';
type ChartWindow = '12' | '24' | '48' | '60' | '90' | '120';
type GraphMode = 'bars' | 'trend' | 'distribution';

export function LatencyHistoryPage({ snapshot }: LatencyHistoryPageProps) {
  const [chartEndpoint, setChartEndpoint] = useState<EndpointId>('api-health');
  const [chartWindow, setChartWindow] = useState<ChartWindow>('48');
  const [graphMode, setGraphMode] = useState<GraphMode>('bars');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tableEndpoint, setTableEndpoint] = useState<EndpointFilter>('all');
  const [historyLimit, setHistoryLimit] = useState<HistoryLimit>('latest-only');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredRecord, setHoveredRecord] = useState<ProbeRecord | null>(null);

  // FIFO sliding series: newest N probes, rendered oldest (left) -> newest (right)
  const chartSeries = useMemo(() => {
    const count = Number(chartWindow);
    return snapshot.history
      .filter((r) => r.endpointId === chartEndpoint)
      .slice(0, count)
      .reverse();
  }, [snapshot.history, chartEndpoint, chartWindow]);

  const chartMetrics = useMemo(() => {
    const okLatencies = chartSeries
      .filter((r) => r.ok)
      .map((r) => r.latencyMs)
      .sort((a, b) => a - b);

    if (okLatencies.length === 0) {
      return { p50: null, p95: null, avg: null, peak: null };
    }
    const p50 = okLatencies[Math.floor((okLatencies.length - 1) * 0.5)];
    const p95 =
      okLatencies[Math.min(okLatencies.length - 1, Math.ceil(okLatencies.length * 0.95) - 1)];
    const avg = Math.round(okLatencies.reduce((sum, n) => sum + n, 0) / okLatencies.length);
    const peak = okLatencies[okLatencies.length - 1];
    return { p50, p95, avg, peak };
  }, [chartSeries]);

  const maxChartMs = useMemo(() => {
    const peak = chartSeries.reduce((m, r) => Math.max(m, r.latencyMs), 0);
    return Math.max(500, Math.ceil((peak * 1.15) / 100) * 100);
  }, [chartSeries]);

  // Distribution buckets across the selected window
  const distributionBuckets = useMemo(() => {
    const buckets = [
      { label: '< 200 ms', count: 0, color: 'bg-[#10b981]' },
      { label: '200 – 500 ms', count: 0, color: 'bg-[var(--orvexa-blue)]' },
      { label: '500 – 1,500 ms', count: 0, color: 'bg-[#38bdf8]' },
      { label: '1,500 – 3,000 ms', count: 0, color: 'bg-[#f59e0b]' },
      { label: '> 3,000 ms (Slow)', count: 0, color: 'bg-[#d97706]' },
      { label: 'Failed', count: 0, color: 'bg-[#ef4444]' },
    ];
    for (const r of chartSeries) {
      if (!r.ok) buckets[5].count += 1;
      else if (r.latencyMs >= 3000) buckets[4].count += 1;
      else if (r.latencyMs >= 1500) buckets[3].count += 1;
      else if (r.latencyMs >= 500) buckets[2].count += 1;
      else if (r.latencyMs >= 200) buckets[1].count += 1;
      else buckets[0].count += 1;
    }
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, maxCount };
  }, [chartSeries]);

  // Endpoint comparison averages
  const endpointComparison = useMemo(() => {
    const maxAvg = Math.max(
      1,
      ...snapshot.endpoints.map((ep) => ep.avgLatencyMs ?? ep.lastLatencyMs ?? 0),
    );
    return { maxAvg };
  }, [snapshot.endpoints]);

  // SVG Trend Line path coordinates
  const trendGeometry = useMemo(() => {
    if (chartSeries.length === 0) return null;
    const width = 900;
    const height = 180;
    const padX = 12;
    const padY = 16;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const points = chartSeries.map((r, i) => {
      const x =
        chartSeries.length === 1
          ? width / 2
          : padX + (i / (chartSeries.length - 1)) * usableW;
      const ratio = Math.min(1, r.latencyMs / maxChartMs);
      const y = height - padY - ratio * usableH;
      return { x, y, record: r };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

    return { width, height, points, linePath, areaPath };
  }, [chartSeries, maxChartMs]);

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

  const visibleLogs = useMemo(() => {
    if (historyLimit === 'latest-only') {
      const seen = new Set<EndpointId>();
      const latestPerEndpoint: ProbeRecord[] = [];
      for (const rec of filteredLogs) {
        if (!seen.has(rec.endpointId)) {
          seen.add(rec.endpointId);
          latestPerEndpoint.push(rec);
        }
      }
      return latestPerEndpoint;
    }
    if (historyLimit === 'all') {
      return filteredLogs;
    }
    return filteredLogs.slice(0, Number(historyLimit));
  }, [filteredLogs, historyLimit]);

  const thresholdRatio = Math.min(1, snapshot.coldStartThresholdMs / maxChartMs);
  const showThresholdLine = maxChartMs >= snapshot.coldStartThresholdMs * 0.75;

  return (
    <div className="space-y-7 sm:space-y-9">
      <section className="flex flex-col justify-between gap-4 pt-1 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
            Live sliding cache · {snapshot.history.length} stored probe events
          </p>
          <h1 className="font-display mt-2 text-[clamp(1.65rem,3.2vw,2.5rem)] font-semibold tracking-[-0.03em] text-[var(--orvexa-ink)]">
            Latency, Uptime &amp; History
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex w-full items-center gap-1 rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-1 sm:w-auto">
            {snapshot.endpoints.map((ep) => {
              const active = chartEndpoint === ep.id;
              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => setChartEndpoint(ep.id)}
                  className={`flex-1 cursor-pointer whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 sm:flex-none ${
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
        </div>
      </section>

      {/* Latency Graphs Section (Bars / Trend Line / Distribution & Compare) */}
      <section className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-4 border-b border-[var(--orvexa-line)] pb-5 sm:grid-cols-4">
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Median (p50)</span>
            <p className="font-mono-tabular mt-1 text-[18px] font-semibold text-[var(--orvexa-ink)] sm:text-[20px]">
              {formatLatency(chartMetrics.p50)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">p95 Latency</span>
            <p className="font-mono-tabular mt-1 text-[18px] font-semibold text-[var(--orvexa-ink)] sm:text-[20px]">
              {formatLatency(chartMetrics.p95)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Mean Response</span>
            <p className="font-mono-tabular mt-1 text-[18px] font-semibold text-[var(--orvexa-ink)] sm:text-[20px]">
              {formatLatency(chartMetrics.avg)}
            </p>
          </div>
          <div>
            <span className="text-[12px] text-[var(--orvexa-muted)]">Peak Observed</span>
            <p className="font-mono-tabular mt-1 text-[18px] font-semibold text-[var(--orvexa-ink)] sm:text-[20px]">
              {formatLatency(chartMetrics.peak)}
            </p>
          </div>
        </div>

        {/* Graph Controls Toolbar */}
        <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {/* Graph View Switcher */}
            <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-0.5">
              {(
                [
                  { id: 'bars', label: 'Bar Graph' },
                  { id: 'trend', label: 'Trend Line' },
                  { id: 'distribution', label: 'Distribution' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setGraphMode(mode.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    graphMode === mode.id
                      ? 'bg-[var(--orvexa-card)] text-[var(--orvexa-ink)] shadow-xs'
                      : 'text-[var(--orvexa-muted)] hover:text-[var(--orvexa-ink)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {/* Expanded FIFO Bar Window Selector */}
            <select
              aria-label="Chart bar window size"
              value={chartWindow}
              onChange={(e) => setChartWindow(e.target.value as ChartWindow)}
              className="h-8 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-2.5 text-[12px] font-medium text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none"
            >
              <option value="12">Latest 12 bars</option>
              <option value="24">Latest 24 bars</option>
              <option value="48">Latest 48 bars</option>
              <option value="60">Latest 60 bars</option>
              <option value="90">Latest 90 bars</option>
              <option value="120">Latest 120 bars</option>
            </select>
          </div>

          <span className="font-mono-tabular truncate text-[12px] text-[var(--orvexa-muted)]">
            {hoveredRecord
              ? `${formatDateAndTime(hoveredRecord.timestamp)} · ${
                  hoveredRecord.ok ? formatLatency(hoveredRecord.latencyMs) : '--'
                } · HTTP ${hoveredRecord.statusCode ?? '--'} · ${formatTriggerLabel(hoveredRecord.trigger)}`
              : chartSeries.length > 0
                ? `Rolling window: ${chartSeries.length} checks`
                : '--'}
          </span>
        </div>

        {/* Graph Canvas */}
        <div className="mt-4">
          {chartSeries.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-[10px] border border-dashed border-[var(--orvexa-line)] font-mono-tabular text-[13px] text-[var(--orvexa-muted)] sm:h-56">
              --
            </div>
          ) : graphMode === 'bars' ? (
            <div
              className="relative flex h-48 items-end gap-[2px] rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 pt-6 pb-3 sm:h-56 sm:gap-[3px] sm:px-4"
              onMouseLeave={() => setHoveredRecord(null)}
            >
              {showThresholdLine && (
                <div
                  className="pointer-events-none absolute inset-x-3 border-t border-dashed border-[var(--orvexa-amber)] opacity-60 sm:inset-x-4"
                  style={{ bottom: `calc(${thresholdRatio * 100}% * 0.85 + 12px)` }}
                >
                  <span className="font-mono-tabular absolute -top-5 right-0 text-[10.5px] text-[var(--orvexa-amber)]">
                    3,000 ms latency threshold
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
                    onClick={() => setHoveredRecord(record)}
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
          ) : graphMode === 'trend' && trendGeometry ? (
            <div
              className="relative rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-3 sm:p-4"
              onMouseLeave={() => setHoveredRecord(null)}
            >
              <svg
                viewBox={`0 0 ${trendGeometry.width} ${trendGeometry.height}`}
                className="h-44 w-full overflow-visible sm:h-52"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="orvexaTrendFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--orvexa-blue)" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="var(--orvexa-blue)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                <path d={trendGeometry.areaPath} fill="url(#orvexaTrendFill)" />
                <path
                  d={trendGeometry.linePath}
                  fill="none"
                  stroke="var(--orvexa-blue)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {trendGeometry.points.map((pt) => {
                  const isHovered = hoveredRecord?.id === pt.record.id;
                  const dotFill = !pt.record.ok
                    ? '#ef4444'
                    : pt.record.coldStartDetected
                      ? '#f59e0b'
                      : '#10b981';

                  return (
                    <g key={pt.record.id}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5.5 : chartSeries.length > 60 ? 2 : 3.2}
                        fill={dotFill}
                        stroke="var(--orvexa-card)"
                        strokeWidth="1.5"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredRecord(pt.record)}
                        onClick={() => setHoveredRecord(pt.record)}
                      />
                    </g>
                  );
                })}
              </svg>
              <div className="mt-2 flex items-center justify-between font-mono-tabular text-[11px] text-[var(--orvexa-faint)]">
                <span>{formatTimestamp(chartSeries[0]?.timestamp ?? null)}</span>
                <span>Peak scale: {formatLatency(maxChartMs)}</span>
                <span>{formatTimestamp(chartSeries[chartSeries.length - 1]?.timestamp ?? null)}</span>
              </div>
            </div>
          ) : (
            /* Distribution & Endpoint Comparison Bars */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-4">
                <h3 className="text-[13px] font-semibold text-[var(--orvexa-ink)]">
                  Latency Distribution ({chartSeries.length} probes)
                </h3>
                <div className="mt-3 space-y-2.5">
                  {distributionBuckets.buckets.map((bucket) => {
                    const pct = Math.round((bucket.count / distributionBuckets.maxCount) * 100);
                    return (
                      <div key={bucket.label} className="space-y-1">
                        <div className="flex items-center justify-between font-mono-tabular text-[11.5px]">
                          <span className="text-[var(--orvexa-muted)]">{bucket.label}</span>
                          <span className="font-semibold text-[var(--orvexa-ink)]">
                            {bucket.count}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--orvexa-line)]/60">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${bucket.color}`}
                            style={{ width: `${bucket.count > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-4">
                <h3 className="text-[13px] font-semibold text-[var(--orvexa-ink)]">
                  Cross-Service Mean Latency Comparison
                </h3>
                <div className="mt-3 space-y-3.5">
                  {snapshot.endpoints.map((ep) => {
                    const value = ep.avgLatencyMs ?? ep.lastLatencyMs;
                    const widthPct = value
                      ? Math.max(6, Math.round((value / endpointComparison.maxAvg) * 100))
                      : 0;
                    return (
                      <div key={ep.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="truncate font-medium text-[var(--orvexa-ink)]">
                            {ep.name}
                          </span>
                          <span className="font-mono-tabular shrink-0 font-semibold text-[var(--orvexa-ink)]">
                            {formatLatency(value)} · p95 {formatLatency(ep.p95LatencyMs)}
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-[4px] bg-[var(--orvexa-line)]/60">
                          <div
                            className="h-full rounded-[4px] bg-[var(--orvexa-blue)] transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Uptime Calendar */}
      <UptimeCalendar dailyStats={snapshot.dailyStats || []} history={snapshot.history} />

      {/* Probe Log with Limit & Latest Only Dropdown */}
      <section className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--orvexa-line)] p-4 sm:p-5 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'nominal', label: 'Nominal' },
                { id: 'cold-start', label: 'Slow Responses' },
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

          <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
            <select
              aria-label="History display limit"
              value={historyLimit}
              onChange={(e) => setHistoryLimit(e.target.value as HistoryLimit)}
              className="h-9 w-full rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 text-[13px] font-medium text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none sm:w-auto"
            >
              <option value="latest-only">Latest Only (Current)</option>
              <option value="15">Latest 15 Checks</option>
              <option value="30">Latest 30 Checks</option>
              <option value="60">Latest 60 Checks</option>
              <option value="all">All Cached ({filteredLogs.length})</option>
            </select>

            <select
              aria-label="Filter by endpoint"
              value={tableEndpoint}
              onChange={(e) => setTableEndpoint(e.target.value as EndpointFilter)}
              className="h-9 w-full rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 text-[13px] text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none sm:w-auto"
            >
              <option value="all">All Endpoints</option>
              <option value="api-health">Orvexa Backend Health</option>
              <option value="api-root">Orvexa API Gateway</option>
              <option value="web-portal">Orvexa Web Portal</option>
            </select>

            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--orvexa-faint)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search status, URL..."
                className="h-9 w-full rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] pr-3 pl-8 text-[13px] text-[var(--orvexa-ink)] placeholder:text-[var(--orvexa-faint)] focus:border-[var(--orvexa-blue)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--orvexa-line)] bg-[var(--orvexa-bg)]/60 px-4 py-2 text-[12px] font-mono-tabular text-[var(--orvexa-faint)] sm:px-5">
          <span>
            Showing {visibleLogs.length} of {filteredLogs.length} matching records
          </span>
          <span>
            {historyLimit === 'latest-only'
              ? 'View: Latest probe per endpoint'
              : `Limit: ${historyLimit === 'all' ? 'All cached' : `Latest ${historyLimit}`}`}
          </span>
        </div>

        {visibleLogs.length === 0 ? (
          <div className="p-10 text-center font-mono-tabular text-[14px] text-[var(--orvexa-muted)]">
            --
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--orvexa-line)] md:hidden">
              {visibleLogs.map((record) => {
                const statusTone = !record.ok
                  ? 'text-[var(--orvexa-red)]'
                  : record.coldStartDetected
                    ? 'text-[var(--orvexa-amber)]'
                    : 'text-[var(--orvexa-green)]';
                const statusLabel = !record.ok
                  ? 'Failed'
                  : record.coldStartDetected
                    ? 'Slow'
                    : 'Healthy';

                return (
                  <div key={record.id} className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--orvexa-ink)]">
                        {record.endpointName}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[12.5px] font-semibold ${statusTone}`}>
                        {!record.ok ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : record.coldStartDetected ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="font-mono-tabular truncate text-[11.5px] text-[var(--orvexa-faint)]">
                      {record.resolvedUrl}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
                      <span>
                        HTTP {record.statusCode ?? '--'} · {record.ok ? formatLatency(record.latencyMs) : '--'} · {formatTriggerLabel(record.trigger)}
                      </span>
                      <span>{formatTimestamp(record.timestamp)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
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
                  {visibleLogs.map((record) => {
                    const statusTone = !record.ok
                      ? 'text-[var(--orvexa-red)]'
                      : record.coldStartDetected
                        ? 'text-[var(--orvexa-amber)]'
                        : 'text-[var(--orvexa-green)]';
                    const statusLabel = !record.ok
                      ? 'Failed'
                      : record.coldStartDetected
                        ? 'Slow'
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
                          {formatTriggerLabel(record.trigger)}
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
          </>
        )}
      </section>
    </div>
  );
}
