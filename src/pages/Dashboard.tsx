import PersonSearchIcon from '@mui/icons-material/PersonSearch'
import { Box, Button, Container, Paper } from '@mui/material'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  fetchCharactersByIds,
  fetchQuestsById,
  fetchRaidActivity,
  parseCharacterIds,
  Quest,
  CharacterData,
  RaidActivityEntry,
} from '@/api/ddoAudit'
import CharactersSection from '@/components/characters/CharactersSection'
import LfmRaidsSection from '@/components/lfm/LfmRaidsSection'
import RaidTimerSection from '@/components/raids/RaidTimerSection'
import Controls from '@/components/shared/Controls'
import IdleWarningDialog from '@/components/shared/IdleWarningDialog'
import ServiceNewsDialog from '@/components/shared/ServiceNewsDialog'
import { CHARACTERS } from '@/config/characters'
import { CharacterProvider } from '@/contexts/CharacterContext'
import { useConfig } from '@/contexts/useConfig'
import { useLfm } from '@/contexts/useLfm'
import { useRemarks } from '@/contexts/useRemarks'
import {
  buildRaidGroups,
  groupEntriesByPlayer
} from '@/domains/raids/raidLogic'
import { useIdleTimer } from '@/hooks/useIdleTimer'

export default function Dashboard() {
  const [characterIdsInput] = useState(Object.keys(CHARACTERS).join(','))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)
  const [charactersById, setCharactersById] = useState<Record<string, CharacterData>>({})
  const [raidActivity, setRaidActivity] = useState<RaidActivityEntry[]>([])
  const [questsById, setQuestsById] = useState<Record<string, Quest>>({})
  const [now, setNow] = useState(() => new Date())
  const [collapsedPlayerGroups, setCollapsedPlayerGroups] = useState(() => new Set<string>())
  const [expandedRaids, setExpandedRaids] = useState(() => new Set<string>())
  const [serviceNewsOpen, setServiceNewsOpen] = useState(false)
  const serviceNewsShownRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const resetRaidCollapseRef = useRef(true)
  const loadingRef = useRef(false)

  const { autoRefreshEnabled } = useConfig()
  const { refresh: refreshLfm, serverInfo, loading: lfmLoading } = useLfm()
  const { openFindCharacter } = useRemarks()

  const characterIds = useMemo(() => parseCharacterIds(characterIdsInput), [characterIdsInput])

  const raidGroups = useMemo(() => {
    return buildRaidGroups({ raidActivity, questsById, charactersById })
  }, [raidActivity, questsById, charactersById])

  useEffect(() => {
    if (!resetRaidCollapseRef.current) return
    if (!raidGroups.length) return

    const next = new Set<string>()
    for (const rg of raidGroups) {
      const perPlayer = groupEntriesByPlayer(rg.entries, now)
      for (const pg of perPlayer) next.add(`${rg.questId}:${pg.player}`)
    }
    setCollapsedPlayerGroups(next)
    resetRaidCollapseRef.current = false
  }, [raidGroups, now])

  const load = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError('')

    try {
      const ids = parseCharacterIds(characterIdsInput)
      if (!ids.length) {
        setError('Enter at least one numeric character id.')
        return
      }

      const [quests, characters, raids] = await Promise.all([
        fetchQuestsById(),
        fetchCharactersByIds(ids, { signal: controller.signal }),
        fetchRaidActivity(ids, { signal: controller.signal }),
        refreshLfm(controller.signal).catch(() => { }), // Allow this to fail silently as LfmContext handles error
      ])

      setQuestsById(quests)
      setCharactersById(characters)
      setRaidActivity(raids)
      setLastUpdatedAt(new Date())
    } catch (e) {
      const error = e as Error
      if (error?.name === 'AbortError') return
      setError(error?.message ?? String(e))
    } finally {
      setLoading(false)
    }
  }, [characterIdsInput, refreshLfm])

  const {
    showIdleWarning,
    handleToggleAutoRefresh,
    handleIdleWarningReEnable,
    handleIdleWarningClose,
  } = useIdleTimer({ onReEnable: load })

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    loadingRef.current = loading
  }, [loading])

  // Show the downtime notice once per dashboard mount, when the server first reports offline.
  useEffect(() => {
    if (serverInfo.isOnline !== false || serviceNewsShownRef.current) return
    serviceNewsShownRef.current = true
    setServiceNewsOpen(true)
  }, [serverInfo.isOnline])

  useEffect(() => {
    if (!autoRefreshEnabled || serverInfo.isOnline === false) return

    const id = setInterval(() => {
      if (loadingRef.current) return
      load()
    }, 10_000)

    return () => clearInterval(id)
  }, [autoRefreshEnabled, load, serverInfo.isOnline])

  const isCollapsed = useCallback((questId: string, playerName: string) => {
    return collapsedPlayerGroups.has(`${questId}:${playerName}`)
  }, [collapsedPlayerGroups])

  const toggleCollapsed = useCallback((questId: string, playerName: string) => {
    const key = `${questId}:${playerName}`
    setCollapsedPlayerGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const isRaidCollapsed = useCallback((questId: string) => {
    return !expandedRaids.has(String(questId))
  }, [expandedRaids])

  const toggleRaidCollapsed = useCallback((questId: string) => {
    const key = String(questId)
    setExpandedRaids((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  return (
    <CharacterProvider charactersById={charactersById} raidActivity={raidActivity} questsById={questsById}>
      <Container maxWidth={false} sx={{ maxWidth: 1920, mx: 'auto', py: { xs: 2, md: 3 }, px: 2 }}>
        <Controls
          loading={loading || lfmLoading}
          onRefresh={load}
          autoRefreshEnabled={autoRefreshEnabled}
          onToggleAutoRefresh={handleToggleAutoRefresh}
          lastUpdatedAt={lastUpdatedAt}
          error={error}
        />

        <Box
          sx={{
            mt: { xs: 2.5, md: 3 },
            display: 'grid',
            gap: 2.5,
            alignItems: 'start',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'minmax(240px, 4fr) minmax(0, 8fr)',
              md: 'minmax(250px, 3fr) minmax(0, 9fr)',
              lg: 'minmax(260px, 2.5fr) minmax(0, 9.5fr)',
              xl: 'minmax(250px, 2.2fr) minmax(580px, 4.6fr) minmax(560px, 5.2fr)',
            },
          }}
        >
          <Box
            component="aside"
            aria-label="Characters"
            sx={{
              gridColumn: '1',
              gridRow: { xs: 'auto', sm: '1 / span 2', xl: '1' },
              position: { sm: 'sticky' },
              top: { sm: 76, lg: 108, xl: 76 },
              minWidth: 0,
            }}
          >
            <Paper
              sx={{
                p: 2,
                maxHeight: {
                  sm: 'calc(100vh - 140px)',
                  lg: 'calc(100vh - 172px)',
                  xl: 'calc(100vh - 140px)',
                },
                overflowY: { sm: 'auto' },
              }}
            >
              <CharactersSection
                loading={loading}
                hasFetched={!!lastUpdatedAt}
                characterCount={characterIds.length}
                raidGroups={raidGroups}
              />
            </Paper>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<PersonSearchIcon />}
              onClick={() => openFindCharacter()}
              sx={{ mt: 1 }}
            >
              Find character
            </Button>
          </Box>

          <Box
            component="section"
            aria-label="Looking for More"
            sx={{
              gridColumn: { xs: '1', sm: '2', xl: '2' },
              gridRow: { xs: 'auto', sm: '1', xl: '1' },
              position: { xl: 'sticky' },
              top: { xl: 76 },
              minWidth: 0,
            }}
          >
            <LfmRaidsSection raidGroups={raidGroups} />
          </Box>

          <Box
            component="section"
            aria-label="Raid Timers"
            sx={{
              gridColumn: { xs: '1', sm: '2', xl: '3' },
              gridRow: { xs: 'auto', sm: '2', xl: '1' },
              minWidth: 0,
            }}
          >
            <RaidTimerSection
              loading={loading}
              hasFetched={!!lastUpdatedAt}
              raidGroups={raidGroups}
              isRaidCollapsed={isRaidCollapsed}
              toggleRaidCollapsed={toggleRaidCollapsed}
              isPlayerCollapsed={isCollapsed}
              togglePlayerCollapsed={toggleCollapsed}
            />
          </Box>
        </Box>
      </Container>
      <IdleWarningDialog
        open={showIdleWarning}
        onReEnable={handleIdleWarningReEnable}
        onClose={handleIdleWarningClose}
      />
      <ServiceNewsDialog open={serviceNewsOpen} onClose={() => setServiceNewsOpen(false)} />
    </CharacterProvider>
  )
}
