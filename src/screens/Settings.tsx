import { useState } from 'react';
import pkg from '../../package.json';
import { diffDays, dayKey } from '../engine/dates';
import { GROUP_IDS, type DaysPerWeek, type GroupId } from '../engine/types';
import { formatKg } from '../engine/weights';
import { Screen } from '../components/Screen';
import { Wordmark } from '../components/Brand';
import { Group, Row, Section, Segmented, Sheet, Stepper, Switch } from '../components/ui';
import { groupLabel } from '../lib/format';
import { isStandalone } from '../lib/platform';
import { useStore } from '../state/store';
import { useData } from './DataFlows';
import { InstallSheet } from './InstallSheet';
import { SafetyContent } from './Today';

const INCREMENTS = [1, 2, 2.5, 5] as const;
const DAYS_OPTIONS: readonly DaysPerWeek[] = [3, 4, 5, 6, 7];
const MAX_W = 50;

function backupText(last: number | null, now: number): string {
  if (last === null) return 'never';
  const n = diffDays(dayKey(now), dayKey(last));
  return n <= 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`;
}

export function SettingsScreen() {
  const store = useStore();
  const { settings: s, ui, now, firstRun, sessions } = store;
  const data = useData();
  const [install, setInstall] = useState(false);
  const [about, setAbout] = useState(false);
  const inc = s.incrementKg;
  const showInstall = !isStandalone(); // instructions are iOS-specific, but harmless elsewhere and easy to find

  const toggleFocus = (g: GroupId, on: boolean) => {
    const next = on ? [...s.focusAreas, g] : s.focusAreas.filter((x) => x !== g);
    if (next.length === 0) return;
    store.updateSettings({ focusAreas: GROUP_IDS.filter((x) => next.includes(x)) });
  };
  const onlyOne = s.focusAreas.length === 1;
  const step = (field: 'startWeightKg' | 'currentWeightKg', dir: 1 | -1) => {
    const v = Math.round((s[field] + dir * inc) * 1000) / 1000;
    store.updateSettings({ [field]: Math.min(MAX_W, Math.max(1, v)) });
  };
  const maxStep = (dir: 1 | -1) => {
    const cur = s.maxWeightKg;
    if (cur === null) { if (dir === -1) store.updateSettings({ maxWeightKg: MAX_W }); return; }
    const v = Math.round((cur + dir * inc) * 1000) / 1000;
    store.updateSettings({ maxWeightKg: v > MAX_W ? null : Math.max(inc, v) });
  };

  return (
    <Screen title="Settings">
      {(firstRun || sessions.length === 0) && (
        <Section className="mt-2" footer="Used Cadence before? Bring your history back.">
          <Group><Row icon="arrow-down-tray" iconColor="#8E8E93" label="Restore from a backup" chevron onClick={data.chooseImport} /></Group>
        </Section>
      )}
      {showInstall && (
        <Section footer="Install Cadence for full screen and offline use.">
          <Group><Row icon="plus-square" iconColor="#E1FF00" iconDark label="Add to Home Screen" chevron onClick={() => setInstall(true)} /></Group>
        </Section>
      )}

      <Section header="Workout" footer="Seven days includes light recovery sessions, so you won't burn out." className={showInstall || firstRun || sessions.length === 0 ? '' : 'mt-2'}>
        <Group>
          <Row icon="clock" iconColor="#0732D1" label="Session length">
            <Segmented label="Session length" options={[5, 10] as const} value={s.sessionLengthMin} onChange={(v) => store.updateSettings({ sessionLengthMin: v })} labelFor={(v) => `${v} min`} className="w-[148px]" />
          </Row>
          <Row icon="calendar-days" iconColor="#0732D1" label="Training days per week" stacked>
            <Segmented label="Training days per week" options={DAYS_OPTIONS} value={s.daysPerWeek} onChange={(v) => store.updateSettings({ daysPerWeek: v })} />
          </Row>
          <Switch icon="speaker-wave" iconColor="#0732D1" label="Timer sounds" checked={s.timerSounds} onChange={(v) => store.updateSettings({ timerSounds: v })} />
        </Group>
      </Section>

      <Section header="Areas to emphasise" footer={onlyOne ? 'Keep at least one area on.' : 'All on keeps you balanced. Turn some off to emphasise the ones left on. Everything still gets a base dose.'}>
        <Group>
          {GROUP_IDS.map((g) => (
            <Switch key={g} label={groupLabel(g)} checked={s.focusAreas.includes(g)} disabled={onlyOne && s.focusAreas.includes(g)} onChange={(on) => toggleFocus(g, on)} />
          ))}
        </Group>
      </Section>

      <Section header="Equipment" footer="Travelling? Turn off what you don't have and today's session adapts. Bodyweight sessions don't affect your dumbbell progress.">
        <Group>
          <Switch label="Dumbbells" checked={s.equipment.dumbbells} onChange={(v) => store.updateSettings({ equipment: { ...s.equipment, dumbbells: v } })} />
          <Switch label="Exercise bike" checked={s.equipment.bike} onChange={(v) => store.updateSettings({ equipment: { ...s.equipment, bike: v } })} />
        </Group>
      </Section>

      <Section header="Dumbbells" footer={'Weight per dumbbell. Current weight goes up when you accept “Move up”. Max weight is your heaviest dumbbell setting: suggestions never go above it.'}>
        <Group>
          <Row label="Starting weight" className="!py-[6px]">
            <Stepper label="Starting weight" display={`${formatKg(s.startWeightKg)} kg`} onDec={() => step('startWeightKg', -1)} onInc={() => step('startWeightKg', 1)} decDisabled={s.startWeightKg <= 1} incDisabled={s.startWeightKg >= MAX_W} />
          </Row>
          <Row label="Current weight" className="!py-[6px]">
            <Stepper label="Current weight" display={`${formatKg(s.currentWeightKg)} kg`} onDec={() => step('currentWeightKg', -1)} onInc={() => step('currentWeightKg', 1)} decDisabled={s.currentWeightKg <= 1} incDisabled={s.currentWeightKg >= MAX_W} />
          </Row>
          <Row label="Increment" stacked>
            <Segmented label="Increment" options={INCREMENTS} value={s.incrementKg as (typeof INCREMENTS)[number]} onChange={(v) => store.updateSettings({ incrementKg: v })} labelFor={(v) => `${v} kg`} />
          </Row>
          <Row label="Max weight" className="!py-[6px]">
            <Stepper label="Max weight" display={s.maxWeightKg === null ? 'No limit' : `${formatKg(s.maxWeightKg)} kg`} onDec={() => maxStep(-1)} onInc={() => maxStep(1)} decDisabled={s.maxWeightKg !== null && s.maxWeightKg <= inc} incDisabled={s.maxWeightKg === null} />
          </Row>
        </Group>
      </Section>

      <Section header="Data" footer={`Your data lives only on this device. Last backup: ${backupText(ui.lastBackupAt, now)}.`}>
        <Group>
          <Row icon="arrow-up-on-square" iconColor="#8E8E93" label="Export backup" chevron onClick={() => void data.exportNow()} />
          <Row icon="arrow-down-tray" iconColor="#8E8E93" label="Import backup" chevron onClick={data.chooseImport} />
        </Group>
      </Section>

      <Section>
        <Group><Row centered destructive label="Reset all data" onClick={data.askReset} /></Group>
      </Section>

      <Section header="About" footer="Cadence isn't medical advice. Stop if something hurts and check with a health professional.">
        <Group>
          <Row label="Program" value="by a physio" />
          <Row label={<Wordmark height={14} />} value={`${pkg.version} (${__BUILD_ID__})`} />
          <Row label="About & safety" chevron onClick={() => setAbout(true)} />
        </Group>
      </Section>

      <InstallSheet open={install} onClose={() => setInstall(false)} />
      <Sheet open={about} onClose={() => setAbout(false)} title="About & safety"><SafetyContent /></Sheet>
    </Screen>
  );
}
