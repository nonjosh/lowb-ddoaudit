import questUpdatesData from '@/data/questUpdates.json'

interface QuestUpdateRecord {
  name: string
  update: string
  raid?: boolean
}

interface QuestUpdatesFile {
  quests?: Record<string, QuestUpdateRecord>
}

/**
 * Raid name -> update version (e.g. "the dryad and the demigod" -> "U48"),
 * snapshotted from https://ddowiki.com/page/Quests_by_update by
 * `scripts/build-quest-updates.ts`. Base-game raids have no entry.
 */
const RAID_UPDATE_MAP: Record<string, string> = Object.values(
  (questUpdatesData as QuestUpdatesFile).quests ?? {},
).reduce<Record<string, string>>((map, record) => {
  if (record.raid) map[normalizeRaidName(record.name)] = record.update
  return map
}, {})

/**
 * Normalizes a raid name to match the lookup key format.
 */
function normalizeRaidName(name: string | null | undefined): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Gets the update version for a raid name.
 * @param raidName The display name of the raid
 * @returns The update version string (e.g., "U75") or null if not found
 */
export function getRaidUpdate(raidName: string | null | undefined): string | null {
  return RAID_UPDATE_MAP[normalizeRaidName(raidName)] ?? null
}

/**
 * Gets the numeric update version for sorting purposes.
 * @param raidName The display name of the raid
 * @returns The numeric update number (e.g., 75 for "U75") or -1 if not found
 */
export function getRaidUpdateNumber(raidName: string | null | undefined): number {
  const fullVersion = getRaidUpdate(raidName)
  if (!fullVersion) return -1

  const match = fullVersion.match(/U?(\d+\.?\d*)/i)
  return match ? parseFloat(match[1]) : -1
}
