---
name: ddo-tr-planner
description: Architecture and solver mechanics for the Heroic 1-20 TR Leveling Planner (/tools/tr-planner), including skill allocation, feat scheduling, drag-and-drop evaluators, and Web Worker execution.
---

# DDO TR Leveling Planner Architecture

For underlying DDO game rules, see the domain skills:
- `ddo-character-build` — races, Iconics, class/archetype splits, alignment, BAB, ability progression
- `ddo-skills` — skill point formulas, tome timing (`0` at L1, U37.1 at L2+), half-rank caps, trap-skill lock
- `ddo-feats` — heroic feat slots, bonus pools, prerequisite chains, anti-requisites

## Key Source Files

- `src/domains/trPlanner/types.ts` — shared configuration, result, and slot types
- `src/domains/trPlanner/skillSolver.ts` — `allocateSkillsForSequence`, `optimizeTrPlan`, `evaluateClassLevelSwaps`
- `src/domains/trPlanner/featSolver.ts` — `assignFeatsToSequence`, `diagnoseFeatInfeasibility`, `evaluateFeatSlotDrop`
- `src/domains/trPlanner/trPlannerWorker.ts` & `src/hooks/useTrPlanSolver.ts` — async Web Worker with 250ms debounce / 400ms throttle and stale-job termination
- `src/pages/TrPlanner.tsx` & `src/components/trPlanner/` — UI panels and unified 1–20 leveling timeline

## Solver & Interactive Mechanics

- **Skill Allocator (`allocateSkillsForSequence`):** Exact integer allocator using same-gain BFS augmenting paths + 1-step class-to-cross-class downgrade swaps, satisfying feat-induced `SkillFloor` constraints first, then prioritized skills in strict order.
- **Class Sequence Optimizer (`optimizeTrPlan`):** Band-stratified exact search (for splits `<= 80,000` permutations) + multi-start 2-opt swap polish; honors `preferredSequence` directly when valid and feasible (used after manual class swaps).
- **Feat Scheduler (`assignFeatsToSequence`):** Earliest-level branch-and-bound weighted by user feat priority order, enforcing `pinLevel`, `pinSlotIndex`, bonus pools, BAB, abilities, class levels, skill caps, and prerequisite ordering.
- **Interactive Drag-and-Drop:**
  - `evaluateFeatSlotDrop` validates feat moves/swaps (pool, BAB, abilities, class levels, skill caps, prereq/dependent ordering, bidirectional swap compatibility).
  - `evaluateClassLevelSwaps` validates class level swaps while enforcing hard DDO rules (Iconic Lv 1, feat prerequisites/slot pools, and feat skill floors). Dragging onto an already-pinned non-Iconic level is allowed and updates that pin on drop. Swaps that reduce effective skill ranks are still allowed (`mode: 'swap_warn'`, `allowed: true`), reporting `effectiveRankDelta` and per-skill changes as an amber hover warning before dropping. Any feat pinned to a class bonus slot (`pool !== 'any'`) automatically remaps `pinLevel` and `pinSlotIndex` to follow its class milestone to the new level (leaving pins at unchanged levels untouched).
- **Timeline View Modes:** The 1–20 leveling timeline supports toggling between Skills-as-Columns (Levels 1–20 down, with draggable feat slots) and Skills-as-Rows (Levels 1–20 across with uniform fixed column widths, sticky label column, and hover feat tooltips on level headers), plus expanding/collapsing all 6 ability scores (default INT only).
- **Mid-TR Resume (`currentProgress`):** Optional `{ currentLevel, takenClassLevels, takenClassSequence?, currentSkillHalfRanks, takenFeatIds?, takenFeatPins? }` (with `currentLevel` derived from the sum of `takenClassLevels` in the dialog) locks levels `1..currentLevel` as completed, legally places `takenFeatIds` into `Lv 1..currentLevel` feat slots for Fred/LR swap visibility while treating them as satisfied prerequisites, and schedules remaining untaken feats and skill points strictly into `(currentLevel + 1)..20`. All 20 levels remain visible in the timeline with `Lv currentLevel` showing the baseline skill ranks. Drag-and-drop within `1..currentLevel` is allowed for both completed class levels (`takenClassSequence`) and already-taken feats (`takenFeatPins`), but is **strictly limited** (cannot cross the `currentLevel` boundary, cannot break any already-taken or future feat prerequisites/pools, cannot fail `checkPrefixAchievesBaselineSkills` against `currentSkillHalfRanks`, and never allows `swap_warn` skill loss — unlike future levels `(currentLevel + 1)..20`, which remain forgiving).
- **Persistence & Sharing:** Saved to localStorage (`tr-planner-config-v1`) and shareable via `?plan=<base64>` query parameter (including `currentProgress`).
- **Lv 21–36 Epic & Legendary Feats:** Always enabled in the UI (`isEpicPlanningActive` defaults true unless `includeEpicLevels === false` in Heroic-only tests). `featSolver.ts` appends the 12 Lv 21–36 slots (`epic_general`, `epic_destiny`, `legendary`), `skillSolver.ts` populates `result.epicRows` while keeping `result.rows` strictly 1–20, `AbilityScoresPanel` shows Lv 24/28/32/36 stat increases and Lv 36 preview, `FeatPlannerPanel` provides tier filter chips + tier badges + Epic/Destiny/Legendary slot chips, and `LevelPlanTable` renders a collapsible **Epic & Legendary Feats (Lv 21–36)** card inside the same `<DndContext>` so feats can be dragged across Lv 1–36.
