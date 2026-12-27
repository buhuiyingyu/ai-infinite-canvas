// 为聊天生成清单订阅当前画布的任务终态，进度百分比仍由结果行单独订阅。
import { useShallow } from 'zustand/react/shallow'
import type { MuseGenerationChecklist, MuseMediaPart } from '@/api/museChatProtocol'
import { canvasJobRecordKey } from '@/page/canvaspage/runner/canvasJobs'
import { useCanvasJobStore, type CanvasJobRecord } from '@/stores/canvasJobStore'
import { useUIStore } from '@/stores/uiStore'

// 历史卡也订阅当前节点的任务终态。原清单的订阅只为尚无画布状态的行提供回执。
export function useChecklistTerminalJobs(card: MuseGenerationChecklist, media: MuseMediaPart[], canvasJobs: ReadonlyMap<string, string>,
  nodeJobs: ReadonlyArray<string | undefined>) {
  const canvasProjectId = useUIStore(state => state.currentProject?.id)
  const canvasFlowId = useUIStore(state => state.currentFlow.id)
  const keys = new Set<string>()
  if (canvasProjectId && canvasFlowId) {
    const scope = { canvasProjectId, canvasFlowId }
    for (const jobId of nodeJobs) if (jobId) keys.add(canvasJobRecordKey(scope, jobId))
    if (!card.read_only && (card.status === 'confirmed' || canvasJobs.size)) {
      for (const jobId of canvasJobs.values()) keys.add(canvasJobRecordKey(scope, jobId))
      for (const output of card.outputs ?? []) {
        if (output.job_id) keys.add(canvasJobRecordKey(scope, output.job_id))
      }
      for (const part of media) {
        if (part.checklist_id === card.checklist_id && part.version === card.version) keys.add(canvasJobRecordKey(scope, part.job_id))
      }
    }
  }
  return useCanvasJobStore(useShallow(state => {
    const jobs = new Map<string, CanvasJobRecord>()
    for (const key of keys) {
      const job = state.records[key]
      if (job?.state === 'success' || job?.state === 'failed' || job?.state === 'cancelled') jobs.set(job.jobId, job)
    }
    return jobs
  }))
}
