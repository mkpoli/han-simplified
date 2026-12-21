import { error } from '@sveltejs/kit'
import {
  buildHeadAppearances,
  collectSchemeIds,
  formatCodepoints,
  normalizeCharParam,
  resolveHeadsForChar,
  type HeadProfile,
  type HeadsPayload,
  type LinksPayload,
} from '$lib/data/character'
import type { SchemeBundle } from '$lib/data/forms'
import type { LinkRow } from '$lib/data/schema'
import { SCHEME_BY_ID } from '$lib/data/schemes'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, fetch }) => {
  const query = normalizeCharParam(params.char)
  if (!query) error(404, 'Character not found')

  const [headsRes, linksRes] = await Promise.all([
    fetch('/data/heads.json'),
    fetch('/data/links.json'),
  ])
  if (!headsRes.ok) error(500, 'Failed to load heads index')

  const headsPayload = (await headsRes.json()) as HeadsPayload
  const linksPayload = linksRes.ok ? ((await linksRes.json()) as LinksPayload) : { links: [] }

  const heads = resolveHeadsForChar(headsPayload, query)
  const schemeIds = collectSchemeIds(heads)

  const bundles = new Map<string, SchemeBundle>()
  await Promise.all(
    schemeIds.map(async (sid) => {
      const res = await fetch(`/data/scheme-${sid}.json`)
      if (res.ok) {
        bundles.set(sid, (await res.json()) as SchemeBundle)
      }
    }),
  )

  const linksByHead = new Map<string, LinkRow[]>()
  for (const link of linksPayload.links) {
    const list = linksByHead.get(link.head) ?? []
    list.push(link)
    linksByHead.set(link.head, list)
  }

  const profiles: HeadProfile[] = heads.map((head) => ({
    head,
    appearances: buildHeadAppearances(head, bundles, SCHEME_BY_ID),
    links: linksByHead.get(head.id) ?? [],
  }))

  return {
    query,
    codepoints: formatCodepoints(query),
    profiles,
  }
}
