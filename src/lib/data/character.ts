import { pagesOfEdition, primaryEditionOf } from './books'
import { renderForm, type RenderedForm, type SchemeBundle } from './forms'
import type { EntryRow, FormRow, HeadRow, LinkRow, PageRow, SchemeRow, SightingRow } from './schema'

export interface HeadSummary {
  id: string
  form: string
  cp: string
  text: string
  ids: string
  kind: HeadRow['kind']
  schemes: string[]
}

export interface HeadsPayload {
  heads: HeadSummary[]
  charToHeads: Record<string, string[]>
  formToHeads: Record<string, string[]>
}

export interface LinksPayload {
  links: LinkRow[]
}

export interface CharacterEntryView {
  entry: EntryRow
  formRendered: RenderedForm
  bases: Array<{
    formId: string
    lang: string
    rendered: RenderedForm
  }>
  pages: Array<{
    edition: string
    page: number
  }>
  unchanged: boolean
}

export interface SchemeAppearance {
  scheme: SchemeRow
  entries: CharacterEntryView[]
}

export interface HeadProfile {
  head: HeadSummary
  appearances: SchemeAppearance[]
  links: LinkRow[]
}

/**
 * Normalize a route parameter into a lookup string.
 * Accepts either a literal character/string (e.g. "發") or a Unicode codepoint ("U+767C").
 */
export function normalizeCharParam(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const cpMatch = /^U\+([0-9A-Fa-f]{4,6})$/i.exec(trimmed)
  if (cpMatch) {
    const cp = Number.parseInt(cpMatch[1], 16)
    if (cp >= 0 && cp <= 0x10ffff) return String.fromCodePoint(cp)
  }
  return trimmed
}

/** Format the Unicode codepoint(s) of a string, e.g. "U+767C". */
export function formatCodepoints(text: string): string {
  return [...text]
    .map((ch) => {
      const cp = ch.codePointAt(0) ?? 0
      return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
    })
    .join(' ')
}

/** Resolve all HeadSummary records matching a queried character. */
export function resolveHeadsForChar(payload: HeadsPayload, query: string): HeadSummary[] {
  const ids = Object.hasOwn(payload.charToHeads, query) ? payload.charToHeads[query] : []
  if (ids.length === 0) return []
  const byId = new Map(payload.heads.map((h) => [h.id, h]))
  const out: HeadSummary[] = []
  for (const id of ids) {
    const h = byId.get(id)
    if (h) out.push(h)
  }
  return out
}

/** Resolve all HeadSummary records matching a form ID (including unencoded heads and forms). */
export function resolveHeadsForForm(payload: HeadsPayload, formId: string): HeadSummary[] {
  const trimmed = formId.trim()
  if (!trimmed) return []
  const seen = new Set<string>()
  const out: HeadSummary[] = []
  const byId = new Map(payload.heads.map((h) => [h.id, h]))

  for (const h of payload.heads) {
    if (h.form === trimmed && !seen.has(h.id)) {
      seen.add(h.id)
      out.push(h)
    }
  }

  const linked = Object.hasOwn(payload.formToHeads, trimmed) ? payload.formToHeads[trimmed] : []
  for (const id of linked) {
    if (seen.has(id)) continue
    const h = byId.get(id)
    if (h) {
      seen.add(id)
      out.push(h)
    }
  }
  return out
}

export interface FormCropPreview {
  imageKey: string
  pageWidth: number
  pageHeight: number
  sighting: SightingRow
}

/** Locate the FormRow and first available scan crop for a form ID across loaded scheme bundles. */
export function findFormPreview(
  formId: string,
  bundles: ReadonlyMap<string, SchemeBundle>,
): { form: FormRow | null; rendered: RenderedForm; crop: FormCropPreview | null } {
  let form: FormRow | null = null
  let crop: FormCropPreview | null = null

  for (const bundle of bundles.values()) {
    if (!form && Object.hasOwn(bundle.forms, formId)) {
      form = bundle.forms[formId]
    }
    if (!crop) {
      const primaryEd = primaryEditionOf(bundle.scheme)
      const pageBySeq = new Map<number, PageRow>()
      if (primaryEd) {
        for (const p of pagesOfEdition(primaryEd.id)) pageBySeq.set(p.seq, p)
      }
      for (const entry of bundle.entries) {
        const sightings = bundle.sightings[entry.id] ?? []
        let hit: SightingRow | undefined
        if (entry.form === formId) {
          hit = sightings.find((s) => s.role === 'form') ?? sightings[0]
        } else {
          const baseMatch = (bundle.bases[entry.id] ?? []).find((b) => b.form === formId)
          if (baseMatch) {
            hit =
              sightings.find((s) => s.role === 'base' && s.pos === baseMatch.pos) ??
              sightings.find((s) => s.role === 'base') ??
              sightings[0]
          }
        }
        if (!hit) continue
        const page = pageBySeq.get(hit.page)
        if (page) {
          crop = {
            imageKey: page.image_key,
            pageWidth: page.width,
            pageHeight: page.height,
            sighting: hit,
          }
          break
        }
      }
    }
    if (form && crop) break
  }

  return { form, rendered: renderForm(form ?? undefined), crop }
}

/** Collect the unique sorted scheme IDs needed to render a list of heads. */
export function collectSchemeIds(heads: readonly HeadSummary[]): string[] {
  const set = new Set<string>()
  for (const h of heads) {
    for (const sid of h.schemes) set.add(sid)
  }
  return [...set].sort()
}

/** Build chronological scheme appearances for a single head from loaded scheme bundles. */
export function buildHeadAppearances(
  head: HeadSummary,
  bundles: ReadonlyMap<string, SchemeBundle>,
  schemesById: ReadonlyMap<string, SchemeRow>,
): SchemeAppearance[] {
  const appearances: SchemeAppearance[] = []

  for (const schemeId of head.schemes) {
    const scheme = schemesById.get(schemeId)
    const bundle = bundles.get(schemeId)
    if (!scheme || !bundle) continue

    const entryIds = bundle.byHead[head.id] ?? []
    if (entryIds.length === 0) continue

    const entryById = new Map(bundle.entries.map((e) => [e.id, e]))
    const entries: CharacterEntryView[] = []

    for (const eid of entryIds) {
      const entry = entryById.get(eid)
      if (!entry) continue
      const formRendered = renderForm(bundle.forms[entry.form])
      const bases = (bundle.bases[entry.id] ?? []).map((b) => ({
        formId: b.form,
        lang: b.lang,
        rendered: renderForm(bundle.forms[b.form]),
      }))
      const sightings = bundle.sightings[entry.id] ?? []
      const seenPages = new Set<string>()
      const pages: Array<{ edition: string; page: number }> = []
      for (const s of sightings) {
        const pk = `${s.edition}#${s.page}`
        if (seenPages.has(pk)) continue
        seenPages.add(pk)
        pages.push({ edition: s.edition, page: s.page })
      }
      pages.sort((a, b) => a.page - b.page)

      entries.push({
        entry,
        formRendered,
        bases,
        pages,
        unchanged: scheme.coverage === 'inventory' && bases.length === 0,
      })
    }

    if (entries.length > 0) {
      appearances.push({ scheme, entries })
    }
  }

  appearances.sort((a, b) => a.scheme.year - b.scheme.year || a.scheme.id.localeCompare(b.scheme.id))
  return appearances
}
