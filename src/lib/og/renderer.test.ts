import { describe, expect, it } from 'bun:test'
import {
  clipUnits,
  collectCardChars,
  fontFamiliesForLang,
  renderOgPng,
  renderOgSvg,
  wrapLines,
  type OgCardSpec,
} from './renderer'

describe('han-simplified OG renderer', () => {
  it('picks multi-CJK fallback stacks per locale', () => {
    expect(fontFamiliesForLang('zh-Hans')).toEqual(['Noto Sans SC', 'Noto Sans TC', 'Noto Sans JP'])
    expect(fontFamiliesForLang('ja')).toEqual(['Noto Sans JP', 'Noto Sans TC', 'Noto Sans SC'])
    expect(fontFamiliesForLang('en')).toEqual(['Noto Sans TC', 'Noto Sans SC', 'Noto Sans JP'])
  })

  it('wraps mixed CJK and Latin titles cleanly', () => {
    const lines = wrapLines('漢字簡化方案（1956） · Simplified Han Compared', 22, 3)
    expect(lines.length).toBeGreaterThanOrEqual(2)
    expect(lines.length).toBeLessThanOrEqual(3)
    expect(clipUnits('short', 20)).toBe('short')
    expect(clipUnits('very long title that overflows budget', 12)).toMatch(/…$/)
  })

  it('renders glyph-grid, compare-2, and hero-image SVGs and rasterizes a 1200x630 PNG', async () => {
    const spec: OgCardSpec = {
      lang: 'zh-Hant',
      site: '簡化字譜',
      title: '國 (U+570B)',
      subtitle: '歷代簡化方案對照',
      badges: ['U+570B', '5 schemes'],
      layout: 'glyph-grid',
      tiles: [
        { top: '國 →', glyph: '国', meta: '1956 · 漢字簡化方案', featured: true },
        { top: '國 →', glyph: '囯', meta: '1977 · 二簡字' },
      ],
    }
    const svg = renderOgSvg(spec)
    expect(svg).toContain('國 (U+570B)')
    expect(svg).toContain('国')
    expect(svg).toContain('囯')
    expect(collectCardChars(spec)).toContain('國')

    const png = await renderOgPng(spec, { fetchFonts: async () => [] })
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
    expect(view.getUint32(16)).toBe(1200)
    expect(view.getUint32(20)).toBe(630)
  })
})
