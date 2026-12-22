import { fetchDatasetWithCache, GearPlannerCacheOptions, GearPlannerCacheResult, getDatasetMetadata } from './cache'
import { ITEMS_JSON_URL } from './constants'

export interface ItemAffix {
  name: string
  type: string
  value: string | number
}

export interface CatalystInfo {
  catalystType: string
  equipmentType: string
  dropSource: string
  heroicVariant?: string | null
  legendaryVariant?: string | null
  heroicVariantUrl?: string | null
  legendaryVariantUrl?: string | null
}

export interface Item {
  name: string
  ml: number
  quests?: string[]
  slot: string
  type?: string
  affixes: ItemAffix[]
  crafting?: string[]
  url?: string
  sets?: string[]
  artifact?: boolean
  catalystInfo?: CatalystInfo
}

const DATASET_KEY = 'items'

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => (entry === undefined ? 'null' : stableSerialize(entry))).join(',')}]`
  }

  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const entries = Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    return `{${entries.join(',')}}`
  }

  return JSON.stringify(value) ?? 'null'
}

export function deduplicateItems(items: Item[]): Item[] {
  const seen = new Set<string>()
  const deduped: Item[] = []

  for (const item of items) {
    const signature = stableSerialize(item)
    if (seen.has(signature)) continue
    seen.add(signature)
    deduped.push(item)
  }

  return deduped.length === items.length ? items : deduped
}

async function requestItems(): Promise<Item[]> {
  const resp = await fetch(ITEMS_JSON_URL, { cache: 'no-cache' })
  if (!resp.ok) {
    throw new Error(`Failed to fetch items.json (${resp.status})`)
  }

  const data = await resp.json()
  return Array.isArray(data) ? deduplicateItems(data) : []
}

export async function fetchItems(options?: GearPlannerCacheOptions): Promise<Item[]> {
  const result = await fetchItemsWithMetadata(options)
  return result.data
}

export async function fetchItemsWithMetadata(options?: GearPlannerCacheOptions): Promise<GearPlannerCacheResult<Item[]>> {
  const result = await fetchDatasetWithCache<Item[]>(DATASET_KEY, requestItems, options)
  if (!result.fromCache) return result

  return {
    ...result,
    data: deduplicateItems(result.data),
  }
}

export async function getItemsCacheMetadata() {
  return getDatasetMetadata(DATASET_KEY)
}
