---
name: ddo-tr-planner
description: Architecture and solver mechanics for the Heroic 1-20 TR Leveling Planner (/tools/tr-planner), including skill allocation, feat scheduling, drag-and-drop evaluators, and Web Worker execution.
---

# DDO TR Leveling Planner Architecture

For underlying DDO game rules, see the domain skills:
- `ddo-character-build` — races, Iconics, class/archetype splits, alignment, BAB, ability progression
- `ddo-skills` — skill point formulas, tome `L-1` timing, half-rank caps, trap-skill lock
- `ddo-feats` — heroic feat slots, bonus pools, prerequisite chains, anti-requisites

## Key Source Files

- `src/domains/trPlanner/types.ts` — shared configuration, result, and slot types
- `src/domains/trPlanner/skillSolver.ts` — `allocateSkillsForSequence`, `optimizeTrPlan`, `computeMilestoneTradeoffs`, `evaluateClassLevelSwaps`
- `src/domains/trPlanner/featSolver.ts` — `assignFeatsToSequence`, `diagnoseFeatInfeasibility`, `evaluateFeatSlotDrop`
- `src/domains/trPlanner/trPlannerWorker.ts` & `src/hooks/useTrPlanSolver.ts` — async Web Worker with 250ms debounce / 400ms throttle and stale-job termination
- `src/pages/TrPlanner.tsx` & `src/components/trPlanner/` — UI panels and unified 1–20 leveling timeline

## Solver & Interactive Mechanics

- **Skill Allocator (`allocateSkillsForSequence`):** Exact integer allocator using same-gain BFS augmenting paths + 1-step class-to-cross-class downgrade swaps, satisfying feat-induced `SkillFloor` constraints first, then prioritized skills in strict order.
- **Class Sequence Optimizer (`optimizeTrPlan`):** Band-stratified exact search (for splits `<= 80,000` permutations) + multi-start 2-opt swap polish; honors `preferredSequence` directly when valid and feasible (used after manual class swaps).
- **Feat Scheduler (`assignFeatsToSequence`):** Earliest-level branch-and-bound weighted by user feat priority order, enforcing `pinLevel`, `pinSlotIndex`, `maxLevel`, bonus pools, BAB, abilities, class levels, skill caps, and prerequisite ordering.
- **Interactive Drag-and-Drop:**
  - `evaluateFeatSlotDrop` validates feat moves/swaps (pool, BAB, abilities, class levels, skill caps, prereq/dependent ordering, bidirectional swap compatibility).
  - `evaluateClassLevelSwaps` validates class level swaps while guaranteeing Iconic Lv 1, `pinnedLevels`, milestone cap, all feat constraints, and every skill's final effective rank are preserved. Any feat pinned to a class bonus slot (`pool !== 'any'`) automatically remaps `pinLevel` and `pinSlotIndex` to follow its class milestone to the new level (leaving pins at unchanged levels untouched); if `maxLevel` falls below the new level, `maxLevel` is cleared and disclosed in the swap reason.
- **Persistence & Sharing:** Saved to localStorage (`tr-planner-config-v1`) and shareable via `?plan=<base64>` query parameter.
