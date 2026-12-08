import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DailyUptimeStat, EndpointId, ProbeRecord } from '../types/status';
import { formatLatency } from '../utils/formatters';

interface UptimeCalendarProps {
  dailyStats: DailyUptimeStat[];
  history: ProbeRecord[];
}

type CalendarScope = 'all' | EndpointId;

interface DayAggregate {
  date: string;
  totalChecks: number;
  successfulChecks: number;
  coldStartCount: number;
  avgLatencyMs: number | null;
  uptimePercent: number;
}

const WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAYS_FULL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function UptimeCalendar({ dailyStats, history }: UptimeCalendarProps) {
  const [scope, setScope] = useState<CalendarScope>('all');
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toLocalDateKey(new Date()));

  const dayMap = useMemo(() => {
    const map = new Map<
      string,
      { totalChecks: number; successfulChecks: number; coldStartCount: number; totalLatencyMs: number }
    >();

    // Prefer persisted dailyStats; fallback to live history records if dailyStats not yet populated
    const sourceStats: DailyUptimeStat[] =
      dailyStats.length > 0
        ? dailyStats
        : history.map((rec) => ({
            date: rec.timestamp.slice(0, 10),
            endpointId: rec.endpointId,
            totalChecks: 1,
            successfulChecks: rec.ok ? 1 : 0,
            coldStartCount: rec.coldStartDetected ? 1 : 0,
            totalLatencyMs: rec.ok ? rec.latencyMs : 0,
          }));

    for (const stat of sourceStats) {
      if (scope !== 'all' && stat.endpointId !== scope) continue;
      // Convert UTC YYYY-MM-DD to local YYYY-MM-DD key when possible so Today aligns with user's local clock
      const parsed = new Date(`${stat.date}T12:00:00Z`);
      const localKey = Number.isNaN(parsed.getTime()) ? stat.date : toLocalDateKey(parsed);
      const prev = map.get(localKey) || {
        totalChecks: 0,
        successfulChecks: 0,
        coldStartCount: 0,
        totalLatencyMs: 0,
      };
      prev.totalChecks += stat.totalChecks;
      prev.successfulChecks += stat.successfulChecks;
      prev.coldStartCount += stat.coldStartCount;
      prev.totalLatencyMs += stat.totalLatencyMs;
      map.set(localKey, prev);
    }

    const result = new Map<string, DayAggregate>();
    for (const [date, agg] of map.entries()) {
      if (agg.totalChecks === 0) continue;
      result.set(date, {
        date,
        totalChecks: agg.totalChecks,
        successfulChecks: agg.successfulChecks,
        coldStartCount: agg.coldStartCount,
        avgLatencyMs:
          agg.successfulChecks > 0 ? Math.round(agg.totalLatencyMs / agg.successfulChecks) : null,
        uptimePercent: Number(((agg.successfulChecks / agg.totalChecks) * 100).toFixed(1)),
      });
    }
    return result;
  }, [dailyStats, history, scope]);

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mon=0 .. Sun=6
  const todayKey = toLocalDateKey(new Date());

  const monthLabel = monthCursor.toLocaleString([], { month: 'long', year: 'numeric' });

  const calendarCells: (null | { day: number; dateKey: string; stats: DayAggregate | null })[] =
    useMemo(() => {
      const cells: (null | { day: number; dateKey: string; stats: DayAggregate | null })[] = [];
      for (let i = 0; i < firstWeekday; i++) {
        cells.push(null);
      }
      for (let day = 1; day <= daysInMonth; day++) {
        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        cells.push({
          day,
          dateKey,
          stats: dayMap.get(dateKey) || null,
        });
      }
      return cells;
    }, [firstWeekday, daysInMonth, year, month, dayMap]);

  const selectedStats = dayMap.get(selectedDateKey) || null;

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const jumpToday = () => {
    const now = new Date();
    setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateKey(toLocalDateKey(now));
  };

  return (
    <section
      aria-label="Uptime Calendar"
      className="rounded-[12px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] p-4 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--orvexa-line)] pb-4 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-5 w-5 shrink-0 text-[var(--orvexa-blue)]" />
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[var(--orvexa-ink)]">
              Daily Uptime Calendar
            </h2>
            <p className="text-[12.5px] text-[var(--orvexa-muted)]">
              Recorded daily availability · Days without checks display --
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
          <select
            aria-label="Calendar service filter"
            value={scope}
            onChange={(e) => setScope(e.target.value as CalendarScope)}
            className="h-9 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-2.5 text-[12.5px] text-[var(--orvexa-ink)] focus:border-[var(--orvexa-blue)] focus:outline-none"
          >
            <option value="all">All Services</option>
            <option value="api-health">Backend Health</option>
            <option value="api-root">API Gateway</option>
            <option value="web-portal">Web Portal</option>
          </select>

          <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] p-0.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--orvexa-muted)] transition-colors hover:bg-[var(--orvexa-card)] hover:text-[var(--orvexa-ink)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[118px] px-2 text-center text-[12.5px] font-semibold text-[var(--orvexa-ink)]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--orvexa-muted)] transition-colors hover:bg-[var(--orvexa-card)] hover:text-[var(--orvexa-ink)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={jumpToday}
            className="h-9 cursor-pointer rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-3 text-[12px] font-medium text-[var(--orvexa-ink)] transition-colors hover:border-[var(--orvexa-blue)] hover:text-[var(--orvexa-blue)]"
          >
            Today
          </button>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11.5px] font-medium text-[var(--orvexa-faint)] sm:gap-2">
        {WEEKDAYS_FULL.map((label, idx) => (
          <div key={label} className="py-1">
            <span className="sm:hidden">{WEEKDAYS_SHORT[idx]}</span>
            <span className="hidden sm:inline">{label}</span>
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="mt-1 grid grid-cols-7 gap-1.5 sm:gap-2">
        {calendarCells.map((cell, index) => {
          if (!cell) {
            return <div key={`blank-${index}`} className="min-h-[54px] sm:min-h-[72px]" />;
          }

          const { day, dateKey, stats } = cell;
          const isSelected = selectedDateKey === dateKey;
          const isToday = dateKey === todayKey;

          let toneClasses =
            'border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] text-[var(--orvexa-muted)]';
          let uptimeTone = 'text-[var(--orvexa-faint)]';
          let dotTone = 'bg-[var(--orvexa-line)]';

          if (stats) {
            if (stats.uptimePercent >= 99.5 && stats.coldStartCount === 0) {
              toneClasses =
                'border-[#10b981]/35 bg-[#10b981]/10 text-[var(--orvexa-ink)] dark:border-[#2c9b70]/40 dark:bg-[#2c9b70]/15';
              uptimeTone = 'text-[var(--orvexa-green)]';
              dotTone = 'bg-[#10b981]';
            } else if (stats.uptimePercent > 0) {
              toneClasses =
                'border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[var(--orvexa-ink)]';
              uptimeTone = 'text-[var(--orvexa-amber)]';
              dotTone = 'bg-[#f59e0b]';
            } else {
              toneClasses =
                'border-[#ef4444]/40 bg-[#ef4444]/10 text-[var(--orvexa-ink)]';
              uptimeTone = 'text-[var(--orvexa-red)]';
              dotTone = 'bg-[#ef4444]';
            }
          }

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDateKey(dateKey)}
              className={`flex min-h-[54px] cursor-pointer flex-col justify-between rounded-[8px] border p-1.5 text-left transition-all duration-150 hover:border-[var(--orvexa-blue)] sm:min-h-[72px] sm:p-2.5 ${toneClasses} ${
                isSelected ? 'ring-2 ring-[var(--orvexa-blue)] ring-offset-1 ring-offset-[var(--orvexa-card)]' : ''
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`font-mono-tabular text-[11px] font-semibold sm:text-[12px] ${
                    isToday ? 'text-[var(--orvexa-blue)]' : ''
                  }`}
                >
                  {day}
                </span>
                <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotTone}`} />
              </div>

              <div className="mt-1">
                <div className={`font-mono-tabular text-[10.5px] font-semibold sm:text-[12px] ${uptimeTone}`}>
                  {stats ? `${stats.uptimePercent}%` : '--'}
                </div>
                <div className="hidden font-mono-tabular text-[10px] text-[var(--orvexa-faint)] sm:block">
                  {stats ? `${stats.totalChecks} checks` : '--'}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day Telemetry Summary */}
      <div className="mt-4 flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-bg)] px-4 py-3 text-[12.5px] sm:flex-row sm:items-center">
        <div className="font-mono-tabular font-semibold text-[var(--orvexa-ink)]">
          {selectedDateKey}
          {selectedDateKey === todayKey ? ' (Today)' : ''}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[var(--orvexa-muted)]">
          <span>
            Uptime:{' '}
            <strong className="text-[var(--orvexa-ink)]">
              {selectedStats ? `${selectedStats.uptimePercent}%` : '--'}
            </strong>
          </span>
          <span>
            Checks:{' '}
            <strong className="text-[var(--orvexa-ink)]">
              {selectedStats
                ? `${selectedStats.successfulChecks}/${selectedStats.totalChecks}`
                : '--'}
            </strong>
          </span>
          <span>
            Avg Latency:{' '}
            <strong className="text-[var(--orvexa-ink)]">
              {selectedStats ? formatLatency(selectedStats.avgLatencyMs) : '--'}
            </strong>
          </span>
          <span>
            Slow Responses:{' '}
            <strong className="text-[var(--orvexa-ink)]">
              {selectedStats ? selectedStats.coldStartCount : '--'}
            </strong>
          </span>
        </div>
      </div>
    </section>
  );
}
