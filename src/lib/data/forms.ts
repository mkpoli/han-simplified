import type { CheckRow, Drawing, EntryBaseRow, EntryRow, FormRow, RuleRow, SightingRow } from './schema'

/** A form as the scheme bundles carry it. */
export interface BundleForm extends FormRow {
  drawing?: Drawing
}

export interface SchemeBundle {
  scheme: string
  entries: EntryRow[]
  bases: Record<string, EntryBaseRow[]>
  sightings: Record<string, SightingRow[]>
  forms: Record<string, BundleForm>
  rules: RuleRow[]
  checks: CheckRow[]
  byHead: Record<string, string[]>
}

/** Convert space-separated `U+XXXX` codepoints into their Unicode text string. */
export function codepointToText(codepoint: string): string {
  if (!codepoint) return ''
  return codepoint
    .split(' ')
    .map((part) => {
      const m = part.match(/^U\+([0-9A-F]{4,6})$/)
      return m ? String.fromCodePoint(Number.parseInt(m[1], 16)) : ''
    })
    .join('')
}

export interface RenderedForm {
  text: string
  isEncoded: boolean
  ids: string
  drawing?: Drawing
}

export function renderForm(form: BundleForm | undefined): RenderedForm {
  if (!form) return { text: '', isEncoded: false, ids: '' }
  if (form.codepoint) {
    return {
      text: codepointToText(form.codepoint),
      isEncoded: true,
      ids: form.ids,
    }
  }
  return {
    text: '',
    isEncoded: false,
    ids: form.ids,
    drawing: form.drawing,
  }
}

const SECTION_LABELS: Record<string, string> = {
  // cn-1977
  'table1-1': '第一表 (1) 不作简化偏旁的简化字',
  'table1-2': '第一表 (2) 可作简化偏旁用的简化字',
  'table1-2-analogical': '第一表 (2) 类推出来的简化字',
  'table2-1': '第二表 1. 同音代替字',
  'table2-2': '第二表 2. 形声字',
  'table2-3': '第二表 3. 特征字',
  'table2-4': '第二表 4. 轮廓字',
  'table2-5': '第二表 5. 草书楷化字',
  'table2-6': '第二表 6. 会意字',
  'table2-7': '第二表 7. 符号字',
  'table2-8-2-comp': '第二表 8(2) 不能单独成字的简化偏旁',
  'table2-8-analogical': '第二表 8. 类推简化字',
  // cn-1937
  'ziti-heng': '橫起',
  'ziti-zhi': '直起',
  'ziti-qu': '曲起',
  'ziti-dian': '點起',
  'ziti-pie': '撇起',
  // cn-1955-draft
  'caoan-798': '798個漢字簡化表草案',
  // cn-1956
  'fangan-table1': '漢字簡化第一表',
  'fangan-table2': '漢字簡化第二表',
  'fangan-components': '漢字偏旁簡化表',
  // cn-1964
  table1: '第一表 不作简化偏旁用的简化字',
  'table2-chars': '第二表 可作简化偏旁用的简化字',
  'table2-components': '第二表 简化偏旁',
  table3: '第三表 应用第二表得出来的简化字',
  appendix: '附录 摘自《第一批异体字整理表》',
  // cn-1935
  'rhyme-01': '（一）ㄚ韵',
  'rhyme-02': '（二）ㄛ韵',
  'rhyme-03': '（三）ㄜ韵',
  'rhyme-04': '（四）ㄝ韵',
  'rhyme-05': '（五）ㄭ韵',
  'rhyme-06': '（六）ㄦ韵',
  'rhyme-07': '（七）ㄧ韵',
  'rhyme-08': '（八）ㄞ韵',
  'rhyme-09': '（九）ㄟ韵',
  'rhyme-10': '（十）ㄨ韵',
  'rhyme-11': '（十一）ㄩ韵',
  'rhyme-12': '（十二）ㄠ韵',
  'rhyme-13': '（十三）ㄡ韵',
  'rhyme-14': '（十四）ㄢ韵',
  'rhyme-15': '（十五）ㄣ韵',
  'rhyme-16': '（十六）ㄤ韵',
  'rhyme-17': '（十七）ㄥ韵',
  // cn-1934
  'table-1': '手頭字第一期字彙（一）',
  'table-2': '手頭字第一期字彙（二）',
  'table-3': '手頭字第一期字彙（三）',
  'table-4': '手頭字第一期字彙（四）',
  // cn-1935-lunyu-1-3
  'batch-1': '第一批',
  'batch-2': '第二批',
  'batch-3': '第三批',
  'existing-type': '通行鉛字',
  // cn-1935-lunyu-4
  'batch-4': '第四批簡筆字卅個',
  // cn-1933-quyuan
  'p1-top': '第306頁 上欄',
  'p1-bot': '第306頁 下欄',
  'p2-top': '第307頁 上欄',
  'p2-bot': '第307頁 下欄',
  // cn-1934-xuzemin-550
  p1005: '第1005頁 俗字表（一）',
  p1006: '第1006頁 俗字表（二）',
  // sg-1969
  'table-c': '丙表 简体字—繁体字对照表',
  'table-a-1st': '甲表 1969年7月初印本异形',
  // sg-1976-chunping
  'chunping-table-4': '表（四）新加坡的手写体简化字',
  // sg-1982-xieshiya
  p112: '第112页 民间简字例字',
  p113: '第113页 进一步简化例字',
  p371: '第371页 我国生造简体（一）',
  p372: '第372页 我国生造简体（二）',
  // my-1981
  'appendix-c': 'C表甲 异体字整理表（选录）',
  // jp-1956
  'single-char': '1字の書きかえ（無条件）',
  'compound-char': '漢語中の書きかえ（語例限定）',
  'compound-word': '二字書きかえ（熟語）',
  // jp-1983-kakucho
  'hyogai-kanyo': '表外漢字字体表 簡易慣用字体（2000年）',
  'jis-asahi': 'JIS C 6226-1983・朝日文字等',
  'unicode-ext': 'Unicode拡張漢字（類推新字体）',
  // cn-1977-leitui
  'table1-2-analogical-ext': '第一表 (2) 类推扩展（未列例字）',
  'table2-8-analogical-ext': '第二表 (8) 类推扩展（未列例字）',
  // jp-1981
  'joyo-1981-base': '本表（当用漢字1,850字継承、燈→灯改定）',
  'joyo-1981-added': '本表（1981年追加95字）',
  // jp-2010
  'joyo-2010-base': '本表（1981年表から継承1,940字）',
  'joyo-2010-added': '本表（2010年追加196字）',
}

export function sectionLabel(section: string): string {
  return SECTION_LABELS[section] ?? (section || '—')
}

/** Sections whose entries alternate within one printed list, so they share a heading there. */
const INTERLEAVED_SECTIONS: Record<string, { heading: string; tag: string }> = {
  'joyo-1981-base': { heading: '本表', tag: '' },
  'joyo-1981-added': { heading: '本表', tag: '1981年追加' },
  'joyo-2010-base': { heading: '本表', tag: '' },
  'joyo-2010-added': { heading: '本表', tag: '2010年追加' },
}

/** Mark for an entry whose section has no heading of its own on the page. */
export function sectionTag(section: string): string {
  return INTERLEAVED_SECTIONS[section]?.tag ?? ''
}

/** Runs of consecutive items under one printed heading. */
export function groupBySection<T>(
  items: readonly T[],
  sectionOf: (item: T) => string,
): Array<{ heading: string; items: T[] }> {
  const groups: Array<{ heading: string; items: T[] }> = []
  for (const item of items) {
    const section = sectionOf(item)
    const heading = INTERLEAVED_SECTIONS[section]?.heading ?? sectionLabel(section)
    const last = groups.at(-1)
    if (last?.heading === heading) last.items.push(item)
    else groups.push({ heading, items: [item] })
  }
  return groups
}
