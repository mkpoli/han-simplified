import type { Dataset, EntryRow, LinkRow } from './schema'

/** Resolve an entry to the head rows it belongs on, through sourced links. */
export function createHeadResolver(
  dataset: Pick<Dataset, 'schemes' | 'heads' | 'links' | 'entries' | 'entry_bases'>,
): (entry: Pick<EntryRow, 'id' | 'scheme' | 'form'>) => string[] {
  const schemeById = new Map(dataset.schemes.map((s) => [s.id, s]))
  const headByForm = new Map(dataset.heads.map((h) => [h.form, h.id]))
  const linksByForm = new Map<string, LinkRow[]>()
  for (const l of dataset.links) {
    const list = linksByForm.get(l.form) ?? []
    list.push(l)
    linksByForm.set(l.form, list)
  }
  const schemeByEntry = new Map(dataset.entries.map((e) => [e.id, e.scheme]))
  const listedHeads = new Set<string>()
  for (const b of dataset.entry_bases) {
    const head = headByForm.get(b.form)
    if (head) listedHeads.add(`${schemeByEntry.get(b.entry)}#${head}`)
  }
  const basesByEntry = new Map<string, { pos: number; form: string }[]>()
  for (const b of dataset.entry_bases) {
    const list = basesByEntry.get(b.entry) ?? []
    list.push(b)
    basesByEntry.set(b.entry, list)
  }
  for (const list of basesByEntry.values()) list.sort((a, b) => a.pos - b.pos)

  /** Heads that earlier adopted tables of the same country reduce to this form. */
  function earlierOfficialHeads(formId: string, schemeId: string): string[] {
    const scheme = schemeById.get(schemeId)
    if (!scheme) return []
    return (linksByForm.get(formId) ?? [])
      .filter((l) => {
        const source = schemeById.get(l.source)
        return (
          l.relation === 'simplification' &&
          source?.kind === 'adopted' &&
          source.country === scheme.country &&
          source.year < scheme.year
        )
      })
      .map((l) => l.head)
  }

  /** Heads a reference work outside the schemes gives as the regular form. */
  function referenceHeads(formId: string): string[] {
    return (linksByForm.get(formId) ?? [])
      .filter((l) => l.relation === 'variant' && !schemeById.has(l.source))
      .map((l) => l.head)
  }

  /** The pairs of a draft carry only its own entries. */
  function usableLinks(formId: string, schemeId: string): LinkRow[] {
    return (linksByForm.get(formId) ?? []).filter(
      (l) => l.source === schemeId || schemeById.get(l.source)?.kind !== 'draft',
    )
  }

  /** A merge made in one country never carries another country's entry with it. */
  function linkedHeads(formId: string, schemeId: string): string[] {
    const country = schemeById.get(schemeId)?.country
    return usableLinks(formId, schemeId)
      .filter((l) => {
        const source = schemeById.get(l.source)?.country
        return l.relation !== 'merge' || !source || !country || source === country
      })
      .map((l) => l.head)
  }

  return (entry) => {
    const bases = basesByEntry.get(entry.id)
    const heads = new Set<string>()
    if (bases) {
      // A base with its own row also stays on the rows an earlier official table
      // or a reference work reduces to it: cn-1977 惧 belongs to 懼 as well as 惧, and
      // 潜 to 潛 as well as 潜. A row the scheme lists
      // itself is left alone: cn-1964 has its own 鬚, so its 須 stays off that row.
      for (const b of bases) {
        const own = headByForm.get(b.form)
        const found = own
          ? [
              own,
              ...[...earlierOfficialHeads(b.form, entry.scheme), ...referenceHeads(b.form)].filter(
                (h) => !listedHeads.has(`${entry.scheme}#${h}`),
              ),
            ]
          : linkedHeads(b.form, entry.scheme)
        for (const h of found) heads.add(h)
      }
    } else if (schemeById.get(entry.scheme)?.coverage === 'inventory') {
      // Printed without a base. An earlier official table decides first, so
      // jp-2010 飲 shares the row 飮 with jp-1949 and 内 never lands on 肉.
      const earlier = earlierOfficialHeads(entry.form, entry.scheme)
      const own = headByForm.get(entry.form)
      const found = earlier.length
        ? earlier
        : own
          ? [own]
          : usableLinks(entry.form, entry.scheme).map((l) => l.head)
      for (const h of found) heads.add(h)
    }
    return [...heads]
  }
}
