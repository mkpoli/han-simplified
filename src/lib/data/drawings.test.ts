import { describe, expect, it } from 'bun:test'
import { resolve } from 'node:path'
import drawings from '../../../data/drawings.json'
import { validateDataDir } from './validate'

const DATA_DIR = resolve(import.meta.dir, '../../../data')

describe('drawings of unencoded forms', () => {
  it('lists every unencoded form with an IDS, with null where no drawing matches the print', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const sequences = dataset.forms.filter((f) => !f.codepoint && f.ids).map((f) => f.ids)
    expect(sequences.length).toBeGreaterThan(40)
    expect(sequences.filter((ids) => !(ids in drawings))).toEqual([])
  })
})
