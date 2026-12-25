import { describe, expect, test } from 'bun:test'
import {
  AVAILABLE_SCHEME_IDS,
  filterSchemes,
  groupSchemesByCountry,
  isDictionaryScheme,
  kindBadgeClass,
  REPLACED_BY,
  SCHEME_BY_ID,
  SCHEMES,
} from './schemes'
import { schemeLang, type SchemeRow } from './schema'

describe('schemes index helpers', () => {
  test('contains all 44 schemes grouped across five countries', () => {
    expect(SCHEMES.length).toBe(44)
    const groups = groupSchemesByCountry(SCHEMES)
    expect(groups.map((g) => [g.country, g.schemes.length])).toEqual([
      ['cn', 23],
      ['jp', 13],
      ['kr', 2],
      ['sg', 5],
      ['my', 1],
    ])
  })

  test('computes reverse replaces links accurately', () => {
    expect(REPLACED_BY.get('jp-1946')?.map((s) => s.id)).toEqual(['jp-1981'])
    expect(REPLACED_BY.get('jp-1949')?.map((s) => s.id)).toEqual(['jp-1981'])
    expect(REPLACED_BY.get('cn-1964')?.map((s) => s.id)).toEqual(['cn-1986'])
    expect(SCHEME_BY_ID.get('cn-1977')?.withdrawn_on).toBe('1986-06-24')
  })

  test('filters by country and state', () => {
    expect(filterSchemes(SCHEMES, { country: 'sg' }).length).toBe(5)
    const checked = filterSchemes(SCHEMES, { state: 'checked' })
    const transcribed = filterSchemes(SCHEMES, { state: 'transcribed' })
    const listed = filterSchemes(SCHEMES, { state: 'listed' })
    expect(checked.some((s) => s.id === 'cn-1977')).toBe(true)
    expect(checked.some((s) => s.id === 'sg-1969')).toBe(true)
    expect(transcribed.some((s) => s.id === 'cn-1955-draft')).toBe(true)
    expect(transcribed.some((s) => s.id === 'cn-1956')).toBe(true)
    expect(transcribed.some((s) => s.id === 'jp-1956')).toBe(true)
    expect(transcribed.some((s) => s.id === 'jp-1981')).toBe(true)
    expect(transcribed.some((s) => s.id === 'jp-2010')).toBe(true)
    expect(transcribed.some((s) => s.id === 'jp-1983-kakucho')).toBe(true)
    expect(transcribed.some((s) => s.id === 'cn-1977-leitui')).toBe(true)
    expect(checked.length + transcribed.length + listed.length).toBe(44)
  })

  test('picks regional lang tags for each scheme', () => {
    expect(schemeLang({ country: 'cn', year: 1935 })).toBe('zh-Hant')
    expect(schemeLang({ country: 'cn', year: 1937 })).toBe('zh-Hant')
    expect(schemeLang({ country: 'cn', year: 1964 })).toBe('zh-Hans')
    expect(schemeLang({ country: 'jp', year: 1949 })).toBe('ja')
    expect(schemeLang({ country: 'kr', year: 1967 })).toBe('ko')
    expect(schemeLang({ country: 'sg', year: 1969 })).toBe('zh-Hans')
  })

  test('keeps dictionary schemes visible in schemes catalog and exposes all non-listed schemes', () => {
    const sampleDict: SchemeRow = {
      id: 'cn-1936-sample-dict',
      country: 'cn',
      year: 1936,
      title: '簡體字典示例',
      kind: 'dictionary',
      coverage: 'diff',
      body: '編者',
      adopted_on: '1936',
      withdrawn_on: '',
      replaces: [],
      state: 'listed',
    }
    const combined = [...SCHEMES, sampleDict]

    expect(isDictionaryScheme(sampleDict)).toBe(true)
    expect(kindBadgeClass('dictionary')).toBe('ga-badge ga-badge--dictionary')
    expect(filterSchemes(combined, { country: 'cn' }).some((s) => s.id === sampleDict.id)).toBe(
      true,
    )
    expect(AVAILABLE_SCHEME_IDS).toContain('cn-1933-quyuan')
    expect(AVAILABLE_SCHEME_IDS).toContain('sg-1969')
    expect(AVAILABLE_SCHEME_IDS).toContain('my-1981')
    expect(AVAILABLE_SCHEME_IDS).toContain('jp-1956')
    expect(AVAILABLE_SCHEME_IDS).toContain('jp-1981')
    expect(AVAILABLE_SCHEME_IDS).toContain('jp-1983-kakucho')
    expect(AVAILABLE_SCHEME_IDS).toContain('jp-2010')
    expect(AVAILABLE_SCHEME_IDS).toContain('cn-1977-leitui')
    expect(AVAILABLE_SCHEME_IDS.length).toBe(22)
  })
})
