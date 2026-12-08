import { useCallback, useEffect, useState } from 'react';
import { TopBar, type PageRoute } from './components/TopBar';
import { LiveStatusPage } from './components/LiveStatusPage';
import { LatencyHistoryPage } from './components/LatencyHistoryPage';
import { EndpointsPage } from './components/EndpointsPage';
import type { StatusCacheSnapshot } from './types/status';
import { syncRouteSeo } from './utils/seo';

function parseRouteFromLocation(): PageRoute {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path.includes('/history') || hash.includes('history')) return 'history';
  if (path.includes('/endpoints') || hash.includes('endpoints')) return 'endpoints';
  return 'status';
}

export default function App() {
  const [activePage, setActivePage] = useState<PageRoute>(() => parseRouteFromLocation());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });
  const [snapshot, setSnapshot] = useState<StatusCacheSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProbing, setIsProbing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchCachedStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Status API returned HTTP ${response.status}`);
      }
      const data = (await response.json()) as StatusCacheSnapshot;
      setSnapshot(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach status backend');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleRunProbe = useCallback(async () => {
    if (isProbing) return;
    setIsProbing(true);
    try {
      const response = await fetch('/api/probe', { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Probe failed with HTTP ${response.status}`);
      }
      const data = (await response.json()) as StatusCacheSnapshot;
      setSnapshot(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Probe request failed');
    } finally {
      setIsProbing(false);
    }
  }, [isProbing]);

  const handleNavigate = useCallback((page: PageRoute) => {
    setActivePage(page);
    const nextPath = page === 'status' ? '/' : `/${page}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      try {
        localStorage.setItem('orvexa-status-theme', next);
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onPopState = () => setActivePage(parseRouteFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load cached telemetry and refresh every 10s (reads warm server cache without hitting api.getorvexa.in directly)
  useEffect(() => {
    void fetchCachedStatus();
    const pollId = window.setInterval(() => {
      void fetchCachedStatus();
    }, 10_000);
    return () => window.clearInterval(pollId);
  }, [fetchCachedStatus]);

  // Fast retry while initial startup probe completes
  useEffect(() => {
    if (!snapshot || snapshot.overallStatus !== 'initializing') return;
    const quickId = window.setTimeout(() => {
      void fetchCachedStatus();
    }, 1800);
    return () => window.clearTimeout(quickId);
  }, [snapshot, fetchCachedStatus]);

  // Sync document title, description, canonical, OpenGraph, and JSON-LD for active route
  useEffect(() => {
    syncRouteSeo(activePage, snapshot);
  }, [activePage, snapshot]);

  // 1-second live countdown clock
  useEffect(() => {
    const tickId = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tickId);
  }, []);

  return (
    <div className="orvexa-canvas flex min-h-screen flex-col text-[var(--orvexa-ink)]">
      <TopBar
        activePage={activePage}
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        isProbing={isProbing || Boolean(snapshot?.isProbing)}
        onRunProbe={() => void handleRunProbe()}
      />

      <main className="mx-auto w-full max-w-[1216px] flex-1 px-4 py-6 sm:px-6 sm:py-10 md:px-8 md:py-12">
        {errorMessage && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-[12px] border border-[var(--orvexa-red)] bg-[var(--orvexa-red-soft)] px-4 py-3 text-[13.5px] text-[var(--orvexa-red)]">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => void fetchCachedStatus()}
              className="cursor-pointer font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading && !snapshot ? (
          <div className="space-y-6">
            <div className="h-10 w-64 max-w-full animate-pulse rounded-[10px] bg-[var(--orvexa-line)] opacity-50" />
            <div className="h-28 w-full animate-pulse rounded-[14px] bg-[var(--orvexa-line)] opacity-40" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-[14px] bg-[var(--orvexa-line)] opacity-40"
                />
              ))}
            </div>
          </div>
        ) : snapshot ? (
          <>
            {activePage === 'status' && (
              <LiveStatusPage
                snapshot={snapshot}
                nowMs={nowMs}
                isProbing={isProbing || snapshot.isProbing}
                onRunProbe={() => void handleRunProbe()}
                onNavigate={handleNavigate}
              />
            )}
            {activePage === 'history' && <LatencyHistoryPage snapshot={snapshot} />}
            {activePage === 'endpoints' && <EndpointsPage snapshot={snapshot} />}
          </>
        ) : null}
      </main>

      <footer className="border-t border-[var(--orvexa-line)]">
        <div className="mx-auto flex w-full max-w-[1216px] flex-col items-start justify-between gap-3 px-4 py-6 text-[12px] text-[var(--orvexa-muted)] sm:flex-row sm:items-center sm:px-6 sm:text-[12.5px] md:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--orvexa-ink)]">Orvexa</span>
            <span aria-hidden="true">·</span>
            <span>Practice automation for Chartered Accountants · Real-time service status</span>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end sm:gap-4">
            <a
              href="https://api.getorvexa.in/api/v1/health"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[var(--orvexa-blue)]"
            >
              API Health
            </a>
            <a
              href="https://www.getorvexa.in"
              target="_blank"
              rel="noopener noreferrer"
              className="orvexa-product-cta group inline-flex items-center justify-center gap-1.5 rounded-[8px] px-3.5 py-2 text-[12px] font-semibold text-white sm:px-3 sm:py-1.5 dark:text-[#071124]"
            >
              <span>Visit Orvexa</span>
              <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5">
                →
              </span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
