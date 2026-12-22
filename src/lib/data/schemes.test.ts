import { describe, expect, test } from 'bun:test'
import {
  filterSchemes,
  groupSchemesByCountry,
  isDictionaryScheme,
  kindBadgeClass,
  parseIncludeDictionaries,
  REPLACED_BY,
  SCHEME_BY_ID,
  SCHEMES,
} from './schemes'
import { schemeLang, type SchemeRow } from './schema'

describe('schemes index helpers', () => {
  test('contains all 40 schemes grouped across five countries', () => {
    expect(SCHEMES.length).toBe(40)
    const groups = groupSchemesByCountry(SCHEMES)
    expect(groups.map((g) => [g.country, g.schemes.length])).toEqual([
      ['cn', 21],
      ['jp', 11],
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
    expect(checked.length + transcribed.length + listed.length).toBe(40)
  })

  test('picks regional lang tags for each scheme', () => {
    expect(schemeLang({ country: 'cn', year: 1935 })).toBe('zh-Hant')
    expect(schemeLang({ country: 'cn', year: 1964 })).toBe('zh-Hans')
    expect(schemeLang({ country: 'jp', year: 1949 })).toBe('ja')
    expect(schemeLang({ country: 'kr', year: 1967 })).toBe('ko')
    expect(schemeLang({ country: 'sg', year: 1969 })).toBe('zh-Hans')
  })

  test('hides dictionary schemes by default and includes them when toggled on', () => {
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
    expect(parseIncludeDictionaries(null)).toBe(false)
    expect(parseIncludeDictionaries('0')).toBe(false)
    expect(parseIncludeDictionaries('1')).toBe(true)
    expect(parseIncludeDictionaries('true')).toBe(true)

    const hidden = filterSchemes(combined, { country: 'cn' })
    expect(hidden.some((s) => s.id === sampleDict.id)).toBe(false)

    const shown = filterSchemes(combined, { country: 'cn', includeDictionaries: true })
    expect(shown.some((s) => s.id === sampleDict.id)).toBe(true)
  })
})
