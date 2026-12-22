import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { SchemeBundle } from './forms'
import {
  detectPreset,
  indexSchemeBundle,
  matchesSearchQuery,
  matchesTableFilter,
  normalizeReading,
  parseColsParam,
  resolveCell,
  schemesForPreset,
  serializeColsParam,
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

  it('parses and serializes preset and custom column lists including optional schemes and dictionaries', () => {
    expect(parseColsParam(null)).toEqual({
      preset: 'all',
      cols: ['cn-1934', 'cn-1935', 'cn-1964', 'cn-1977', 'jp-1949'],
    })
    expect(parseColsParam('cn')).toEqual({
      preset: 'cn',
      cols: ['cn-1934', 'cn-1935', 'cn-1964', 'cn-1977'],
    })

    const custom = parseColsParam('cn-1964,sg-1969,cn-1936-dict,unknown,sg-1969', [
      'cn-1964',
      'sg-1969',
      'cn-1936-dict',
    ])
    expect(custom).toEqual({
      preset: 'custom',
      cols: ['cn-1964', 'sg-1969', 'cn-1936-dict'],
    })

    expect(detectPreset(['cn-1934', 'cn-1935', 'cn-1964', 'cn-1977', 'jp-1949'])).toBe('all')
    expect(detectPreset(['cn-1964', 'sg-1969'])).toBe('custom')
    expect(serializeColsParam(['cn-1934', 'cn-1935', 'cn-1964', 'cn-1977', 'jp-1949'])).toBeNull()
    expect(serializeColsParam(['jp-1949'])).toBe('jp')
    expect(serializeColsParam(['cn-1964', 'sg-1969'])).toBe('cn-1964,sg-1969')
  })
})
