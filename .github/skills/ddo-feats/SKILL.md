---
name: ddo-feats
description: DDO Heroic 1-20 feat slots, class bonus feat pools, auto-granted feats, prerequisite chains, skill-gated feats, race gates, anti-requisites, and Active Past Life feats.
---

# DDO Heroic Feats & Prerequisites

Key source files:
- `src/domains/trPlanner/featData.ts`
- `src/domains/trPlanner/featSolver.ts`
- `public/feat-icons/*.png`
- `scripts/download-feat-icons.ts`

## Heroic Feat Slot Schedule

- **General Feats:** Character Levels `1, 3, 6, 9, 12, 15, 18` (`pool: 'any'`).
- **Race Bonus Feat:** Human and Purple Dragon Knight gain +1 general feat at Character Level `1`.
- **Class Bonus Feat Levels & Pools (by class level):**
  - Fighter / Dragon Lord (`fighter`): `[1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]`
  - Wizard (`wizard`): `[1, 5, 10, 15, 20]`
  - Artificer / Alchemist (`artificer` / `alchemist`): `[4, 8, 12, 16, 20]`
  - Monk / Dragon Disciple (`monk`): `[1, 2, 6]`
  - Arcane Trickster (`arcane_trickster`): `[6, 12, 18]`
- **Auto-Granted Feats:** Class-granted feats (e.g. Ranger / Dark Hunter combat style feats, Artificer Rapid Reload) satisfy prerequisites at `<= dependentLevel` without consuming a selectable feat slot.

## Prerequisites & Ordering

- **Ability Score Prerequisites:** Use base + active ability tome (in-game U37.1 schedule: `+2` at L1+, `+3` at L3+, `+4` at L7+, `+5` at L11+, `+6` at L15+, `+7` at L19+, `+8` at L22+) + level-up increases (`4/8/12/16/20`).
- **BAB Prerequisites:** Checked against cumulative multiclass BAB at the slot's character level (e.g. `Improved Critical` BAB +8, `Shield Deflection` BAB +8, `Greater Two Handed Fighting` BAB +11, `Greater Shield Mastery` BAB +13).
- **Transitive Prerequisite Chains:** A prerequisite feat must be taken in an earlier slot (`slotOrder = level * 10 + slotIndex`) than any feat depending on it (`getPrerequisiteChain` returns ancestors root-first).
- **Skill-Gated Feats:** Single Weapon Fighting (`Balance 2`), Improved SWF (`BAB +6, Balance 4`), and Greater SWF (`BAB +11, Balance 7`) emit level-specific `SkillFloor` constraints into the skill allocator.
- **Active Past Life Feats:** All 15 active past life feats require `Character Lv 3+` (`minCharacterLevel: 3`) and 1 Past Life of the corresponding class.

## Race Gates & Anti-Requisites (Mutual Exclusions)

- **Combat Styles:** `Two Handed Fighting`, `Two Weapon Fighting`, and `Single Weapon Fighting` lines are mutually exclusive (`mutuallyExclusiveGroup: 'combat_style'` on base feats; `antiPrereqs` on chain feats; surfaced as a UI warning in `FeatPlannerPanel.tsx`).
- **Dragonmarks:** All 9 Least Dragonmarks are race-gated (`allowedRaces`) and mutually exclusive (`mutuallyExclusiveGroup: 'dragonmark'`, max 1 per character).
- **Warforged Body Feats:** `Adamantine Body` and `Mithral Body` require `allowedRaces: ['warforged', 'bladeforged']` and are mutually exclusive (`mutuallyExclusiveGroup: 'warforged_body'`).
- **Construct Essence:** `Construct Essence` (Artificer 3) and `Improved Construct Essence` (Artificer 12) have `excludedRaces: ['warforged', 'bladeforged']` (already Living Constructs).

## Local Assets

- Official feat icons live in `public/feat-icons/{featId}.png` (fetched via `scripts/download-feat-icons.ts`), with category RPG-glyph fallback (`react-icons/gi`) in `TrPlannerIcons.tsx`.

## Epic, Epic Destiny & Legendary Feats (Lv 21–36)

- **Epic Feat slots (6):** Lv `21, 24, 27, 30, 33, 36` (`pool: 'epic_general'`). Accept any Heroic or Epic feat whose prerequisites are met (including the Lv 30+ `Legendary ...` upgrade feats: `Legendary Martial Arts`, `Legendary Sneak Attack`, `Legendary Spell Focus`, `Legendary Strength of Arms`, `Legendary Trick Shot`).
- **Epic Destiny Feat slots (5):** Lv `22, 25, 28, 31, 34` (`pool: 'epic_destiny'`). Accept Epic Destiny feats (plus `Toughness`).
- **Legendary Feat slot (1):** Lv `30` (`pool: 'legendary'`), granted alongside the Lv 30 Epic Feat slot. Only accepts `Scion of ...` feats.
- **Epic BAB:** `+1` at Lv `21, 23, 25, 27, 29` (+5 max); `+0` at Legendary Lv `31–36`.
- **Ability increases & tomes:** `+1` at Lv `24, 28, 32, 36`. Ability tomes follow the in-game U37.1 schedule (`+2` at Lv 1+, `+3` at Lv 3+, `+4` at Lv 7+, `+5` at Lv 11+, `+6` at Lv 15+, `+7` at Lv 19+, `+8` at Lv 22+) for displayed stats and feat prerequisites (while skill points ignore tomes at Lv 1 creation and use the same-level U37.1 tier at Lv 2+).
- **Anti-requisites & OR-prereqs:** Some Epic/Destiny feats enforce `antiPrereqFeatIds` (e.g. `Two Weapon Specialty` cannot be taken with `Two Weapon Fighting`) or `prereqAnyFeats` / `prereqOrRaces` (e.g. `Scion of the Feywild` or `Elven` / `Construct Exemplar`).
- **Catalog:** `src/domains/trPlanner/epicFeatData.ts` (`DDO_EPIC_FEATS`, `DDO_EPIC_DESTINY_FEATS`, `DDO_LEGENDARY_FEATS`), merged into `DDO_ALL_FEATS` in `src/domains/trPlanner/featData.ts`.
