import type {
  AbilityId,
  ClassId,
  ConfigValidation,
  DdoClassDef,
  DdoRaceDef,
  DdoSkillDef,
  EpicLevelUpMilestone,
  LevelUpAbilityPlan,
  LevelUpMilestone,
  RaceId,
  SkillId,
  TrPlannerConfig,
  TumbleTargetRank,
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
export const EPIC_LEVEL_UP_MILESTONES: EpicLevelUpMilestone[] = [24, 28, 32, 36]

export const STANDARD_FEAT_LEVELS = [1, 3, 6, 9, 12, 15, 18] as const
export const EPIC_FEAT_LEVELS = [21, 24, 27, 30, 33, 36] as const
export const EPIC_DESTINY_FEAT_LEVELS = [22, 25, 28, 31, 34] as const
export const LEGENDARY_FEAT_LEVELS = [30] as const
export const EPIC_TIMELINE_LEVELS = [
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
] as const

export const TUMBLE_RANK_OPTIONS: readonly TumbleTargetRank[] = [1, 10, 20]

export const DEFAULT_STARTING_ABILITIES: Record<AbilityId, number> = {
  str: 14,
  dex: 12,
  con: 16,
  int: 12,
  wis: 8,
  cha: 12,
}

export const DEFAULT_ABILITY_TOMES: Record<AbilityId, number> = {
  str: 8,
  dex: 8,
  con: 8,
  int: 8,
  wis: 8,
  cha: 8,
}

export function makeUniformLevelUps(ability: AbilityId): LevelUpAbilityPlan {
  return {
    4: ability,
    8: ability,
    12: ability,
    16: ability,
    20: ability,
    24: ability,
    28: ability,
    32: ability,
    36: ability,
  }
}

export const DEFAULT_TR_PLANNER_CONFIG: TrPlannerConfig = {
  raceId: 'dwarf',
  startingAbilities: { ...DEFAULT_STARTING_ABILITIES, int: 12 },
  abilityTomes: { ...DEFAULT_ABILITY_TOMES, int: 8 },
  levelUpAbilities: makeUniformLevelUps('con'),
  classSplit: [
    { classId: 'artificer', levels: 15 },
    { classId: 'paladin', levels: 4 },
    { classId: 'wizard', levels: 1 },
  ],
  skillPriorities: [
    { skillId: 'tumble', targetRank: 1 },
    { skillId: 'intimidate', targetRank: 'max' },
    { skillId: 'search', targetRank: 'max' },
    { skillId: 'disable_device', targetRank: 'max' },
    { skillId: 'jump', targetRank: 'max' },
    { skillId: 'umd', targetRank: 'max' },
    { skillId: 'open_lock', targetRank: 'max' },
  ],
  pinnedLevels: {},
  includeEpicLevels: true,
  requiredFeats: [],
  customFeats: [],
}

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
  { id: 'dwarf', name: 'Dwarf', abilityModifiers: { con: 2, cha: -2 } },
  { id: 'human', name: 'Human', extraSkillPointPerLevel: true, extraLevel1Feat: true },
  { id: 'elf', name: 'Elf', abilityModifiers: { dex: 2, con: -2 } },
  { id: 'wood_elf', name: 'Wood Elf', abilityModifiers: { dex: 2, int: -2 } },
  { id: 'halfling', name: 'Halfling', abilityModifiers: { dex: 2, str: -2 } },
  { id: 'warforged', name: 'Warforged', abilityModifiers: { con: 2, wis: -2, cha: -2 } },
  { id: 'drow', name: 'Drow', abilityModifiers: { dex: 2, int: 2, cha: 2, con: -2 } },
  { id: 'gnome', name: 'Gnome', abilityModifiers: { int: 2, str: -2 } },
  { id: 'half_elf', name: 'Half-Elf' },
  { id: 'half_orc', name: 'Half-Orc', abilityModifiers: { str: 2, int: -2, cha: -2 } },
  { id: 'dragonborn', name: 'Dragonborn', abilityModifiers: { str: 2, cha: 2, dex: -2 } },
  { id: 'aasimar', name: 'Aasimar', abilityModifiers: { wis: 2 } },
  { id: 'tiefling', name: 'Tiefling', abilityModifiers: { cha: 2 } },
  { id: 'shifter', name: 'Shifter', abilityModifiers: { dex: 2, int: -2 } },
  { id: 'tabaxi', name: 'Tabaxi', abilityModifiers: { dex: 2 } },
  { id: 'eladrin', name: 'Eladrin', abilityModifiers: { dex: 2 }, abilityModNote: '+1 seasonal STR/INT/WIS/CHA' },
  { id: 'dhampir', name: 'Dhampir', abilityModifiers: { str: 2 } },
  { id: 'duergar', name: 'Duergar', abilityModifiers: { str: 1, con: 1 } },
  { id: 'pdk', name: 'Purple Dragon Knight (Iconic)', isIconic: true, extraSkillPointPerLevel: true, extraLevel1Feat: true, forcedLevel1ClassId: 'fighter' },
  { id: 'bladeforged', name: 'Bladeforged (Iconic)', isIconic: true, forcedLevel1ClassId: 'paladin', abilityModifiers: { con: 2, dex: -2, wis: -2 } },
  { id: 'morninglord', name: 'Sun Elf / Morninglord (Iconic)', isIconic: true, forcedLevel1ClassId: 'cleric', abilityModifiers: { int: 2, con: -2 } },
  { id: 'shadar_kai', name: 'Shadar-kai (Iconic)', isIconic: true, forcedLevel1ClassId: 'rogue', abilityModifiers: { dex: 2, cha: -2 } },
  { id: 'deep_gnome', name: 'Deep Gnome (Iconic)', isIconic: true, forcedLevel1ClassId: 'wizard', abilityModifiers: { int: 2, wis: 2, str: -2, cha: -2 } },
  { id: 'aasimar_scourge', name: 'Scourge Aasimar (Iconic)', isIconic: true, forcedLevel1ClassId: 'ranger', abilityModifiers: { wis: 2 } },
  { id: 'tiefling_scoundrel', name: 'Tiefling Scoundrel (Iconic)', isIconic: true, forcedLevel1ClassId: 'bard', abilityModifiers: { cha: 2 } },
  { id: 'razorclaw_shifter', name: 'Razorclaw Shifter (Iconic)', isIconic: true, forcedLevel1ClassId: 'barbarian', abilityModifiers: { str: 2, int: -2 } },
  { id: 'tabaxi_trailblazer', name: 'Tabaxi Trailblazer (Iconic)', isIconic: true, forcedLevel1ClassId: 'monk', abilityModifiers: { dex: 2 } },
  { id: 'eladrin_chaosmancer', name: 'Eladrin Chaosmancer (Iconic)', isIconic: true, forcedLevel1ClassId: 'wild_mage', abilityModifiers: { cha: 2 }, abilityModNote: '+1 seasonal STR/INT/WIS/CHA' },
  { id: 'dhampir_dark_bargainer', name: 'Dhampir Dark Bargainer (Iconic)', isIconic: true, forcedLevel1ClassId: 'warlock', abilityModifiers: { cha: 1, int: 1 } },
  { id: 'duergar_mindcleaver', name: 'Duergar Mindcleaver (Iconic)', isIconic: true, forcedLevel1ClassId: 'fighter', abilityModifiers: { str: 1, int: 1 } },
]

export const RACE_MAP: Record<RaceId, DdoRaceDef> = Object.fromEntries(
  DDO_RACES.map((race) => [race.id, race]),
) as Record<RaceId, DdoRaceDef>

/**
 * Returns the active inherent ability tome bonus at `charLevel` (in-game U37.1 schedule):
 * +1/+2 at Lv 1+, +3 at Lv 3+, +4 at Lv 7+, +5 at Lv 11+, +6 at Lv 15+, +7 at Lv 19+, +8 at Lv 22+.
 * Used for displayed character-sheet ability scores and feat prerequisites.
 */
export function getActiveTomeBonusAtLevel(tome: number, charLevel: number): number {
  if (charLevel < 1 || tome <= 0) return 0
  let unlocked = 2
  if (charLevel >= 22) unlocked = 8
  else if (charLevel >= 19) unlocked = 7
  else if (charLevel >= 15) unlocked = 6
  else if (charLevel >= 11) unlocked = 5
  else if (charLevel >= 7) unlocked = 4
  else if (charLevel >= 3) unlocked = 3
  return Math.min(tome, unlocked)
}

/**
 * Returns the active inherent ability tome bonus during the level-up screen for skill points.
 * At Lv 1 (character creation), tomes do not apply (`0`).
 * At Lv `L >= 2`, the U37.1 tome tier active at level `L` applies before skill points
 * (`+2`@Lv2, `+3`@Lv3, `+4`@Lv7, `+5`@Lv11, `+6`@Lv15, `+7`@Lv19).
 */
export function getActiveTomeBonusForLevelUp(tome: number, charLevel: number): number {
  if (charLevel <= 1 || tome <= 0) return 0
  return getActiveTomeBonusAtLevel(tome, charLevel)
}

/**
 * Returns the active skill tome bonus (+0..+5) for feat skill prerequisites at `charLevel`.
 * At Lv 1 (character creation), tomes do not apply (`0`).
 * At Lv `L >= 2`, the same-level U37.1 tome tier applies, capped at `+5`.
 */
export function getActiveSkillTomeBonus(skillTome: number, charLevel: number): number {
  if (charLevel <= 1 || skillTome <= 0) return 0
  return Math.min(5, getActiveTomeBonusForLevelUp(skillTome, charLevel))
}

/**
 * Epic BAB bonus granted at odd Epic levels (21, 23, 25, 27, 29 -> +1 each, max +5; +0 at Legendary 31-36).
 */
export function getEpicBabBonus(charLevel: number): number {
  if (charLevel <= 20) return 0
  return Math.min(5, Math.floor((charLevel - 19) / 2))
}

/**
 * Returns effective in-game ability score at `charLevel` (1..36) for display and feat prerequisites.
 * Includes base starting score, level-up ability increases at 4/8/12/16/20 (and 24/28/32/36),
 * and the in-game tome tier active at `charLevel` (+2 at Lv 1, +3 at Lv 3, ..., +8 at Lv 22).
 */
export function getAbilityScoreAtLevel(
  config: TrPlannerConfig,
  ability: AbilityId,
  charLevel: number,
): number {
  const base = config.startingAbilities[ability] ?? 10
  const tome = getActiveTomeBonusAtLevel(config.abilityTomes[ability] ?? 0, charLevel)
  let levelUps = 0
  for (const milestone of LEVEL_UP_MILESTONES) {
    if (charLevel >= milestone && config.levelUpAbilities[milestone] === ability) {
      levelUps += 1
    }
  }
  if (charLevel > 20) {
    for (const milestone of EPIC_LEVEL_UP_MILESTONES) {
      const picked = config.levelUpAbilities[milestone] ?? config.levelUpAbilities[20]
      if (charLevel >= milestone && picked === ability) {
        levelUps += 1
      }
    }
  }
  return base + tome + levelUps
}

function getIntScoreForSkillPointsAtLevel(config: TrPlannerConfig, charLevel: number): number {
  const base = config.startingAbilities.int ?? 10
  const tome = getActiveTomeBonusForLevelUp(config.abilityTomes.int ?? 0, charLevel)
  let levelUps = 0
  for (const milestone of LEVEL_UP_MILESTONES) {
    if (charLevel >= milestone && config.levelUpAbilities[milestone] === 'int') {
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
  const intScore = getIntScoreForSkillPointsAtLevel(config, charLevel)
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

  // Current Progress (Mid-TR Resume) validation
  if (config.currentProgress) {
    const cp = config.currentProgress
    if (!Number.isInteger(cp.currentLevel) || cp.currentLevel < 1 || cp.currentLevel > 19) {
      errors.push('Current progress level must be between 1 and 19.')
    } else {
      let takenSum = 0
      const seenAtCurrent = new Set<ClassId>()
      for (const [clsKey, cnt] of Object.entries(cp.takenClassLevels)) {
        const clsId = clsKey as ClassId
        if (!Object.prototype.hasOwnProperty.call(CLASS_MAP, clsId)) continue
        const n = cnt ?? 0
        if (n < 0 || !Number.isInteger(n)) {
          errors.push(`Invalid taken level count for ${CLASS_MAP[clsId].name}.`)
          continue
        }
        if (n > 0) {
          seenAtCurrent.add(clsId)
          const allowed = splitMap.get(clsId) ?? 0
          if (n > allowed) {
            errors.push(
              `Current progress has ${n} ${CLASS_MAP[clsId].name} levels, exceeding split (${allowed}).`,
            )
          }
        }
        takenSum += n
      }
      if (takenSum !== cp.currentLevel) {
        errors.push(
          `Current progress class levels sum to ${takenSum}, but current level is ${cp.currentLevel}.`,
        )
      }
      if (race.forcedLevel1ClassId && (cp.takenClassLevels[race.forcedLevel1ClassId] ?? 0) < 1) {
        errors.push(
          `${race.name} requires at least 1 taken level of ${CLASS_MAP[race.forcedLevel1ClassId].name}.`,
        )
      }
      for (const [sidKey, half] of Object.entries(cp.currentSkillHalfRanks)) {
        const sid = sidKey as SkillId
        if (!Object.prototype.hasOwnProperty.call(SKILL_MAP, sid)) continue
        const h = half ?? 0
        const maxH = getMaxHalfRanksAtLevel(sid, seenAtCurrent, cp.currentLevel)
        if (h < 0 || h > maxH) {
          errors.push(
            `${SKILL_MAP[sid].name} current rank (${h / 2}) exceeds Lv ${cp.currentLevel} cap (${maxH / 2}).`,
          )
        }
      }
    }
  }

  return { errors, warnings }
}

/**
 * Builds a deterministic class sequence prefix of length `currentProgress.currentLevel`
 * matching `takenClassLevels` (honoring Iconic forced Level 1 first if applicable).
 */
export function buildLockedPrefixFromProgress(config: TrPlannerConfig): ClassId[] {
  const cp = config.currentProgress
  if (!cp || cp.currentLevel <= 0) return []

  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId

  if (Array.isArray(cp.takenClassSequence) && cp.takenClassSequence.length === cp.currentLevel) {
    const seqCounts = new Map<ClassId, number>()
    let validSeq = true
    for (const clsId of cp.takenClassSequence) {
      if (!Object.prototype.hasOwnProperty.call(CLASS_MAP, clsId)) {
        validSeq = false
        break
      }
      seqCounts.set(clsId, (seqCounts.get(clsId) ?? 0) + 1)
    }
    if (validSeq && (!forcedL1 || cp.takenClassSequence[0] === forcedL1)) {
      let countsMatch = true
      for (const [k, v] of Object.entries(cp.takenClassLevels)) {
        const clsId = k as ClassId
        if ((v ?? 0) > 0 && seqCounts.get(clsId) !== v) {
          countsMatch = false
          break
        }
      }
      if (countsMatch) {
        for (const [clsId, cnt] of seqCounts) {
          if ((cp.takenClassLevels[clsId] ?? 0) !== cnt) {
            countsMatch = false
            break
          }
        }
      }
      if (countsMatch) {
        return cp.takenClassSequence.slice()
      }
    }
  }

  const remaining = new Map<ClassId, number>()
  for (const [k, v] of Object.entries(cp.takenClassLevels)) {
    const clsId = k as ClassId
    if (Object.prototype.hasOwnProperty.call(CLASS_MAP, clsId) && (v ?? 0) > 0) {
      remaining.set(clsId, v!)
    }
  }

  const prefix: ClassId[] = []
  if (forcedL1 && (remaining.get(forcedL1) ?? 0) > 0) {
    prefix.push(forcedL1)
    remaining.set(forcedL1, remaining.get(forcedL1)! - 1)
  }

  for (const entry of config.classSplit) {
    const cnt = remaining.get(entry.classId) ?? 0
    for (let i = 0; i < cnt && prefix.length < cp.currentLevel; i++) {
      prefix.push(entry.classId)
    }
    remaining.delete(entry.classId)
  }

  for (const [clsId, cnt] of remaining) {
    for (let i = 0; i < cnt && prefix.length < cp.currentLevel; i++) {
      prefix.push(clsId)
    }
  }

  return prefix
}
