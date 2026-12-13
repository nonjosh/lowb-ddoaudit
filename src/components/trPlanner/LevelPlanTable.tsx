import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import LockIcon from '@mui/icons-material/Lock'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import ShareIcon from '@mui/icons-material/Share'
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  LEVEL_UP_MILESTONES,
  RACE_MAP,
  SKILL_MAP,
  getAbilityModifier,
  getAbilityScoreAtLevel,
} from '@/domains/trPlanner/ddoData'
import { getAllFeatsMap } from '@/domains/trPlanner/featData'
import {
  type FeatSlotDropEvaluation,
  assignFeatsToSequence,
  evaluateAllFeatSlotDrops,
} from '@/domains/trPlanner/featSolver'
import {
  type ClassSwapEvaluation,
  evaluateClassLevelSwaps,
} from '@/domains/trPlanner/skillSolver'
import type {
  AssignedFeat,
  ClassId,
  DdoFeatDef,
  FeatSlot,
  LevelUpMilestone,
  RequiredFeatEntry,
  SkillId,
  TrPlanResult,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import FeatTooltip from './FeatTooltip'
import {
  BONUS_FEAT_BG,
  BONUS_FEAT_BORDER,
  BONUS_FEAT_TEXT,
  ClassChip,
  ClassIcon,
  FeatIcon,
  SkillIcon,
} from './TrPlannerIcons'

export interface SwapFeatRef {
  featId: string
  reqIndex?: number
  level: number
  slotIndex: number
}

interface LevelPlanTableProps {
  config: TrPlannerConfig
  result: TrPlanResult
  onTogglePin: (level: number, classId: ClassId) => void
  onSwapClassLevels?: (
    fromLevel: number,
    toLevel: number,
    swappedSeq: ClassId[],
    adjustedRequiredFeats?: RequiredFeatEntry[],
  ) => void
  onSelectMilestoneLevel?: (maxCharLevel: number) => void
  onMoveFeatToSlot?: (
    featId: string,
    reqIndex: number | undefined,
    targetLevel: number,
    targetSlotIndex: number,
  ) => void
  onSwapFeatSlots?: (featA: SwapFeatRef, featB: SwapFeatRef) => void
  onClearClassPins?: () => void
  onClearFeatPins?: () => void
  onCopyShareUrl: () => Promise<boolean>
  showFeatsColumn?: boolean
}

const VISUALLY_HIDDEN_SX = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const

function formatHalfRanks(half: number): string {
  return half % 2 === 0 ? String(half / 2) : `${(half / 2).toFixed(1)}`
}

function getSortedSkillIds(skillPriorities: TrPlannerConfig['skillPriorities']): SkillId[] {
  return skillPriorities
    .map((p) => p.skillId)
    .sort((a, b) => SKILL_MAP[a].name.localeCompare(SKILL_MAP[b].name, 'en'))
}

function buildMarkdownExport(
  config: TrPlannerConfig,
  result: TrPlanResult,
  showAbilities = false,
): string {
  const skills = getSortedSkillIds(config.skillPriorities)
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
  const abilityHeaders = showAbilities ? ABILITY_IDS.map((ab) => ABILITY_LABELS[ab]) : ['INT']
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

  for (const row of result.rows) {
    const cls = `${CLASS_MAP[row.classId].shortName} ${row.classLevel}`
    const abilityCells = showAbilities
      ? ABILITY_IDS.map((ab) => {
          const score = getAbilityScoreAtLevel(config, ab, row.level)
          const mod = getAbilityModifier(score)
          return `${score} (${mod >= 0 ? '+' : ''}${mod})`
        })
      : [`${row.effectiveInt} (${row.intMod >= 0 ? '+' : ''}${row.intMod})`]
    const skillCells = skills.map((s) => {
      const sp = row.skillSpends[s]
      if (!sp) return '0'
      const cum = formatHalfRanks(sp.cumulativeHalf)
      if (sp.pointsSpent === 0) return cum
      const delta = sp.isClassSkillNow ? `+${sp.pointsSpent}` : `+${sp.pointsSpent}pt`
      return `${cum} (${delta})`
    })
    const cols = [
      String(row.level),
      cls,
      `+${row.bab}`,
      ...abilityCells,
      String(row.skillPointsGranted),
      ...skillCells,
      ...(result.totalSparePoints > 0 ? [String(row.sparePoints)] : []),
      ...(hasFeats ? [row.feats.map((f) => f.featName).join(', ') || '—'] : []),
    ]
    lines.push(`| ${cols.join(' | ')} |`)
  }
  return lines.join('\n')
}

interface FeatPillVisualProps {
  feat: AssignedFeat
  def?: DdoFeatDef
  isPinned: boolean
  compact?: boolean
  isOverlay?: boolean
}

function FeatPillVisual({ feat, def, isPinned, compact = false, isOverlay = false }: FeatPillVisualProps) {
  const isGeneral = feat.pool === 'any'
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.6,
        minHeight: compact ? 30 : 32,
        px: compact ? 1 : 1.15,
        py: 0.3,
        borderRadius: 999,
        cursor: isOverlay ? 'grabbing' : 'grab',
        userSelect: 'none',
        fontSize: compact ? '0.76rem' : '0.78rem',
        fontWeight: 700,
        bgcolor: isGeneral ? 'primary.main' : BONUS_FEAT_BG,
        color: isGeneral ? 'primary.contrastText' : BONUS_FEAT_TEXT,
        border: '1px solid rgba(0, 0, 0, 0.22)',
        boxShadow: isOverlay ? 6 : isPinned ? '0 0 0 2px #ffb300' : 0,
        whiteSpace: 'nowrap',
      }}
    >
      <DragIndicatorIcon sx={{ fontSize: 14, opacity: 0.7 }} />
      {isPinned && <LockIcon sx={{ fontSize: 13, color: 'inherit' }} />}
      <FeatIcon featId={feat.featId} category={def?.category} size={20} />
      <span>{feat.featName}</span>
      {(!compact || !isGeneral) && (
        <Box component="span" sx={{ fontSize: '0.68rem', opacity: 0.8 }}>
          ({feat.sourceLabel})
        </Box>
      )}
    </Box>
  )
}

interface DraggableFeatChipProps {
  dragId: string
  feat: AssignedFeat
  slot: FeatSlot
  def?: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  isPinned: boolean
  isDraggingAny: boolean
  compact?: boolean
}

function DraggableFeatChip({
  dragId,
  feat,
  slot,
  def,
  featMap,
  isPinned,
  isDraggingAny,
  compact = false,
}: DraggableFeatChipProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: dragId,
    data: { kind: 'feat', feat, slot },
  })

  return (
    <FeatTooltip
      feat={def}
      featMap={featMap}
      disabled={isDragging || isDraggingAny}
      assignmentNote={`Learned at Lv ${feat.level} · ${feat.sourceLabel}${isPinned ? ' (Pinned)' : ''}`}
    >
      <Box
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        sx={{
          display: 'inline-flex',
          opacity: isDragging ? 0.32 : 1,
          transition: 'opacity 120ms ease',
        }}
      >
        <FeatPillVisual feat={feat} def={def} isPinned={isPinned} compact={compact} />
      </Box>
    </FeatTooltip>
  )
}

interface DroppableFeatSlotBoxProps {
  slot: FeatSlot
  assignedFeat?: AssignedFeat
  assignedDef?: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  isPinned: boolean
  isDraggingFeat: boolean
  isDraggingClass: boolean
  dropEval: FeatSlotDropEvaluation | null
  compact?: boolean
}

function DroppableFeatSlotBox({
  slot,
  assignedFeat,
  assignedDef,
  featMap,
  isPinned,
  isDraggingFeat,
  isDraggingClass,
  dropEval,
  compact = false,
}: DroppableFeatSlotBoxProps) {
  const dropId = `slot__${slot.level}__${slot.slotIndex}`
  const { isOver, setNodeRef } = useDroppable({
    id: dropId,
    disabled: isDraggingClass,
    data: {
      kind: 'feat_slot',
      slot,
      assignedFeat,
    },
  })

  const isSelf = dropEval?.mode === 'self'
  const isAvailable = Boolean(isDraggingFeat && dropEval && dropEval.allowed && !isSelf)
  const isUnavailable = Boolean(isDraggingFeat && dropEval && !dropEval.allowed && !isSelf)

  if (assignedFeat) {
    return (
      <Box
        ref={setNodeRef}
        sx={{
          display: 'inline-flex',
          borderRadius: 999,
          p: 0.25,
          border: '1.5px dashed',
          borderColor: isSelf
            ? 'rgba(255, 255, 255, 0.35)'
            : isAvailable
              ? 'success.main'
              : isUnavailable
                ? 'error.main'
                : 'transparent',
          bgcolor: isAvailable
            ? isOver
              ? 'rgba(76, 175, 80, 0.30)'
              : 'rgba(76, 175, 80, 0.15)'
            : isUnavailable
              ? isOver
                ? 'rgba(244, 67, 54, 0.28)'
                : 'rgba(244, 67, 54, 0.12)'
              : 'transparent',
          boxShadow:
            isOver && isAvailable
              ? '0 0 0 2px rgba(76, 175, 80, 0.55)'
              : isOver && isUnavailable
                ? '0 0 0 2px rgba(244, 67, 54, 0.5)'
                : 'none',
          opacity: isSelf ? 0.45 : isUnavailable ? 0.78 : 1,
          transition: 'all 120ms ease',
        }}
      >
        <DraggableFeatChip
          dragId={`feat__${assignedFeat.featId}__${slot.level}__${slot.slotIndex}`}
          feat={assignedFeat}
          slot={slot}
          def={assignedDef}
          featMap={featMap}
          isPinned={isPinned}
          isDraggingAny={isDraggingFeat || isDraggingClass}
          compact={compact}
        />
      </Box>
    )
  }

  return (
    <Tooltip
      disableHoverListener={isDraggingFeat || isDraggingClass}
      title={`Available empty feat slot (${slot.sourceLabel}) — drag any feat here`}
    >
      <Box
        ref={setNodeRef}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          minHeight: compact ? 30 : 32,
          px: compact ? 1 : 1.15,
          py: 0.25,
          borderRadius: 999,
          border: '1.5px dashed',
          borderColor: isAvailable
            ? 'success.main'
            : isUnavailable
              ? 'error.main'
              : slot.pool === 'any'
                ? 'rgba(144, 202, 249, 0.55)'
                : BONUS_FEAT_BORDER,
          bgcolor: isAvailable
            ? isOver
              ? 'rgba(76, 175, 80, 0.30)'
              : 'rgba(76, 175, 80, 0.14)'
            : isUnavailable
              ? isOver
                ? 'rgba(244, 67, 54, 0.28)'
                : 'rgba(244, 67, 54, 0.12)'
              : 'rgba(255, 255, 255, 0.03)',
          color: isAvailable
            ? 'success.light'
            : isUnavailable
              ? 'error.light'
              : 'text.secondary',
          boxShadow:
            isOver && isAvailable
              ? '0 0 0 2px rgba(76, 175, 80, 0.55)'
              : isOver && isUnavailable
                ? '0 0 0 2px rgba(244, 67, 54, 0.5)'
                : 'none',
          opacity: isUnavailable ? 0.85 : 1,
          cursor: isUnavailable ? 'not-allowed' : undefined,
          fontSize: compact ? '0.72rem' : '0.74rem',
          fontStyle: 'italic',
          whiteSpace: 'nowrap',
          transition: 'all 120ms ease',
        }}
      >
        <span>◦ Open {slot.sourceLabel}</span>
      </Box>
    </Tooltip>
  )
}

interface DroppableDraggableClassCellProps {
  level: number
  classId: ClassId
  classLevel: number
  isPinned: boolean
  isForced: boolean
  isDraggingClass: boolean
  isDraggingFeat: boolean
  swapEval: ClassSwapEvaluation | null
  onTogglePin: (level: number, classId: ClassId) => void
}

function DroppableDraggableClassCell({
  level,
  classId,
  classLevel,
  isPinned,
  isForced,
  isDraggingClass,
  isDraggingFeat,
  swapEval,
  onTogglePin,
}: DroppableDraggableClassCellProps) {
  const cls = CLASS_MAP[classId]
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: `class__${level}`,
    disabled: isForced,
    data: { kind: 'class', level, classId, classLevel },
  })
  const { isOver, setNodeRef: setDropRef } = useDroppable({
    id: `class_slot__${level}`,
    disabled: isDraggingFeat,
    data: { kind: 'class_slot', level, classId },
  })

  const isSelf = swapEval?.mode === 'self'
  const isAvailable = Boolean(isDraggingClass && swapEval && swapEval.mode === 'swap')
  const isUnavailable = Boolean(isDraggingClass && swapEval && swapEval.mode === 'invalid')

  return (
    <Stack direction="row" alignItems="center" gap={0.5} sx={{ flexWrap: 'nowrap' }}>
      <Box
        ref={setDropRef}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          borderRadius: 999,
          p: 0.25,
          border: '1.5px dashed',
          borderColor: isSelf
            ? 'rgba(255, 255, 255, 0.35)'
            : isAvailable
              ? 'success.main'
              : isUnavailable
                ? 'error.main'
                : 'transparent',
          bgcolor: isAvailable
            ? isOver
              ? 'rgba(76, 175, 80, 0.30)'
              : 'rgba(76, 175, 80, 0.15)'
            : isUnavailable
              ? isOver
                ? 'rgba(244, 67, 54, 0.28)'
                : 'rgba(244, 67, 54, 0.12)'
              : 'transparent',
          boxShadow:
            isOver && isAvailable
              ? '0 0 0 2px rgba(76, 175, 80, 0.55)'
              : isOver && isUnavailable
                ? '0 0 0 2px rgba(244, 67, 54, 0.5)'
                : 'none',
          opacity: isSelf ? 0.45 : isUnavailable ? 0.72 : 1,
          transition: 'all 120ms ease',
        }}
      >
        <Box
          ref={setDragRef}
          {...(isForced ? {} : attributes)}
          {...(isForced ? {} : listeners)}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            cursor: isForced ? 'default' : 'grab',
            opacity: isDragging ? 0.32 : 1,
          }}
        >
          <ClassChip classId={classId} label={`${cls.shortName} ${classLevel}`} iconSize={20} />
        </Box>
      </Box>

      <Tooltip title={isForced ? 'Forced by Iconic race' : isPinned ? 'Unpin level' : 'Pin class at this level'}>
        <span>
          <IconButton
            size="small"
            disabled={isForced}
            aria-label={
              isForced
                ? `Level ${level} ${cls.name} forced by Iconic race`
                : isPinned
                  ? `Unpin Level ${level} ${cls.name}`
                  : `Pin Level ${level} as ${cls.name}`
            }
            onClick={() => onTogglePin(level, classId)}
            sx={{ p: 0.25 }}
          >
            {isPinned ? (
              <LockIcon sx={{ fontSize: 15, color: 'primary.main' }} />
            ) : (
              <LockOpenIcon sx={{ fontSize: 15, color: 'text.disabled' }} />
            )}
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  )
}

export default function LevelPlanTable({
  config,
  result,
  onTogglePin,
  onSwapClassLevels,
  onSelectMilestoneLevel,
  onMoveFeatToSlot,
  onSwapFeatSlots,
  onClearClassPins,
  onClearFeatPins,
  onCopyShareUrl,
  showFeatsColumn = false,
}: LevelPlanTableProps) {
  const [copiedMd, setCopiedMd] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [showAbilities, setShowAbilities] = useState(false)
  const mdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const urlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [draggingFeat, setDraggingFeat] = useState<{
    feat: AssignedFeat
    slot: FeatSlot
    dropMap: Map<string, FeatSlotDropEvaluation>
  } | null>(null)
  const [draggingClass, setDraggingClass] = useState<{
    level: number
    classId: ClassId
    classLevel: number
    swapMap: Map<number, ClassSwapEvaluation>
  } | null>(null)
  const [hoveredStatus, setHoveredStatus] = useState<{ allowed: boolean; reason: string } | null>(null)

  useEffect(() => {
    return () => {
      if (mdTimerRef.current) clearTimeout(mdTimerRef.current)
      if (urlTimerRef.current) clearTimeout(urlTimerRef.current)
    }
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  )

  const skillIds: SkillId[] = useMemo(
    () => getSortedSkillIds(config.skillPriorities),
    [config.skillPriorities],
  )
  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
  const showSpare = result.totalSparePoints > 0
  const displayFeats =
    showFeatsColumn || result.rows.some((r) => r.feats.length > 0 || r.availableFeatSlots.length > 0)

  const featMap = useMemo(() => getAllFeatsMap(config.customFeats), [config.customFeats])
  const pinnedReqIndices = useMemo(() => {
    const set = new Set<number>()
    config.requiredFeats.forEach((f, idx) => {
      if (f.pinLevel !== undefined) set.add(idx)
    })
    return set
  }, [config.requiredFeats])
  const isAssignedFeatPinned = (feat?: AssignedFeat) =>
    Boolean(feat && feat.reqIndex !== undefined && pinnedReqIndices.has(feat.reqIndex))
  const hasUserClassPins = useMemo(
    () =>
      Object.entries(config.pinnedLevels).some(
        ([lv, cls]) => cls !== undefined && !(Number(lv) === 1 && forcedL1 && cls === forcedL1),
      ),
    [config.pinnedLevels, forcedL1],
  )

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { kind?: 'feat'; feat?: AssignedFeat; slot?: FeatSlot }
      | { kind?: 'class'; level?: number; classId?: ClassId; classLevel?: number }
      | undefined
    setHoveredStatus(null)
    if (data?.kind === 'feat' && data.feat && data.slot) {
      const dropMap = evaluateAllFeatSlotDrops(data.feat, data.slot, result.rows, config, featMap)
      setDraggingFeat({ feat: data.feat, slot: data.slot, dropMap })
      setDraggingClass(null)
    } else if (data?.kind === 'class' && data.level && data.classId && data.classLevel) {
      const swapMap = evaluateClassLevelSwaps(data.level, result, config, assignFeatsToSequence)
      setDraggingClass({
        level: data.level,
        classId: data.classId,
        classLevel: data.classLevel,
        swapMap,
      })
      setDraggingFeat(null)
    }
  }

  const handleDragOver = (event: DragOverEvent) => {
    const overData = event.over?.data.current as
      | { kind?: 'feat_slot'; slot?: FeatSlot; assignedFeat?: AssignedFeat }
      | { kind?: 'class_slot'; level?: number }
      | undefined

    let next: { allowed: boolean; reason: string } | null = null
    if (draggingFeat && overData?.kind === 'feat_slot' && overData.slot) {
      const ev = draggingFeat.dropMap.get(`${overData.slot.level}:${overData.slot.slotIndex}`)
      if (ev && ev.mode !== 'self') {
        next = { allowed: ev.allowed, reason: ev.reason }
      }
    } else if (draggingClass && overData?.kind === 'class_slot' && overData.level) {
      const ev = draggingClass.swapMap.get(overData.level)
      if (ev && ev.mode !== 'self' && ev.mode !== 'same_class') {
        next = { allowed: ev.allowed, reason: ev.reason }
      }
    }

    setHoveredStatus((prev) => {
      if (prev === next) return prev
      if (prev && next && prev.allowed === next.allowed && prev.reason === next.reason) return prev
      return next
    })
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const activeFeat = draggingFeat
    const activeClass = draggingClass
    const overData = event.over?.data.current as
      | { kind?: 'feat_slot'; slot?: FeatSlot; assignedFeat?: AssignedFeat }
      | { kind?: 'class_slot'; level?: number }
      | undefined

    setDraggingFeat(null)
    setDraggingClass(null)
    setHoveredStatus(null)

    if (activeFeat && overData?.kind === 'feat_slot' && overData.slot) {
      const ev = activeFeat.dropMap.get(`${overData.slot.level}:${overData.slot.slotIndex}`)
      if (!ev || !ev.allowed || ev.mode === 'self') return

      if (ev.mode === 'swap' && overData.assignedFeat) {
        onSwapFeatSlots?.(
          {
            featId: activeFeat.feat.featId,
            reqIndex: activeFeat.feat.reqIndex,
            level: activeFeat.slot.level,
            slotIndex: activeFeat.slot.slotIndex,
          },
          {
            featId: overData.assignedFeat.featId,
            reqIndex: overData.assignedFeat.reqIndex,
            level: overData.slot.level,
            slotIndex: overData.slot.slotIndex,
          },
        )
        return
      }
      if (ev.mode === 'move') {
        onMoveFeatToSlot?.(
          activeFeat.feat.featId,
          activeFeat.feat.reqIndex,
          overData.slot.level,
          overData.slot.slotIndex,
        )
      }
      return
    }

    if (activeClass && overData?.kind === 'class_slot' && overData.level) {
      const ev = activeClass.swapMap.get(overData.level)
      if (ev?.allowed && ev.mode === 'swap' && ev.swappedSeq) {
        onSwapClassLevels?.(
          activeClass.level,
          overData.level,
          ev.swappedSeq,
          ev.adjustedRequiredFeats,
        )
      }
    }
  }

  const handleCopyMd = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownExport(config, result, showAbilities))
      setCopiedMd(true)
      if (mdTimerRef.current) clearTimeout(mdTimerRef.current)
      mdTimerRef.current = setTimeout(() => setCopiedMd(false), 1800)
    } catch {
      // Ignore clipboard error
    }
  }

  const handleShareClick = async () => {
    const ok = await onCopyShareUrl()
    if (!ok) return
    setCopiedUrl(true)
    if (urlTimerRef.current) clearTimeout(urlTimerRef.current)
    urlTimerRef.current = setTimeout(() => setCopiedUrl(false), 1800)
  }

  if (!result.feasible) {
    return (
      <Paper sx={{ p: 2 }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          sx={{ mb: 1 }}
        >
          <Typography variant="subtitle1" fontWeight="bold">
            Optimization Result
          </Typography>
          <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
            {hasUserClassPins && onClearClassPins && (
              <Button
                size="small"
                variant="outlined"
                color="info"
                startIcon={<LockOpenIcon />}
                onClick={onClearClassPins}
                sx={{ textTransform: 'none' }}
              >
                Clear Class Pins
              </Button>
            )}
            {pinnedReqIndices.size > 0 && onClearFeatPins && (
              <Button
                size="small"
                variant="outlined"
                color="warning"
                startIcon={<LockOpenIcon />}
                onClick={onClearFeatPins}
                sx={{ textTransform: 'none' }}
              >
                Clear Feat Pins
              </Button>
            )}
          </Stack>
        </Stack>
        <Stack spacing={1}>
          {result.diagnostics.map((d) => (
            <Alert key={d} severity="error">
              {d}
            </Alert>
          ))}
        </Stack>
      </Paper>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setDraggingFeat(null)
        setDraggingClass(null)
        setHoveredStatus(null)
      }}
    >
      <Stack spacing={2}>
      {/* Summary Strip */}
      <Paper sx={{ p: 2 }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1.5}
          sx={{ mb: 1.5 }}
        >
          <Box>
            <Typography variant="subtitle1" fontWeight="bold">
              Optimized 1–20 Leveling Plan
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {result.totalPointsGranted} total skill pts · {result.totalEffectiveRanks} effective ranks ·
              Final BAB +{result.finalBab}
              {result.milestoneReachedLevel !== undefined && config.milestone
                ? ` · ${CLASS_MAP[config.milestone.classId].shortName} ${config.milestone.classLevel} at Lv ${result.milestoneReachedLevel}`
                : ''}
              {` · Solved in ${result.elapsedMs} ms (${result.solverMode === 'exact' ? 'Exact' : 'Beam+Swap'})`}
            </Typography>
          </Box>

          <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ContentCopyIcon />}
              onClick={handleCopyMd}
              sx={{ textTransform: 'none' }}
            >
              {copiedMd ? 'Copied Markdown!' : 'Copy Markdown'}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ShareIcon />}
              onClick={handleShareClick}
              sx={{ textTransform: 'none' }}
            >
              {copiedUrl ? 'Copied Link!' : 'Copy Share Link'}
            </Button>
          </Stack>
        </Stack>

        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
          {result.summaries.map((s) => {
            const met = s.achievedEffective >= s.targetRank
            return (
              <Chip
                key={s.skillId}
                size="small"
                color={met ? 'success' : 'warning'}
                variant={met ? 'filled' : 'outlined'}
                label={
                  <Stack component="span" direction="row" alignItems="center" gap={0.65}>
                    <SkillIcon skillId={s.skillId} size={20} />
                    <span>
                      {SKILL_MAP[s.skillId].name}: {s.achievedEffective} / {s.targetRank}
                    </span>
                    {met && <CheckCircleOutlineIcon sx={{ fontSize: 15 }} />}
                  </Stack>
                }
                sx={{ height: 30 }}
              />
            )
          })}
          {showSpare && (
            <Chip
              size="small"
              variant="outlined"
              label={`Spare: ${result.totalSparePoints} pt${result.totalSparePoints === 1 ? '' : 's'}`}
              sx={{ height: 30 }}
            />
          )}
        </Stack>
      </Paper>

      {/* Milestone Rush Trade-off Table */}
      {result.milestoneTradeoffs && result.milestoneTradeoffs.length > 1 && config.milestone && (
        <Paper sx={{ p: 2 }}>
          <Stack direction="row" alignItems="center" gap={0.75} sx={{ mb: 1 }}>
            <ClassIcon classId={config.milestone.classId} size={24} />
            <Typography variant="subtitle2" fontWeight="bold">
              Milestone Trade-Offs: Reaching {CLASS_MAP[config.milestone.classId].name}{' '}
              {config.milestone.classLevel} Earlier
            </Typography>
          </Stack>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>
                    {CLASS_MAP[config.milestone.classId].shortName} {config.milestone.classLevel} At
                  </TableCell>
                  {skillIds.map((sid) => (
                    <TableCell key={sid} align="center" sx={{ fontWeight: 700 }}>
                      <Stack direction="row" alignItems="center" justifyContent="center" gap={0.5}>
                        <SkillIcon skillId={sid} size={20} />
                        <span>{SKILL_MAP[sid].shortName}</span>
                      </Stack>
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontWeight: 700 }}>
                    Effective
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    Action
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.milestoneTradeoffs.map((row) => {
                  const isCurrent = result.milestoneReachedLevel === row.milestoneLevel
                  return (
                    <TableRow key={row.milestoneLevel} selected={isCurrent}>
                      <TableCell sx={{ fontWeight: 600 }}>Level {row.milestoneLevel}</TableCell>
                      {skillIds.map((sid) => {
                        const s = row.summaries.find((x) => x.skillId === sid)
                        return (
                          <TableCell key={sid} align="center">
                            {row.feasible && s ? s.achievedEffective : '—'}
                          </TableCell>
                        )
                      })}
                      <TableCell align="center" sx={{ fontWeight: 600 }}>
                        {row.feasible ? row.totalEffectiveRanks : 'Infeasible'}
                      </TableCell>
                      <TableCell align="right">
                        {row.feasible && onSelectMilestoneLevel && (
                          <Button
                            size="small"
                            variant={isCurrent ? 'contained' : 'text'}
                            onClick={() => onSelectMilestoneLevel(row.milestoneLevel)}
                            sx={{ textTransform: 'none', minWidth: 64 }}
                          >
                            {isCurrent ? 'Active' : 'Use'}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Main Level 1–20 Table */}
      <Paper sx={{ p: 2 }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          sx={{ mb: 1.25 }}
        >
          <Box>
            <Typography variant="subtitle2" fontWeight="bold">
              1–20 Leveling Timeline
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Drag classes or feats to customize order (only valid skill- &amp; feat-preserving swaps allowed) · Lock icon pins a class · Green = class skill / available · Amber = cross-class · Green corner dot = capped at level.
            </Typography>
          </Box>
          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
            {(draggingFeat || draggingClass) && (
              <>
                <Chip
                  size="small"
                  variant="outlined"
                  color="success"
                  label="Green = Available"
                  sx={{ height: 24, fontSize: '0.7rem', fontWeight: 600 }}
                />
                <Chip
                  size="small"
                  variant="outlined"
                  color="error"
                  label="Red = Unavailable"
                  sx={{ height: 24, fontSize: '0.7rem', fontWeight: 600 }}
                />
              </>
            )}
            <Button
              size="small"
              variant="outlined"
              startIcon={showAbilities ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              aria-expanded={showAbilities}
              aria-pressed={showAbilities}
              aria-controls="tr-leveling-timeline-table"
              onClick={() => setShowAbilities((v) => !v)}
              sx={{ textTransform: 'none' }}
            >
              {showAbilities ? 'Hide Abilities (6)' : 'Show Abilities (6)'}
            </Button>
            {hasUserClassPins && onClearClassPins && (
              <Button
                size="small"
                variant="outlined"
                color="info"
                startIcon={<LockOpenIcon />}
                onClick={onClearClassPins}
                sx={{ textTransform: 'none' }}
              >
                Clear Class Pins
              </Button>
            )}
            {pinnedReqIndices.size > 0 && onClearFeatPins && (
              <Button
                size="small"
                variant="outlined"
                color="warning"
                startIcon={<LockOpenIcon />}
                onClick={onClearFeatPins}
                sx={{ textTransform: 'none' }}
              >
                Clear Feat Pins
              </Button>
            )}
          </Stack>
        </Stack>

        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table id="tr-leveling-timeline-table" size="small" sx={{ minWidth: 780 }}>
            <TableHead sx={{ bgcolor: 'rgba(255, 255, 255, 0.03)' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, width: 48, whiteSpace: 'nowrap' }}>Lv</TableCell>
                <TableCell sx={{ fontWeight: 700, minWidth: 145, whiteSpace: 'nowrap' }}>Class</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, width: 56, whiteSpace: 'nowrap' }}>
                  BAB
                </TableCell>
                {showAbilities ? (
                  ABILITY_IDS.map((ab) => (
                    <TableCell key={ab} align="center" sx={{ fontWeight: 700, width: 78, whiteSpace: 'nowrap' }}>
                      {ABILITY_LABELS[ab]}
                    </TableCell>
                  ))
                ) : (
                  <TableCell align="center" sx={{ fontWeight: 700, width: 88, whiteSpace: 'nowrap' }}>
                    INT
                  </TableCell>
                )}
                <TableCell align="center" sx={{ fontWeight: 700, width: 52, whiteSpace: 'nowrap' }}>
                  Pts
                </TableCell>
                {skillIds.map((sid) => (
                  <TableCell key={sid} align="center" sx={{ fontWeight: 700, minWidth: 86, whiteSpace: 'nowrap' }}>
                    <Stack direction="row" alignItems="center" justifyContent="center" gap={0.5}>
                      <SkillIcon skillId={sid} size={20} />
                      <span>{SKILL_MAP[sid].shortName}</span>
                    </Stack>
                  </TableCell>
                ))}
                {showSpare && (
                  <TableCell align="center" sx={{ fontWeight: 700, width: 56, whiteSpace: 'nowrap' }}>
                    Spare
                  </TableCell>
                )}
                {displayFeats && (
                  <TableCell sx={{ fontWeight: 700, minWidth: 260, whiteSpace: 'nowrap' }}>Feats</TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {result.rows.map((row) => {
                const isPinned = Boolean(config.pinnedLevels[row.level]) || (row.level === 1 && Boolean(forcedL1))
                const isForced = row.level === 1 && Boolean(forcedL1)
                const isLv20 = row.level === 20
                const selectableFeats = row.feats.filter((f) => !f.isAutoGranted)
                const autoFeats = row.feats.filter((f) => f.isAutoGranted)
                const classSwapEval = draggingClass ? draggingClass.swapMap.get(row.level) ?? null : null

                return (
                  <TableRow
                    key={row.level}
                    hover
                    sx={
                      isLv20
                        ? {
                            borderTop: '2px solid rgba(144, 202, 249, 0.35)',
                            bgcolor: 'rgba(144, 202, 249, 0.04)',
                          }
                        : undefined
                    }
                  >
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {row.level}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <DroppableDraggableClassCell
                        level={row.level}
                        classId={row.classId}
                        classLevel={row.classLevel}
                        isPinned={isPinned}
                        isForced={isForced}
                        isDraggingClass={Boolean(draggingClass)}
                        isDraggingFeat={Boolean(draggingFeat)}
                        swapEval={classSwapEval}
                        onTogglePin={onTogglePin}
                      />
                    </TableCell>
                    <TableCell align="center" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      +{row.bab}
                    </TableCell>
                    {showAbilities ? (
                      ABILITY_IDS.map((ab) => {
                        const score = getAbilityScoreAtLevel(config, ab, row.level)
                        const isLevelUpPick =
                          (LEVEL_UP_MILESTONES as readonly number[]).includes(row.level) &&
                          config.levelUpAbilities[row.level as LevelUpMilestone] === ab
                        const mod = getAbilityModifier(score)
                        return (
                          <TableCell
                            key={ab}
                            align="center"
                            sx={{
                              whiteSpace: 'nowrap',
                              fontVariantNumeric: 'tabular-nums',
                              fontWeight: isLevelUpPick ? 700 : 400,
                              color: isLevelUpPick ? 'primary.light' : 'text.primary',
                              bgcolor: isLevelUpPick ? 'rgba(144, 202, 249, 0.08)' : undefined,
                            }}
                          >
                            {score} ({mod >= 0 ? `+${mod}` : mod})
                            {isLevelUpPick && (
                              <>
                                <Box
                                  component="span"
                                  aria-hidden="true"
                                  sx={{ ml: 0.4, fontSize: '0.65rem' }}
                                  title="Level-up +1 stat increase"
                                >
                                  ▲
                                </Box>
                                <Box component="span" sx={VISUALLY_HIDDEN_SX}>
                                  {' '}
                                  (+1 level-up)
                                </Box>
                              </>
                            )}
                          </TableCell>
                        )
                      })
                    ) : (
                      <TableCell align="center" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {row.effectiveInt} ({row.intMod >= 0 ? `+${row.intMod}` : row.intMod})
                      </TableCell>
                    )}
                    <TableCell align="center" sx={{ fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {row.skillPointsGranted}
                    </TableCell>

                    {skillIds.map((sid) => {
                      const sp = row.skillSpends[sid]
                      if (!sp) {
                        return (
                          <TableCell key={sid} align="center">
                            —
                          </TableCell>
                        )
                      }
                      const hasSpend = sp.pointsSpent > 0
                      const maxEffAtLv = Math.floor(sp.capHalf / 2)
                      const effAtLv = Math.floor(sp.cumulativeHalf / 2)
                      const isAtLv20Max = isLv20 && maxEffAtLv > 0 && effAtLv >= maxEffAtLv
                      const isAtLevelCap = !isLv20 && sp.capHalf > 0 && sp.cumulativeHalf >= sp.capHalf
                      const belowCapHalf = Math.max(0, sp.capHalf - sp.cumulativeHalf)
                      const bg = isAtLv20Max
                        ? 'rgba(76, 175, 80, 0.22)'
                        : !hasSpend
                          ? undefined
                          : sp.isClassSkillNow
                            ? 'rgba(76, 175, 80, 0.14)'
                            : 'rgba(255, 167, 38, 0.14)'

                      return (
                        <TableCell
                          key={sid}
                          align="center"
                          sx={{
                            position: 'relative',
                            bgcolor: bg,
                            px: 0.75,
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            ...(isAtLv20Max
                              ? { boxShadow: 'inset 0 0 0 1px rgba(102, 187, 106, 0.55)' }
                              : isAtLevelCap
                                ? { boxShadow: 'inset 0 0 0 1px rgba(102, 187, 106, 0.36)' }
                                : {}),
                          }}
                        >
                          {isAtLevelCap && (
                            <Box
                              component="span"
                              aria-hidden="true"
                              sx={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                bgcolor: 'success.main',
                              }}
                            />
                          )}
                          <Tooltip
                            title={`${SKILL_MAP[sid].name} — Cap at Lv ${row.level}: ${formatHalfRanks(sp.capHalf)} (${sp.isClassSkillNow ? 'Class skill: 1 pt/rank' : 'Cross-class: 2 pts/rank'})${
                              isAtLv20Max
                                ? ` · At Lv 20 MAX (${maxEffAtLv})`
                                : isAtLevelCap
                                  ? ` · Capped at Lv ${row.level}`
                                  : ` · ${formatHalfRanks(belowCapHalf)} below cap`
                            }`}
                          >
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Typography
                                variant="body2"
                                component="span"
                                fontWeight={hasSpend || isAtLv20Max ? 700 : 400}
                                color={isAtLv20Max ? 'success.light' : hasSpend ? 'text.primary' : 'text.secondary'}
                              >
                                {formatHalfRanks(sp.cumulativeHalf)}
                              </Typography>
                              {hasSpend && (
                                <Typography
                                  variant="caption"
                                  component="span"
                                  sx={{ ml: 0.4, color: sp.isClassSkillNow ? 'success.main' : 'warning.main' }}
                                >
                                  {sp.isClassSkillNow ? `+${sp.pointsSpent}` : `+${sp.pointsSpent}pt`}
                                </Typography>
                              )}
                              {isAtLv20Max && (
                                <Box
                                  component="span"
                                  sx={{
                                    ml: 0.5,
                                    px: 0.45,
                                    py: 0.05,
                                    borderRadius: 0.75,
                                    bgcolor: 'success.main',
                                    color: '#0a1f0c',
                                    fontSize: '0.6rem',
                                    fontWeight: 800,
                                    letterSpacing: 0.3,
                                    lineHeight: 1.2,
                                  }}
                                >
                                  MAX
                                </Box>
                              )}
                            </Box>
                          </Tooltip>
                          {isAtLevelCap && (
                            <Box component="span" sx={VISUALLY_HIDDEN_SX}>
                              {' '}
                              (capped at level)
                            </Box>
                          )}
                        </TableCell>
                      )
                    })}

                    {showSpare && (
                      <TableCell
                        align="center"
                        sx={{
                          color: row.sparePoints > 0 ? 'info.main' : 'text.disabled',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {row.sparePoints > 0 ? `+${row.sparePoints}` : '—'}
                      </TableCell>
                    )}

                    {displayFeats && (
                      <TableCell>
                        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.5}>
                          {row.availableFeatSlots.map((sl) => {
                            const assigned = selectableFeats.find((f) => f.slotIndex === sl.slotIndex)
                            const dropEval = draggingFeat
                              ? draggingFeat.dropMap.get(`${sl.level}:${sl.slotIndex}`) ?? null
                              : null
                            return (
                              <DroppableFeatSlotBox
                                key={`slot-${sl.level}-${sl.slotIndex}`}
                                slot={sl}
                                assignedFeat={assigned}
                                assignedDef={assigned ? featMap.get(assigned.featId) : undefined}
                                featMap={featMap}
                                isPinned={isAssignedFeatPinned(assigned)}
                                isDraggingFeat={Boolean(draggingFeat)}
                                isDraggingClass={Boolean(draggingClass)}
                                dropEval={dropEval}
                                compact
                              />
                            )
                          })}
                          {autoFeats.map((f, idx) => (
                            <FeatTooltip
                              key={`auto-${f.featId}-${idx}`}
                              feat={featMap.get(f.featId)}
                              featMap={featMap}
                              disabled={Boolean(draggingFeat || draggingClass)}
                              assignmentNote={`Auto-granted at Lv ${f.level} (${f.sourceLabel})`}
                            >
                              <Chip
                                size="small"
                                variant="outlined"
                                label={
                                  <Stack component="span" direction="row" alignItems="center" gap={0.55}>
                                    <FeatIcon
                                      featId={f.featId}
                                      category={featMap.get(f.featId)?.category}
                                      size={20}
                                    />
                                    <span>{f.featName} (Auto)</span>
                                  </Stack>
                                }
                                sx={{ height: 30, fontSize: '0.75rem' }}
                              />
                            </FeatTooltip>
                          ))}
                        </Stack>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      </Stack>

      <DragOverlay dropAnimation={null}>
        {draggingFeat || draggingClass ? (
          <Stack spacing={0.5} alignItems="flex-start" sx={{ pointerEvents: 'none' }}>
            {draggingFeat && (
              <FeatPillVisual
                feat={draggingFeat.feat}
                def={featMap.get(draggingFeat.feat.featId)}
                isPinned={isAssignedFeatPinned(draggingFeat.feat)}
                isOverlay
              />
            )}
            {draggingClass && (
              <Box sx={{ boxShadow: 6, borderRadius: 999 }}>
                <ClassChip
                  classId={draggingClass.classId}
                  label={`${CLASS_MAP[draggingClass.classId].shortName} ${draggingClass.classLevel}`}
                  iconSize={20}
                />
              </Box>
            )}
            {hoveredStatus && (
              <Paper
                elevation={6}
                sx={{
                  px: 1.1,
                  py: 0.35,
                  borderRadius: 1,
                  bgcolor: hoveredStatus.allowed ? 'rgba(27, 94, 32, 0.95)' : 'rgba(183, 28, 28, 0.95)',
                  color: '#fff',
                  border: '1px solid',
                  borderColor: hoveredStatus.allowed ? 'success.light' : 'error.light',
                  maxWidth: 320,
                }}
              >
                <Typography variant="caption" fontWeight={700} sx={{ lineHeight: 1.25 }}>
                  {hoveredStatus.allowed ? `✓ ${hoveredStatus.reason}` : `✗ ${hoveredStatus.reason}`}
                </Typography>
              </Paper>
            )}
          </Stack>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
