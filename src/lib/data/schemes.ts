import rawSchemes from '$lib/generated/schemes.json'
import {
  COUNTRIES,
  SCHEME_STATES,
  type Country,
  type SchemeKind,
  type SchemeRow,
  type SchemeState,
} from './schema'

export const SCHEMES: readonly SchemeRow[] = rawSchemes as SchemeRow[]

export const SCHEME_BY_ID: ReadonlyMap<string, SchemeRow> = new Map(
  SCHEMES.map((scheme) => [scheme.id, scheme]),
)

export function isDictionaryScheme(scheme: Pick<SchemeRow, 'kind'>): boolean {
  return scheme.kind === 'dictionary'
}

/** Schemes with transcribed or checked data bundles, ordered by country then year. */
export const AVAILABLE_SCHEMES: readonly SchemeRow[] = SCHEMES.filter(
  (s) => s.state !== 'listed',
).sort((a, b) => {
  const ca = COUNTRIES.indexOf(a.country)
  const cb = COUNTRIES.indexOf(b.country)
  if (ca !== cb) return ca - cb
  if (a.year !== b.year) return a.year - b.year
  return a.id.localeCompare(b.id)
})

export const AVAILABLE_SCHEME_IDS: readonly string[] = AVAILABLE_SCHEMES.map((s) => s.id)

export function kindBadgeClass(kind: SchemeKind): string {
  if (kind === 'withdrawn') return 'ga-badge ga-badge--wrong'
  if (kind === 'adopted') return 'ga-badge ga-badge--live'
  if (kind === 'dictionary') return 'ga-badge ga-badge--dictionary'
  return 'ga-badge'
}

export const REPLACED_BY: ReadonlyMap<string, readonly SchemeRow[]> = (() => {
  const map = new Map<string, SchemeRow[]>()
  for (const scheme of SCHEMES) {
    for (const target of scheme.replaces) {
      const list = map.get(target) ?? []
      list.push(scheme)
      map.set(target, list)
    }
  }
  return map
})()

export function isCountry(value: string | null | undefined): value is Country {
  return (COUNTRIES as readonly string[]).includes(value ?? '')
}

export function isSchemeState(value: string | null | undefined): value is SchemeState {
  return (SCHEME_STATES as readonly string[]).includes(value ?? '')
}

export function filterSchemes(
  schemes: readonly SchemeRow[],
  options: { country?: Country | null; state?: SchemeState | null },
): SchemeRow[] {
  return schemes.filter((s) => {
    if (options.country && s.country !== options.country) return false
    if (options.state && s.state !== options.state) return false
    return true
  })
}

export function groupSchemesByCountry(
  schemes: readonly SchemeRow[],
): Array<{ country: Country; schemes: SchemeRow[] }> {
  const groups: Array<{ country: Country; schemes: SchemeRow[] }> = []
  for (const country of COUNTRIES) {
    const items = schemes.filter((s) => s.country === country)
    if (items.length > 0) {
      groups.push({ country, schemes: items })
    }
  }
  return groups
}
