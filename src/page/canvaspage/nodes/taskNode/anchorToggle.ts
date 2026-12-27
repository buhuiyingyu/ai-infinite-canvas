export const UI_ANCHOR_ELIGIBLE_KINDS = new Set<string>([
  'image',
])

export type AnchorToggleInput = {
  kind: string | null | undefined
  productionLayer: string | null | undefined
  approvalStatus: string | null | undefined
}

export type AnchorToggleDecision = {
  visible: boolean
  active: boolean
  clearOnClick: boolean
}

// 仅图片节点显示锚点切换，确保设置与取消对称；生产层或审批状态不能给其他类型增加入口。
export function decideAnchorToggle(input: AnchorToggleInput): AnchorToggleDecision {
  const kind = String(input.kind ?? '').trim()
  const visible = UI_ANCHOR_ELIGIBLE_KINDS.has(kind)
  const isExplicitAnchor = String(input.productionLayer ?? '').trim() === 'anchors'
  const isApproved = String(input.approvalStatus ?? '').trim() === 'approved'
  const active = visible && isExplicitAnchor && isApproved
  return { visible, active, clearOnClick: active }
}
