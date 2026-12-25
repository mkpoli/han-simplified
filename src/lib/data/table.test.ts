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
    ['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977', 'jp-1949', 'jp-1956'].map((id) => {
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
      cols: ['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977', 'jp-1949', 'jp-1956'],
    })
    expect(parseColsParam('cn')).toEqual({
      preset: 'cn',
      cols: ['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977'],
    })
    expect(parseColsParam('jp')).toEqual({
      preset: 'jp',
      cols: ['jp-1949', 'jp-1956', 'jp-1981', 'jp-2010'],
    })

    expect(parseColsParam('drafts')).toEqual({
      preset: 'drafts',
      cols: ['cn-1935', 'cn-1955-draft', 'cn-1977'],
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

    expect(
      detectPreset(['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977', 'jp-1949', 'jp-1956']),
    ).toBe('all')
    expect(detectPreset(['cn-1964', 'sg-1969'])).toBe('custom')
    expect(
      serializeColsParam(['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977', 'jp-1949', 'jp-1956']),
    ).toBeNull()
    expect(serializeColsParam(['jp-1949', 'jp-1956', 'jp-1981', 'jp-2010'])).toBe('jp')
    expect(serializeColsParam(['cn-1964', 'sg-1969'])).toBe('cn-1964,sg-1969')
  })

  it('surfaces jp-1956 unconditional, compound-conditional, split, and word entries', () => {
    const jp56 = indexes.get('jp-1956')!
    const allCols = schemesForPreset('all')

    // Unconditional single-char: 聯 -> 連
    const lian = heads.heads.find((h) => h.text === '聯')!
    const lianCell = resolveCell(lian, jp56)
    expect(lianCell.state).toBe('forms')
    expect(lianCell.items.map((i) => i.rendered.text)).toEqual(['連'])
    expect(lianCell.items[0].entry.condition).toBe('')

    // Compound-conditional: 颱 -> 台 (颱風→台風)
    const tai = heads.heads.find((h) => h.text === '颱')!
    const taiCell = resolveCell(tai, jp56)
    expect(taiCell.state).toBe('forms')
    expect(taiCell.items.map((i) => i.rendered.text)).toEqual(['台'])
    expect(taiCell.items[0].entry.condition).toBe('颱風→台風')

    // Split: 昂 -> 高 (昂騰/昂揚) and 興 (昂（亢）奮→興奮)
    const ang = heads.heads.find((h) => h.text === '昂')!
    expect(matchesTableFilter(ang, allCols, indexes, 'split')).toBe(true)
    const angCell = resolveCell(ang, jp56)
    expect(angCell.items.map((i) => i.rendered.text).sort()).toEqual(['興', '高'])

    // Two-character word entry: 叮嚀 -> 丁寧 joins cn-1977 叮咛 -> 丁宁
    const dingning = heads.heads.find((h) => h.text === '叮咛')!
    const dnCell = resolveCell(dingning, jp56)
    expect(dnCell.state).toBe('forms')
    expect(dnCell.items.map((i) => i.rendered.text)).toEqual(['丁寧'])

    // Variant base searches match via printed entry bases
    for (const q of ['廻', '顚', '頹', '栖', '叮嚀']) {
      const hits = heads.heads.filter((h) => matchesSearchQuery(h, allCols, indexes, q, null))
      expect(hits.length).toBeGreaterThan(0)
    }

    // jp-1956 歿->没 merge does not leak cn-1977 没->殳 onto 歿
    const moDead = heads.heads.find((h) => h.text === '歿')!
    expect(resolveCell(moDead, indexes.get('cn-1977')).state).toBe('not-listed')
    expect(resolveCell(moDead, jp56).items.map((i) => i.rendered.text)).toEqual(['没'])
  })

  it('covers every encoded character in the search index', async () => {
    const index = (await Bun.file(join(STATIC_DATA, 'search-index.json')).json()) as SearchIndexPayload
    const heads = (await Bun.file(join(STATIC_DATA, 'heads.json')).json()) as HeadsPayload
    const missing = Object.keys(heads.charToHeads).filter((text) =>
      [...text].some((ch) => !index.chars[ch]),
    )
    expect(missing).toEqual([])
    expect(index.chars['挨'].slice(1, 3)).toEqual(['āi', 'AI'])
  })
})
