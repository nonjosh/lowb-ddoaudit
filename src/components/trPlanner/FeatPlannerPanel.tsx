import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import AddIcon from '@mui/icons-material/Add'
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import LockIcon from '@mui/icons-material/Lock'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { memo, startTransition, useCallback, useDeferredValue, useMemo, useState } from 'react'

import DdoWikiLink from '@/components/shared/DdoWikiLink'
import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  EPIC_DESTINY_FEAT_LEVELS,
  EPIC_FEAT_LEVELS,
  LEGENDARY_FEAT_LEVELS,
  RACE_MAP,
  STANDARD_FEAT_LEVELS,
} from '@/domains/trPlanner/ddoData'
import {
  DDO_ALL_FEATS,
  getAllFeatsMap,
  getDependentFeatIndicesOnRemove,
  getFeatPrereqLines,
  getMissingPrerequisites,
  getPrerequisiteChain,
} from '@/domains/trPlanner/featData'
import type {
  AbilityId,
  AssignedFeat,
  DdoFeatDef,
  FeatAssignmentResult,
  FeatPoolId,
  FeatTier,
  RequiredFeatEntry,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import FeatTooltip from './FeatTooltip'
import {
  BONUS_FEAT_BG,
  BONUS_FEAT_BORDER,
  FEAT_TIER_BADGE_STYLES,
  FeatIcon,
  getFeatPoolStyle,
} from './TrPlannerIcons'

interface FeatPlannerPanelProps {
  config: TrPlannerConfig
  onChange: (next: TrPlannerConfig) => void
  featAssignment?: FeatAssignmentResult
  onUnpinFeat?: (index: number) => void
}

const POOL_OPTIONS: Array<{ id: FeatPoolId; label: string }> = [
  { id: 'fighter', label: 'Fighter' },
  { id: 'artificer', label: 'Artificer' },
  { id: 'wizard', label: 'Wizard' },
  { id: 'alchemist', label: 'Alchemist' },
  { id: 'monk', label: 'Monk' },
  { id: 'arcane_trickster', label: 'Arcane Trickster' },
]

const TIER_FILTER_OPTIONS: Array<{ value: 'all' | FeatTier; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'heroic', label: 'Heroic' },
  { value: 'epic', label: 'Epic' },
  { value: 'epic_destiny', label: 'Destiny' },
  { value: 'legendary', label: 'Legendary' },
]

function formatFeatPrereqs(def: DdoFeatDef, featMap: Map<string, DdoFeatDef>): string {
  return getFeatPrereqLines(def, featMap).join(' · ')
}

interface SortableFeatRowProps {
  sortId: string
  entry: RequiredFeatEntry
  index: number
  def: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  prereqText: string
  assigned?: AssignedFeat
  isDeleteSourceWarning?: boolean
  isDependentWarning?: boolean
  deleteWarningTooltip?: string
  brokenByFeatName?: string
  onDeleteHoverChange?: (hovering: boolean) => void
  onUnpinFeat?: (index: number) => void
  onRemove: (index: number) => void
}

function SortableFeatRow({
  sortId,
  entry,
  index,
  def,
  featMap,
  prereqText,
  assigned,
  isDeleteSourceWarning = false,
  isDependentWarning = false,
  deleteWarningTooltip,
  brokenByFeatName,
  onDeleteHoverChange,
  onUnpinFeat,
  onRemove,
}: SortableFeatRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sortId,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  }

  const assignmentNote = assigned
    ? assigned.isAlreadyTaken
      ? `Already taken (${assigned.sourceLabel})`
      : assigned.isAutoGranted
        ? `Auto-granted at Lv ${assigned.level} (${assigned.sourceLabel})`
        : `Scheduled at Lv ${assigned.level} · ${assigned.sourceLabel}${entry.pinLevel ? ' (Pinned)' : ''}`
    : undefined

  return (
    <Box
      ref={setNodeRef}
      style={style}
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 1,
        px: 1,
        py: 0.75,
        border: '1px solid',
        borderColor:
          isDependentWarning || isDeleteSourceWarning
            ? 'error.main'
            : entry.pinLevel
              ? 'primary.main'
              : 'divider',
        borderRadius: 1,
        bgcolor: isDependentWarning
          ? 'rgba(244, 67, 54, 0.14)'
          : isDeleteSourceWarning
            ? 'rgba(244, 67, 54, 0.08)'
            : 'background.paper',
        boxShadow: isDependentWarning ? '0 0 0 1px rgba(244, 67, 54, 0.55)' : 'none',
        transition: 'border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease',
      }}
    >
      <Stack direction="row" alignItems="center" gap={0.75} sx={{ flex: '1 1 260px', minWidth: 0 }}>
        <IconButton
          size="small"
          aria-label={`Drag ${def.name}`}
          {...attributes}
          {...listeners}
          sx={{ cursor: 'grab', color: 'text.secondary', p: 0.35 }}
        >
          <DragIndicatorIcon fontSize="small" />
        </IconButton>

        <Box sx={{ minWidth: 0, flexGrow: 1 }}>
          <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.75}>
            <FeatTooltip feat={def} featMap={featMap} assignmentNote={assignmentNote}>
              <Stack
                component="span"
                direction="row"
                alignItems="center"
                gap={0.75}
                sx={{ cursor: 'help' }}
              >
                <FeatIcon featId={def.id} category={def.category} size={24} />
                <Typography variant="body2" fontWeight={600}>
                  {def.name}
                </Typography>
              </Stack>
            </FeatTooltip>
            {def.tier && def.tier !== 'heroic' && (
              <Chip
                size="small"
                variant="outlined"
                label={FEAT_TIER_BADGE_STYLES[def.tier].label}
                sx={{
                  height: 19,
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  bgcolor: FEAT_TIER_BADGE_STYLES[def.tier].bgcolor,
                  color: FEAT_TIER_BADGE_STYLES[def.tier].color,
                  borderColor: FEAT_TIER_BADGE_STYLES[def.tier].borderColor,
                }}
              />
            )}
            {isDependentWarning && brokenByFeatName && (
              <Chip
                size="small"
                color="error"
                label={`Requires ${brokenByFeatName}`}
                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 700 }}
              />
            )}
            {def.wikiSlug && <DdoWikiLink wikiUrl={`https://ddowiki.com/page/${def.wikiSlug}`} />}
            {assigned ? (
              <Chip
                size="small"
                color={
                  assigned.isAlreadyTaken
                    ? 'secondary'
                    : assigned.isAutoGranted
                      ? 'default'
                      : assigned.pool === 'any'
                        ? 'primary'
                        : 'default'
                }
                variant={assigned.isAlreadyTaken || !assigned.isAutoGranted ? 'filled' : 'outlined'}
                onDelete={
                  !assigned.isAlreadyTaken && entry.pinLevel !== undefined && onUnpinFeat
                    ? () => onUnpinFeat(index)
                    : undefined
                }
                label={
                  <Stack component="span" direction="row" alignItems="center" gap={0.4}>
                    {(assigned.isAlreadyTaken || entry.pinLevel !== undefined) && (
                      <LockIcon sx={{ fontSize: 13 }} />
                    )}
                    <span>
                      {assigned.isAlreadyTaken
                        ? `Taken · ${assigned.sourceLabel}`
                        : assigned.isAutoGranted
                          ? `Auto @ Lv ${assigned.level} (${assigned.sourceLabel})`
                          : `Lv ${assigned.level} · ${assigned.sourceLabel}`}
                    </span>
                  </Stack>
                }
                sx={{
                  height: 24,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  ...(!assigned.isAutoGranted && !assigned.isAlreadyTaken && assigned.pool !== 'any'
                    ? (() => {
                        const ps = getFeatPoolStyle(assigned.pool)
                        return {
                          bgcolor: ps.bg,
                          color: ps.text,
                          border: ps.isHighTier ? `1.5px solid ${ps.border}` : undefined,
                          '& .MuiChip-deleteIcon': { color: 'rgba(20, 14, 36, 0.7)' },
                        }
                      })()
                    : {}),
                }}
              />
            ) : (
              <Chip
                size="small"
                color="error"
                variant="outlined"
                onDelete={entry.pinLevel !== undefined && onUnpinFeat ? () => onUnpinFeat(index) : undefined}
                label={
                  <Stack component="span" direction="row" alignItems="center" gap={0.4}>
                    {entry.pinLevel !== undefined && <LockIcon sx={{ fontSize: 13 }} />}
                    <span>
                      {entry.pinLevel !== undefined ? `Pinned @ Lv ${entry.pinLevel} (Unassigned)` : 'Unassigned'}
                    </span>
                  </Stack>
                }
                sx={{ height: 24, fontSize: '0.72rem' }}
              />
            )}
          </Stack>

          {(prereqText || (def.bonusPools && def.bonusPools.length > 0)) && (
            <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.5} sx={{ mt: 0.35 }}>
              {prereqText && (
                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.25 }}>
                  {prereqText}
                </Typography>
              )}
              {def.bonusPools && def.bonusPools.length > 0 && (
                <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.4}>
                  {def.bonusPools.map((p) => (
                    <Chip
                      key={p}
                      size="small"
                      variant="outlined"
                      label={p}
                      sx={{
                        height: 18,
                        fontSize: '0.66rem',
                        borderColor: BONUS_FEAT_BORDER,
                        color: BONUS_FEAT_BG,
                      }}
                    />
                  ))}
                </Stack>
              )}
            </Stack>
          )}
        </Box>
      </Stack>

      <Tooltip title={deleteWarningTooltip ?? `Remove ${def.name}`} arrow>
        <IconButton
          size="small"
          color={isDeleteSourceWarning ? 'error' : undefined}
          aria-label={`Remove ${def.name}`}
          onClick={() => onRemove(index)}
          onMouseEnter={() => onDeleteHoverChange?.(true)}
          onMouseLeave={() => onDeleteHoverChange?.(false)}
          onFocus={() => onDeleteHoverChange?.(true)}
          onBlur={() => onDeleteHoverChange?.(false)}
          sx={{ ml: 'auto', flexShrink: 0, p: 0.35 }}
        >
          <DeleteOutlineIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  )
}

const MAX_VISIBLE_OPTIONS = 50

interface PrecomputedFeatMeta {
  prereqText: string
  searchHaystack: string
  chain: string[]
}

interface FeatSearchBarProps {
  allFeats: DdoFeatDef[]
  featMap: Map<string, DdoFeatDef>
  featMetaMap: Map<string, PrecomputedFeatMeta>
  selectedSet: Set<string>
  autoGrantedIds: Set<string>
  missingPrereqSet: Set<string>
  missingPrereqCount: number
  onAddFeat: (feat: DdoFeatDef | null) => void
  onAddMissingPrereqs: () => void
}

const FeatSearchBar = memo(function FeatSearchBar({
  allFeats,
  featMap,
  featMetaMap,
  selectedSet,
  autoGrantedIds,
  missingPrereqSet,
  missingPrereqCount,
  onAddFeat,
  onAddMissingPrereqs,
}: FeatSearchBarProps) {
  const [selectedToAdd, setSelectedToAdd] = useState<DdoFeatDef | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const deferredSearch = useDeferredValue(searchInput)
  const [tierFilter, setTierFilter] = useState<'all' | FeatTier>('all')
  const [highlightedOption, setHighlightedOption] = useState<DdoFeatDef | null>(null)

  const hoveredMissingPrereqSet = useMemo(() => {
    if (!highlightedOption) return new Set<string>()
    const chain = featMetaMap.get(highlightedOption.id)?.chain ?? []
    return new Set(chain.filter((id) => !selectedSet.has(id) && !autoGrantedIds.has(id)))
  }, [autoGrantedIds, featMetaMap, highlightedOption, selectedSet])

  const { visibleOptions, totalMatched } = useMemo(() => {
    const tokens = deferredSearch
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    const matched: DdoFeatDef[] = []
    for (const feat of allFeats) {
      if (tierFilter !== 'all' && (feat.tier ?? 'heroic') !== tierFilter) continue
      if (tokens.length > 0) {
        const hay = featMetaMap.get(feat.id)?.searchHaystack ?? feat.name.toLowerCase()
        if (!tokens.every((tok) => hay.includes(tok))) continue
      }
      matched.push(feat)
    }
    return {
      visibleOptions:
        matched.length > MAX_VISIBLE_OPTIONS ? matched.slice(0, MAX_VISIBLE_OPTIONS) : matched,
      totalMatched: matched.length,
    }
  }, [allFeats, deferredSearch, featMetaMap, tierFilter])

  const handleSelect = (feat: DdoFeatDef | null) => {
    setSelectedToAdd(null)
    setSearchInput('')
    setHighlightedOption(null)
    onAddFeat(feat)
  }

  return (
    <>
      {/* Tier Filter Chips */}
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.6} sx={{ mb: 1 }}>
        {TIER_FILTER_OPTIONS.map((opt) => {
          const active = tierFilter === opt.value
          return (
            <Chip
              key={opt.value}
              size="small"
              label={opt.label}
              aria-pressed={active}
              color={active ? 'primary' : 'default'}
              variant={active ? 'filled' : 'outlined'}
              onClick={() => setTierFilter(opt.value)}
              sx={{ height: 22, fontSize: '0.7rem', cursor: 'pointer' }}
            />
          )
        })}
        {totalMatched > visibleOptions.length && (
          <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto', fontSize: '0.7rem' }}>
            Showing {visibleOptions.length} of {totalMatched} — type to narrow
          </Typography>
        )}
      </Stack>

      {/* Add Feat Autocomplete */}
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1.5} sx={{ mb: 1.5 }}>
        <Autocomplete
          size="small"
          sx={{ minWidth: { xs: '100%', sm: 320 }, flexGrow: 1 }}
          options={visibleOptions}
          filterOptions={(x) => x}
          groupBy={(option) => option.category}
          getOptionLabel={(option) => {
            const prereq = featMetaMap.get(option.id)?.prereqText
            return prereq ? `${option.name} (${prereq})` : option.name
          }}
          value={selectedToAdd}
          inputValue={searchInput}
          onInputChange={(_, newValue, reason) => {
            if (reason === 'reset') {
              setSearchInput('')
            } else {
              setSearchInput(newValue)
            }
          }}
          onHighlightChange={(_, option) => {
            startTransition(() => setHighlightedOption(option))
          }}
          onChange={(_, val) => handleSelect(val)}
          clearOnBlur
          renderOption={(props, option) => {
            const { key, ...rest } = props
            const meta = featMetaMap.get(option.id)
            const prereq = meta?.prereqText ?? ''
            const isMissingPrereq = missingPrereqSet.has(option.id)
            const isAutoIncluded = hoveredMissingPrereqSet.has(option.id)
            const isAlreadySelected = !option.repeatable && selectedSet.has(option.id)
            const unselectedChainCount = (meta?.chain ?? []).filter(
              (id) => !selectedSet.has(id) && !autoGrantedIds.has(id),
            ).length
            return (
              <Box
                component="li"
                key={key}
                {...rest}
                sx={{
                  ...(isMissingPrereq
                    ? {
                        bgcolor: 'rgba(255, 167, 38, 0.16) !important',
                        borderLeft: '3px solid #ffa726',
                      }
                    : isAutoIncluded
                      ? {
                          bgcolor: 'rgba(144, 202, 249, 0.16) !important',
                          borderLeft: '3px solid #90caf9',
                        }
                      : {}),
                }}
              >
                <FeatTooltip feat={option} featMap={featMap} placement="right">
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%', minWidth: 0 }}>
                    <FeatIcon featId={option.id} category={option.category} size={24} />
                    <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                      <Typography variant="body2" fontWeight={600} component="span">
                        {option.name}
                      </Typography>
                      {option.tier && option.tier !== 'heroic' && (
                        <Chip
                          size="small"
                          variant="outlined"
                          label={FEAT_TIER_BADGE_STYLES[option.tier].label}
                          sx={{
                            ml: 0.6,
                            height: 17,
                            fontSize: '0.6rem',
                            fontWeight: 700,
                            bgcolor: FEAT_TIER_BADGE_STYLES[option.tier].bgcolor,
                            color: FEAT_TIER_BADGE_STYLES[option.tier].color,
                            borderColor: FEAT_TIER_BADGE_STYLES[option.tier].borderColor,
                          }}
                        />
                      )}
                      {prereq && (
                        <Typography variant="caption" color="text.secondary" component="span" sx={{ ml: 0.75 }}>
                          ({prereq})
                        </Typography>
                      )}
                    </Box>
                    {isMissingPrereq && (
                      <Chip
                        size="small"
                        color="warning"
                        label="Required Prereq"
                        sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, flexShrink: 0 }}
                      />
                    )}
                    {!isMissingPrereq && isAutoIncluded && (
                      <Chip
                        size="small"
                        color="info"
                        variant="outlined"
                        label="Auto-included"
                        sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, flexShrink: 0 }}
                      />
                    )}
                    {!isAlreadySelected && unselectedChainCount > 0 && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="primary"
                        label={`+${unselectedChainCount} prereq${unselectedChainCount === 1 ? '' : 's'}`}
                        sx={{ height: 20, fontSize: '0.66rem', flexShrink: 0 }}
                      />
                    )}
                    {isAlreadySelected && (
                      <Chip
                        size="small"
                        variant="outlined"
                        label="Added"
                        sx={{ height: 20, fontSize: '0.66rem', opacity: 0.65, flexShrink: 0 }}
                      />
                    )}
                  </Box>
                </FeatTooltip>
              </Box>
            )
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Add Feat"
              placeholder="Search e.g. Improved Critical, Overwhelming Critical, Doublestrike, Scion of Arborea..."
            />
          )}
        />

        {missingPrereqCount > 0 && (
          <Button
            size="small"
            variant="contained"
            color="warning"
            startIcon={<AutoFixHighIcon />}
            onClick={onAddMissingPrereqs}
            sx={{ textTransform: 'none' }}
          >
            Add {missingPrereqCount} Missing Prereq{missingPrereqCount === 1 ? '' : 's'}
          </Button>
        )}
      </Stack>
    </>
  )
})

export default function FeatPlannerPanel({
  config,
  onChange,
  featAssignment,
  onUnpinFeat,
}: FeatPlannerPanelProps) {
  const [hoveredDeleteIndex, setHoveredDeleteIndex] = useState<number | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customEffect, setCustomEffect] = useState('')
  const [customMinBab, setCustomMinBab] = useState('')
  const [customMinAb, setCustomMinAb] = useState<AbilityId | ''>('')
  const [customMinAbVal, setCustomMinAbVal] = useState('13')
  const [customPools, setCustomPools] = useState<FeatPoolId[]>([])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const featMap = useMemo(() => getAllFeatsMap(config.customFeats), [config.customFeats])
  const allFeats = useMemo(
    () =>
      [...DDO_ALL_FEATS, ...config.customFeats].sort(
        (a, b) => a.category.localeCompare(b.category, 'en') || a.name.localeCompare(b.name, 'en'),
      ),
    [config.customFeats],
  )
  const featMetaMap = useMemo(() => {
    const map = new Map<string, PrecomputedFeatMeta>()
    for (const f of allFeats) {
      const prereqText = formatFeatPrereqs(f, featMap)
      const tierLabel = f.tier && f.tier !== 'heroic' ? FEAT_TIER_BADGE_STYLES[f.tier].label : 'heroic'
      map.set(f.id, {
        prereqText,
        searchHaystack: `${f.name} ${prereqText} ${f.category} ${tierLabel}`.toLowerCase(),
        chain: getPrerequisiteChain(f.id, featMap),
      })
    }
    return map
  }, [allFeats, featMap])

  const slotSummary = useMemo(() => {
    const race = RACE_MAP[config.raceId]
    const generalCount = STANDARD_FEAT_LEVELS.length
    const raceCount = race.extraLevel1Feat ? 1 : 0
    const classBonus: Array<{ label: string; count: number }> = []
    const autoFeats: string[] = []
    let bonusTotal = 0

    for (const entry of config.classSplit) {
      if (entry.levels <= 0) continue
      const cls = CLASS_MAP[entry.classId]
      const count = cls.bonusFeatLevels.filter((lv) => lv <= entry.levels).length
      if (count > 0) {
        classBonus.push({ label: `${cls.shortName} Bonus`, count })
        bonusTotal += count
      }
      if (cls.autoGrantedFeats) {
        for (const ag of cls.autoGrantedFeats) {
          if (ag.classLevel <= entry.levels) {
            autoFeats.push(featMap.get(ag.featId)?.name ?? ag.featId)
          }
        }
      }
    }

    const epicCount = EPIC_FEAT_LEVELS.length
    const destinyCount = EPIC_DESTINY_FEAT_LEVELS.length
    const legendaryCount = LEGENDARY_FEAT_LEVELS.length

    return {
      generalCount,
      raceCount,
      classBonus,
      epicCount,
      destinyCount,
      legendaryCount,
      totalSelectable:
        generalCount + raceCount + bonusTotal + epicCount + destinyCount + legendaryCount,
      autoFeats,
    }
  }, [config.classSplit, config.raceId, featMap])

  // Map each requiredFeat index to its assigned slot using exact reqIndex (with auto-granted fallback)
  const assignedByIndex = useMemo(() => {
    const map = new Map<number, AssignedFeat>()
    if (!featAssignment?.feasible) return map
    const usedAssignmentIdx = new Set<number>()
    config.requiredFeats.forEach((entry, reqIdx) => {
      const exactIdx = featAssignment.assignments.findIndex(
        (a, aIdx) => a.reqIndex === reqIdx && !usedAssignmentIdx.has(aIdx),
      )
      if (exactIdx !== -1) {
        usedAssignmentIdx.add(exactIdx)
        map.set(reqIdx, featAssignment.assignments[exactIdx])
        return
      }
      const fallbackIdx = featAssignment.assignments.findIndex(
        (a, aIdx) =>
          a.featId === entry.featId &&
          (a.isAutoGranted || a.isAlreadyTaken) &&
          !usedAssignmentIdx.has(aIdx),
      )
      if (fallbackIdx !== -1) {
        usedAssignmentIdx.add(fallbackIdx)
        map.set(reqIdx, featAssignment.assignments[fallbackIdx])
      }
    })
    return map
  }, [config.requiredFeats, featAssignment])

  const classAutoGrantedIds = useMemo(() => {
    const set = new Set<string>()
    for (const entry of config.classSplit) {
      if (entry.levels <= 0) continue
      const cls = CLASS_MAP[entry.classId]
      if (!cls.autoGrantedFeats) continue
      for (const ag of cls.autoGrantedFeats) {
        if (ag.classLevel <= entry.levels) set.add(ag.featId)
      }
    }
    return set
  }, [config.classSplit])

  const autoGrantedIds = useMemo(() => {
    const set = new Set<string>(classAutoGrantedIds)
    if (config.currentProgress?.takenFeatIds) {
      for (const fid of config.currentProgress.takenFeatIds) {
        set.add(fid)
      }
    }
    return set
  }, [classAutoGrantedIds, config.currentProgress])

  const selectedFeatIds = useMemo(
    () => config.requiredFeats.map((f) => f.featId),
    [config.requiredFeats],
  )
  const selectedSet = useMemo(() => new Set(selectedFeatIds), [selectedFeatIds])
  const missingPrereqs = useMemo(
    () => getMissingPrerequisites(selectedFeatIds, featMap).filter((id) => !autoGrantedIds.has(id)),
    [autoGrantedIds, selectedFeatIds, featMap],
  )
  const missingPrereqSet = useMemo(() => new Set(missingPrereqs), [missingPrereqs])

  const combatStylesSelected = useMemo(() => {
    const styles: string[] = []
    for (const id of selectedFeatIds) {
      const def = featMap.get(id)
      if (def?.mutuallyExclusiveGroup === 'combat_style') styles.push(def.name)
    }
    return styles
  }, [featMap, selectedFeatIds])

  const sortIds = useMemo(() => {
    const occ = new Map<string, number>()
    return config.requiredFeats.map((f) => {
      const n = (occ.get(f.featId) ?? 0) + 1
      occ.set(f.featId, n)
      return `${f.featId}__occ${n}`
    })
  }, [config.requiredFeats])

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = sortIds.indexOf(String(active.id))
    const newIndex = sortIds.indexOf(String(over.id))
    if (oldIndex !== -1 && newIndex !== -1) {
      onChange({
        ...config,
        requiredFeats: arrayMove(config.requiredFeats, oldIndex, newIndex),
      })
    }
  }

  const handleAddFeat = useCallback(
    (feat: DdoFeatDef | null) => {
      if (!feat) return
      const existingCount = config.requiredFeats.filter((f) => f.featId === feat.id).length
      if (!feat.repeatable && existingCount > 0) {
        return
      }
      if (feat.repeatable && feat.maxRepeats && existingCount >= feat.maxRepeats) {
        return
      }
      // Auto-add any missing transitive prerequisite feats in dependency order before this feat
      const prereqChain = featMetaMap.get(feat.id)?.chain ?? getPrerequisiteChain(feat.id, featMap)
      const missingEntries: RequiredFeatEntry[] = []
      for (const pid of prereqChain) {
        if (!selectedSet.has(pid) && !autoGrantedIds.has(pid)) {
          missingEntries.push({ featId: pid })
        }
      }
      onChange({
        ...config,
        requiredFeats: [...config.requiredFeats, ...missingEntries, { featId: feat.id }],
      })
    },
    [autoGrantedIds, config, featMap, featMetaMap, onChange, selectedSet],
  )

  const handleAddMissingPrereqs = useCallback(() => {
    const next: RequiredFeatEntry[] = [...config.requiredFeats]
    const existing = new Set(next.map((f) => f.featId))
    for (const id of missingPrereqs) {
      if (!existing.has(id)) {
        next.unshift({ featId: id })
        existing.add(id)
      }
    }
    onChange({ ...config, requiredFeats: next })
  }, [config, missingPrereqs, onChange])

  const handleRemoveFeat = (index: number) => {
    setHoveredDeleteIndex(null)
    const dependentIndices = getDependentFeatIndicesOnRemove(
      index,
      config.requiredFeats,
      classAutoGrantedIds,
      config.raceId,
      featMap,
    )
    const nextRequiredFeats = config.requiredFeats.filter(
      (_, i) => i !== index && !dependentIndices.has(i),
    )

    // Keep Mid-TR takenFeatIds / takenFeatPins in sync when a taken feat is deleted from Required Feats.
    let nextProgress = config.currentProgress
    if (nextProgress?.takenFeatIds && nextProgress.takenFeatIds.length > 0) {
      const remainingCounts = new Map<string, number>()
      for (const f of nextRequiredFeats) {
        remainingCounts.set(f.featId, (remainingCounts.get(f.featId) ?? 0) + 1)
      }
      const nextTakenIds: string[] = []
      const nextTakenPins: Array<{ level: number; slotIndex: number } | null> = []
      const oldPins = nextProgress.takenFeatPins
      for (let i = 0; i < nextProgress.takenFeatIds.length; i++) {
        const fid = nextProgress.takenFeatIds[i]
        const rem = remainingCounts.get(fid) ?? 0
        if (rem > 0) {
          remainingCounts.set(fid, rem - 1)
          nextTakenIds.push(fid)
          if (oldPins) nextTakenPins.push(oldPins[i] ?? null)
        }
      }
      if (nextTakenIds.length !== nextProgress.takenFeatIds.length) {
        nextProgress = {
          ...nextProgress,
          takenFeatIds: nextTakenIds.length > 0 ? nextTakenIds : undefined,
          takenFeatPins:
            oldPins && nextTakenIds.length > 0 && nextTakenPins.some((p) => p !== null)
              ? nextTakenPins
              : undefined,
        }
      }
    }

    onChange({
      ...config,
      requiredFeats: nextRequiredFeats,
      ...(nextProgress !== config.currentProgress ? { currentProgress: nextProgress } : {}),
    })
  }

  const deleteCascade = useMemo(() => {
    if (
      hoveredDeleteIndex === null ||
      hoveredDeleteIndex < 0 ||
      hoveredDeleteIndex >= config.requiredFeats.length
    ) {
      return { dependentIndices: new Set<number>(), dependentNames: [] as string[], hoveredFeatName: undefined }
    }
    const hoveredEntry = config.requiredFeats[hoveredDeleteIndex]
    const hoveredFeatName = featMap.get(hoveredEntry.featId)?.name ?? hoveredEntry.featId
    const dependentIndices = getDependentFeatIndicesOnRemove(
      hoveredDeleteIndex,
      config.requiredFeats,
      classAutoGrantedIds,
      config.raceId,
      featMap,
    )
    const dependentNames: string[] = []
    for (const idx of dependentIndices) {
      const fid = config.requiredFeats[idx]?.featId
      if (fid) dependentNames.push(featMap.get(fid)?.name ?? fid)
    }
    return { dependentIndices, dependentNames, hoveredFeatName }
  }, [classAutoGrantedIds, config.raceId, config.requiredFeats, featMap, hoveredDeleteIndex])

  const handleSaveCustomFeat = () => {
    const trimmed = customName.trim()
    if (!trimmed) return
    const slug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'feat'
    const id = `custom_${slug}_${Date.now()}`
    const parsedBab = customMinBab.trim() ? Number.parseInt(customMinBab, 10) : NaN
    const minBab = Number.isFinite(parsedBab) && parsedBab > 0 ? Math.min(20, parsedBab) : undefined
    const parsedAb = Number.parseInt(customMinAbVal, 10)
    const minAbilities =
      customMinAb && Number.isFinite(parsedAb) && parsedAb > 0
        ? { [customMinAb]: Math.max(1, Math.min(30, parsedAb)) }
        : undefined
    const def: DdoFeatDef = {
      id,
      name: trimmed,
      category: 'Custom',
      effect: customEffect.trim() || undefined,
      minBab,
      minAbilities,
      bonusPools: customPools.length > 0 ? customPools : undefined,
      isCustom: true,
    }
    onChange({
      ...config,
      customFeats: [...config.customFeats, def],
      requiredFeats: [...config.requiredFeats, { featId: id }],
    })
    setCustomName('')
    setCustomEffect('')
    setCustomMinBab('')
    setCustomMinAb('')
    setCustomMinAbVal('13')
    setCustomPools([])
    setCustomOpen(false)
  }

  return (
    <Paper sx={{ p: 2, height: '100%' }}>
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
          <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 0.25 }}>
            <Box
              component="span"
              sx={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                bgcolor: 'rgba(144, 202, 249, 0.16)',
                color: 'primary.light',
                fontSize: '0.74rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              3
            </Box>
            <Typography variant="subtitle1" fontWeight="bold">
              Required Feats (Lv 1–36)
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Drag to prioritize learning order. Feats are auto-scheduled into eligible slots.
          </Typography>
        </Box>

        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() => setCustomOpen(true)}
          sx={{ textTransform: 'none' }}
        >
          Custom Feat
        </Button>
      </Stack>

      {/* Slot Summary Strip */}
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={0.75} sx={{ mb: 1.5 }}>
        <Chip
          size="small"
          color={config.requiredFeats.length > slotSummary.totalSelectable ? 'error' : 'primary'}
          label={`Selected: ${config.requiredFeats.length} / ${slotSummary.totalSelectable} slots`}
          sx={{ height: 26 }}
        />
        <Chip size="small" variant="outlined" label={`General: ${slotSummary.generalCount} (1,3,6,9,12,15,18)`} sx={{ height: 26 }} />
        {slotSummary.raceCount > 0 && (
          <Chip size="small" variant="outlined" color="info" label="Race Bonus: 1 (Lv 1)" sx={{ height: 26 }} />
        )}
        {slotSummary.classBonus.map((b) => (
          <Chip
            key={b.label}
            size="small"
            variant="outlined"
            label={`${b.label}: ${b.count}`}
            sx={{ height: 26, borderColor: BONUS_FEAT_BORDER, color: BONUS_FEAT_BG }}
          />
        ))}
        {slotSummary.epicCount > 0 && (
          <Chip
            size="small"
            variant="outlined"
            label={`Epic: ${slotSummary.epicCount}`}
            sx={{
              height: 26,
              bgcolor: FEAT_TIER_BADGE_STYLES.epic.bgcolor,
              borderColor: FEAT_TIER_BADGE_STYLES.epic.borderColor,
              color: FEAT_TIER_BADGE_STYLES.epic.color,
            }}
          />
        )}
        {slotSummary.destinyCount > 0 && (
          <Chip
            size="small"
            variant="outlined"
            label={`Destiny: ${slotSummary.destinyCount}`}
            sx={{
              height: 26,
              bgcolor: FEAT_TIER_BADGE_STYLES.epic_destiny.bgcolor,
              borderColor: FEAT_TIER_BADGE_STYLES.epic_destiny.borderColor,
              color: FEAT_TIER_BADGE_STYLES.epic_destiny.color,
            }}
          />
        )}
        {slotSummary.legendaryCount > 0 && (
          <Chip
            size="small"
            variant="outlined"
            label={`Legendary: ${slotSummary.legendaryCount}`}
            sx={{
              height: 26,
              bgcolor: FEAT_TIER_BADGE_STYLES.legendary.bgcolor,
              borderColor: FEAT_TIER_BADGE_STYLES.legendary.borderColor,
              color: FEAT_TIER_BADGE_STYLES.legendary.color,
            }}
          />
        )}
        {slotSummary.autoFeats.length > 0 && (
          <Chip
            size="small"
            variant="outlined"
            label={`Auto-granted: ${slotSummary.autoFeats.join(', ')}`}
            sx={{ height: 26 }}
          />
        )}
      </Stack>

      <FeatSearchBar
        allFeats={allFeats}
        featMap={featMap}
        featMetaMap={featMetaMap}
        selectedSet={selectedSet}
        autoGrantedIds={autoGrantedIds}
        missingPrereqSet={missingPrereqSet}
        missingPrereqCount={missingPrereqs.length}
        onAddFeat={handleAddFeat}
        onAddMissingPrereqs={handleAddMissingPrereqs}
      />

      {/* Non-blocking advisory warning */}
      {combatStylesSelected.length > 1 && (
        <Alert severity="warning" sx={{ mb: 1.5, py: 0.25 }}>
          Mutually exclusive combat styles selected: {combatStylesSelected.join(', ')}.
        </Alert>
      )}

      {/* Sortable Selected Feats List */}
      {config.requiredFeats.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={sortIds} strategy={verticalListSortingStrategy}>
            <Stack spacing={0.75}>
              {config.requiredFeats.map((entry, idx) => {
                const def = featMap.get(entry.featId)
                if (!def) return null
                return (
                  <SortableFeatRow
                    key={sortIds[idx]}
                    sortId={sortIds[idx]}
                    entry={entry}
                    index={idx}
                    def={def}
                    featMap={featMap}
                    prereqText={featMetaMap.get(def.id)?.prereqText ?? ''}
                    assigned={assignedByIndex.get(idx)}
                    isDeleteSourceWarning={
                      hoveredDeleteIndex === idx && deleteCascade.dependentIndices.size > 0
                    }
                    isDependentWarning={deleteCascade.dependentIndices.has(idx)}
                    deleteWarningTooltip={
                      hoveredDeleteIndex === idx && deleteCascade.dependentNames.length > 0
                        ? `Remove ${def.name} and dependent feats: ${deleteCascade.dependentNames.join(', ')}`
                        : `Remove ${def.name}`
                    }
                    brokenByFeatName={
                      deleteCascade.dependentIndices.has(idx)
                        ? deleteCascade.hoveredFeatName
                        : undefined
                    }
                    onDeleteHoverChange={(hovering) =>
                      setHoveredDeleteIndex(hovering ? idx : null)
                    }
                    onUnpinFeat={onUnpinFeat}
                    onRemove={handleRemoveFeat}
                  />
                )
              })}
            </Stack>
          </SortableContext>
        </DndContext>
      ) : (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            py: 2.5,
            px: 2,
            textAlign: 'center',
            border: '1px dashed',
            borderColor: 'divider',
            borderRadius: 1,
          }}
        >
          Search above to add heroic, epic, destiny, or legendary feats (optional). Feats are auto-scheduled into eligible slots.
        </Typography>
      )}

      {/* Custom Feat Dialog */}
      <Dialog open={customOpen} onClose={() => setCustomOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add Custom Feat</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField
              size="small"
              label="Feat Name"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 60 } }}
              fullWidth
            />
            <TextField
              size="small"
              label="Effect (optional)"
              placeholder="e.g. +2 to-hit and +2 damage with..."
              value={customEffect}
              onChange={(e) => setCustomEffect(e.target.value)}
              multiline
              minRows={2}
              fullWidth
            />
            <TextField
              size="small"
              type="number"
              label="Min BAB (optional)"
              value={customMinBab}
              onChange={(e) => setCustomMinBab(e.target.value)}
              slotProps={{ htmlInput: { min: 0, max: 20 } }}
              fullWidth
            />
            <Stack direction="row" gap={1}>
              <FormControl size="small" sx={{ flexGrow: 1 }}>
                <InputLabel id="custom-ab-label">Min Ability</InputLabel>
                <Select
                  labelId="custom-ab-label"
                  label="Min Ability"
                  value={customMinAb}
                  onChange={(e) => setCustomMinAb(e.target.value as AbilityId | '')}
                >
                  <MenuItem value="">None</MenuItem>
                  {ABILITY_IDS.map((ab) => (
                    <MenuItem key={ab} value={ab}>
                      {ABILITY_LABELS[ab]}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {customMinAb && (
                <TextField
                  size="small"
                  type="number"
                  label="Score"
                  value={customMinAbVal}
                  onChange={(e) => setCustomMinAbVal(e.target.value)}
                  slotProps={{ htmlInput: { min: 1, max: 30 } }}
                  sx={{ width: 90 }}
                />
              )}
            </Stack>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Eligible Class Bonus Feat Pools (optional):
              </Typography>
              <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.5}>
                {POOL_OPTIONS.map((p) => {
                  const active = customPools.includes(p.id)
                  return (
                    <Chip
                      key={p.id}
                      size="small"
                      clickable
                      color={active ? 'secondary' : 'default'}
                      variant={active ? 'filled' : 'outlined'}
                      label={p.label}
                      onClick={() =>
                        setCustomPools((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                        )
                      }
                    />
                  )
                })}
              </Stack>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCustomOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveCustomFeat} disabled={!customName.trim()}>
            Add Feat
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  )
}
