#!/usr/bin/env bun
/**
 * Build static/data/search-index.json: IDS and readings for every encoded character in data/forms.tsv.
 *
 *   bun scripts/build-search-index.ts <Unihan_Readings.txt> <ids-corpus.json.gz>
 *
 * Readings: Unihan (https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip).
 * IDS: the public-domain BabelStone rows of the ids-input corpus (data/ids-corpus.json.gz).
 */
import { join, resolve } from 'node:path'
import { codepointToText } from '../src/lib/data/forms'
import type { SearchIndexPayload } from '../src/lib/data/table'
import { validateDataDir } from '../src/lib/data/validate'

const ROOT = resolve(import.meta.dir, '..')
const READING_FIELDS = [
  'kMandarin',
  'kJapaneseOn',
  'kJapaneseKun',
  'kCantonese',
  'kKorean',
  'kVietnamese',
] as const

interface IdsCorpus {
  provenance: { source: string }[]
  descriptions: { columns: string[]; rows: unknown[][] }
}

const [readingsPath, corpusPath] = process.argv.slice(2)
if (!readingsPath || !corpusPath) {
  console.error('Usage: bun scripts/build-search-index.ts <Unihan_Readings.txt> <ids-corpus.json.gz>')
  process.exit(1)
}

const readings = new Map<string, string>()
for (const line of (await Bun.file(readingsPath).text()).split('\n')) {
  if (!line.startsWith('U+')) continue
  const [cp, field, value] = line.trimEnd().split('\t')
  readings.set(`${codepointToText(cp)}\t${field}`, value)
}

const corpus = JSON.parse(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(corpusPath).bytes())),
) as IdsCorpus
const babelstone = corpus.provenance.findIndex((p) => p.source === 'babelstone')
const col = (name: string) => corpus.descriptions.columns.indexOf(name)
const [subjectCol, textCol, provCol] = [col('subject'), col('text'), col('prov')]
const ids = new Map<string, Set<string>>()
for (const row of corpus.descriptions.rows) {
  const m = /^ucs:([0-9A-Fa-f]+)$/.exec(String(row[subjectCol]))
  if (!m || !(row[provCol] as number[]).includes(babelstone)) continue
  const ch = String.fromCodePoint(Number.parseInt(m[1], 16))
  const text = String(row[textCol])
  if (text === ch || text === '？') continue
  const alternatives = ids.get(ch) ?? new Set<string>()
  alternatives.add(text)
  ids.set(ch, alternatives)
}

const { dataset, errors } = validateDataDir(join(ROOT, 'data'))
if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exit(1)
}

const wanted = new Set(dataset.forms.flatMap((f) => [...codepointToText(f.codepoint)]))
const chars: SearchIndexPayload['chars'] = {}
for (const ch of [...wanted].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!)) {
  // A compatibility ideograph borrows from its unified character.
  const base = ch.normalize('NFC')
  const read = (field: string) =>
    readings.get(`${ch}\t${field}`) ?? readings.get(`${base}\t${field}`) ?? ''
  chars[ch] = [[...(ids.get(ch) ?? ids.get(base) ?? [])].join(' '), ...READING_FIELDS.map(read)]
}

const payload: SearchIndexPayload = { v: 1, chars }
await Bun.write(join(ROOT, 'static', 'data', 'search-index.json'), JSON.stringify(payload))
console.log(`Indexed ${wanted.size} characters`)
