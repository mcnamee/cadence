import { useMemo, useState } from 'react';
import { addDays, formatClock, mondayOf, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '../engine/dates';
import { buildWeek, type WeekDay } from '../engine/schedule';
import { generateSession } from '../engine/session';
import { Icon } from '../components/icons';
import { ExerciseList, SessionSummary } from '../components/Session';
import { Screen } from '../components/Screen';
import { Button, Card, cx, Group, Section, Sheet } from '../components/ui';
import { templateTitle, useDerived } from '../state/derive';
import { useStore } from '../state/store';
import { useStartSession } from '../state/useStart';
import { program } from '../engine/program';

function StatusIcon({ d }: { d: WeekDay }) {
  if (d.status === 'done') return <Icon name="check" size={20} strokeWidth={2.5} className="text-success" />;
  if (d.status === 'partial') return <Icon name="check" size={20} strokeWidth={2.5} className="text-label-2" />;
  if (d.status === 'today') return <span className="size-2.5 rounded-full bg-accent" />;
  if (d.status === 'missed') return <span className="size-2 rounded-full bg-label-3" />;
  return null;
}

export function ProgramScreen({ openPlayer }: { openPlayer: () => void }) {
  const { settings, progress, sessions, today } = useStore();
  const d = useDerived();
  const [begin, sprintAlert] = useStartSession(openPlayer);
  const hiddenBefore = d.thisWeek.filter((x) => x.status === 'before').length;
  const [showNext, setShowNext] = useState(() => hiddenBefore >= 4);
  const [sheet, setSheet] = useState<{ day: WeekDay; weekOffset: number } | null>(null);
  const [info, setInfo] = useState<'how' | 'weights' | null>(null);

  const nextMonday = addDays(mondayOf(today), 7);
  const nextWeek = useMemo(() => buildWeek(sessions, settings, today, nextMonday), [sessions, settings, today, nextMonday]);
  const block = d.block;

  const dayRow = (day: WeekDay, weekOffset: number) => {
    const isToday = day.status === 'today';
    const tappable = (day.scheduled || !!day.log) && day.status !== 'before';
    const tt = day.templateId ? templateTitle(day.templateId, settings.equipment).title : null;
    const mins = day.log ? Math.round(day.log.durationSec / 60) || 1 : settings.sessionLengthMin;
    const inner = (
      <>
        <span className="grid w-6 shrink-0 place-items-center">{<StatusIcon d={day} />}</span>
        <span className={cx('w-10 shrink-0 text-body', day.status === 'rest' || day.status === 'before' ? 'text-label-3' : 'text-label-2')}>{WEEKDAYS_SHORT[day.weekday]}</span>
        <span className={cx('min-w-0 flex-1 truncate text-body', isToday && 'font-semibold', (day.status === 'rest' || day.status === 'before') && 'text-label-3', day.status === 'missed' && 'text-label-2')}>
          {day.status === 'rest' ? 'Rest' : day.status === 'before' ? 'Before you started' : day.status === 'missed' ? 'Missed – no stress' : tt}
        </span>
        {day.status !== 'rest' && day.status !== 'missed' && day.status !== 'before' && <span className={cx('tnum shrink-0 text-subhead', isToday ? 'font-semibold text-accent' : 'text-label-2')}>{isToday ? 'Today' : `${mins} min`}</span>}
        {tappable && day.status !== 'missed' && <Icon name="chevron-right" size={16} className="text-label-3" />}
      </>
    );
    const cls = 'row-sep flex min-h-[52px] w-full items-center gap-2 px-4 text-left';
    const style = { ['--sep-left' as string]: '16px' };
    const label = `${WEEKDAYS_LONG[day.weekday]}, ${day.status === 'rest' ? 'rest day' : tt ?? 'missed'}${isToday ? ', today' : ''}`;
    return tappable ? (
      <button key={day.key} type="button" aria-label={label} onClick={() => setSheet({ day, weekOffset })} className={cx(cls, 'active:bg-fill-2')} style={style}>{inner}</button>
    ) : (
      <div key={day.key} aria-label={label} className={cls} style={style}>{inner}</div>
    );
  };

  const sheetSession = sheet?.day.templateId
    ? generateSession(sheet.day.templateId, { settings, progress, week: d.week + sheet.weekOffset })
    : null;
  const sd = sheet?.day;

  return (
    <Screen title="Program">
      <Card>
        <p className="text-headline">{block.block.name} {'·'} Week {block.weekInBlock + 1} of {program.phases.blockLengthWeeks}</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill-3" role="progressbar" aria-label="Progress through this block" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((block.weekInBlock + 1) / 4) * 100)}>
          <div className="h-full rounded-full bg-accent" style={{ width: `${((block.weekInBlock + 1) / 4) * 100}%` }} />
        </div>
        <p className="mt-3 text-subhead text-label-2">
          {block.isDeload ? 'Lighter week: the same exercises, stopped well short of hard. Easy effort keeps you fresh.' : block.block.goal}
        </p>
        <p className="mt-1 text-footnote text-label-2">Program week {d.week}.</p>
      </Card>

      <Section header="This week" footer={hiddenBefore > 0 ? 'Your plan starts today.' : 'Recovery days keep you moving without digging into recovery.'}>
        <Group>{d.thisWeek.filter((x) => x.status !== 'before').map((day) => dayRow(day, 0))}</Group>
      </Section>

      <Section header="Next week">
        {showNext ? (
          <Group>{nextWeek.map((day) => dayRow(day, 1))}</Group>
        ) : (
          <Group><button type="button" className="flex min-h-[52px] w-full items-center justify-between px-4 text-body text-accent active:bg-fill-2" onClick={() => setShowNext(true)}>Show next week<Icon name="chevron-right" size={16} className="text-label-3" /></button></Group>
        )}
      </Section>

      <Section header="How it works">
        <Group>
          <button type="button" onClick={() => setInfo('how')} className="row-sep flex min-h-tap w-full items-center gap-3 px-4 py-[11px] text-left active:bg-fill-2"><span className="flex-1 text-body">Sessions always fit your time</span><Icon name="chevron-right" size={16} className="text-label-3" /></button>
          <button type="button" onClick={() => setInfo('weights')} className="row-sep flex min-h-tap w-full items-center gap-3 px-4 py-[11px] text-left active:bg-fill-2"><span className="flex-1 text-body">How weights go up</span><Icon name="chevron-right" size={16} className="text-label-3" /></button>
        </Group>
      </Section>

      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheetSession ? templateTitle(sheetSession.templateId, settings.equipment).title : 'Day'} large={false}>
        {sd && (
          <div className="pb-4">
            {sd.log ? (
              <>
                <p className="text-subhead text-label-2">{WEEKDAYS_LONG[sd.weekday]} {'·'} Completed {formatClock(sd.log.durationSec)}</p>
                <div className="mt-3"><SessionSummary log={sd.log} /></div>
              </>
            ) : sheetSession ? (
              <>
                <p className="text-subhead text-label-2">{sheetSession.kind === 'strength' ? 'Strength' : sheetSession.kind === 'bike' ? 'Cardio' : 'Recovery'} {'·'} {sheetSession.lengthMin} min {'·'} {sd.status === 'today' ? 'Today' : `Coming up ${WEEKDAYS_LONG[sd.weekday]}`}</p>
                <div className="mt-3"><ExerciseList session={sheetSession} expandable={sheetSession.kind === 'strength'} /></div>
                {sd.status === 'today' && !d.plan.bonus && (
                  <Button className="mt-4" onClick={() => { const s = sheetSession; setSheet(null); begin(s, false); }}>
                    <Icon name="play" solid size={20} />Start
                  </Button>
                )}
              </>
            ) : null}
          </div>
        )}
      </Sheet>

      <Sheet open={info === 'how'} onClose={() => setInfo(null)} title="Sessions always fit your time">
        <div className="space-y-3 pb-4 text-body">
          <p>Every strength session is three exercises done as a circuit: one set of each, a short rest, then round again. Ten minutes gets three rounds and five minutes gets two, with the same exercises in both, so your progress carries across.</p>
          <p>A short warm-up of mobility and practice reps comes first. Ten-minute sessions end with a stretch for the hips and back that sitting tightens.</p>
          <p>Focus areas add emphasis; they never remove anything. Back, legs and core always get a base dose, because pulling work and leg strength matter most for desk workers and long-term health.</p>
          <p>The plan follows your sequence, not the calendar. Miss a day and the next session simply moves up. Every fourth week is lighter so you stay fresh.</p>
        </div>
      </Sheet>
      <Sheet open={info === 'weights'} onClose={() => setInfo(null)} title="How weights go up">
        <div className="space-y-3 pb-4 text-body">
          <p>You set one current dumbbell weight. Every exercise is scaled from it: rows and floor presses use it directly, curls and raises use less, squats and deadlifts use more. Suggestions snap to the increment you have, and never go above your heaviest dumbbell.</p>
          <p>After each session Cadence looks at your reps against the target range. Hit the top of the range on most anchor lifts across a few sessions over a week or more and you{'’'}ll be offered the next weight. Rate sessions {'“'}too easy{'”'} early on and it can move you up sooner.</p>
          <p>If sessions are repeatedly {'“'}too hard{'”'} with reps below target, Cadence suggests a step down. Bodyweight moves progress through harder versions, and timed holds add five seconds at a time.</p>
          <p>Using lighter dumbbells for one day is fine. It{'’'}s logged but not counted toward moving up.</p>
        </div>
      </Sheet>
      {sprintAlert}
    </Screen>
  );
}
