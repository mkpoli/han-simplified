// 1200x630 Open Graph PNG card renderer for han-simplified (hans.glyphatlas.org).
// Uses @resvg/resvg-wasm + @jsquash/webp + multi-CJK Google Fonts TTF subsetting with zero external paid APIs.
import { initWasm as initResvgWasm, Resvg } from '@resvg/resvg-wasm'
import decodeWebp, { init as initWebpWasm } from '@jsquash/webp/decode'

export type OgGlyphTile = {
  /** Large primary character (e.g. simplified form '国'). */
  glyph: string
  /** Optional top-left secondary/base character (e.g. '國 →'). */
  top?: string
  /** Bottom-left caption (e.g. '1956 · 漢字簡化方案'). */
  meta?: string
  /** Violet accent frame and subtle lavender tint. */
  featured?: boolean
}

export type OgCardSpec = {
  lang?: string
  site?: string
  eyebrow?: string
  title: string
  subtitle?: string
  badges?: string[]
  footer?: string
  layout: 'glyph-grid' | 'hero-image' | 'compare-2'
  tiles?: OgGlyphTile[]
  /** Embedded PNG/JPEG data URI for `hero-image` (e.g. scanned scheme page). */
  imageDataUri?: string | null
  imageMeta?: string
  compare?: {
    leftTitle: string
    leftMeta: string
    leftSamples: string[]
    rightTitle: string
    rightMeta: string
    rightSamples: string[]
  }
}

const WIDTH = 1200
const HEIGHT = 630

let resvgReady: Promise<void> | null = null
let webpReady: Promise<void> | null = null

async function toWasmInput(imported: unknown): Promise<WebAssembly.Module | Uint8Array> {
  if (imported instanceof WebAssembly.Module || imported instanceof Uint8Array) return imported
  if (imported instanceof ArrayBuffer) return new Uint8Array(imported)
  if (typeof imported === 'string') {
    const fs = await (Function('m', 'return import(m)')('node:fs') as Promise<{
      readFileSync(p: string): Uint8Array
    }>)
    return new Uint8Array(fs.readFileSync(imported))
  }
  throw new TypeError('Unsupported WASM import')
}

async function ensureResvg(): Promise<void> {
  if (!resvgReady) {
    resvgReady = (async () => {
      const mod = (await import('@resvg/resvg-wasm/index_bg.wasm')).default
      await initResvgWasm(await toWasmInput(mod))
    })().catch((err) => {
      resvgReady = null
      throw err
    })
  }
  await resvgReady
}

async function ensureWebp(): Promise<void> {
  if (!webpReady) {
    webpReady = (async () => {
      const mod = (await import('@jsquash/webp/codec/dec/webp_dec.wasm')).default
      const input = await toWasmInput(mod)
      const compiled =
        input instanceof WebAssembly.Module
          ? input
          : await (
              WebAssembly as unknown as { compile(b: BufferSource): Promise<WebAssembly.Module> }
            ).compile(input as BufferSource)
      await initWebpWasm(compiled)
    })().catch((err) => {
      webpReady = null
      throw err
    })
  }
  await webpReady
}

// --- Pure-JS RGBA -> PNG encoder with optional downsampling ---

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[n] = c >>> 0
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

export async function rgbaToPng(
  rgba: Uint8Array,
  width: number,
  height: number,
  maxDim = 500,
): Promise<Uint8Array> {
  let src = rgba
  let w = width
  let h = height
  if (maxDim > 0 && (w > maxDim || h > maxDim)) {
    const scale = maxDim / Math.max(w, h)
    const dstW = Math.max(1, Math.round(w * scale))
    const dstH = Math.max(1, Math.round(h * scale))
    const out = new Uint8Array(dstW * dstH * 4)
    const xr = w / dstW
    const yr = h / dstH
    for (let y = 0; y < dstH; y++) {
      const sy = Math.min(h - 1, Math.floor((y + 0.5) * yr)) * w * 4
      const dy = y * dstW * 4
      for (let x = 0; x < dstW; x++) {
        const si = sy + Math.min(w - 1, Math.floor((x + 0.5) * xr)) * 4
        const di = dy + x * 4
        out[di] = src[si]
        out[di + 1] = src[si + 1]
        out[di + 2] = src[si + 2]
        out[di + 3] = src[si + 3]
      }
    }
    src = out
    w = dstW
    h = dstH
  }

  const stride = w * 4
  const raw = new Uint8Array(h * (stride + 1))
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    raw.set(src.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  }
  const cs = new CompressionStream('deflate')
  const writer = cs.writable.getWriter()
  writer.write(raw)
  writer.close()
  const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer())
  const ihdr = new Uint8Array(13)
  const iv = new DataView(ihdr.buffer)
  iv.setUint32(0, w)
  iv.setUint32(4, h)
  ihdr[8] = 8
  ihdr[9] = 6
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const c1 = pngChunk('IHDR', ihdr)
  const c2 = pngChunk('IDAT', compressed)
  const c3 = pngChunk('IEND', new Uint8Array(0))
  const out = new Uint8Array(sig.length + c1.length + c2.length + c3.length)
  let off = 0
  for (const part of [sig, c1, c2, c3]) {
    out.set(part, off)
    off += part.length
  }
  return out
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export async function webpToPngDataUri(buf: ArrayBuffer, maxDim = 500): Promise<string | null> {
  try {
    await ensureWebp()
    const decoded = await decodeWebp(buf)
    const png = await rgbaToPng(
      new Uint8Array(decoded.data.buffer),
      decoded.width,
      decoded.height,
      maxDim,
    )
    return `data:image/png;base64,${bytesToBase64(png)}`
  } catch {
    return null
  }
}

// --- Multi-CJK Google Fonts TTF subsetting ---

const FONT_FAMILIES: Record<string, string[]> = {
  ja: ['Noto Sans JP', 'Noto Sans TC', 'Noto Sans SC'],
  ko: ['Noto Sans KR', 'Noto Sans TC', 'Noto Sans SC'],
  'zh-Hans': ['Noto Sans SC', 'Noto Sans TC', 'Noto Sans JP'],
}
const DEFAULT_FONT_FAMILIES = ['Noto Sans TC', 'Noto Sans SC', 'Noto Sans JP']

export function fontFamiliesForLang(lang?: string): string[] {
  return (lang && FONT_FAMILIES[lang]) || DEFAULT_FONT_FAMILIES
}

export function collectCardChars(spec: OgCardSpec): string {
  const parts = [
    '…·–→↔',
    spec.site ?? '簡化字譜',
    spec.eyebrow ?? '',
    spec.title,
    spec.subtitle ?? '',
    ...(spec.badges ?? []),
    spec.footer ?? 'hans.glyphatlas.org',
    spec.imageMeta ?? '',
    ...(spec.tiles ?? []).flatMap((t) => [t.glyph, t.top ?? '', t.meta ?? '']),
    ...(spec.compare
      ? [
          spec.compare.leftTitle,
          spec.compare.leftMeta,
          ...spec.compare.leftSamples,
          spec.compare.rightTitle,
          spec.compare.rightMeta,
          ...spec.compare.rightSamples,
        ]
      : []),
  ]
  const unique = new Set<string>()
  for (const part of parts) {
    for (const ch of part) if (ch.trim()) unique.add(ch)
  }
  return [...unique].slice(0, 260).join('')
}

export async function fetchSubsetFonts(family: string, chars: string): Promise<Uint8Array[]> {
  if (!chars) return []
  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replaceAll('%20', '+')}:wght@400;700&text=${encodeURIComponent(chars)}`
  try {
    const cssRes = await fetch(cssUrl, { headers: { 'User-Agent': 'Mozilla/4.0' } })
    if (!cssRes.ok) return []
    const css = await cssRes.text()
    const urls = [...css.matchAll(/src:\s*url\(([^)]+)\)/g)].map((m) => m[1]).slice(0, 4)
    if (!urls.length) return []
    const fetched = await Promise.all(
      urls.map(async (u) => {
        const r = await fetch(u)
        return r.ok ? new Uint8Array(await r.arrayBuffer()) : null
      }),
    )
    const out: Uint8Array[] = []
    for (const b of fetched) if (b && b.byteLength > 0) out.push(b)
    return out
  } catch {
    return []
  }
}

// --- SVG layout engine (1200x630 Swiss-editorial gallery style) ---

const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

const isWide = (cp: number) =>
  (cp >= 0x1100 && cp <= 0x115f) ||
  (cp >= 0x2e80 && cp <= 0xa4cf) ||
  (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xff00 && cp <= 0xff60) ||
  (cp >= 0x20000 && cp <= 0x3ffff)

export function textUnits(text: string): number {
  let u = 0
  for (const ch of text) {
    u += isWide(ch.codePointAt(0) ?? 0) ? 1.9 : ch === ' ' ? 0.55 : 1
  }
  return u
}

export function clipUnits(text: string, maxUnits: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (textUnits(clean) <= maxUnits) return clean
  let out = ''
  let u = 0
  for (const ch of clean) {
    const w = isWide(ch.codePointAt(0) ?? 0) ? 1.9 : ch === ' ' ? 0.55 : 1
    if (u + w > maxUnits - 1.5) return out.trimEnd() + '…'
    out += ch
    u += w
  }
  return out
}

export function wrapLines(text: string, maxUnits: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const lines: string[] = []
  let cur = ''
  let curUnits = 0
  let lastBreak = -1
  const chars = [...clean]
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    const wide = isWide(ch.codePointAt(0) ?? 0)
    const w = wide ? 1.9 : ch === ' ' ? 0.55 : 1
    if (curUnits + w > maxUnits && cur.length > 0) {
      if (lines.length === maxLines - 1) {
        lines.push(clipUnits(cur + chars.slice(i).join(''), maxUnits))
        return lines
      }
      if (!wide && lastBreak > 0 && cur.length - lastBreak < 14) {
        lines.push(cur.slice(0, lastBreak).trimEnd())
        cur = cur.slice(lastBreak).trimStart() + ch
        curUnits = textUnits(cur)
        lastBreak = -1
      } else {
        lines.push(cur.trimEnd())
        cur = ch === ' ' ? '' : ch
        curUnits = ch === ' ' ? 0 : w
        lastBreak = -1
      }
      continue
    }
    if (ch === ' ' || ch === '·' || ch === '/' || ch === '-' || ch === '（' || ch === '、') {
      lastBreak = cur.length + (ch === '（' ? 0 : 1)
    }
    cur += ch
    curUnits += w
  }
  if (cur.trim()) lines.push(cur.trim())
  return lines.slice(0, maxLines)
}

function renderGlyphGrid(tiles: OgGlyphTile[], fontFamily: string): string {
  const px = 618
  const py = 52
  const pw = 524
  const ph = 526
  const cols = tiles.length <= 4 ? 2 : 3
  const rows = tiles.length <= 2 ? 1 : tiles.length <= 4 ? 2 : 3
  const total = cols * rows
  const cw = (pw - (cols - 1)) / cols
  const ch = (ph - (rows - 1)) / rows
  const glyphSize = cols === 2 ? (rows === 1 ? 108 : 78) : 58

  const cells: string[] = []
  for (let i = 0; i < total; i++) {
    const tile = tiles[i]
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = px + col * (cw + 1)
    const y = py + row * (ch + 1)
    const featured = tile?.featured ?? (total === 9 ? i === 4 && Boolean(tile) : i === 0 && Boolean(tile))
    const fill = featured ? '#eae7fa' : '#f4f4f5'
    const dotFill = featured ? '#6356e5' : '#458665'

    cells.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" fill="${fill}"/>`,
    )
    if (tile?.top) {
      cells.push(
        `<text x="${(x + 14).toFixed(1)}" y="${(y + 26).toFixed(1)}" font-family="${esc(fontFamily)}" font-weight="400" font-size="${cols === 2 ? 15 : 13}" fill="#77777f">${esc(clipUnits(tile.top, cols === 2 ? 18 : 12))}</text>`,
      )
    }
    if (tile?.glyph) {
      const len = [...tile.glyph].length
      const sz = len > 2 ? Math.round(glyphSize * 0.55) : len === 2 ? Math.round(glyphSize * 0.72) : glyphSize
      const cy = y + ch / 2 + sz * 0.34
      cells.push(
        `<text x="${(x + cw / 2).toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" font-family="${esc(fontFamily)}" font-weight="700" font-size="${sz}" fill="${featured ? '#4338ca' : '#19191c'}">${esc(clipUnits(tile.glyph, 8))}</text>`,
      )
    }
    if (tile?.meta) {
      cells.push(
        `<circle cx="${(x + 16).toFixed(1)}" cy="${(y + ch - 17).toFixed(1)}" r="3.2" fill="${dotFill}"/>`,
      )
      cells.push(
        `<text x="${(x + 26).toFixed(1)}" y="${(y + ch - 13).toFixed(1)}" font-family="${esc(fontFamily)}" font-weight="400" font-size="${cols === 2 ? 13 : 11}" fill="#77777f">${esc(clipUnits(tile.meta, cols === 2 ? 22 : 15))}</text>`,
      )
    }
  }
  return `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#e3e3e7" stroke="#e3e3e7" stroke-width="1"/>${cells.join('')}`
}

function renderHeroImage(uri: string | null | undefined, meta: string | undefined, fontFamily: string): string {
  const px = 618
  const py = 52
  const pw = 524
  const ph = 526
  const parts: string[] = [
    `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#f4f4f5" stroke="#e3e3e7" stroke-width="1"/>`,
  ]
  if (uri) {
    const pad = 28
    const iw = pw - pad * 2
    const ih = ph - pad * 2 - (meta ? 28 : 0)
    parts.push(
      `<rect x="${px + pad - 4}" y="${py + pad - 4}" width="${iw + 8}" height="${ih + 8}" fill="#ffffff" stroke="#d6d3e8" stroke-width="1.5"/>`,
    )
    parts.push(
      `<image x="${px + pad}" y="${py + pad}" width="${iw}" height="${ih}" href="${uri}" preserveAspectRatio="xMidYMid meet"/>`,
    )
  }
  if (meta) {
    parts.push(`<circle cx="${px + 30}" cy="${py + ph - 22}" r="4" fill="#6356e5"/>`)
    parts.push(
      `<text x="${px + 42}" y="${py + ph - 17}" font-family="${esc(fontFamily)}" font-weight="400" font-size="13" fill="#77777f">${esc(clipUnits(meta, 42))}</text>`,
    )
  }
  return parts.join('')
}

function renderCompare2(
  cmp: NonNullable<OgCardSpec['compare']>,
  fontFamily: string,
): string {
  const px = 618
  const py = 52
  const pw = 524
  const ph = 526
  const halfH = (ph - 1) / 2
  const drawHalf = (y: number, title: string, meta: string, samples: string[], featured: boolean) => {
    const bg = featured ? '#eae7fa' : '#f4f4f5'
    const dot = featured ? '#6356e5' : '#458665'
    const sampleText = samples.slice(0, 6).join('  ')
    return (
      `<rect x="${px + 1}" y="${y}" width="${pw - 2}" height="${halfH - 1}" fill="${bg}"/>` +
      `<circle cx="${px + 28}" cy="${y + 38}" r="5" fill="${dot}"/>` +
      `<text x="${px + 44}" y="${y + 44}" font-family="${esc(fontFamily)}" font-weight="700" font-size="22" fill="#19191c">${esc(clipUnits(title, 28))}</text>` +
      `<text x="${px + 44}" y="${y + 74}" font-family="${esc(fontFamily)}" font-weight="400" font-size="15" fill="#77777f">${esc(clipUnits(meta, 38))}</text>` +
      `<text x="${px + 28}" y="${y + 168}" font-family="${esc(fontFamily)}" font-weight="700" font-size="46" fill="${featured ? '#4338ca' : '#19191c'}">${esc(clipUnits(sampleText, 24))}</text>`
    )
  }
  return (
    `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#e3e3e7" stroke="#e3e3e7" stroke-width="1"/>` +
    drawHalf(py + 1, cmp.leftTitle, cmp.leftMeta, cmp.leftSamples, false) +
    drawHalf(py + 1 + halfH, cmp.rightTitle, cmp.rightMeta, cmp.rightSamples, true)
  )
}

export function renderOgSvg(spec: OgCardSpec): string {
  const fontFamily = fontFamiliesForLang(spec.lang).join(', ')
  const site = spec.site ?? '簡化字譜'
  const eyebrow = clipUnits(spec.eyebrow ?? 'hans.glyphatlas.org', 46)
  const footer = clipUnits(spec.footer ?? 'hans.glyphatlas.org', 48)

  const titleLen = textUnits(spec.title)
  const titleSize = titleLen <= 12 ? 52 : titleLen <= 26 ? 40 : 33
  const titleLineHeight = Math.round(titleSize * 1.24)
  const titleMaxUnits = titleSize >= 48 ? 16 : titleSize >= 38 ? 22 : 27
  const titleLines = wrapLines(spec.title, titleMaxUnits, 3)

  const subtitleLines = spec.subtitle ? wrapLines(spec.subtitle, 40, 2) : []
  const badges = (spec.badges ?? []).filter(Boolean).slice(0, 3)

  const blockH =
    titleLines.length * titleLineHeight +
    (subtitleLines.length ? 16 + subtitleLines.length * 30 : 0) +
    (badges.length ? 22 + 30 : 0)
  const startY = Math.max(158, Math.round(118 + (430 - blockH) / 2))

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="58" y="${startY + i * titleLineHeight + titleSize}" font-family="${esc(fontFamily)}" font-weight="700" font-size="${titleSize}" fill="#19191c">${esc(line)}</text>`,
    )
    .join('')

  let nextY = startY + titleLines.length * titleLineHeight + 18
  const subtitleSvg = subtitleLines
    .map(
      (line, i) =>
        `<text x="58" y="${nextY + i * 30 + 20}" font-family="${esc(fontFamily)}" font-weight="400" font-size="20" fill="#55555d">${esc(line)}</text>`,
    )
    .join('')
  if (subtitleLines.length) nextY += subtitleLines.length * 30 + 22

  let badgeX = 58
  const badgesSvg = badges
    .map((raw, idx) => {
      const label = clipUnits(raw, 20)
      const w = Math.max(64, Math.round(textUnits(label) * 9.2 + 24))
      if (badgeX + w > 580) return ''
      const bg = idx === 0 ? '#eeebff' : '#f0f0f3'
      const fg = idx === 0 ? '#6356e5' : '#55555d'
      const el =
        `<rect x="${badgeX}" y="${nextY}" width="${w}" height="30" rx="5" fill="${bg}"/>` +
        `<text x="${badgeX + 12}" y="${nextY + 20}" font-family="${esc(fontFamily)}" font-weight="700" font-size="14" fill="${fg}">${esc(label)}</text>`
      badgeX += w + 10
      return el
    })
    .join('')

  const rightPanel =
    spec.layout === 'hero-image'
      ? renderHeroImage(spec.imageDataUri, spec.imageMeta, fontFamily)
      : spec.layout === 'compare-2' && spec.compare
        ? renderCompare2(spec.compare, fontFamily)
        : renderGlyphGrid(spec.tiles ?? [], fontFamily)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#fafafa"/>
  <g transform="translate(58, 52)">
    <g transform="scale(1.15)">
      <path d="M4 4h9v9H4z" fill="#19191c"/>
      <path d="M19 4h9v9h-9z" fill="#19191c"/>
      <path d="M4 19h9v9H4z" fill="#19191c"/>
      <path d="M19 20.25h9M19 24h5.5M26.5 20.25V28" stroke="#19191c" stroke-width="2.2" stroke-linecap="square" fill="none"/>
    </g>
    <text x="50" y="18" font-family="${esc(fontFamily)}" font-weight="700" font-size="16" fill="#19191c">${esc(site)}</text>
    <text x="50" y="36" font-family="${esc(fontFamily)}" font-weight="400" font-size="13" fill="#77777f">${esc(eyebrow)}</text>
  </g>
  ${titleSvg}
  ${subtitleSvg}
  ${badgesSvg}
  <g transform="translate(58, 566)">
    <circle cx="4" cy="-4" r="4" fill="#6356e5"/>
    <text x="18" y="0" font-family="${esc(fontFamily)}" font-weight="400" font-size="15" fill="#77777f">${esc(footer)}</text>
  </g>
  ${rightPanel}
</svg>`
}

export async function renderOgPng(
  spec: OgCardSpec,
  options: { fetchFonts?: (family: string, chars: string) => Promise<Uint8Array[]> } = {},
): Promise<Uint8Array> {
  await ensureResvg()
  const families = fontFamiliesForLang(spec.lang)
  const chars = collectCardChars(spec)
  const fetchFonts = options.fetchFonts ?? fetchSubsetFonts
  const fontBuffers = (await Promise.all(families.map((f) => fetchFonts(f, chars)))).flat()
  const svg = renderOgSvg(spec)
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: WIDTH },
    font: {
      fontBuffers,
      loadSystemFonts: false,
      defaultFontFamily: families[0],
    },
  })
  return resvg.render().asPng()
}
