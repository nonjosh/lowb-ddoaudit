export type AbilityId = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'

export type SkillId =
  | 'balance'
  | 'bluff'
  | 'concentration'
  | 'diplomacy'
  | 'disable_device'
  | 'haggle'
  | 'heal'
  | 'hide'
  | 'intimidate'
  | 'jump'
  | 'listen'
  | 'move_silently'
  | 'open_lock'
  | 'perform'
  | 'repair'
  | 'search'
  | 'spellcraft'
  | 'spot'
  | 'swim'
  | 'tumble'
  | 'umd'

export type ClassId =
  | 'alchemist'
  | 'artificer'
  | 'barbarian'
  | 'bard'
  | 'stormsinger'
  | 'cleric'
  | 'dark_apostate'
  | 'druid'
  | 'blightcaster'
  | 'favored_soul'
  | 'fighter'
  | 'dragon_lord'
  | 'monk'
  | 'dragon_disciple'
  | 'paladin'
  | 'sacred_fist'
  | 'ranger'
  | 'dark_hunter'
  | 'rogue'
  | 'arcane_trickster'
  | 'sorcerer'
  | 'wild_mage'
  | 'warlock'
  | 'acolyte_of_the_skin'
  | 'wizard'

export type RaceId =
  | 'dwarf'
  | 'human'
  | 'elf'
  | 'halfling'
  | 'warforged'
  | 'drow'
  | 'gnome'
  | 'half_elf'
  | 'half_orc'
  | 'dragonborn'
  | 'aasimar'
  | 'tiefling'
  | 'shifter'
  | 'tabaxi'
  | 'eladrin'
  | 'pdk'
  | 'bladeforged'
  | 'morninglord'
  | 'shadar_kai'
  | 'deep_gnome'
  | 'aasimar_scourge'
  | 'tiefling_scoundrel'
  | 'razorclaw_shifter'
  | 'tabaxi_trailblazer'
  | 'eladrin_chaosmancer'

export type FeatPoolId =
  | 'fighter'
  | 'wizard'
  | 'artificer'
  | 'alchemist'
  | 'monk'
  | 'arcane_trickster'

export type AlignmentGroup =
  | 'any'
  | 'lawful_good'
  | 'lawful'
  | 'non_lawful'
  | 'neutral'

export type LevelUpMilestone = 4 | 8 | 12 | 16 | 20

export type LevelUpAbilityPlan = Record<LevelUpMilestone, AbilityId>

export interface DdoSkillDef {
  id: SkillId
  name: string
  shortName: string
  keyAbility: AbilityId
  trainedOnly: boolean
  trapClassOnly?: boolean
  wikiSlug: string
}

export interface AutoGrantedFeat {
  classLevel: number
  featId: string
}

export interface DdoClassDef {
  id: ClassId
  name: string
  shortName: string
  baseClassId: ClassId
  isArchetype?: boolean
  baseSkillPoints: 2 | 4 | 6 | 8
  babRate: 1 | 0.75 | 0.5
  classSkills: SkillId[]
  canTrainTrapSkills?: boolean
  alignmentGroup: AlignmentGroup
  bonusFeatLevels: number[]
  bonusFeatPool?: FeatPoolId
  autoGrantedFeats?: AutoGrantedFeat[]
  color: string
}

export interface DdoRaceDef {
  id: RaceId
  name: string
  isIconic?: boolean
  extraSkillPointPerLevel?: boolean
  extraLevel1Feat?: boolean
  forcedLevel1ClassId?: ClassId
  intModNote?: string
}

export interface ClassSplitEntry {
  classId: ClassId
  levels: number
}

export interface SkillPriorityItem {
  skillId: SkillId
  targetRank: number | 'max'
  skillTome?: number
}

export interface ClassMilestone {
  classId: ClassId
  classLevel: number
  maxCharacterLevel?: number
}

export type FeatCategory =
  | 'Melee'
  | 'Ranged'
  | 'Spellcasting'
  | 'Defense'
  | 'Dragonmark'
  | 'Past Life'
  | 'Utility'
  | 'Class'
  | 'Custom'

export interface DdoFeatDef {
  id: string
  name: string
  category: FeatCategory
  effect?: string
  minBab?: number
  minAbilities?: Partial<Record<AbilityId, number>>
  minSkills?: Partial<Record<SkillId, number>>
  prereqFeats?: string[]
  minClassLevels?: Array<{ classId: ClassId; level: number }>
  minCharacterLevel?: number
  allowedRaces?: RaceId[]
  excludedRaces?: RaceId[]
  otherPrereqs?: string[]
  antiPrereqs?: string[]
  bonusPools?: FeatPoolId[]
  mutuallyExclusiveGroup?: 'combat_style' | 'dragonmark' | 'warforged_body'
  repeatable?: boolean
  maxRepeats?: number
  wikiSlug?: string
  isCustom?: boolean
}

export interface RequiredFeatEntry {
  featId: string
  maxLevel?: number
  pinLevel?: number
  pinSlotIndex?: number
}

export interface TrPlannerConfig {
  raceId: RaceId
  startingAbilities: Record<AbilityId, number>
  abilityTomes: Record<AbilityId, number>
  levelUpAbilities: LevelUpAbilityPlan
  classSplit: ClassSplitEntry[]
  skillPriorities: SkillPriorityItem[]
  pinnedLevels: Partial<Record<number, ClassId>>
  milestone?: ClassMilestone
  requiredFeats: RequiredFeatEntry[]
  customFeats: DdoFeatDef[]
}

export interface SkillFloor {
  level: number
  skillId: SkillId
  minHalfRanks: number
}

export interface FeatSlot {
  level: number
  slotIndex: number
  pool: 'any' | FeatPoolId
  sourceLabel: string
}

export interface AssignedFeat {
  featId: string
  featName: string
  level: number
  slotIndex: number
  pool: 'any' | FeatPoolId
  sourceLabel: string
  isAutoGranted?: boolean
  reqIndex?: number
}

export interface FeatAssignmentResult {
  feasible: boolean
  assignments: AssignedFeat[]
  slots: FeatSlot[]
  requiredSkillFloors: SkillFloor[]
  timingScore?: number
  failureReason?: string
}

export interface LevelSkillSpend {
  pointsSpent: number
  ranksGainedHalf: number
  cumulativeHalf: number
  capHalf: number
  isClassSkillNow: boolean
  isEverClassSkill: boolean
}

export interface LevelAllocationRow {
  level: number
  classId: ClassId
  classLevel: number
  bab: number
  effectiveInt: number
  intMod: number
  skillPointsGranted: number
  skillSpends: Record<SkillId, LevelSkillSpend>
  sparePoints: number
  feats: AssignedFeat[]
  availableFeatSlots: FeatSlot[]
}

export interface SkillSummaryRow {
  skillId: SkillId
  targetRank: number
  maxPossibleRank: number
  achievedHalf: number
  achievedEffective: number
  pointsSpent: number
  isEverClassSkill: boolean
}

export interface SkillAllocationResult {
  rows: LevelAllocationRow[]
  summaries: SkillSummaryRow[]
  totalPointsGranted: number
  totalEffectiveRanks: number
  totalSparePoints: number
  scoreTuple: number[]
  floorsMet?: boolean
}

export interface MilestoneTradeoffRow {
  milestoneLevel: number
  feasible: boolean
  sequence: ClassId[]
  summaries: SkillSummaryRow[]
  totalEffectiveRanks: number
  totalSparePoints: number
  result?: TrPlanResult
}

export interface TrPlanResult {
  feasible: boolean
  sequence: ClassId[]
  rows: LevelAllocationRow[]
  summaries: SkillSummaryRow[]
  totalPointsGranted: number
  totalEffectiveRanks: number
  totalSparePoints: number
  finalBab: number
  milestoneReachedLevel?: number
  featAssignment?: FeatAssignmentResult
  solverMode: 'exact' | 'beam+swap'
  evaluatedCandidates: number
  elapsedMs: number
  diagnostics: string[]
  milestoneTradeoffs?: MilestoneTradeoffRow[]
}

export interface ConfigValidation {
  errors: string[]
  warnings: string[]
}

export interface TrPlannerPreset {
  id: string
  name: string
  description: string
  config: TrPlannerConfig
}
