import { error } from '@sveltejs/kit'
import {
  buildHeadAppearances,
  collectSchemeIds,
  findFormPreview,
  resolveHeadsForForm,
  type HeadProfile,
  type HeadsPayload,
} from '$lib/data/character'
import type { SchemeBundle } from '$lib/data/forms'
import { SCHEME_BY_ID } from '$lib/data/schemes'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, fetch }) => {
  const formId = params.id.trim()
  if (!formId) error(404, 'Form not found')

  const headsRes = await fetch('/data/heads.json')
  if (!headsRes.ok) error(500, 'Failed to load heads index')

  const headsPayload = (await headsRes.json()) as HeadsPayload
  const heads = resolveHeadsForForm(headsPayload, formId)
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

  const preview = findFormPreview(formId, bundles)
  const profiles: HeadProfile[] = heads.map((head) => ({
    head,
    appearances: buildHeadAppearances(head, bundles, SCHEME_BY_ID),
    links: [],
  }))

  return {
    formId,
    form: preview.form,
    rendered: preview.rendered,
    crop: preview.crop,
    profiles,
  }
}
