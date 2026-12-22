import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { SchemeRow } from './schema'
import type { SchemeBundle } from './forms'
import {
  indexSchemeBundle,
  matchesSearchQuery,
  matchesTableFilter,
  normalizeReading,
  resolveCell,
  schemesForPreset,
  type HeadsPayload,
  type SearchIndexPayload,
} from './table'

const STATIC_DATA = resolve(import.meta.dir, '../../../static/data')

describe('comparison table logic', () => {
  const heads = JSON.parse(readFileSync(join(STATIC_DATA, 'heads.json'), 'utf8')) as HeadsPayload
  const searchIdx = JSON.parse(
    readFileSync(join(STATIC_DATA, 'search-index.json'), 'utf8'),
  ) as SearchIndexPayload

  const indexes = new Map(
    ['cn-1934', 'cn-1935', 'cn-1964', 'cn-1977', 'jp-1949'].map((id) => {
      const b = JSON.parse(readFileSync(join(STATIC_DATA, `scheme-${id}.json`), 'utf8')) as SchemeBundle
      return [id, indexSchemeBundle(b)]
    }),
  )

  it('distinguishes form, unchanged (=), and not-listed (·) cell states', () => {
    const dao = heads.heads.find((h) => h.text === '道')!
    expect(resolveCell(dao, indexes.get('cn-1977')).state).toBe('forms')
    expect(resolveCell(dao, indexes.get('jp-1949')).state).toBe('unchanged')
    expect(resolveCell(dao, indexes.get('cn-1964')).state).toBe('not-listed')
  })

  it('matches differs, merged, split, unencoded, and cn-jp filters accurately', () => {
    const allCols = schemesForPreset('all')
    const fa = heads.heads.find((h) => h.text === '發')!
    const liao = heads.heads.find((h) => h.text === '潦')!
    const yan = heads.heads.find((h) => h.text === '鹽')!

    expect(matchesTableFilter(fa, allCols, indexes, 'merged')).toBe(true)
    expect(matchesTableFilter(fa, allCols, indexes, 'cn-jp')).toBe(true)
    expect(matchesTableFilter(liao, allCols, indexes, 'split')).toBe(true)
    expect(matchesTableFilter(yan, allCols, indexes, 'differs')).toBe(true)
    expect(matchesTableFilter(yan, allCols, indexes, 'cn-jp')).toBe(true)

    const unencRows = heads.heads.filter((h) =>
      matchesTableFilter(h, allCols, indexes, 'unencoded'),
    )
    expect(unencRows.length).toBeGreaterThan(300)
  })

  it('searches by character, IDS components, and tone-stripped Unihan readings', () => {
    const allCols = schemesForPreset('all')
    const cang = heads.heads.find((h) => h.text === '藏')!

    expect(normalizeReading('cáng')).toBe('cang')
    expect(matchesSearchQuery(cang, allCols, indexes, '藏', null)).toBe(true)
    expect(matchesSearchQuery(cang, allCols, indexes, '䒙', null)).toBe(true)
    expect(matchesSearchQuery(cang, allCols, indexes, 'cang', searchIdx)).toBe(true)
    expect(matchesSearchQuery(cang, allCols, indexes, '艹上', searchIdx)).toBe(true)
  })

  it('appends active dictionary columns to presets only when includeDictionaries is enabled', () => {
    const cnDict: SchemeRow = {
      id: 'cn-1936-dict',
      country: 'cn',
      year: 1936,
      title: '簡體字典',
      kind: 'dictionary',
      coverage: 'diff',
      body: '編者',
      adopted_on: '1936',
      withdrawn_on: '',
      replaces: [],
      state: 'checked',
    }
    const jpDict: SchemeRow = {
      id: 'jp-1950-dict',
      country: 'jp',
      year: 1950,
      title: '略字辞典',
      kind: 'dictionary',
      coverage: 'diff',
      body: '編者',
      adopted_on: '1950',
      withdrawn_on: '',
      replaces: [],
      state: 'checked',
    }
    const schemesById = new Map<string, SchemeRow>([
      [cnDict.id, cnDict],
      [jpDict.id, jpDict],
    ])
    const dictIds = [cnDict.id, jpDict.id]

    expect(schemesForPreset('all', { includeDictionaries: false, dictionaryIds: dictIds, schemesById })).toEqual([
      'cn-1934',
      'cn-1935',
      'cn-1964',
      'cn-1977',
      'jp-1949',
    ])
    expect(schemesForPreset('all', { includeDictionaries: true, dictionaryIds: dictIds, schemesById })).toEqual([
      'cn-1934',
      'cn-1935',
      'cn-1964',
      'cn-1977',
      'jp-1949',
      'cn-1936-dict',
      'jp-1950-dict',
    ])
    expect(schemesForPreset('cn', { includeDictionaries: true, dictionaryIds: dictIds, schemesById })).toEqual([
      'cn-1934',
      'cn-1935',
      'cn-1964',
      'cn-1977',
      'cn-1936-dict',
    ])
    expect(schemesForPreset('jp', { includeDictionaries: true, dictionaryIds: dictIds, schemesById })).toEqual([
      'jp-1949',
      'jp-1950-dict',
    ])
  })
})
