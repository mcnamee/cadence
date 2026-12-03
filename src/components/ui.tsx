import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons';

/** Where overlays portal to. The player sets this to its Shadow-themed root so sheets/alerts inherit the dark tokens. */
export const OverlayRoot = createContext<HTMLElement | null>(null);

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

// ---------------- Buttons ----------------
type Variant = 'primary' | 'player' | 'tinted' | 'grey' | 'plain' | 'danger-plain';
const VARIANTS: Record<Variant, string> = {
  primary: 'h-[56px] w-full rounded-btn bg-cta text-on-cta shadow-[var(--cta-edge)] text-headline',
  player: 'h-[72px] w-full rounded-player bg-cta text-on-cta shadow-[var(--cta-edge)] text-title-3 font-semibold',
  tinted: 'h-[50px] rounded-btn bg-accent-soft text-accent text-headline px-4',
  grey: 'h-[50px] rounded-btn bg-fill-3 text-label text-headline px-4',
  plain: 'min-h-tap px-2 text-accent text-body active:opacity-40',
  'danger-plain': 'min-h-tap px-2 text-danger text-body active:opacity-40',
};
export function Button({ variant = 'primary', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const pressed = variant === 'plain' || variant === 'danger-plain' ? '' : 'active:scale-[0.97] active:brightness-95 transition duration-100 ease-ios-out';
  return (
    <button type="button" className={cx('inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none', VARIANTS[variant], pressed, className)} {...rest}>
      {children}
    </button>
  );
}

export function IconButton({ icon, label, size = 44, solid, className, ...rest }: { icon: IconName; label: string; size?: 44 | 56; solid?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" aria-label={label}
      className={cx('grid shrink-0 place-items-center rounded-full bg-fill-3 text-label active:bg-fill transition-colors disabled:opacity-40 disabled:pointer-events-none', size === 56 ? 'size-[56px]' : 'size-11', className)}
      {...rest}
    >
      <Icon name={icon} solid={solid} size={size === 56 ? 24 : 20} />
    </button>
  );
}

// ---------------- Surfaces ----------------
export function Card({ className, children, hero, tint, ...rest }: { className?: string; children: ReactNode; hero?: boolean; tint?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('rounded-card', tint ? 'bg-accent-soft' : 'bg-surface', hero ? 'p-5' : 'p-4', className)} {...rest}>
      {children}
    </div>
  );
}

export function Chip({ children, accent }: { children: ReactNode; accent?: boolean }) {
  return (
    <span className={cx('inline-flex h-7 items-center rounded-full px-2.5 text-footnote font-medium', accent ? 'bg-accent-soft text-accent' : 'bg-fill-3 text-label-2')}>
      {children}
    </span>
  );
}

export function Section({ header, footer, children, className }: { header?: string; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-6', className)}>
      {header && <h2 className="px-4 pb-1.5 text-footnote font-normal uppercase text-label-2">{header}</h2>}
      {children}
      {footer && <p className="px-4 pt-1.5 text-footnote text-label-2">{footer}</p>}
    </section>
  );
}

export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('overflow-hidden rounded-group bg-surface', className)}>{children}</div>;
}

export function IconTile({ icon, color, dark }: { icon: IconName; color: string; dark?: boolean }) {
  return (
    <span className={cx('grid size-[29px] shrink-0 place-items-center rounded-[7px]', dark ? 'text-black' : 'text-white')} style={{ background: color }}>
      <Icon name={icon} solid size={18} />
    </span>
  );
}

/** A grouped-list row. Tappable when onClick is set. */
export function Row({
  icon, iconColor, iconDark, label, value, chevron, onClick, children, stacked, destructive, centered, className,
}: {
  icon?: IconName; iconColor?: string; iconDark?: boolean; label?: ReactNode; value?: ReactNode; chevron?: boolean; onClick?: () => void;
  children?: ReactNode; stacked?: boolean; destructive?: boolean; centered?: boolean; className?: string;
}) {
  const left = icon ? '57px' : '16px';
  const inner = (
    <>
      {icon && iconColor && <IconTile icon={icon} color={iconColor} dark={iconDark} />}
      {stacked ? (
        <div className="min-w-0 flex-1">
          <div className="text-body">{label}</div>
          <div className="mt-2">{children}</div>
        </div>
      ) : (
        <>
          {label !== undefined && <span className={cx('text-body', centered ? 'flex-1 text-center' : 'min-w-0 flex-1', destructive && 'text-danger')}>{label}</span>}
          {value !== undefined && <span className="text-body text-label-2">{value}</span>}
          {children}
        </>
      )}
      {chevron && <Icon name="chevron-right" size={16} className="text-label-3" />}
    </>
  );
  const base = cx('row-sep flex min-h-tap w-full items-center gap-3 px-4 py-[11px] text-left', className);
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cx(base, 'active:bg-fill-2 transition-colors duration-200 active:duration-0')} style={{ ['--sep-left' as string]: left }}>
        {inner}
      </button>
    );
  }
  return <div className={base} style={{ ['--sep-left' as string]: left }}>{inner}</div>;
}

// ---------------- Controls ----------------
export function Switch({ label, checked, onChange, disabled, icon, iconColor }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; icon?: IconName; iconColor?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="row-sep flex min-h-tap w-full items-center gap-3 px-4 py-[8px]" style={{ ['--sep-left' as string]: icon ? '57px' : '16px' }}>
      {icon && iconColor && <IconTile icon={icon} color={iconColor} />}
      <span className="min-w-0 flex-1 text-body">{label}</span>
      <input
        id={id} type="checkbox" role="switch" className="ios-switch" checked={checked} disabled={disabled} aria-checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        {...({ switch: '' } as Record<string, string>)}
      />
    </label>
  );
}

export function Segmented<T extends string | number>({
  label, options, value, onChange, className, labelFor,
}: { label: string; options: readonly T[]; value: T | null; onChange: (v: T) => void; className?: string; labelFor?: (v: T) => string }) {
  const idx = value === null ? -1 : options.indexOf(value);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); onChange(options[Math.min(options.length - 1, idx + 1)]); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); onChange(options[Math.max(0, idx - 1)]); }
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className={cx('relative grid h-[32px] shrink-0 rounded-control bg-fill-3 p-[2px]', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span
        aria-hidden className={cx('absolute bottom-[2px] top-[2px] rounded-[7px] bg-[rgb(var(--thumb))] shadow-thumb transition-transform duration-[250ms] ease-ios ', idx < 0 && 'opacity-0')}
        style={{ width: `calc((100% - 4px) / ${options.length})`, left: 2, transform: `translateX(${Math.max(0, idx) * 100}%)` }}
      />
      {options.map((o) => {
        const sel = o === value;
        return (
          <button
            key={String(o)} type="button" role="radio" aria-checked={sel} tabIndex={sel || (idx < 0 && o === options[0]) ? 0 : -1} onClick={() => onChange(o)}
            className={cx('relative z-10 text-[13px] before:absolute before:-inset-y-2 before:inset-x-0 before:content-[""]', sel ? 'font-semibold' : 'font-medium')}
          >
            {labelFor ? labelFor(o) : String(o)}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  label, display, onDec, onInc, decDisabled, incDisabled, decLabel, incLabel, className,
}: {
  label: string; display: string; onDec: () => void; onInc: () => void; decDisabled?: boolean; incDisabled?: boolean; decLabel?: string; incLabel?: string; className?: string;
}) {
  return (
    <div role="group" aria-label={`${label}, ${display}`} className={cx('flex shrink-0 items-center gap-3', className)}>
      <span aria-live="polite" className="tnum min-w-[4.5rem] text-right text-body text-label-2">{display}</span>
      <div className="relative flex h-[32px] w-[94px] rounded-[8px] bg-fill-3">
        <button type="button" aria-label={decLabel ?? `Decrease ${label.toLowerCase()}`} disabled={decDisabled} onClick={onDec}
          className="relative grid flex-1 place-items-center rounded-l-[8px] text-label active:bg-fill-2 disabled:text-label-3 before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']">
          <Icon name="minus" size={20} strokeWidth={2} />
        </button>
        <span aria-hidden className="my-auto h-[18px] w-px bg-separator" />
        <button type="button" aria-label={incLabel ?? `Increase ${label.toLowerCase()}`} disabled={incDisabled} onClick={onInc}
          className="relative grid flex-1 place-items-center rounded-r-[8px] text-label active:bg-fill-2 disabled:text-label-3 before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']">
          <Icon name="plus" size={20} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

export function Ring({ progress, size, stroke = 8, children, accent = true, label, className }: { progress: number; size: number | string; stroke?: number; children?: ReactNode; accent?: boolean; label?: string; className?: string }) {
  const r = 50 - stroke / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, progress));
  return (
    <div className={cx('relative', className)} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={stroke} className="stroke-fill-3" />
        <circle
          cx="50" cy="50" r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" className={cx('ring-progress', accent ? 'stroke-accent' : 'stroke-label-2')}
          strokeDasharray={c} strokeDashoffset={c * (1 - p)}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

// ---------------- Overlays ----------------
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';

const overlayStack: object[] = [];
function useOverlay(open: boolean, onClose: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const token = {};
    overlayStack.push(token);
    const trigger = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const el = ref.current;
    el?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (overlayStack[overlayStack.length - 1] !== token) return; // only the topmost overlay reacts
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key === 'Tab' && el) {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      overlayStack.splice(overlayStack.indexOf(token), 1);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      trigger?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

export function Sheet({
  open, onClose, title, children, action, large, z = 'z-[60]', hideTitle,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; action?: ReactNode; large?: boolean; z?: string; hideTitle?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const root = useContext(OverlayRoot);
  const titleId = useId();
  const [dy, setDy] = useState(0);
  const drag = useRef<{ y: number; t: number } | null>(null);
  useOverlay(open, onClose, ref);
  if (!open) return null;
  const down = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; drag.current = { y: e.clientY, t: performance.now() }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const move = (e: React.PointerEvent) => { if (drag.current) setDy(Math.max(0, e.clientY - drag.current.y)); };
  const up = () => {
    if (!drag.current) return;
    const dt = performance.now() - drag.current.t;
    const flick = dy / Math.max(1, dt) > 0.5;
    drag.current = null;
    if (flick || dy > 160) onClose();
    setDy(0);
  };
  return createPortal(
    <div className={cx('fixed inset-0', z)}>
      <div className="anim-fade absolute inset-0 bg-scrim" onClick={onClose} aria-hidden />
      <div
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cx('anim-sheet absolute inset-x-0 bottom-0 mx-auto flex max-w-[480px] flex-col rounded-t-btn bg-surface shadow-sheet', large ? 'h-[calc(100dvh-env(safe-area-inset-top)-10px)]' : 'max-h-[calc(100dvh-env(safe-area-inset-top)-10px)]')}
        style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: dy ? 'none' : undefined }}
      >
        <div className="touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="mx-auto mt-[5px] h-[5px] w-9 rounded-full bg-label-3/50" />
          <div className="relative flex h-14 items-center justify-center px-4">
            <h2 id={titleId} data-autofocus tabIndex={-1} className={cx('text-[17px] font-semibold outline-none', hideTitle && 'sr-only-text')}>{title}</h2>
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              {action ?? (
                <button type="button" aria-label="Close" onClick={onClose} className="relative grid size-[30px] place-items-center rounded-full bg-fill-3 text-label-2 before:absolute before:-inset-2 before:content-['']">
                  <Icon name="x-mark" size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">{children}</div>
      </div>
    </div>,
    root ?? document.body,
  );
}

export interface AlertButton { label: string; onPress: () => void; style?: 'default' | 'bold' | 'destructive' }
export function Alert({ open, title, message, buttons, onClose }: { open: boolean; title: string; message?: string; buttons: AlertButton[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const root = useContext(OverlayRoot);
  const titleId = useId();
  useOverlay(open, onClose, ref);
  if (!open) return null;
  const stacked = buttons.length !== 2;
  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center">
      <div className="anim-fade absolute inset-0 bg-scrim" aria-hidden />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={titleId} className="anim-alert relative w-[270px] overflow-hidden rounded-btn bg-surface/90 backdrop-blur-xl">
        <div className="px-4 pb-4 pt-5 text-center">
          <h2 id={titleId} data-autofocus tabIndex={-1} className="text-[17px] font-semibold outline-none">{title}</h2>
          {message && <p className="mt-1 text-[13px]">{message}</p>}
        </div>
        <div className={cx('border-t border-separator', stacked ? 'flex flex-col' : 'grid grid-cols-2')}>
          {buttons.map((b, i) => (
            <button
              key={b.label} type="button" onClick={b.onPress}
              className={cx('h-11 text-[17px] active:bg-fill-2', b.style === 'destructive' ? 'text-danger' : 'text-accent', (b.style === 'bold' || b.style === 'destructive') && 'font-semibold', i > 0 && (stacked ? 'border-t border-separator' : 'border-l border-separator'))}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    root ?? document.body,
  );
}

export function ActionSheet({
  open, message, actions, onClose,
}: { open: boolean; message?: string; actions: Array<{ label: string; onPress: () => void; destructive?: boolean }>; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const root = useContext(OverlayRoot);
  useOverlay(open, onClose, ref);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <div className="anim-fade absolute inset-0 bg-scrim" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={message ?? 'Actions'} className="anim-sheet absolute inset-x-2 bottom-[max(env(safe-area-inset-bottom),8px)] mx-auto max-w-[464px]">
        <div className="overflow-hidden rounded-btn bg-surface/95 backdrop-blur-xl">
          {message && <p className="px-4 py-3 text-center text-footnote text-label-2">{message}</p>}
          {actions.map((a, i) => (
            <button
              key={a.label} type="button" onClick={a.onPress} {...(i === 0 ? { 'data-autofocus': true } : {})}
              className={cx('h-[57px] w-full border-t border-separator text-[20px] active:bg-fill-2', a.destructive ? 'text-danger' : 'text-accent')}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-2 h-[57px] w-full rounded-btn bg-surface text-[20px] font-semibold text-accent active:bg-fill-2">Cancel</button>
      </div>
    </div>,
    root ?? document.body,
  );
}

// ---------------- Toast ----------------
export function Toast({ text, action }: { text: string | null; action?: { label: string; onPress: () => void } }) {
  const root = useContext(OverlayRoot);
  if (!text) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+52px)] z-[90] flex justify-center px-4">
      <div role="status" className="anim-toast pointer-events-auto flex items-center gap-3 rounded-full bg-label px-4 py-2.5 text-subhead font-medium text-canvas shadow-float">
        {text}
        {action && <button type="button" onClick={action.onPress} className="min-h-[28px] font-semibold underline">{action.label}</button>}
      </div>
    </div>,
    root ?? document.body,
  );
}
