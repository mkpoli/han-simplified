import { describe, expect, it } from 'bun:test'
import { resolve } from 'node:path'
import { composedGlyphOf } from './composed'
import { validateDataDir } from './validate'

const DATA_DIR = resolve(import.meta.dir, '../../../data')

describe('composed IDS glyph drawings', () => {
  it('provides a composed SVG outline for every unencoded form with an IDS in forms.tsv', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const unencodedWithIds = dataset.forms.filter((f) => !f.codepoint && f.ids)
    expect(unencodedWithIds.length).toBeGreaterThan(40)

    const missing = unencodedWithIds.filter((f) => !composedGlyphOf(f.ids))
    expect(missing).toEqual([])
  })
})
