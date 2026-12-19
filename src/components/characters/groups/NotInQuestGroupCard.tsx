import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import { Box, List, ListSubheader, Paper, Tooltip, Typography } from '@mui/material'

import { Quest } from '@/api/ddoAudit'
import { LfmDisplayData } from '@/domains/lfm/lfmHelpers'
import { PlayerGroup } from '@/contexts/useCharacter'

import PlayerRow from './PlayerRow'

interface NotInQuestGroupCardProps {
  title?: string
  groups: PlayerGroup[]
  quests: Record<string, Quest>
  areas: Record<string, { id: string; name: string; is_public: boolean; is_wilderness: boolean }>
  lfmByCharacterName: Map<string, LfmDisplayData>
  getLocationDuration?: (characterId: string) => number | null
  showUnknownLocationId?: boolean
  onPlayerClick: (group: PlayerGroup) => void
  onLfmClick: (lfm: LfmDisplayData) => void
}

/**
 * Renders a card for characters that are online but not in a categorized location
 * (not in public areas, wilderness, or recognized quests).
 */
export default function NotInQuestGroupCard({
  title = 'Not in quest',
  groups,
  quests,
  areas,
  lfmByCharacterName,
  getLocationDuration,
  showUnknownLocationId = false,
  onPlayerClick,
  onLfmClick,
}: NotInQuestGroupCardProps) {
  if (groups.length === 0) return null

  // Group by area name
  const groupsByArea: Record<string, PlayerGroup[]> = {}
  groups.forEach((group) => {
    const onlineChar = (group.chars ?? []).find((c) => c?.is_online)
    const areaId = onlineChar?.location_id
    const areaName = (areaId && areas[areaId]?.name) || (showUnknownLocationId && areaId ? `Unknown Area (${areaId})` : 'Unknown Area')
    if (!groupsByArea[areaName]) groupsByArea[areaName] = []
    groupsByArea[areaName].push(group)
  })

  const sortedAreas = Object.keys(groupsByArea).sort((a, b) => a.localeCompare(b))

  return (
    <Paper variant="outlined" sx={{ mb: 2, overflow: 'hidden', borderColor: 'success.main' }}>
      <ListSubheader sx={{ bgcolor: 'action.hover', borderBottom: 1, borderColor: 'divider', py: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PlaceOutlinedIcon sx={{ fontSize: 18 }} />
          <Typography variant="subtitle2">{title}</Typography>
        </Box>
      </ListSubheader>
      <List dense disablePadding>
        {sortedAreas.map((areaLabel) => {
          const firstGroup = groupsByArea[areaLabel][0]
          const onlineChar = (firstGroup.chars ?? []).find((c) => c?.is_online)
          const areaId = onlineChar?.location_id
          const area = areaId ? areas[areaId] : null

          let tooltipTitle = ''
          if (area?.is_public) tooltipTitle = 'Public Area'
          else if (area?.is_wilderness) tooltipTitle = 'Wilderness'

          return (
            <Box key={areaLabel}>
              <Tooltip title={tooltipTitle} arrow placement="top">
                <ListSubheader
                  sx={{
                    lineHeight: '30px',
                    bgcolor: 'inherit',
                    opacity: 0.8,
                    cursor: tooltipTitle ? 'help' : 'default',
                  }}
                >
                  {areaLabel}
                </ListSubheader>
              </Tooltip>
              {groupsByArea[areaLabel].map((g) => (
                <PlayerRow
                  key={`${g.player}-${(g.chars ?? []).map((c) => c.id).join(',')}`}
                  group={g}
                  showLocation={false}
                  quests={quests}
                  areas={areas}
                  lfmByCharacterName={lfmByCharacterName}
                  getLocationDuration={getLocationDuration}
                  onPlayerClick={onPlayerClick}
                  onLfmClick={onLfmClick}
                />
              ))}
            </Box>
          )
        })}
      </List>
    </Paper>
  )
}
