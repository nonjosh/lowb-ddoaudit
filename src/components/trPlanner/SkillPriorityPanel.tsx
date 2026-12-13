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
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'

import DdoWikiLink from '@/components/shared/DdoWikiLink'
import {
  CLASS_MAP,
  DDO_SKILLS,
  SKILL_MAP,
  TUMBLE_RANK_OPTIONS,
  getMaxEffectiveRankForSplit,
  isClassSkill,
} from '@/domains/trPlanner/ddoData'
import type {
  ClassId,
  SkillId,
  SkillPriorityItem,
  TumbleTargetRank,
} from '@/domains/trPlanner/types'

import { ClassChip, SkillIcon } from './TrPlannerIcons'

interface SkillPriorityPanelProps {
  skillPriorities: SkillPriorityItem[]
  activeClassIds: ClassId[]
  onChange: (next: SkillPriorityItem[]) => void
}

interface SortableSkillRowProps {
  item: SkillPriorityItem
  index: number
  activeClassIds: ClassId[]
  onTargetChange: (skillId: SkillId, targetRank: 'max' | TumbleTargetRank) => void
  onRemove: (skillId: SkillId) => void
}

function getTumbleTooltip(rank: TumbleTargetRank, maxRank: number): string {
  if (rank === 1) return '1 natural rank — Unlocks tumbling'
  if (rank === 10) return '10 natural ranks — +1 Tumble charge'
  if (maxRank < 20) return 'Requires Tumble as a class skill (max 11 cross-class)'
  return '20 natural ranks — +2 Tumble charges'
}

function SortableSkillRow({
  item,
  index,
  activeClassIds,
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
        gap={0.75}
        sx={{ flexShrink: 0, ml: 'auto' }}
      >
        {item.skillId === 'tumble' ? (
          <Box
            role="group"
            aria-label="Tumble target ranks"
            sx={{
              display: 'inline-flex',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              overflow: 'hidden',
            }}
          >
            {TUMBLE_RANK_OPTIONS.map((rank) => {
              const selected = item.targetRank === rank
              const disabled = rank === 20 && maxRank < 20
              return (
                <Tooltip key={rank} title={getTumbleTooltip(rank, maxRank)} arrow>
                  <span>
                    <Button
                      size="small"
                      variant={selected ? 'contained' : 'text'}
                      color={selected ? 'primary' : 'inherit'}
                      disabled={disabled}
                      aria-pressed={selected}
                      onClick={() => onTargetChange('tumble', rank)}
                      sx={{
                        minWidth: 34,
                        px: 0.75,
                        py: 0.25,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        borderRadius: 0,
                        lineHeight: 1.4,
                      }}
                    >
                      {rank}
                    </Button>
                  </span>
                </Tooltip>
              )
            })}
          </Box>
        ) : (
          <Typography
            variant="caption"
            color="text.secondary"
            fontWeight={600}
            sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
          >
            Max {maxRank}
          </Typography>
        )}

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

  const handleTargetChange = (skillId: SkillId, targetRank: 'max' | TumbleTargetRank) => {
    onChange(
      skillPriorities.map((p) => (p.skillId === skillId ? { ...p, targetRank } : p)),
    )
  }

  const handleRemove = (skillId: SkillId) => {
    onChange(skillPriorities.filter((p) => p.skillId !== skillId))
  }

  const handleAddSkill = (skillId: SkillId) => {
    if (!skillId || selectedIds.has(skillId)) return
    const defaultTarget: 'max' | TumbleTargetRank = skillId === 'tumble' ? 1 : 'max'
    onChange([...skillPriorities, { skillId, targetRank: defaultTarget }])
  }

  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 1 }}>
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
              4
            </Box>
            <Typography variant="subtitle1" fontWeight="bold">
              Skill Priorities
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Drag to order highest (#1) to lowest. Tumble uses 1 / 10 / 20 charge breakpoints.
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
                activeClassIds={activeClassIds}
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
