import { ABILITY_IDS, CLASS_MAP, LEVEL_UP_MILESTONES, RACE_MAP, SKILL_MAP } from './ddoData'
import { TR_PLANNER_PRESETS } from './presets'
import type {
  AbilityId,
  ClassId,
  ClassMilestone,
  ClassSplitEntry,
  DdoFeatDef,
  FeatPoolId,
  LevelUpAbilityPlan,
  RaceId,
  RequiredFeatEntry,
  SkillId,
  SkillPriorityItem,
  TrPlannerConfig,
} from './types'

const MAX_ENCODED_PLAN_LENGTH = 16_384
const VALID_POOLS = new Set<FeatPoolId>([
  'fighter',
  'wizard',
  'artificer',
  'alchemist',
  'monk',
  'arcane_trickster',
])

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function isValidRaceId(v: unknown): v is RaceId {
  return typeof v === 'string' && hasOwn(RACE_MAP, v)
}

function isValidClassId(v: unknown): v is ClassId {
  return typeof v === 'string' && hasOwn(CLASS_MAP, v)
}

function isValidSkillId(v: unknown): v is SkillId {
  return typeof v === 'string' && hasOwn(SKILL_MAP, v)
}

function isValidAbilityId(v: unknown): v is AbilityId {
  return typeof v === 'string' && (ABILITY_IDS as readonly string[]).includes(v)
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  return Math.max(min, Math.min(max, Math.trunc(v)))
}

/**
 * Validates and sanitizes an untrusted config object (from URL `?plan=` or `localStorage`).
 * Returns `null` if the payload is fundamentally malformed, or a safe `TrPlannerConfig`
 * guaranteed to contain only valid race/class/skill/ability IDs and bounded numeric values.
 */
export function sanitizeTrPlannerConfig(raw: unknown): TrPlannerConfig | null {
  if (!isPlainObject(raw)) return null
  if (!Array.isArray(raw.classSplit) || !Array.isArray(raw.skillPriorities)) return null

  const fallback = TR_PLANNER_PRESETS[0].config
  const raceId: RaceId = isValidRaceId(raw.raceId) ? raw.raceId : fallback.raceId

  const classSplit: ClassSplitEntry[] = []
  for (const item of raw.classSplit) {
    if (!isPlainObject(item) || !isValidClassId(item.classId)) continue
    classSplit.push({
      classId: item.classId,
      levels: clampInt(item.levels, 0, 20, 1),
    })
    if (classSplit.length >= 3) break
  }
  if (classSplit.length === 0) return null

  const seenSkills = new Set<SkillId>()
  const skillPriorities: SkillPriorityItem[] = []
  for (const item of raw.skillPriorities) {
    if (!isPlainObject(item) || !isValidSkillId(item.skillId) || seenSkills.has(item.skillId)) {
      continue
    }
    seenSkills.add(item.skillId)
    const targetRank: number | 'max' =
      item.targetRank === 'max' ? 'max' : clampInt(item.targetRank, 0, 23, 1)
    const skillTome =
      typeof item.skillTome === 'number' && Number.isFinite(item.skillTome)
        ? clampInt(item.skillTome, 0, 5, 0)
        : undefined
    skillPriorities.push({
      skillId: item.skillId,
      targetRank,
      ...(skillTome ? { skillTome } : {}),
    })
  }

  const rawStartAb = isPlainObject(raw.startingAbilities) ? raw.startingAbilities : {}
  const startingAbilities = {} as Record<AbilityId, number>
  for (const ab of ABILITY_IDS) {
    startingAbilities[ab] = clampInt(rawStartAb[ab], 6, 24, fallback.startingAbilities[ab])
  }

  const rawTomes = isPlainObject(raw.abilityTomes) ? raw.abilityTomes : {}
  const abilityTomes = {} as Record<AbilityId, number>
  for (const ab of ABILITY_IDS) {
    abilityTomes[ab] = clampInt(rawTomes[ab], 0, 8, fallback.abilityTomes[ab])
  }

  const rawLevelUps = isPlainObject(raw.levelUpAbilities) ? raw.levelUpAbilities : {}
  const levelUpAbilities = {} as LevelUpAbilityPlan
  for (const m of LEVEL_UP_MILESTONES) {
    const val = rawLevelUps[String(m)]
    levelUpAbilities[m] = isValidAbilityId(val) ? val : fallback.levelUpAbilities[m]
  }

  const pinnedLevels: Partial<Record<number, ClassId>> = {}
  if (isPlainObject(raw.pinnedLevels)) {
    for (const [k, v] of Object.entries(raw.pinnedLevels)) {
      const lv = Number(k)
      if (Number.isInteger(lv) && lv >= 1 && lv <= 20 && isValidClassId(v)) {
        pinnedLevels[lv] = v
      }
    }
  }

  let milestone: ClassMilestone | undefined
  if (isPlainObject(raw.milestone) && isValidClassId(raw.milestone.classId)) {
    milestone = {
      classId: raw.milestone.classId,
      classLevel: clampInt(raw.milestone.classLevel, 1, 20, 1),
      ...(raw.milestone.maxCharacterLevel !== undefined
        ? { maxCharacterLevel: clampInt(raw.milestone.maxCharacterLevel, 1, 20, 20) }
        : {}),
    }
  }

  const customFeats: DdoFeatDef[] = []
  if (Array.isArray(raw.customFeats)) {
    for (const item of raw.customFeats) {
      if (!isPlainObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
        continue
      }
      if (!item.id.startsWith('custom_') || !item.name.trim()) continue
      const minAbilities: Partial<Record<AbilityId, number>> = {}
      if (isPlainObject(item.minAbilities)) {
        for (const [ab, val] of Object.entries(item.minAbilities)) {
          if (isValidAbilityId(ab) && typeof val === 'number' && Number.isFinite(val)) {
            minAbilities[ab] = clampInt(val, 1, 30, 13)
          }
        }
      }
      const bonusPools = Array.isArray(item.bonusPools)
        ? item.bonusPools.filter((p): p is FeatPoolId => typeof p === 'string' && VALID_POOLS.has(p as FeatPoolId))
        : undefined
      customFeats.push({
        id: item.id,
        name: item.name.trim().slice(0, 80),
        category: 'Custom',
        effect: typeof item.effect === 'string' ? item.effect.trim().slice(0, 240) || undefined : undefined,
        minBab:
          typeof item.minBab === 'number' && Number.isFinite(item.minBab) && item.minBab > 0
            ? clampInt(item.minBab, 1, 20, 1)
            : undefined,
        minAbilities: Object.keys(minAbilities).length > 0 ? minAbilities : undefined,
        bonusPools: bonusPools && bonusPools.length > 0 ? bonusPools : undefined,
        isCustom: true,
      })
    }
  }

  const requiredFeats: RequiredFeatEntry[] = []
  if (Array.isArray(raw.requiredFeats)) {
    for (const item of raw.requiredFeats) {
      if (!isPlainObject(item) || typeof item.featId !== 'string' || !item.featId.trim()) continue
      requiredFeats.push({
        featId: item.featId,
        ...(item.maxLevel !== undefined
          ? { maxLevel: clampInt(item.maxLevel, 1, 20, 20) }
          : {}),
        ...(item.pinLevel !== undefined
          ? { pinLevel: clampInt(item.pinLevel, 1, 20, 1) }
          : {}),
        ...(item.pinSlotIndex !== undefined
          ? { pinSlotIndex: clampInt(item.pinSlotIndex, 0, 5, 0) }
          : {}),
      })
    }
  }

  return {
    raceId,
    startingAbilities,
    abilityTomes,
    levelUpAbilities,
    classSplit,
    skillPriorities,
    pinnedLevels,
    milestone,
    requiredFeats,
    customFeats,
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function encodeTrPlanConfig(config: TrPlannerConfig): string {
  try {
    const json = JSON.stringify(config)
    const bytes = new TextEncoder().encode(json)
    return bytesToBase64Url(bytes)
  } catch {
    return ''
  }
}

export function decodeTrPlanConfig(raw: string): TrPlannerConfig | null {
  if (!raw || raw.length > MAX_ENCODED_PLAN_LENGTH) return null
  try {
    const bytes = base64UrlToBytes(raw)
    const json = new TextDecoder().decode(bytes)
    const parsed: unknown = JSON.parse(json)
    return sanitizeTrPlannerConfig(parsed)
  } catch {
    return null
  }
}
