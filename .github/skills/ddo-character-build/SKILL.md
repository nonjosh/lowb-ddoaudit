---
name: ddo-character-build
description: DDO Heroic 1-20 character build rules including races, Iconics, class/archetype splits, alignment compatibility, multiclass floor-first BAB, and ability score progression.
---

# DDO Character Build & Multiclass Rules

Key source files:
- `src/domains/trPlanner/types.ts`
- `src/domains/trPlanner/ddoData.ts`
- `public/class-icons/*.png`

## Races & Iconics

- **Standard Races:** Dwarf, Human, Elf, Wood Elf, Halfling, Warforged, Drow, Gnome, Half-Elf, Half-Orc, Dragonborn, Aasimar, Tiefling, Shifter, Tabaxi, Eladrin, Dhampir, Duergar.
  - Human grants `+1` skill point per level (`+4` at L1) and `+1` bonus feat at L1.
  - Every race in `DDO_RACES` carries its innate DDO Wiki ability score modifiers (`abilityModifiers`, plus `abilityModNote` for Eladrin seasonal `+1`), displayed in the race dropdown and as chips beside the selector (informational; players include racial modifiers in Starting Base scores).
- **Iconic Races:** Force a specific class at Character Level 1 (`forcedLevel1ClassId`):
  - Purple Dragon Knight (Fighter; also `+1` skill pt/lv and `+1` L1 feat), Bladeforged (Paladin), Morninglord (Cleric), Shadar-kai (Rogue), Deep Gnome (Wizard), Aasimar Scourge (Ranger), Tiefling Scoundrel (Bard), Razorclaw Shifter (Barbarian), Tabaxi Trailblazer (Monk), Eladrin Chaosmancer (Wild Mage / Sorcerer), Dhampir Dark Bargainer (Warlock), Duergar Mindcleaver (Fighter).

## Classes, Archetypes & Alignment Rules

- **Multiclass Cap:** Maximum **3** distinct classes per character, summing to **20** heroic levels.
- **Archetype Mutual Exclusion:** A base class and its archetype share `baseClassId` and cannot both be taken on the same character (e.g., Paladin + Sacred Fist, Fighter + Dragon Lord, Ranger + Dark Hunter, Rogue + Arcane Trickster, Bard + Stormsinger, Cleric + Dark Apostate, Druid + Blightcaster, Monk + Dragon Disciple, Sorcerer + Wild Mage, Warlock + Acolyte of the Skin).
- **Alignment Compatibility Groups:**
  - `lawful_good`: Paladin, Sacred Fist
  - `lawful`: Monk, Dragon Disciple
  - `non_lawful`: Barbarian, Bard, Stormsinger
  - `neutral`: Druid, Blightcaster
  - `any`: all other classes
  - `lawful_good` / `lawful` cannot be combined with `non_lawful`; `lawful_good` cannot be combined with `neutral` (Druid requires a neutral component; Paladin requires Lawful Good).

## Multiclass BAB Progression

- **Rates:**
  - `1.0` (Full): Barbarian, Fighter, Dragon Lord, Paladin, Sacred Fist, Ranger, Dark Hunter.
  - `0.75` (3/4): Alchemist, Artificer, Bard, Stormsinger, Cleric, Dark Apostate, Druid, Blightcaster, Favored Soul, Monk, Dragon Disciple, Rogue, Arcane Trickster, Warlock, Acolyte of the Skin.
  - `0.5` (1/2): Sorcerer, Wild Mage, Wizard.
- **Formula:** Floor each class **individually first**, then sum:
  `BAB = sum_c Math.floor(classLevels[c] * babRate[c])`.

## Ability Score Progression

- At Character Level `L`: `startingAbility + activeTomeAt(L) + count(levelUpMilestones <= L matching ability)`.
- **Level-Up Milestones:** Character Levels `4, 8, 12, 16, 20` (+1 to chosen ability each, applied before skills and feats at that level).
- **Ability Tome Schedule:** `+1/+2` at L1, `+3` at L3, `+4` at L7, `+5` at L11, `+6` at L15, `+7` at L19, `+8` at L22. In `ddoData.ts`, `getAbilityScoreAtLevel` uses the in-game U37.1 schedule (`+2` at L1+) for displayed stats and feat prerequisites, while `getActiveTomeBonusForLevelUp` returns `0` at L1 creation and the same-level U37.1 tier at L2+ for skill points.

## Local Assets

- Class icons are served from `public/class-icons/{baseClassId with hyphens}.png`.
