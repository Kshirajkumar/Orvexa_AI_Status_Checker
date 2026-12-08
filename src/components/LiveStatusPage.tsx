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

function RenderStyleServiceRow({
  endpoint,
  records,
}: {
  endpoint: EndpointSummary;
  records: ProbeRecord[];
}) {
  const [hovered, setHovered] = useState<ProbeRecord | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const meta = getStatusMeta(endpoint.status);
  const recent = records
    .filter((r) => r.endpointId === endpoint.id)
    .slice(0, 40)
    .reverse();

  const slots: (ProbeRecord | null)[] = Array.from({ length: 40 }, (_, idx) => {
    const offset = 40 - recent.length;
    return idx >= offset ? recent[idx - offset] : null;
  });

  const oldestRecord = recent[0] || null;
  const latestRecord = recent[recent.length - 1] || null;

  return (
    <div className="p-6 transition-colors duration-150 hover:bg-[var(--orvexa-card-subtle)]/60">
      {/* Row Header: Name + (?) info button left, Status right */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--orvexa-ink)]">
            {endpoint.name}
          </h3>
          <button
            type="button"
            onClick={() => setShowInfo((prev) => !prev)}
            aria-label={`Details for ${endpoint.name}`}
            aria-expanded={showInfo}
            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[var(--orvexa-faint)] transition-colors hover:text-[var(--orvexa-blue)] focus-visible:outline-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>

        <span className={`inline-flex items-center gap-1.5 text-[14px] font-semibold ${meta.textClass}`}>
          <StatusIcon status={endpoint.status} className="h-4 w-4 shrink-0" />
          <span>{meta.shortLabel}</span>
        </span>
      </div>

      {showInfo && (
        <div className="mt-2 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--orvexa-muted)]">
          <span className="font-mono-tabular text-[var(--orvexa-ink)]">{endpoint.primaryUrl}</span>
          <span className="mx-2 text-[var(--orvexa-faint)]">·</span>
          <span>{endpoint.description}</span>
        </div>
      )}

      {/* Tall crisp Render-style Uptime Bars (only real probes colored; unrecorded slots remain neutral) */}
      <div
        className="mt-4 grid grid-cols-40 gap-[3px] sm:gap-[4px]"
        onMouseLeave={() => setHovered(null)}
        role="img"
        aria-label={`${endpoint.name} recorded check history`}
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
              aria-label={
                slot
                  ? `${formatTimestamp(slot.timestamp)} ${slot.ok ? `${slot.latencyMs}ms` : 'Failed'}`
                  : '--'
              }
              className={`h-9 w-full rounded-[2px] transition-transform duration-150 hover:scale-y-110 focus-visible:outline-1 focus-visible:outline-[var(--orvexa-blue)] ${barColor}`}
            />
          );
        })}
      </div>

      {/* Bottom Rule Row matching status.render.com */}
      <div className="mt-3 flex items-center gap-3 text-[12px] font-mono-tabular text-[var(--orvexa-faint)]">
        <span className="shrink-0">
          {oldestRecord ? formatTimestamp(oldestRecord.timestamp) : '--'}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--orvexa-line)]" />
        <span className="shrink-0 text-[var(--orvexa-muted)]">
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
    <div className="space-y-9">
      {/* Hero Header & Iconic Semantic Status Banner */}
      <section className="pt-1">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono-tabular text-[12px] text-[var(--orvexa-muted)]">
              api.getorvexa.in · 1-minute keep-alive · Last verified{' '}
              {formatRelativeTime(snapshot.lastCheckedAt, nowMs)}
            </p>
            <h1
              className="font-display mt-2.5 text-[clamp(2rem,3.8vw,3rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-[var(--orvexa-ink)]"
              style={{ textWrap: 'balance' }}
            >
              Orvexa System Status
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onRunProbe}
              disabled={isProbing}
              className="inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--orvexa-line-strong)] bg-[var(--orvexa-card)] px-4 text-[13px] font-semibold text-[var(--orvexa-ink)] transition-colors duration-150 hover:border-[var(--orvexa-blue)] hover:text-[var(--orvexa-blue)] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isProbing ? 'Probing...' : 'Verify Live Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('endpoints')}
              className="inline-flex h-10 cursor-pointer items-center gap-1 whitespace-nowrap px-2 text-[13px] font-medium text-[var(--orvexa-blue)] hover:underline"
            >
              <span>Setup Guide</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Full-Width Semantic Status Banner (Render-inspired, Orvexa-refined) */}
        <div
          className={`mt-6 flex flex-col justify-between gap-3 rounded-[10px] px-6 py-4.5 shadow-sm sm:flex-row sm:items-center ${overallMeta.bannerClass}`}
        >
          <div className="flex items-center gap-3">
            <StatusIcon status={snapshot.overallStatus} className="h-5 w-5 shrink-0" />
            <span className="font-display text-[19px] font-semibold tracking-[-0.015em]">
              {overallMeta.bannerText}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono-tabular text-[12.5px] opacity-95">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Next keep-alive in {formatCountdown(snapshot.nextCheckAt, nowMs)}</span>
          </div>
        </div>

        {/* Thin 5-minute cycle progress track */}
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--orvexa-line)]">
          <div
            className="h-full rounded-full bg-[var(--orvexa-blue)] transition-[width] duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </section>

      {/* 4-Column Telemetry Strip (strictly -- if not yet measured) */}
      <section aria-label="Live Metrics">
        <div className="grid grid-cols-1 overflow-hidden rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] sm:grid-cols-2 lg:grid-cols-4">
          <div className="border-b border-[var(--orvexa-line)] p-5 sm:border-r lg:border-b-0">
            <p className="text-[12px] font-medium text-[var(--orvexa-muted)]">Backend Status</p>
            <p className={`font-display mt-1.5 text-[22px] font-semibold ${overallMeta.textClass}`}>
              {overallMeta.shortLabel}
            </p>
            <p className="font-mono-tabular mt-1 text-[12px] text-[var(--orvexa-faint)]">
              HTTP {apiEndpoint.statusCode ?? '--'} · /api/v1/health
            </p>
          </div>

          <div className="border-b border-[var(--orvexa-line)] p-5 lg:border-r lg:border-b-0">
            <p className="text-[12px] font-medium text-[var(--orvexa-muted)]">Latest Latency</p>
            <p className="font-mono-tabular mt-1.5 text-[22px] font-semibold text-[var(--orvexa-ink)]">
              {formatLatency(apiEndpoint.lastLatencyMs)}
            </p>
            <p className="font-mono-tabular mt-1 text-[12px] text-[var(--orvexa-faint)]">
              Avg {formatLatency(apiEndpoint.avgLatencyMs)} · p95 {formatLatency(apiEndpoint.p95LatencyMs)}
            </p>
          </div>

          <div className="border-b border-[var(--orvexa-line)] p-5 sm:border-r sm:border-b-0">
            <p className="text-[12px] font-medium text-[var(--orvexa-muted)]">Recorded Uptime</p>
            <p className="font-mono-tabular mt-1.5 text-[22px] font-semibold text-[var(--orvexa-ink)]">
              {apiEndpoint.uptimePercent !== null ? `${apiEndpoint.uptimePercent.toFixed(2)}%` : '--'}
            </p>
            <p className="font-mono-tabular mt-1 text-[12px] text-[var(--orvexa-faint)]">
              {apiEndpoint.totalChecks > 0
                ? `${apiEndpoint.successfulChecks} / ${apiEndpoint.totalChecks} checks passed`
                : '--'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-[12px] font-medium text-[var(--orvexa-muted)]">Keep-Alive Cycles</p>
            <p className="font-mono-tabular mt-1.5 text-[22px] font-semibold text-[var(--orvexa-ink)]">
              {snapshot.totalCyclesRun > 0 ? snapshot.totalCyclesRun : '--'}
            </p>
            <p className="font-mono-tabular mt-1 text-[12px] text-[var(--orvexa-faint)]">
              Last tick {formatTimestamp(snapshot.lastCheckedAt)}
            </p>
          </div>
        </div>
      </section>

      {/* Render-Style Stacked Uptime Strips */}
      <section aria-label="Service Uptime Matrix">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          <span className="text-[var(--orvexa-muted)]">
            Recorded uptime across recent 1-minute probes
          </span>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="cursor-pointer font-medium text-[var(--orvexa-blue)] hover:underline"
          >
            View historical uptime
          </button>
        </div>

        <div className="divide-y divide-[var(--orvexa-line)] overflow-hidden rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)]">
          {snapshot.endpoints.map((endpoint) => (
            <RenderStyleServiceRow
              key={endpoint.id}
              endpoint={endpoint}
              records={snapshot.history}
            />
          ))}
        </div>
      </section>

      {/* Live Cached Response Snapshot */}
      <section aria-label="Live Cached Payload">
        <div className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[var(--orvexa-ink)]">
                Latest Real Response Payload
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--orvexa-muted)]">
                {apiEndpoint.primaryUrl} · Captured at {formatTimestamp(apiEndpoint.lastCheckedAt)}
              </p>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--orvexa-faint)]">
              GET · HTTP {apiEndpoint.statusCode ?? '--'}
            </span>
          </div>

          <pre className="font-mono-tabular mt-4 overflow-x-auto rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-4 text-[12.5px] leading-relaxed text-[var(--orvexa-ink)]">
            {apiEndpoint.lastError
              ? `Error: ${apiEndpoint.lastError}`
              : apiEndpoint.lastResponsePreview || '--'}
          </pre>
        </div>
      </section>
    </div>
  );
}
