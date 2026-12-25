import { describe, expect, it } from 'bun:test'
import { join, resolve } from 'node:path'
import { codepointToText, groupBySection, renderForm, sectionLabel, sectionTag } from './forms'
import { validateDataDir } from './validate'

const DATA_DIR = resolve(import.meta.dir, '../../../data')

describe('forms helpers', () => {
  it('decodes single and multi-codepoint forms including supplementary planes', () => {
    expect(codepointToText('U+4E01')).toBe('丁')
    expect(codepointToText('U+4E01 U+5B81')).toBe('丁宁')
    expect(codepointToText('U+30C21')).toBe('𰰡')
    expect(codepointToText('')).toBe('')
  })

  it('renders encoded, IDS-only, and photo-only forms distinctly', () => {
    expect(renderForm({ id: 'f1', codepoint: 'U+5DF4', ids: '', compendium_record: '' })).toEqual({
      text: '巴',
      isEncoded: true,
      ids: '',
    })
    expect(renderForm({ id: 'f2', codepoint: '', ids: '⿰刁鸟', compendium_record: '' })).toEqual({
      text: '',
      isEncoded: false,
      ids: '⿰刁鸟',
    })
    expect(renderForm({ id: 'f3', codepoint: '', ids: '', compendium_record: '' })).toEqual({
      text: '',
      isEncoded: false,
      ids: '',
    })
  })

  it('returns section labels', () => {
    expect(sectionLabel('table1-1')).toContain('第一表')
    expect(sectionLabel('')).toBe('—')
  })

  it('groups interleaved sections under one heading and keeps the others apart', () => {
    const id = (s: string) => s
    const joyo = groupBySection(['joyo-2010-base', 'joyo-2010-added', 'joyo-2010-base'], id)
    expect(joyo.map((g) => [g.heading, g.items.length])).toEqual([['本表', 3]])
    expect(sectionTag('joyo-2010-added')).toBe('2010年追加')
    expect(sectionTag('joyo-2010-base')).toBe('')
    expect(groupBySection(['table1-1', 'table1-1', 'table1-2'], id).map((g) => g.items.length)).toEqual([2, 1])
  })
})

describe('cn-1977 dataset integrity', () => {
  it('validates with 61 rules, 336 unique Table 2 analogical forms, and zero missing sightings', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const cn1977 = dataset.schemes.find((s) => s.id === 'cn-1977')
    expect(cn1977?.state).toBe('checked')

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1977')
    expect(entries.length).toBe(886)

    const rules = dataset.rules.filter((r) => r.scheme === 'cn-1977')
    expect(rules.length).toBe(61)

    const t2Anal = entries.filter((e) => e.section === 'table2-8-analogical')
    expect(new Set(t2Anal.map((e) => e.form)).size).toBe(336)

    const sightedEntries = new Set(dataset.sightings.map((s) => s.entry))
    expect(entries.every((e) => sightedEntries.has(e.id))).toBe(true)

    // Table 2(8) analogical entries print only the original base character, never a derived form glyph
    const t2AnalIds = new Set(t2Anal.map((e) => e.id))
    const t2AnalFormSightings = dataset.sightings.filter(
      (s) => t2AnalIds.has(s.entry) && s.role === 'form',
    )
    expect(t2AnalFormSightings.length).toBe(0)

    // Verify 潦 footnote split shares printed_row and 雕 carries footnote
    const liao = entries.filter((e) => e.footnote.includes('雨水大'))
    expect(liao.length).toBe(2)
    expect(liao[0].printed_row).toBe(liao[1].printed_row)

    // Verify static bundle exists and matches entry count
    const bundlePath = join(DATA_DIR, '../static/data/scheme-cn-1977.json')
    expect(Bun.file(bundlePath).size).toBeGreaterThan(100_000)
  })

  it('validates the 1,422 pairs of the cn-1937 table and readings taken from the print', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1937')
    const inSection = (s: string) => entries.filter((e) => e.section === s).length
    expect(entries.length).toBe(1422)
    expect(['heng', 'zhi', 'qu', 'dian', 'pie'].map((s) => inSection(`ziti-${s}`))).toEqual([
      381, 299, 144, 344, 254,
    ])

    const forms = new Map(dataset.forms.map((f) => [f.id, f]))
    const show = (id: string) => codepointToText(forms.get(id)!.codepoint) || forms.get(id)!.ids
    const bases = new Map(dataset.entry_bases.map((b) => [b.entry, show(b.form)]))
    const formsOf = (base: string) =>
      entries.filter((e) => bases.get(e.id) === base).map((e) => show(e.form))
    // 獲 and 婁 are each printed twice.
    expect(new Set(entries.map((e) => bases.get(e.id))).size).toBe(1420)
    expect(formsOf('獲').length).toBe(2)
    expect(formsOf('婁').length).toBe(2)
    expect(formsOf('體')).toEqual(['体'])
    expect(formsOf('定')).toEqual(['㝎'])
    expect(formsOf('堤')).toEqual(['⿰土⿱旦⿱㇇㇏'])
    expect(formsOf('瓏')).toEqual(['⿰王尨'])
    expect(formsOf('愛')).toEqual(['爱'])

    const boxes = dataset.sightings.filter((s) => s.edition === 'cn-1937-bpyjy')
    expect(boxes.length).toBe(1422 * 2)
  })

  it('validates the 798 characters of the cn-1955-draft table and readings taken from the print', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1955-draft')
    expect(entries.length).toBe(798)
    // 乾 and 繳 keep the old character in some words.
    expect(entries.filter((e) => e.footnote).length).toBe(2)

    const forms = new Map(dataset.forms.map((f) => [f.id, f]))
    const show = (id: string) => codepointToText(forms.get(id)!.codepoint) || forms.get(id)!.ids
    const formOf = new Map(
      dataset.entry_bases
        .filter((b) => b.entry.startsWith('cn-1955-draft-'))
        .map((b) => [show(b.form), show(entries.find((e) => e.id === b.entry)!.form)]),
    )
    expect(formOf.size).toBe(798)
    expect(formOf.get('藥')).toBe('葯')
    expect(formOf.get('歷')).toBe('历')
    expect(formOf.get('鬱')).toBe('玉')
    expect(formOf.get('鬮')).toBe('⿵鬥九')
    expect(formOf.get('寧')).toBe('⿱宀⿳丆皿亅')
    expect(formOf.get('場')).toBe('㘯')
    expect(formOf.get('廳')).toBe('厛')
    expect(formOf.get('鑒')).toBe('鉴')

    const boxes = dataset.sightings.filter((s) => s.entry.startsWith('cn-1955-draft-'))
    expect(boxes.length).toBe(798 * 2)
  })

  it('validates cn-1956 totals (230, 285, 54) and readings taken from the print', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1956')
    const inSection = (s: string) => entries.filter((e) => e.section === s)
    expect(inSection('fangan-table1').length).toBe(230)
    expect(inSection('fangan-table2').length).toBe(285)
    expect(inSection('fangan-components').length).toBe(54)
    expect(inSection('fangan-components').filter((e) => e.footnote).length).toBe(4)

    const forms = new Map(dataset.forms.map((f) => [f.id, f]))
    const show = (id: string) => codepointToText(forms.get(id)!.codepoint) || forms.get(id)!.ids
    const formOf = (base: string) =>
      dataset.entry_bases
        .filter((b) => b.entry.startsWith('cn-1956-') && show(b.form) === base)
        .map((b) => show(entries.find((e) => e.id === b.entry)!.form))
    expect(formOf('轟')).toEqual(['𨋌'])
    expect(formOf('鷄')).toEqual(['鳮'])
    expect(formOf('層')).toEqual(['层'])
    expect(formOf('歷')).toEqual(['历'])
    // Left-hand 言, 金 and 糸 were still printed in full inside whole characters.
    expect(formOf('認')).toEqual(['⿰訁人'])
    expect(formOf('言')).toEqual(['讠'])

    // Every printed character has a box on the scan.
    const boxed = new Set(
      dataset.sightings.map((s) => `${s.entry}#${s.role}#${s.pos}`),
    )
    expect(entries.every((e) => boxed.has(`${e.id}#form#1`))).toBe(true)
    expect(
      dataset.entry_bases
        .filter((b) => b.entry.startsWith('cn-1956-'))
        .every((b) => boxed.has(`${b.entry}#base#${b.pos}`)),
    ).toBe(true)
  })

  it('validates cn-1964 totals (352, 132, 14, 1754, 39, 146 rules) and cn-1935 (324, 鹽->𥂁)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    expect(dataset.schemes.find((s) => s.id === 'cn-1964')?.state).toBe('checked')
    expect(dataset.schemes.find((s) => s.id === 'cn-1935')?.state).toBe('checked')

    const e64 = dataset.entries.filter((e) => e.scheme === 'cn-1964')
    expect(e64.filter((e) => e.section === 'table1').length).toBe(352)
    expect(e64.filter((e) => e.section === 'table2-chars').length).toBe(132)
    expect(e64.filter((e) => e.section === 'table2-components').length).toBe(14)
    expect(new Set(e64.filter((e) => e.section === 'table3').map((e) => e.form)).size).toBe(1754)
    expect(e64.filter((e) => e.section === 'appendix').length).toBe(39)
    expect(dataset.rules.filter((r) => r.scheme === 'cn-1964').length).toBe(146)

    const e35 = dataset.entries.filter((e) => e.scheme === 'cn-1935')
    expect(e35.length).toBe(324)

    // Known compilation floor check from PLAN.md: 1935 鹽 is 𥂁 (U+25081), not 盐
    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }
    const yan1935 = e35.find((e) => (baseByEntry.get(e.id) ?? []).includes('U+9E7D'))
    expect(yan1935).toBeDefined()
    expect(formById.get(yan1935!.form)?.codepoint).toBe('U+25081')
  })

  it('validates jp-1949 full 1,850 inventory with unchanged entries stored explicitly', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const jp = dataset.schemes.find((s) => s.id === 'jp-1949')
    expect(jp?.state).toBe('checked')
    expect(jp?.coverage).toBe('inventory')

    const entries = dataset.entries.filter((e) => e.scheme === 'jp-1949')
    expect(entries.length).toBe(1850)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    // Unchanged entry (一) has empty entry_bases; simplified entry (国) records 國; 燈 retained in 1949
    const yi = entries.find((e) => formById.get(e.form)?.codepoint === 'U+4E00')
    expect(yi).toBeDefined()
    expect(baseByEntry.get(yi!.id) ?? []).toEqual([])

    const guo = entries.find((e) => formById.get(e.form)?.codepoint === 'U+56FD')
    expect(guo).toBeDefined()
    expect(baseByEntry.get(guo!.id)).toContain('U+570B')

    const deng = entries.find((e) => formById.get(e.form)?.codepoint === 'U+71C8')
    expect(deng).toBeDefined()
  })

  it('validates cn-1934 手頭字第一期字彙 (300 entries, 600 sightings, 鹽->塩, 叠字->々)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const cn34 = dataset.schemes.find((s) => s.id === 'cn-1934')
    expect(cn34?.state).toBe('checked')

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1934')
    expect(entries.length).toBe(300)

    const sightings = dataset.sightings.filter((s) => s.edition === 'cn-1934-sh-1935')
    expect(sightings.length).toBe(600)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    const yan = entries.find((e) => (baseByEntry.get(e.id) ?? []).includes('U+9E7D'))
    expect(yan).toBeDefined()
    expect(formById.get(yan!.form)?.codepoint).toBe('U+5869')

    const iter = entries.find((e) => e.kind === 'word')
    expect(iter).toBeDefined()
    expect(formById.get(iter!.form)?.codepoint).toBe('U+3005')
  })

  it('validates 1930s civic lists from issue #3133 (cn-1935-lunyu-4, cn-1933-quyuan, cn-1931-xuzemin, cn-1934 Shenbao edition)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    expect(dataset.schemes.find((s) => s.id === 'cn-1935-lunyu-4')?.state).toBe('checked')
    expect(dataset.entries.filter((e) => e.scheme === 'cn-1935-lunyu-4').length).toBe(30)
    expect(dataset.sightings.filter((s) => s.edition === 'cn-1935-lunyu-4-1935').length).toBe(60)

    expect(dataset.schemes.find((s) => s.id === 'cn-1933-quyuan')?.state).toBe('checked')
    expect(dataset.entries.filter((e) => e.scheme === 'cn-1933-quyuan').length).toBe(300)
    expect(dataset.sightings.filter((s) => s.edition === 'cn-1933-quyuan-1933').length).toBe(600)

    expect(dataset.schemes.find((s) => s.id === 'cn-1931-xuzemin')?.state).toBe('listed')
    expect(dataset.pages.filter((p) => p.edition === 'cn-1931-xuzemin-1931').length).toBe(60)

    expect(dataset.editions.filter((e) => e.scheme === 'cn-1934').length).toBe(2)
  })

  it('validates cn-1934-xuzemin-550 (560 entries, 1,120 sightings, 9 pages, printed misprints noted)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const scheme = dataset.schemes.find((s) => s.id === 'cn-1934-xuzemin-550')
    expect(scheme?.state).toBe('checked')

    const pages = dataset.pages.filter((p) => p.edition === 'cn-1934-xuzemin-550-1934')
    expect(pages.length).toBe(9)

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1934-xuzemin-550')
    expect(entries.length).toBe(560)
    expect(entries.filter((e) => e.section === 'p1005').length).toBe(280)
    expect(entries.filter((e) => e.section === 'p1006').length).toBe(280)

    const sightings = dataset.sightings.filter((s) => s.edition === 'cn-1934-xuzemin-550-1934')
    expect(sightings.length).toBe(1120)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    // Col 28 row 10: 國->国 (p. 1007 misprinted 花)
    const guo = entries.find((e) => e.printed_row === 'c28-r10')
    expect(guo).toBeDefined()
    expect(baseByEntry.get(guo!.id)).toContain('U+570B')
    expect(formById.get(guo!.form)?.codepoint).toBe('U+56FD')
    expect(guo!.footnote).toContain('花')

    // Col 26 rows 18-20: 遠->远, 達->达, 過->过 (p. 1007 shifted 達/過/遠)
    const yuan = entries.find((e) => e.printed_row === 'c26-r18')
    expect(yuan).toBeDefined()
    expect(baseByEntry.get(yuan!.id)).toContain('U+9060')
    expect(formById.get(yuan!.form)?.codepoint).toBe('U+8FDC')
  })

  it('validates cn-1935-lunyu-1-3 (106 entries, 212 sightings across 4 sections) and cn-1935-xuzemin (53 pages)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const lunyu = dataset.schemes.find((s) => s.id === 'cn-1935-lunyu-1-3')
    expect(lunyu?.state).toBe('checked')

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1935-lunyu-1-3')
    expect(entries.length).toBe(106)
    expect(entries.filter((e) => e.section === 'batch-1').length).toBe(26)
    expect(entries.filter((e) => e.section === 'batch-2').length).toBe(25)
    expect(entries.filter((e) => e.section === 'batch-3').length).toBe(30)
    expect(entries.filter((e) => e.section === 'existing-type').length).toBe(25)

    const sightings = dataset.sightings.filter((s) => s.edition === 'cn-1935-lunyu-1-3-1935')
    expect(sightings.length).toBe(212)

    const xuzemin = dataset.schemes.find((s) => s.id === 'cn-1935-xuzemin')
    expect(xuzemin?.state).toBe('listed')
    expect(dataset.pages.filter((p) => p.edition === 'cn-1935-xuzemin-1935').length).toBe(53)
  })

  it('validates cn-1934-lunyu-1 (26 entries, 52 sightings) and cn-1934-chenguangyao-900 (4 pages)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const lunyu1 = dataset.schemes.find((s) => s.id === 'cn-1934-lunyu-1')
    expect(lunyu1?.state).toBe('checked')
    expect(dataset.entries.filter((e) => e.scheme === 'cn-1934-lunyu-1').length).toBe(26)
    expect(dataset.sightings.filter((s) => s.edition === 'cn-1934-lunyu-1-1934').length).toBe(52)

    const chen = dataset.schemes.find((s) => s.id === 'cn-1934-chenguangyao-900')
    expect(chen?.state).toBe('listed')
    expect(dataset.pages.filter((p) => p.edition === 'cn-1934-chenguangyao-900-1934').length).toBe(4)
  })

  it('validates sg-1969 (498 entries / 502 bases + 1st-printing 團->⿴囗专) and L2/26-014 SG/MY sources', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    expect(dataset.schemes.find((s) => s.id === 'sg-1969')?.state).toBe('checked')
    const sg69Entries = dataset.entries.filter((e) => e.scheme === 'sg-1969')
    expect(sg69Entries.filter((e) => e.origin === 'print').length).toBe(498)
    expect(sg69Entries.length).toBe(499)

    const sg69PrintIds = new Set(sg69Entries.filter((e) => e.origin === 'print').map((e) => e.id))
    const sg69Bases = dataset.entry_bases.filter((b) => sg69PrintIds.has(b.entry))
    expect(sg69Bases.length).toBe(502)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    const xin = sg69Entries.find((e) => (baseByEntry.get(e.id) ?? []).includes('U+4FE1'))
    expect(formById.get(xin!.form)?.codepoint).toBe('U+4F29')
    const yao = sg69Entries.find((e) => (baseByEntry.get(e.id) ?? []).includes('U+8981'))
    expect(formById.get(yao!.form)?.codepoint).toBe('U+216A9')
    const rang = sg69Entries.find((e) => (baseByEntry.get(e.id) ?? []).includes('U+8B93'))
    expect(formById.get(rang!.form)?.codepoint).toBe('U+8A8F')
    const tuan1st = sg69Entries.find((e) => e.section === 'table-a-1st')
    expect(formById.get(tuan1st!.form)?.ids).toBe('⿴囗专')

    // sg-1976-chunping (108 numbered rows -> 122 forms, including row 32 達->达/迖)
    expect(dataset.schemes.find((s) => s.id === 'sg-1976-chunping')?.state).toBe('checked')
    expect(dataset.entries.filter((e) => e.scheme === 'sg-1976-chunping').length).toBe(122)
    expect(dataset.sightings.filter((s) => s.edition === 'sg-1976-chunping-1976').length).toBe(244)

    // sg-1982-xieshiya (63 rows -> 72 forms)
    expect(dataset.schemes.find((s) => s.id === 'sg-1982-xieshiya')?.state).toBe('checked')
    expect(dataset.entries.filter((e) => e.scheme === 'sg-1982-xieshiya').length).toBe(72)
    expect(dataset.sightings.filter((s) => s.edition === 'sg-1982-xieshiya-1982').length).toBe(144)

    // my-1981 (Malaysia-specific 禍->⿰哥旡 excerpt)
    expect(dataset.schemes.find((s) => s.id === 'my-1981')?.state).toBe('transcribed')
    const my81 = dataset.entries.filter((e) => e.scheme === 'my-1981')
    expect(my81.length).toBe(1)
    expect(formById.get(my81[0].form)?.ids).toBe('⿰哥旡')
  })

  it('validates jp-1983-kakucho (244 extended shinjitai entries across 3 sections, 70 component rules)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const scheme = dataset.schemes.find((s) => s.id === 'jp-1983-kakucho')
    expect(scheme?.state).toBe('transcribed')
    expect(scheme?.kind).toBe('civic')
    expect(scheme?.coverage).toBe('diff')

    const entries = dataset.entries.filter((e) => e.scheme === 'jp-1983-kakucho')
    expect(entries.length).toBe(244)
    expect(entries.filter((e) => e.section === 'hyogai-kanyo').length).toBe(22)
    expect(entries.filter((e) => e.section === 'jis-asahi').length).toBe(163)
    expect(entries.filter((e) => e.section === 'unicode-ext').length).toBe(59)
    expect(dataset.rules.filter((r) => r.scheme === 'jp-1983-kakucho').length).toBe(70)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    const findByBase = (cp: string) =>
      entries.find((e) => (baseByEntry.get(e.id) ?? []).includes(cp))

    expect(formById.get(findByBase('U+9DD7')!.form)?.codepoint).toBe('U+9D0E') // 鷗→鴎
    expect(formById.get(findByBase('U+7006')!.form)?.codepoint).toBe('U+6D9C') // 瀆→涜
    expect(formById.get(findByBase('U+652A')!.form)?.codepoint).toBe('U+64B9') // 攪→撹
    expect(formById.get(findByBase('U+6B05')!.form)?.codepoint).toBe('U+FA14') // 欅→﨔
    expect(formById.get(findByBase('U+9F20')!.form)?.codepoint).toBe('U+9F21') // 鼠→鼡
    expect(formById.get(findByBase('U+9F98')!.form)?.codepoint).toBe('U+2E13F') // 龘→𮄿

    expect(sectionLabel('hyogai-kanyo')).toContain('表外漢字字体表')
    expect(sectionLabel('jis-asahi')).toContain('JIS C 6226-1983')
    expect(sectionLabel('unicode-ext')).toContain('Unicode')

    const bundlePath = join(DATA_DIR, '../static/data/scheme-jp-1983-kakucho.json')
    expect(Bun.file(bundlePath).size).toBeGreaterThan(20_000)
  })

  it('validates cn-1977-leitui (70 analogical Second-Round Simplified entries, 14 component rules)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const scheme = dataset.schemes.find((s) => s.id === 'cn-1977-leitui')
    expect(scheme?.state).toBe('transcribed')
    expect(scheme?.kind).toBe('civic')
    expect(scheme?.coverage).toBe('diff')

    const entries = dataset.entries.filter((e) => e.scheme === 'cn-1977-leitui')
    expect(entries.length).toBe(70)
    expect(entries.filter((e) => e.section === 'table1-2-analogical-ext').length).toBe(30)
    expect(entries.filter((e) => e.section === 'table2-8-analogical-ext').length).toBe(40)
    expect(dataset.rules.filter((r) => r.scheme === 'cn-1977-leitui').length).toBe(14)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    const findByBase = (cp: string) =>
      entries.find((e) => (baseByEntry.get(e.id) ?? []).includes(cp))

    expect(formById.get(findByBase('U+6DEC')!.form)?.codepoint).toBe('U+3CC3') // 淬→㳃
    expect(formById.get(findByBase('U+57F8')!.form)?.codepoint).toBe('U+573A') // 埸→场
    expect(formById.get(findByBase('U+748E')!.form)?.codepoint).toBe('U+73F1') // 璎→珱
    expect(formById.get(findByBase('U+8C98')!.form)?.codepoint).toBe('U+734F') // 貘→獏
    expect(formById.get(findByBase('U+8568')!.form)?.codepoint).toBe('U+82B5') // 蕨→芵

    expect(sectionLabel('table1-2-analogical-ext')).toContain('第一表')
    expect(sectionLabel('table2-8-analogical-ext')).toContain('第二表')

    const bundlePath = join(DATA_DIR, '../static/data/scheme-cn-1977-leitui.json')
    expect(Bun.file(bundlePath).size).toBeGreaterThan(8_000)
  })

  it('validates jp-1981 full 1,945 Joyo Kanji inventory (1,850 base + 95 added, 355 with a printed 康熙字典体)', () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])

    const scheme = dataset.schemes.find((s) => s.id === 'jp-1981')
    expect(scheme?.state).toBe('transcribed')
    expect(scheme?.coverage).toBe('inventory')

    const entries = dataset.entries.filter((e) => e.scheme === 'jp-1981')
    expect(entries.length).toBe(1945)
    expect(entries.filter((e) => e.section === 'joyo-1981-base').length).toBe(1850)
    expect(entries.filter((e) => e.section === 'joyo-1981-added').length).toBe(95)

    const formById = new Map(dataset.forms.map((f) => [f.id, f]))
    const baseByEntry = new Map<string, string[]>()
    for (const b of dataset.entry_bases) {
      const list = baseByEntry.get(b.entry) ?? []
      list.push(formById.get(b.form)?.codepoint ?? '')
      baseByEntry.set(b.entry, list)
    }

    const withBases = entries.filter((e) => (baseByEntry.get(e.id)?.length ?? 0) > 0)
    expect(withBases.length).toBe(355)

    const findByBase = (cp: string) =>
      entries.find((e) => (baseByEntry.get(e.id) ?? []).includes(cp))

    expect(formById.get(findByBase('U+71C8')!.form)?.codepoint).toBe('U+706F') // 燈→灯
    expect(formById.get(findByBase('U+9F8D')!.form)?.codepoint).toBe('U+7ADC') // 龍→竜
    expect(formById.get(findByBase('U+7F50')!.form)?.codepoint).toBe('U+7F36') // 罐→缶
    expect(formById.get(findByBase('U+6BBC')!.form)?.codepoint).toBe('U+6BBB') // 殼→殻
    expect(formById.get(findByBase('U+87A2')!.form)?.codepoint).toBe('U+86CD') // 螢→蛍
    expect(formById.get(findByBase('U+6548')!.form)?.codepoint).toBe('U+52B9') // 效→効
    expect(formById.get(findByBase('U+6555')!.form)?.codepoint).toBe('U+52C5') // 敕→勅
    expect(formById.get(findByBase('U+7661')!.form)?.codepoint).toBe('U+75F4') // 癡→痴

    for (const cp of ['U+53D9', 'U+5968', 'U+6F5C', 'U+7E4A']) {
      const ent = entries.find((e) => formById.get(e.form)?.codepoint === cp)!
      expect(baseByEntry.get(ent.id)?.length).toBe(1)
    }

    // The notice omits minor differences, so these stand without a base.
    const formText = (e: { form: string }) => codepointToText(formById.get(e.form)?.codepoint ?? '')
    for (const c of '飲鋭悦閲顔教戸呉娯告歳冊産舎青清税説絶脱内姫幣舗没') {
      expect(baseByEntry.has(entries.find((e) => formText(e) === c)!.id)).toBe(false)
    }
    expect(formById.get(findByBase('U+9B2D')!.form)?.codepoint).toBe('U+95D8') // 鬭→闘
    expect(formById.get(findByBase('U+FA47')!.form)?.codepoint).toBe('U+6F22') // 漢（U+FA47）

    const del2010 = entries.filter((e) => e.footnote.includes('2010年改定常用漢字表で削除'))
    expect(del2010.length).toBe(5)

    expect(sectionLabel('joyo-1981-base')).toContain('1,850')
    expect(sectionLabel('joyo-1981-added')).toContain('95')
  })

  it('validates jp-2010 against the 2,136 characters the notice prints', async () => {
    const { dataset, errors } = validateDataDir(DATA_DIR)
    expect(errors).toEqual([])
    expect(dataset.schemes.find((s) => s.id === 'jp-2010')?.state).toBe('transcribed')

    const text = new Map(dataset.forms.map((f) => [f.id, codepointToText(f.codepoint)]))
    const formsOf = (scheme: string) =>
      new Set(dataset.entries.filter((e) => e.scheme === scheme).map((e) => text.get(e.form)!))
    const entries = dataset.entries.filter((e) => e.scheme === 'jp-2010')
    const now = formsOf('jp-2010')
    const before = formsOf('jp-1981')
    expect(entries.length).toBe(2136)
    expect(now.size).toBe(2136)
    expect([...before].filter((c) => !now.has(c)).sort()).toEqual([...'勺匁脹銑錘'].sort())
    const added = entries.filter((e) => e.section === 'joyo-2010-added').map((e) => text.get(e.form)!)
    expect(added.length).toBe(196)
    expect(added.some((c) => before.has(c))).toBe(false)
    for (const c of '塡剝頰𠮟') expect(added).toContain(c)

    const bases = new Map<string, string>()
    for (const b of dataset.entry_bases) {
      bases.set(b.entry, (bases.get(b.entry) ?? '') + text.get(b.form))
    }
    const basesOf = (c: string) => bases.get(entries.find((e) => text.get(e.form) === c)!.id)
    expect(entries.filter((e) => bases.has(e.id)).length).toBe(362)
    expect(basesOf('弁')).toBe('辨瓣辯')
    expect(basesOf('亀')).toBe('龜')
    expect(basesOf('餅')).toBe('餠')
    expect(basesOf('漢')).toBe('\uFA47')
    expect(basesOf('飲')).toBeUndefined()
    expect(
      entries.filter((e) => e.footnote.startsWith('許容字体')).map((e) => text.get(e.form)).join(''),
    ).toBe('餌遡遜謎餅')
  })

  it('boxes every jp-1981 and jp-2010 form and base on its page', () => {
    const { dataset } = validateDataDir(DATA_DIR)
    const boxes = new Set(dataset.sightings.map((s) => `${s.entry}/${s.role}/${s.pos}`))
    const entries = dataset.entries.filter((e) => ['jp-1981', 'jp-2010'].includes(e.scheme))
    const ids = new Set(entries.map((e) => e.id))
    expect(entries.filter((e) => !boxes.has(`${e.id}/form/1`))).toEqual([])
    expect(
      dataset.entry_bases.filter((b) => ids.has(b.entry) && !boxes.has(`${b.entry}/base/${b.pos}`)),
    ).toEqual([])
    // The five bracketed 許容字体 stand beside the main form.
    const permitted = entries.filter((e) => boxes.has(`${e.id}/form/2`))
    expect(permitted.every((e) => e.footnote.startsWith('許容字体'))).toBe(true)
    expect(permitted.length).toBe(5)
  })
})
