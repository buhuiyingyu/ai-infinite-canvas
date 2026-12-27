// 统一普通、组和 Entity 顶部操作条与节点最上方可见内容的屏幕间距。

export const NODE_TOOLBAR_GAP = 12

// 普通名称位于节点内；组名及主体标签伸出边框 25／9px（已扣除 1px 边框），仅这部分随画布缩放。
export function getNodeToolbarOffset(zoom: number, kind: 'node' | 'group' | 'entity' = 'node'): number {
  const nameOutset = kind === 'group' ? 25 : kind === 'entity' ? 9 : 0
  return NODE_TOOLBAR_GAP + nameOutset * zoom
}
