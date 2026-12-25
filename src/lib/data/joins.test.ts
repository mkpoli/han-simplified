import { describe, expect, it } from 'bun:test'
import { join, resolve } from 'node:path'
import { createHeadResolver } from './joins'
import { validateDataDir } from './validate'

const DATA_DIR = resolve(import.meta.dir, '../../../data')
const { dataset } = validateDataDir(DATA_DIR)
const headsOf = createHeadResolver(dataset)

function heads(scheme: string, form: string): string[] {
  const entry = dataset.entries.find((e) => e.scheme === scheme && e.form === form)!
  return headsOf(entry).sort()
}

describe('head resolution', () => {
  it('joins baseless jp-2010 characters to the rows of the 1949 table', () => {
    expect(heads('jp-2010', 'f-u98f2')).toEqual(['h-u98ee']) // 飲 → 飮
    expect(heads('jp-2010', 'f-u5185')).toEqual(['h-u5167']) // 内 → 內, never 肉
    expect(heads('jp-2010', 'f-u6ca1')).toEqual(['h-u6c92']) // 没 → 沒, never 歿
  })

  it('keeps the pairs of a draft off the rows of other schemes', () => {
    // 㘯 for 場 is linked by the 1955 draft alone.
    const form = 'f-u362f'
    expect(dataset.links.filter((l) => l.form === form).map((l) => l.source)).toEqual([
      'cn-1955-draft',
    ])
    expect(heads('cn-1955-draft', form)).toEqual(['h-u5834'])
    // Printed without a base, in an inventory.
    expect(headsOf({ id: 'x', scheme: 'jp-2010', form })).toEqual([])
    // Printed as the base of another scheme's entry.
    const withBase = createHeadResolver({
      ...dataset,
      entry_bases: [...dataset.entry_bases, { entry: 'x', pos: 1, form, lang: 'zh-Hans' }],
    })
    expect(withBase({ id: 'x', scheme: 'cn-1977', form: 'f-u6bb3' })).toEqual([])
  })

  it('puts a differing 康熙字典体 on the existing row', () => {
    expect(heads('jp-2010', 'f-u6f22')).toEqual(['h-u6f22']) // 漢（U+FA47）
    expect(heads('jp-2010', 'f-u65e2')).toEqual(['h-u65e3']) // 既（U+FA42）→ 旣
    expect(heads('jp-2010', 'f-u95d8')).toEqual(['h-u9b2a']) // 闘（鬭）→ 鬪
  })

  it('gives every character shared by jp-1981 and jp-2010 the same rows', () => {
    const earlier = dataset.entries.filter((e) => e.scheme === 'jp-1981')
    const later = new Map(
      dataset.entries.filter((e) => e.scheme === 'jp-2010').map((e) => [e.form, e]),
    )
    const moved = earlier.filter((e) => {
      const l = later.get(e.form)
      return l && headsOf(l).sort().join() !== headsOf(e).sort().join()
    })
    expect(moved.map((e) => e.form)).toEqual([])
  })

  it('keeps a base with its own row on the row a reference work gives', () => {
    // 潜 is a base of cn-1937; Unihan gives 潛 as its regular form.
    expect(heads('cn-1977', 'f-u6c58')).toEqual(['h-u6f5b', 'h-u6f5c'])
  })

  it('keeps cn-1977 on the rows cn-1964 reduced to its bases', () => {
    const rows = (base: string) => {
      const ids = dataset.entry_bases.filter((b) => b.form === base).map((b) => b.entry)
      return headsOf(dataset.entries.find((e) => e.scheme === 'cn-1977' && ids.includes(e.id))!)
    }
    expect(rows('f-u60e7')).toEqual(['h-u60e7', 'h-u61fc']) // 惧, 懼
    expect(rows('f-u8511')).toEqual(['h-u8511', 'h-u884a', 'h-u7bfe']) // 蔑, 衊, 篾
  })

  it('keeps cn-1964 須 off the row of 鬚, which cn-1964 lists itself', () => {
    const byBase = (base: string) => {
      const ids = dataset.entry_bases.filter((b) => b.form === base).map((b) => b.entry)
      return headsOf(dataset.entries.find((e) => e.scheme === 'cn-1964' && ids.includes(e.id))!)
    }
    expect(byBase('f-u9808')).toEqual(['h-u9808'])
    expect(byBase('f-u9b1a')).toEqual(['h-u9b1a'])
  })

  it('ships bundles that match the resolver', async () => {
    const schemes = new Set(dataset.entries.map((e) => e.scheme))
    for (const scheme of schemes) {
      const bundle = await Bun.file(
        join(DATA_DIR, `../static/data/scheme-${scheme}.json`),
      ).json()
      const expected: Record<string, string[]> = {}
      for (const e of dataset.entries
        .filter((x) => x.scheme === scheme)
        .sort((a, b) => a.order - b.order)) {
        for (const h of headsOf(e)) (expected[h] ??= []).push(e.id)
      }
      expect(bundle.byHead).toEqual(expected)
    }
  })
})
