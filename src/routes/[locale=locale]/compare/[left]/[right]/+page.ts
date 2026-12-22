import { error } from '@sveltejs/kit'
import { isActiveScheme, parseCompareFilter } from '$lib/data/compare'
import type { SchemeBundle } from '$lib/data/forms'
import { isDictionaryScheme, parseIncludeDictionaries, SCHEME_BY_ID } from '$lib/data/schemes'
import { parseView, type HeadsPayload } from '$lib/data/table'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, url, fetch }) => {
  if (!isActiveScheme(params.left) || !isActiveScheme(params.right)) {
    error(404, 'Scheme not found')
  }

  const [headsRes, leftRes, rightRes] = await Promise.all([
    fetch('/data/heads.json'),
    fetch(`/data/scheme-${params.left}.json`),
    fetch(`/data/scheme-${params.right}.json`),
  ])
  if (!headsRes.ok || !leftRes.ok || !rightRes.ok) {
    error(500, 'Failed to load scheme comparison data')
  }

  const leftScheme = SCHEME_BY_ID.get(params.left)
  const rightScheme = SCHEME_BY_ID.get(params.right)
  const includesDictPair = Boolean(
    (leftScheme && isDictionaryScheme(leftScheme)) ||
      (rightScheme && isDictionaryScheme(rightScheme)),
  )

  return {
    leftId: params.left,
    rightId: params.right,
    heads: (await headsRes.json()) as HeadsPayload,
    leftBundle: (await leftRes.json()) as SchemeBundle,
    rightBundle: (await rightRes.json()) as SchemeBundle,
    filter: parseCompareFilter(url.searchParams.get('filter')),
    view: parseView(url.searchParams.get('view') ?? 'type'),
    q: url.searchParams.get('q') ?? '',
    includeDictionaries:
      includesDictPair || parseIncludeDictionaries(url.searchParams.get('dicts')),
  }
}
