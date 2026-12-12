import type {
  AbilityId,
  ClassId,
  ConfigValidation,
  DdoClassDef,
  DdoRaceDef,
  DdoSkillDef,
  LevelUpMilestone,
  RaceId,
  SkillId,
  TrPlannerConfig,
} from './types'

export const ABILITY_IDS: AbilityId[] = ['str', 'dex', 'con', 'int', 'wis', 'cha']

export const ABILITY_LABELS: Record<AbilityId, string> = {
  str: 'STR',
  dex: 'DEX',
  con: 'CON',
  int: 'INT',
  wis: 'WIS',
  cha: 'CHA',
}

export const LEVEL_UP_MILESTONES: LevelUpMilestone[] = [4, 8, 12, 16, 20]

export const STANDARD_FEAT_LEVELS = [1, 3, 6, 9, 12, 15, 18] as const

export const DDO_SKILLS: DdoSkillDef[] = [
  { id: 'balance', name: 'Balance', shortName: 'Bal', keyAbility: 'dex', trainedOnly: false, wikiSlug: 'Balance' },
  { id: 'bluff', name: 'Bluff', shortName: 'Bluff', keyAbility: 'cha', trainedOnly: false, wikiSlug: 'Bluff' },
  { id: 'concentration', name: 'Concentration', shortName: 'Conc', keyAbility: 'con', trainedOnly: false, wikiSlug: 'Concentration' },
  { id: 'diplomacy', name: 'Diplomacy', shortName: 'Diplo', keyAbility: 'cha', trainedOnly: false, wikiSlug: 'Diplomacy' },
  { id: 'disable_device', name: 'Disable Device', shortName: 'DD', keyAbility: 'int', trainedOnly: true, trapClassOnly: true, wikiSlug: 'Disable_Device' },
  { id: 'haggle', name: 'Haggle', shortName: 'Hag', keyAbility: 'cha', trainedOnly: false, wikiSlug: 'Haggle' },
  { id: 'heal', name: 'Heal', shortName: 'Heal', keyAbility: 'wis', trainedOnly: false, wikiSlug: 'Heal_(skill)' },
  { id: 'hide', name: 'Hide', shortName: 'Hide', keyAbility: 'dex', trainedOnly: false, wikiSlug: 'Hide' },
  { id: 'intimidate', name: 'Intimidate', shortName: 'Intim', keyAbility: 'cha', trainedOnly: false, wikiSlug: 'Intimidate' },
  { id: 'jump', name: 'Jump', shortName: 'Jump', keyAbility: 'str', trainedOnly: false, wikiSlug: 'Jump_(skill)' },
  { id: 'listen', name: 'Listen', shortName: 'Lstn', keyAbility: 'wis', trainedOnly: false, wikiSlug: 'Listen' },
  { id: 'move_silently', name: 'Move Silently', shortName: 'MS', keyAbility: 'dex', trainedOnly: false, wikiSlug: 'Move_Silently' },
  { id: 'open_lock', name: 'Open Lock', shortName: 'OL', keyAbility: 'dex', trainedOnly: true, trapClassOnly: true, wikiSlug: 'Open_Lock' },
  { id: 'perform', name: 'Perform', shortName: 'Perf', keyAbility: 'cha', trainedOnly: true, wikiSlug: 'Perform' },
  { id: 'repair', name: 'Repair', shortName: 'Rep', keyAbility: 'int', trainedOnly: false, wikiSlug: 'Repair_(skill)' },
  { id: 'search', name: 'Search', shortName: 'Srch', keyAbility: 'int', trainedOnly: false, wikiSlug: 'Search' },
  { id: 'spellcraft', name: 'Spellcraft', shortName: 'SC', keyAbility: 'int', trainedOnly: false, wikiSlug: 'Spellcraft' },
  { id: 'spot', name: 'Spot', shortName: 'Spot', keyAbility: 'wis', trainedOnly: false, wikiSlug: 'Spot' },
  { id: 'swim', name: 'Swim', shortName: 'Swim', keyAbility: 'str', trainedOnly: false, wikiSlug: 'Swim' },
  { id: 'tumble', name: 'Tumble', shortName: 'Tumb', keyAbility: 'dex', trainedOnly: true, wikiSlug: 'Tumble_(skill)' },
  { id: 'umd', name: 'Use Magic Device', shortName: 'UMD', keyAbility: 'cha', trainedOnly: true, wikiSlug: 'Use_Magic_Device' },
]

export const SKILL_MAP: Record<SkillId, DdoSkillDef> = Object.fromEntries(
  DDO_SKILLS.map((skill) => [skill.id, skill]),
) as Record<SkillId, DdoSkillDef>

const RANGER_AUTO_FEATS = [
  { classLevel: 1, featId: 'bow_strength' },
  { classLevel: 2, featId: 'twf' },
  { classLevel: 2, featId: 'rapid_shot' },
  { classLevel: 4, featId: 'precise_shot' },
  { classLevel: 6, featId: 'itwf' },
  { classLevel: 6, featId: 'manyshot' },
  { classLevel: 11, featId: 'gtwf' },
  { classLevel: 11, featId: 'ips' },
]

const RANGER_CLASS_SKILLS: SkillId[] = [
  'concentration',
  'heal',
  'hide',
  'jump',
  'listen',
  'move_silently',
  'search',
  'spot',
  'swim',
]

const ROGUE_CLASS_SKILLS: SkillId[] = [
  'balance',
  'bluff',
  'diplomacy',
  'disable_device',
  'haggle',
  'hide',
  'intimidate',
  'jump',
  'listen',
  'move_silently',
  'open_lock',
  'repair',
  'search',
  'spot',
  'swim',
  'tumble',
  'umd',
]

const BARD_CLASS_SKILLS: SkillId[] = [
  'balance',
  'bluff',
  'concentration',
  'diplomacy',
  'haggle',
  'hide',
  'jump',
  'listen',
  'move_silently',
  'perform',
  'spellcraft',
  'swim',
  'tumble',
  'umd',
]

const CLERIC_CLASS_SKILLS: SkillId[] = ['concentration', 'diplomacy', 'heal', 'spellcraft']

const DRUID_CLASS_SKILLS: SkillId[] = [
  'concentration',
  'diplomacy',
  'heal',
  'intimidate',
  'listen',
  'spellcraft',
  'spot',
  'swim',
]

const FIGHTER_CLASS_SKILLS: SkillId[] = ['intimidate', 'jump', 'repair', 'swim']

const MONK_CLASS_SKILLS: SkillId[] = [
  'balance',
  'concentration',
  'diplomacy',
  'hide',
  'jump',
  'listen',
  'move_silently',
  'spot',
  'swim',
  'tumble',
]

const PALADIN_CLASS_SKILLS: SkillId[] = ['concentration', 'diplomacy', 'heal', 'intimidate']

const SORCERER_CLASS_SKILLS: SkillId[] = ['bluff', 'concentration', 'spellcraft']

const WARLOCK_CLASS_SKILLS: SkillId[] = ['bluff', 'concentration', 'intimidate', 'jump', 'spellcraft', 'umd']

export const DDO_CLASSES: DdoClassDef[] = [
  {
    id: 'alchemist',
    name: 'Alchemist',
    shortName: 'Alc',
    baseClassId: 'alchemist',
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: ['balance', 'bluff', 'concentration', 'diplomacy', 'haggle', 'heal', 'search', 'spellcraft', 'spot', 'umd'],
    alignmentGroup: 'any',
    bonusFeatLevels: [4, 8, 12, 16, 20],
    bonusFeatPool: 'alchemist',
    color: '#26a69a',
  },
  {
    id: 'artificer',
    name: 'Artificer',
    shortName: 'Arti',
    baseClassId: 'artificer',
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: ['concentration', 'diplomacy', 'disable_device', 'haggle', 'open_lock', 'repair', 'search', 'spellcraft', 'spot', 'umd'],
    canTrainTrapSkills: true,
    alignmentGroup: 'any',
    bonusFeatLevels: [4, 8, 12, 16, 20],
    bonusFeatPool: 'artificer',
    autoGrantedFeats: [{ classLevel: 1, featId: 'rapid_reload' }],
    color: '#42a5f5',
  },
  {
    id: 'barbarian',
    name: 'Barbarian',
    shortName: 'Brb',
    baseClassId: 'barbarian',
    baseSkillPoints: 4,
    babRate: 1,
    classSkills: ['balance', 'bluff', 'intimidate', 'jump', 'listen', 'swim'],
    alignmentGroup: 'non_lawful',
    bonusFeatLevels: [],
    color: '#ef5350',
  },
  {
    id: 'bard',
    name: 'Bard',
    shortName: 'Brd',
    baseClassId: 'bard',
    baseSkillPoints: 6,
    babRate: 0.75,
    classSkills: BARD_CLASS_SKILLS,
    alignmentGroup: 'non_lawful',
    bonusFeatLevels: [],
    color: '#ab47bc',
  },
  {
    id: 'stormsinger',
    name: 'Stormsinger (Bard)',
    shortName: 'Stm',
    baseClassId: 'bard',
    isArchetype: true,
    baseSkillPoints: 6,
    babRate: 0.75,
    classSkills: BARD_CLASS_SKILLS,
    alignmentGroup: 'non_lawful',
    bonusFeatLevels: [],
    color: '#9c27b0',
  },
  {
    id: 'cleric',
    name: 'Cleric',
    shortName: 'Clr',
    baseClassId: 'cleric',
    baseSkillPoints: 2,
    babRate: 0.75,
    classSkills: CLERIC_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ffee58',
  },
  {
    id: 'dark_apostate',
    name: 'Dark Apostate (Cleric)',
    shortName: 'DAp',
    baseClassId: 'cleric',
    isArchetype: true,
    baseSkillPoints: 2,
    babRate: 0.75,
    classSkills: CLERIC_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#d4e157',
  },
  {
    id: 'druid',
    name: 'Druid',
    shortName: 'Drd',
    baseClassId: 'druid',
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: DRUID_CLASS_SKILLS,
    alignmentGroup: 'neutral',
    bonusFeatLevels: [],
    color: '#66bb6a',
  },
  {
    id: 'blightcaster',
    name: 'Blightcaster (Druid)',
    shortName: 'Blg',
    baseClassId: 'druid',
    isArchetype: true,
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: DRUID_CLASS_SKILLS,
    alignmentGroup: 'neutral',
    bonusFeatLevels: [],
    color: '#8bc34a',
  },
  {
    id: 'favored_soul',
    name: 'Favored Soul',
    shortName: 'FvS',
    baseClassId: 'favored_soul',
    baseSkillPoints: 2,
    babRate: 0.75,
    classSkills: ['concentration', 'diplomacy', 'heal', 'jump', 'spellcraft'],
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ffd54f',
  },
  {
    id: 'fighter',
    name: 'Fighter',
    shortName: 'Ftr',
    baseClassId: 'fighter',
    baseSkillPoints: 2,
    babRate: 1,
    classSkills: FIGHTER_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
    bonusFeatPool: 'fighter',
    color: '#ff7043',
  },
  {
    id: 'dragon_lord',
    name: 'Dragon Lord (Fighter)',
    shortName: 'DL',
    baseClassId: 'fighter',
    isArchetype: true,
    baseSkillPoints: 2,
    babRate: 1,
    classSkills: FIGHTER_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
    bonusFeatPool: 'fighter',
    color: '#ff5722',
  },
  {
    id: 'monk',
    name: 'Monk',
    shortName: 'Mnk',
    baseClassId: 'monk',
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: MONK_CLASS_SKILLS,
    alignmentGroup: 'lawful',
    bonusFeatLevels: [1, 2, 6],
    bonusFeatPool: 'monk',
    color: '#29b6f6',
  },
  {
    id: 'dragon_disciple',
    name: 'Dragon Disciple (Monk)',
    shortName: 'DDi',
    baseClassId: 'monk',
    isArchetype: true,
    baseSkillPoints: 4,
    babRate: 0.75,
    classSkills: MONK_CLASS_SKILLS,
    alignmentGroup: 'lawful',
    bonusFeatLevels: [1, 2, 6],
    bonusFeatPool: 'monk',
    color: '#03a9f4',
  },
  {
    id: 'paladin',
    name: 'Paladin',
    shortName: 'Pal',
    baseClassId: 'paladin',
    baseSkillPoints: 2,
    babRate: 1,
    classSkills: PALADIN_CLASS_SKILLS,
    alignmentGroup: 'lawful_good',
    bonusFeatLevels: [],
    color: '#ffa726',
  },
  {
    id: 'sacred_fist',
    name: 'Sacred Fist (Paladin)',
    shortName: 'SF',
    baseClassId: 'paladin',
    isArchetype: true,
    baseSkillPoints: 2,
    babRate: 1,
    classSkills: PALADIN_CLASS_SKILLS,
    alignmentGroup: 'lawful_good',
    bonusFeatLevels: [],
    color: '#ffb74d',
  },
  {
    id: 'ranger',
    name: 'Ranger',
    shortName: 'Rgr',
    baseClassId: 'ranger',
    baseSkillPoints: 6,
    babRate: 1,
    classSkills: RANGER_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    autoGrantedFeats: RANGER_AUTO_FEATS,
    color: '#4caf50',
  },
  {
    id: 'dark_hunter',
    name: 'Dark Hunter (Ranger)',
    shortName: 'DH',
    baseClassId: 'ranger',
    isArchetype: true,
    baseSkillPoints: 6,
    babRate: 1,
    classSkills: [...RANGER_CLASS_SKILLS, 'disable_device', 'open_lock'],
    canTrainTrapSkills: true,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    autoGrantedFeats: RANGER_AUTO_FEATS,
    color: '#2e7d32',
  },
  {
    id: 'rogue',
    name: 'Rogue',
    shortName: 'Rog',
    baseClassId: 'rogue',
    baseSkillPoints: 8,
    babRate: 0.75,
    classSkills: ROGUE_CLASS_SKILLS,
    canTrainTrapSkills: true,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ec407a',
  },
  {
    id: 'arcane_trickster',
    name: 'Arcane Trickster (Rogue)',
    shortName: 'AT',
    baseClassId: 'rogue',
    isArchetype: true,
    baseSkillPoints: 8,
    babRate: 0.75,
    classSkills: ROGUE_CLASS_SKILLS,
    canTrainTrapSkills: true,
    alignmentGroup: 'any',
    bonusFeatLevels: [6, 12, 18],
    bonusFeatPool: 'arcane_trickster',
    color: '#d81b60',
  },
  {
    id: 'sorcerer',
    name: 'Sorcerer',
    shortName: 'Sor',
    baseClassId: 'sorcerer',
    baseSkillPoints: 2,
    babRate: 0.5,
    classSkills: SORCERER_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ff8a65',
  },
  {
    id: 'wild_mage',
    name: 'Wild Mage (Sorcerer)',
    shortName: 'WM',
    baseClassId: 'sorcerer',
    isArchetype: true,
    baseSkillPoints: 2,
    babRate: 0.5,
    classSkills: SORCERER_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ff7043',
  },
  {
    id: 'warlock',
    name: 'Warlock',
    shortName: 'Wlk',
    baseClassId: 'warlock',
    baseSkillPoints: 2,
    babRate: 0.75,
    classSkills: WARLOCK_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#ba68c8',
  },
  {
    id: 'acolyte_of_the_skin',
    name: 'Acolyte of the Skin (Warlock)',
    shortName: 'AotS',
    baseClassId: 'warlock',
    isArchetype: true,
    baseSkillPoints: 2,
    babRate: 0.75,
    classSkills: WARLOCK_CLASS_SKILLS,
    alignmentGroup: 'any',
    bonusFeatLevels: [],
    color: '#8e24aa',
  },
  {
    id: 'wizard',
    name: 'Wizard',
    shortName: 'Wiz',
    baseClassId: 'wizard',
    baseSkillPoints: 2,
    babRate: 0.5,
    classSkills: ['concentration', 'repair', 'spellcraft'],
    alignmentGroup: 'any',
    bonusFeatLevels: [1, 5, 10, 15, 20],
    bonusFeatPool: 'wizard',
    color: '#7e57c2',
  },
]

export const CLASS_MAP: Record<ClassId, DdoClassDef> = Object.fromEntries(
  DDO_CLASSES.map((cls) => [cls.id, cls]),
) as Record<ClassId, DdoClassDef>

export const DDO_RACES: DdoRaceDef[] = [
  { id: 'dwarf', name: 'Dwarf' },
  { id: 'human', name: 'Human', extraSkillPointPerLevel: true, extraLevel1Feat: true },
  { id: 'elf', name: 'Elf' },
  { id: 'halfling', name: 'Halfling' },
  { id: 'warforged', name: 'Warforged' },
  { id: 'drow', name: 'Drow', intModNote: '+2 racial INT (include in Starting INT)' },
  { id: 'gnome', name: 'Gnome', intModNote: '+2 racial INT (include in Starting INT)' },
  { id: 'half_elf', name: 'Half-Elf' },
  { id: 'half_orc', name: 'Half-Orc', intModNote: '-2 racial INT (include in Starting INT)' },
  { id: 'dragonborn', name: 'Dragonborn' },
  { id: 'aasimar', name: 'Aasimar' },
  { id: 'tiefling', name: 'Tiefling' },
  { id: 'shifter', name: 'Shifter' },
  { id: 'tabaxi', name: 'Tabaxi' },
  { id: 'eladrin', name: 'Eladrin' },
  { id: 'pdk', name: 'Purple Dragon Knight (Iconic)', isIconic: true, extraSkillPointPerLevel: true, extraLevel1Feat: true, forcedLevel1ClassId: 'fighter' },
  { id: 'bladeforged', name: 'Bladeforged (Iconic)', isIconic: true, forcedLevel1ClassId: 'paladin' },
  { id: 'morninglord', name: 'Sun Elf / Morninglord (Iconic)', isIconic: true, forcedLevel1ClassId: 'cleric', intModNote: '+2 racial INT (include in Starting INT)' },
  { id: 'shadar_kai', name: 'Shadar-kai (Iconic)', isIconic: true, forcedLevel1ClassId: 'rogue' },
  { id: 'deep_gnome', name: 'Deep Gnome (Iconic)', isIconic: true, forcedLevel1ClassId: 'wizard', intModNote: '+2 racial INT (include in Starting INT)' },
  { id: 'aasimar_scourge', name: 'Scourge Aasimar (Iconic)', isIconic: true, forcedLevel1ClassId: 'ranger' },
  { id: 'tiefling_scoundrel', name: 'Tiefling Scoundrel (Iconic)', isIconic: true, forcedLevel1ClassId: 'bard' },
  { id: 'razorclaw_shifter', name: 'Razorclaw Shifter (Iconic)', isIconic: true, forcedLevel1ClassId: 'barbarian' },
  { id: 'tabaxi_trailblazer', name: 'Tabaxi Trailblazer (Iconic)', isIconic: true, forcedLevel1ClassId: 'monk' },
  { id: 'eladrin_chaosmancer', name: 'Eladrin Chaosmancer (Iconic)', isIconic: true, forcedLevel1ClassId: 'wild_mage' },
]

export const RACE_MAP: Record<RaceId, DdoRaceDef> = Object.fromEntries(
  DDO_RACES.map((race) => [race.id, race]),
) as Record<RaceId, DdoRaceDef>

/**
 * Returns the active ability tome bonus at `prevCharLevel` (the level BEFORE finishing the current level-up).
 * At character creation (level 1), tomes do NOT apply (returns 0).
 * At level L >= 2, the tome bonus unlocked at level L - 1 applies to skill points and feat prerequisites.
 */
export function getActiveTomeBonusForLevelUp(tome: number, charLevel: number): number {
  if (charLevel <= 1 || tome <= 0) return 0
  const prevLevel = charLevel - 1
  let unlocked = 2
  if (prevLevel >= 22) unlocked = 8
  else if (prevLevel >= 19) unlocked = 7
  else if (prevLevel >= 15) unlocked = 6
  else if (prevLevel >= 11) unlocked = 5
  else if (prevLevel >= 7) unlocked = 4
  else if (prevLevel >= 3) unlocked = 3
  return Math.min(tome, unlocked)
}

/**
 * Returns the active skill tome bonus (+0..+5) for feat skill prerequisites at `charLevel`.
 * At level 1 (character creation), tomes do not apply.
 */
export function getActiveSkillTomeBonus(skillTome: number, charLevel: number): number {
  if (charLevel <= 1 || skillTome <= 0) return 0
  return Math.min(5, getActiveTomeBonusForLevelUp(skillTome, charLevel))
}

/**
 * Returns effective ability score during the level-up screen at `charLevel` (1..20).
 * Includes base starting score, level-up ability increases at 4/8/12/16/20 (applied BEFORE skills/feats),
 * and the tome tier active from `charLevel - 1`.
 */
export function getAbilityScoreAtLevel(
  config: TrPlannerConfig,
  ability: AbilityId,
  charLevel: number,
): number {
  const base = config.startingAbilities[ability] ?? 10
  const tome = getActiveTomeBonusForLevelUp(config.abilityTomes[ability] ?? 0, charLevel)
  let levelUps = 0
  for (const milestone of LEVEL_UP_MILESTONES) {
    if (charLevel >= milestone && config.levelUpAbilities[milestone] === ability) {
      levelUps += 1
    }
  }
  return base + tome + levelUps
}

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2)
}

/**
 * Exact DDO skill points granted when taking `classId` at character level `charLevel` (1..20).
 */
export function getSkillPointsAtLevel(
  config: TrPlannerConfig,
  classId: ClassId,
  charLevel: number,
): number {
  const cls = CLASS_MAP[classId]
  const race = RACE_MAP[config.raceId]
  const intScore = getAbilityScoreAtLevel(config, 'int', charLevel)
  const intMod = getAbilityModifier(intScore)
  const raceBonus = race.extraSkillPointPerLevel ? 1 : 0
  const perLevel = Math.max(1, cls.baseSkillPoints + intMod) + raceBonus
  return charLevel === 1 ? perLevel * 4 : perLevel
}

/**
 * Exact DDO multiclass BAB formula: floor per class FIRST, then sum.
 */
export function getBabFromClassCounts(classCounts: Partial<Record<ClassId, number>>): number {
  let bab = 0
  for (const [id, count] of Object.entries(classCounts)) {
    if (!count || count <= 0) continue
    const cls = CLASS_MAP[id as ClassId]
    bab += Math.floor(count * cls.babRate)
  }
  return bab
}

export function isClassSkill(classId: ClassId, skillId: SkillId): boolean {
  return CLASS_MAP[classId].classSkills.includes(skillId)
}

export function isTrapCapableClass(classId: ClassId): boolean {
  return Boolean(CLASS_MAP[classId].canTrainTrapSkills)
}

/**
 * Returns max skill cap in HALF-RANKS at `charLevel` given the set of classes taken in levels 1..charLevel.
 */
export function getMaxHalfRanksAtLevel(
  skillId: SkillId,
  classesTakenSoFar: Set<ClassId>,
  charLevel: number,
): number {
  const skill = SKILL_MAP[skillId]
  if (skill.trapClassOnly) {
    let hasTrapClass = false
    for (const c of classesTakenSoFar) {
      if (isTrapCapableClass(c)) {
        hasTrapClass = true
        break
      }
    }
    if (!hasTrapClass) return 0
  }
  for (const c of classesTakenSoFar) {
    if (isClassSkill(c, skillId)) {
      return 2 * (charLevel + 3)
    }
  }
  return charLevel + 3
}

/**
 * Maximum effective whole ranks achievable at level 20 for a given class split.
 */
export function getMaxEffectiveRankForSplit(skillId: SkillId, classIds: ClassId[]): number {
  const set = new Set<ClassId>(classIds)
  return Math.floor(getMaxHalfRanksAtLevel(skillId, set, 20) / 2)
}

export function validateConfig(config: TrPlannerConfig): ConfigValidation {
  const errors: string[] = []
  const warnings: string[] = []

  const activeSplit = config.classSplit.filter((e) => e.levels > 0)
  const totalLevels = activeSplit.reduce((sum, e) => sum + e.levels, 0)

  if (activeSplit.length === 0) {
    errors.push('Select at least one class.')
  }
  if (activeSplit.length > 3) {
    errors.push('DDO allows at most 3 classes per character.')
  }
  if (totalLevels !== 20) {
    errors.push(`Class levels must total 20 (currently ${totalLevels}).`)
  }

  const baseClassSeen = new Set<ClassId>()
  for (const entry of activeSplit) {
    const cls = CLASS_MAP[entry.classId]
    if (baseClassSeen.has(cls.baseClassId)) {
      errors.push(`Cannot multiclass ${cls.name} with another variant of the same base class.`)
    }
    baseClassSeen.add(cls.baseClassId)
  }

  // Alignment checks
  const groups = new Set(activeSplit.map((e) => CLASS_MAP[e.classId].alignmentGroup))
  const hasLawful = groups.has('lawful_good') || groups.has('lawful')
  const hasNonLawful = groups.has('non_lawful')
  const hasLawfulGood = groups.has('lawful_good')
  const hasNeutral = groups.has('neutral')
  if (hasLawful && hasNonLawful) {
    warnings.push('Alignment conflict: Lawful classes (Paladin/Monk) cannot be combined with Non-Lawful classes (Barbarian/Bard).')
  }
  if (hasLawfulGood && hasNeutral) {
    warnings.push('Alignment conflict: Paladin (Lawful Good) cannot be combined with Druid/Blightcaster (requires Neutral).')
  }

  // Iconic forced Level 1 check
  const race = RACE_MAP[config.raceId]
  if (race.forcedLevel1ClassId) {
    const forced = race.forcedLevel1ClassId
    const hasForced = activeSplit.some((e) => e.classId === forced)
    if (!hasForced) {
      errors.push(`${race.name} must include at least 1 level of ${CLASS_MAP[forced].name} (forced at Level 1).`)
    }
    if (config.pinnedLevels[1] && config.pinnedLevels[1] !== forced) {
      errors.push(`${race.name} forces Level 1 to be ${CLASS_MAP[forced].name}.`)
    }
  }

  // Pinned level counts check
  const splitMap = new Map<ClassId, number>(activeSplit.map((e) => [e.classId, e.levels]))
  const pinCounts = new Map<ClassId, number>()
  for (const [lvStr, clsId] of Object.entries(config.pinnedLevels)) {
    if (!clsId || !Object.prototype.hasOwnProperty.call(CLASS_MAP, clsId)) continue
    const lv = Number(lvStr)
    if (!Number.isInteger(lv) || lv < 1 || lv > 20) continue
    if (!splitMap.has(clsId)) {
      errors.push(`Pinned Level ${lv} (${CLASS_MAP[clsId].name}) is not in the class split.`)
    }
    pinCounts.set(clsId, (pinCounts.get(clsId) ?? 0) + 1)
  }
  for (const [clsId, count] of pinCounts) {
    const allowed = splitMap.get(clsId) ?? 0
    if (count > allowed) {
      errors.push(`Pinned ${count} levels of ${CLASS_MAP[clsId].name}, but split only has ${allowed}.`)
    }
  }

  // Trap skill warning
  const hasTrapClass = activeSplit.some((e) => isTrapCapableClass(e.classId))
  for (const item of config.skillPriorities) {
    if (SKILL_MAP[item.skillId].trapClassOnly && !hasTrapClass) {
      warnings.push(`${SKILL_MAP[item.skillId].name} requires at least 1 level of Rogue, Artificer, or Dark Hunter.`)
    }
  }

  // Milestone validation
  if (config.milestone) {
    const allowed = splitMap.get(config.milestone.classId) ?? 0
    if (config.milestone.classLevel > allowed) {
      errors.push(
        `Milestone ${CLASS_MAP[config.milestone.classId].name} ${config.milestone.classLevel} exceeds split (${allowed}).`,
      )
    }
    if (
      config.milestone.maxCharacterLevel !== undefined &&
      config.milestone.maxCharacterLevel < config.milestone.classLevel
    ) {
      errors.push('Milestone max character level cannot be lower than the target class level.')
    }
  }

  return { errors, warnings }
}
