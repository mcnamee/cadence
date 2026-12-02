export type GroupId = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';
export const GROUP_IDS: GroupId[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'];
export type SessionLengthMin = 5 | 10;
export type DaysPerWeek = 3 | 4 | 5 | 6 | 7;
export type Rating = 'too_easy' | 'just_right' | 'too_hard';
export type Kind = 'strength' | 'bike' | 'recovery';

export interface Settings {
  sessionLengthMin: SessionLengthMin;
  daysPerWeek: DaysPerWeek;
  /** Areas to emphasise. All six (or none) = balanced. */
  focusAreas: GroupId[];
  startWeightKg: number;
  currentWeightKg: number;
  /** Heaviest dumbbell setting; null = no cap. */
  maxWeightKg: number | null;
  incrementKg: number;
  timerSounds: boolean;
  /** What the user has with them right now (travel mode). The yoga mat is assumed. */
  equipment: Equipment;
}
export interface Equipment { dumbbells: boolean; bike: boolean }
export const ALL_EQUIPMENT: Equipment = { dumbbells: true, bike: true };

// ---- program.json shape (only the parts the app reads) ----
export interface RepRange { min: number; max: number }
export interface Exercise {
  id: string;
  name: string;
  groups: { primary: GroupId[]; secondary: GroupId[] };
  pattern: string;
  equipment: string[];
  type: 'reps' | 'time';
  reps?: RepRange;
  durationSec?: RepRange;
  perSide: boolean;
  usesWeight: boolean;
  loadMode: 'pair' | 'single' | 'none';
  weightMultiplier: number | null;
  anchor: boolean;
  flexEligible: boolean;
  failureSafe: boolean;
  ladder: string | null;
  roles: string[];
  cues: string[];
  safety: string;
  easierId: string | null;
  harderId: string | null;
  estSetSec: number;
}
export interface SessionFormat {
  sessionLengthMin: number; warmupSec: number; rounds: number; slotsPerRound: number; workSlotSec: number;
  transitionSec: number; interRoundRestSec: number; cooldownSec: number; hardSets: number; totalSec: number;
  formula: string; restBetweenSameExerciseSec: number;
}
export interface Segment { exerciseId: string; sec: number; note?: string; label?: string }
export interface Slot {
  slotId: string; role: 'fixed' | 'flex'; group: GroupId | null; pattern: string | null; candidates: string[] | null; note?: string;
}
export interface Template {
  id: string; name: string; kind: Kind; family: string; description?: string;
  format?: Record<string, string>;
  warmup?: Record<string, Segment[]>;
  cooldown?: Record<string, Segment[]>;
  slots?: Slot[];
  protocols?: Record<string, Record<string, Segment[]>>;
  totals?: Record<string, Record<string, number>>;
}
export interface Block {
  index: number; id: string; name: string; weeks: [number, number]; rirByWeek: number[]; deloadWeek: number;
  bikeProtocol: string; bikeProtocolDeload: string; goal: string;
}
export interface MuscleGroup { id: GroupId; label: string; maintenanceEffectiveSetsPerWeek: number; focusEffectiveSetsPerWeek: number; neverBelowMaintenance: boolean }
export interface Program {
  schemaVersion: string;
  defaults: { sessionLengthMin: number; focusAreas: string[]; daysPerWeek: number; startWeightKg: number; currentWeightKg: number; incrementKg: number; maxWeightKg: number | null; suggestedMaxWeightKg: number };
  muscleGroups: MuscleGroup[];
  sessionFormats: Record<string, SessionFormat>;
  phases: {
    blockLengthWeeks: number; blocks: Block[];
    deloadRules: { strengthFormat: Record<string, string>; rir: number };
    rirFloorForNonFailureSafe: number;
  };
  schedules: Record<string, string[]>;
  strengthSessionsPerWeek: Record<string, number>;
  templates: Template[];
  ladders: Record<string, string[]>;
  ladderDefaults: Record<string, string>;
  focusEngine: {
    creditPrimary: number; creditSecondary: number;
    targetsEffectiveSetsPerWeek: { focus: number; maintenance: Record<GroupId, number> };
    neverBelowMaintenance: GroupId[];
    focusMinDirectSlotsPerWeek: number;
    maxSlotsPerGroupPerSession: Record<GroupId, number>;
    tieBreakPriority: GroupId[];
    flexPools: Record<GroupId, string[]>;
    examples: Array<{
      label: string; daysPerWeek: number; focusAreas: GroupId[]; sessionLengthMin: number; blockIndex: number;
      sessions: Array<{ templateId: string; exercises: string[] }>;
      weeklyDirectSets: Record<GroupId, number>;
      weeklyEffectiveSets: Record<GroupId, number>;
    }>;
  };
  progression: {
    expectedTimeline: {
      params: { T: number; C: number; minGapWeeks: number; horizonWeeks: number };
      sampleTables: Record<string, Array<{ weightKg: number; expectedWeek: number }>>;
    };
  };
  safety: { screening: string; painRule: string; breathing: string };
  exercises: Exercise[];
  /** Physio-approved swaps when kit is unavailable: { dumbbells|bike: { exerciseId: substituteId } }. */
  equipmentSubstitutions?: { dumbbells?: Record<string, string>; bike?: Record<string, string> };
}
