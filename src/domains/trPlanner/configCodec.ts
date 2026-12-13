import {
  ABILITY_IDS,
  CLASS_MAP,
  DEFAULT_TR_PLANNER_CONFIG,
  EPIC_LEVEL_UP_MILESTONES,
  LEVEL_UP_MILESTONES,
  RACE_MAP,
  SKILL_MAP,
} from './ddoData'
import { DDO_ALL_FEATS, DDO_HEROIC_FEATS } from './featData'
import type {
  AbilityId,
  ClassId,
  ClassSplitEntry,
  CurrentBuildProgress,
  DdoFeatDef,
  FeatPoolId,
  LevelUpAbilityPlan,
  RaceId,
  RequiredFeatEntry,
  SkillId,
  SkillPriorityItem,
  TrPlannerConfig,
  TumbleTargetRank,
} from './types'

const MAX_ENCODED_PLAN_LENGTH = 16_384
const MAX_FEATS_COUNT = 40
const CUSTOM_FEAT_ID_RE = /^custom_[a-z0-9_]{1,80}$/
const BUILTIN_FEAT_IDS = new Set<string>(DDO_ALL_FEATS.map((f) => f.id))
const HEROIC_BUILTIN_FEAT_IDS = new Set<string>(DDO_HEROIC_FEATS.map((f) => f.id))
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

  const fallback = DEFAULT_TR_PLANNER_CONFIG
  const raceId: RaceId = isValidRaceId(raw.raceId) ? raw.raceId : fallback.raceId

  const seenClasses = new Set<ClassId>()
  const classSplit: ClassSplitEntry[] = []
  for (const item of raw.classSplit) {
    if (!isPlainObject(item) || !isValidClassId(item.classId) || seenClasses.has(item.classId)) continue
    seenClasses.add(item.classId)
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
    let targetRank: 'max' | TumbleTargetRank
    if (item.skillId === 'tumble') {
      if (item.targetRank === 'max') {
        targetRank = 20
      } else if (typeof item.targetRank === 'number' && Number.isFinite(item.targetRank)) {
        targetRank = item.targetRank >= 15 ? 20 : item.targetRank >= 5 ? 10 : 1
      } else {
        targetRank = 1
      }
    } else {
      targetRank = 'max'
    }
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
  for (const m of EPIC_LEVEL_UP_MILESTONES) {
    const val = rawLevelUps[String(m)]
    levelUpAbilities[m] = isValidAbilityId(val) ? val : levelUpAbilities[20]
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

  const customFeats: DdoFeatDef[] = []
  const seenCustomIds = new Set<string>()
  if (Array.isArray(raw.customFeats)) {
    for (const item of raw.customFeats) {
      if (!isPlainObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
        continue
      }
      const cleanId = item.id.trim()
      if (!CUSTOM_FEAT_ID_RE.test(cleanId) || seenCustomIds.has(cleanId) || !item.name.trim()) continue
      seenCustomIds.add(cleanId)
      const minAbilities: Partial<Record<AbilityId, number>> = {}
      if (isPlainObject(item.minAbilities)) {
        for (const [ab, val] of Object.entries(item.minAbilities)) {
          if (isValidAbilityId(ab) && typeof val === 'number' && Number.isFinite(val)) {
            minAbilities[ab] = clampInt(val, 1, 30, 13)
          }
        }
      }
      const bonusPools = Array.isArray(item.bonusPools)
        ? Array.from(
            new Set(
              item.bonusPools.filter(
                (p): p is FeatPoolId => typeof p === 'string' && VALID_POOLS.has(p as FeatPoolId),
              ),
            ),
          )
        : undefined
      customFeats.push({
        id: cleanId,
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
      if (customFeats.length >= MAX_FEATS_COUNT) break
    }
  }

  const validFeatIds = new Set<string>([...BUILTIN_FEAT_IDS, ...seenCustomIds])
  const validHeroicFeatIds = new Set<string>([...HEROIC_BUILTIN_FEAT_IDS, ...seenCustomIds])

  const requiredFeats: RequiredFeatEntry[] = []
  if (Array.isArray(raw.requiredFeats)) {
    for (const item of raw.requiredFeats) {
      if (!isPlainObject(item) || typeof item.featId !== 'string') continue
      const fid = item.featId.trim()
      if (!validFeatIds.has(fid)) continue
      const hasPinLevel = typeof item.pinLevel === 'number' && Number.isFinite(item.pinLevel)
      const hasPinSlot =
        hasPinLevel && typeof item.pinSlotIndex === 'number' && Number.isFinite(item.pinSlotIndex)
      requiredFeats.push({
        featId: fid,
        ...(hasPinLevel ? { pinLevel: clampInt(item.pinLevel, 1, 36, 1) } : {}),
        ...(hasPinSlot ? { pinSlotIndex: clampInt(item.pinSlotIndex, 0, 5, 0) } : {}),
      })
      if (requiredFeats.length >= MAX_FEATS_COUNT) break
    }
  }

  let currentProgress: CurrentBuildProgress | undefined
  if (isPlainObject(raw.currentProgress)) {
    const rawCp = raw.currentProgress
    const currentLevel = clampInt(rawCp.currentLevel, 1, 19, 0)
    if (currentLevel >= 1 && currentLevel <= 19 && isPlainObject(rawCp.takenClassLevels)) {
      const takenClassLevels: Partial<Record<ClassId, number>> = {}
      let takenSum = 0
      for (const [k, v] of Object.entries(rawCp.takenClassLevels)) {
        if (isValidClassId(k)) {
          const n = clampInt(v, 0, 20, 0)
          if (n > 0) {
            takenClassLevels[k] = n
            takenSum += n
          }
        }
      }
      if (takenSum === currentLevel) {
        const currentSkillHalfRanks: Partial<Record<SkillId, number>> = {}
        if (isPlainObject(rawCp.currentSkillHalfRanks)) {
          for (const [k, v] of Object.entries(rawCp.currentSkillHalfRanks)) {
            if (isValidSkillId(k)) {
              const h = clampInt(v, 0, 44, 0)
              if (h > 0) currentSkillHalfRanks[k] = h
            }
          }
        }
        const takenFeatIds: string[] = []
        const rawPins = Array.isArray(rawCp.takenFeatPins) ? rawCp.takenFeatPins : null
        const alignedPins: Array<{ level: number; slotIndex: number } | null> = []
        let hasAnyPin = false
        if (Array.isArray(rawCp.takenFeatIds)) {
          for (let i = 0; i < rawCp.takenFeatIds.length; i++) {
            const rawFid = rawCp.takenFeatIds[i]
            if (typeof rawFid !== 'string') continue
            const fid = rawFid.trim()
            if (!validHeroicFeatIds.has(fid)) continue
            takenFeatIds.push(fid)
            const rawPin = rawPins ? rawPins[i] : null
            if (
              isPlainObject(rawPin) &&
              typeof rawPin.level === 'number' &&
              Number.isFinite(rawPin.level) &&
              typeof rawPin.slotIndex === 'number' &&
              Number.isFinite(rawPin.slotIndex)
            ) {
              alignedPins.push({
                level: clampInt(rawPin.level, 1, currentLevel, 1),
                slotIndex: clampInt(rawPin.slotIndex, 0, 5, 0),
              })
              hasAnyPin = true
            } else {
              alignedPins.push(null)
            }
            if (takenFeatIds.length >= MAX_FEATS_COUNT) break
          }
        }
        let takenClassSequence: ClassId[] | undefined
        if (Array.isArray(rawCp.takenClassSequence) && rawCp.takenClassSequence.length === currentLevel) {
          const seq: ClassId[] = []
          const seqCounts: Partial<Record<ClassId, number>> = {}
          let valid = true
          for (const cls of rawCp.takenClassSequence) {
            if (!isValidClassId(cls)) {
              valid = false
              break
            }
            seq.push(cls)
            seqCounts[cls] = (seqCounts[cls] ?? 0) + 1
          }
          const forcedL1 = RACE_MAP[raceId].forcedLevel1ClassId
          if (valid && (!forcedL1 || seq[0] === forcedL1)) {
            const countsMatch =
              Object.entries(takenClassLevels).every(([k, v]) => (seqCounts[k as ClassId] ?? 0) === v) &&
              Object.entries(seqCounts).every(([k, v]) => (takenClassLevels[k as ClassId] ?? 0) === v)
            if (countsMatch) {
              takenClassSequence = seq
            }
          }
        }
        const takenFeatPins = hasAnyPin ? alignedPins : undefined
        // Prune any pinnedLevels <= currentLevel so completed levels stay governed by currentProgress
        for (const k of Object.keys(pinnedLevels)) {
          if (Number(k) <= currentLevel) {
            delete pinnedLevels[Number(k)]
          }
        }
        currentProgress = {
          currentLevel,
          takenClassLevels,
          ...(takenClassSequence ? { takenClassSequence } : {}),
          currentSkillHalfRanks,
          ...(takenFeatIds.length > 0 ? { takenFeatIds } : {}),
          ...(takenFeatPins ? { takenFeatPins } : {}),
        }
      }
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
    ...(currentProgress ? { currentProgress } : {}),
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
    const encoded = bytesToBase64Url(bytes)
    return encoded.length <= MAX_ENCODED_PLAN_LENGTH ? encoded : ''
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
