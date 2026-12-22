import rawComposed from '$lib/generated/composed-glyphs.json'

export interface ComposedGlyph {
  vb: string
  d: string
}

const COMPOSED: Record<string, ComposedGlyph> = rawComposed

export function composedGlyphOf(ids: string): ComposedGlyph | null {
  if (!ids) return null
  return COMPOSED[ids] ?? null
}
