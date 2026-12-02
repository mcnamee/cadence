# Cadence - Program Specification

Owner: Senior Physiotherapist / S&C consultant
Status: v1, for engineering import and design review
Data file: `docs/program.json` (the engineer imports it as-is; this document explains it)

This spec defines the training program behind Cadence: the session formats, the weekly rotation, how focus areas change exercise selection, the exercise library, the progression engine and the expected progression timeline. Every number below also appears in `program.json`. If the two ever disagree, the JSON is the source of truth for the app and this document should be fixed.

---

## 0. JSON schema (`docs/program.json`)

All weights are in **kg per dumbbell**. All durations are in **seconds**. Ids are `snake_case` and stable, so logs can reference them across app versions.

| Key | Type | Purpose |
|---|---|---|
| `schemaVersion` | string (semver) | Bump the minor version for additive changes and the major version when an id is renamed or removed. |
| `meta` | object | Name, units, weight convention. |
| `defaults` | object | Default settings: `sessionLengthMin` 10, `focusAreas` `[]` (= balanced), `daysPerWeek` 7, `startWeightKg` 10, `currentWeightKg` 10, `incrementKg` 2.5, `maxWeightKg` null, `suggestedMaxWeightKg` 24. |
| `muscleGroups[]` | `{id, label, maintenanceEffectiveSetsPerWeek, focusEffectiveSetsPerWeek, neverBelowMaintenance}` | The six selectable areas: chest, back, shoulders, arms, legs, core. |
| `sessionFormats{}` | map id -> `{sessionLengthMin, warmupSec, rounds, slotsPerRound, workSlotSec, transitionSec, interRoundRestSec, cooldownSec, hardSets, totalSec, formula, restBetweenSameExerciseSec}` | Timing for strength sessions: `strength_10`, `strength_5`, `deload_10`, `deload_5`. `totalSec` is precomputed, and tests should recompute it with `formula`. |
| `phases` | object | `blockLengthWeeks` (4), `blocks[]` (`{index, id, name, weeks, rirByWeek[4], deloadWeek, bikeProtocol, bikeProtocolDeload, goal}`), `afterLastBlock`, `deloadRules`, `lastSetRir0AllowedWhen`, `rirFloorForNonFailureSafe`. |
| `schedules{}` | map `"3".."7"` -> templateId[] | Rotation for each training-days-per-week setting. |
| `strengthSessionsPerWeek{}` | map `"3".."7"` -> int | Used by the timeline formula. |
| `rotationRule` | string | How "Today" picks the next template. |
| `templates[]` | see below | Session templates. `kind` is `strength`, `bike` or `recovery`. |
| `ladders{}` | map ladderId -> exerciseId[] (easiest to hardest) | Bodyweight progressions. A slot candidate written `"ladder:pushup"` resolves to the user's current rung. |
| `ladderDefaults{}` | map ladderId -> exerciseId | Starting rung for each ladder. |
| `equipmentSubstitutions` (v1.1) | `{ dumbbells: {exerciseId: substituteId}, bike: {exerciseId: substituteId} }` | Bodyweight replacements used when an equipment switch is off (§12). |
| `equipmentRules` (v1.1) | object | `applyOrder[]`, `progression` exclusions, `honesty`, `safety[]` for equipment-off mode (§12). |
| `focusEngine` | object | Credit weights, targets, per-session caps, tie-break order, `flexPools{group: id[]}`, the step-by-step `algorithm[]`, and worked `examples[]` that work as test fixtures. |
| `progression` | object | Weight model and rounding, log inputs, exposure classification, global INCREASE/HOLD/DECREASE rules, per-exercise rules, bodyweight rules, reactive deload, return after a break, cap rule, `expectedTimeline` (formula, params, sample tables). |
| `safety` | object | Screening text, pain rule, breathing cue. |
| `exercises[]` | see below | The exercise library (56 entries). |

**Strength template** (`kind: "strength"`):
```
{ id, name, kind, family: "upper"|"lower"|"full",
  format: { "10": "strength_10", "5": "strength_5" },
  warmup:   { "10": [{exerciseId, sec, note?}], "5": [...] },
  cooldown: { "10": [...], "5": [] },
  slots: [ { slotId: "A"|"B"|"C", role: "fixed"|"flex", group, pattern,
             candidates: [exerciseId | "ladder:<id>"] | null, note? } ] }
```
For a fixed slot, `candidates[blockIndex % candidates.length]` is the exercise. A flex slot (`candidates: null`) is filled by the focus engine (§4).

**Bike / recovery template** (`kind: "bike"|"recovery"`):
```
{ id, name, kind, description,
  protocols: { <protocolId>: { "10": [{exerciseId, sec, label}], "5": [...] } },
  totals:    { <protocolId>: { "10": sec, "5": sec } } }
```
Bike protocols are `foundation`, `rehit` and `zone2`, and the current block chooses between them (`phases.blocks[].bikeProtocol`). Recovery has a single `standard` protocol.

**Exercise**:
```
{ id, name,
  groups: { primary: [group], secondary: [group] },
  pattern,                       // e.g. horizontal_push, hinge, anti_extension, mobility, cardio
  equipment: ["dumbbells"|"mat"|"bike"|"bodyweight"],
  type: "reps"|"time",
  reps: {min,max} | durationSec: {min,max},   // per side if perSide
  perSide: bool,
  secPerRep: number|null, tempo: string|null,
  usesWeight: bool,
  loadMode: "pair"|"single"|"none",          // two dumbbells, one dumbbell, no load
  weightMultiplier: number|null,             // x currentWeightKg, before rounding
  anchor: bool,                              // drives the global weight decision
  flexEligible: bool, failureSafe: bool,
  ladder: ladderId|null,
  roles: ["main"|"warmup"|"cooldown"|"mobility"|"bike"],
  cues: [string x3], safety: string,
  easierId: id|null, harderId: id|null,
  estSetSec: number }                        // set length at the top of the range; must be <= 40 for role "main"
```
In template segment lists, `sec` is always the **total** time for that item, both sides included.

---

## 1. Evidence base (short)

| Principle | How Cadence applies it | Key sources |
|---|---|---|
| **Minimum effective dose.** Hypertrophy and strength rise with weekly hard sets, with diminishing returns. About 10+ sets per muscle per week is optimal, but even fewer than 5 sets per week produce meaningful gains in untrained people when the sets are hard. | 10-min mode gives focus areas about 9-15 direct sets per week. 5-min mode gives about 4-8, which is a genuine minimum dose rather than an optimum. | Schoenfeld et al. 2017 (dose-response meta-analysis); Pelland et al. 2024 (meta-regression, fractional set counting); Androulakis-Korakakis et al. 2020 (minimum dose for strength) |
| **Effort matters more than load.** With sets taken close to failure, any load from about 6 to 30 reps builds similar muscle, and 1-3 reps in reserve (RIR) gives most of the stimulus with less fatigue. | Rep ranges of 8-15 (accessories up to 20) suit light home dumbbells. RIR targets run 3 -> 1 across each block. Taking the last set to failure is allowed only on "failure-safe" exercises. | Schoenfeld et al. 2017 (low vs high load); Refalo et al. 2023 (proximity to failure); Helms et al. 2016 (RIR scale) |
| **Time-efficient structure.** Pairing non-competing muscles (antagonist supersets, tri-sets) keeps performance while roughly halving session time. Compound, bilateral exercises give the most stimulus per minute. | Every strength session is one **tri-set** of three exercises for different regions. Each muscle rests 95-130 s between its own sets while the other two exercises run. | Robbins et al. 2010; Weakley et al. 2017; Iversen et al. 2021 ("No time to lift?") |
| **Short, specific warm-up.** For moderate loads a few minutes of general warm-up isn't needed. Mobility for stiff areas plus rehearsal reps of the first movement is enough. | 60 s warm-up (10 min) or 30 s (5 min): mobility drills and bodyweight rehearsal of the day's pattern. | Iversen et al. 2021; Fradkin et al. 2010 |
| **Double progression.** Adding reps and then adding load both drive hypertrophy. Load increases happen once the top of the rep range is reached. | Global weight goes up by `incrementKg` once the anchor lifts hit the top of their range (§6). | Plotkin et al. 2022 |
| **Maintenance needs far less.** Muscle and strength are kept with roughly 1/3 of the building volume if intensity stays high. | Areas that aren't a focus keep fixed-slot "maintenance" doses. | Bickel et al. 2011; Spiering et al. 2021 |
| **Very short intervals improve VO2max.** Two 20 s all-out sprints in a 10 min session (REHIT) raise VO2max about 10-15% over 6-12 weeks, similar to much longer moderate training. | The bike day uses REHIT from week 5, after a gentler Foundation protocol. | Metcalfe et al. 2012, 2016; Vollaard et al. 2017; Gillen et al. 2016 |
| **Zone 2.** Low-intensity aerobic work supports metabolic health and recovery, but 4-8 min blocks are too short to replace 150 min/week. | Zone 2 is used on recovery days and lighter weeks. The app should state that extra walking or cycling is a bonus. | WHO 2020 activity guidelines |
| **Deloads.** Brief planned reductions every 4-8 weeks manage fatigue. A one-week deload doesn't cost muscle. | Week 4 of every block is a lighter week (§7), plus a reactive deload trigger. | Bell et al. 2023 (Delphi consensus); Coleman et al. 2024 |
| **Desk workers.** Long sitting is linked to stiff hip flexors and thoracic spine and to neck and back discomfort. Movement variety, upper-back strength and spinal stability reduce discomfort, though "perfect posture" is not the mechanism. | At least as much pulling as pressing. A posture slot (reverse fly / Y-T-W) is never removed. Hip flexor and thoracic drills appear daily. A McGill-style core (dead bug, bird dog, side plank) avoids heavy loaded spinal flexion. | Slater et al. 2019; McGill (core stability work) |

The WHO guideline of muscle strengthening on 2+ days per week is met on every schedule.

---

## 2. Session architecture and time budget

### 2.1 Strength sessions: one tri-set

Every strength session has **3 exercises (slots A, B, C)**, each training a different region, done as a circuit A -> B -> C -> (rest) -> A ...
- **Work slot = 40 s.** Every main exercise's rep range is capped so that the top of the range fits in 40 s (`estSetSec <= 40`, checked by the build script). If the user finishes early and taps Done, the leftover seconds join the next transition.
- The **same 3 exercises** are used in both lengths. 5-min mode does 2 rounds with shorter transitions and no cool-down. 10-min mode does 3 rounds with a longer warm-up and a 45 s desk-reset stretch. Progression logs are therefore comparable between the two lengths.

**Formula** (`sessionFormats.*.formula`):
`total = warmup + rounds*3*work + rounds*2*transition + (rounds-1)*(interRoundRest + transition) + cooldown`

| Format | Warm-up | Work | Within-round transitions | Between rounds | Cool-down | **Total** | Hard sets | Rest for each muscle between its sets |
|---|---|---|---|---|---|---|---|---|
| `strength_10` | 60 | 9 x 40 = 360 | 6 x 10 = 60 | 2 x (20+10) = 60 | 45 | **585 s = 9:45** | 9 | 130 s |
| `strength_5` | 30 | 6 x 40 = 240 | 4 x 5 = 20 | 1 x (0+5) = 5 | 0 | **295 s = 4:55** | 6 | 95 s |
| `deload_10` | 60 | 6 x 40 = 240 | 4 x 10 = 40 | 1 x 30 = 30 | 45 | **415 s = 6:55** | 6 | 130 s |
| `deload_5` | 30 | 240 | 20 | 5 | 0 | **295 s = 4:55** (same as 5-min, stop each set further from failure) | 6 | 95 s |

Every format leaves at least a 5 s buffer. The 10-min format leaves 15 s for real-world fumbling, such as changing a dial dumbbell's weight.

**Weight changes in transitions.** One adjustable pair serves all three exercises, so the player should show the *next* exercise's weight at the start of each transition. Dial-type dumbbells take 3-5 s to change, which fits. If the user has spin-lock plates, recommend the 10-min format.

### 2.2 Warm-ups and cool-downs (seconds)

| Family | 10-min warm-up (60) | 5-min warm-up (30) | 10-min cool-down (45) |
|---|---|---|---|
| upper | Cat-cow 20, thoracic open book 20, scapular push-up 20 | Arm circles + chin tucks 15, scapular push-up 15 | Half-kneeling hip flexor stretch 45 |
| lower | World's greatest stretch 20, glute bridge 20, bodyweight squat 20 | Glute bridge 15, bodyweight squat 15 | Thoracic open book 45 |
| full | Cat-cow 20, world's greatest stretch 20, bodyweight squat 20 | World's greatest stretch 15, bodyweight squat 15 | World's greatest stretch 45 |

### 2.3 Bike sessions

| Protocol (used in) | 10-min segments | Total | 5-min segments | Total |
|---|---|---|---|---|
| `foundation` (block 1) | Easy 120, then 4 x (hard 30 at RPE 7-8 + easy 60), then cool-down 90 | **570 s** | Easy 60, then 3 x (hard 20 + easy 40), then cool-down 50 | **290 s** |
| `rehit` (blocks 2+) | Easy 150 (last 30 moderate), sprint 20, easy 180, sprint 20, cool-down 200 | **570 s** | Easy 75, sprint 20, easy 100, sprint 20, cool-down 75 | **290 s** |
| `zone2` (deload weeks) | Easy 60, Zone 2 480, easy 30 | **570 s** | Easy 30, Zone 2 240 | **270 s** |

All-out sprints are locked until week 5, after the habit and basic fitness are in place. Show the screening note (§9) before the first sprint session.

### 2.4 Recovery session ("Desk Reset + Easy Spin")

- **10 min:** Cat-cow 30, open book 60, world's greatest stretch 60, hip flexor stretch 60, 90/90 30, bird dog 30, child's pose 30, Zone 2 bike 240. **Total 540 s.**
- **5 min:** Cat-cow 30, open book 60, hip flexor stretch 60, world's greatest stretch 60, 90/90 30, child's pose 30. **Total 270 s.**

---

## 3. Weekly structure

### 3.1 Templates

| Template | Slot A | Slot B | Slot C | 10-min | 5-min |
|---|---|---|---|---|---|
| `upper_a` Press & Row | Floor press (fixed) | Bent-over row (fixed) | flex | 9:45 | 4:55 |
| `lower_a` Squat & Hinge | Goblet squat (fixed) | Romanian deadlift (fixed) | flex | 9:45 | 4:55 |
| `upper_b` Overhead & Upper Back | Overhead press (fixed) | Tripod row / pullover (alternate blocks) | flex | 9:45 | 4:55 |
| `lower_b` Lunge & Core | Reverse lunge / split squat (alternate blocks) | Anti-extension ladder / plank ladder (alternate blocks) | flex | 9:45 | 4:55 |
| `full_focus` Focus Day | flex | flex | Reverse fly / prone Y-T-W (**posture, fixed**) | 9:45 | 4:55 |
| `full_a` | Goblet squat | Floor press | Bent-over row | 9:45 | 4:55 |
| `full_b` | Romanian deadlift | Overhead press | flex | 9:45 | 4:55 |
| `full_c` | Reverse lunge / split squat | Tripod row / pullover | flex | 9:45 | 4:55 |
| `bike_intervals` | see §2.3 | | | 9:30 | 4:50 (Zone 2 week 4:30) |
| `recovery` | see §2.4 | | | 9:00 | 4:30 |

The **anchor** lifts (floor press, bent-over row, overhead press, goblet squat, RDL) stay the same in every block, so progress can be measured. Accessories and flex picks rotate each block (`blockIndex`) for variety and to vary joint angles.

### 3.2 Schedules by training days per week

| Days | Rotation (`schedules`) | Strength sessions |
|---|---|---|
| 3 | full_a, full_b, full_c | 3 |
| 4 | upper_a, lower_a, upper_b, lower_b | 4 |
| 5 | upper_a, lower_a, bike_intervals, upper_b, lower_b | 4 |
| 6 | + full_focus | 5 |
| **7 (default)** | upper_a, lower_a, **bike_intervals**, upper_b, lower_b, full_focus, **recovery** | 5 |

The 7-day plan has two built-in easy days, bike and recovery, and no muscle region is trained hard on consecutive days except the core, which recovers quickly. With 3 days the plan is full-body, so every region is trained 2-3 times a week. Spread the 3 days out if possible.

**Rotation rule.** Rotation is sequence-based, not tied to the calendar. "Today" shows the template after the last completed one, so a missed day pushes the plan back instead of skipping a session. Busy users miss days, and the plan should absorb that. If the user has already completed `daysPerWeek` sessions this calendar week, Today offers the optional `recovery` session instead.

---

## 4. Focus areas: how the generator weights exercises

### 4.1 Recommendation (the rule)

1. **Focus areas add emphasis. They never remove a group.** Every template's fixed slots always run. Groups that aren't a focus still get their fixed-slot dose, which is a maintenance dose for health and balance.
2. **Back/posture and legs/posterior chain never drop to zero.** They are built into the fixed slots of every schedule: a row on both upper days, a posture slot on the Focus Day, squat plus hinge on lower days. On top of that, a "health floor" check (Stage A) gives the next flex slot to back, legs or core if any of them falls below maintenance. Reasons: pulling offsets desk posture and keeps shoulders healthy, and leg/hip strength is the strongest predictor of long-term function and metabolic health.
3. **Arms are the one group that can legitimately get zero *direct* sets** when not chosen, because rows and presses train them indirectly (7.5+ effective sets per week).
4. **No selection, or all six selected, means "balanced"** (the default).
5. The UI should present focus areas as "Areas to emphasise", not as on/off toggles for training a muscle.

### 4.2 Counting

- An exercise credits **1.0 set** to its primary group and **0.5** to each secondary group for each round performed (fractional counting, Pelland et al. 2024).
- Targets in effective sets per week: **focus = 10**; maintenance = chest 4, back 6, shoulders 4, arms 3, legs 6, core 3.
- Each focus area gets **at least 2 direct slots per week** (Stage B), so a focus is felt even when it already earns a lot of secondary credit (for example, shoulders from pressing).
- Per-session cap on slots per group: 1, except arms and legs at 2. Biceps and triceps are separate muscles, and lower days already use 2 leg slots.

### 4.3 Algorithm (`focusEngine.algorithm`, deterministic)

Run once per calendar week, and again whenever settings change:
1. Resolve fixed slots (`candidates[blockIndex % n]`, ladders resolve to the user's rung) and add their credit.
2. For each flex slot, in schedule order, find the first stage that has an available group:
   - **A:** a protected group (back, legs, core) below maintenance.
   - **B:** a focus group with fewer than 2 direct slots this week. Pick the one with fewest slots.
   - **C:** a focus group with remaining deficit. Pick the highest relative deficit `(target - credit) / target`.
   - **D:** any group with deficit.
   - **E:** any focus group.
   - **F:** anything available.
   - Ties are broken in the order back > legs > chest > shoulders > core > arms.
3. Choose the exercise from `flexPools[group]`, starting at index `blockIndex`. Skip exercises already used this week and patterns already in this session.
4. Add its credit and continue.

### 4.4 Worked examples (block 1, generated by the reference implementation, stored in `focusEngine.examples`; a * marks a flex pick)

**Balanced, 7 days, 10 min**
| Session | A | B | C |
|---|---|---|---|
| upper_a | Floor press | Bent-over row | Curl* |
| lower_a | Goblet squat | RDL | Push-up* |
| upper_b | Overhead press | Tripod row | Side plank* |
| lower_b | Reverse lunge | Dead bug | Lateral raise* |
| full_focus | Overhead triceps ext* | Floor fly* | Reverse fly |

Direct sets per week: chest 9, back 9, shoulders 6, arms 6, legs 9, core 6.

**Focus chest + arms, 7 days, 10 min:** the flex slots become curl, push-up, overhead triceps ext, floor fly, paused floor press, hammer curl. Direct sets: **chest 12, arms 9**; back 9, legs 9, shoulders 3, core 3. Shoulders and core effective sets stay at 12+ through pressing and bracing.

**Focus legs only, 7 days, 10 min:** the flex slots become glute bridge, push-up (lower_a can't take a third leg slot), split squat, calf raise, single-leg RDL, bodyweight glute bridge (the ladder's starting rung). Direct sets: **legs 24**, back 9, chest 6, shoulders 3, core 3, arms 0 (7.5 effective). Legs are then trained on 5 days in a row, but with only 3-6 sets a session, which is well within recovery capacity. High frequency at low volume per session is a valid way to distribute volume.

**Balanced, 3 days, 5 min:** the health floor gives the first flex slot to back (reverse fly), then core gets dead bug. This is a minimum-dose plan in which posture work comes first.

---

## 5. Exercise library and weight model

The library has 56 exercises: 45 strength and core (all `estSetSec <= 40`), 8 mobility, and 4 bike. v1.1 adds 18 bodyweight exercises for equipment-off mode (§12), for 74 in total. Full cues and safety notes are in the JSON. Summary:

| id | Primary (secondary) | Type / range | Load (x W) | Easier -> Harder |
|---|---|---|---|---|
| db_floor_press **A** | chest (arms, shoulders) | 8-15 | pair 1.0 | pushup_knee -> db_floor_press_paused |
| db_floor_press_paused | chest | 6-10, 2 s pause | pair 0.9 | db_floor_press -> - |
| db_floor_fly | chest (shoulders) | 10-14 | pair 0.5 | pushup_knee -> db_floor_press_paused |
| pushup_knee / pushup / pushup_tempo / pushup_archer | chest (arms, shoulders, core) | 8-20 / 6-15 / 5-10 / 4-8 per side | bodyweight | ladder `pushup` |
| db_bent_over_row **A** | back (arms, shoulders) | 8-15 | pair 1.0 | db_tripod_row -> db_bent_over_row_paused |
| db_bent_over_row_paused | back | 6-10 | pair 0.9 | |
| db_tripod_row | back (arms, core) | 6-9 per side | single 1.2 | - -> db_bent_over_row |
| db_pullover | back (chest, core) | 10-15 | single 1.0 | |
| db_reverse_fly | back (shoulders) | 10-20 | pair 0.35 | prone_ytw -> - |
| prone_ytw | back (shoulders) | 30-40 s | bodyweight | - -> db_reverse_fly |
| db_overhead_press **A** | shoulders (arms, core) | 8-15 | pair 0.8 | db_half_kneeling_press -> db_arnold_press |
| db_half_kneeling_press | shoulders (core, arms) | 6-9 per side | single 0.9 | |
| db_arnold_press | shoulders (arms) | 8-12 | pair 0.7 | |
| db_lateral_raise | shoulders | 10-20 | pair 0.35 | |
| pike_pushup | shoulders (arms) | 5-12 | bodyweight | db_overhead_press -> - |
| db_curl / db_hammer_curl / db_curl_slow | arms | 8-15 / 8-15 / 6-10 | pair 0.7 / 0.8 / 0.6 | curl -> slow curl |
| db_overhead_triceps_ext | arms | 8-15 | single 0.9 | db_floor_skull_crusher -> - |
| db_floor_skull_crusher | arms | 8-15 | pair 0.5 | |
| db_close_grip_floor_press / pushup_close_grip | arms (chest) | 8-15 / 5-15 | pair 0.9 / bodyweight | |
| db_goblet_squat **A** | legs (core) | 8-15 | single 1.6 | bw_squat -> db_split_squat |
| db_split_squat / db_reverse_lunge | legs (core) | 6-9 per side | pair 0.9 | goblet -> split -> lunge |
| db_rdl **A** | legs (back, core) | 8-15 | pair 1.5 | db_glute_bridge -> db_single_leg_rdl |
| db_single_leg_rdl | legs (back, core) | 6-9 per side | single 1.0 | |
| db_glute_bridge | legs (core) | 10-15 | single 1.6 | glute_bridge_bw -> db_rdl |
| glute_bridge_bw / single_leg_glute_bridge | legs (core) | 10-20 / 6-9 per side | bodyweight | ladder `bridge` |
| db_calf_raise | legs | 12-20 | pair 1.0 | |
| dead_bug / db_dead_bug / hollow_hold | core | 6-9 per side / 6-9 per side / 15-35 s | bw / single 0.4 / bw | ladder `anti_extension` |
| plank / plank_shoulder_tap | core (shoulders) | 20-40 s / 10-20 | bodyweight | ladder `plank` |
| side_plank, bird_dog, reverse_crunch | core | 10-18 s per side, 5-8 per side, 8-15 | bodyweight | |
| db_suitcase_march | core (legs, back) | 15-18 s per side | single 1.6 | side_plank -> - |
| Mobility: cat_cow, thoracic_open_book, worlds_greatest_stretch, hip_flexor_stretch, ninety_ninety, childs_pose, scap_pushup, arm_circles | - | time | - | warm-up, cool-down and recovery only |
| Bike: bike_easy, bike_zone2, bike_hard_interval, bike_sprint | - | time | - | bike and recovery templates |

### 5.1 Suggested weight

The user has a single **current dumbbell weight W**, the per-dumbbell weight they use on the 1.0-multiplier anchors (floor press, row).

```
raw       = W * exercise.weightMultiplier + offsetSteps[exerciseId] * incrementKg
rounded   = incrementKg * ceil(raw / incrementKg - 0.5)     // nearest increment, exact halves round DOWN
suggested = clamp(rounded, minWeightKg = incrementKg, maxWeightKg ?? Infinity)
```

Examples with a 2.5 kg increment:
- **W = 10:** floor press/row 10, overhead press 7.5, curl 7.5, lateral raise / reverse fly 2.5, floor fly 5, goblet squat 15, RDL 15.
- **W = 15:** OHP 12.5, curl 10, lateral raise 5, goblet 25, RDL 22.5.

Multipliers reflect typical strength ratios between lifts. Lower-body lifts use larger multipliers because legs are much stronger. They will hit the dumbbell cap first, and the **cap rule** then moves them to unilateral variations.

`offsetSteps` (range -2..+2) is the "simple per-exercise adjustment" allowed in v1. It corrects cases where a multiplier doesn't suit an individual.

> **PM/UX flag:** add an optional "Heaviest dumbbell setting" field to Settings (`maxWeightKg`, suggest 24 kg). Without it the app may prescribe a 32.5 kg goblet squat to a strong user.

---

## 6. Progression engine

### 6.1 Inputs

- **Per set:** `exerciseId`, `setIndex`, `targetMin`, `targetMax`, `repsAchieved` (or `secondsAchieved`), `weightKg`.
- **Per session:** `date`, `templateId`, `weekIndex`, `blockIndex`, `isDeload`, `sessionLengthMin`, `rating` (`too_easy` | `just_right` | `too_hard`), `completed`.
- A per-exercise rating, if UX provides one, overrides the session rating for that exercise.
- The player should let reps be logged above `targetMax` (up to max + 5), so a starting weight that is too light can be detected.

### 6.2 Exposure classification

An **exposure** is all logged sets of one exercise in one non-deload session at the prescribed weight.
- **top:** every set has reps >= targetMax, and the rating is not `too_hard`.
- **miss:** any set has reps < targetMin, or the rating is `too_hard`.
- **ok:** anything else.

### 6.3 Global weight (W) decision

Evaluate after every completed, non-deload strength session. The window is the last 4 such sessions at the current W.

```
if programDay <= 14 and every anchor exposure this session is top and rating == too_easy:
    INCREASE                                   # calibration: starting weight was too light
elif sessionsAtW >= 3 and daysAtW >= 7
     and share(anchor exposures in window that are top) >= 2/3
     and no anchor miss in last 2 sessions
     and lastRating != too_hard:
    INCREASE
elif sessionsAtW >= 3 and last 2 ratings == too_easy and no miss in window:
    INCREASE                                   # fast track
elif (>= 2 of last 3 sessions rated too_hard and >= 50% anchor misses in those sessions)
     or (window >= 3 sessions and >= 50% of anchor exposures in window are miss):
    DECREASE
else:
    HOLD
```

- **INCREASE:** prompt "You're ready for W + increment". The user confirms. Expect reps to drop to the bottom of the range, and misses in the first session after an increase do not count toward DECREASE.
- **DECREASE:** recommend W - increment, never below the increment, and reset the counters.
- **HOLD** (the default): "Stay at X kg, aim for one more rep per set."

Because RIR targets tighten through each block (3 -> 2 -> 1), reps rise naturally in weeks 2-3. Most increases therefore land at the end of a block, and the lighter week 4 then works as a gentle introduction to the new weight.

### 6.4 Per-exercise rules (weighted non-anchors only)

- **Step up:** 3 consecutive top exposures while W is unchanged -> suggest `offsetSteps + 1`. If the offset is already +2, swap to `harderId`.
- **Step down:** 2 consecutive miss exposures -> suggest `offsetSteps - 1`. If the offset is already -2, swap to `easierId`.
- **Cap rule:** if the computed weight exceeds `maxWeightKg`, prescribe the cap. After 2 consecutive top exposures at the cap, swap the exercise to its `harderId` (goblet squat -> split squat, RDL -> single-leg RDL, floor press -> paused).

### 6.5 Bodyweight and timed exercises

- **Reps type:** double progression within the ladder. 2 consecutive top exposures -> next rung, starting at `targetMin`. 2 consecutive misses -> previous rung. The pushup ladder is knee -> standard -> 3 s tempo -> archer. Tempo and pause variants are the deliberate intermediate steps.
- **Time type:** if every set reaches the target, the next target is +5 s, up to `durationSec.max`. 2 exposures at the max -> `harderId`. 2 misses -> target - 5 s, then `easierId`.
- **Storage:** `progress.ladders[ladderId]` and `progress.timeTargets[exerciseId]`.

### 6.6 Deloads and breaks

- **Scheduled:** week 4 of every block (§7).
- **Reactive:** if there are 3 or more `too_hard` ratings in the last 5 strength sessions, or the anchor miss rate is at least 33% in 2 consecutive weeks with no weight change, offer "Take a lighter week now". The block counter pauses during that week.
- **Return after a break:**

| Gap | What happens |
|---|---|
| 7-13 days | Same weight; first session at RIR 3. |
| 14-41 days | W - one increment, plus one lighter week, then resume the block. |
| 42+ days | Restart at the Foundation block at W - 2 increments, or the start weight if that is higher. |

  Muscle is largely retained over about 3 weeks off (Ogasawara et al. 2013), so the step-down is about safety, not lost gains.

### 6.7 Expected progression timeline (Progress screen)

This shows when a typical novice-to-intermediate user should be ready for each next weight. It is a guide and never blocks an increase.

```
week_k = max( ceil( S * T * ( exp( k * inc / (W0 * C) ) - 1 ) ), week_(k-1) + 1 )
weight_k = W0 + k * inc,  k = 1, 2, ...      (stop at maxWeightKg or week 104)
T = 6, C = 0.66
S = sqrt(5 / strengthSessionsPerWeek) * (sessionLengthMin == 5 ? 1.15 : 1)
```

**Derivation.** The weekly relative strength gain is modelled as `r(t) = (C/T) / (1 + t/T)`. That is about 11% a week in week 1 (mostly neural adaptation, plus the conservative 10 kg starting default), halving by week 6, and about 2% a week by week 24. Integrating gives the cumulative gain `G(t) = C * ln(1 + t/T)`, and solving `W0 * (1 + G) >= W_k` for t gives the formula. The model is front-loaded and slows over time, as novice training does. It is calibrated conservatively for about 3 hard sets per anchor per week.

**Weeks** are *active* weeks: calendar weeks with at least 50% of scheduled sessions completed (deload weeks count).

**Sample tables** (`progression.expectedTimeline.sampleTables`):

| Weight (kg) | Default: 10 kg, +2.5, 5 strength/wk, 10 min | 3 days/wk, 5 min |
|---|---|---|
| 10 | start | start |
| 12.5 | week 3 | week 5 |
| 15 | week 7 | week 11 |
| 17.5 | week 13 | week 19 |
| 20 | week 22 | week 32 |
| 22.5 | week 34 | week 51 |
| 25 | week 53 | week 78 |
| 27.5 | week 80 | - |

Progress copy, for example: "You're on 12.5 kg. Most people are ready for 15 kg around week 7. You're at week 5."

Other parameter sets are also stored:
- Start 15 kg, +2.5: 17.5 @ week 2, 20 @ 4, 22.5 @ 7, 25 @ 11.
- Start 10 kg, +2: 12 @ week 3, 14 @ 5, 16 @ 9, 18 @ 15, 20 @ 22.

---

## 7. Phases (4-week blocks)

| Block | Weeks | RIR by week (wk1, wk2, wk3, wk4) | Bike | Focus |
|---|---|---|---|---|
| 0 Foundation | 1-4 | 3, 2, 2, **4 (lighter)** | foundation intervals, then Zone 2 in week 4 | Technique, weight calibration, habit |
| 1 Build | 5-8 | 2, 2, 1, **4** | REHIT, then Zone 2 in week 4 | Double progression |
| 2 Intensify | 9-12 | 2, 1, 1, **4** | REHIT, then Zone 2 in week 4 | Last set may reach RIR 0 on failure-safe exercises (weeks 2-3) |
| then | 13+ | Alternate Build and Intensify | | `blockIndex` keeps increasing, so accessories keep rotating |

- **Lighter week (week 4):** same exercises and weights. 10-min mode drops to 2 rounds (6:55). Every set stops about 4 reps short of failure. Bike days use Zone 2 instead of sprints. Progression isn't evaluated that week.
- **RIR floor:** exercises with `failureSafe: false` (overhead press, RDL, single-leg RDL, Arnold press) never go below RIR 1.
- **Player copy:** "Stop when you could do about N more good reps."

---

## 8. Safety notes for desk workers

- At least as much pulling as pressing, every week (rows on both upper days, plus the posture slot).
- Hip flexor and thoracic mobility every day through warm-ups and cool-downs. Glute activation precedes lower days.
- Core work follows a McGill-style approach (anti-extension, anti-rotation, anti-lateral flexion). Heavy loaded spinal flexion is avoided, and reverse crunches are unloaded.
- Every loaded hinge says "neutral spine, stop the rep before the back rounds", and the RDL always has an easier swap (the glute bridge).
- Overhead pressing has a shoulder-friendly swap (half-kneeling single-arm press). Floor pressing limits shoulder range by design.

## 9. Safety copy (for UX)

- **Screening** (show once, and keep it in Settings, since onboarding is out of scope): see a doctor before starting if you have heart disease, chest pain on exertion, uncontrolled blood pressure, dizziness or fainting, recent surgery or injury, or are over 45 and inactive. All-out sprints unlock only after the Foundation block.
- **Pain rule:** sharp pain, joint pain, or pain above 3/10 that worsens during a set means stop that exercise and use the easier option. Muscle burn and mild next-day soreness are normal.
- **Breathing:** exhale on effort and never hold your breath through a whole set.

## 10. Engineer acceptance checks

1. `node -e "JSON.parse(require('fs').readFileSync('docs/program.json','utf8'))"` passes.
2. Every `easierId`, `harderId`, ladder entry, template candidate and segment `exerciseId` exists in `exercises`.
3. Recomputing `totalSec` from `formula` matches the stored value, and is no more than 600 (10-min) or 300 (5-min). Bike and recovery segment sums match `totals`.
4. Every exercise with role `main` has `estSetSec <= 40`.
5. With `defaults`, the focus allocator reproduces `focusEngine.examples` exactly (block 0).
6. The timeline function reproduces the `sampleTables`.
7. Rounding:
   - `roundToIncrement(3.5, 2.5) = 2.5`
   - `roundToIncrement(3.75, 2.5) = 2.5` (exact half rounds down)
   - `roundToIncrement(4.375, 2.5) = 5`

## 11. References (abbreviated)

- Androulakis-Korakakis P et al. (2020) Sports Med 50:751.
- Bell L et al. (2023) Sports Med Open (deload Delphi consensus).
- Bickel CS et al. (2011) MSSE 43:1177.
- Coleman M et al. (2024) PeerJ (deload and hypertrophy).
- Fradkin AJ et al. (2010) J Strength Cond Res 24:140.
- Gillen JB et al. (2016) PLoS One 11:e0154075.
- Helms ER et al. (2016) Strength Cond J 38:42.
- Iversen VM et al. (2021) Sports Med 51:2079.
- Metcalfe RS et al. (2012) Eur J Appl Physiol 112:2767, and (2016) 116:1511.
- Ogasawara R et al. (2013) Eur J Appl Physiol 113:975.
- Pelland JC et al. (2024) SportRxiv (volume dose-response meta-regression).
- Plotkin D et al. (2022) PeerJ 10:e14142.
- Refalo MC et al. (2023) Sports Med 53:649.
- Robbins DW et al. (2010) J Strength Cond Res 24:2632.
- Schoenfeld BJ et al. (2017) J Sports Sci 35:1073 (volume) and J Strength Cond Res 31:3508 (load).
- Slater D et al. (2019) Br J Sports Med 53:1450.
- Spiering BA et al. (2021) J Strength Cond Res 35:1449.
- Vollaard NBJ et al. (2017) MSSE 49:1147.
- Weakley JJS et al. (2017) J Strength Cond Res 31:1879.
- WHO (2020) Guidelines on physical activity and sedentary behaviour.

---

## 12. Equipment off: travel / bodyweight mode (schema v1.1)

Decisions 19-21 add two Settings switches, **Dumbbells** and **Exercise bike**, both on by default. The mat is always assumed; a towel on carpet works. With a switch off, the program keeps its structure and swaps exercises.

### 12.1 How it is applied (`equipmentRules.applyOrder`)

1. **Allocate the week exactly as normal, using the original ids.** The schedule, templates, focus engine and flex picks don't change. Every substitute keeps the **primary group** of the exercise it replaces, so focus weighting and the health floor (back, legs and core never below maintenance) carry over unchanged.
2. **Swap dumbbell exercises.** With dumbbells off, each resolved id found in `equipmentSubstitutions.dumbbells` is replaced. Ladders resolve first, so a user on the `db_dead_bug` rung does `dead_bug`.
3. **Respect the ladder.** If the substitute belongs to a ladder, use the higher of the substitute's rung and the user's current rung. Rungs that need disabled equipment are skipped when moving up or down.
4. **De-duplicate within a session.** If the substitute is already in the session, use its `harderId`, else its `easierId`, else keep it. (No duplicates occur with the current pools.)
5. **Equipment-dependent `easierId` / `harderId`** are re-pointed:
   - `pike_pushup.easierId` becomes null.
   - `dead_bug.harderId` becomes `hollow_hold`.
   - `bw_squat.harderId` becomes `bw_squat_tempo`.
6. **Swap bike segments.** With the bike off, segment ids in `bike_intervals` and `recovery` are swapped through `equipmentSubstitutions.bike`. Durations and labels stay the same, so the totals do too. The week-5 sprint unlock and the lighter-week switch to Zone 2 are unchanged.

### 12.2 Dumbbell substitution map

| Dumbbell exercise(s) | Bodyweight substitute | Notes |
|---|---|---|
| floor press, floor fly | `pushup` (ladder) | Progresses through the push-up ladder. |
| paused floor press | `pushup_tempo` (ladder) | |
| close-grip floor press | `pushup_close_grip` | |
| bent-over row, paused row, tripod row | **`towel_row_iso`** (new) | 3 x 8-10 s maximal pulls against a towel around the feet. |
| pullover | **`prone_elbow_pull`** (new) | Face-down W pull-down. |
| reverse fly | **`reverse_snow_angel`** (new) | The posture slot alternates with prone Y-T-W. |
| overhead, half-kneeling and Arnold presses | `pike_pushup` | |
| lateral raise | **`doorway_lateral_iso`** (new) | Isometric. |
| curl, slow curl, hammer curl | **`towel_curl`** (new) | Leg-resisted. |
| overhead triceps ext, skull crusher | **`sphinx_pushup`** (new) | |
| goblet squat | **`bw_squat_tempo`** (new ladder `squat_bw`) | Ladder continues to the 1.5-rep squat. |
| split squat | **`bw_split_squat_1_5`** (new ladder `lunge_bw`) | |
| reverse lunge | **`bw_reverse_lunge`** (new ladder `lunge_bw`) | |
| RDL, single-leg RDL | **`bw_single_leg_rdl`** (new) | |
| glute bridge | `glute_bridge_bw` (ladder `bridge`) | |
| calf raise | **`single_leg_calf_raise`** (new) | |
| weighted dead bug | `dead_bug` | |
| suitcase march | `side_plank` | Both are anti-lateral-flexion core work. |

All substitutes are bodyweight plus mat, have full cues and safety notes, and set `estSetSec <= 40`, so every session format and total is unchanged:
- 9:45 / 4:55 for strength sessions.
- 6:55 / 4:55 for lighter weeks.

Some substitutes need a household item, listed in their optional `householdItems` field: a towel for the towel row and towel curl, a doorway or wall for the lateral isometric.

**Honest limits** (`bodyweightLimitNote` on the exercise):
- Back, side delts and biceps have the weakest bodyweight options. Isometric and manual-resistance work maintains them over days to a few weeks, but it isn't a long-term replacement for loaded rows, raises and curls.
- Muscle is largely retained for about 3 weeks even without training, so a 4-day trip costs nothing.

### 12.3 Bike replacement: low-impact cardio

| Bike exercise | Replacement | Intensity |
|---|---|---|
| `bike_easy` | `march_in_place` | RPE 3 |
| `bike_zone2` | `low_impact_flow` | RPE 4-5, conversational. Rotate every 30 s: high-knee march, step-back lunges, squat to calf raise, shadow boxing. |
| `bike_hard_interval` | `skater_step` | RPE 7-8, one foot always on the floor |
| `bike_sprint` | `fast_high_knees` | RPE 9, all-out 20 s, no jumping |

Because only the exercise ids change, the time budgets are exactly those in §2.3:

| Protocol | 10 min | 5 min |
|---|---|---|
| foundation | 570 s | 290 s |
| rehit | 570 s | 290 s |
| zone2 | 570 s | 270 s |
| recovery (Zone 2 block becomes the low-impact flow) | 540 s | 270 s |

- **Quiet and small-space.** Everything is quiet, needs about 2 x 2 m and involves no jumping.
- **Optional jumping variants** (`jumpingVariantId`): `high_knees_run` and `skater_hop`. Show them only as an opt-in alternative, with the floor/neighbour warning.
- **Lower intensity than the bike.** Bodyweight intervals reach a lower peak power than bike sprints, but heart rate still rises substantially; that is acceptable for travel.

### 12.4 Progression and timeline (Decision 20, `equipmentRules.progression`)

- **Logging.** Each session log records the equipment actually used. A strength session done with dumbbells off counts as **substituted**.
- **Invisible to the weight engine.** Substituted sessions are ignored by the global weight engine:
  - sessions-at-weight, the 4-session window, and the INCREASE/DECREASE, calibration and fast-track checks;
  - offsets, the cap rule and the reactive-deload anchor trigger.
  - They never change the weight.
- **Timeline.** Expected-timeline "active weeks" count only weeks with at least 50% of strength sessions done *with* dumbbells, so a travel week is skipped rather than breaking the maths.
- **Return to dumbbells, while bodyweight training continued:**

| Time since the last dumbbell session | What happens |
|---|---|
| Under 7 days | Nothing changes. |
| 7-27 days | Same weight; first session at RIR 3. |
| 28+ days | Drop one increment. |

  With no training at all, §6.6 applies.
- **Bodyweight progression.** Substitutes progress with the bodyweight rules in §6.5. Isometric and manual-resistance exercises (`towel_row_iso`, `doorway_lateral_iso`, `towel_curl`) hold the target and push effort to the session's RIR.
- **Unchanged.** Blocks, RIR targets, lighter weeks and the streak continue as normal.

### 12.5 Safety (`equipmentRules.safety`)

- Low-impact is the default. Jump only on a solid ground floor or with no neighbour below, in supportive shoes, never on hard tile, and never with knee, ankle or Achilles problems.
- Clear about 2 x 2 m of floor, and use the mat or a towel on carpet. Don't train in socks on slippery floors.
- Isometrics: build tension over 2 s and keep breathing. Never hold your breath, especially with high blood pressure.
- Check the towel is intact before towel exercises. For the doorway isometric, push on the fixed frame, never the door.
- All-out bodyweight intervals follow the same screening and week-5 unlock as bike sprints.

### 12.6 Checks

The verification script is kept outside the repo, in the scratchpad. It confirms:
- Every dumbbell and bike exercise has a mapping, and every id resolves.
- Every substitute is bodyweight-only, has the same primary group as the original, and fits the 40 s slot.
- Every session for 3-7 days x 5/10 min x 9 focus settings x 4 blocks fits its budget with both switches off: 1,800 sessions, no duplicates, health floor held in 10-min mode.
