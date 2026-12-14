import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  RACE_MAP,
  SKILL_MAP,
  getAbilityModifier,
  getAbilityScoreAtLevel,
  isClassSkill,
} from './ddoData'
import { getAllFeatsMap } from './featData'
import type {
  AbilityId,
  ClassId,
  DdoFeatDef,
  LevelAllocationRow,
  SkillId,
  TrPlanResult,
  TrPlannerConfig,
} from './types'

export interface LevelRange {
  start: number
  end: number
}

export type TimelineSegment =
  | { kind: 'row'; row: LevelAllocationRow }
  | { kind: 'collapsed'; range: LevelRange; rows: LevelAllocationRow[] }

export function formatHalfRanks(half: number): string {
  return half % 2 === 0 ? String(half / 2) : `${(half / 2).toFixed(1)}`
}

export function mergeLevelRanges(ranges: LevelRange[]): LevelRange[] {
  const normalized = ranges
    .map((r) => {
      const s = Math.max(1, Math.min(20, Math.trunc(Math.min(r.start, r.end))))
      const e = Math.max(1, Math.min(20, Math.trunc(Math.max(r.start, r.end))))
      return { start: s, end: e }
    })
    .sort((a, b) => a.start - b.start || a.end - b.end)

  const merged: LevelRange[] = []
  for (const r of normalized) {
    const prev = merged[merged.length - 1]
    if (prev && r.start <= prev.end + 1) {
      prev.end = Math.max(prev.end, r.end)
    } else {
      merged.push({ ...r })
    }
  }
  return merged
}

export function subtractLevelRange(ranges: LevelRange[], start: number, end: number): LevelRange[] {
  const lo = Math.min(start, end)
  const hi = Math.max(start, end)
  const next: LevelRange[] = []
  for (const r of ranges) {
    if (r.end < lo || r.start > hi) {
      next.push(r)
      continue
    }
    if (r.start < lo) {
      next.push({ start: r.start, end: lo - 1 })
    }
    if (r.end > hi) {
      next.push({ start: hi + 1, end: r.end })
    }
  }
  return next
}

export function isRangeFullyCollapsed(ranges: LevelRange[], start: number, end: number): boolean {
  const lo = Math.min(start, end)
  const hi = Math.max(start, end)
  return ranges.some((r) => r.start <= lo && r.end >= hi)
}

export function formatLevelRange(r: LevelRange): string {
  return r.start === r.end ? `Lv ${r.start}` : `Lv ${r.start}–${r.end}`
}

export function summarizeRangeClasses(rows: LevelAllocationRow[]): string {
  const counts = new Map<ClassId, number>()
  const order: ClassId[] = []
  for (const r of rows) {
    if (!counts.has(r.classId)) order.push(r.classId)
    counts.set(r.classId, (counts.get(r.classId) ?? 0) + 1)
  }
  return order.map((cid) => `${counts.get(cid)} ${CLASS_MAP[cid].shortName}`).join(' / ')
}

export function buildTimelineSegments(
  rows: LevelAllocationRow[],
  collapsedRanges: LevelRange[],
): TimelineSegment[] {
  if (collapsedRanges.length === 0) {
    return rows.map((row) => ({ kind: 'row', row }))
  }
  const segments: TimelineSegment[] = []
  let rangeIdx = 0
  let i = 0
  while (i < rows.length) {
    const row = rows[i]
    while (rangeIdx < collapsedRanges.length && collapsedRanges[rangeIdx].end < row.level) {
      rangeIdx += 1
    }
    const curRange = collapsedRanges[rangeIdx]
    if (curRange && row.level >= curRange.start && row.level <= curRange.end) {
      const grouped: LevelAllocationRow[] = []
      while (i < rows.length && rows[i].level <= curRange.end) {
        grouped.push(rows[i])
        i += 1
      }
      segments.push({ kind: 'collapsed', range: curRange, rows: grouped })
    } else {
      segments.push({ kind: 'row', row })
      i += 1
    }
  }
  return segments
}

export function getSortedSkillIds(
  skillPriorities: TrPlannerConfig['skillPriorities'],
  classSplit: TrPlannerConfig['classSplit'],
): SkillId[] {
  const activeClassIds = classSplit.filter((e) => e.levels > 0).map((e) => e.classId)
  const isBuildClassSkill = (sid: SkillId) => activeClassIds.some((cid) => isClassSkill(cid, sid))
  return skillPriorities
    .map((p) => p.skillId)
    .sort((a, b) => {
      const classDiff = (isBuildClassSkill(a) ? 0 : 1) - (isBuildClassSkill(b) ? 0 : 1)
      if (classDiff !== 0) return classDiff
      return SKILL_MAP[a].name.localeCompare(SKILL_MAP[b].name, 'en')
    })
}

export function getFeatRequiredAbilityIds(
  config: TrPlannerConfig,
  featMap: Map<string, DdoFeatDef>,
): AbilityId[] {
  const req = new Set<AbilityId>()
  for (const entry of config.requiredFeats) {
    const def = featMap.get(entry.featId)
    if (def?.minAbilities) {
      for (const ab of Object.keys(def.minAbilities) as AbilityId[]) {
        if (def.minAbilities[ab] !== undefined) req.add(ab)
      }
    }
  }
  for (const fid of config.currentProgress?.takenFeatIds ?? []) {
    const def = featMap.get(fid)
    if (def?.minAbilities) {
      for (const ab of Object.keys(def.minAbilities) as AbilityId[]) {
        if (def.minAbilities[ab] !== undefined) req.add(ab)
      }
    }
  }
  return ABILITY_IDS.filter((ab) => req.has(ab))
}

export type AbilityDisplayMode = 'none' | 'feat' | 'all'

export function getVisibleAbilityIds(
  mode: AbilityDisplayMode,
  featRequiredAbilities: readonly AbilityId[],
): readonly AbilityId[] {
  if (mode === 'all') return ABILITY_IDS
  if (mode === 'feat') return featRequiredAbilities
  return []
}

function escapeMdCell(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ')
}

export function buildMarkdownExport(
  config: TrPlannerConfig,
  result: TrPlanResult,
  abilityDisplay: AbilityDisplayMode | boolean = 'feat',
): string {
  const mode: AbilityDisplayMode =
    typeof abilityDisplay === 'boolean' ? (abilityDisplay ? 'all' : 'feat') : abilityDisplay
  const skills = getSortedSkillIds(config.skillPriorities, config.classSplit)
  const race = RACE_MAP[config.raceId].name
  const splitStr = config.classSplit
    .filter((e) => e.levels > 0)
    .map((e) => `${e.levels} ${CLASS_MAP[e.classId].shortName}`)
    .join(' / ')

  const lines: string[] = []
  lines.push(`### ${race} ${splitStr} — TR Leveling Plan`)
  lines.push(
    `**Total Skill Points:** ${result.totalPointsGranted} | **Effective Ranks:** ${result.totalEffectiveRanks} | **Final BAB:** +${result.finalBab}`,
  )
  lines.push(
    '**Achieved:** ' +
      (result.summaries.length > 0
        ? result.summaries
            .map((s) => `${SKILL_MAP[s.skillId].name} ${s.achievedEffective}/${s.targetRank}`)
            .join(', ')
        : 'None'),
  )
  lines.push('')

  const hasFeats = result.rows.some((r) => r.feats.length > 0)
  const featMap = getAllFeatsMap(config.customFeats)
  const featReqAbilities = getFeatRequiredAbilityIds(config, featMap)
  const visibleAbilities = getVisibleAbilityIds(mode, featReqAbilities)
  const abilityHeaders = visibleAbilities.map((ab) => ABILITY_LABELS[ab])
  const headers = [
    'Lv',
    'Class',
    'BAB',
    ...abilityHeaders,
    'Pts',
    ...skills.map((s) => SKILL_MAP[s].shortName),
    ...(result.totalSparePoints > 0 ? ['Spare'] : []),
    ...(hasFeats ? ['Feats'] : []),
  ]
  lines.push(`| ${headers.join(' | ')} |`)
  lines.push(`| ${headers.map(() => '---').join(' | ')} |`)

  const cp = config.currentProgress
  for (const row of result.rows) {
    const isCompleted = Boolean(row.isCompleted && cp)
    const isBoundary = Boolean(cp && row.level === cp.currentLevel)
    const cls = `${CLASS_MAP[row.classId].shortName} ${row.classLevel}`
    const abilityCells = visibleAbilities.map((ab) => {
      const score = getAbilityScoreAtLevel(config, ab, row.level)
      const mod = getAbilityModifier(score)
      return `${score} (${mod >= 0 ? '+' : ''}${mod})`
    })
    const skillCells = skills.map((s) => {
      const sp = row.skillSpends[s]
      if (isCompleted) {
        if (!isBoundary) return '—'
        return sp ? formatHalfRanks(sp.cumulativeHalf) : '0'
      }
      if (!sp) return '0'
      const cum = formatHalfRanks(sp.cumulativeHalf)
      if (sp.pointsSpent === 0) return cum
      const delta = sp.isClassSkillNow ? `+${sp.pointsSpent}` : `+${sp.pointsSpent}pt`
      return `${cum} (${delta})`
    })
    const cols = [
      isBoundary ? `${row.level} (Current)` : String(row.level),
      cls,
      `+${row.bab}`,
      ...abilityCells,
      String(row.skillPointsGranted),
      ...skillCells,
      ...(result.totalSparePoints > 0 ? [isCompleted ? '—' : String(row.sparePoints)] : []),
      ...(hasFeats
        ? [
            row.feats
              .map((f) => escapeMdCell(f.isAlreadyTaken ? `${f.featName} (Taken)` : f.featName))
              .join(', ') || '—',
          ]
        : []),
    ]
    lines.push(`| ${cols.join(' | ')} |`)
  }

  if (result.epicRows && result.epicRows.some((r) => r.feats.length > 0)) {
    lines.push('')
    lines.push('#### Epic & Legendary Feats (Lv 21–36)')
    lines.push('')
    const epicHeaders = [
      'Lv',
      'BAB',
      ...visibleAbilities.map((ab) => ABILITY_LABELS[ab]),
      'Feats',
    ]
    lines.push(`| ${epicHeaders.join(' | ')} |`)
    lines.push(`| ${epicHeaders.map(() => '---').join(' | ')} |`)
    for (const row of result.epicRows) {
      const epicAbilityCells = visibleAbilities.map((ab) => {
        const score = getAbilityScoreAtLevel(config, ab, row.level)
        const mod = getAbilityModifier(score)
        return `${score} (${mod >= 0 ? '+' : ''}${mod})`
      })
      const featsCol =
        row.feats.map((f) => escapeMdCell(`${f.featName} (${f.sourceLabel})`)).join(', ') || '—'
      lines.push(`| ${[String(row.level), `+${row.bab}`, ...epicAbilityCells, featsCol].join(' | ')} |`)
    }
  }

  return lines.join('\n')
}
