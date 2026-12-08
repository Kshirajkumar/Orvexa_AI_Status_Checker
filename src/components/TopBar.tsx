import { ArrowUpRight, Moon, RefreshCw, Sun } from 'lucide-react';

export type PageRoute = 'status' | 'history' | 'endpoints';

interface TopBarProps {
  activePage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  isProbing: boolean;
  onRunProbe: () => void;
}

const NAV_ITEMS: { id: PageRoute; label: string; href: string }[] = [
  { id: 'status', label: 'Live Status', href: '/' },
  { id: 'history', label: 'Latency History', href: '/history' },
  { id: 'endpoints', label: 'Endpoints', href: '/endpoints' },
];

export function TopBar({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  isProbing,
  onRunProbe,
}: TopBarProps) {
  const handleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    page: PageRoute,
  ) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      onNavigate(page);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--orvexa-line)] bg-[var(--orvexa-bg-elevated)] backdrop-blur-md">
      <div className="mx-auto flex h-[58px] w-full max-w-[1216px] items-center justify-between gap-2 px-3 sm:h-[72px] sm:gap-6 sm:px-6 md:gap-8 md:px-8">
        {/* Zone 1: Single Orvexa SVG Wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, 'status')}
          className="inline-flex min-w-0 shrink-0 cursor-pointer items-center whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--orvexa-blue)]"
          aria-label="Orvexa Status Home"
        >
          <img
            src={theme === 'dark' ? '/orvexa-logo-dark.svg' : '/orvexa-logo.svg'}
            alt="Orvexa"
            className="h-[24px] w-auto select-none sm:h-[32px] md:h-[34px]"
          />
        </a>

        {/* Zone 2: Clean single-line navigation links (Desktop/Tablet) */}
        <nav aria-label="Primary Navigation" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.id)}
                aria-current={active ? 'page' : undefined}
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
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + Live Check + Animated Orvexa Product CTA */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] text-[var(--orvexa-muted)] transition-colors duration-150 hover:border-[var(--orvexa-line-strong)] hover:text-[var(--orvexa-ink)] sm:h-10 sm:w-10 sm:rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Moon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
          </button>

          <button
            type="button"
            onClick={onRunProbe}
            disabled={isProbing}
            aria-label={isProbing ? 'Running live check' : 'Run Check'}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--orvexa-line)] bg-[var(--orvexa-card)] px-2 text-[12px] font-semibold text-[var(--orvexa-ink)] transition-colors duration-150 hover:border-[var(--orvexa-blue)] hover:text-[var(--orvexa-blue)] disabled:cursor-not-allowed disabled:opacity-65 min-[410px]:px-2.5 sm:h-10 sm:gap-2 sm:rounded-[10px] sm:px-3.5 sm:text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            <span className="hidden min-[410px]:inline sm:hidden">{isProbing ? '...' : 'Check'}</span>
            <span className="hidden sm:inline">{isProbing ? 'Checking...' : 'Run Check'}</span>
          </button>

          <a
            href="https://www.getorvexa.in"
            target="_blank"
            rel="noopener noreferrer"
            className="orvexa-product-cta group inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] px-2.5 text-[12px] font-semibold text-white sm:h-10 sm:gap-2 sm:rounded-[10px] sm:px-4 sm:text-[13px] dark:text-[#071124] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--orvexa-blue)]"
          >
            <span className="relative flex h-1.5 w-1.5 shrink-0 sm:h-2 sm:w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-80 dark:bg-emerald-700" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400 sm:h-2 sm:w-2 dark:bg-emerald-800" />
            </span>
            <span className="sm:hidden">Orvexa</span>
            <span className="hidden sm:inline">Open Orvexa</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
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
            <a
              key={item.id}
              href={item.href}
              onClick={(e) => handleLinkClick(e, item.id)}
              aria-current={active ? 'page' : undefined}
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
            </a>
          );
        })}
      </nav>
    </header>
  );
}
