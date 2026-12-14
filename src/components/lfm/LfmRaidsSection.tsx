import DirectionsRailwayIcon from '@mui/icons-material/DirectionsRailway'
import FavoriteIcon from '@mui/icons-material/Favorite'
import GroupAddIcon from '@mui/icons-material/GroupAdd'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Skeleton,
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
import { Fragment, useEffect, useMemo, useState } from 'react'

import { useLfm } from '@/contexts/useLfm'
import { useCharacter } from '@/contexts/useCharacter'
import { useRemarks } from '@/contexts/useRemarks'
import { useWishlist } from '@/contexts/useWishlist'
import ItemLootButton from '@/components/items/ItemLootButton'
import RemarkBadge from '@/components/remarks/RemarkBadge'
import QuestTierFilter from '@/components/shared/QuestTierFilter'
import ServiceNewsDialog from '@/components/shared/ServiceNewsDialog'
import { filterAndSortLfms, LfmDisplayData, normalizeLfm } from '@/domains/lfm/lfmHelpers'
import { RaidGroup } from '@/domains/raids/raidLogic'
import { getPlayerDisplayName, groupEntriesByPlayer } from '@/domains/raids/raidLogic'
import { buildRaidTrainCatalog, detectRaidTrain } from '@/domains/raids/raidTrainLogic'

import GuildCharactersDialog from './GuildCharactersDialog'
import LfmParticipantsDialog from './LfmParticipantsDialog'
import ServerPlayerStatsDialog from './ServerPlayerStatsDialog'

interface LfmRaidsSectionProps {
  raidGroups: RaidGroup[]
}


export default function LfmRaidsSection({ raidGroups }: LfmRaidsSectionProps) {
  const { lfms: lfmsById, loading, error, serverInfo, lastUpdatedAt } = useLfm()
  const { questsById } = useCharacter()
  const { hasWishForQuestName } = useWishlist()
  const { openFindCharacter } = useRemarks()
  const serverPlayers = serverInfo.players
  const isServerOnline = serverInfo.isOnline
  const hasFetched = !!lastUpdatedAt

  const [now, setNow] = useState(() => new Date())
  const [questFilter, setQuestFilter] = useState('raid')
  const [tierFilter, setTierFilter] = useState('legendary')
  const [selectedLfmId, setSelectedLfmId] = useState<string | null>(null)
  const [selectedGuildName, setSelectedGuildName] = useState<string | null>(null)
  const [playerStatsOpen, setPlayerStatsOpen] = useState(false)
  const [serviceNewsOpen, setServiceNewsOpen] = useState(false)
  const rawCount = useMemo(() => Object.keys(lfmsById ?? {}).length, [lfmsById])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const selectedRaidData = useMemo(() => {
    if (!selectedLfmId) return null
    const lfm = lfmsById?.[selectedLfmId]
    const questId = lfm?.quest_id ? String(lfm.quest_id) : null
    if (!questId) return null

    const raidGroup = raidGroups.find((rg) => rg.questId === questId)
    if (!raidGroup) return null
    const perPlayerEligible = groupEntriesByPlayer(raidGroup.entries, now)
    return { raidGroup, perPlayerEligible }
  }, [selectedLfmId, raidGroups, now, lfmsById])

  const raidTrainCatalog = useMemo(
    () => buildRaidTrainCatalog(raidGroups, questsById),
    [raidGroups, questsById],
  )

  const raidLfms = useMemo(() => {
    const lfms = Object.values(lfmsById ?? {})
    const normalized: LfmDisplayData[] = []
    for (const lfm of lfms) {
      const quest = questsById?.[String(lfm?.quest_id ?? '')] ?? null
      const normalizedLfm = normalizeLfm(lfm, quest)
      if (normalizedLfm) normalized.push(normalizedLfm)
    }

    // Override isRaid and maxPlayers for LFMs with NO QUEST SELECTED but raid train in comment
    for (const lfm of normalized) {
      const questId = String(lfm.questId)
      if (questId === '0' && lfm.comment && raidTrainCatalog.length > 0) {
        const matched = detectRaidTrain(lfm.comment, raidTrainCatalog)
        if (matched.length >= 2) {
          lfm.isRaid = true
          lfm.maxPlayers = 12
          lfm.openSlots = Math.max(0, 12 - lfm.memberCount)
        }
      }
    }

    return filterAndSortLfms(normalized, questFilter, tierFilter)
  }, [lfmsById, questsById, questFilter, tierFilter, raidTrainCatalog])

  const selectedLfm = useMemo(() => {
    if (!selectedLfmId) return null
    return raidLfms.find(l => l.id === selectedLfmId) || null
  }, [selectedLfmId, raidLfms])

  const shownCount = raidLfms.length
  const totalCount = rawCount

  // Detect which LFMs have raid trains in their comments
  const trainLfmIds = useMemo(() => {
    const ids = new Set<string>()
    for (const l of raidLfms) {
      if (l.comment && raidTrainCatalog.length > 0) {
        const matched = detectRaidTrain(l.comment, raidTrainCatalog)
        if (matched.length >= 2) ids.add(l.id)
      }
    }
    return ids
  }, [raidLfms, raidTrainCatalog])

  // If server is offline, show message and do not render LFM table.
  if (isServerOnline === false) {
    return (
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 1 }}>
          <GroupAddIcon />
          <Typography variant="h5" sx={{ mb: 0 }}>
            LFMs
          </Typography>
        </Box>
        <Alert severity="error" sx={{ mt: 2 }}>
          The Shadowdale server is currently <b>offline</b>. LFM data is unavailable.
        </Alert>
        <Button size="small" sx={{ mt: 1 }} aria-haspopup="dialog" onClick={() => setServiceNewsOpen(true)}>
          View service news
        </Button>
        <ServiceNewsDialog open={serviceNewsOpen} onClose={() => setServiceNewsOpen(false)} />
      </Paper>
    )
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        maxHeight: { xl: 'calc(100vh - 96px)' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <GroupAddIcon />
          <Typography variant="h5" sx={{ mb: 0 }}>
            LFMs
          </Typography>
        </Box>
        <Chip size="small" variant="outlined" label={`Showing ${shownCount} out of ${totalCount}`} />
        <Chip
          size="small"
          variant="outlined"
          icon={<Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: isServerOnline ? 'success.main' : 'error.main', ml: 1 }} />}
          label={`Online: ${serverPlayers ?? '—'}`}
          sx={{ cursor: 'pointer' }}
          onClick={() => setPlayerStatsOpen(true)}
        />
        {loading && <CircularProgress size={20} />}
        <Tooltip title="DDO Audit Grouping (Shadowdale)">
          <IconButton
            size="small"
            component="a"
            href="https://www.ddoaudit.com/grouping/shadowdale"
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: 'text.secondary' }}
          >
            <OpenInNewIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <QuestTierFilter value={tierFilter} onChange={setTierFilter} />

          <ToggleButtonGroup
            size="small"
            value={questFilter}
            exclusive
            onChange={(_, v) => {
              if (v) setQuestFilter(v)
            }}
            aria-label="quest filter"
          >
            <ToggleButton value="raid" aria-label="raids only">
              Raids
            </ToggleButton>
            <ToggleButton value="all" aria-label="all quests">
              All
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>

      {error ? <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert> : null}

      {!raidLfms.length ? (
        !hasFetched ? (
          <Stack spacing={1.5}>
            {[1, 2].map((i) => (
              <Skeleton key={i} variant="rectangular" height={64} sx={{ borderRadius: 1 }} />
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No open LFMs found.
          </Typography>
        )
      ) : (
        <TableContainer component={Box} sx={{ mt: 1, flex: 1, minHeight: 0, maxHeight: { lg: 360, xl: 'none' }, overflow: 'auto' }}>
          <Table size="small" stickyHeader aria-label="lfm table" sx={{ tableLayout: 'fixed', width: '100%' }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: '34%', bgcolor: 'background.paper' }}>Quest</TableCell>
                <TableCell sx={{ width: '24%', bgcolor: 'background.paper' }}>Leader</TableCell>
                <TableCell align="right" sx={{ width: 56, bgcolor: 'background.paper' }}>
                  <Box
                    component="span"
                    sx={{
                      position: 'absolute',
                      width: '1px',
                      height: '1px',
                      padding: 0,
                      margin: '-1px',
                      overflow: 'hidden',
                      clip: 'rect(0, 0, 0, 0)',
                      whiteSpace: 'nowrap',
                      border: 0,
                    }}
                  >
                    Party
                  </Box>
                </TableCell>
                <TableCell sx={{ bgcolor: 'background.paper' }}>Comment</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {raidLfms.map((l) => (
                <Fragment key={l.id}>
                  <TableRow
                    hover
                    sx={{
                      bgcolor: 'inherit',
                      ...(l.hasFriendInside && {
                        boxShadow: (theme) =>
                          `inset 0 2px 0 0 ${theme.palette.success.main}, inset 2px 0 0 0 ${theme.palette.success.main}, inset -2px 0 0 0 ${theme.palette.success.main}`,
                      }),
                    }}
                    onClick={() => setSelectedLfmId(l.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <TableCell sx={{ minWidth: 0 }}>
                      {l.questName ? (
                        <>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
                            <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
                              {l.questName}
                            </Typography>
                            {hasWishForQuestName(l.questName) ? (
                              <Tooltip title="Contains an item in your wish list">
                                <FavoriteIcon sx={{ width: 16, height: 16, color: 'error.main' }} />
                              </Tooltip>
                            ) : null}
                            <ItemLootButton
                              questName={l.questName}
                              questId={l.questId}
                              areaId={l.areaId}
                              questLevelHint={l.questLevel}
                            />
                          </Box>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="caption" color="text.secondary">
                              {typeof l.questLevel === 'number' ? `Quest Lv ${l.questLevel}` : 'Quest Lv —'}
                            </Typography>
                            <Typography variant="caption" fontWeight={600} sx={{ color: l.difficultyColor }}>
                              {l.difficultyDisplay}
                            </Typography>
                            {l.isRaid && questFilter !== 'raid' ? (
                              <Chip size="small" variant="outlined" label="Raid" />
                            ) : null}
                          </Stack>
                        </>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Typography
                          component="button"
                          type="button"
                          variant="body2"
                          noWrap
                          onClick={(event) => {
                            event.stopPropagation()
                            openFindCharacter(l.leaderName, l.leaderId)
                          }}
                          sx={{
                            border: 0,
                            bgcolor: 'transparent',
                            p: 0,
                            font: 'inherit',
                            color: 'inherit',
                            cursor: 'pointer',
                            textAlign: 'left',
                            '&:hover': { textDecoration: 'underline' },
                            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                          }}
                        >
                          {l.leaderName}
                        </Typography>
                        <RemarkBadge characterName={l.leaderName} characterId={l.leaderId} />
                      </Stack>
                      {l.leaderGuildName ? (
                        <Typography
                          variant="caption"
                          color={l.leaderGuildIsMajority ? 'primary' : 'text.secondary'}
                          sx={{
                            ...(l.leaderGuildIsMajority ? { fontWeight: 600 } : undefined),
                            cursor: 'pointer',
                            '&:hover': { textDecoration: 'underline' },
                          }}
                          noWrap
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedGuildName(l.leaderGuildName)
                          }}
                        >
                          {l.leaderGuildName}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell align="right">
                      {l.memberCount}/{l.maxPlayers}
                    </TableCell>
                    <TableCell sx={{ minWidth: 0 }}>
                      <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                        <Typography variant="body2" noWrap>
                          {l.comment || '—'}
                        </Typography>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          {typeof l.adventureActiveMinutes === 'number' ? (
                            <Typography variant="caption" sx={{ color: 'info.main' }} noWrap>
                              Active {l.adventureActiveMinutes} min
                            </Typography>
                          ) : null}
                          {trainLfmIds.has(l.id) && (
                            <Tooltip title="Raid train detected">
                              <DirectionsRailwayIcon sx={{ width: 14, height: 14, color: 'warning.main' }} />
                            </Tooltip>
                          )}
                        </Stack>
                      </Stack>
                    </TableCell>
                  </TableRow>

                  {Array.isArray(l.friendPlayersInside) && l.friendPlayersInside.length ? (
                    <TableRow
                      hover
                      sx={{
                        bgcolor: 'inherit',
                        boxShadow: (theme) =>
                          `inset 0 -2px 0 0 ${theme.palette.success.main}, inset 2px 0 0 0 ${theme.palette.success.main}, inset -2px 0 0 0 ${theme.palette.success.main}`,
                      }}
                      onClick={() => setSelectedLfmId(l.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <TableCell colSpan={4} sx={{ py: 0.5 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="caption" color="text.secondary">
                            Friends inside:
                          </Typography>
                          {l.friendPlayersInside.map((p) => (
                            <Chip
                              key={p}
                              size="small"
                              color="success"
                              variant="outlined"
                              label={getPlayerDisplayName(p)}
                            />
                          ))}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <LfmParticipantsDialog selectedLfm={selectedLfm} onClose={() => setSelectedLfmId(null)} selectedRaidData={selectedRaidData} raidGroups={raidGroups} onGuildClick={setSelectedGuildName} />
      <GuildCharactersDialog
        guildName={selectedGuildName}
        serverName="shadowdale"
        onClose={() => setSelectedGuildName(null)}
        onLfmClick={(lfm) => {
          setSelectedGuildName(null)
          setSelectedLfmId(lfm.id)
        }}
      />
      <ServerPlayerStatsDialog open={playerStatsOpen} onClose={() => setPlayerStatsOpen(false)} />
    </Paper>
  )
}
