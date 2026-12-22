import type { SchemeBundle } from '$lib/data/forms'
import {
  parseColsParam,
  parseFilter,
  parseView,
  type HeadsPayload,
  type SearchIndexPayload,
} from '$lib/data/table'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ url, fetch }) => {
  const { cols } = parseColsParam(url.searchParams.get('cols'))
  const filter = parseFilter(url.searchParams.get('filter'))
  const view = parseView(url.searchParams.get('view'))
  const q = url.searchParams.get('q') ?? ''

  const [headsRes, searchRes, ...schemeResponses] = await Promise.all([
    fetch('/data/heads.json'),
    q.trim() ? fetch('/data/search-index.json') : Promise.resolve(null),
    ...cols.map((id) => fetch(`/data/scheme-${id}.json`)),
  ])

  const heads: HeadsPayload = headsRes.ok
    ? ((await headsRes.json()) as HeadsPayload)
    : { heads: [], charToHeads: {}, formToHeads: {} }

  const initialSearchIndex: SearchIndexPayload | null =
    searchRes && searchRes.ok ? ((await searchRes.json()) as SearchIndexPayload) : null

  const bundles: Record<string, SchemeBundle> = {}
  for (let i = 0; i < cols.length; i++) {
    const res = schemeResponses[i]
    if (res.ok) {
      bundles[cols[i]] = (await res.json()) as SchemeBundle
    }
  }

  return {
    heads,
    bundles,
    initialSearchIndex,
    cols,
    filter,
    view,
    q,
  }
}
