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
  | 'wood_elf'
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
  | 'dhampir'
  | 'duergar'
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
  | 'dhampir_dark_bargainer'
  | 'duergar_mindcleaver'

export type FeatTier = 'heroic' | 'epic' | 'epic_destiny' | 'legendary'

export type FeatPoolId =
  | 'fighter'
  | 'wizard'
  | 'artificer'
  | 'alchemist'
  | 'monk'
  | 'arcane_trickster'
  | 'epic_general'
  | 'epic_destiny'
  | 'legendary'

export type AlignmentGroup =
  | 'any'
  | 'lawful_good'
  | 'lawful'
  | 'non_lawful'
  | 'neutral'

export type LevelUpMilestone = 4 | 8 | 12 | 16 | 20
export type EpicLevelUpMilestone = 24 | 28 | 32 | 36
export type AnyLevelUpMilestone = LevelUpMilestone | EpicLevelUpMilestone

export type LevelUpAbilityPlan = Record<LevelUpMilestone, AbilityId> &
  Partial<Record<EpicLevelUpMilestone, AbilityId>>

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
  abilityModifiers?: Partial<Record<AbilityId, number>>
  abilityModNote?: string
}

export interface ClassSplitEntry {
  classId: ClassId
  levels: number
}

export type TumbleTargetRank = 1 | 10 | 20

export interface SkillPriorityItem {
  skillId: SkillId
  targetRank: 'max' | TumbleTargetRank
  skillTome?: number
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
  tier?: FeatTier
  effect?: string
  minBab?: number
  minAbilities?: Partial<Record<AbilityId, number>>
  minSkills?: Partial<Record<SkillId, number>>
  prereqFeats?: string[]
  prereqAnyFeats?: string[]
  prereqOrRaces?: RaceId[]
  minClassLevels?: Array<{ classId: ClassId; level: number }>
  minCharacterLevel?: number
  allowedRaces?: RaceId[]
  excludedRaces?: RaceId[]
  otherPrereqs?: string[]
  antiPrereqs?: string[]
  antiPrereqFeatIds?: string[]
  bonusPools?: FeatPoolId[]
  mutuallyExclusiveGroup?: 'combat_style' | 'dragonmark' | 'warforged_body'
  repeatable?: boolean
  maxRepeats?: number
  wikiSlug?: string
  isCustom?: boolean
}

export interface RequiredFeatEntry {
  featId: string
  pinLevel?: number
  pinSlotIndex?: number
}

export interface CurrentBuildProgress {
  /** Completed character level (1..19). Solver locks 1..currentLevel and optimizes (currentLevel+1)..20. */
  currentLevel: number
  /** Class levels already taken across 1..currentLevel (sum must equal currentLevel). */
  takenClassLevels: Partial<Record<ClassId, number>>
  /** Optional exact 1..currentLevel class order (length === currentLevel, counts matching takenClassLevels). */
  takenClassSequence?: ClassId[]
  /** Current trained base skill ranks at currentLevel, stored in half-ranks (e.g. 6.5 ranks = 13). */
  currentSkillHalfRanks: Partial<Record<SkillId, number>>
  /** Heroic feats already taken during levels 1..currentLevel (satisfy prerequisites for Lv > currentLevel). */
  takenFeatIds?: string[]
  /** Optional per-index slot pins for takenFeatIds (same length as takenFeatIds; null = auto-placed). */
  takenFeatPins?: Array<{ level: number; slotIndex: number } | null>
}

export interface TrPlannerConfig {
  raceId: RaceId
  startingAbilities: Record<AbilityId, number>
  abilityTomes: Record<AbilityId, number>
  levelUpAbilities: LevelUpAbilityPlan
  classSplit: ClassSplitEntry[]
  skillPriorities: SkillPriorityItem[]
  pinnedLevels: Partial<Record<number, ClassId>>
  currentProgress?: CurrentBuildProgress
  includeEpicLevels?: boolean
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
  isAlreadyTaken?: boolean
  reqIndex?: number
  takenIndex?: number
}

export interface FeatAssignmentResult {
  feasible: boolean
  assignments: AssignedFeat[]
  slots: FeatSlot[]
  requiredSkillFloors: SkillFloor[]
  timingScore?: number
  failureReason?: string
  prefixFeatsValid?: boolean
  prefixFailureReason?: string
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
  isCompleted?: boolean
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

export interface EpicLevelFeatRow {
  level: number
  bab: number
  abilityIncrease?: AbilityId
  feats: AssignedFeat[]
  availableFeatSlots: FeatSlot[]
}

export interface TrPlanResult {
  feasible: boolean
  sequence: ClassId[]
  rows: LevelAllocationRow[]
  epicRows?: EpicLevelFeatRow[]
  summaries: SkillSummaryRow[]
  totalPointsGranted: number
  totalEffectiveRanks: number
  totalSparePoints: number
  finalBab: number
  featAssignment?: FeatAssignmentResult
  solverMode: 'exact' | 'beam+swap'
  evaluatedCandidates: number
  elapsedMs: number
  diagnostics: string[]
}

export interface ConfigValidation {
  errors: string[]
  warnings: string[]
}
