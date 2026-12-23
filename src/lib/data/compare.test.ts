import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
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

  test('accepts all transcribed schemes and dictionaries in compare routes', () => {
    expect(isActiveScheme('cn-1964')).toBe(true)
    expect(isActiveScheme('sg-1969')).toBe(true)
    expect(isActiveScheme('jp-1956')).toBe(true)
    expect(isActiveScheme('cn-1933-quyuan')).toBe(true)
    expect(isActiveScheme('cn-1936-dict', ['cn-1936-dict'])).toBe(true)
    expect(isActiveScheme('unknown-scheme')).toBe(false)
  })

  test('marks jp-1956 compound-scoped entries as limited (dashed) and unconditional as solid', () => {
    const jp1956 = loadJson<SchemeBundle>('scheme-jp-1956.json')
    const clusters = buildCompareClusters(heads, cn1964, jp1956)

    // 颱 -> 台 in both cn-1964 and jp-1956 (limited to 颱風→台風 on right)
    const taiCluster = clusters.find((c) => c.headNodes.some((h) => h.text === '颱'))
    expect(taiCluster).toBeDefined()
    const taiHeadIdx = taiCluster!.headNodes.findIndex((h) => h.text === '颱')
    const rightEdge = taiCluster!.rightEdges.find((e) => e.fromIdx === taiHeadIdx)
    expect(rightEdge?.limited).toBe(true)

    // 聯 -> 联 (cn-1964) vs 連 (jp-1956, unconditional)
    const lianCluster = clusters.find((c) => c.headNodes.some((h) => h.text === '聯'))
    expect(lianCluster).toBeDefined()
    const lianHeadIdx = lianCluster!.headNodes.findIndex((h) => h.text === '聯')
    const lianRightEdge = lianCluster!.rightEdges.find((e) => e.fromIdx === lianHeadIdx)
    expect(lianRightEdge?.limited).toBe(false)

    // Merged 回 node preserves conditions from all contributing compound entries
    const huiCluster = clusters.find((c) => c.headNodes.some((h) => h.text === '恢'))
    expect(huiCluster).toBeDefined()
    const huiNode = huiCluster!.rightNodes.find((n) => n.rendered.text === '回')
    expect(huiNode?.condition).toContain('恢復→回復')
    expect(huiNode?.condition).toContain('蛔虫→回虫')
    expect(huiNode?.condition).toContain('彽徊→低回')
  })
})
