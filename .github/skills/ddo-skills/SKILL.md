---
name: ddo-skills
description: DDO Heroic 1-20 skill point formulas, non-retroactive ability tome timing, class vs cross-class costs and half-rank caps, trap-skill locks, and skill tome progression.
---

# DDO Skill Points & Rank Mechanics

Key source files:
- `src/domains/trPlanner/ddoData.ts`
- `src/domains/trPlanner/skillSolver.ts`
- `public/skill-icons/*.png`

## Skill Points Per Level

- **Level 1 (Character Creation):** `4 × (Math.max(1, baseSkillPoints + intMod) + raceBonus)`
  - Ability tomes do **not** apply at Level 1 creation (active INT tome for skill points at L1 is `0`).
  - Human and Purple Dragon Knight grant `raceBonus = 1` (+4 skill points at L1).
- **Levels 2–20:** `Math.max(1, baseSkillPoints + intMod) + raceBonus`
- **Minimum:** `Math.max(1, baseSkillPoints + intMod)` before adding `raceBonus` (so even negative INT modifiers grant at least 1 base point per level).
- **No Banking:** Unspent skill points cannot be carried over to later levels.

## Tome & Level-Up Stat Timing for Skill Points

- **Ability Tome Schedule (+0 to +8):**
  - In-game unlock ML (`getActiveTomeBonusAtLevel`, used for displayed character-sheet stats & feat prerequisites): `+1/+2` at L1, `+3` at L3, `+4` at L7, `+5` at L11, `+6` at L15, `+7` at L19, `+8` at L22.
  - Because skill points are **not retroactive** and tomes do not apply at Level 1 character creation, `getActiveTomeBonusForLevelUp` returns `0` at L1 and the same-level U37.1 tome tier at L2+ (applied before skill points):
    - `+0` at L1, `+2` at L2, `+3` at L3, `+4` at L7, `+5` at L11, `+6` at L15, `+7` at L19.
- **Level-Up Ability Increases (L4, L8, L12, L16, L20):** Applied **before** skill point calculation on that same level.

## Class vs Cross-Class Costs & Half-Rank Caps

- Internal representation uses **half-ranks** (`1 rank = 2 half-ranks`) to avoid floating-point rounding errors.
- **Point Cost at Level `L`:**
  - `1 pt = 2 half-ranks` (1.0 rank) if the skill is a class skill of the class taken at level `L`.
  - `1 pt = 1 half-rank` (0.5 rank) if cross-class at level `L`.
  - `0` (cannot invest) for **trap skills** (`disable_device`, `open_lock`) until at least one trap-capable class (`rogue`, `arcane_trickster`, `artificer`, `dark_hunter`) has been taken in levels `1..L`.
- **Rank Cap at Level `L`:**
  - If **any** class taken in `1..L` has the skill as a class skill: `2 × (L + 3)` half-ranks (`L + 3` ranks; max `23` at L20).
  - Otherwise (always cross-class so far): `L + 3` half-ranks (`(L + 3) / 2` ranks; effective integer rank `Math.floor(halfRanks / 2)`, max `11` at L20).
- **Skill Tomes:** Apply using `getActiveSkillTomeBonus` (`0` at L1 creation, same-level U37.1 tier at L2+, capped at `+5`) for feat skill-rank prerequisites, separate from invested ranks.
- **Tumble Natural-Rank Breakpoints:**
  - `1` natural rank: unlocks tumbling (trained-only skill).
  - `10` natural ranks: grants `+1` Tumble charge (must be physically trained during heroic leveling; items/enhancements/spells do not count).
  - `20` natural ranks: grants `+2` Tumble charges (requires Tumble to be a class skill in at least one class in the split; cross-class max is 11).

## Local Assets

- All 21 official DDO skill icons live in `public/skill-icons/{skillId}.png`.
