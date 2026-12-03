import { useState } from 'react';
import { diffDays, formatClock, formatDuration, formatEyebrow, WEEKDAYS_LONG, weekdayIndex } from '../engine/dates';
import { formatKg } from '../engine/weights';
import { countsAsSession } from '../engine/log';
import { Icon } from '../components/icons';
import { ExerciseList, SessionSummary, WeekStrip } from '../components/Session';
import { DayPreviewSheet } from '../components/DayPreview';
import { RecommendationCard } from '../components/RecommendationCard';
import { Screen, type Tab } from '../components/Screen';
import { Button, Card, Chip, Section, Sheet } from '../components/ui';
import { SpeedStripes, Wordmark } from '../components/Brand';
import { WeightSheetBody } from '../player/views';
import { program, templateById } from '../engine/program';
import { type GeneratedSession } from '../engine/session';
import { timeLeftSec, unitsOf } from '../player/machine';
import { useStartSession } from '../state/useStart';
import { unlockAudio } from '../lib/audio';
import { groupLabel } from '../lib/format';
import { isIOS, isStandalone } from '../lib/platform';
import { templateTitle, useDerived } from '../state/derive';
import { useStore } from '../state/store';
import { InstallSheet } from './InstallSheet';
import { useData } from './DataFlows';

const DAY = 86_400_000;

function Dismiss({ onClick, label = 'Dismiss' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="relative -mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-label-2 active:opacity-40">
      <Icon name="x-mark" size={20} />
    </button>
  );
}

function whenLabel(key: string, today: string): string {
  const d = diffDays(key, today);
  if (d === 1) return 'tomorrow';
  return WEEKDAYS_LONG[weekdayIndex(key)];
}

export function TodayScreen({ goto, openPlayer }: { goto: (t: Tab) => void; openPlayer: () => void }) {
  const store = useStore();
  const { settings, sessions, ui, today, active, firstRun, storageOk, now } = store;
  const d = useDerived();
  const data = useData();
  const [overview, setOverview] = useState(false);
  const [summary, setSummary] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [aboutSafety, setAboutSafety] = useState(false);
  const [preview, setPreview] = useState<{ key: string; templateId: string } | null>(null);
  const [override, setOverrideKg] = useState<number | null>(null);

  const session: GeneratedSession = d.session;
  const { eyebrow, title } = templateTitle(session.templateId, session.equipment);
  const resumable = active && active.date === today ? active : null;
  const doneLog = d.plan.doneToday;

  // ----- overlays -----
  const showInstall =
    storageOk && isIOS() && !isStandalone() && (ui.installHintDismissedAt === null || now - ui.installHintDismissedAt > 30 * DAY);
  const showWelcome = firstRun && !ui.welcomeDismissed;
  const showSafety = !ui.safetyDismissed;
  const last = sessions.filter(countsAsSession);
  const backupBase = ui.lastBackupAt ?? (last[0]?.startedAt ?? now);
  const showBackup = last.length >= 5 && now - backupBase >= 14 * DAY && (ui.backupNudgeDismissedAt === null || now - ui.backupNudgeDismissedAt >= 14 * DAY);
  const rec = d.recommendation;

  const cards: Array<'install' | 'welcome' | 'safety' | 'rec' | 'backup'> = [];
  if (showWelcome) cards.push('welcome');
  if (rec) cards.push('rec');
  if (showSafety) cards.push('safety');
  if (showBackup) cards.push('backup');
  if (showInstall && cards.length < 2) cards.unshift('install');
  const visible = cards.slice(0, 2);
  // Two overlay cards shrink to a compact form on every screen so Start stays above the fold.
  const compact = visible.length > 1;

  const [begin, sprintAlert] = useStartSession(openPlayer);
  const tryStart = (bonus = false) => { begin(session, bonus, override); setOverrideKg(null); setOverview(false); };

  const meta = session.kind === 'strength'
    ? `${session.lengthMin} min · ${session.exercises.length} exercises`
    : `${session.lengthMin} min · ${session.kind === 'bike'
      ? (session.equipment.bike ? 'on the bike' : 'no-equipment cardio')
      : (session.equipment.bike ? 'mobility + easy spin' : 'mobility + easy cardio')}`;

  const cardsNode = visible.map((c) => {
    switch (c) {
      case 'install':
        return (
          <Card key={c} className={compact ? 'mb-2 !py-2' : 'mb-3'}>
            <div className="flex items-start gap-3">
              <img src="./apple-touch-icon.png" alt="" className={compact ? 'size-8 rounded-[8px]' : 'size-10 rounded-[9px]'} />
              <div className="min-w-0 flex-1">
                <p className="text-headline">Install Cadence</p>
                {!compact && <p className="text-subhead text-label-2">Add it to your Home Screen for full screen, offline workouts.</p>}
                <button type="button" onClick={() => setInstallOpen(true)} className="mt-1 min-h-tap text-body text-accent active:opacity-40">How to install {'›'}</button>
              </div>
              <Dismiss onClick={() => store.setUi({ installHintDismissedAt: Date.now() })} />
            </div>
          </Card>
        );
      case 'welcome':
        return compact ? (
          <Card key={c} tint className="mb-2 !py-2">
            <div className="flex items-start gap-2">
              <Icon name="hand-raised" solid size={22} className="mt-2.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1 self-center">
                <p className="line-clamp-2 text-callout font-semibold">You{'\u2019'}re all set</p>
                <p className="text-footnote text-label-2 [@media(max-height:600px)]:hidden">{settings.sessionLengthMin} min {'\u00b7'} {settings.daysPerWeek === 7 ? 'every day' : `${settings.daysPerWeek} days`} {'\u00b7'} {formatKg(settings.startWeightKg)} kg</p>
              </div>
              <button type="button" className="min-h-tap whitespace-nowrap px-1 text-body text-accent active:opacity-40" onClick={() => goto('settings')}>Settings {'\u203a'}</button>
              <Dismiss onClick={() => store.setUi({ welcomeDismissed: true })} />
            </div>
          </Card>
        ) : (
          <Card key={c} tint className="mb-3">
            <div className="flex items-start gap-3">
              <Icon name="hand-raised" solid size={26} className="mt-0.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-headline">Welcome to Cadence</p>
                <p className="mt-1 text-body">
                  You{'\u2019'}re set up with sensible defaults: {settings.sessionLengthMin}-minute sessions, {settings.daysPerWeek === 7 ? 'every day' : `${settings.daysPerWeek} days a week`}, {formatKg(settings.startWeightKg)} kg dumbbells. Start now, or tweak them first.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <Button variant="tinted" className="!h-11 whitespace-nowrap !text-callout bg-accent/10" onClick={() => goto('settings')}>Check settings</Button>
                  <Button variant="plain" className="whitespace-nowrap" onClick={data.chooseImport}>Restore backup</Button>
                </div>
              </div>
              <Dismiss onClick={() => store.setUi({ welcomeDismissed: true })} />
            </div>
          </Card>
        );
      case 'safety':
        return compact ? (
          <Card key={c} className="mb-2 !py-2">
            <div className="flex items-start gap-2">
              <Icon name="information-circle" size={22} className="mt-2.5 shrink-0 text-accent" />
              <p className="min-w-0 flex-1 self-center line-clamp-2 text-callout font-semibold">Safety first</p>
              <button type="button" className="min-h-tap whitespace-nowrap px-1 text-body text-accent active:opacity-40" onClick={() => setAboutSafety(true)}>Read {'\u203a'}</button>
              <Dismiss onClick={() => store.setUi({ safetyDismissed: true })} />
            </div>
          </Card>
        ) : (
          <Card key={c} className="mb-3">
            <div className="flex items-start gap-3">
              <Icon name="information-circle" size={26} className="mt-0.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-headline">Before you start</p>
                <p className="mt-1 text-subhead text-label-2">See a doctor first if you have heart disease, chest pain on exertion, uncontrolled blood pressure, dizziness, recent injury, or are over 45 and inactive.</p>
                <button type="button" onClick={() => setAboutSafety(true)} className="mt-1 min-h-tap text-body text-accent active:opacity-40">Read the safety note {'\u203a'}</button>
              </div>
              <Dismiss onClick={() => store.setUi({ safetyDismissed: true })} />
            </div>
          </Card>
        );
      case 'rec':
        return rec && <RecommendationCard key={c} rec={rec} compact={compact} className="mb-3" />;
      case 'backup':
        return (
          <Card key={c} className="mb-3">
            <div className="flex items-start gap-3">
              <Icon name="arrow-up-on-square" size={22} className="mt-0.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-headline">Back up your progress?</p>
                <p className="text-subhead text-label-2">It takes two taps.</p>
                <Button variant="plain" onClick={() => void data.exportNow()}>Export</Button>
              </div>
              <Dismiss onClick={() => store.setUi({ backupNudgeDismissedAt: Date.now() })} />
            </div>
          </Card>
        );
    }
  });

  const upNext = d.upNext;
  const upNextCard = upNext && (() => {
    const t = templateById[upNext.templateId];
    const tt = templateTitle(upNext.templateId, settings.equipment);
    return (
      <Section header={doneLog ? (diffDays(upNext.key, today) === 1 ? 'Tomorrow' : 'Next') : 'Up next'}>
        <button type="button" onClick={() => setPreview(upNext)} className="flex min-h-[56px] w-full items-center gap-3 rounded-card bg-surface px-4 text-left active:bg-fill-2">
          <span className="w-10 text-body text-label-2">{WEEKDAYS_LONG[weekdayIndex(upNext.key)].slice(0, 3)}</span>
          <span className="flex-1 text-body">{tt.title} {'·'} {settings.sessionLengthMin} min</span>
          <Icon name="chevron-right" size={16} className="text-label-3" />
        </button>
        {t && null}
      </Section>
    );
  })();

  let hero: React.ReactNode;
  if (resumable) {
    const u = unitsOf(resumable);
    const left = Math.max(1, Math.round(timeLeftSec(resumable, now) / 60));
    const rt = templateTitle(resumable.session.templateId, resumable.session.equipment ?? settings.equipment);
    hero = (
      <Card hero data-testid="hero">
        <p className="text-footnote font-semibold uppercase text-label-2">In progress</p>
        <h2 className="mt-1 text-title-1">{rt.title}</h2>
        <p className="mt-2 text-callout text-label-2">{resumable.finished ? 'Your workout is finished. Rate it to log it.' : `${u.done} of ${u.total} ${u.label} done \u00b7 about ${left} min left`}</p>
        <Button className="mt-5" onClick={() => { unlockAudio(); openPlayer(); }}><Icon name="play" solid size={20} />{resumable.finished ? 'Finish logging' : 'Resume'}</Button>
        {!resumable.finished && <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => { store.setActive(null); }}>Start over</Button>}
      </Card>
    );
  } else if (doneLog) {
    const partial = !doneLog.completed;
    hero = (
      <Card hero data-testid="hero" className="text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-success/15 text-success"><Icon name="check-circle" solid size={40} /></div>
        <h2 className="mt-3 text-title-2">{partial ? 'Session logged' : 'Done for today'}</h2>
        <p className="mt-1 text-subhead text-label-2">{doneLog.name.split(' - ').pop()} {'·'} {formatDuration(doneLog.durationSec)}</p>
        <p className="mt-2 text-body">
          {partial ? `${doneLog.unitsDone} of ${doneLog.unitsTotal} ${doneLog.unitLabel} · something beats nothing.` : d.streak.current >= 2 ? `That’s ${d.streak.current} in a row. Nice work.` : 'Nice work.'}
        </p>
        <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => setSummary(true)}>View summary {'›'}</Button>
      </Card>
    );
  } else if (!d.plan.scheduledToday) {
    const next = d.upNext ?? null;
    hero = (
      <Card hero data-testid="hero" className="text-center">
        <Icon name="moon" size={48} className="mx-auto text-label-2" />
        <h2 className="mt-2 text-title-2">Rest day</h2>
        <p className="mt-1 text-body text-label-2">
          Recovery is part of the program.{next ? ` Next up: ${templateTitle(next.templateId, settings.equipment).title}, ${whenLabel(next.key, today)}.` : ''}
        </p>
        {next && <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => setPreview(next)}>See next session {'\u203a'}</Button>}
      </Card>
    );
  } else {
    const bonus = d.plan.bonus;
    const chips = session.kind === 'strength' ? session.groups.map((g) => groupLabel(g)) : session.kind === 'bike' ? ['Cardio'] : ['Mobility', 'Cardio'];
    hero = (
      <Card hero data-testid="hero" className="relative">
        <SpeedStripes n={4} className="absolute right-5 top-5" />
        <p className="pr-16 text-footnote font-semibold uppercase text-label-2">{bonus ? 'Optional \u00b7 Recovery' : eyebrow} {'\u00b7'} Week {d.week}</p>
        <h2 className="mt-1 text-title-1">{title}</h2>
        <div className="mt-3 space-y-0.5 text-callout text-label-2">
          <p className="flex items-center gap-2"><Icon name="clock" size={16} />{meta}</p>
          {session.weightKg !== null && <p className="flex items-center gap-2"><Icon name="bolt" size={16} />{formatKg(session.weightKg)} kg dumbbells</p>}
          {session.kind === 'recovery' && <p>Light day. Keep it easy.</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2 [@media(max-height:600px)]:hidden">
          {session.isDeload && <Chip accent>Lighter week</Chip>}
          {chips.map((c) => <Chip key={c}>{c}</Chip>)}
        </div>
        <Button className="mt-5" onClick={() => tryStart(bonus)}><Icon name="play" solid size={20} />Start</Button>
        <Button variant="plain" className="mx-auto mt-1 flex" onClick={() => setOverview(true)}>See exercises {'›'}</Button>
      </Card>
    );
  }

  return (
    <Screen
      title="Today" eyebrow={formatEyebrow(today)} navLogo={<Wordmark height={16} />}
      banner={!storageOk && (
        <div role="alert" className="mb-3 rounded-card bg-accent-soft p-4 text-subhead">Private Browsing is on, so Cadence can{'’'}t save your progress.</div>
      )}
    >
      {cardsNode}
      {(!settings.equipment.dumbbells || !settings.equipment.bike) && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-card bg-accent-soft py-1 pl-4 pr-1" data-testid="equipment-chip">
          <span className="min-w-0 whitespace-nowrap text-footnote font-semibold text-accent">{[!settings.equipment.dumbbells && 'Bodyweight only', !settings.equipment.bike && 'No bike'].filter(Boolean).join(' \u00b7 ')}</span>
          <Button
            variant="plain" className="whitespace-nowrap !px-2 !text-subhead"
            onClick={() => {
              const before = settings.equipment;
              store.updateSettings({ equipment: { dumbbells: true, bike: true } });
              store.toast('Equipment back on.', { label: 'Undo', onPress: () => store.updateSettings({ equipment: before }) });
            }}
          >
            I{'\u2019'}m back - turn on
          </Button>
        </div>
      )}
      {hero}
      <Section header="This week">
        <Card>
          <WeekStrip days={d.thisWeek} />
          {d.streak.current >= 2 && (
            <p className="mt-3 flex items-center gap-1.5 text-subhead font-semibold"><Icon name="fire" solid size={18} className="text-accent" />{d.streak.current}-day streak</p>
          )}
        </Card>
      </Section>
      {upNextCard}
      <DayPreviewSheet day={preview} onClose={() => setPreview(null)} />

      <Sheet open={overview} onClose={() => { setOverview(false); setOverrideKg(null); }} title={title} hideTitle large>
        <div className="pb-24">
          <h2 className="text-title-1">{title}</h2>
          <p className="mt-1 text-subhead text-label-2">{meta}{session.weightKg !== null ? ` · ${formatKg(override ?? session.weightKg)} kg` : ''}</p>
          {session.weightKg !== null && (
            <div className="mt-4">
              <WeightSheetBody base={session.weightCtx.baseKg} today={override ?? session.weightCtx.baseKg} increment={settings.incrementKg} onChange={(kg) => setOverrideKg(kg === session.weightCtx.baseKg ? null : kg)} />
            </div>
          )}
          <Section header={session.kind === 'strength' ? 'Exercises' : 'Plan'} footer="Tap an exercise for the picture and form cues.">
            <ExerciseList session={session} overrideKg={override} />
          </Section>
          {session.kind === 'strength' && (
            <p className="px-1 pt-3 text-footnote text-label-2">
              Warm-up {formatClock(program.sessionFormats[`strength_${session.lengthMin}`].warmupSec)}{session.lengthMin === 10 ? ` and a ${program.sessionFormats.strength_10.cooldownSec} s cool-down` : ''}. {session.rounds} rounds of the three exercises, one after the other.
            </p>
          )}
        </div>
        <div className="sticky bottom-0 -mx-4 bg-surface px-4 pb-1 pt-2">
          <Button onClick={() => tryStart(d.plan.bonus)}><Icon name="play" solid size={20} />Start</Button>
        </div>
      </Sheet>

      <Sheet open={summary} onClose={() => setSummary(false)} title={doneLog?.name.split(' - ').pop() ?? 'Summary'}>
        {doneLog && <div className="pb-4"><SessionSummary log={doneLog} /></div>}
      </Sheet>

      {sprintAlert}
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
      <Sheet open={aboutSafety} onClose={() => setAboutSafety(false)} title="Health and safety">
        <SafetyContent />
      </Sheet>
    </Screen>
  );
}

export function SafetyContent() {
  return (
    <div className="space-y-4 pb-4 text-body">
      <div>
        <h3 className="text-headline">Before you start</h3>
        <p className="mt-1 text-label-2">See a doctor before starting if you have heart disease, chest pain on exertion, uncontrolled blood pressure, dizziness or fainting, recent surgery or injury, or are over 45 and inactive. All-out sprints only unlock after the Foundation block.</p>
      </div>
      <div>
        <h3 className="text-headline">If something hurts</h3>
        <p className="mt-1 text-label-2">Sharp pain, joint pain, or pain above 3 out of 10 that gets worse during a set means stop that exercise and use the easier option. Muscle burn and mild next-day soreness are normal.</p>
      </div>
      <div>
        <h3 className="text-headline">Breathing</h3>
        <p className="mt-1 text-label-2">Breathe out on the effort. Never hold your breath through a whole set.</p>
      </div>
      <p className="text-footnote text-label-2">Cadence isn{'’'}t medical advice. Stop if something hurts and check with a health professional.</p>
    </div>
  );
}

