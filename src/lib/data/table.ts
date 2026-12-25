import { primaryEditionOf, pagesOfEdition } from './books'
import { renderForm, type RenderedForm, type SchemeBundle } from './forms'
import type { Drawing, EntryRow, FormRow, HeadRow, PageRow, SightingRow } from './schema'
import { AVAILABLE_SCHEME_IDS, SCHEME_BY_ID } from './schemes'

export interface HeadSummary {
  id: string
  form: string
  cp: string
  text: string
  ids: string
  drawing?: Drawing
  kind: HeadRow['kind']
  schemes: string[]
}

export interface HeadsPayload {
  heads: HeadSummary[]
  charToHeads: Record<string, string[]>
  formToHeads: Record<string, string[]>
}

export interface SearchIndexPayload {
  v: number
  /** char -> [ids, mandarin, ja_on, ja_kun, cantonese, korean, vietnamese] */
  chars: Record<string, string[]>
}

export const ACTIVE_SCHEME_IDS = [
  'cn-1934',
  'cn-1935',
  'cn-1956',
  'cn-1964',
  'cn-1977',
  'jp-1949',
  'jp-1956',
] as const

export const COLUMN_PRESETS = ['all', 'cn', 'jp', 'cn-jp', 'drafts'] as const
export type ColumnPreset = (typeof COLUMN_PRESETS)[number]

export const TABLE_FILTERS = ['all', 'differs', 'merged', 'split', 'unencoded', 'cn-jp'] as const
export type TableFilter = (typeof TABLE_FILTERS)[number]

export const VIEW_MODES = ['photo', 'type', 'both'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

export function schemesForPreset(preset: ColumnPreset): string[] {
  switch (preset) {
    case 'cn':
      return ['cn-1934', 'cn-1935', 'cn-1956', 'cn-1964', 'cn-1977']
    case 'jp':
      return ['jp-1949', 'jp-1956', 'jp-1981', 'jp-2010']
    case 'drafts':
      return ['cn-1935', 'cn-1955-draft', 'cn-1977']
    case 'cn-jp':
    case 'all':
    default:
      return [...ACTIVE_SCHEME_IDS]
  }
}

function sameIdList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function detectPreset(cols: readonly string[]): ColumnPreset | 'custom' {
  for (const preset of COLUMN_PRESETS) {
    if (preset === 'cn-jp') continue
    if (sameIdList(cols, schemesForPreset(preset))) return preset
  }
  return 'custom'
}

export function parseColsParam(
  value: string | null,
  availableIds: readonly string[] = AVAILABLE_SCHEME_IDS,
): { preset: ColumnPreset | 'custom'; cols: string[] } {
  if (!value) {
    return { preset: 'all', cols: schemesForPreset('all') }
  }
  if (COLUMN_PRESETS.includes(value as ColumnPreset)) {
    const preset = value as ColumnPreset
    return { preset, cols: schemesForPreset(preset) }
  }
  const allowed = new Set(availableIds)
  const seen = new Set<string>()
  const cols: string[] = []
  for (const raw of value.split(',')) {
    const id = raw.trim()
    if (!id || !allowed.has(id) || seen.has(id)) continue
    seen.add(id)
    cols.push(id)
  }
  if (cols.length === 0) {
    return { preset: 'all', cols: schemesForPreset('all') }
  }
  return { preset: detectPreset(cols), cols }
}

export function serializeColsParam(cols: readonly string[]): string | null {
  const preset = detectPreset(cols)
  if (preset === 'all') return null
  if (preset !== 'custom') return preset
  return cols.join(',')
}

export function parsePreset(value: string | null): ColumnPreset {
  return COLUMN_PRESETS.includes(value as ColumnPreset) ? (value as ColumnPreset) : 'all'
}

export function parseFilter(value: string | null): TableFilter {
  return TABLE_FILTERS.includes(value as TableFilter) ? (value as TableFilter) : 'all'
}

export function parseView(value: string | null): ViewMode {
  return VIEW_MODES.includes(value as ViewMode) ? (value as ViewMode) : 'both'
}

export interface CellItem {
  entry: EntryRow
  form: FormRow | undefined
  rendered: RenderedForm
  sighting: SightingRow | null
  page: PageRow | null
  hasFormPhoto: boolean
}

export interface ResolvedCell {
  state: 'not-listed' | 'unchanged' | 'forms'
  items: CellItem[]
}

export interface SchemeIndex {
  schemeId: string
  bundle: SchemeBundle
  entryById: Map<string, EntryRow>
  pageBySeq: Map<number, PageRow>
  /** Form IDs that serve 2+ distinct heads in this scheme (merges). */
  mergedForms: Set<string>
}

export function indexSchemeBundle(bundle: SchemeBundle): SchemeIndex {
  const entryById = new Map(bundle.entries.map((e) => [e.id, e]))
  const primaryEd = primaryEditionOf(bundle.scheme)
  const pageBySeq = new Map<number, PageRow>()
  if (primaryEd) {
    for (const p of pagesOfEdition(primaryEd.id)) pageBySeq.set(p.seq, p)
  }

  // Count how many distinct heads map to each output form in this scheme
  const formHeads = new Map<string, Set<string>>()
  for (const [headId, entryIds] of Object.entries(bundle.byHead)) {
    for (const eid of entryIds) {
      const e = entryById.get(eid)
      if (!e) continue
      let set = formHeads.get(e.form)
      if (!set) {
        set = new Set()
        formHeads.set(e.form, set)
      }
      set.add(headId)
    }
  }
  const mergedForms = new Set<string>()
  for (const [fid, set] of formHeads) {
    if (set.size > 1) mergedForms.add(fid)
  }

  return {
    schemeId: bundle.scheme,
    bundle,
    entryById,
    pageBySeq,
    mergedForms,
  }
}

export function resolveCell(head: HeadSummary, index: SchemeIndex | undefined): ResolvedCell {
  if (!index) return { state: 'not-listed', items: [] }
  const entryIds = index.bundle.byHead[head.id]
  if (!entryIds || entryIds.length === 0) return { state: 'not-listed', items: [] }

  const scheme = SCHEME_BY_ID.get(index.schemeId)
  const isInventory = scheme?.coverage === 'inventory'

  const items: CellItem[] = []
  let allUnchanged = isInventory

  for (const eid of entryIds) {
    const entry = index.entryById.get(eid)
    if (!entry) continue
    const form = index.bundle.forms[entry.form]
    const rendered = renderForm(form)
    const sightings = index.bundle.sightings[eid] ?? []
    const formSighting = sightings.find((s) => s.role === 'form') ?? null
    const anySighting = formSighting ?? sightings[0] ?? null
    const page = anySighting ? (index.pageBySeq.get(anySighting.page) ?? null) : null
    const bases = index.bundle.bases[eid] ?? []

    if (!isInventory || bases.length > 0 || entry.form !== head.form) {
      allUnchanged = false
    }

    items.push({
      entry,
      form,
      rendered,
      sighting: anySighting,
      page,
      hasFormPhoto: Boolean(formSighting && page),
    })
  }

  if (items.length === 0) return { state: 'not-listed', items: [] }
  if (allUnchanged) return { state: 'unchanged', items }
  return { state: 'forms', items }
}

/** Strip tone diacritics & lowercase for reading search ("cáng" -> "cang"). */
export function normalizeReading(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function cellFormKeys(head: HeadSummary, index: SchemeIndex | undefined): string[] {
  if (!index) return []
  const entryIds = index.bundle.byHead[head.id]
  if (!entryIds || entryIds.length === 0) return []
  const keys = new Set<string>()
  for (const eid of entryIds) {
    const e = index.entryById.get(eid)
    if (e) keys.add(e.form)
  }
  return [...keys].sort()
}

export function matchesTableFilter(
  head: HeadSummary,
  visibleCols: string[],
  indexes: ReadonlyMap<string, SchemeIndex>,
  filter: TableFilter,
): boolean {
  // Must appear in at least one visible scheme
  let listedInAny = false
  for (const col of visibleCols) {
    const idx = indexes.get(col)
    if (idx && (idx.bundle.byHead[head.id]?.length ?? 0) > 0) {
      listedInAny = true
      break
    }
  }
  if (!listedInAny) return false
  if (filter === 'all') return true

  if (filter === 'differs') {
    const sigs = new Set<string>()
    for (const col of visibleCols) {
      const keys = cellFormKeys(head, indexes.get(col))
      if (keys.length > 0) sigs.add(keys.join(','))
    }
    return sigs.size > 1
  }

  if (filter === 'merged') {
    for (const col of visibleCols) {
      const idx = indexes.get(col)
      if (!idx) continue
      for (const eid of idx.bundle.byHead[head.id] ?? []) {
        const e = idx.entryById.get(eid)
        if (e && idx.mergedForms.has(e.form)) return true
      }
    }
    return false
  }

  if (filter === 'split') {
    for (const col of visibleCols) {
      const idx = indexes.get(col)
      if (!idx) continue
      const eids = idx.bundle.byHead[head.id] ?? []
      if (eids.length > 1) {
        const forms = new Set(eids.map((id) => idx.entryById.get(id)?.form).filter(Boolean))
        if (forms.size > 1) return true
      }
    }
    return false
  }

  if (filter === 'unencoded') {
    for (const col of visibleCols) {
      const idx = indexes.get(col)
      if (!idx) continue
      for (const eid of idx.bundle.byHead[head.id] ?? []) {
        const e = idx.entryById.get(eid)
        if (e && !idx.bundle.forms[e.form]?.codepoint) return true
      }
    }
    return false
  }

  if (filter === 'cn-jp') {
    const cnForms = new Set<string>()
    const jpForms = new Set<string>()
    for (const col of visibleCols) {
      const scheme = SCHEME_BY_ID.get(col)
      const keys = cellFormKeys(head, indexes.get(col))
      if (keys.length === 0) continue
      if (scheme?.country === 'cn') for (const k of keys) cnForms.add(k)
      if (scheme?.country === 'jp') for (const k of keys) jpForms.add(k)
    }
    if (cnForms.size === 0 || jpForms.size === 0) return false
    // Differs if sets are not identical
    if (cnForms.size !== jpForms.size) return true
    for (const k of cnForms) {
      if (!jpForms.has(k)) return true
    }
    return false
  }

  return true
}

export function matchesSearchQuery(
  head: HeadSummary,
  visibleCols: string[],
  indexes: ReadonlyMap<string, SchemeIndex>,
  rawQuery: string,
  searchIndex: SearchIndexPayload | null,
): boolean {
  const q = rawQuery.trim()
  if (!q) return true
  const qNorm = normalizeReading(q)

  // Direct match on head text, IDS, or form ID
  if (head.text.includes(q) || head.ids.includes(q) || head.id.toLowerCase().includes(qNorm)) {
    return true
  }

  // Match against any printed base or simplified form text/IDS in visible columns
  const candidateChars = new Set<string>([...head.text])
  for (const col of visibleCols) {
    const idx = indexes.get(col)
    if (!idx) continue
    for (const eid of idx.bundle.byHead[head.id] ?? []) {
      for (const b of idx.bundle.bases[eid] ?? []) {
        const bf = idx.bundle.forms[b.form]
        if (!bf) continue
        const br = renderForm(bf)
        if (br.text.includes(q) || br.ids.includes(q)) return true
        for (const ch of br.text) candidateChars.add(ch)
      }
      const e = idx.entryById.get(eid)
      if (!e) continue
      const f = idx.bundle.forms[e.form]
      if (!f) continue
      const r = renderForm(f)
      if (r.text.includes(q) || r.ids.includes(q)) return true
      for (const ch of r.text) candidateChars.add(ch)
    }
  }

  if (!searchIndex) return false

  // Match against BabelStone IDS and Unihan readings in lazy search index
  for (const ch of candidateChars) {
    const meta = searchIndex.chars[ch]
    if (!meta) continue
    // meta = [ids, mandarin, ja_on, ja_kun, cantonese, korean, vietnamese]
    if (meta[0] && meta[0].includes(q)) return true
    // Multi-part IDS component match: e.g. "艹上" matches "⿱艹上" when every query char is in meta[0]
    if (meta[0] && q.length >= 2 && [...q].every((qc) => meta[0].includes(qc))) return true
    for (let i = 1; i < meta.length; i++) {
      if (meta[i] && normalizeReading(meta[i]).includes(qNorm)) return true
    }
  }
  return false
}
