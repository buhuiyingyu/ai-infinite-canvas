// 验证画布关联块的识别、面积行宽和完整块换行规则。
import { describe, expect, it } from 'vitest'
import type { Edge, Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { collectConnectedBlocks, estimateOrganizeRowWidth, placeOrganizeBlocks } from './canvasOrganizeLayout'

describe('画布一键整理', () => {
  it('跨方向连线归为同一块，独立节点仍单独成块', () => {
    expect(collectConnectedBlocks(['a', 'b', 'c', 'd'], [
      { source: 'b', target: 'a' },
      { source: 'c', target: 'b' },
    ])).toEqual([['a', 'b', 'c'], ['d']])
  })

  it('目标行宽使用全部块面积并限制在 1800～5200', () => {
    expect(estimateOrganizeRowWidth([{ id: 'a', width: 100, height: 100 }])).toBe(1800)
    expect(estimateOrganizeRowWidth([{ id: 'a', width: 1000, height: 10000 }])).toBeCloseTo(Math.sqrt(12000000))
    expect(estimateOrganizeRowWidth([{ id: 'a', width: 6000, height: 6000 }])).toBe(5200)
  })

  it('当前行放不下间隔与下一块时换行', () => {
    const positions = placeOrganizeBlocks([
      { id: 'first', width: 1200, height: 1000 },
      { id: 'second', width: 700, height: 1000 },
      { id: 'third', width: 1433.333333, height: 1000 },
    ], { x: 40, y: 60 })
    expect(estimateOrganizeRowWidth([
      { id: 'first', width: 1200, height: 1000 },
      { id: 'second', width: 700, height: 1000 },
      { id: 'third', width: 1433.333333, height: 1000 },
    ])).toBeCloseTo(2000)
    expect(positions.get('first')).toEqual({ x: 40, y: 60 })
    expect(positions.get('second')).toEqual({ x: 40, y: 1280 })
  })

  it('单块超过目标行宽时完整独占一行', () => {
    const positions = placeOrganizeBlocks([
      { id: 'wide', width: 6000, height: 300 },
      { id: 'next', width: 300, height: 200 },
    ], { x: 0, y: 0 })
    expect(positions.get('wide')).toEqual({ x: 0, y: 0 })
    expect(positions.get('next')).toEqual({ x: 0, y: 520 })
  })

  it('整理组内成员并将跨组连线折叠为顶层关联块', () => {
    const previous = useRFStore.getState()
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 100, y: 100 }, style: { width: 1100, height: 600 }, data: { kind: 'group', persistedSize: { width: 1100, height: 600 } } },
      { id: 'child-a', type: 'taskNode', parentId: 'group', position: { x: 20, y: 20 }, style: { width: 460, height: 360 }, data: { kind: 'text', persistedSize: { width: 460, height: 360 } } },
      { id: 'child-b', type: 'taskNode', parentId: 'group', position: { x: 700, y: 20 }, style: { width: 460, height: 360 }, data: { kind: 'text', persistedSize: { width: 460, height: 360 } } },
      { id: 'source', type: 'taskNode', position: { x: 1400, y: 100 }, style: { width: 460, height: 360 }, data: { kind: 'text' } },
      { id: 'result', type: 'taskNode', position: { x: 2000, y: 100 }, style: { width: 460, height: 360 }, data: { kind: 'text' } },
      { id: 'independent', type: 'taskNode', position: { x: 2500, y: 600 }, style: { width: 460, height: 360 }, data: { kind: 'text' } },
    ]
    const edges: Edge[] = [
      { id: 'cross-group', source: 'child-b', target: 'source', data: { relationshipKind: 'reference' } },
      { id: 'next', source: 'source', target: 'result' },
    ]
    try {
      useRFStore.setState({ nodes, edges, historyPast: [], historyFuture: [] })
      useRFStore.getState().autoLayoutAllDagVertical()
      const result = new Map(useRFStore.getState().nodes.map((node) => [node.id, node]))
      expect(result.get('child-a')?.parentId).toBe('group')
      expect(result.get('child-b')?.parentId).toBe('group')
      expect(result.get('child-b')!.position.x - result.get('child-a')!.position.x).toBe(540)
      expect(result.get('group')!.position.x).toBeLessThan(result.get('source')!.position.x)
      expect(result.get('source')!.position.x).toBeLessThan(result.get('result')!.position.x)
      expect(result.get('independent')!.position.y - result.get('group')!.position.y - Number(result.get('group')!.style?.height)).toBe(220)
      expect(useRFStore.getState().edges).toBe(edges)
      expect(useRFStore.getState().historyPast).toHaveLength(1)
      useRFStore.getState().autoLayoutAllDagVertical()
      expect(useRFStore.getState().historyPast).toHaveLength(1)
    } finally {
      useRFStore.setState({ nodes: previous.nodes, edges: previous.edges, historyPast: previous.historyPast, historyFuture: previous.historyFuture })
    }
  })
})
