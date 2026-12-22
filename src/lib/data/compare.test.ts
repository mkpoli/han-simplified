import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  availableCompareSchemes,
  buildCompareClusters,
  compareClusterHeight,
  compareNodeY,
  filterCompareClusters,
  isActiveScheme,
} from './compare'
import type { SchemeBundle } from './forms'
import type { HeadsPayload } from './table'

const STATIC_DATA = resolve(import.meta.dir, '../../../static/data')

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(STATIC_DATA, file), 'utf8')) as T
}

describe('scheme comparison graph clustering', () => {
  const heads = loadJson<HeadsPayload>('heads.json')
  const cn1964 = loadJson<SchemeBundle>('scheme-cn-1964.json')
  const jp1949 = loadJson<SchemeBundle>('scheme-jp-1949.json')
  const cn1977 = loadJson<SchemeBundle>('scheme-cn-1977.json')

  test('groups merged heads (發 + 髮 -> 发 vs 発 / 髪) into a single complex cluster', () => {
    const clusters = buildCompareClusters(heads, cn1964, jp1949)
    const faCluster = clusters.find((c) => c.headNodes.some((h) => h.text === '發'))
    expect(faCluster).toBeDefined()
    expect(faCluster?.isComplex).toBe(true)
    expect(faCluster?.isBothDiffer).toBe(true)
    expect(faCluster?.headNodes.map((h) => h.text).sort()).toEqual(['發', '髮'])
    expect(faCluster?.leftNodes.map((n) => n.rendered.text)).toEqual(['发'])
    expect(faCluster?.rightNodes.map((n) => n.rendered.text).sort()).toEqual(['発', '髪'])
  })

  test('marks absent side explicitly when comparing two diff schemes (cn-1964 vs cn-1977)', () => {
    const clusters = buildCompareClusters(heads, cn1964, cn1977)
    const faCluster = clusters.find((c) => c.headNodes.some((h) => h.text === '發'))
    expect(faCluster).toBeDefined()
    expect(faCluster?.rightNodes.some((n) => n.absent)).toBe(true)
  })

  test('filters by complex, both-differ, differs, and character query', () => {
    const clusters = buildCompareClusters(heads, cn1964, jp1949)
    const complex = filterCompareClusters(clusters, 'complex', '')
    const bothDiffer = filterCompareClusters(clusters, 'both-differ', '')
    const faOnly = filterCompareClusters(clusters, 'complex', '发')
    expect(complex.length).toBeGreaterThan(20)
    expect(bothDiffer.length).toBeGreaterThan(complex.length)
    expect(faOnly.length).toBe(1)
    expect(faOnly[0].headNodes.map((h) => h.text).sort()).toEqual(['發', '髮'])
  })

  test('computes uniform track heights and vertical centers matching equal grid bands', () => {
    const clusters = buildCompareClusters(heads, cn1964, jp1949)
    const threeHead = clusters.find((c) => c.headNodes.length === 3)
    const twoHead = clusters.find((c) => c.headNodes.length === 2 && c.leftNodes.length <= 2 && c.rightNodes.length <= 2)
    expect(threeHead).toBeDefined()
    expect(twoHead).toBeDefined()

    expect(compareClusterHeight(threeHead!)).toBe(144)
    expect(compareClusterHeight(twoHead!)).toBe(96)
    expect(compareNodeY(0, 1, 96)).toBe(48)
    expect(compareNodeY(0, 2, 96)).toBe(24)
    expect(compareNodeY(1, 2, 96)).toBe(72)
    expect(compareNodeY(0, 3, 144)).toBe(24)
    expect(compareNodeY(1, 3, 144)).toBe(72)
    expect(compareNodeY(2, 3, 144)).toBe(120)
  })

  test('includes dictionary schemes in compare pickers only when toggled on', () => {
    const dictIds = ['cn-1936-dict']
    expect(availableCompareSchemes(false, dictIds)).toEqual([
      'cn-1934',
      'cn-1935',
      'cn-1964',
      'cn-1977',
      'jp-1949',
    ])
    expect(availableCompareSchemes(true, dictIds)).toEqual([
      'cn-1934',
      'cn-1935',
      'cn-1964',
      'cn-1977',
      'jp-1949',
      'cn-1936-dict',
    ])
    expect(isActiveScheme('cn-1936-dict', dictIds)).toBe(true)
    expect(isActiveScheme('cn-1936-dict', [])).toBe(false)
  })
})
