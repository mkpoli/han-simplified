import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  buildHeadAppearances,
  collectSchemeIds,
  findFormPreview,
  formatCodepoints,
  normalizeCharParam,
  resolveHeadsForChar,
  resolveHeadsForForm,
  type HeadsPayload,
} from './character'
import type { SchemeBundle } from './forms'
import { SCHEME_BY_ID } from './schemes'

const STATIC_DATA = resolve(import.meta.dir, '../../../static/data')

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(STATIC_DATA, file), 'utf8')) as T
}

describe('character lookup helpers', () => {
  const headsPayload = loadJson<HeadsPayload>('heads.json')

  test('normalizeCharParam decodes U+XXXX codepoints and preserves literal chars', () => {
    expect(normalizeCharParam('發')).toBe('發')
    expect(normalizeCharParam('U+767C')).toBe('發')
    expect(normalizeCharParam('u+767c')).toBe('發')
    expect(normalizeCharParam('  发  ')).toBe('发')
    expect(normalizeCharParam('')).toBe('')
  })

  test('formatCodepoints formats single and multi-codepoint strings', () => {
    expect(formatCodepoints('發')).toBe('U+767C')
    expect(formatCodepoints('𢍂')).toBe('U+22342')
  })

  test('resolveHeadsForChar resolves single-head and merged simplified characters', () => {
    const faTrad = resolveHeadsForChar(headsPayload, '發')
    expect(faTrad.map((h) => h.text)).toEqual(['發'])

    const faSimp = resolveHeadsForChar(headsPayload, '发')
    expect(faSimp.map((h) => h.text).sort()).toEqual(['發', '髮'])

    expect(resolveHeadsForChar(headsPayload, '𪚥')).toEqual([])
    expect(resolveHeadsForChar(headsPayload, 'constructor')).toEqual([])
    expect(resolveHeadsForChar(headsPayload, '__proto__')).toEqual([])
  })

  test('buildHeadAppearances orders schemes chronologically with page links', () => {
    const [head] = resolveHeadsForChar(headsPayload, '發')
    const schemeIds = collectSchemeIds([head])
    const bundles = new Map<string, SchemeBundle>()
    for (const sid of schemeIds) {
      bundles.set(sid, loadJson<SchemeBundle>(`scheme-${sid}.json`))
    }

    const appearances = buildHeadAppearances(head, bundles, SCHEME_BY_ID)
    expect(appearances.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < appearances.length; i++) {
      expect(appearances[i].scheme.year).toBeGreaterThanOrEqual(appearances[i - 1].scheme.year)
    }
    const cn1964 = appearances.find((a) => a.scheme.id === 'cn-1964')
    expect(cn1964).toBeDefined()
    expect(cn1964?.entries[0]?.formRendered.text).toBe('发')
  })

  test('resolveHeadsForForm resolves unencoded heads, unencoded forms, and ignores inherited keys', () => {
    const unencHead = resolveHeadsForForm(headsPayload, 'f-cn1977-446')
    expect(unencHead.map((h) => h.id)).toEqual(['h-cn1977-446'])

    const unencForm = resolveHeadsForForm(headsPayload, 'f-cn1935-001')
    expect(unencForm.length).toBeGreaterThan(0)

    expect(resolveHeadsForForm(headsPayload, 'constructor')).toEqual([])
    expect(resolveHeadsForForm(headsPayload, '__proto__')).toEqual([])
    expect(resolveHeadsForForm(headsPayload, 'f-nonexistent')).toEqual([])
  })

  test('findFormPreview returns form metadata and scan crop for unencoded forms', () => {
    const heads = resolveHeadsForForm(headsPayload, 'f-cn1977-446')
    const bundles = new Map<string, SchemeBundle>()
    for (const sid of collectSchemeIds(heads)) {
      bundles.set(sid, loadJson<SchemeBundle>(`scheme-${sid}.json`))
    }
    const preview = findFormPreview('f-cn1977-446', bundles)
    expect(preview.form?.id).toBe('f-cn1977-446')
    expect(preview.crop).not.toBeNull()
  })
})
