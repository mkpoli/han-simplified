import { describe, expect, test } from 'bun:test'
import { computeGlyphCropLayout, editionGlyphRotation } from './crop'

describe('editionGlyphRotation', () => {
  test('returns -90 for jp-1949-kanpo-1949 and 0 for upright editions', () => {
    expect(editionGlyphRotation('jp-1949-kanpo-1949')).toBe(-90)
    expect(editionGlyphRotation('cn-1964-wzg-1964')).toBe(0)
    expect(editionGlyphRotation('cn-1977-sh-1977')).toBe(0)
    expect(editionGlyphRotation(undefined)).toBe(0)
  })
})

describe('computeGlyphCropLayout', () => {
  test('preserves uniform aspect ratio for upright square crop', () => {
    const layout = computeGlyphCropLayout({
      pageWidth: 1500,
      pageHeight: 2250,
      x: 0.1,
      y: 0.2,
      w: 0.03,
      h: 0.02,
      height: 30,
    })
    // cropW = 45, cropH = 45 -> aspect 1 -> boxWidth 30
    expect(layout.boxWidth).toBe(30)
    expect(layout.boxHeight).toBe(30)
    expect(layout.stageWidth).toBe(30)
    expect(layout.stageHeight).toBe(30)
    // scale = 30 / 45 = 2/3 -> imgWidth = 1000, imgHeight = 1500
    expect(layout.imgWidth).toBeCloseTo(1000, 3)
    expect(layout.imgHeight).toBeCloseTo(1500, 3)
    expect(layout.imgLeft).toBeCloseTo(-100, 3)
    expect(layout.imgTop).toBeCloseTo(-300, 3)
  })

  test('centers without distorting when narrow crop is clamped to minWidth', () => {
    const layout = computeGlyphCropLayout({
      pageWidth: 1500,
      pageHeight: 2250,
      x: 0.2,
      y: 0.3,
      w: 0.01,
      h: 0.02,
      height: 30,
    })
    // cropW = 15, cropH = 45 -> aspect 1/3 -> raw width 10, clamped to 22
    expect(layout.boxWidth).toBe(22)
    // uniform scale = min(22/15, 30/45) = 2/3
    expect(layout.imgWidth).toBeCloseTo(1000, 3)
    expect(layout.imgHeight).toBeCloseTo(1500, 3)
    // centered horizontally: offX = (22 - 10)/2 = 6 -> imgLeft = 6 - 0.2*1000 = -194
    expect(layout.imgLeft).toBeCloseTo(-194, 3)
    expect(layout.imgTop).toBeCloseTo(-450, 3)
  })

  test('swaps stage axes and aspect ratio when rotate is -90', () => {
    const layout = computeGlyphCropLayout({
      pageWidth: 2976,
      pageHeight: 5408,
      x: 0.5,
      y: 0.25,
      w: 0.02,
      h: 0.01,
      height: 30,
      rotate: -90,
    })
    // cropW = 59.52, cropH = 54.08 -> rotated visW = 54.08, visH = 59.52 -> aspect ~ 0.9086 -> boxWidth = 27
    expect(layout.boxWidth).toBe(27)
    expect(layout.boxHeight).toBe(30)
    expect(layout.stageWidth).toBe(30)
    expect(layout.stageHeight).toBe(27)
    expect(layout.rotate).toBe(-90)
    // uniform scale preserves original page aspect ratio
    expect(layout.imgWidth / layout.imgHeight).toBeCloseTo(2976 / 5408, 4)
  })
})
