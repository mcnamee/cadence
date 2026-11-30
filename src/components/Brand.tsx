import wordmarkSvg from '../assets/brand/cadence-wordmark.svg?raw';
import { cx } from './ui';

/** "CADENCE." long-form wordmark: monochrome only (inherits text colour), sized by height. */
export function Wordmark({ height = 16, className }: { height?: number; className?: string }) {
  const width = Math.round(height * 7.3); // whole device-independent pixels: no fractional scaling, so edges stay crisp
  const svg = wordmarkSvg.replace(/<svg /, `<svg width="${width}" height="${height}" shape-rendering="geometricPrecision" style="display:block" `);
  return (
    <span
      role="img" aria-label="Cadence" className={cx('inline-block text-label [&_svg]:pointer-events-none', className)}
      style={{ height, width }}
      dangerouslySetInnerHTML={{ __html: svg.replace(/ role="img" aria-label="Cadence"/, ' aria-hidden="true"') }}
    />
  );
}

/** Decorative speed stripes (the brand's slanted hatch). Colour follows the accent. */
export function SpeedStripes({ n, className, animate }: { n: number; className?: string; animate?: boolean }) {
  return (
    <span aria-hidden className={cx('inline-flex gap-1', className)} data-testid="speed-stripes">
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i} className={cx('block h-[18px] w-[5px] -skew-x-[24deg] bg-accent', animate && 'anim-stripe')}
          style={animate ? { animationDelay: `${i * 30}ms` } : undefined}
        />
      ))}
    </span>
  );
}
