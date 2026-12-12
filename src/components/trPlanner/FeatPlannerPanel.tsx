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
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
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
  Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'

import DdoWikiLink from '@/components/shared/DdoWikiLink'
import {
  ABILITY_IDS,
  ABILITY_LABELS,
  CLASS_MAP,
  RACE_MAP,
  STANDARD_FEAT_LEVELS,
} from '@/domains/trPlanner/ddoData'
import {
  DDO_HEROIC_FEATS,
  getAllFeatsMap,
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
  RequiredFeatEntry,
  TrPlannerConfig,
} from '@/domains/trPlanner/types'

import FeatTooltip from './FeatTooltip'
import { BONUS_FEAT_BG, BONUS_FEAT_BORDER, BONUS_FEAT_TEXT, FeatIcon } from './TrPlannerIcons'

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

function formatFeatPrereqs(def: DdoFeatDef, featMap: Map<string, DdoFeatDef>): string {
  return getFeatPrereqLines(def, featMap).join(' · ')
}

interface SortableFeatRowProps {
  sortId: string
  entry: RequiredFeatEntry
  index: number
  total: number
  def: DdoFeatDef
  featMap: Map<string, DdoFeatDef>
  assigned?: AssignedFeat
  onMove: (index: number, delta: -1 | 1) => void
  onUnpinFeat?: (index: number) => void
  onMaxLevelChange: (index: number, raw: string) => void
  onRemove: (index: number) => void
}

function SortableFeatRow({
  sortId,
  entry,
  index,
  total,
  def,
  featMap,
  assigned,
  onMove,
  onUnpinFeat,
  onMaxLevelChange,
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
  const prereqText = formatFeatPrereqs(def, featMap)

  const assignmentNote = assigned
    ? assigned.isAutoGranted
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
        borderColor: entry.pinLevel ? 'primary.main' : 'divider',
        borderRadius: 1,
        bgcolor: 'background.paper',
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

        <Typography
          variant="caption"
          fontWeight={700}
          color="text.secondary"
          sx={{ minWidth: 22, fontVariantNumeric: 'tabular-nums' }}
        >
          #{index + 1}
        </Typography>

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
            {def.wikiSlug && <DdoWikiLink wikiUrl={`https://ddowiki.com/page/${def.wikiSlug}`} />}
            {assigned ? (
              <Chip
                size="small"
                color={assigned.isAutoGranted ? 'default' : assigned.pool === 'any' ? 'primary' : 'default'}
                variant={assigned.isAutoGranted ? 'outlined' : 'filled'}
                onDelete={entry.pinLevel !== undefined && onUnpinFeat ? () => onUnpinFeat(index) : undefined}
                label={
                  <Stack component="span" direction="row" alignItems="center" gap={0.4}>
                    {entry.pinLevel !== undefined && <LockIcon sx={{ fontSize: 13 }} />}
                    <span>
                      {assigned.isAutoGranted
                        ? `Auto @ Lv ${assigned.level} (${assigned.sourceLabel})`
                        : `Lv ${assigned.level} · ${assigned.sourceLabel}`}
                    </span>
                  </Stack>
                }
                sx={{
                  height: 24,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  ...(!assigned.isAutoGranted && assigned.pool !== 'any'
                    ? {
                        bgcolor: BONUS_FEAT_BG,
                        color: BONUS_FEAT_TEXT,
                        '& .MuiChip-deleteIcon': { color: 'rgba(20, 14, 36, 0.7)' },
                      }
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

      <Stack
        direction="row"
        alignItems="center"
        gap={0.75}
        sx={{ ml: 'auto', flexShrink: 0 }}
      >
        <TextField
          size="small"
          type="number"
          label="By Lv ≤"
          placeholder="20"
          value={entry.maxLevel ?? ''}
          onChange={(e) => onMaxLevelChange(index, e.target.value)}
          slotProps={{ htmlInput: { min: 1, max: 20, style: { paddingTop: 5, paddingBottom: 5, fontSize: '0.8rem' } } }}
          sx={{ width: 76 }}
        />

        <Stack direction="row" alignItems="center">
          <IconButton
            size="small"
            aria-label={`Move ${def.name} up`}
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
            sx={{ p: 0.35 }}
          >
            <ArrowUpwardIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            aria-label={`Move ${def.name} down`}
            disabled={index === total - 1}
            onClick={() => onMove(index, 1)}
            sx={{ p: 0.35 }}
          >
            <ArrowDownwardIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            aria-label={`Remove ${def.name}`}
            onClick={() => onRemove(index)}
            sx={{ p: 0.35 }}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
    </Box>
  )
}

export default function FeatPlannerPanel({
  config,
  onChange,
  featAssignment,
  onUnpinFeat,
}: FeatPlannerPanelProps) {
  const [selectedToAdd, setSelectedToAdd] = useState<DdoFeatDef | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [highlightedOption, setHighlightedOption] = useState<DdoFeatDef | null>(null)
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
    () => [...DDO_HEROIC_FEATS, ...config.customFeats],
    [config.customFeats],
  )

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

    return {
      generalCount,
      raceCount,
      classBonus,
      totalSelectable: generalCount + raceCount + bonusTotal,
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
        (a, aIdx) => a.featId === entry.featId && a.isAutoGranted && !usedAssignmentIdx.has(aIdx),
      )
      if (fallbackIdx !== -1) {
        usedAssignmentIdx.add(fallbackIdx)
        map.set(reqIdx, featAssignment.assignments[fallbackIdx])
      }
    })
    return map
  }, [config.requiredFeats, featAssignment])

  const autoGrantedIds = useMemo(() => {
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
  const hoveredMissingPrereqSet = useMemo(() => {
    if (!highlightedOption) return new Set<string>()
    const chain = getPrerequisiteChain(highlightedOption.id, featMap)
    return new Set(chain.filter((id) => !selectedSet.has(id) && !autoGrantedIds.has(id)))
  }, [autoGrantedIds, featMap, highlightedOption, selectedSet])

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

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= config.requiredFeats.length) return
    onChange({
      ...config,
      requiredFeats: arrayMove(config.requiredFeats, index, nextIdx),
    })
  }

  const handleAddFeat = (feat: DdoFeatDef | null) => {
    setSelectedToAdd(null)
    setSearchInput('')
    setHighlightedOption(null)
    if (!feat) return
    const existingCount = config.requiredFeats.filter((f) => f.featId === feat.id).length
    if (!feat.repeatable && existingCount > 0) {
      return
    }
    if (feat.repeatable && feat.maxRepeats && existingCount >= feat.maxRepeats) {
      return
    }
    // Auto-add any missing transitive prerequisite feats in dependency order before this feat
    const prereqChain = getPrerequisiteChain(feat.id, featMap)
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
  }

  const handleAddMissingPrereqs = () => {
    const next: RequiredFeatEntry[] = [...config.requiredFeats]
    const existing = new Set(next.map((f) => f.featId))
    for (const id of missingPrereqs) {
      if (!existing.has(id)) {
        next.unshift({ featId: id })
        existing.add(id)
      }
    }
    onChange({ ...config, requiredFeats: next })
  }

  const handleRemoveFeat = (index: number) => {
    onChange({
      ...config,
      requiredFeats: config.requiredFeats.filter((_, i) => i !== index),
    })
  }

  const handleMaxLevelChange = (index: number, raw: string) => {
    const val = raw.trim() === '' ? undefined : Math.max(1, Math.min(20, Number.parseInt(raw, 10) || 20))
    onChange({
      ...config,
      requiredFeats: config.requiredFeats.map((f, i) => (i === index ? { ...f, maxLevel: val } : f)),
    })
  }

  const handleSaveCustomFeat = () => {
    const trimmed = customName.trim()
    if (!trimmed) return
    const id = `custom_${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`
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
    <Paper sx={{ p: 2, mb: 2 }}>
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
            3. Required Heroic Feats (Drag to Prioritize Learning Order)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Feats higher in the list are scheduled earlier. Drag feats between slots directly in the 1–20 table below to pin or swap them.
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
        {slotSummary.autoFeats.length > 0 && (
          <Chip
            size="small"
            variant="outlined"
            label={`Auto-granted: ${slotSummary.autoFeats.join(', ')}`}
            sx={{ height: 26 }}
          />
        )}
      </Stack>

      {/* Add Feat Autocomplete */}
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1.5} sx={{ mb: 1.5 }}>
        <Autocomplete
          size="small"
          sx={{ minWidth: { xs: '100%', sm: 320 }, flexGrow: 1 }}
          options={allFeats}
          groupBy={(option) => option.category}
          getOptionLabel={(option) => {
            const prereq = formatFeatPrereqs(option, featMap)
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
          onHighlightChange={(_, option) => setHighlightedOption(option)}
          onChange={(_, val) => handleAddFeat(val)}
          clearOnBlur
          renderOption={(props, option) => {
            const { key, ...rest } = props
            const prereq = formatFeatPrereqs(option, featMap)
            const isMissingPrereq = missingPrereqSet.has(option.id)
            const isAutoIncluded = hoveredMissingPrereqSet.has(option.id)
            const isAlreadySelected = !option.repeatable && selectedSet.has(option.id)
            const unselectedChainCount = getPrerequisiteChain(option.id, featMap).filter(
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
              label="Add Heroic Feat"
              placeholder="Search e.g. Shield Deflection, Dragonmark, Improved Critical, GTHF, Past Life..."
            />
          )}
        />

        {missingPrereqs.length > 0 && (
          <Button
            size="small"
            variant="contained"
            color="warning"
            startIcon={<AutoFixHighIcon />}
            onClick={handleAddMissingPrereqs}
            sx={{ textTransform: 'none' }}
          >
            Add {missingPrereqs.length} Missing Prereq{missingPrereqs.length === 1 ? '' : 's'}
          </Button>
        )}
      </Stack>

      {/* Non-blocking advisory warning */}
      {combatStylesSelected.length > 1 && (
        <Alert severity="warning" sx={{ mb: 1.5, py: 0.25 }}>
          Mutually exclusive combat styles selected: {combatStylesSelected.join(', ')}.
        </Alert>
      )}

      {/* Sortable Selected Feats List */}
      {config.requiredFeats.length > 0 && (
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
                    total={config.requiredFeats.length}
                    def={def}
                    featMap={featMap}
                    assigned={assignedByIndex.get(idx)}
                    onMove={handleMove}
                    onUnpinFeat={onUnpinFeat}
                    onMaxLevelChange={handleMaxLevelChange}
                    onRemove={handleRemoveFeat}
                  />
                )
              })}
            </Stack>
          </SortableContext>
        </DndContext>
      )}

      {/* Custom Feat Dialog */}
      <Dialog open={customOpen} onClose={() => setCustomOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add Custom Heroic Feat</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField
              size="small"
              label="Feat Name"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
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
