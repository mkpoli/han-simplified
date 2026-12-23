import { pagesOfEdition, primaryEditionOf } from './books'
import { renderForm, type RenderedForm, type SchemeBundle } from './forms'
import type { EntryRow, PageRow, SightingRow } from './schema'
import { AVAILABLE_SCHEME_IDS, SCHEME_BY_ID } from './schemes'
import { type HeadSummary, type HeadsPayload } from './table'

export const COMPARE_FILTERS = ['complex', 'both-differ', 'differs'] as const
export type CompareFilter = (typeof COMPARE_FILTERS)[number]

export const COMPARE_ROW_HEIGHT = 48
export const COMPARE_MIN_HEIGHT = 64

export function compareClusterHeight(
  c: Pick<CompareCluster, 'leftNodes' | 'headNodes' | 'rightNodes'>,
): number {
  const maxN = Math.max(c.leftNodes.length, c.headNodes.length, c.rightNodes.length, 1)
  return Math.max(COMPARE_MIN_HEIGHT, maxN * COMPARE_ROW_HEIGHT)
}

export function compareNodeY(index: number, count: number, height: number): number {
  if (count <= 1) return height / 2
  return ((index + 0.5) / count) * height
}

export function parseCompareFilter(value: string | null): CompareFilter {
  return COMPARE_FILTERS.includes(value as CompareFilter) ? (value as CompareFilter) : 'complex'
}

export function isActiveScheme(
  id: string | undefined,
  availableIds: readonly string[] = AVAILABLE_SCHEME_IDS,
): boolean {
  return Boolean(id && availableIds.includes(id))
}

export interface CompareFormNode {
  formId: string
  rendered: RenderedForm
  unchanged: boolean
  absent: boolean
  entryId: string | null
  sighting: SightingRow | null
  page: PageRow | null
  condition: string
  footnote: string
}

export interface CompareEdge {
  fromIdx: number
  toIdx: number
  sameForm: boolean
  limited: boolean
}

export interface CompareCluster {
  id: string
  leftNodes: CompareFormNode[]
  headNodes: HeadSummary[]
  rightNodes: CompareFormNode[]
  leftEdges: CompareEdge[]
  rightEdges: CompareEdge[]
  isComplex: boolean
  isDiffers: boolean
  isBothDiffer: boolean
}

interface SideInfo {
  bundle: SchemeBundle
  isInventory: boolean
  entryById: Map<string, EntryRow>
  pageBySeq: Map<number, PageRow>
}

function indexSide(bundle: SchemeBundle): SideInfo {
  const entryById = new Map(bundle.entries.map((e) => [e.id, e]))
  const primaryEd = primaryEditionOf(bundle.scheme)
  const pageBySeq = new Map<number, PageRow>()
  if (primaryEd) {
    for (const p of pagesOfEdition(primaryEd.id)) pageBySeq.set(p.seq, p)
  }
  const scheme = SCHEME_BY_ID.get(bundle.scheme)
  return {
    bundle,
    isInventory: scheme?.coverage === 'inventory',
    entryById,
    pageBySeq,
  }
}

function makeFormNode(
  side: SideInfo,
  formId: string,
  entry: EntryRow,
): CompareFormNode {
  const rendered = renderForm(side.bundle.forms[formId])
  const bases = side.bundle.bases[entry.id] ?? []
  const unchanged = side.isInventory && bases.length === 0
  const sightings = side.bundle.sightings[entry.id] ?? []
  const sighting = sightings.find((s) => s.role === 'form') ?? null
  const page = sighting ? (side.pageBySeq.get(sighting.page) ?? null) : null
  return {
    formId,
    rendered,
    unchanged,
    absent: false,
    entryId: entry.id,
    sighting,
    page,
    condition: entry.condition,
    footnote: entry.footnote,
  }
}

function absentNode(key: string): CompareFormNode {
  return {
    formId: key,
    rendered: { text: '', isEncoded: false, ids: '' },
    unchanged: false,
    absent: true,
    entryId: null,
    sighting: null,
    page: null,
    condition: '',
    footnote: '',
  }
}

/**
 * Compute connected clusters comparing two schemes across all heads they cover.
 * Left scheme output forms -> Head characters -> Right scheme output forms.
 */
export function buildCompareClusters(
  headsPayload: HeadsPayload,
  leftBundle: SchemeBundle,
  rightBundle: SchemeBundle,
): CompareCluster[] {
  const left = indexSide(leftBundle)
  const right = indexSide(rightBundle)
  const headById = new Map(headsPayload.heads.map((h) => [h.id, h]))

  // Collect all head IDs present in either scheme
  const allHeadIds = new Set<string>()
  for (const hid of Object.keys(leftBundle.byHead)) {
    if (headById.has(hid)) allHeadIds.add(hid)
  }
  for (const hid of Object.keys(rightBundle.byHead)) {
    if (headById.has(hid)) allHeadIds.add(hid)
  }

  // Build adjacency for connected components:
  // Node keys: "H:<headId>", "L:<formId>", "R:<formId>"
  const adj = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    let sa = adj.get(a)
    if (!sa) {
      sa = new Set()
      adj.set(a, sa)
    }
    sa.add(b)
    let sb = adj.get(b)
    if (!sb) {
      sb = new Set()
      adj.set(b, sb)
    }
    sb.add(a)
  }

  const headLeftEntries = new Map<string, EntryRow[]>()
  const headRightEntries = new Map<string, EntryRow[]>()

  for (const hid of allHeadIds) {
    const hKey = `H:${hid}`
    if (!adj.has(hKey)) adj.set(hKey, new Set())

    const lEntries: EntryRow[] = []
    for (const eid of leftBundle.byHead[hid] ?? []) {
      const e = left.entryById.get(eid)
      if (!e) continue
      lEntries.push(e)
      link(hKey, `L:${e.form}`)
    }
    headLeftEntries.set(hid, lEntries)

    const rEntries: EntryRow[] = []
    for (const eid of rightBundle.byHead[hid] ?? []) {
      const e = right.entryById.get(eid)
      if (!e) continue
      rEntries.push(e)
      link(hKey, `R:${e.form}`)
    }
    headRightEntries.set(hid, rEntries)
  }

  const visited = new Set<string>()
  const clusters: CompareCluster[] = []

  for (const hid of allHeadIds) {
    const startKey = `H:${hid}`
    if (visited.has(startKey)) continue

    const queue = [startKey]
    visited.add(startKey)
    const compHeads: HeadSummary[] = []
    const compLeftIds = new Set<string>()
    const compRightIds = new Set<string>()

    while (queue.length > 0) {
      const cur = queue.shift()!
      if (cur.startsWith('H:')) {
        const h = headById.get(cur.slice(2))
        if (h) compHeads.push(h)
      } else if (cur.startsWith('L:')) {
        compLeftIds.add(cur.slice(2))
      } else if (cur.startsWith('R:')) {
        compRightIds.add(cur.slice(2))
      }
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt)
          queue.push(nxt)
        }
      }
    }

    compHeads.sort((a, b) => a.id.localeCompare(b.id))
    const headIdxById = new Map(compHeads.map((h, i) => [h.id, i]))

    const leftNodeMap = new Map<string, CompareFormNode>()
    const rightNodeMap = new Map<string, CompareFormNode>()

    const upsertNode = (
      map: Map<string, CompareFormNode>,
      side: SideInfo,
      entry: EntryRow,
    ) => {
      const existing = map.get(entry.form)
      if (!existing) {
        map.set(entry.form, makeFormNode(side, entry.form, entry))
        return
      }
      if (entry.condition && !existing.condition.includes(entry.condition)) {
        existing.condition = existing.condition
          ? `${existing.condition}、${entry.condition}`
          : entry.condition
      }
      if (entry.footnote && !existing.footnote.includes(entry.footnote)) {
        existing.footnote = existing.footnote
          ? `${existing.footnote} / ${entry.footnote}`
          : entry.footnote
      }
    }

    for (const h of compHeads) {
      for (const e of headLeftEntries.get(h.id) ?? []) {
        upsertNode(leftNodeMap, left, e)
      }
      for (const e of headRightEntries.get(h.id) ?? []) {
        upsertNode(rightNodeMap, right, e)
      }
    }

    const leftNodes = [...leftNodeMap.values()].sort((a, b) => a.formId.localeCompare(b.formId))
    const rightNodes = [...rightNodeMap.values()].sort((a, b) => a.formId.localeCompare(b.formId))

    // Add explicit "not listed" placeholder if an entire side omits a head
    const leftIdxByForm = new Map(leftNodes.map((n, i) => [n.formId, i]))
    const rightIdxByForm = new Map(rightNodes.map((n, i) => [n.formId, i]))

    const leftEdges: CompareEdge[] = []
    const rightEdges: CompareEdge[] = []
    const seenLeftEdge = new Set<string>()
    const seenRightEdge = new Set<string>()

    let leftAbsentIdx = -1
    let rightAbsentIdx = -1

    for (const h of compHeads) {
      const hi = headIdxById.get(h.id)!
      const lEntries = headLeftEntries.get(h.id) ?? []
      if (lEntries.length === 0) {
        if (leftAbsentIdx < 0) {
          leftAbsentIdx = leftNodes.length
          leftNodes.push(absentNode(`absent-l-${h.id}`))
        }
        leftEdges.push({ fromIdx: leftAbsentIdx, toIdx: hi, sameForm: false, limited: false })
      } else {
        for (const e of lEntries) {
          const li = leftIdxByForm.get(e.form)!
          const ek = `${li}->${hi}`
          if (seenLeftEdge.has(ek)) continue
          seenLeftEdge.add(ek)
          leftEdges.push({
            fromIdx: li,
            toIdx: hi,
            sameForm: e.form === h.form,
            limited: Boolean(e.condition),
          })
        }
      }

      const rEntries = headRightEntries.get(h.id) ?? []
      if (rEntries.length === 0) {
        if (rightAbsentIdx < 0) {
          rightAbsentIdx = rightNodes.length
          rightNodes.push(absentNode(`absent-r-${h.id}`))
        }
        rightEdges.push({ fromIdx: hi, toIdx: rightAbsentIdx, sameForm: false, limited: false })
      } else {
        for (const e of rEntries) {
          const ri = rightIdxByForm.get(e.form)!
          const ek = `${hi}->${ri}`
          if (seenRightEdge.has(ek)) continue
          seenRightEdge.add(ek)
          rightEdges.push({
            fromIdx: hi,
            toIdx: ri,
            sameForm: e.form === h.form,
            limited: Boolean(e.condition),
          })
        }
      }
    }

    const realLeft = leftNodes.filter((n) => !n.absent)
    const realRight = rightNodes.filter((n) => !n.absent)
    const isComplex = compHeads.length > 1 || realLeft.length > 1 || realRight.length > 1

    const leftSet = new Set(realLeft.map((n) => n.formId))
    const rightSet = new Set(realRight.map((n) => n.formId))
    const sameSets =
      leftSet.size === rightSet.size && [...leftSet].every((fid) => rightSet.has(fid))
    const isDiffers = !sameSets
    const isBothDiffer = realLeft.length > 0 && realRight.length > 0 && !sameSets

    clusters.push({
      id: compHeads[0]?.id ?? startKey,
      leftNodes,
      headNodes: compHeads,
      rightNodes,
      leftEdges,
      rightEdges,
      isComplex,
      isDiffers,
      isBothDiffer,
    })
  }

  // Sort most interesting clusters first: both sides present & complex, then size desc, then ID
  clusters.sort((a, b) => {
    const aBoth = a.isBothDiffer ? 1 : 0
    const bBoth = b.isBothDiffer ? 1 : 0
    if (aBoth !== bBoth) return bBoth - aBoth
    const aSize = a.headNodes.length + a.leftNodes.length + a.rightNodes.length
    const bSize = b.headNodes.length + b.leftNodes.length + b.rightNodes.length
    if (aSize !== bSize) return bSize - aSize
    return a.id.localeCompare(b.id)
  })

  return clusters
}

export function filterCompareClusters(
  clusters: readonly CompareCluster[],
  filter: CompareFilter,
  query: string,
): CompareCluster[] {
  const q = query.trim()
  return clusters.filter((c) => {
    if (filter === 'complex' && !c.isComplex) return false
    if (filter === 'both-differ' && !c.isBothDiffer) return false
    if (filter === 'differs' && !c.isDiffers) return false
    if (!q) return true
    for (const h of c.headNodes) {
      if (h.text.includes(q) || h.ids.includes(q) || h.id.includes(q)) return true
    }
    for (const n of c.leftNodes) {
      if (n.rendered.text.includes(q) || n.rendered.ids.includes(q)) return true
    }
    for (const n of c.rightNodes) {
      if (n.rendered.text.includes(q) || n.rendered.ids.includes(q)) return true
    }
    return false
  })
}
