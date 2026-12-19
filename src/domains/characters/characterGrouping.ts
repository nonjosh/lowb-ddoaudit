import { Quest } from '@/api/ddoAudit'
import { Character, PlayerGroup } from '@/contexts/useCharacter'
import { getBestQuestVersionForLevel } from '@/domains/quests/questHelpers'
import { getPlayerDisplayName } from '@/domains/raids/raidLogic'

export interface GroupedCharacters {
  publicAreaGroups: Record<string, PlayerGroup[]>
  wildernessAreaGroups: Record<string, PlayerGroup[]>
  unknownLocationGroups: PlayerGroup[]
  notInQuestGroups: PlayerGroup[]
  questGroups: Record<string, PlayerGroup[]>
  questNameToPack: Record<string, string | null>
  questLevels: Record<string, string | null>
  wildernessAreaPacks: Record<string, string | null>
  offlineGroups: PlayerGroup[]
}

interface GroupCharactersParams {
  charactersByPlayer: PlayerGroup[]
  quests: Record<string, Quest>
  areas: Record<string, { id: string; name: string; is_public: boolean; is_wilderness: boolean }>
}

function addCharToBucket(bucket: PlayerGroup[], player: string, char: Character): void {
  const existing = bucket.find((g) => g.player === player)
  if (existing) {
    existing.chars.push(char)
  } else {
    bucket.push({ player, chars: [char] })
  }
}

function addCharToLocationBucket(bucket: PlayerGroup[], player: string, locId: string, char: Character): void {
  const existing = bucket.find(
    (g) => g.player === player && String(g.chars[0]?.location_id ?? '') === locId,
  )
  if (existing) {
    existing.chars.push(char)
  } else {
    bucket.push({ player, chars: [char] })
  }
}

/**
 * Groups player characters by their location type (public areas, wilderness, quests, offline, etc.)
 * Each online character is grouped independently so a player logged in on multiple accounts
 * appears in every location where they have an online character.
 */
export function groupCharactersByLocation({
  charactersByPlayer,
  quests,
  areas,
}: GroupCharactersParams): GroupedCharacters {
  const hasAreaLookup = Object.keys(areas).length > 0
  const hasQuestLookup = Object.keys(quests).length > 0
  const publicAreas: Record<string, PlayerGroup[]> = {}
  const wildernessAreas: Record<string, PlayerGroup[]> = {}
  const wildernessPacks: Record<string, string | null> = {}
  const unknownLocations: PlayerGroup[] = []
  const notInQuest: PlayerGroup[] = []
  const questsMap: Record<string, PlayerGroup[]> = {}
  const questMeta: Record<string, string | null> = {}
  const levels: Record<string, string | null> = {}
  const offline: PlayerGroup[] = []

  // Sort by player name first to ensure consistent order
  const sortedGroups = [...charactersByPlayer].sort((a, b) =>
    getPlayerDisplayName(a.player).localeCompare(getPlayerDisplayName(b.player))
  )

  sortedGroups.forEach((group) => {
    const onlineChars = (group.chars ?? []).filter((c) => c?.is_online)
    if (onlineChars.length === 0) {
      offline.push(group)
      return
    }

    onlineChars.forEach((onlineChar) => {
      const locId = String(onlineChar.location_id ?? '')
      const characterLevel = onlineChar.total_level
        ?? (onlineChar.classes || []).reduce((sum: number, cls) => sum + (cls.level || 0), 0)
      const area = areas[locId]
      const questVersion = getBestQuestVersionForLevel(locId, quests, characterLevel)
      const quest = questVersion?.quest ?? quests[locId]

      // Public areas first
      if (area && area.is_public) {
        const name = area.name || 'Unknown Area'
        if (!publicAreas[name]) publicAreas[name] = []
        addCharToBucket(publicAreas[name], group.player, onlineChar)
        return
      }

      // Wilderness areas next
      if (area && area.is_wilderness) {
        const name = area.name || 'Unknown Area'
        if (!wildernessAreas[name]) wildernessAreas[name] = []
        addCharToBucket(wildernessAreas[name], group.player, onlineChar)
        // try to capture an adventure pack for this wilderness (if available via quest mapping)
        const pack = quest?.required_adventure_pack
        if (wildernessPacks[name] == null) {
          wildernessPacks[name] = typeof pack === 'string' && pack.trim() ? pack.trim() : null
        }
        return
      }

      // Quests (one group per quest)
      if (questVersion?.quest?.name) {
        const groupKey = questVersion.name

        if (!questsMap[groupKey]) questsMap[groupKey] = []
        addCharToBucket(questsMap[groupKey], group.player, onlineChar)

        // Only set quest meta/levels if this is a quest
        if (questMeta[groupKey] == null) {
          const pack = quest?.required_adventure_pack
          questMeta[groupKey] = typeof pack === 'string' && pack.trim() ? pack.trim() : null
        }
        if (levels[groupKey] == null) {
          levels[groupKey] = questVersion.level > 0 ? `Level ${questVersion.level}` : null
        }

        return
      }

      if (!area && !quest && hasAreaLookup && hasQuestLookup) {
        addCharToLocationBucket(unknownLocations, group.player, locId, onlineChar)
        return
      }

      // Not in quest (and not public/wilderness)
      addCharToLocationBucket(notInQuest, group.player, locId, onlineChar)
    })
  })

  return {
    publicAreaGroups: publicAreas,
    wildernessAreaGroups: wildernessAreas,
    unknownLocationGroups: unknownLocations,
    notInQuestGroups: notInQuest,
    questGroups: questsMap,
    questNameToPack: questMeta,
    questLevels: levels,
    wildernessAreaPacks: wildernessPacks,
    offlineGroups: offline,
  }
}
