import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Box,
  Chip,
  Collapse,
  Container,
  FormControl,
  InputLabel,
  Link,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Button
} from '@mui/material'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { fetchAreasById, fetchQuestsById, Quest } from '@/api/ddoAudit'
import { Item, ITEM_MAX_LEVEL } from '@/api/ddoGearPlanner'
import ItemTable from '@/components/items/ItemTable'
import ItemTableFilters from '@/components/items/ItemTableFilters'
import ItemTableRow from '@/components/items/ItemTableRow'
import { ITEM_TABLE_COLUMN_WIDTHS } from '@/components/items/itemTableConstants'
import { useGearPlanner } from '@/contexts/useGearPlanner'
import { useTrove } from '@/contexts/useTrove'
import { useWishlist } from '@/contexts/useWishlist'
import { formatAffixPlain } from '@/utils/affixHelpers'

type GroupingMode = 'none' | 'quest' | 'pack' | 'slot'

interface GroupedItems {
  key: string
  label: string
  sublabel?: string
  questLevel?: string
  isWilderness?: boolean
  items: Item[]
}

const EFFECT_FILTER_SEPARATOR = '::'

function encodeEffectFilter(effect: string, bonusType?: string): string {
  return bonusType ? `${effect}${EFFECT_FILTER_SEPARATOR}${bonusType}` : effect
}

function decodeEffectFilter(filterValue: string): { effect: string; bonusType?: string } {
  const separatorIndex = filterValue.indexOf(EFFECT_FILTER_SEPARATOR)
  if (separatorIndex === -1) {
    return { effect: filterValue }
  }

  return {
    effect: filterValue.slice(0, separatorIndex),
    bonusType: filterValue.slice(separatorIndex + EFFECT_FILTER_SEPARATOR.length),
  }
}

function matchesEffectFilter(filterValue: string, affix: { name: string; type?: string }): boolean {
  const { effect, bonusType } = decodeEffectFilter(filterValue)
  if (affix.name !== effect) return false
  if (!bonusType) return true
  return (affix.type || 'Untyped') === bonusType
}

const SLOT_ORDER: string[] = [
  'Head', 'Eyes', 'Neck', 'Trinket', 'Cloak', 'Belt',
  'Ring', 'Gloves', 'Bracers', 'Boots', 'Armor',
  'Offhand', 'Weapon', 'Quiver', 'Augment',
]

interface CollapsibleGroupProps {
  group: GroupedItems
  defaultExpanded?: boolean
  isQuestGroup?: boolean
  children: ReactNode
}

function CollapsibleGroup({ group, defaultExpanded = true, isQuestGroup = false, children }: CollapsibleGroupProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  return (
    <>
      <TableRow
        onClick={() => setExpanded(!expanded)}
        sx={{ cursor: 'pointer', bgcolor: 'action.hover' }}
      >
        <TableCell colSpan={5}>
          <Stack direction="row" alignItems="center" spacing={1}>
            {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            {isQuestGroup ? (
              <>
                <Link
                  href={`https://ddowiki.com/page/${group.label.replace(/\s+/g, '_')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  sx={{
                    fontWeight: 'bold',
                    fontSize: '0.875rem',
                    textDecoration: 'none',
                    '&:hover': {
                      textDecoration: 'underline',
                      color: 'primary.main'
                    }
                  }}
                >
                  {group.label}
                </Link>
                {group.questLevel && (
                  <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                    ({group.questLevel})
                  </Typography>
                )}
                {group.isWilderness && (
                  <Chip size="small" label="Wilderness" variant="outlined" color="success" sx={{ height: 20, fontSize: '0.7rem' }} />
                )}
                {group.sublabel && (
                  <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                    — {group.sublabel}
                  </Typography>
                )}
              </>
            ) : (
              <Typography variant="subtitle2" fontWeight="bold">
                {group.label}
              </Typography>
            )}
            <Chip size="small" label={group.items.length} />
          </Stack>
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell colSpan={5} sx={{ p: 0 }}>
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            {children}
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  )
}

export default function ItemWiki() {
  const location = useLocation()
  const navigate = useNavigate()
  const { items, augmentItems, craftingData, setsData, loading, refresh, error } = useGearPlanner()
  const { isWished } = useWishlist()
  const { hasItem, importedAt } = useTrove()

  const [searchText, setSearchText] = useState('')
  const [packFilter, setPackFilter] = useState<string[]>([])
  const [questFilter, setQuestFilter] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<string[]>([])
  const [effectFilter, setEffectFilter] = useState<string[]>([])
  const [craftingFilter, setCraftingFilter] = useState<string[]>([])
  const [minMl, setMinMl] = useState(1)
  const [maxMl, setMaxMl] = useState(ITEM_MAX_LEVEL)
  const [showAvailableOnly, setShowAvailableOnly] = useState(false)
  const [questsById, setQuestsById] = useState<Record<string, Quest>>({})
  const [groupingMode, setGroupingMode] = useState<GroupingMode>('none')
  const [wildernessAreaIds, setWildernessAreaIds] = useState<Set<string>>(new Set())

  const boxRef = useRef<HTMLDivElement>(null)

  // Combine regular items with augment items
  const allItems = useMemo(() => [...items, ...augmentItems], [items, augmentItems])

  useEffect(() => {
    fetchQuestsById().then(setQuestsById).catch(console.error)
    fetchAreasById().then(areas => {
      const ids = new Set<string>()
      for (const area of Object.values(areas)) {
        if (area.is_wilderness) ids.add(area.id)
      }
      setWildernessAreaIds(ids)
    }).catch(console.error)
  }, [])

  useEffect(() => {
    if (items.length === 0 && !loading && !error) {
      void refresh(false)
    }
  }, [items.length, loading, error, refresh])

  const showWishlistOnly = useMemo(
    () => new URLSearchParams(location.search).get('wishlist') === '1',
    [location.search],
  )

  const setShowWishlistOnly = (value: boolean) => {
    const params = new URLSearchParams(location.search)
    if (value) {
      params.set('wishlist', '1')
    } else {
      params.delete('wishlist')
    }

    navigate(
      {
        pathname: location.pathname,
        search: params.toString() ? `?${params.toString()}` : '',
      },
      { replace: true },
    )
  }

  const questNameToPack = useMemo(() => {
    const map = new Map<string, string>()
    Object.values(questsById).forEach(q => {
      if (q.name && q.required_adventure_pack) {
        map.set(q.name, q.required_adventure_pack)
      }
    })
    return map
  }, [questsById])

  // ---- Shared cross-filter helper ----
  // Filters allItems by every active filter EXCEPT the one named in `exclude`.
  // This lets each filter's option list reflect all other filters.
  const crossFilterItems = useMemo(() => {
    type Exclude = 'pack' | 'quest' | 'type' | 'effect' | 'crafting' | 'ml' | 'search'

    const matchSearch = (item: Item) => {
      if (searchText === '') return true
      const s = `${item.name} ${item.type || ''} ${item.affixes.map(formatAffixPlain).join(' ')} ${item.crafting?.join(' ') || ''} ${item.artifact ? 'artifact' : ''}`.toLowerCase()
      return s.includes(searchText.toLowerCase())
    }
    const matchPack = (item: Item) => {
      if (packFilter.length === 0) return true
      if (!item.quests) return false
      return item.quests.some(qName => {
        const pack = questNameToPack.get(qName)
        return pack && packFilter.includes(pack)
      })
    }
    const matchQuest = (item: Item) => {
      if (questFilter.length === 0) return true
      if (!item.quests) return false
      return item.quests.some(qName => questFilter.includes(qName))
    }
    const matchType = (item: Item) => {
      if (typeFilter.length === 0) return true
      if (item.slot === 'Augment') return typeFilter.includes('Augments')
      return !!(item.type && typeFilter.includes(item.type))
    }
    const matchEffect = (item: Item) => {
      if (effectFilter.length === 0) return true
      return item.affixes.some((affix) => effectFilter.some((filterValue) => matchesEffectFilter(filterValue, affix)))
    }
    const matchCrafting = (item: Item) => {
      if (craftingFilter.length === 0) return true
      return !!(item.crafting && item.crafting.some(c => craftingFilter.includes(c)))
    }
    const matchML = (item: Item) => item.ml >= minMl && item.ml <= maxMl

    return (exclude: Exclude) => allItems.filter(item => {
      if (exclude !== 'search' && !matchSearch(item)) return false
      if (exclude !== 'pack' && !matchPack(item)) return false
      if (exclude !== 'quest' && !matchQuest(item)) return false
      if (exclude !== 'type' && !matchType(item)) return false
      if (exclude !== 'effect' && !matchEffect(item)) return false
      if (exclude !== 'crafting' && !matchCrafting(item)) return false
      if (exclude !== 'ml' && !matchML(item)) return false
      return true
    })
  }, [allItems, searchText, packFilter, questFilter, typeFilter, effectFilter, craftingFilter, minMl, maxMl, questNameToPack])

  // ---- Derived option lists (each excludes its own filter) ----

  const uniquePacks = useMemo(() => {
    // Items matching all filters except pack
    const relevant = crossFilterItems('pack')
    const packMls = new Map<string, Set<number>>()
    relevant.forEach(item => {
      if (item.quests) {
        item.quests.forEach(qName => {
          const pack = questNameToPack.get(qName)
          if (pack) {
            if (!packMls.has(pack)) packMls.set(pack, new Set())
            // Only track ML for non-augment items
            if (item.slot !== 'Augment') packMls.get(pack)!.add(item.ml)
          }
        })
      }
    })
    return Array.from(packMls.entries()).map(([pack, mls]) => {
      const mlArr = Array.from(mls).sort((a, b) => a - b)
      const mlDisplay = mlArr.length > 0 ? `ML ${mlArr.join(', ')}` : ''
      return { pack, mlRange: mlDisplay }
    }).sort((a, b) => a.pack.localeCompare(b.pack))
  }, [crossFilterItems, questNameToPack])

  const uniqueQuests = useMemo(() => {
    // Items matching all filters except quest (but still respect pack filter)
    const relevant = crossFilterItems('quest')
    const questMls = new Map<string, { pack: string, mls: Set<number> }>()
    relevant.forEach(item => {
      if (item.quests) {
        item.quests.forEach(qName => {
          const pack = questNameToPack.get(qName) || 'Unknown'
          // Respect pack filter even though we exclude quest filter
          if (packFilter.length > 0 && !packFilter.includes(pack)) return
          if (!questMls.has(qName)) questMls.set(qName, { pack, mls: new Set() })
          if (item.slot !== 'Augment') questMls.get(qName)!.mls.add(item.ml)
        })
      }
    })
    return Array.from(questMls.entries()).map(([name, { pack, mls }]) => {
      const mlArr = Array.from(mls).sort((a, b) => a - b)
      const mlDisplay = mlArr.length > 0 ? `ML ${mlArr.join(', ')}` : ''
      return { name, pack, mlRange: mlDisplay }
    }).sort((a, b) => a.name.localeCompare(b.name))
  }, [crossFilterItems, questNameToPack, packFilter])

  const uniqueCraftingSlots = useMemo(() => {
    const relevant = crossFilterItems('crafting')
    const slotCount = new Map<string, number>()
    relevant.forEach(item => {
      if (item.crafting) {
        item.crafting.forEach(slot => {
          slotCount.set(slot, (slotCount.get(slot) || 0) + 1)
        })
      }
    })
    return Array.from(slotCount.entries())
      .map(([slot, count]) => ({ slot, count }))
      .sort((a, b) => a.slot.localeCompare(b.slot))
  }, [crossFilterItems])

  const uniqueTypes = useMemo(() => {
    const relevantItems = crossFilterItems('type')

    const typeMap = new Map<string, { count: number, slot: string }>()
    relevantItems.forEach(item => {
      const key = item.slot === 'Augment' ? 'Augments' : (item.type || 'Unknown')
      const existing = typeMap.get(key)
      if (existing) {
        existing.count++
      } else {
        typeMap.set(key, { count: 1, slot: item.slot || '' })
      }
    })
    return Array.from(typeMap.entries()).map(([type, { count, slot }]) => {
      const isWeapon = slot === 'Weapon'
      const category = slot === 'Armor' ? -1 : (isWeapon ? 2 : (slot === 'Offhand' ? 1 : (type === 'Augments' ? -2 : 0)))
      const display = (slot === 'Offhand' || slot === 'Armor') ? type : (slot && slot !== 'Weapon' ? slot : type)
      return { type, count, display, category }
    }).sort((a, b) => {
      if (a.category !== b.category) return a.category - b.category
      if (a.category === -1) {
        const order = ['Docents', 'Cloth armor', 'Light armor', 'Medium armor', 'Heavy armor']
        const aIndex = order.indexOf(a.display)
        const bIndex = order.indexOf(b.display)
        if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
        if (aIndex !== -1) return -1
        if (bIndex !== -1) return 1
        return a.display.localeCompare(b.display)
      }
      return a.display.localeCompare(b.display)
    })
  }, [crossFilterItems])

  const uniqueEffects = useMemo(() => {
    const relevantItems = crossFilterItems('effect')
    const effectCount = new Map<string, number>()
    relevantItems.forEach(item => {
      const seenEffectKeys = new Set<string>()
      item.affixes.forEach(affix => {
        const broadKey = encodeEffectFilter(affix.name)
        const typedKey = encodeEffectFilter(affix.name, affix.type || 'Untyped')

        if (!seenEffectKeys.has(broadKey)) {
          effectCount.set(broadKey, (effectCount.get(broadKey) || 0) + 1)
          seenEffectKeys.add(broadKey)
        }

        if (!seenEffectKeys.has(typedKey)) {
          effectCount.set(typedKey, (effectCount.get(typedKey) || 0) + 1)
          seenEffectKeys.add(typedKey)
        }
      })
    })
    return Array.from(effectCount.entries())
      .map(([key, count]) => {
        const { effect, bonusType } = decodeEffectFilter(key)
        return { effect, bonusType, key, count }
      })
      .sort((a, b) => {
        const effectComparison = a.effect.localeCompare(b.effect)
        if (effectComparison !== 0) return effectComparison
        if (!a.bonusType && b.bonusType) return -1
        if (a.bonusType && !b.bonusType) return 1
        return (a.bonusType ?? '').localeCompare(b.bonusType ?? '')
      })
  }, [crossFilterItems])

  const filteredItems = useMemo(() => {
    // If no data or still loading initial data (and no stale data), return empty
    if (!allItems.length) return []

    // If no search and no filters, prevent rendering thousands of items
    const hasFilters = searchText !== '' || packFilter.length > 0 || questFilter.length > 0 || typeFilter.length > 0 || effectFilter.length > 0 || craftingFilter.length > 0 || minMl !== 1 || maxMl !== ITEM_MAX_LEVEL || showAvailableOnly || showWishlistOnly
    if (!hasFilters) {
      return []
    }

    return allItems.filter(item => {
      const searchString = `${item.name} ${item.type || ''} ${item.affixes.map(formatAffixPlain).join(' ')} ${item.crafting?.join(' ') || ''} ${item.artifact ? 'artifact' : ''}`.toLowerCase()
      const matchesSearch = searchText === '' || searchString.includes(searchText.toLowerCase())

      const matchesPack = packFilter.length === 0 || (() => {
        if (!item.quests) return false
        return item.quests.some(qName => {
          const pack = questNameToPack.get(qName)
          return pack && packFilter.includes(pack)
        })
      })()

      const matchesQuest = questFilter.length === 0 || (() => {
        if (!item.quests) return false
        return item.quests.some(qName => questFilter.includes(qName))
      })()

      const matchesType = typeFilter.length === 0 || (() => {
        if (item.slot === 'Augment') {
          return typeFilter.includes('Augments')
        }
        return item.type && typeFilter.includes(item.type)
      })()
      const matchesEffect = effectFilter.length === 0
        || item.affixes.some((affix) => effectFilter.some((filterValue) => matchesEffectFilter(filterValue, affix)))
      const matchesCrafting = craftingFilter.length === 0 || (item.crafting && item.crafting.some(c => craftingFilter.includes(c)))
      const matchesML = item.ml >= minMl && item.ml <= maxMl
      const matchesAvailable = !showAvailableOnly || hasItem(item.name)
      const matchesWishlist = !showWishlistOnly || isWished(item)
      return matchesSearch && matchesType && matchesEffect && matchesCrafting && matchesML && matchesPack && matchesQuest && matchesAvailable && matchesWishlist
    }).sort((a, b) => {
      const aWished = isWished(a)
      const bWished = isWished(b)
      if (aWished !== bWished) return aWished ? -1 : 1

      // Define category: augments (-2), armors (-1), accessories (0), offhand (1), weapons (2)
      const getCategory = (item: Item) => {
        if (item.slot === 'Augment') return -2
        if (item.slot === 'Armor') return -1
        if (item.slot === 'Offhand') return 1
        if (item.slot === 'Weapon') return 2
        return 0 // Accessories and others
      }
      const catA = getCategory(a)
      const catB = getCategory(b)
      if (catA !== catB) return catA - catB
      // Then by type alphabetically
      const typeA = a.type || ''
      const typeB = b.type || ''
      if (typeA !== typeB) return typeA.localeCompare(typeB)
      // Then by ML descending
      if (a.ml !== b.ml) return b.ml - a.ml
      // Then by name
      return a.name.localeCompare(b.name)
    })
  }, [allItems, searchText, typeFilter, effectFilter, craftingFilter, minMl, maxMl, packFilter, questFilter, questNameToPack, isWished, showAvailableOnly, showWishlistOnly, hasItem])

  // Quest lookup by name for grouping enrichment
  const questByName = useMemo(() => {
    const map = new Map<string, Quest>()
    Object.values(questsById).forEach(q => {
      if (q.name) {
        map.set(q.name, q)
        const normalized = q.name.toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ').trim()
        if (!map.has(normalized)) {
          map.set(normalized, q)
        }
      }
    })
    return map
  }, [questsById])

  // Fuzzy quest-to-pack lookup
  const questNameToPackFuzzy = useMemo(() => {
    const normalizedMap = new Map<string, string>()
    Object.values(questsById).forEach(q => {
      if (q.name && q.required_adventure_pack) {
        const normalized = q.name.toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ').trim()
        normalizedMap.set(normalized, q.required_adventure_pack)
      }
    })
    return (questName: string): string | undefined => {
      const exact = questNameToPack.get(questName)
      if (exact) return exact
      const normalized = questName.toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ').trim()
      return normalizedMap.get(normalized)
    }
  }, [questsById, questNameToPack])

  // Grouped items for collapsible view
  const groupedItems = useMemo((): GroupedItems[] => {
    if (groupingMode === 'none') return []

    const itemsToGroup = filteredItems

    if (groupingMode === 'slot') {
      const groups = new Map<string, Item[]>()
      itemsToGroup.forEach(item => {
        const slotKey = item.slot || 'Unknown'
        const existing = groups.get(slotKey) || []
        existing.push(item)
        groups.set(slotKey, existing)
      })
      const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
        const idxA = SLOT_ORDER.indexOf(a)
        const idxB = SLOT_ORDER.indexOf(b)
        if (idxA === -1 && idxB === -1) return a.localeCompare(b)
        if (idxA === -1) return 1
        if (idxB === -1) return -1
        return idxA - idxB
      })
      return sortedKeys.map(key => ({ key, label: key, items: groups.get(key) || [] }))
    }

    const groups = new Map<string, Item[]>()
    const noGroupKey = groupingMode === 'quest' ? 'No Quest' : 'No Pack'

    itemsToGroup.forEach(item => {
      if (!item.quests || item.quests.length === 0) {
        const existing = groups.get(noGroupKey) || []
        existing.push(item)
        groups.set(noGroupKey, existing)
        return
      }
      if (groupingMode === 'quest') {
        item.quests.forEach(questName => {
          const existing = groups.get(questName) ?? []
          existing.push(item)
          groups.set(questName, existing)
        })
      } else {
        const packs = new Set<string>()
        item.quests.forEach(questName => {
          const pack = questNameToPackFuzzy(questName)
          if (pack) packs.add(pack)
        })
        if (packs.size === 0) {
          const existing = groups.get(noGroupKey) || []
          existing.push(item)
          groups.set(noGroupKey, existing)
        } else {
          packs.forEach(pack => {
            const existing = groups.get(pack) || []
            existing.push(item)
            groups.set(pack, existing)
          })
        }
      }
    })

    const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
      if (a === noGroupKey) return 1
      if (b === noGroupKey) return -1
      return a.localeCompare(b)
    })

    return sortedKeys.map(key => {
      const group: GroupedItems = { key, label: key, items: groups.get(key) || [] }
      if (groupingMode === 'quest' && key !== noGroupKey) {
        const quest = questByName.get(key)
          ?? questByName.get(key.toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ').trim())
        if (quest) {
          if (quest.required_adventure_pack) group.sublabel = quest.required_adventure_pack
          const parts: string[] = []
          if (quest.heroicLevel != null && quest.heroicLevel > 0) parts.push(`H ${quest.heroicLevel}`)
          if (quest.epicLevel != null && quest.epicLevel > 0) parts.push(`E ${quest.epicLevel}`)
          if (parts.length > 0) group.questLevel = parts.join(' / ')
          if (quest.areaId && wildernessAreaIds.has(quest.areaId)) group.isWilderness = true
        }
      }
      return group
    })
  }, [filteredItems, groupingMode, questNameToPackFuzzy, questByName, wildernessAreaIds])

  const showInitialState = searchText === '' && packFilter.length === 0 && questFilter.length === 0 && typeFilter.length === 0 && effectFilter.length === 0 && craftingFilter.length === 0 && minMl === 1 && maxMl === ITEM_MAX_LEVEL && !showAvailableOnly && !showWishlistOnly
  const maxDisplayed = 100
  const isTruncated = filteredItems.length > maxDisplayed
  const displayedItems = isTruncated ? filteredItems.slice(0, maxDisplayed) : filteredItems

  return (
    <Container maxWidth={false} sx={{ py: 4, px: 2, height: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column' }}>
      {allItems.length === 0 && !loading && (
        <Box sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="error" gutterBottom>Failed to load items or database is empty.</Typography>
          <Button variant="contained" onClick={() => refresh(true)}>Retry Load</Button>
        </Box>
      )}

      {allItems.length > 0 && (
        <TableContainer component={Paper} variant="outlined" sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Box sx={{ flexShrink: 0 }}>
            <ItemTableFilters
              ref={boxRef}
              mode="wiki"
              searchText={searchText}
              setSearchText={setSearchText}
              typeFilter={typeFilter}
              setTypeFilter={setTypeFilter}
              effectFilter={effectFilter}
              setEffectFilter={setEffectFilter}
              uniqueTypes={uniqueTypes}
              uniqueEffects={uniqueEffects}
              minMl={minMl}
              maxMl={maxMl}
              setMinMl={setMinMl}
              setMaxMl={setMaxMl}
              packFilter={packFilter}
              setPackFilter={setPackFilter}
              questFilter={questFilter}
              setQuestFilter={setQuestFilter}
              uniquePacks={uniquePacks}
              uniqueQuests={uniqueQuests}
              craftingFilter={craftingFilter}
              setCraftingFilter={setCraftingFilter}
              uniqueCraftingSlots={uniqueCraftingSlots}
              showAvailableOnly={showAvailableOnly}
              setShowAvailableOnly={setShowAvailableOnly}
              showWishlistOnly={showWishlistOnly}
              setShowWishlistOnly={setShowWishlistOnly}
              hasTroveData={importedAt !== null}
            />
            {/* Group By dropdown */}
            <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1 }}>
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel>Group By</InputLabel>
                <Select
                  value={groupingMode}
                  label="Group By"
                  onChange={(e) => setGroupingMode(e.target.value as GroupingMode)}
                >
                  <MenuItem value="none">None</MenuItem>
                  <MenuItem value="slot">Gear Slot</MenuItem>
                  <MenuItem value="quest">Quest</MenuItem>
                  <MenuItem value="pack">Adventure Pack</MenuItem>
                </Select>
              </FormControl>
              {!showInitialState && (
                <Typography variant="caption" color="text.secondary">
                  {filteredItems.length} items{groupingMode !== 'none' ? ` in ${groupedItems.length} groups` : ''}
                </Typography>
              )}
            </Stack>
          </Box>
          <Box sx={{ flexGrow: 1, overflow: 'auto' }}>
            {groupingMode !== 'none' ? (
              // Grouped view
              showInitialState ? (
                <Box sx={{ py: 6, textAlign: 'center' }}>
                  <Typography variant="body1" color="text.secondary">
                    Enter a search term or select filters to view items.
                  </Typography>
                </Box>
              ) : groupedItems.length === 0 ? (
                <Box sx={{ py: 2, textAlign: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    No items found matching criteria.
                  </Typography>
                </Box>
              ) : (
                <Table size="small" sx={{ tableLayout: 'fixed' }}>
                  <colgroup>
                    <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.ml }} />
                    <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.name }} />
                    <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.type }} />
                    <col />
                    <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.augments }} />
                  </colgroup>
                  <TableHead>
                    <TableRow>
                      <TableCell>ML</TableCell>
                      <TableCell>Name</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Properties</TableCell>
                      <TableCell>Augments/Crafting</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {groupedItems.map((group) => (
                      <CollapsibleGroup
                        key={group.key}
                        group={group}
                        defaultExpanded
                        isQuestGroup={groupingMode === 'quest'}
                      >
                        <Table size="small" sx={{ tableLayout: 'fixed' }}>
                          <colgroup>
                            <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.ml }} />
                            <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.name }} />
                            <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.type }} />
                            <col />
                            <col style={{ width: ITEM_TABLE_COLUMN_WIDTHS.augments }} />
                          </colgroup>
                          <TableBody>
                            {group.items.map((item, index) => (
                              <ItemTableRow
                                key={`${item.name}-${item.ml}-${item.slot || 'no-slot'}-${item.type || 'no-type'}-${index}`}
                                item={item}
                                searchText={searchText}
                                setsData={setsData}
                                craftingData={craftingData}
                              />
                            ))}
                          </TableBody>
                        </Table>
                      </CollapsibleGroup>
                    ))}
                  </TableBody>
                </Table>
              )
            ) : (
              // Flat view
              <ItemTable
                items={displayedItems}
                searchText={searchText}
                setsData={setsData}
                craftingData={craftingData}
                stickyHeader
                headerSx={{ zIndex: 5 }}
                emptyContent={
                  showInitialState ? (
                    <Box sx={{ py: 6 }}>
                      <Typography variant="body1" color="text.secondary">
                        Enter a search term or select filters to view items.
                      </Typography>
                    </Box>
                  ) : (
                    <Box sx={{ py: 2 }}>
                      <Typography variant="body2" color="text.secondary">
                        No items found matching criteria.
                      </Typography>
                    </Box>
                  )
                }
                footer={
                  isTruncated ? (
                    <TableRow>
                      <TableCell colSpan={5} sx={{ textAlign: 'center', py: 2 }}>
                        <Typography variant="caption" color="text.secondary">
                          Showing first {maxDisplayed} results of {filteredItems.length}. Refine search to see more.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : undefined
                }
              />
            )}
          </Box>
        </TableContainer>
      )}
    </Container>
  )
}
