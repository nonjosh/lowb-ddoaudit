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
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import {
  Box,
  Chip,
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

import DdoWikiLink from '@/components/shared/DdoWikiLink'
import {
  CLASS_MAP,
  DDO_SKILLS,
  SKILL_MAP,
  getMaxEffectiveRankForSplit,
  isClassSkill,
} from '@/domains/trPlanner/ddoData'
import type { ClassId, SkillId, SkillPriorityItem } from '@/domains/trPlanner/types'

import { ClassChip, SkillIcon } from './TrPlannerIcons'

interface SkillPriorityPanelProps {
  skillPriorities: SkillPriorityItem[]
  activeClassIds: ClassId[]
  onChange: (next: SkillPriorityItem[]) => void
}

interface SortableSkillRowProps {
  item: SkillPriorityItem
  index: number
  total: number
  activeClassIds: ClassId[]
  onMove: (index: number, delta: -1 | 1) => void
  onTargetChange: (skillId: SkillId, targetRank: number | 'max') => void
  onRemove: (skillId: SkillId) => void
}

function SortableSkillRow({
  item,
  index,
  total,
  activeClassIds,
  onMove,
  onTargetChange,
  onRemove,
}: SortableSkillRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.skillId,
  })

  const skill = SKILL_MAP[item.skillId]
  const maxRank = getMaxEffectiveRankForSplit(item.skillId, activeClassIds)
  const grantingClasses = activeClassIds.filter((c) => isClassSkill(c, item.skillId))

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  }

  return (
    <Box
      ref={setNodeRef}
      style={style}
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 0.75,
        px: 0.75,
        py: 0.6,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        bgcolor: 'background.paper',
      }}
    >
      <IconButton
        size="small"
        aria-label={`Drag ${skill.name}`}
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

      <Stack direction="row" alignItems="center" gap={0.75} sx={{ minWidth: 135, flex: '1 1 135px' }}>
        <SkillIcon skillId={item.skillId} size={24} />
        <Typography variant="body2" fontWeight={600} noWrap>
          {skill.name}
        </Typography>
        <DdoWikiLink wikiUrl={`https://ddowiki.com/page/${skill.wikiSlug}`} />
      </Stack>

      <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.5}>
        {grantingClasses.length > 0 ? (
          grantingClasses.map((c) => (
            <ClassChip key={c} classId={c} label={CLASS_MAP[c].shortName} iconSize={18} />
          ))
        ) : (
          <Chip size="small" variant="outlined" label="Cross-class" sx={{ height: 26, fontSize: '0.72rem' }} />
        )}
      </Stack>

      <Stack
        direction="row"
        alignItems="center"
        justifyContent="flex-end"
        gap={0.5}
        sx={{ minWidth: 146, flexShrink: 0, ml: 'auto' }}
      >
        <FormControl size="small" sx={{ minWidth: 80 }}>
          <Select
            inputProps={{ 'aria-label': `${skill.name} target mode` }}
            value={item.targetRank === 'max' ? 'max' : 'custom'}
            onChange={(e) => {
              if (e.target.value === 'max') {
                onTargetChange(item.skillId, 'max')
              } else {
                onTargetChange(item.skillId, Math.min(10, maxRank || 1))
              }
            }}
            sx={{ fontSize: '0.8rem' }}
          >
            <MenuItem value="max">Max ({maxRank})</MenuItem>
            <MenuItem value="custom">Fixed</MenuItem>
          </Select>
        </FormControl>

        {item.targetRank !== 'max' && (
          <TextField
            size="small"
            type="number"
            value={item.targetRank}
            onChange={(e) => {
              const val = Math.max(0, Math.min(maxRank || 23, Number.parseInt(e.target.value, 10) || 0))
              onTargetChange(item.skillId, val)
            }}
            slotProps={{ htmlInput: { min: 0, max: maxRank || 23, 'aria-label': `${skill.name} target rank` } }}
            sx={{ width: 60 }}
          />
        )}
      </Stack>

      <Stack direction="row" alignItems="center" sx={{ flexShrink: 0 }}>
        <IconButton
          size="small"
          aria-label={`Move ${skill.name} up`}
          disabled={index === 0}
          onClick={() => onMove(index, -1)}
          sx={{ p: 0.35 }}
        >
          <ArrowUpwardIcon fontSize="small" />
        </IconButton>
        <IconButton
          size="small"
          aria-label={`Move ${skill.name} down`}
          disabled={index === total - 1}
          onClick={() => onMove(index, 1)}
          sx={{ p: 0.35 }}
        >
          <ArrowDownwardIcon fontSize="small" />
        </IconButton>
        <IconButton
          size="small"
          aria-label={`Remove ${skill.name}`}
          onClick={() => onRemove(item.skillId)}
          sx={{ p: 0.35 }}
        >
          <DeleteOutlineIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Box>
  )
}

export default function SkillPriorityPanel({
  skillPriorities,
  activeClassIds,
  onChange,
}: SkillPriorityPanelProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const selectedIds = new Set(skillPriorities.map((p) => p.skillId))
  const availableToAdd = DDO_SKILLS.filter((s) => !selectedIds.has(s.id))

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = skillPriorities.findIndex((p) => p.skillId === active.id)
    const newIndex = skillPriorities.findIndex((p) => p.skillId === over.id)
    if (oldIndex !== -1 && newIndex !== -1) {
      onChange(arrayMove(skillPriorities, oldIndex, newIndex))
    }
  }

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= skillPriorities.length) return
    onChange(arrayMove(skillPriorities, index, nextIdx))
  }

  const handleTargetChange = (skillId: SkillId, targetRank: number | 'max') => {
    onChange(
      skillPriorities.map((p) => (p.skillId === skillId ? { ...p, targetRank } : p)),
    )
  }

  const handleRemove = (skillId: SkillId) => {
    onChange(skillPriorities.filter((p) => p.skillId !== skillId))
  }

  const handleAddSkill = (skillId: SkillId) => {
    if (!skillId || selectedIds.has(skillId)) return
    const defaultTarget: number | 'max' = skillId === 'tumble' ? 1 : 'max'
    onChange([...skillPriorities, { skillId, targetRank: defaultTarget }])
  }

  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 1 }}>
        <Box>
          <Typography variant="subtitle1" fontWeight="bold">
            2. Skill Priorities &amp; Targets
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Drag or use arrows to order from highest (#1) to lowest priority.
          </Typography>
        </Box>

        <FormControl size="small" sx={{ minWidth: 190 }}>
          <InputLabel id="tr-add-skill-label">Add Skill</InputLabel>
          <Select
            labelId="tr-add-skill-label"
            label="Add Skill"
            value=""
            onChange={(e) => handleAddSkill(e.target.value as SkillId)}
            disabled={availableToAdd.length === 0}
          >
            {availableToAdd.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                <Stack direction="row" alignItems="center" gap={0.75}>
                  <SkillIcon skillId={s.id} size={22} />
                  <span>
                    {s.name} ({s.keyAbility.toUpperCase()})
                  </span>
                </Stack>
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={skillPriorities.map((p) => p.skillId)}
          strategy={verticalListSortingStrategy}
        >
          <Stack spacing={0.75}>
            {skillPriorities.map((item, idx) => (
              <SortableSkillRow
                key={item.skillId}
                item={item}
                index={idx}
                total={skillPriorities.length}
                activeClassIds={activeClassIds}
                onMove={handleMove}
                onTargetChange={handleTargetChange}
                onRemove={handleRemove}
              />
            ))}
          </Stack>
        </SortableContext>
      </DndContext>

      {skillPriorities.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
          Add skills above to optimize your heroic skill point allocation.
        </Typography>
      )}
    </Paper>
  )
}
