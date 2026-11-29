import { describe, expect, it } from 'vitest';
import { allocateWeek } from '../src/engine/focus';
import { program } from '../src/engine/program';

describe('focus engine reproduces physio worked examples', () => {
  for (const ex of program.focusEngine.examples) {
    it(ex.label, () => {
      const out = allocateWeek({
        daysPerWeek: ex.daysPerWeek,
        focusAreas: ex.focusAreas,
        sessionLengthMin: ex.sessionLengthMin,
        blockIndex: ex.blockIndex,
      });
      expect(out.sessions.map((s) => s.templateId)).toEqual(ex.sessions.map((s) => s.templateId));
      out.sessions.forEach((s, i) => {
        const expected = ex.sessions[i].exercises.map((e) => e.split(' ')[0]);
        expect(s.slots.map((p) => p.exerciseId), s.templateId).toEqual(expected);
      });
      expect(out.directSets).toEqual(ex.weeklyDirectSets);
      expect(out.effectiveSets).toEqual(ex.weeklyEffectiveSets);
    });
  }
});
