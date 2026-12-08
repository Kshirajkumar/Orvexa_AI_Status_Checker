import { Moon, RefreshCw, Sun } from 'lucide-react';

export type PageRoute = 'status' | 'history' | 'endpoints';

interface TopBarProps {
  activePage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  isProbing: boolean;
  onRunProbe: () => void;
}

const NAV_ITEMS: { id: PageRoute; label: string }[] = [
  { id: 'status', label: 'Live Status' },
  { id: 'history', label: 'Latency History' },
  { id: 'endpoints', label: 'Endpoints' },
];

export function TopBar({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  isProbing,
  onRunProbe,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--orvexa-line)] bg-[var(--orvexa-bg-elevated)] backdrop-blur-md">
      <div className="mx-auto flex h-[62px] w-full max-w-[1216px] items-center justify-between gap-4 px-4 sm:h-[72px] sm:gap-8 sm:px-6 md:px-8">
        {/* Zone 1: Single Orvexa SVG Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('status')}
          className="inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--orvexa-blue)]"
          aria-label="Orvexa Status Home"
        >
          <img
            src={theme === 'dark' ? '/orvexa-logo-dark.svg' : '/orvexa-logo.svg'}
            alt="Orvexa"
            className="h-[28px] w-auto select-none sm:h-[34px]"
          />
        </button>

        {/* Zone 2: Clean single-line navigation links (Desktop/Tablet) */}
        <nav aria-label="Primary Navigation" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative shrink-0 cursor-pointer whitespace-nowrap py-2 text-[14px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--orvexa-blue)] ${
                  active
                    ? 'text-[var(--orvexa-ink)]'
                    : 'text-[var(--orvexa-muted)] hover:text-[var(--orvexa-ink)]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-[var(--orvexa-blue)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + Primary Action */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[9px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] text-[var(--orvexa-muted)] transition-colors duration-150 hover:border-[var(--orvexa-line-strong)] hover:text-[var(--orvexa-ink)] sm:h-10 sm:w-10 sm:rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onRunProbe}
            disabled={isProbing}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--orvexa-blue)] px-3 text-[12.5px] font-semibold text-white transition-all duration-150 hover:bg-[var(--orvexa-blue-hover)] disabled:cursor-not-allowed disabled:opacity-65 sm:h-10 sm:gap-2 sm:rounded-[10px] sm:px-4 sm:text-[13px] dark:text-[#071124] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{isProbing ? 'Checking...' : 'Run Check'}</span>
          </button>
        </div>
      </div>

      {/* Mobile full-width balanced 3-tab bar (< md) */}
      <nav
        aria-label="Mobile Navigation"
        className="grid grid-cols-3 border-t border-[var(--orvexa-line)] md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative flex min-h-[40px] items-center justify-center whitespace-nowrap px-2 text-[12.5px] font-medium transition-colors ${
                active
                  ? 'text-[var(--orvexa-blue)]'
                  : 'text-[var(--orvexa-muted)] hover:text-[var(--orvexa-ink)]'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-[var(--orvexa-blue)]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
