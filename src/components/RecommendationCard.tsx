import { formatKg } from '../engine/weights';
import type { Recommendation } from '../state/derive';
import { useStore } from '../state/store';
import { Icon } from './icons';
import { Button, Card, cx } from './ui';

/** "Ready to move up" / "Let's ease off" card (UX 6.1.7). */
export function RecommendationCard({ rec, compact, className }: { rec: Recommendation; compact?: boolean; className?: string }) {
  const store = useStore();
  return (
    <Card tint className={className} data-testid="recommendation">
      <div className="flex items-start gap-3">
        <Icon name="arrow-trending-up" size={compact ? 22 : 26} className={cx('mt-0.5 shrink-0 text-accent', rec.kind === 'down' && 'rotate-90')} />
        <div className="min-w-0 flex-1">
          <p className="text-headline">{rec.kind === 'up' ? 'Ready to move up' : 'Let’s ease off'}</p>
          {!compact && (
            <p className="mt-1 text-body">
              {rec.kind === 'up'
                ? `You’ve hit your targets. Time to try ${formatKg(rec.toKg)} kg.`
                : rec.source === 'break' ? 'It’s been a while. A lighter weight will help you ease back in.' : 'A lighter weight will help you nail the form.'}
            </p>
          )}
          <div className="mt-2 flex items-center gap-1">
            <Button
              variant="tinted" className="!h-11 !text-callout bg-accent/10"
              onClick={() => {
                store.updateSettings({ currentWeightKg: rec.toKg });
                store.setUi({ progressionDismissedAt: store.sessions.length });
                store.toast(`Now training with ${formatKg(rec.toKg)} kg.`);
              }}
            >
              {rec.kind === 'up' ? `Move up to ${formatKg(rec.toKg)} kg` : `Drop to ${formatKg(rec.toKg)} kg`}
            </Button>
            <Button variant="plain" onClick={() => store.setUi({ progressionDismissedAt: store.sessions.length })}>Not yet</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
