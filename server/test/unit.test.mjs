import assert from 'node:assert/strict'
import test from 'node:test'

import { applyObservations, emptyState, mergePlayers } from '../dist/detect.js'
import { buildCatalog } from '../dist/ddo.js'
import { mergeSmurfs, parseCharacterId, parseCharacterName, parseRemarkInput, remainingSmurfs } from '../dist/remarks.js'

test('co-player samples merge by id with the newest snapshot winning', () => {
  const early = { id: '1', name: 'Chz', level: 10, classes: [{ name: 'Fighter', level: 10 }] }
  const late = { ...early, level: 12, classes: [{ name: 'Fighter', level: 12 }] }
  const other = { id: '2', name: 'Chzz', level: 11, classes: [] }

  const merged = mergePlayers([early], [late, other])
  assert.deepEqual(merged.map((player) => player.id), ['1', '2'])
  assert.equal(merged[0].level, 12)
  assert.deepEqual(merged[0].classes, [{ name: 'Fighter', level: 12 }])
  assert.deepEqual(mergePlayers(undefined, undefined), [])

  // A busy instance must not grow past a raid group.
  const crowd = Array.from({ length: 20 }, (_, index) => ({
    id: String(100 + index),
    name: `p${index}`,
    level: 1,
    classes: [],
  }))
  assert.equal(mergePlayers([], crowd).length, 12)
})

test('character ids are validated', () => {
  assert.equal(parseCharacterId('47251953651').ok, true)
  assert.equal(parseCharacterId(47251953651).ok, true)
  assert.equal(parseCharacterId('abc').ok, false)
  assert.equal(parseCharacterId('').ok, false)
  assert.equal(parseCharacterId('1'.repeat(21)).ok, false)
  assert.equal(parseCharacterId(null).ok, false)
})

test('character names are validated', () => {
  assert.equal(parseCharacterName('Chz').ok, true)
  assert.equal(parseCharacterName('  Chz  ').ok, true)
  assert.equal(parseCharacterName('').ok, false)
  assert.equal(parseCharacterName('a\u0007b').ok, false)
  assert.equal(parseCharacterName('a'.repeat(65)).ok, false)
  assert.equal(parseCharacterName(42).ok, false)
})

test('smurfs always include the owner and are deduped by id', () => {
  const parsed = parseRemarkInput('47251953651', {
    characterName: 'Chz',
    verdict: 'good',
    note: '',
    smurfs: [
      { id: '47251953651', name: 'Chz' },
      { id: '47253340034', name: 'Chzz' },
      { id: '47253340034', name: 'chzz' },
      { id: null, name: 'Chzzz' },
      { id: null, name: 'CHZZZ' },
    ],
  })
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.value.smurfs, [
    { id: '47251953651', name: 'Chz' },
    { id: '47253340034', name: 'Chzz' },
    { id: null, name: 'Chzzz' },
  ])
})

test('a bare name in smurfs is still accepted', () => {
  const parsed = parseRemarkInput('1', { characterName: 'Chz', verdict: 'good', note: '', smurfs: ['Alt'] })
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.value.smurfs, [
    { id: '1', name: 'Chz' },
    { id: null, name: 'Alt' },
  ])
})

test('an omitted smurfs list is left undefined so the stored value is kept', () => {
  const parsed = parseRemarkInput('47251953651', { characterName: 'Chz', verdict: 'good', note: 'hi' })
  assert.equal(parsed.ok, true)
  assert.equal(parsed.value.smurfs, undefined)
  assert.equal(parsed.value.level, undefined)
  assert.equal(parsed.value.classes, undefined)
})

test('an explicit empty smurfs list keeps the owner', () => {
  const parsed = parseRemarkInput('47251953651', { characterName: 'Chz', verdict: 'info', note: '', smurfs: [] })
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.value.smurfs, [{ id: '47251953651', name: 'Chz' }])
})

test('invalid input is rejected with a message', () => {
  assert.equal(parseRemarkInput('1', { verdict: 'good', note: '' }).ok, false)
  assert.equal(parseRemarkInput('1', { characterName: 'Chz', verdict: 'meh', note: '' }).ok, false)
  assert.equal(parseRemarkInput('1', { characterName: 'Chz', verdict: 'good', note: 'x'.repeat(2001) }).ok, false)
  assert.equal(parseRemarkInput('1', { characterName: 'Chz', verdict: 'good', note: '', level: 99 }).ok, false)
  assert.equal(
    parseRemarkInput('1', { characterName: 'Chz', verdict: 'good', note: '', classes: [{ name: 'Cleric', level: 61 }] }).ok,
    false,
  )
  assert.equal(
    parseRemarkInput('1', {
      characterName: 'Chz',
      verdict: 'good',
      note: '',
      smurfs: Array.from({ length: 21 }, (_, i) => ({ id: String(i + 2), name: `Alt${i}` })),
    }).ok,
    false,
  )
  assert.equal(
    parseRemarkInput('1', { characterName: 'Chz', verdict: 'good', note: '', smurfs: [{ id: 'x', name: 'Alt' }] }).ok,
    false,
  )
})

test('a claimed character is removed from the old note', () => {
  const previous = [
    { id: '1', name: 'Chz' },
    { id: '2', name: 'Chzz' },
    { id: null, name: 'Chzzz' },
  ]
  const remaining = remainingSmurfs(previous, new Set(['2']), new Set(['chzzz']))
  assert.deepEqual(remaining, [{ id: '1', name: 'Chz' }])
})

test('an id-less smurf is matched by name', () => {
  const previous = [{ id: null, name: 'Chzzz' }, { id: '1', name: 'Chz' }]
  assert.deepEqual(remainingSmurfs(previous, new Set(), new Set(['chzzz'])), [{ id: '1', name: 'Chz' }])
})

test('a claim without an id still removes the character by name', () => {
  const previous = [{ id: '2', name: 'Chzz' }, { id: '1', name: 'Chz' }]
  assert.deepEqual(remainingSmurfs(previous, new Set(), new Set(['chzz'])), [{ id: '1', name: 'Chz' }])
})

test('nothing claimed keeps the note intact', () => {
  const previous = [{ id: '1', name: 'Chz' }]
  assert.equal(remainingSmurfs(previous, new Set(['9']), new Set(['other'])).length, 1)
})

test('merging two notes keeps one entry per character', () => {
  const merged = mergeSmurfs(
    [{ id: '1', name: 'Chz' }, { id: '2', name: 'Chzz' }],
    [{ id: '2', name: 'Chzz' }, { id: '3', name: 'Chzzz' }, { id: null, name: 'chz' }],
  )
  assert.deepEqual(merged, [
    { id: '1', name: 'Chz' },
    { id: '2', name: 'Chzz' },
    { id: '3', name: 'Chzzz' },
  ])
})

const testCatalog = buildCatalog(
  [{ id: 'q1', area_id: 'a1', name: 'Quest', heroic_normal_cr: 10 }],
  [{ id: 'a1', is_wilderness: false, is_public: false }],
)
const testOptions = { minSamples: 2, levelMargin: 4 }
const missing = {
  characterId: 'c1',
  name: '',
  online: false,
  areaId: null,
  level: null,
  classes: [],
  updatedAt: null,
  missing: true,
}
const rosterById = new Map([
  ['c1', { id: 'c1', name: 'Garei', level: 12, classes: [{ name: 'Fighter', level: 12 }], areaId: 'a1' }],
])
const playersByArea = new Map([
  ['a1', [{ id: 'c1', name: 'Garei', level: 12, classes: [{ name: 'Fighter', level: 12 }] }]],
])

test('a roster sighting fills a missing per-character sample', () => {
  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const t2 = new Date('2026-01-01T00:02:00Z')
  const outside = { ...missing, online: true, areaId: 'hub', missing: false }

  const first = applyObservations(emptyState(), [missing], t0, testCatalog, {
    ...testOptions,
    rosterById,
    playersByArea,
  })
  assert.equal(first.state.characters.c1.questId, 'q1')
  assert.equal(first.state.characters.c1.level, 12)
  // The filled sample and the roster bucket are the same person: merged, not duplicated.
  assert.deepEqual(first.state.characters.c1.players, [
    { id: 'c1', name: 'Garei', level: 12, classes: [{ name: 'Fighter', level: 12 }] },
  ])

  const second = applyObservations(first.state, [missing], t1, testCatalog, { ...testOptions, rosterById })
  const third = applyObservations(second.state, [outside], t2, testCatalog, { ...testOptions, rosterById })
  assert.equal(third.completions.length, 1)
  assert.equal(third.completions[0].questId, 'q1')
  assert.equal(third.completions[0].exitAt.toISOString(), t1.toISOString())
})

test('a roster entry without an area cannot fill a sample', () => {
  const noArea = new Map([
    ['c1', { id: 'c1', name: 'Garei', level: 12, classes: [], areaId: null }],
  ])
  const first = applyObservations(emptyState(), [missing], new Date('2026-01-01T00:00:00Z'), testCatalog, {
    ...testOptions,
    rosterById: noArea,
  })
  assert.equal(first.state.characters.c1.questId, null)
})

test('an offline record keeps its last area and never falls back', () => {
  // Upstream keeps location_id after logout; the online check must null it out.
  const offline = { ...missing, missing: false, areaId: 'a1' }
  const first = applyObservations(emptyState(), [offline], new Date('2026-01-01T00:00:00Z'), testCatalog, {
    ...testOptions,
    rosterById,
  })
  assert.equal(first.state.characters.c1.questId, null)
})

test('a single roster sighting still cannot record a run', () => {
  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  const first = applyObservations(emptyState(), [missing], t0, testCatalog, { ...testOptions, rosterById })
  const outside = { ...missing, online: true, areaId: 'hub', missing: false }
  const second = applyObservations(first.state, [outside], t1, testCatalog, { ...testOptions, rosterById })
  assert.equal(second.completions.length, 0)
})

test('a reported area is never overridden by the roster', () => {
  const t0 = new Date('2026-01-01T00:00:00Z')
  const t1 = new Date('2026-01-01T00:01:00Z')
  // The feed says "hub" while the roster still says the quest area: the feed wins.
  const inHub = { ...missing, online: true, areaId: 'hub', missing: false }
  const first = applyObservations(emptyState(), [inHub], t0, testCatalog, { ...testOptions, rosterById })
  const second = applyObservations(first.state, [inHub], t1, testCatalog, { ...testOptions, rosterById })
  assert.equal(first.state.characters.c1.questId, null)
  assert.equal(second.completions.length, 0)
})
