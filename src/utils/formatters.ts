import type { HealthState } from '../types/status';

export interface StatusMeta {
  label: string;
  shortLabel: string;
  bannerText: string;
  description: string;
  textClass: string;
  bannerClass: string;
}

export function getStatusMeta(status: HealthState): StatusMeta {
  switch (status) {
    case 'operational':
      return {
        label: 'Operational',
        shortLabel: 'Operational',
        bannerText: 'All Systems Operational',
        description:
          'Every 1 minute the background worker pings api.getorvexa.in to prevent Render idle sleep.',
        textClass: 'text-[var(--orvexa-green)]',
        bannerClass: 'bg-[#10b981] dark:bg-[#147754] text-white',
      };
    case 'cold-start':
      return {
        label: 'Cold-Start Wakeup',
        shortLabel: 'Cold Wake',
        bannerText: 'Slow Response · Cold-Start Detected',
        description:
          'Response exceeded 3,000 ms, indicating the Render container spun up from idle. 1-minute pings keep it warm.',
        textClass: 'text-[var(--orvexa-amber)]',
        bannerClass: 'bg-[#d97706] text-white',
      };
    case 'degraded':
      return {
        label: 'Degraded',
        shortLabel: 'Degraded',
        bannerText: 'Partial Service Degradation',
        description:
          'One or more monitored endpoints failed their latest live verification check.',
        textClass: 'text-[var(--orvexa-amber)]',
        bannerClass: 'bg-[#d97706] text-white',
      };
    case 'outage':
      return {
        label: 'Unreachable',
        shortLabel: 'Down',
        bannerText: 'Backend Service Unreachable',
        description:
          'The primary Orvexa backend health endpoint failed consecutive verification probes.',
        textClass: 'text-[var(--orvexa-red)]',
        bannerClass: 'bg-[#dc2626] text-white',
      };
    default:
      return {
        label: '--',
        shortLabel: '--',
        bannerText: 'Running Initial Live Verification...',
        description:
          'Waiting for the backend worker to finish its first live request to api.getorvexa.in.',
        textClass: 'text-[var(--orvexa-muted)]',
        bannerClass: 'bg-[var(--orvexa-blue)] text-white dark:text-[#071124]',
      };
  }
}

export function formatLatency(ms: number | null): string {
  if (ms === null || Number.isNaN(ms)) return '--';
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return `${Math.round(ms)} ms`;
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return '--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateAndTime(iso: string | null): string {
  if (!iso) return '--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatRelativeTime(iso: string | null, nowMs: number): string {
  if (!iso) return '--';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '--';
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '--';
  const parsed = Date.parse(targetIso);
  if (Number.isNaN(parsed)) return '--';
  const remainingSec = Math.max(0, Math.ceil((parsed - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
