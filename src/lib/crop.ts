export type GlyphRotation = 0 | -90 | 90 | 180

export interface GlyphCropLayout {
  boxWidth: number
  boxHeight: number
  stageWidth: number
  stageHeight: number
  imgWidth: number
  imgHeight: number
  imgLeft: number
  imgTop: number
  rotate: GlyphRotation
}

const ROTATED_EDITIONS: Readonly<Record<string, GlyphRotation>> = {
  // 1949 Official Gazette (Kanpo) prints the kanji table rotated 90 deg CW inside landscape bands
  'jp-1949-kanpo-1949': -90,
}

export function editionGlyphRotation(edition: string | undefined): GlyphRotation {
  if (!edition) return 0
  return ROTATED_EDITIONS[edition] ?? 0
}

export function computeGlyphCropLayout(params: {
  pageWidth: number
  pageHeight: number
  x: number
  y: number
  w: number
  h: number
  height: number
  rotate?: GlyphRotation
  minWidth?: number
  maxWidth?: number
}): GlyphCropLayout {
  const {
    pageWidth,
    pageHeight,
    x,
    y,
    w,
    h,
    height,
    rotate = 0,
    minWidth = 22,
    maxWidth = 84,
  } = params

  const safeW = Math.max(w, 0.001)
  const safeH = Math.max(h, 0.001)
  const safePageW = pageWidth > 0 ? pageWidth : 1000
  const safePageH = pageHeight > 0 ? pageHeight : 1000

  const cropW = safeW * safePageW
  const cropH = safeH * safePageH
  const isRotated90 = Math.abs(rotate) === 90

  const visW = isRotated90 ? cropH : cropW
  const visH = isRotated90 ? cropW : cropH
  const aspect = visW > 0 && visH > 0 ? visW / visH : 1

  const boxWidth = Math.round(Math.max(minWidth, Math.min(maxWidth, height * aspect)))
  const boxHeight = height
  const stageWidth = isRotated90 ? boxHeight : boxWidth
  const stageHeight = isRotated90 ? boxWidth : boxHeight

  const scale = Math.min(stageWidth / cropW, stageHeight / cropH)
  const imgWidth = safePageW * scale
  const imgHeight = safePageH * scale
  const offX = (stageWidth - cropW * scale) / 2
  const offY = (stageHeight - cropH * scale) / 2

  return {
    boxWidth,
    boxHeight,
    stageWidth,
    stageHeight,
    imgWidth,
    imgHeight,
    imgLeft: offX - x * imgWidth,
    imgTop: offY - y * imgHeight,
    rotate,
  }
}
