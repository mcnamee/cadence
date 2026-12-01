import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { cx } from './ui';
import { Icon, type IconName } from './icons';

export const ScrollRoot = createContext<RefObject<HTMLElement | null> | null>(null);

/** iOS-style screen: sticky inline nav bar that fades in as the large title scrolls away. */
export function Screen({ title, eyebrow, children, banner, navLogo }: { title: string; eyebrow?: string; children: ReactNode; banner?: ReactNode; navLogo?: ReactNode }) {
  const root = useContext(ScrollRoot);
  const titleRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const el = titleRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { root: root?.current ?? null, rootMargin: '-44px 0px 0px 0px', threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  return (
    <>
      {/* At the top the bar is a solid page-coloured surface. In the installed (standalone) web app, iOS blurs content near the
          top screen edge unless a solid bar sits there; with only translucent/no background the wordmark was rendered blurred.
          Once the title scrolls away the bar switches to the translucent blur layer. */}
      <div data-collapsed={collapsed || undefined} className={cx('sticky top-0 z-20 pt-safe-t', !collapsed && 'bg-bg')}>
        {/* Blur layer is only mounted once the title has scrolled away (WebKit mis-renders backdrop-filter at opacity 0). */}
        {collapsed && (
          <div aria-hidden data-testid="nav-blur" className="absolute inset-0 z-0 bg-bg/80 backdrop-blur-xl supports-[not(backdrop-filter:blur(1px))]:bg-bg" />
        )}
        <div className="relative z-[1] grid h-11 place-items-center">
          {navLogo ?? <span aria-hidden className={cx('text-[17px] font-semibold transition-opacity duration-150', collapsed ? 'opacity-100' : 'opacity-0')}>{title}</span>}
          {collapsed && <span aria-hidden className="absolute inset-x-0 bottom-0 h-px scale-y-50 bg-separator" />}
        </div>
      </div>
      <div className="pl-safe-l pr-safe-r">
        <div className="px-4">
          <div ref={titleRef} className="pb-2">
            {eyebrow && <p className="text-footnote font-semibold uppercase text-label-2">{eyebrow}</p>}
            <h1 className="text-large-title text-label">{title}</h1>
          </div>
          {banner}
        </div>
        <div className="px-4 pb-[calc(62px+max(env(safe-area-inset-bottom),8px)+28px)]">{children}</div>
      </div>
    </>
  );
}

export type Tab = 'today' | 'program' | 'progress' | 'settings';
const TABS: Array<{ id: Tab; label: string; icon: IconName }> = [
  { id: 'today', label: 'Today', icon: 'play-circle' },
  { id: 'program', label: 'Program', icon: 'calendar-days' },
  { id: 'progress', label: 'Progress', icon: 'chart-bar' },
  { id: 'settings', label: 'Settings', icon: 'cog-6-tooth' },
];

export function TabBar({ tab, onSelect }: { tab: Tab; onSelect: (t: Tab) => void }) {
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-[max(env(safe-area-inset-bottom),8px)] z-30 px-4" aria-label="Main">
      <div
        role="tablist" aria-label="Sections"
        className="pointer-events-auto mx-auto grid h-[62px] max-w-[448px] grid-cols-4 rounded-full bg-surface/75 p-1 shadow-float ring-1 ring-[var(--hairline)] backdrop-blur-xl backdrop-saturate-150 supports-[not(backdrop-filter:blur(1px))]:bg-surface"
      >
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={active} aria-controls="panel" onClick={() => onSelect(t.id)}
              className={cx('flex flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-medium transition-transform duration-100 active:scale-[0.92]', active ? 'bg-fill-3 text-accent' : 'text-label-2')}
            >
              <Icon name={t.icon} solid={active} size={24} />
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
