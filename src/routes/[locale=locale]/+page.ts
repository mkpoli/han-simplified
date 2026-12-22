import type { SchemeBundle } from '$lib/data/forms'
import { parseIncludeDictionaries } from '$lib/data/schemes'
import {
  parseFilter,
  parsePreset,
  parseView,
  schemesForPreset,
  type HeadsPayload,
  type SearchIndexPayload,
} from '$lib/data/table'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ url, fetch }) => {
  const preset = parsePreset(url.searchParams.get('cols'))
  const includeDictionaries = parseIncludeDictionaries(url.searchParams.get('dicts'))
  const filter = parseFilter(url.searchParams.get('filter'))
  const view = parseView(url.searchParams.get('view'))
  const q = url.searchParams.get('q') ?? ''
  const visibleCols = schemesForPreset(preset, { includeDictionaries })

  const [headsRes, searchRes, ...schemeResponses] = await Promise.all([
    fetch('/data/heads.json'),
    q.trim() ? fetch('/data/search-index.json') : Promise.resolve(null),
    ...visibleCols.map((id) => fetch(`/data/scheme-${id}.json`)),
  ])

  const heads: HeadsPayload = headsRes.ok
    ? ((await headsRes.json()) as HeadsPayload)
    : { heads: [], charToHeads: {}, formToHeads: {} }

  const initialSearchIndex: SearchIndexPayload | null =
    searchRes && searchRes.ok ? ((await searchRes.json()) as SearchIndexPayload) : null

  const bundles: Record<string, SchemeBundle> = {}
  for (let i = 0; i < visibleCols.length; i++) {
    const res = schemeResponses[i]
    if (res.ok) {
      bundles[visibleCols[i]] = (await res.json()) as SchemeBundle
    }
  }

  return {
    heads,
    bundles,
    initialSearchIndex,
    preset,
    includeDictionaries,
    filter,
    view,
    q,
  }
}
