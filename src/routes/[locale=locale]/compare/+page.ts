import { error } from '@sveltejs/kit'
import { parseCompareFilter } from '$lib/data/compare'
import type { SchemeBundle } from '$lib/data/forms'
import { parseIncludeDictionaries } from '$lib/data/schemes'
import { parseView, type HeadsPayload } from '$lib/data/table'
import type { PageLoad } from './$types'

const DEFAULT_LEFT = 'cn-1964'
const DEFAULT_RIGHT = 'jp-1949'

export const load: PageLoad = async ({ url, fetch }) => {
  const [headsRes, leftRes, rightRes] = await Promise.all([
    fetch('/data/heads.json'),
    fetch(`/data/scheme-${DEFAULT_LEFT}.json`),
    fetch(`/data/scheme-${DEFAULT_RIGHT}.json`),
  ])
  if (!headsRes.ok || !leftRes.ok || !rightRes.ok) {
    error(500, 'Failed to load scheme comparison data')
  }

  return {
    leftId: DEFAULT_LEFT,
    rightId: DEFAULT_RIGHT,
    heads: (await headsRes.json()) as HeadsPayload,
    leftBundle: (await leftRes.json()) as SchemeBundle,
    rightBundle: (await rightRes.json()) as SchemeBundle,
    filter: parseCompareFilter(url.searchParams.get('filter')),
    view: parseView(url.searchParams.get('view') ?? 'type'),
    q: url.searchParams.get('q') ?? '',
    includeDictionaries: parseIncludeDictionaries(url.searchParams.get('dicts')),
  }
}
