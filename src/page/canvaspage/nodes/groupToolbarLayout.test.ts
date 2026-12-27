// 验证普通节点、组和主体单选时的操作条间距，随缩放避让名称。
import { describe, expect, it } from 'vitest'
import { getNodeToolbarOffset } from './nodeToolbarLayout'

describe('节点按钮条定位', () => {
  it.each([0.1, 0.5, 0.83, 1, 1.5, 2, 8])('缩放 %s 时三类名称外都保持 12px', zoom => {
    expect(getNodeToolbarOffset(zoom)).toBe(12)
    expect(getNodeToolbarOffset(zoom, 'group') - 25 * zoom).toBeCloseTo(12)
    expect(getNodeToolbarOffset(zoom, 'entity') - 9 * zoom).toBeCloseTo(12)
  })
})
