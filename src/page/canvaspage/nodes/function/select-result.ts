// 切换图片或视频候选时，以结果 ID 更新节点内容。
import { useRFStore } from '@/stores/canvasStore'
import type { CanvasContent } from '../../canvasContent'

// 点击时读取最新内容，避免候选列表重排后按旧序号选中另一项。
export function selectNodeResult(nodeId: string, resultId: string) {
  const state = useRFStore.getState()
  const node = state.nodes.find(item => item.id === nodeId)
  const content = node?.data.content as CanvasContent | undefined
  if (!content?.results.some(result => result.id === resultId && result.media_type === node?.data.kind)) return
  state.updateNodeData(nodeId, { content: { ...content, selected_result_id: resultId } })
}
