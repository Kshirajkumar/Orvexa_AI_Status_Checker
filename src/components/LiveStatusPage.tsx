import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type { EndpointSummary, HealthState, ProbeRecord, StatusCacheSnapshot } from '../types/status';
import {
  formatCountdown,
  formatLatency,
  formatRelativeTime,
  formatTimestamp,
  getStatusMeta,
} from '../utils/formatters';
import type { PageRoute } from './TopBar';

interface LiveStatusPageProps {
  snapshot: StatusCacheSnapshot;
  nowMs: number;
  isProbing: boolean;
  onRunProbe: () => void;
  onNavigate: (page: PageRoute) => void;
}

type StripBarCount = 20 | 40 | 60 | 80;

function StatusIcon({ status, className = 'h-4 w-4' }: { status: HealthState; className?: string }) {
  switch (status) {
    case 'operational':
      return <CheckCircle2 className={className} />;
    case 'cold-start':
    case 'degraded':
      return <AlertTriangle className={className} />;
    case 'outage':
      return <XCircle className={className} />;
    default:
      return <RefreshCw className={`${className} animate-spin`} />;
  }
}

function ServiceStatusRow({
  endpoint,
  records,
  barCount,
}: {
  endpoint: EndpointSummary;
  records: ProbeRecord[];
  barCount: StripBarCount;
}) {
  const [hovered, setHovered] = useState<ProbeRecord | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const meta = getStatusMeta(endpoint.status);
  // FIFO sliding window: always take latest `barCount` probes, oldest on left -> newest on right
  const recent = records
    .filter((r) => r.endpointId === endpoint.id)
    .slice(0, barCount)
    .reverse();

  const slots: (ProbeRecord | null)[] = Array.from({ length: barCount }, (_, idx) => {
    const offset = barCount - recent.length;
    return idx >= offset ? recent[idx - offset] : null;
  });

  const oldestRecord = recent[0] || null;
  const latestRecord = recent[recent.length - 1] || null;

  return (
    <div className="p-4 transition-colors duration-150 hover:bg-[var(--orvexa-card-subtle)]/60 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[var(--orvexa-ink)] sm:text-[16px]">
            {endpoint.name}
          </h3>
          <button
            type="button"
            onClick={() => setShowInfo((prev) => !prev)}
            aria-label={`Details for ${endpoint.name}`}
            aria-expanded={showInfo}
            className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--orvexa-faint)] transition-colors hover:text-[var(--orvexa-blue)] focus-visible:outline-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>

        <span className={`inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold sm:text-[14px] ${meta.textClass}`}>
          <StatusIcon status={endpoint.status} className="h-4 w-4 shrink-0" />
          <span>{meta.shortLabel}</span>
        </span>
      </div>

      {showInfo && (
        <div className="mt-2 break-words rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--orvexa-muted)]">
          <span className="font-mono-tabular break-all text-[var(--orvexa-ink)]">
            {endpoint.primaryUrl}
          </span>
          <span className="mx-2 text-[var(--orvexa-faint)]">·</span>
          <span>{endpoint.description}</span>
        </div>
      )}

      {/* FIFO Sliding Uptime Bar Strip (responsive gap & height) */}
      <div
        className="mt-4 grid gap-[2px] sm:gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${barCount}, minmax(0, 1fr))` }}
        onMouseLeave={() => setHovered(null)}
        role="img"
        aria-label={`${endpoint.name} latest ${barCount} recorded checks`}
      >
        {slots.map((slot, index) => {
          let barColor = 'bg-[var(--orvexa-line)] opacity-45';
          if (slot) {
            if (!slot.ok) {
              barColor = 'bg-[#ef4444]';
            } else if (slot.coldStartDetected) {
              barColor = 'bg-[#f59e0b]';
            } else {
              barColor = 'bg-[#10b981]';
            }
          }

          return (
            <button
              key={slot ? slot.id : `empty-${index}`}
              type="button"
              onMouseEnter={() => setHovered(slot)}
              onFocus={() => setHovered(slot)}
              onClick={() => setHovered(slot)}
              aria-label={
                slot
                  ? `${formatTimestamp(slot.timestamp)} ${slot.ok ? `${slot.latencyMs}ms` : 'Failed'}`
                  : '--'
              }
              className={`h-8 w-full rounded-[2px] transition-transform duration-150 hover:scale-y-110 focus-visible:outline-1 focus-visible:outline-[var(--orvexa-blue)] sm:h-9 ${barColor}`}
            />
          );
        })}
      </div>

      {/* Bottom Rule Row */}
      <div className="mt-3 flex items-center gap-2.5 text-[11.5px] font-mono-tabular text-[var(--orvexa-faint)] sm:gap-3 sm:text-[12px]">
        <span className="shrink-0">
          {oldestRecord ? formatTimestamp(oldestRecord.timestamp) : '--'}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--orvexa-line)]" />
        <span className="truncate text-[var(--orvexa-muted)]">
          {hovered
            ? `${formatTimestamp(hovered.timestamp)} · ${
                hovered.ok ? formatLatency(hovered.latencyMs) : hovered.error || 'Failed'
              }`
            : endpoint.uptimePercent !== null
              ? `${endpoint.uptimePercent.toFixed(1)}% uptime`
              : '--'}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--orvexa-line)]" />
        <span className="shrink-0">
          {latestRecord ? formatTimestamp(latestRecord.timestamp) : '--'}
        </span>
      </div>
    </div>
  );
}

export function LiveStatusPage({
  snapshot,
  nowMs,
  isProbing,
  onRunProbe,
  onNavigate,
}: LiveStatusPageProps) {
  const [barCount, setBarCount] = useState<StripBarCount>(40);

  const overallMeta = getStatusMeta(snapshot.overallStatus);
  const apiEndpoint =
    snapshot.endpoints.find((ep) => ep.id === 'api-health') || snapshot.endpoints[0];

  const intervalMs = snapshot.intervalMs || 60000;
  const nextAtMs = snapshot.nextCheckAt ? Date.parse(snapshot.nextCheckAt) : null;
  const remainingMs = nextAtMs ? Math.max(0, nextAtMs - nowMs) : null;
  const progressPercent =
    remainingMs !== null
      ? Math.min(100, Math.max(0, ((intervalMs - remainingMs) / intervalMs) * 100))
      : 0;

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* Hero Header & Semantic Status Banner */}
      <section className="pt-1">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-tabular text-[11.5px] text-[var(--orvexa-muted)] sm:text-[12px]">
              Orvexa Platform · Real-time telemetry · Last updated{' '}
              {formatRelativeTime(snapshot.lastCheckedAt, nowMs)}
            </p>
            <h1
              className="font-display mt-2 text-[clamp(1.75rem,3.8vw,3rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--orvexa-ink)]"
              style={{ textWrap: 'balance' }}
            >
              Orvexa System Status
            </h1>
          </div>

          <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3 shrink-0">
            <a
              href="https://www.getorvexa.in"
              target="_blank"
              rel="noopener noreferrer"
              className="orvexa-product-cta group col-span-2 inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[13.5px] font-semibold text-white sm:col-span-1 sm:w-auto sm:px-5 dark:text-[#071124] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-80 dark:bg-emerald-700" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 dark:bg-emerald-800" />
              </span>
              <span>Launch Orvexa</span>
              <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            <button
              type="button"
              onClick={onRunProbe}
              disabled={isProbing}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--orvexa-line-strong)] bg-[var(--orvexa-card)] px-3 text-[12.5px] font-semibold text-[var(--orvexa-ink)] transition-colors duration-150 hover:border-[var(--orvexa-blue)] hover:text-[var(--orvexa-blue)] disabled:opacity-60 sm:w-auto sm:gap-2 sm:px-4 sm:text-[13px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isProbing ? 'Checking...' : 'Verify Live'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('endpoints')}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-[10px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] px-3 text-[12.5px] font-medium text-[var(--orvexa-blue)] transition-colors hover:border-[var(--orvexa-blue)] hover:underline sm:w-auto sm:border-0 sm:bg-transparent sm:px-2 sm:text-[13px]"
            >
              <span>Endpoints</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Full-Width Semantic Status Banner */}
        <div
          className={`mt-5 flex flex-col justify-between gap-2.5 rounded-[10px] px-5 py-4 shadow-sm sm:mt-6 sm:flex-row sm:items-center sm:px-6 ${overallMeta.bannerClass}`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3">
            <StatusIcon status={snapshot.overallStatus} className="h-5 w-5 shrink-0" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.015em] sm:text-[19px]">
              {overallMeta.bannerText}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono-tabular text-[12px] opacity-95 sm:text-[12.5px]">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Next check in {formatCountdown(snapshot.nextCheckAt, nowMs)}</span>
          </div>
        </div>

        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--orvexa-line)]">
          <div
            className="h-full rounded-full bg-[var(--orvexa-blue)] transition-[width] duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </section>

      {/* Responsive 2x2 (mobile/tablet) -> 4-Column (desktop) Telemetry Strip */}
      <section aria-label="Live Metrics">
        <div className="grid grid-cols-2 overflow-hidden rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] lg:grid-cols-4">
          <div className="border-r border-b border-[var(--orvexa-line)] p-4 sm:p-5 lg:border-b-0">
            <p className="text-[11.5px] font-medium text-[var(--orvexa-muted)] sm:text-[12px]">
              Backend Status
            </p>
            <p className={`font-display mt-1.5 text-[19px] font-semibold sm:text-[22px] ${overallMeta.textClass}`}>
              {overallMeta.shortLabel}
            </p>
            <p className="font-mono-tabular mt-1 truncate text-[11px] text-[var(--orvexa-faint)] sm:text-[12px]">
              HTTP {apiEndpoint.statusCode ?? '--'} · /api/v1/health
            </p>
          </div>

          <div className="border-b border-[var(--orvexa-line)] p-4 sm:p-5 lg:border-r lg:border-b-0">
            <p className="text-[11.5px] font-medium text-[var(--orvexa-muted)] sm:text-[12px]">
              Latest Latency
            </p>
            <p className="font-mono-tabular mt-1.5 text-[19px] font-semibold text-[var(--orvexa-ink)] sm:text-[22px]">
              {formatLatency(apiEndpoint.lastLatencyMs)}
            </p>
            <p className="font-mono-tabular mt-1 truncate text-[11px] text-[var(--orvexa-faint)] sm:text-[12px]">
              Avg {formatLatency(apiEndpoint.avgLatencyMs)} · p95 {formatLatency(apiEndpoint.p95LatencyMs)}
            </p>
          </div>

          <div className="border-r border-[var(--orvexa-line)] p-4 sm:p-5">
            <p className="text-[11.5px] font-medium text-[var(--orvexa-muted)] sm:text-[12px]">
              Recorded Uptime
            </p>
            <p className="font-mono-tabular mt-1.5 text-[19px] font-semibold text-[var(--orvexa-ink)] sm:text-[22px]">
              {apiEndpoint.uptimePercent !== null ? `${apiEndpoint.uptimePercent.toFixed(2)}%` : '--'}
            </p>
            <p className="font-mono-tabular mt-1 truncate text-[11px] text-[var(--orvexa-faint)] sm:text-[12px]">
              {apiEndpoint.totalChecks > 0
                ? `${apiEndpoint.successfulChecks}/${apiEndpoint.totalChecks} checks`
                : '--'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-[11.5px] font-medium text-[var(--orvexa-muted)] sm:text-[12px]">
              Completed Checks
            </p>
            <p className="font-mono-tabular mt-1.5 text-[19px] font-semibold text-[var(--orvexa-ink)] sm:text-[22px]">
              {snapshot.totalCyclesRun > 0 ? `${snapshot.totalCyclesEstimated ? '~' : ''}${snapshot.totalCyclesRun}` : '--'}
            </p>
            <p className="font-mono-tabular mt-1 truncate text-[11px] text-[var(--orvexa-faint)] sm:text-[12px]">
              Last verified {formatTimestamp(snapshot.lastCheckedAt)}
            </p>
          </div>
        </div>
      </section>

      {/* Stacked FIFO Uptime Strips with Bar Count Selector */}
      <section aria-label="Service Uptime Matrix">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-[13px] sm:text-[13.5px]">
          <span className="text-[var(--orvexa-muted)]">
            Live sliding window · latest {barCount} probes (oldest drops as new arrives)
          </span>

          <div className="flex items-center gap-3">
            <select
              aria-label="Number of uptime bars to show"
              value={barCount}
              onChange={(e) => setBarCount(Number(e.target.value) as StripBarCount)}
              className="h-8 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] px-2.5 text-[12.5px] font-medium text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none"
            >
              <option value={20}>20 bars</option>
              <option value={40}>40 bars</option>
              <option value={60}>60 bars</option>
              <option value={80}>80 bars</option>
            </select>

            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="cursor-pointer font-medium text-[var(--orvexa-blue)] hover:underline"
            >
              View calendar &amp; history
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--orvexa-line)] overflow-hidden rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)]">
          {snapshot.endpoints.map((endpoint) => (
            <ServiceStatusRow
              key={endpoint.id}
              endpoint={endpoint}
              records={snapshot.history}
              barCount={barCount}
            />
          ))}
        </div>
      </section>

      {/* Live Cached Response Snapshot */}
      <section aria-label="Live Cached Payload">
        <div className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-[16px] font-semibold text-[var(--orvexa-ink)] sm:text-[17px]">
                Latest Real Response Payload
              </h2>
              <p className="mt-0.5 break-all text-[12.5px] text-[var(--orvexa-muted)] sm:text-[13px]">
                {apiEndpoint.primaryUrl} · Captured at {formatTimestamp(apiEndpoint.lastCheckedAt)}
              </p>
            </div>
            <span className="font-mono-tabular shrink-0 text-[12px] text-[var(--orvexa-faint)]">
              GET · HTTP {apiEndpoint.statusCode ?? '--'}
            </span>
          </div>

          <pre className="font-mono-tabular mt-4 overflow-x-auto rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-3.5 text-[12px] leading-relaxed text-[var(--orvexa-ink)] sm:p-4 sm:text-[12.5px]">
            {apiEndpoint.lastError
              ? `Error: ${apiEndpoint.lastError}`
              : apiEndpoint.lastResponsePreview || '--'}
          </pre>
        </div>
      </section>
    </div>
  );
}
