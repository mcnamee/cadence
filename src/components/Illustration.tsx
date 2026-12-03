import { useState } from 'react';
import { illustrationUrl, resolveIllustration } from '../lib/illustrations';
import { Icon } from './icons';
import { cx } from './ui';

/** Small square thumbnail for list rows. Renders nothing when there is no approved illustration. */
export function IllustrationThumb({ exerciseId, name, className }: { exerciseId: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const id = resolveIllustration(exerciseId);
  if (!id || failed) return null;
  return (
    <img
      src={illustrationUrl(id)} alt={`${name} - start and end position`} width={44} height={44} loading="lazy" decoding="async"
      onError={() => setFailed(true)} className={cx('size-11 shrink-0 rounded-lg bg-white object-cover', className)}
    />
  );
}

/** White rounded card (the art has a white background). Collapsed to a compact strip; tap to expand full width. */
export function IllustrationCard({ exerciseId, name, defaultOpen = false }: { exerciseId: string; name: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [failed, setFailed] = useState(false);
  const id = resolveIllustration(exerciseId);
  if (!id || failed) return null;
  const alt = `${name} - start and end position`;
  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-white text-black" data-testid="illustration-card">
      <button
        type="button" aria-expanded={open} aria-label={open ? 'Hide start and end position' : 'Show start and end position'} onClick={() => setOpen(!open)}
        className="flex min-h-tap w-full items-center gap-3 px-3 py-2 text-left"
      >
        {!open && <img src={illustrationUrl(id)} alt={alt} width={40} height={40} loading="lazy" decoding="async" onError={() => setFailed(true)} className="size-10 shrink-0 rounded-lg object-cover" />}
        <span className="flex-1 text-subhead font-medium">Start and end position</span>
        <Icon name="chevron-down" size={16} className={cx('text-black/50 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <img src={illustrationUrl(id)} alt={alt} width={640} height={640} loading="lazy" decoding="async" onError={() => setFailed(true)} className="block aspect-square w-full" />}
    </div>
  );
}

/**
 * Workout-player hero: the illustration shown large and always visible (no tap to reveal).
 * It flexes to fill the free space between the set details and the controls, so the whole
 * picture is visible (object-contain, never cropped) without pushing the controls off-screen. The art has a white background,
 * so it sits on a white rounded card even on the black player.
 */
export function IllustrationHero({ exerciseId, name, className }: { exerciseId: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const id = resolveIllustration(exerciseId);
  if (!id || failed) return null;
  return (
    <div className={cx('flex min-h-[180px] flex-1 basis-0 items-center justify-center overflow-hidden rounded-2xl bg-white', className)} data-testid="illustration-hero">
      <img
        src={illustrationUrl(id)} alt={`${name} - start and end position`} width={640} height={640} decoding="async"
        onError={() => setFailed(true)} className="block h-full max-h-[min(55dvh,calc(100vw-2rem))] w-full object-contain"
      />
    </div>
  );
}

/** Large illustration for the exercise detail sheet: white card, whole picture visible (object-contain). */
export function IllustrationDetail({ exerciseId, name }: { exerciseId: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const id = resolveIllustration(exerciseId);
  if (!id || failed) return null;
  return (
    <div className="mx-auto flex aspect-square max-h-[48dvh] w-full items-center justify-center overflow-hidden rounded-2xl bg-white" data-testid="illustration-detail">
      <img
        src={illustrationUrl(id)} alt={`${name} - start and end position`} width={640} height={640} decoding="async"
        onError={() => setFailed(true)} className="block size-full object-contain"
      />
    </div>
  );
}
