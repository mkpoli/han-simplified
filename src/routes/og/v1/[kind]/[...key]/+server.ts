// Dynamic 1200x630 Open Graph PNG endpoints (`/og/v1/...`), cached 24h at the Cloudflare edge.
import type { RequestHandler } from './$types'
import { editionsOfScheme, pagesOfEdition } from '$lib/data/books'
import {
  buildHeadAppearances,
  collectSchemeIds,
  formatCodepoints,
  normalizeCharParam,
  resolveHeadsForChar,
  type HeadsPayload,
} from '$lib/data/character'
import { renderForm, type SchemeBundle } from '$lib/data/forms'
import { SCHEME_BY_ID, SCHEMES } from '$lib/data/schemes'
import { isLocale, translate, type Locale } from '$lib/i18n'
import { renderOgPng, webpToPngDataUri, type OgCardSpec, type OgGlyphTile } from '$lib/og/renderer'

const OG_CACHE_SECONDS = 86400
const NOT_FOUND_SECONDS = 300

const ICONIC_PAIRS: OgGlyphTile[] = [
  { top: '國 →', glyph: '国', meta: '1956 · 漢字簡化方案' },
  { top: '學 →', glyph: '学', meta: '1935 · 第一批簡體字表' },
  { top: '體 →', glyph: '体', meta: '1946 · 当用漢字' },
  { top: '書 →', glyph: '书', meta: '1956 · 漢字簡化方案' },
  { top: '漢 →', glyph: '汉', meta: '1964 · 簡化字總表', featured: true },
  { top: '龍 →', glyph: '龙', meta: '1956 · 漢字簡化方案' },
  { top: '藝 →', glyph: '艺', meta: '1956 · 漢字簡化方案' },
  { top: '廣 →', glyph: '广', meta: '1956 · 漢字簡化方案' },
  { top: '萬 →', glyph: '万', meta: '1935 · 第一批簡體字表' },
]

function pngResponse(png: Uint8Array, method: string): Response {
  return new Response(method === 'HEAD' ? null : (png as BodyInit), {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'content-length': String(png.byteLength),
      'cache-control': `public, max-age=${OG_CACHE_SECONDS}, s-maxage=${OG_CACHE_SECONDS}`,
      'x-content-type-options': 'nosniff',
    },
  })
}

const notFound = () =>
  new Response('Not found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': `public, max-age=${NOT_FOUND_SECONDS}`,
    },
  })

async function buildCharSpec(
  charParam: string,
  locale: Locale,
  fetcher: typeof fetch,
): Promise<OgCardSpec | null> {
  const query = normalizeCharParam(charParam)
  if (!query) return null
  const headsRes = await fetcher('/data/heads.json')
  if (!headsRes.ok) return null
  const headsPayload = (await headsRes.json()) as HeadsPayload
  const heads = resolveHeadsForChar(headsPayload, query)
  const schemeIds = collectSchemeIds(heads).slice(0, 12)

  const bundles = new Map<string, SchemeBundle>()
  await Promise.all(
    schemeIds.map(async (sid) => {
      const r = await fetcher(`/data/scheme-${sid}.json`)
      if (r.ok) bundles.set(sid, (await r.json()) as SchemeBundle)
    }),
  )

  const tiles: OgGlyphTile[] = []
  const seenKey = new Set<string>()
  for (const head of heads) {
    const apps = buildHeadAppearances(head, bundles, SCHEME_BY_ID)
    for (const app of apps) {
      for (const entryView of app.entries) {
        if (tiles.length >= 9) break
        const rendered = entryView.formRendered.text || entryView.formRendered.ids || ''
        if (!rendered) continue
        const dedupe = `${app.scheme.id}:${rendered}`
        if (seenKey.has(dedupe)) continue
        seenKey.add(dedupe)
        const baseText = head.text || head.ids || query
        tiles.push({
          top: baseText !== rendered ? `${baseText} →` : String(app.scheme.year),
          glyph: rendered,
          meta: `${app.scheme.year} · ${app.scheme.title}`,
          featured: tiles.length === 0,
        })
      }
    }
  }

  const cp = formatCodepoints(query)
  const site = translate(locale, 'app.name')
  return {
    lang: locale,
    site,
    eyebrow: `hans.glyphatlas.org/${locale}/char/${query}`,
    title: `${query} (${cp})`,
    subtitle: translate(locale, 'app.description'),
    badges: [cp, tiles.length > 0 ? `${tiles.length} schemes` : 'Character'],
    layout: 'glyph-grid',
    tiles: tiles.length > 0 ? tiles : [{ glyph: query, meta: cp, featured: true }],
  }
}

async function buildSchemeSpec(
  schemeId: string,
  locale: Locale,
  fetcher: typeof fetch,
): Promise<OgCardSpec | null> {
  const scheme = SCHEME_BY_ID.get(schemeId)
  if (!scheme) return null
  const tiles: OgGlyphTile[] = []
  let entryCount = 0
  if (scheme.state !== 'listed') {
    const r = await fetcher(`/data/scheme-${scheme.id}.json`)
    if (r.ok) {
      const bundle = (await r.json()) as SchemeBundle
      entryCount = bundle.entries.length
      for (const entry of bundle.entries) {
        if (tiles.length >= 9) break
        const form = renderForm(bundle.forms[entry.form])
        const bases = bundle.bases[entry.id] ?? []
        const base = bases[0] ? renderForm(bundle.forms[bases[0].form]) : null
        const g = form.text || ''
        if (!g || [...g].length > 2) continue
        tiles.push({
          top: base?.text && base.text !== g ? `${base.text} →` : undefined,
          glyph: g,
          meta: base?.text ? `${base.text} → ${g}` : String(scheme.year),
        })
      }
    }
  }

  const site = translate(locale, 'app.name')
  return {
    lang: locale,
    site,
    eyebrow: `hans.glyphatlas.org/${locale}/scheme/${scheme.id}`,
    title: scheme.title,
    subtitle: `${scheme.year} · ${scheme.country.toUpperCase()}`,
    badges: [
      String(scheme.year),
      entryCount > 0 ? `${entryCount.toLocaleString('en-US')} entries` : scheme.kind,
    ],
    layout: 'glyph-grid',
    tiles: tiles.length > 0 ? tiles : ICONIC_PAIRS.slice(0, 4),
  }
}

async function buildPageSpec(
  schemeId: string,
  seqStr: string,
  locale: Locale,
  bucket: R2Bucket | undefined,
): Promise<OgCardSpec | null> {
  const scheme = SCHEME_BY_ID.get(schemeId)
  const seq = Number(seqStr)
  if (!scheme || !Number.isInteger(seq) || seq < 1) return null
  const edition = editionsOfScheme(scheme.id)[0]
  if (!edition) return null
  const page = pagesOfEdition(edition.id).find((p) => p.seq === seq)
  if (!page) return null

  let imageDataUri: string | null = null
  if (bucket && page.image_key) {
    const obj = await bucket.get(`${page.image_key}/w320.webp`)
    if (obj) imageDataUri = await webpToPngDataUri(await obj.arrayBuffer(), 480)
  }

  return {
    lang: locale,
    site: translate(locale, 'app.name'),
    eyebrow: `hans.glyphatlas.org/${locale}/scheme/${scheme.id}/page/${seq}`,
    title: scheme.title,
    subtitle: `${scheme.year} · Page ${seq}`,
    badges: [String(scheme.year), `Page ${seq}`],
    layout: 'hero-image',
    imageDataUri,
    imageMeta: `${scheme.title} · p.${seq}`,
  }
}

async function buildCompareSpec(
  leftId: string,
  rightId: string,
  locale: Locale,
  fetcher: typeof fetch,
): Promise<OgCardSpec | null> {
  const left = SCHEME_BY_ID.get(leftId)
  const right = SCHEME_BY_ID.get(rightId)
  if (!left || !right) return null

  const sampleOf = async (id: string) => {
    const r = await fetcher(`/data/scheme-${id}.json`)
    if (!r.ok) return { count: 0, samples: [] as string[] }
    const bundle = (await r.json()) as SchemeBundle
    const samples: string[] = []
    for (const entry of bundle.entries) {
      const text = renderForm(bundle.forms[entry.form]).text
      if (text && [...text].length === 1) samples.push(text)
      if (samples.length >= 6) break
    }
    return { count: bundle.entries.length, samples }
  }
  const [leftInfo, rightInfo] = await Promise.all([sampleOf(left.id), sampleOf(right.id)])
  return {
    lang: locale,
    site: translate(locale, 'app.name'),
    eyebrow: `hans.glyphatlas.org/${locale}/compare/${left.id}/${right.id}`,
    title: `${left.title} ↔ ${right.title}`,
    subtitle: translate(locale, 'app.description'),
    badges: [String(left.year), String(right.year)],
    layout: 'compare-2',
    compare: {
      leftTitle: left.title,
      leftMeta: `${left.year} · ${leftInfo.count.toLocaleString('en-US')} entries`,
      leftSamples: leftInfo.samples.length ? leftInfo.samples : ['国', '学', '体', '书', '汉', '龙'],
      rightTitle: right.title,
      rightMeta: `${right.year} · ${rightInfo.count.toLocaleString('en-US')} entries`,
      rightSamples: rightInfo.samples.length ? rightInfo.samples : ['国', '学', '体', '书', '汉', '龙'],
    },
  }
}

function buildSectionSpec(slug: string, locale: Locale): OgCardSpec | null {
  const site = translate(locale, 'app.name')
  const desc = translate(locale, 'app.description')
  const map: Record<string, { title: string; eyebrow: string; badges: string[] }> = {
    home: {
      title: site,
      eyebrow: `hans.glyphatlas.org/${locale}`,
      badges: [`${SCHEMES.length} schemes`, 'Simplified ↔ Traditional'],
    },
    schemes: {
      title: translate(locale, 'nav.schemes'),
      eyebrow: `hans.glyphatlas.org/${locale}/schemes`,
      badges: [`${SCHEMES.length} schemes`],
    },
    compare: {
      title: translate(locale, 'nav.graph'),
      eyebrow: `hans.glyphatlas.org/${locale}/compare`,
      badges: ['Cross-scheme diff'],
    },
    sources: {
      title: translate(locale, 'nav.sources'),
      eyebrow: `hans.glyphatlas.org/${locale}/sources`,
      badges: ['Primary editions'],
    },
    data: {
      title: translate(locale, 'nav.data'),
      eyebrow: `hans.glyphatlas.org/${locale}/data`,
      badges: ['Open JSON · CC BY-SA 4.0'],
    },
  }
  const cfg = map[slug]
  if (!cfg) return null
  return {
    lang: locale,
    site,
    eyebrow: cfg.eyebrow,
    title: cfg.title,
    subtitle: desc,
    badges: cfg.badges,
    layout: 'glyph-grid',
    tiles: ICONIC_PAIRS,
  }
}

export const GET: RequestHandler = async ({ params, url, fetch, platform, request }) => {
  const kind = params.kind
  const rawKey = params.key
  if (!kind || !rawKey || !rawKey.endsWith('.png')) return notFound()
  const key = rawKey.slice(0, -4)
  const rawLang = url.searchParams.get('lang')
  const locale: Locale = isLocale(rawLang) ? rawLang : 'en'

  const cache = platform?.caches?.default ?? null
  const cacheKey = new Request(url.toString(), { method: 'GET' })
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null)
    if (hit) {
      return request.method === 'HEAD'
        ? new Response(null, { status: hit.status, headers: hit.headers })
        : hit
    }
  }

  let spec: OgCardSpec | null = null
  if (kind === 'section') {
    spec = buildSectionSpec(key, locale)
  } else if (kind === 'char') {
    spec = await buildCharSpec(decodeURIComponent(key), locale, fetch)
  } else if (kind === 'scheme') {
    spec = await buildSchemeSpec(decodeURIComponent(key), locale, fetch)
  } else if (kind === 'page') {
    const [schemeId, seqStr] = key.split('/')
    if (schemeId && seqStr) {
      spec = await buildPageSpec(decodeURIComponent(schemeId), seqStr, locale, platform?.env?.MEDIA)
    }
  } else if (kind === 'compare') {
    const [left, right] = key.split('/')
    if (left && right) {
      spec = await buildCompareSpec(decodeURIComponent(left), decodeURIComponent(right), locale, fetch)
    }
  }

  if (!spec) {
    const missing = notFound()
    if (cache) platform?.context?.waitUntil(cache.put(cacheKey, missing.clone()).catch(() => {}))
    return missing
  }

  const png = await renderOgPng(spec)
  const res = pngResponse(png, 'GET')
  if (cache) platform?.context?.waitUntil(cache.put(cacheKey, res.clone()).catch(() => {}))
  return request.method === 'HEAD' ? pngResponse(png, 'HEAD') : res
}

export const HEAD: RequestHandler = GET
