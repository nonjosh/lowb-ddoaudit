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
import TableRowsIcon from '@mui/icons-material/TableRows'
import TuneIcon from '@mui/icons-material/Tune'
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess'
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore'
import ViewColumnIcon from '@mui/icons-material/ViewColumn'
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Popover,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react'

import {
  ABILITY_LABELS,
  CLASS_MAP,
  EPIC_LEVEL_UP_MILESTONES,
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
  type AbilityDisplayMode,
  type LevelRange,
  buildMarkdownExport,
  buildTimelineSegments,
  formatHalfRanks,
  formatLevelRange,
  getFeatRequiredAbilityIds,
  getSortedSkillIds,
  getVisibleAbilityIds,
  isRangeFullyCollapsed,
  mergeLevelRanges,
  subtractLevelRange,
  summarizeRangeClasses,
} from '@/domains/trPlanner/planExport'
import {
  type ClassSwapEvaluation,
  evaluateClassLevelSwaps,
} from '@/domains/trPlanner/skillSolver'
import type {
  AbilityId,
  AnyLevelUpMilestone,
  AssignedFeat,
  ClassId,
  DdoFeatDef,
  FeatSlot,
  LevelAllocationRow,
  LevelUpMilestone,
  RequiredFeatEntry,
  SkillId,
  TrPlanResult,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import FeatTooltip from './FeatTooltip'
import {
  AbilityIcon,
  ClassChip,
  FeatIcon,
  SkillIcon,
  getFeatPoolStyle,
} from './TrPlannerIcons'

export interface SwapFeatRef {
  featId: string
  reqIndex?: number
  takenIndex?: number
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
    adjustedTakenFeatPins?: Array<{ level: number; slotIndex: number } | null>,
  ) => void
  onMoveFeatToSlot?: (
    featId: string,
    reqIndex: number | undefined,
    targetLevel: number,
    targetSlotIndex: number,
    takenIndex?: number,
  ) => void
  onSwapFeatSlots?: (featA: SwapFeatRef, featB: SwapFeatRef) => void
  onClearClassPins?: () => void
  onClearFeatPins?: () => void
  onEditProgress?: () => void
  onClearProgress?: () => void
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

const STICKY_LABEL_CELL_SX = {
  position: 'sticky',
  left: 0,
  zIndex: 2,
  bgcolor: 'background.paper',
  borderRight: '1px solid',
  borderRightColor: 'divider',
  minWidth: 150,
  whiteSpace: 'nowrap',
} as const

const LV20_COL_SX = {
  borderLeft: '2px solid rgba(144, 202, 249, 0.35)',
  bgcolor: 'rgba(144, 202, 249, 0.04)',
} as const

const VIEW_TOGGLE_BTN_SX = {
  height: 28,
  px: 1,
  py: 0,
  textTransform: 'none',
  fontSize: '0.74rem',
  fontWeight: 600,
  lineHeight: 1,
} as const

function SkillSpendCell({
  sid,
  row,
  isLv20,
  isLv20Col = false,
}: {
  sid: SkillId
  row: LevelAllocationRow
  isLv20: boolean
  isLv20Col?: boolean
}) {
  const sp = row.skillSpends[sid]
  if (!sp) {
    return (
      <TableCell align="center" sx={isLv20Col ? LV20_COL_SX : undefined}>
        —
      </TableCell>
    )
  }
  const hasSpend = sp.pointsSpent > 0
  const maxEffAtLv = Math.floor(sp.capHalf / 2)
  const effAtLv = Math.floor(sp.cumulativeHalf / 2)
  const isCapped = isLv20
    ? maxEffAtLv > 0 && effAtLv >= maxEffAtLv
    : sp.capHalf > 0 && sp.cumulativeHalf >= sp.capHalf
  const belowCapHalf = Math.max(0, sp.capHalf - sp.cumulativeHalf)
  const bg = !hasSpend
    ? isLv20Col
      ? 'rgba(144, 202, 249, 0.04)'
      : undefined
    : sp.isClassSkillNow
      ? 'rgba(76, 175, 80, 0.14)'
      : 'rgba(255, 167, 38, 0.14)'

  return (
    <TableCell
      align="center"
      sx={{
        position: 'relative',
        bgcolor: bg,
        px: 0.6,
        pt: 1.25,
        pb: 0.5,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        ...(isLv20Col ? { borderLeft: '2px solid rgba(144, 202, 249, 0.35)' } : {}),
      }}
    >
      {isCapped && (
        <Box
          component="span"
          aria-hidden="true"
          sx={{
            position: 'absolute',
            top: 2,
            right: 3,
            fontSize: '0.5rem',
            fontWeight: 800,
            letterSpacing: 0.2,
            lineHeight: 1,
            color: 'success.main',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          MAX
        </Box>
      )}
      <Tooltip
        title={`${SKILL_MAP[sid].name} — Cap at Lv ${row.level}: ${formatHalfRanks(sp.capHalf)} (${sp.isClassSkillNow ? 'Class skill: 1 pt/rank' : 'Cross-class: 2 pts/rank'})${
          isCapped
            ? isLv20
              ? ` · At Lv 20 MAX (${maxEffAtLv})`
              : ` · Capped at Lv ${row.level}`
            : ` · ${formatHalfRanks(belowCapHalf)} below cap`
        }`}
      >
        <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
          <Typography
            variant="body2"
            component="span"
            fontWeight={hasSpend || (isLv20 && isCapped) ? 700 : 400}
            color={isLv20 && isCapped ? 'success.light' : hasSpend ? 'text.primary' : 'text.secondary'}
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
        </Box>
      </Tooltip>
      {isCapped && (
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {' '}
          (max at level)
        </Box>
      )}
    </TableCell>
  )
}

function AbilityScoreCell({
  config,
  ab,
  level,
  isLv20Col = false,
  compact = false,
  isCompleted = false,
  isBoundary = false,
}: {
  config: TrPlannerConfig
  ab: AbilityId
  level: number
  isLv20Col?: boolean
  compact?: boolean
  isCompleted?: boolean
  isBoundary?: boolean
}) {
  const score = getAbilityScoreAtLevel(config, ab, level)
  const isHeroicMilestone = (LEVEL_UP_MILESTONES as readonly number[]).includes(level)
  const isEpicMilestone = (EPIC_LEVEL_UP_MILESTONES as readonly number[]).includes(level)
  const pickedAb = isHeroicMilestone
    ? config.levelUpAbilities[level as LevelUpMilestone]
    : isEpicMilestone
      ? (config.levelUpAbilities[level as AnyLevelUpMilestone] ?? config.levelUpAbilities[20])
      : undefined
  const isLevelUpPick = pickedAb === ab
  const mod = getAbilityModifier(score)
  return (
    <TableCell
      align="center"
      sx={{
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        ...(compact ? { px: 0.35, fontSize: '0.78rem' } : {}),
        fontWeight: isLevelUpPick ? 700 : 400,
        color: isLevelUpPick ? 'primary.light' : 'text.primary',
        bgcolor: isLevelUpPick
          ? 'rgba(144, 202, 249, 0.10)'
          : isCompleted
            ? 'rgba(156, 39, 176, 0.06)'
            : isLv20Col
              ? 'rgba(144, 202, 249, 0.04)'
              : undefined,
        ...(isBoundary ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' } : {}),
        ...(isLv20Col ? { borderLeft: '2px solid rgba(144, 202, 249, 0.35)' } : {}),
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
}

const LEVEL_NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1)

interface FeatPillVisualProps {
  feat: AssignedFeat
  def?: DdoFeatDef
  isPinned: boolean
  compact?: boolean
  isOverlay?: boolean
}

function FeatPillVisual({ feat, def, isPinned, compact = false, isOverlay = false }: FeatPillVisualProps) {
  const isGeneral = feat.pool === 'any'
  const poolStyle = getFeatPoolStyle(feat.pool)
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
        bgcolor: feat.isAlreadyTaken && isGeneral ? 'secondary.dark' : poolStyle.bg,
        color: feat.isAlreadyTaken && isGeneral ? '#ffffff' : poolStyle.text,
        border: feat.isAlreadyTaken
          ? '1px solid rgba(186, 104, 200, 0.7)'
          : poolStyle.isHighTier
            ? `1.5px solid ${poolStyle.border}`
            : '1px solid rgba(0, 0, 0, 0.22)',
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
      assignmentNote={
        feat.isAlreadyTaken
          ? `Already taken at Lv ${feat.level} · ${feat.sourceLabel}${isPinned ? ' (Pinned)' : ''} — drag to reorder within completed levels`
          : `Learned at Lv ${feat.level} · ${feat.sourceLabel}${isPinned ? ' (Pinned)' : ''}`
      }
    >
      <Box
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        sx={{
          display: 'inline-flex',
          opacity: isDragging ? 0.32 : 1,
          transition: 'opacity 120ms ease',
          touchAction: 'none',
          userSelect: 'none',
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

  const poolStyle = getFeatPoolStyle(slot.pool)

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
              : poolStyle.emptyBorder,
          bgcolor: isAvailable
            ? isOver
              ? 'rgba(76, 175, 80, 0.30)'
              : 'rgba(76, 175, 80, 0.14)'
            : isUnavailable
              ? isOver
                ? 'rgba(244, 67, 54, 0.28)'
                : 'rgba(244, 67, 54, 0.12)'
              : poolStyle.emptyBg,
          color: isAvailable
            ? 'success.light'
            : isUnavailable
              ? 'error.light'
              : poolStyle.isHighTier
                ? poolStyle.accent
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
  isCompleted?: boolean
  isDraggingClass: boolean
  isDraggingFeat: boolean
  swapEval: ClassSwapEvaluation | null
  onTogglePin: (level: number, classId: ClassId) => void
  compact?: boolean
}

function DroppableDraggableClassCell({
  level,
  classId,
  classLevel,
  isPinned,
  isForced,
  isCompleted = false,
  isDraggingClass,
  isDraggingFeat,
  swapEval,
  onTogglePin,
  compact = false,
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
  const isWarning = Boolean(isDraggingClass && swapEval && swapEval.mode === 'swap_warn')
  const isUnavailable = Boolean(isDraggingClass && swapEval && swapEval.mode === 'invalid')

  return (
    <Stack
      direction={compact ? 'column' : 'row'}
      alignItems="center"
      justifyContent={compact ? 'flex-start' : 'center'}
      gap={compact ? 0.25 : 0.5}
      sx={{ flexWrap: 'nowrap' }}
    >
      <Box
        ref={setDropRef}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          borderRadius: compact ? 2 : 999,
          p: 0.25,
          border: '1.5px dashed',
          borderColor: isSelf
            ? 'rgba(255, 255, 255, 0.35)'
            : isAvailable
              ? 'success.main'
              : isWarning
                ? 'warning.main'
                : isUnavailable
                  ? 'error.main'
                  : 'transparent',
          bgcolor: isAvailable
            ? isOver
              ? 'rgba(76, 175, 80, 0.30)'
              : 'rgba(76, 175, 80, 0.15)'
            : isWarning
              ? isOver
                ? 'rgba(255, 167, 38, 0.30)'
                : 'rgba(255, 167, 38, 0.15)'
              : isUnavailable
                ? isOver
                  ? 'rgba(244, 67, 54, 0.28)'
                  : 'rgba(244, 67, 54, 0.12)'
                : 'transparent',
          boxShadow:
            isOver && isAvailable
              ? '0 0 0 2px rgba(76, 175, 80, 0.55)'
              : isOver && isWarning
                ? '0 0 0 2px rgba(255, 167, 38, 0.55)'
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
            touchAction: isForced ? undefined : 'none',
            userSelect: 'none',
          }}
        >
          <ClassChip
            classId={classId}
            label={`${cls.shortName} ${classLevel}`}
            iconSize={20}
            stacked={compact}
          />
        </Box>
      </Box>

      {!isCompleted && (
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
      )}
    </Stack>
  )
}

export default function LevelPlanTable({
  config,
  result,
  onTogglePin,
  onSwapClassLevels,
  onMoveFeatToSlot,
  onSwapFeatSlots,
  onClearClassPins,
  onClearFeatPins,
  onEditProgress,
  onClearProgress,
  onCopyShareUrl,
  showFeatsColumn = false,
}: LevelPlanTableProps) {
  const [copiedMd, setCopiedMd] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [abilityMode, setAbilityMode] = useState<AbilityDisplayMode>('feat')
  const [epicExpanded, setEpicExpanded] = useState(true)
  const [skillsLayout, setSkillsLayout] = useState<'columns' | 'rows'>('columns')
  const [hoveredCol, setHoveredCol] = useState<number | null>(null)
  const [collapsedRanges, setCollapsedRanges] = useState<LevelRange[]>([])
  const [collapseAnchor, setCollapseAnchor] = useState<HTMLElement | null>(null)
  const [rangeStart, setRangeStart] = useState<number>(1)
  const [rangeEnd, setRangeEnd] = useState<number>(10)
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
  const draggingFeatRef = useRef(draggingFeat)
  const draggingClassRef = useRef(draggingClass)
  const [hoveredStatus, setHoveredStatus] = useState<{
    status: 'ok' | 'warn' | 'error'
    reason: string
  } | null>(null)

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
    () => getSortedSkillIds(config.skillPriorities, config.classSplit),
    [config.skillPriorities, config.classSplit],
  )
  const forcedL1 = RACE_MAP[config.raceId].forcedLevel1ClassId
  const showSpare = result.totalSparePoints > 0
  const displayFeats =
    showFeatsColumn || result.rows.some((r) => r.feats.length > 0 || r.availableFeatSlots.length > 0)

  const featMap = useMemo(() => getAllFeatsMap(config.customFeats), [config.customFeats])
  const featRequiredAbilities = useMemo(
    () => getFeatRequiredAbilityIds(config, featMap),
    [config, featMap],
  )
  const visibleAbilities = useMemo(
    () => getVisibleAbilityIds(abilityMode, featRequiredAbilities),
    [abilityMode, featRequiredAbilities],
  )
  const pinnedReqIndices = useMemo(() => {
    const set = new Set<number>()
    config.requiredFeats.forEach((f, idx) => {
      if (f.pinLevel !== undefined) set.add(idx)
    })
    return set
  }, [config.requiredFeats])
  const pinnedTakenIndices = useMemo(() => {
    const set = new Set<number>()
    const pins = config.currentProgress?.takenFeatPins
    if (pins) {
      pins.forEach((p, idx) => {
        if (p !== null) set.add(idx)
      })
    }
    return set
  }, [config.currentProgress])
  const totalPinnedFeats = pinnedReqIndices.size + pinnedTakenIndices.size
  const isAssignedFeatPinned = (feat?: AssignedFeat) =>
    Boolean(
      feat &&
        ((feat.reqIndex !== undefined && pinnedReqIndices.has(feat.reqIndex)) ||
          (feat.takenIndex !== undefined && pinnedTakenIndices.has(feat.takenIndex))),
    )
  const userClassPinCount = useMemo(
    () =>
      Object.entries(config.pinnedLevels).filter(
        ([lv, cls]) => cls !== undefined && !(Number(lv) === 1 && forcedL1 && cls === forcedL1),
      ).length,
    [config.pinnedLevels, forcedL1],
  )
  const currentProgress = config.currentProgress
  const takenSummaryLabel = useMemo(() => {
    if (!currentProgress) return ''
    return config.classSplit
      .filter((e) => (currentProgress.takenClassLevels[e.classId] ?? 0) > 0)
      .map((e) => `${currentProgress.takenClassLevels[e.classId]} ${CLASS_MAP[e.classId].shortName}`)
      .join(' / ')
  }, [config.classSplit, currentProgress])

  const handleHeaderMouseMove = (e: MouseEvent<HTMLTableSectionElement>) => {
    if (draggingFeatRef.current || draggingClassRef.current) return
    const target = e.target
    if (!(target instanceof Node) || !e.currentTarget.contains(target)) return
    const th = target instanceof Element ? target.closest('th') : null
    if (!th) {
      if (hoveredCol !== null) setHoveredCol(null)
      return
    }
    const colIdx = th.cellIndex + 1
    if (skillsLayout === 'rows' && colIdx === 1) {
      if (hoveredCol !== null) setHoveredCol(null)
      return
    }
    if (hoveredCol !== colIdx) setHoveredCol(colIdx)
  }

  const timelineSegments = useMemo(
    () => buildTimelineSegments(result.rows, collapsedRanges),
    [result.rows, collapsedRanges],
  )
  const visibleRowCount = useMemo(
    () => timelineSegments.filter((s) => s.kind === 'row').length,
    [timelineSegments],
  )
  const collapsedColCount = timelineSegments.length - visibleRowCount

  const handleCollapseRange = (start: number, end: number) => {
    setHoveredCol(null)
    setCollapsedRanges((prev) => mergeLevelRanges([...prev, { start, end }]))
  }

  const handleExpandRange = (target: LevelRange) => {
    setHoveredCol(null)
    setCollapsedRanges((prev) =>
      prev.filter((r) => !(r.start === target.start && r.end === target.end)),
    )
  }

  const handleTogglePresetRange = (start: number, end: number) => {
    setHoveredCol(null)
    if (isRangeFullyCollapsed(collapsedRanges, start, end)) {
      setCollapsedRanges((prev) => subtractLevelRange(prev, start, end))
    } else {
      setCollapsedRanges((prev) => mergeLevelRanges([...prev, { start, end }]))
    }
  }

  const handleExpandAllRanges = () => {
    setHoveredCol(null)
    setCollapsedRanges([])
  }

  const colHoverSx =
    hoveredCol !== null
      ? {
          [`& thead th:nth-child(${hoveredCol}), & tbody tr:not([data-collapsed-row="true"]) td:nth-child(${hoveredCol})`]:
            {
              backgroundImage:
                'linear-gradient(rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.08))',
            },
        }
      : undefined

  const handleDragStart = (event: DragStartEvent) => {
    setHoveredCol(null)
    const data = event.active.data.current as
      | { kind?: 'feat'; feat?: AssignedFeat; slot?: FeatSlot }
      | { kind?: 'class'; level?: number; classId?: ClassId; classLevel?: number }
      | undefined
    setHoveredStatus(null)
    if (data?.kind === 'feat' && data.feat && data.slot) {
      const dropMap = evaluateAllFeatSlotDrops(
        data.feat,
        data.slot,
        result.rows,
        config,
        featMap,
        result.epicRows ?? [],
      )
      const nextFeat = { feat: data.feat, slot: data.slot, dropMap }
      draggingFeatRef.current = nextFeat
      draggingClassRef.current = null
      setDraggingFeat(nextFeat)
      setDraggingClass(null)
    } else if (data?.kind === 'class' && data.level && data.classId && data.classLevel) {
      const swapMap = evaluateClassLevelSwaps(data.level, result, config, assignFeatsToSequence)
      const nextClass = {
        level: data.level,
        classId: data.classId,
        classLevel: data.classLevel,
        swapMap,
      }
      draggingClassRef.current = nextClass
      draggingFeatRef.current = null
      setDraggingClass(nextClass)
      setDraggingFeat(null)
    }
  }

  const handleDragOver = (event: DragOverEvent) => {
    const overData = event.over?.data.current as
      | { kind?: 'feat_slot'; slot?: FeatSlot; assignedFeat?: AssignedFeat }
      | { kind?: 'class_slot'; level?: number }
      | undefined

    const activeFeat = draggingFeatRef.current ?? draggingFeat
    const activeClass = draggingClassRef.current ?? draggingClass
    let next: { status: 'ok' | 'warn' | 'error'; reason: string } | null = null
    if (activeFeat && overData?.kind === 'feat_slot' && overData.slot) {
      const ev = activeFeat.dropMap.get(`${overData.slot.level}:${overData.slot.slotIndex}`)
      if (ev && ev.mode !== 'self') {
        next = { status: ev.allowed ? 'ok' : 'error', reason: ev.reason }
      }
    } else if (activeClass && overData?.kind === 'class_slot' && overData.level) {
      const ev = activeClass.swapMap.get(overData.level)
      if (ev && ev.mode !== 'self' && ev.mode !== 'same_class') {
        next = {
          status: ev.mode === 'swap_warn' ? 'warn' : ev.allowed ? 'ok' : 'error',
          reason: ev.reason,
        }
      }
    }

    setHoveredStatus((prev) => {
      if (prev === next) return prev
      if (prev && next && prev.status === next.status && prev.reason === next.reason) return prev
      return next
    })
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const activeFeat = draggingFeatRef.current ?? draggingFeat
    const activeClass = draggingClassRef.current ?? draggingClass
    const overData = event.over?.data.current as
      | { kind?: 'feat_slot'; slot?: FeatSlot; assignedFeat?: AssignedFeat }
      | { kind?: 'class_slot'; level?: number }
      | undefined

    draggingFeatRef.current = null
    draggingClassRef.current = null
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
            takenIndex: activeFeat.feat.takenIndex,
            level: activeFeat.slot.level,
            slotIndex: activeFeat.slot.slotIndex,
          },
          {
            featId: overData.assignedFeat.featId,
            reqIndex: overData.assignedFeat.reqIndex,
            takenIndex: overData.assignedFeat.takenIndex,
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
          activeFeat.feat.takenIndex,
        )
      }
      return
    }

    if (activeClass && overData?.kind === 'class_slot' && overData.level) {
      const ev = activeClass.swapMap.get(overData.level)
      if (ev?.allowed && (ev.mode === 'swap' || ev.mode === 'swap_warn') && ev.swappedSeq) {
        onSwapClassLevels?.(
          activeClass.level,
          overData.level,
          ev.swappedSeq,
          ev.adjustedRequiredFeats,
          ev.adjustedTakenFeatPins,
        )
      }
    }
  }

  const handleCopyMd = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownExport(config, result, abilityMode))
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
            {userClassPinCount > 0 && onClearClassPins && (
              <Tooltip title="Clear all manual class pins">
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  icon={<LockIcon sx={{ fontSize: 14 }} />}
                  label={`${userClassPinCount} Class Pin${userClassPinCount === 1 ? '' : 's'}`}
                  onDelete={onClearClassPins}
                  sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
                />
              </Tooltip>
            )}
            {totalPinnedFeats > 0 && onClearFeatPins && (
              <Tooltip title="Clear all manual feat pins">
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  icon={<LockIcon sx={{ fontSize: 14 }} />}
                  label={`${totalPinnedFeats} Feat Pin${totalPinnedFeats === 1 ? '' : 's'}`}
                  onDelete={onClearFeatPins}
                  sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
                />
              </Tooltip>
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
        draggingFeatRef.current = null
        draggingClassRef.current = null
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
              {currentProgress
                ? `${result.totalPointsGranted} remaining skill pts (Lv ${currentProgress.currentLevel + 1}–20)`
                : `${result.totalPointsGranted} total skill pts`}{' '}
              · {result.totalEffectiveRanks} effective ranks · Final BAB +{result.finalBab}
              {` · Solved in ${result.elapsedMs} ms (${result.solverMode === 'exact' ? 'Exact' : 'Beam+Swap'})`}
            </Typography>
          </Box>

          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
            {currentProgress && (
              <Chip
                size="small"
                color="secondary"
                variant="outlined"
                icon={<LockIcon sx={{ fontSize: 14 }} />}
                label={`Resuming from Lv ${currentProgress.currentLevel} (${takenSummaryLabel})`}
                onClick={onEditProgress}
                onDelete={onClearProgress}
                sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
              />
            )}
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

      {/* Main Level 1–20 Table */}
      <Paper sx={{ p: 2 }}>
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1.25}
          sx={{ mb: 1 }}
        >
          <Typography variant="subtitle2" fontWeight="bold">
            1–20 Leveling Timeline
          </Typography>

          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
            {userClassPinCount > 0 && onClearClassPins && (
              <Tooltip title="Clear all manual class pins">
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  icon={<LockIcon sx={{ fontSize: 14 }} />}
                  label={`${userClassPinCount} Class Pin${userClassPinCount === 1 ? '' : 's'}`}
                  onDelete={onClearClassPins}
                  sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
                />
              </Tooltip>
            )}
            {totalPinnedFeats > 0 && onClearFeatPins && (
              <Tooltip title="Clear all manual feat pins">
                <Chip
                  size="small"
                  color="warning"
                  variant="outlined"
                  icon={<LockIcon sx={{ fontSize: 14 }} />}
                  label={`${totalPinnedFeats} Feat Pin${totalPinnedFeats === 1 ? '' : 's'}`}
                  onDelete={onClearFeatPins}
                  sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
                />
              </Tooltip>
            )}
            {collapsedRanges.map((r) => (
              <Tooltip key={`chip-col-${r.start}-${r.end}`} title={`Expand ${formatLevelRange(r)}`}>
                <Chip
                  size="small"
                  color="secondary"
                  variant="outlined"
                  icon={<UnfoldMoreIcon sx={{ fontSize: 14 }} />}
                  label={formatLevelRange(r)}
                  onClick={() => handleExpandRange(r)}
                  onDelete={() => handleExpandRange(r)}
                  sx={{ height: 28, fontSize: '0.73rem', fontWeight: 600 }}
                />
              </Tooltip>
            ))}

            <ToggleButton
              size="small"
              value="collapse"
              selected={collapsedRanges.length > 0 || Boolean(collapseAnchor)}
              color="primary"
              aria-haspopup="true"
              aria-expanded={Boolean(collapseAnchor)}
              aria-controls={collapseAnchor ? 'tr-collapse-ranges-popover' : undefined}
              onClick={(e) => setCollapseAnchor(e.currentTarget)}
              sx={VIEW_TOGGLE_BTN_SX}
            >
              <Tooltip title="Collapse or expand specific level ranges">
                <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                  <UnfoldLessIcon sx={{ fontSize: 16 }} />
                  <span>
                    {collapsedRanges.length > 0 ? `Collapse (${collapsedRanges.length})` : 'Collapse'}
                  </span>
                </Stack>
              </Tooltip>
            </ToggleButton>
            <Popover
              id="tr-collapse-ranges-popover"
              open={Boolean(collapseAnchor)}
              anchorEl={collapseAnchor}
              onClose={() => setCollapseAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <Stack spacing={1.5} sx={{ p: 1.75, width: 290 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  Collapse Level Ranges
                </Typography>

                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                    Quick ranges
                  </Typography>
                  <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.6}>
                    {currentProgress && (
                      <Chip
                        size="small"
                        clickable
                        color={
                          isRangeFullyCollapsed(collapsedRanges, 1, currentProgress.currentLevel)
                            ? 'secondary'
                            : 'default'
                        }
                        variant={
                          isRangeFullyCollapsed(collapsedRanges, 1, currentProgress.currentLevel)
                            ? 'filled'
                            : 'outlined'
                        }
                        label={`Completed (Lv 1–${currentProgress.currentLevel})`}
                        onClick={() => handleTogglePresetRange(1, currentProgress.currentLevel)}
                      />
                    )}
                    {(
                      [
                        [1, 5],
                        [1, 10],
                      ] as const
                    ).map(([s, e]) => {
                      const active = isRangeFullyCollapsed(collapsedRanges, s, e)
                      return (
                        <Chip
                          key={`preset-${s}-${e}`}
                          size="small"
                          clickable
                          color={active ? 'primary' : 'default'}
                          variant={active ? 'filled' : 'outlined'}
                          label={`Lv ${s}–${e}`}
                          onClick={() => handleTogglePresetRange(s, e)}
                        />
                      )
                    })}
                  </Stack>
                </Box>

                <Divider />

                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                    Custom range
                  </Typography>
                  <Stack direction="row" alignItems="center" gap={0.75}>
                    <FormControl size="small" sx={{ flex: 1 }}>
                      <InputLabel id="tr-collapse-from-label">From</InputLabel>
                      <Select
                        labelId="tr-collapse-from-label"
                        label="From"
                        value={rangeStart}
                        onChange={(e) => {
                          const next = Number(e.target.value)
                          setRangeStart(next)
                          if (next > rangeEnd) setRangeEnd(next)
                        }}
                      >
                        {LEVEL_NUMBERS.map((lv) => (
                          <MenuItem key={lv} value={lv}>
                            Lv {lv}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ flex: 1 }}>
                      <InputLabel id="tr-collapse-to-label">To</InputLabel>
                      <Select
                        labelId="tr-collapse-to-label"
                        label="To"
                        value={rangeEnd}
                        onChange={(e) => {
                          const next = Number(e.target.value)
                          setRangeEnd(next)
                          if (next < rangeStart) setRangeStart(next)
                        }}
                      >
                        {LEVEL_NUMBERS.map((lv) => (
                          <MenuItem key={lv} value={lv}>
                            Lv {lv}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => handleCollapseRange(rangeStart, rangeEnd)}
                      sx={{ textTransform: 'none', minWidth: 74 }}
                    >
                      Hide
                    </Button>
                  </Stack>
                </Box>

                {collapsedRanges.length > 0 && (
                  <>
                    <Divider />
                    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                      <Typography variant="caption" color="text.secondary">
                        Hidden ({collapsedRanges.reduce((acc, r) => acc + (r.end - r.start + 1), 0)} lvs)
                      </Typography>
                      <Button
                        size="small"
                        variant="text"
                        onClick={handleExpandAllRanges}
                        sx={{ textTransform: 'none', py: 0, minHeight: 24 }}
                      >
                        Expand All
                      </Button>
                    </Stack>
                  </>
                )}
              </Stack>
            </Popover>

            <ToggleButtonGroup
              size="small"
              exclusive
              value={skillsLayout}
              onChange={(_, next: 'columns' | 'rows' | null) => {
                if (next) {
                  setHoveredCol(null)
                  setSkillsLayout(next)
                }
              }}
              aria-label="Timeline orientation"
            >
              <ToggleButton value="columns" sx={VIEW_TOGGLE_BTN_SX}>
                <Tooltip title="Skills as columns (Levels 1–20 down)">
                  <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                    <ViewColumnIcon sx={{ fontSize: 16 }} />
                    <span>Cols</span>
                  </Stack>
                </Tooltip>
              </ToggleButton>
              <ToggleButton value="rows" sx={VIEW_TOGGLE_BTN_SX}>
                <Tooltip title="Skills as rows (Levels 1–20 across)">
                  <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                    <TableRowsIcon sx={{ fontSize: 16 }} />
                    <span>Rows</span>
                  </Stack>
                </Tooltip>
              </ToggleButton>
            </ToggleButtonGroup>

            <ToggleButtonGroup
              size="small"
              exclusive
              value={abilityMode}
              onChange={(_, next: AbilityDisplayMode | null) => {
                if (next) {
                  setHoveredCol(null)
                  setAbilityMode(next)
                }
              }}
              aria-label="Ability stats display"
            >
              <ToggleButton
                value="none"
                aria-controls="tr-leveling-timeline-table tr-epic-feats-table"
                sx={VIEW_TOGGLE_BTN_SX}
              >
                <Tooltip title="Hide all ability stat columns">
                  <span>No Stats</span>
                </Tooltip>
              </ToggleButton>
              <ToggleButton
                value="feat"
                aria-controls="tr-leveling-timeline-table tr-epic-feats-table"
                sx={VIEW_TOGGLE_BTN_SX}
              >
                <Tooltip title="Show only ability stats required by selected feats">
                  <Stack component="span" direction="row" alignItems="center" gap={0.4}>
                    <TuneIcon sx={{ fontSize: 15 }} />
                    <span>Feat Stats</span>
                  </Stack>
                </Tooltip>
              </ToggleButton>
              <ToggleButton
                value="all"
                aria-controls="tr-leveling-timeline-table tr-epic-feats-table"
                sx={VIEW_TOGGLE_BTN_SX}
              >
                <Tooltip title="Show all 6 ability scores (STR–CHA)">
                  <span>6 Stats</span>
                </Tooltip>
              </ToggleButton>
            </ToggleButtonGroup>
          </Stack>
        </Stack>

        {/* Legend / Active Drag Feedback Strip */}
        <Stack
          direction="row"
          useFlexGap
          flexWrap="wrap"
          alignItems="center"
          gap={1.25}
          sx={{ mb: 1.25 }}
        >
          {draggingClass ? (
            <>
              <Chip
                size="small"
                variant="outlined"
                color="success"
                label="Green = Keeps Skills"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
              <Chip
                size="small"
                variant="outlined"
                color="warning"
                label="Amber = Skill Trade-off"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
              <Chip
                size="small"
                variant="outlined"
                color="error"
                label="Red = Invalid"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
            </>
          ) : draggingFeat ? (
            <>
              <Chip
                size="small"
                variant="outlined"
                color="success"
                label="Green = Available"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
              <Chip
                size="small"
                variant="outlined"
                color="error"
                label="Red = Unavailable"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
              />
            </>
          ) : (
            <>
              <Stack direction="row" alignItems="center" gap={0.5}>
                <Box sx={{ width: 9, height: 9, borderRadius: 0.5, bgcolor: 'rgba(76, 175, 80, 0.45)' }} />
                <Typography variant="caption" color="text.secondary">
                  Class skill
                </Typography>
              </Stack>
              <Stack direction="row" alignItems="center" gap={0.5}>
                <Box sx={{ width: 9, height: 9, borderRadius: 0.5, bgcolor: 'rgba(255, 167, 38, 0.45)' }} />
                <Typography variant="caption" color="text.secondary">
                  Cross-class
                </Typography>
              </Stack>
              <Stack direction="row" alignItems="center" gap={0.5}>
                <Typography variant="caption" fontWeight={800} color="success.main" sx={{ fontSize: '0.65rem' }}>
                  MAX
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Level cap
                </Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                · Drag classes{skillsLayout === 'columns' ? ' or feats' : ''} to customize · Lock to pin
                {skillsLayout === 'rows' && displayFeats ? ' · Hover Lv headers for feats' : ''}
              </Typography>
            </>
          )}
        </Stack>

        <TableContainer sx={{ overflowX: 'auto' }}>
          {skillsLayout === 'columns' ? (
          <Table
            id="tr-leveling-timeline-table"
            size="small"
            sx={{ minWidth: 680, ...(colHoverSx ?? {}) }}
          >
            <TableHead
              onMouseMove={handleHeaderMouseMove}
              onMouseLeave={() => setHoveredCol(null)}
              sx={{ bgcolor: 'rgba(255, 255, 255, 0.03)' }}
            >
              <TableRow>
                <TableCell sx={{ fontWeight: 700, width: 48, whiteSpace: 'nowrap' }}>Lv</TableCell>
                <TableCell sx={{ fontWeight: 700, minWidth: 145, whiteSpace: 'nowrap' }}>Class</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700, width: 56, whiteSpace: 'nowrap' }}>
                  BAB
                </TableCell>
                {visibleAbilities.map((ab) => (
                  <TableCell
                    key={ab}
                    align="center"
                    sx={{ fontWeight: 700, width: 66, px: 0.5, py: 0.65, whiteSpace: 'nowrap' }}
                  >
                    <Stack direction="column" alignItems="center" justifyContent="center" gap={0.25}>
                      <AbilityIcon abilityId={ab} size={18} />
                      <Typography component="span" sx={{ fontSize: '0.68rem', fontWeight: 700, lineHeight: 1.1 }}>
                        {ABILITY_LABELS[ab]}
                      </Typography>
                    </Stack>
                  </TableCell>
                ))}
                <TableCell align="center" sx={{ fontWeight: 700, width: 52, whiteSpace: 'nowrap' }}>
                  Pts
                </TableCell>
                {skillIds.map((sid) => (
                  <TableCell
                    key={sid}
                    align="center"
                    sx={{ fontWeight: 700, minWidth: 58, px: 0.5, py: 0.65, whiteSpace: 'nowrap' }}
                  >
                    <Tooltip title={SKILL_MAP[sid].name} arrow>
                      <Stack direction="column" alignItems="center" justifyContent="center" gap={0.25}>
                        <SkillIcon skillId={sid} size={20} />
                        <Typography component="span" sx={{ fontSize: '0.68rem', fontWeight: 700, lineHeight: 1.1 }}>
                          {SKILL_MAP[sid].shortName}
                        </Typography>
                      </Stack>
                    </Tooltip>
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
              {timelineSegments.map((seg) => {
                if (seg.kind === 'collapsed') {
                  const totalCols =
                    3 +
                    visibleAbilities.length +
                    1 +
                    skillIds.length +
                    (showSpare ? 1 : 0) +
                    (displayFeats ? 1 : 0)
                  const allCompleted =
                    Boolean(currentProgress) && seg.rows.every((r) => Boolean(r.isCompleted))
                  return (
                    <TableRow
                      key={`collapsed-${seg.range.start}-${seg.range.end}`}
                      data-collapsed-row="true"
                      hover
                      onClick={() => handleExpandRange(seg.range)}
                      sx={{
                        cursor: 'pointer',
                        bgcolor: allCompleted
                          ? 'rgba(156, 39, 176, 0.05)'
                          : 'rgba(255, 255, 255, 0.025)',
                      }}
                    >
                      <TableCell
                        colSpan={totalCols}
                        sx={{
                          py: 0.75,
                          borderTop: '1px dashed rgba(255, 255, 255, 0.16)',
                          borderBottom: '1px dashed rgba(255, 255, 255, 0.16)',
                        }}
                      >
                        <Stack
                          direction="row"
                          alignItems="center"
                          justifyContent="space-between"
                          gap={1}
                        >
                          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
                            <UnfoldMoreIcon
                              sx={{
                                fontSize: 16,
                                color: allCompleted ? 'secondary.light' : 'primary.light',
                              }}
                            />
                            <Typography
                              variant="caption"
                              fontWeight={700}
                              color={allCompleted ? 'secondary.light' : 'text.primary'}
                            >
                              {formatLevelRange(seg.range)} collapsed ({seg.rows.length} level
                              {seg.rows.length === 1 ? '' : 's'})
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {summarizeRangeClasses(seg.rows)}
                            </Typography>
                            {allCompleted && (
                              <Chip
                                size="small"
                                color="secondary"
                                variant="outlined"
                                label="Completed"
                                sx={{ height: 20, fontSize: '0.66rem' }}
                              />
                            )}
                          </Stack>
                          <Button
                            size="small"
                            variant="text"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleExpandRange(seg.range)
                            }}
                            sx={{ textTransform: 'none', py: 0, minHeight: 24 }}
                          >
                            Expand
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  )
                }

                const row = seg.row
                const isCompleted = Boolean(row.isCompleted && currentProgress)
                const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                const isPinned = Boolean(config.pinnedLevels[row.level]) || (row.level === 1 && Boolean(forcedL1))
                const isForced = row.level === 1 && Boolean(forcedL1)
                const isLv20 = row.level === 20
                const selectableFeats = row.feats.filter((f) => !f.isAutoGranted && f.slotIndex >= 0)
                const takenFeats = row.feats.filter((f) => f.isAlreadyTaken)
                const overflowTakenFeats = takenFeats.filter((f) => f.slotIndex < 0)
                const autoFeats = row.feats.filter((f) => f.isAutoGranted && !f.isAlreadyTaken)
                const classSwapEval = draggingClass ? draggingClass.swapMap.get(row.level) ?? null : null

                return (
                  <TableRow
                    key={row.level}
                    hover={!isCompleted}
                    sx={
                      isCompleted
                        ? {
                            bgcolor: 'rgba(156, 39, 176, 0.06)',
                            ...(isBoundary
                              ? { borderBottom: '2px solid rgba(186, 104, 200, 0.45)' }
                              : {}),
                          }
                        : isLv20
                          ? {
                              borderTop: '2px solid rgba(144, 202, 249, 0.35)',
                              bgcolor: 'rgba(144, 202, 249, 0.04)',
                            }
                          : undefined
                    }
                  >
                    <TableCell
                      sx={{
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        ...(isCompleted ? { color: 'secondary.light' } : {}),
                      }}
                    >
                      {isCompleted ? (
                        <Stack direction="row" alignItems="center" gap={0.4}>
                          <LockIcon sx={{ fontSize: 13 }} />
                          <span>{row.level}</span>
                        </Stack>
                      ) : (
                        row.level
                      )}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <DroppableDraggableClassCell
                        level={row.level}
                        classId={row.classId}
                        classLevel={row.classLevel}
                        isPinned={isPinned}
                        isForced={isForced}
                        isCompleted={isCompleted}
                        isDraggingClass={Boolean(draggingClass)}
                        isDraggingFeat={Boolean(draggingFeat)}
                        swapEval={classSwapEval}
                        onTogglePin={onTogglePin}
                      />
                    </TableCell>
                    <TableCell align="center" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      +{row.bab}
                    </TableCell>
                    {visibleAbilities.map((ab) => (
                      <AbilityScoreCell key={ab} config={config} ab={ab} level={row.level} />
                    ))}
                    <TableCell
                      align="center"
                      sx={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        ...(isCompleted ? { color: 'text.secondary' } : {}),
                      }}
                    >
                      {row.skillPointsGranted}
                    </TableCell>

                    {skillIds.map((sid) => {
                      if (isCompleted) {
                        if (!isBoundary) {
                          return (
                            <TableCell
                              key={sid}
                              align="center"
                              sx={{ color: 'text.disabled', px: 0.6, whiteSpace: 'nowrap' }}
                            >
                              —
                            </TableCell>
                          )
                        }
                        const sp = row.skillSpends[sid]
                        return (
                          <TableCell
                            key={sid}
                            align="center"
                            sx={{
                              fontWeight: 700,
                              color: 'secondary.light',
                              px: 0.6,
                              whiteSpace: 'nowrap',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            <Tooltip title={`Current trained rank at Lv ${row.level} (Mid-TR baseline)`}>
                              <span>{sp ? formatHalfRanks(sp.cumulativeHalf) : '0'}</span>
                            </Tooltip>
                          </TableCell>
                        )
                      }
                      return <SkillSpendCell key={sid} sid={sid} row={row} isLv20={isLv20} />
                    })}

                    {showSpare && (
                      <TableCell
                        align="center"
                        sx={{
                          color: !isCompleted && row.sparePoints > 0 ? 'info.main' : 'text.disabled',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {isCompleted ? '—' : row.sparePoints > 0 ? `+${row.sparePoints}` : '—'}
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
                          {overflowTakenFeats.map((f, idx) => (
                            <FeatTooltip
                              key={`taken-overflow-${f.featId}-${idx}`}
                              feat={featMap.get(f.featId)}
                              featMap={featMap}
                              disabled={Boolean(draggingFeat || draggingClass)}
                              assignmentNote="Already taken (Mid-TR)"
                            >
                              <Chip
                                size="small"
                                color="secondary"
                                variant="outlined"
                                label={
                                  <Stack component="span" direction="row" alignItems="center" gap={0.5}>
                                    <FeatIcon
                                      featId={f.featId}
                                      category={featMap.get(f.featId)?.category}
                                      size={18}
                                    />
                                    <span>{f.featName} (Taken)</span>
                                  </Stack>
                                }
                                sx={{ height: 28, fontSize: '0.74rem' }}
                              />
                            </FeatTooltip>
                          ))}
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
          ) : (
          <Table
            id="tr-leveling-timeline-table"
            size="small"
            sx={{
              tableLayout: 'fixed',
              minWidth: 144 + visibleRowCount * 62 + collapsedColCount * 46,
              ...(colHoverSx ?? {}),
            }}
          >
            <TableHead
              onMouseMove={handleHeaderMouseMove}
              onMouseLeave={() => setHoveredCol(null)}
              sx={{ bgcolor: 'rgba(255, 255, 255, 0.03)' }}
            >
              <TableRow>
                <TableCell sx={{ ...STICKY_LABEL_CELL_SX, zIndex: 3, width: 144, minWidth: 144, fontWeight: 700 }}>
                  Level
                </TableCell>
                {timelineSegments.map((seg) => {
                  if (seg.kind === 'collapsed') {
                    const allCompleted =
                      Boolean(currentProgress) && seg.rows.every((r) => Boolean(r.isCompleted))
                    return (
                      <TableCell
                        key={`hdr-col-${seg.range.start}-${seg.range.end}`}
                        align="center"
                        onClick={() => handleExpandRange(seg.range)}
                        sx={{
                          width: 46,
                          minWidth: 46,
                          px: 0.25,
                          cursor: 'pointer',
                          bgcolor: allCompleted
                            ? 'rgba(156, 39, 176, 0.08)'
                            : 'rgba(255, 255, 255, 0.03)',
                          borderLeft: '1px dashed rgba(255, 255, 255, 0.16)',
                          borderRight: '1px dashed rgba(255, 255, 255, 0.16)',
                        }}
                      >
                        <Tooltip
                          arrow
                          title={`Expand ${formatLevelRange(seg.range)} (${summarizeRangeClasses(seg.rows)})`}
                        >
                          <Stack
                            component="span"
                            direction="column"
                            alignItems="center"
                            justifyContent="center"
                            gap={0.1}
                            sx={{ color: allCompleted ? 'secondary.light' : 'primary.light' }}
                          >
                            <UnfoldMoreIcon sx={{ fontSize: 14 }} />
                            <Typography
                              component="span"
                              sx={{ fontSize: '0.64rem', fontWeight: 700, lineHeight: 1.05 }}
                            >
                              {seg.range.start === seg.range.end
                                ? seg.range.start
                                : `${seg.range.start}–${seg.range.end}`}
                            </Typography>
                          </Stack>
                        </Tooltip>
                      </TableCell>
                    )
                  }
                  const row = seg.row
                  const isCompleted = Boolean(row.isCompleted && currentProgress)
                  const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                  const selectableFeats = row.feats.filter((f) => !f.isAutoGranted && !f.isAlreadyTaken)
                  const takenFeats = row.feats.filter((f) => f.isAlreadyTaken)
                  const autoFeats = row.feats.filter((f) => f.isAutoGranted && !f.isAlreadyTaken)
                  const openSlots = row.availableFeatSlots.filter(
                    (sl) =>
                      !selectableFeats.some((f) => f.slotIndex === sl.slotIndex) &&
                      !takenFeats.some((f) => f.slotIndex === sl.slotIndex),
                  )
                  const hasFeatInfo =
                    displayFeats && (row.feats.length > 0 || row.availableFeatSlots.length > 0)
                  const hasAssignedFeat = row.feats.length > 0

                  return (
                    <TableCell
                      key={row.level}
                      align="center"
                      sx={{
                        fontWeight: 700,
                        width: 62,
                        minWidth: 62,
                        px: 0.4,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        ...(isCompleted
                          ? {
                              color: 'secondary.light',
                              bgcolor: 'rgba(156, 39, 176, 0.08)',
                              ...(isBoundary
                                ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' }
                                : {}),
                            }
                          : row.level === 20
                            ? LV20_COL_SX
                            : {}),
                      }}
                    >
                      {hasFeatInfo ? (
                        <Tooltip
                          arrow
                          title={
                            <Stack spacing={0.5} sx={{ py: 0.25 }}>
                              <Typography variant="caption" fontWeight={700}>
                                Feats at Lv {row.level}
                                {isCompleted ? ' (Completed)' : ''}
                              </Typography>
                              {takenFeats.map((f, idx) => (
                                <Stack key={`hdr-taken-${f.featId}-${idx}`} direction="row" alignItems="center" gap={0.6}>
                                  <FeatIcon
                                    featId={f.featId}
                                    category={featMap.get(f.featId)?.category}
                                    size={16}
                                  />
                                  <Typography variant="caption">
                                    {f.featName} (Taken)
                                  </Typography>
                                </Stack>
                              ))}
                              {selectableFeats.map((f, idx) => (
                                <Stack key={`hdr-sel-${f.featId}-${idx}`} direction="row" alignItems="center" gap={0.6}>
                                  <FeatIcon
                                    featId={f.featId}
                                    category={featMap.get(f.featId)?.category}
                                    size={16}
                                  />
                                  <Typography variant="caption">
                                    {f.featName} · {f.sourceLabel}
                                    {isAssignedFeatPinned(f) ? ' (Pinned)' : ''}
                                  </Typography>
                                </Stack>
                              ))}
                              {autoFeats.map((f, idx) => (
                                <Stack key={`hdr-auto-${f.featId}-${idx}`} direction="row" alignItems="center" gap={0.6}>
                                  <FeatIcon
                                    featId={f.featId}
                                    category={featMap.get(f.featId)?.category}
                                    size={16}
                                  />
                                  <Typography variant="caption">
                                    {f.featName} ({f.sourceLabel} Auto)
                                  </Typography>
                                </Stack>
                              ))}
                              {openSlots.map((sl) => (
                                <Typography
                                  key={`hdr-open-${sl.slotIndex}`}
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontStyle: 'italic' }}
                                >
                                  ◦ Open {sl.sourceLabel} slot
                                </Typography>
                              ))}
                            </Stack>
                          }
                        >
                          <Stack
                            component="span"
                            direction="row"
                            alignItems="center"
                            justifyContent="center"
                            gap={0.4}
                            sx={{ cursor: 'help' }}
                          >
                            <span>Lv {row.level}</span>
                            <Box
                              component="span"
                              aria-hidden="true"
                              sx={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                bgcolor: hasAssignedFeat
                                  ? isCompleted
                                    ? 'secondary.main'
                                    : 'primary.main'
                                  : 'transparent',
                                border: hasAssignedFeat ? 'none' : '1.5px solid',
                                borderColor: 'text.disabled',
                                flexShrink: 0,
                              }}
                            />
                          </Stack>
                        </Tooltip>
                      ) : (
                        `Lv ${row.level}`
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {/* Class Row */}
              <TableRow hover>
                <TableCell sx={{ ...STICKY_LABEL_CELL_SX, fontWeight: 700 }}>Class</TableCell>
                {timelineSegments.map((seg) => {
                  if (seg.kind === 'collapsed') {
                    return (
                      <TableCell
                        key={`cls-col-${seg.range.start}-${seg.range.end}`}
                        align="center"
                        onClick={() => handleExpandRange(seg.range)}
                        sx={{
                          px: 0.25,
                          cursor: 'pointer',
                          color: 'text.disabled',
                          bgcolor: 'rgba(255, 255, 255, 0.025)',
                          borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                          borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                          fontSize: '0.72rem',
                        }}
                      >
                        ···
                      </TableCell>
                    )
                  }
                  const row = seg.row
                  const isCompleted = Boolean(row.isCompleted && currentProgress)
                  const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                  const isPinned =
                    Boolean(config.pinnedLevels[row.level]) || (row.level === 1 && Boolean(forcedL1))
                  const isForced = row.level === 1 && Boolean(forcedL1)
                  const classSwapEval = draggingClass ? draggingClass.swapMap.get(row.level) ?? null : null
                  return (
                    <TableCell
                      key={row.level}
                      align="center"
                      sx={{
                        px: 0.35,
                        py: 0.5,
                        verticalAlign: 'top',
                        whiteSpace: 'nowrap',
                        ...(isCompleted
                          ? {
                              bgcolor: 'rgba(156, 39, 176, 0.06)',
                              ...(isBoundary
                                ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' }
                                : {}),
                            }
                          : row.level === 20
                            ? LV20_COL_SX
                            : {}),
                      }}
                    >
                      <DroppableDraggableClassCell
                        level={row.level}
                        classId={row.classId}
                        classLevel={row.classLevel}
                        isPinned={isPinned}
                        isForced={isForced}
                        isCompleted={isCompleted}
                        isDraggingClass={Boolean(draggingClass)}
                        isDraggingFeat={Boolean(draggingFeat)}
                        swapEval={classSwapEval}
                        onTogglePin={onTogglePin}
                        compact
                      />
                    </TableCell>
                  )
                })}
              </TableRow>

              {/* BAB Row */}
              <TableRow hover>
                <TableCell sx={{ ...STICKY_LABEL_CELL_SX, fontWeight: 700 }}>BAB</TableCell>
                {timelineSegments.map((seg) => {
                  if (seg.kind === 'collapsed') {
                    return (
                      <TableCell
                        key={`bab-col-${seg.range.start}-${seg.range.end}`}
                        align="center"
                        onClick={() => handleExpandRange(seg.range)}
                        sx={{
                          px: 0.25,
                          cursor: 'pointer',
                          color: 'text.disabled',
                          bgcolor: 'rgba(255, 255, 255, 0.025)',
                          borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                          borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                        }}
                      >
                        ·
                      </TableCell>
                    )
                  }
                  const row = seg.row
                  const isCompleted = Boolean(row.isCompleted && currentProgress)
                  const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                  return (
                    <TableCell
                      key={row.level}
                      align="center"
                      sx={{
                        px: 0.4,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        ...(isCompleted
                          ? {
                              bgcolor: 'rgba(156, 39, 176, 0.06)',
                              ...(isBoundary
                                ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' }
                                : {}),
                            }
                          : row.level === 20
                            ? LV20_COL_SX
                            : {}),
                      }}
                    >
                      +{row.bab}
                    </TableCell>
                  )
                })}
              </TableRow>

              {/* Ability Score Rows */}
              {visibleAbilities.map((ab) => (
                <TableRow key={ab} hover>
                  <TableCell sx={{ ...STICKY_LABEL_CELL_SX, fontWeight: 700 }}>
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <AbilityIcon abilityId={ab} size={18} />
                      <span>{ABILITY_LABELS[ab]}</span>
                    </Stack>
                  </TableCell>
                  {timelineSegments.map((seg) => {
                    if (seg.kind === 'collapsed') {
                      return (
                        <TableCell
                          key={`ab-${ab}-col-${seg.range.start}-${seg.range.end}`}
                          align="center"
                          onClick={() => handleExpandRange(seg.range)}
                          sx={{
                            px: 0.25,
                            cursor: 'pointer',
                            color: 'text.disabled',
                            bgcolor: 'rgba(255, 255, 255, 0.025)',
                            borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                            borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                          }}
                        >
                          ·
                        </TableCell>
                      )
                    }
                    const row = seg.row
                    const isCompleted = Boolean(row.isCompleted && currentProgress)
                    const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                    return (
                      <AbilityScoreCell
                        key={row.level}
                        config={config}
                        ab={ab}
                        level={row.level}
                        isLv20Col={row.level === 20}
                        isCompleted={isCompleted}
                        isBoundary={isBoundary}
                        compact
                      />
                    )
                  })}
                </TableRow>
              ))}

              {/* Skill Points Row */}
              <TableRow hover>
                <TableCell sx={{ ...STICKY_LABEL_CELL_SX, fontWeight: 700 }}>Skill Pts</TableCell>
                {timelineSegments.map((seg) => {
                  if (seg.kind === 'collapsed') {
                    return (
                      <TableCell
                        key={`pts-col-${seg.range.start}-${seg.range.end}`}
                        align="center"
                        onClick={() => handleExpandRange(seg.range)}
                        sx={{
                          px: 0.25,
                          cursor: 'pointer',
                          color: 'text.disabled',
                          bgcolor: 'rgba(255, 255, 255, 0.025)',
                          borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                          borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                        }}
                      >
                        ·
                      </TableCell>
                    )
                  }
                  const row = seg.row
                  const isCompleted = Boolean(row.isCompleted && currentProgress)
                  const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                  return (
                    <TableCell
                      key={row.level}
                      align="center"
                      sx={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        ...(isCompleted
                          ? {
                              color: 'text.secondary',
                              bgcolor: 'rgba(156, 39, 176, 0.06)',
                              ...(isBoundary
                                ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' }
                                : {}),
                            }
                          : row.level === 20
                            ? LV20_COL_SX
                            : {}),
                      }}
                    >
                      {row.skillPointsGranted}
                    </TableCell>
                  )
                })}
              </TableRow>

              {/* Skill Rows (class skills first, then alphabetical) */}
              {skillIds.map((sid) => (
                <TableRow key={sid} hover>
                  <TableCell sx={STICKY_LABEL_CELL_SX}>
                    <Stack direction="row" alignItems="center" gap={0.75}>
                      <SkillIcon skillId={sid} size={20} />
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {SKILL_MAP[sid].name}
                      </Typography>
                    </Stack>
                  </TableCell>
                  {timelineSegments.map((seg) => {
                    if (seg.kind === 'collapsed') {
                      return (
                        <TableCell
                          key={`sk-${sid}-col-${seg.range.start}-${seg.range.end}`}
                          align="center"
                          onClick={() => handleExpandRange(seg.range)}
                          sx={{
                            px: 0.25,
                            cursor: 'pointer',
                            color: 'text.disabled',
                            bgcolor: 'rgba(255, 255, 255, 0.025)',
                            borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                            borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                          }}
                        >
                          ·
                        </TableCell>
                      )
                    }
                    const row = seg.row
                    const isCompleted = Boolean(row.isCompleted && currentProgress)
                    const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                    if (isCompleted) {
                      if (!isBoundary) {
                        return (
                          <TableCell
                            key={row.level}
                            align="center"
                            sx={{
                              color: 'text.disabled',
                              bgcolor: 'rgba(156, 39, 176, 0.06)',
                            }}
                          >
                            —
                          </TableCell>
                        )
                      }
                      const sp = row.skillSpends[sid]
                      return (
                        <TableCell
                          key={row.level}
                          align="center"
                          sx={{
                            fontWeight: 700,
                            color: 'secondary.light',
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            bgcolor: 'rgba(156, 39, 176, 0.06)',
                            borderRight: '2px solid rgba(186, 104, 200, 0.45)',
                          }}
                        >
                          <Tooltip title={`Current trained rank at Lv ${row.level} (Mid-TR baseline)`}>
                            <span>{sp ? formatHalfRanks(sp.cumulativeHalf) : '0'}</span>
                          </Tooltip>
                        </TableCell>
                      )
                    }
                    return (
                      <SkillSpendCell
                        key={row.level}
                        sid={sid}
                        row={row}
                        isLv20={row.level === 20}
                        isLv20Col={row.level === 20}
                      />
                    )
                  })}
                </TableRow>
              ))}

              {/* Spare Points Row */}
              {showSpare && (
                <TableRow hover>
                  <TableCell sx={{ ...STICKY_LABEL_CELL_SX, fontWeight: 700 }}>Spare</TableCell>
                  {timelineSegments.map((seg) => {
                    if (seg.kind === 'collapsed') {
                      return (
                        <TableCell
                          key={`spr-col-${seg.range.start}-${seg.range.end}`}
                          align="center"
                          onClick={() => handleExpandRange(seg.range)}
                          sx={{
                            px: 0.25,
                            cursor: 'pointer',
                            color: 'text.disabled',
                            bgcolor: 'rgba(255, 255, 255, 0.025)',
                            borderLeft: '1px dashed rgba(255, 255, 255, 0.14)',
                            borderRight: '1px dashed rgba(255, 255, 255, 0.14)',
                          }}
                        >
                          ·
                        </TableCell>
                      )
                    }
                    const row = seg.row
                    const isCompleted = Boolean(row.isCompleted && currentProgress)
                    const isBoundary = Boolean(currentProgress && row.level === currentProgress.currentLevel)
                    return (
                      <TableCell
                        key={row.level}
                        align="center"
                        sx={{
                          color: !isCompleted && row.sparePoints > 0 ? 'info.main' : 'text.disabled',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                          ...(isCompleted
                            ? {
                                bgcolor: 'rgba(156, 39, 176, 0.06)',
                                ...(isBoundary
                                  ? { borderRight: '2px solid rgba(186, 104, 200, 0.45)' }
                                  : {}),
                              }
                            : row.level === 20
                              ? LV20_COL_SX
                              : {}),
                        }}
                      >
                        {isCompleted ? '—' : row.sparePoints > 0 ? `+${row.sparePoints}` : '—'}
                      </TableCell>
                    )
                  })}
                </TableRow>
              )}

            </TableBody>
          </Table>
          )}
        </TableContainer>
      </Paper>

      {/* Epic & Legendary Feats (Lv 21–36) */}
      {result.epicRows && result.epicRows.length > 0 && (() => {
        const epicAssignedCount = result.epicRows.reduce((acc, r) => acc + r.feats.length, 0)
        return (
          <Paper sx={{ p: 2 }}>
            <Stack
              direction="row"
              useFlexGap
              flexWrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
              onClick={() => setEpicExpanded((prev) => !prev)}
              sx={{ cursor: 'pointer', userSelect: 'none' }}
            >
              <Box>
                <Typography variant="subtitle1" fontWeight="bold">
                  Epic &amp; Legendary Feats (Lv 21–36)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  6 Epic (21, 24, 27, 30, 33, 36) · 5 Epic Destiny (22, 25, 28, 31, 34) · 1 Legendary (30). Drag feats between slots.
                </Typography>
              </Box>
              <Stack direction="row" alignItems="center" gap={0.75}>
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${epicAssignedCount} / 12 feats`}
                  sx={{ height: 24, fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums' }}
                />
                <IconButton
                  size="small"
                  aria-label={
                    epicExpanded ? 'Collapse Epic and Legendary Feats' : 'Expand Epic and Legendary Feats'
                  }
                  aria-expanded={epicExpanded}
                  onClick={(e) => {
                    e.stopPropagation()
                    setEpicExpanded((prev) => !prev)
                  }}
                >
                  {epicExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                </IconButton>
              </Stack>
            </Stack>

            <Collapse in={epicExpanded} unmountOnExit>
              <TableContainer sx={{ mt: 1.5 }}>
                <Table
                  id="tr-epic-feats-table"
                  size="small"
                  aria-label="Epic and Legendary feat progression (Lv 21-36)"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, width: 64 }}>Lv</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 68 }}>BAB</TableCell>
                      {visibleAbilities.map((ab) => (
                        <TableCell
                          key={`epic-ab-hdr-${ab}`}
                          align="center"
                          sx={{ fontWeight: 700, width: 66, px: 0.5, py: 0.65, whiteSpace: 'nowrap' }}
                        >
                          <Stack direction="column" alignItems="center" justifyContent="center" gap={0.25}>
                            <AbilityIcon abilityId={ab} size={18} />
                            <Typography component="span" sx={{ fontSize: '0.68rem', fontWeight: 700, lineHeight: 1.1 }}>
                              {ABILITY_LABELS[ab]}
                            </Typography>
                          </Stack>
                        </TableCell>
                      ))}
                      <TableCell sx={{ fontWeight: 700, minWidth: 260 }}>Feats</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.epicRows.map((eRow) => (
                      <TableRow key={eRow.level} hover>
                        <TableCell sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {eRow.level}
                        </TableCell>
                        <TableCell sx={{ fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>
                          +{eRow.bab}
                        </TableCell>
                        {visibleAbilities.map((ab) => (
                          <AbilityScoreCell
                            key={`epic-ab-${eRow.level}-${ab}`}
                            config={config}
                            ab={ab}
                            level={eRow.level}
                            compact
                          />
                        ))}
                        <TableCell>
                          {eRow.availableFeatSlots.length === 0 ? (
                            <Typography variant="caption" color="text.disabled">
                              —
                            </Typography>
                          ) : (
                            <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.75}>
                              {eRow.availableFeatSlots.map((slot) => {
                                const assigned = eRow.feats.find((f) => f.slotIndex === slot.slotIndex)
                                const dropEval = draggingFeat
                                  ? draggingFeat.dropMap.get(`${slot.level}:${slot.slotIndex}`)
                                  : undefined
                                return (
                                  <DroppableFeatSlotBox
                                    key={`epic-slot-${slot.level}-${slot.slotIndex}`}
                                    slot={slot}
                                    assignedFeat={assigned}
                                    assignedDef={assigned ? featMap.get(assigned.featId) : undefined}
                                    featMap={featMap}
                                    isPinned={assigned ? isAssignedFeatPinned(assigned) : false}
                                    isDraggingFeat={Boolean(draggingFeat)}
                                    isDraggingClass={Boolean(draggingClass)}
                                    dropEval={dropEval ?? null}
                                  />
                                )
                              })}
                            </Stack>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Collapse>
          </Paper>
        )
      })()}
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
                role="status"
                aria-live="polite"
                elevation={6}
                sx={{
                  px: 1.1,
                  py: 0.35,
                  borderRadius: 1,
                  bgcolor:
                    hoveredStatus.status === 'ok'
                      ? 'rgba(27, 94, 32, 0.95)'
                      : hoveredStatus.status === 'warn'
                        ? 'rgba(180, 83, 9, 0.96)'
                        : 'rgba(183, 28, 28, 0.95)',
                  color: '#fff',
                  border: '1px solid',
                  borderColor:
                    hoveredStatus.status === 'ok'
                      ? 'success.light'
                      : hoveredStatus.status === 'warn'
                        ? 'warning.light'
                        : 'error.light',
                  maxWidth: 340,
                }}
              >
                <Typography variant="caption" fontWeight={700} sx={{ lineHeight: 1.25 }}>
                  {hoveredStatus.status === 'ok'
                    ? `✓ ${hoveredStatus.reason}`
                    : hoveredStatus.status === 'warn'
                      ? `⚠ ${hoveredStatus.reason}`
                      : `✗ ${hoveredStatus.reason}`}
                </Typography>
              </Paper>
            )}
          </Stack>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
