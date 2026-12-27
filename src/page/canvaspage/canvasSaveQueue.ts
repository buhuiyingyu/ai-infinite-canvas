// 串行执行画布保存工作；每个调用只等待自己的工作，后续保存不延长其完成时间。
import type { SaveProjectFlowInput } from '@/lib/projects/projectService'
import type { FlowDto } from '@/lib/flows/flowTypes'

export type CanvasSnapshotSave = (snapshot: SaveProjectFlowInput, submit: (saved: FlowDto) => Promise<string>) => Promise<string>

// 失败只拒绝当前工作，后续工作仍可执行；调用方负责显示各自的保存错误。
export function createCanvasSaveQueue() {
  let tail: Promise<unknown> = Promise.resolve()
  return {
    // 回调包含保存及其必要后续操作，避免生成受理前被后续保存覆盖引用。
    run<T>(work: () => Promise<T>): Promise<T> {
      const current = tail.then(work)
      tail = current.catch(() => undefined)
      return current
    },
  }
}
