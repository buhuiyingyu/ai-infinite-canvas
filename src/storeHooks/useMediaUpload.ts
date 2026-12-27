// 协调受控媒体列表的整批添加、名额占用和单项操作，上传阶段仍读取已有上传 store。
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useUploadRuntimeStore, type UploadStatus } from '@/stores/uploadRuntimeStore'
import { useAuth } from '@/stores/authStore'
import { mediaAbortError, normalizeMediaError, type MediaUploadPolicy, type PreparedMediaFile } from '@/lib/assets/mediaValidation'
import {
  MediaBatchValidationError, uploadMediaFiles,
  type MediaResultPolicy, type MediaUploadContext, type MediaUploadOutcome, type MediaUploadReceipt, type UploadedMedia,
} from '@/lib/assets/mediaUploadService'

export type MediaUploadJob = PreparedMediaFile & { outcome?: MediaUploadOutcome }
export type UseMediaUploadInput = {
  value: UploadedMedia[]
  onChange: Dispatch<SetStateAction<UploadedMedia[]>>
  policy: MediaUploadPolicy
  context?: MediaUploadContext
  disabled?: boolean
  resultPolicy?: MediaResultPolicy
  requestTimeoutMs?: number
}

// 合并尚待父组件确认的成功回执，避免异步状态更新间隙丢失数量占用。
function completedMedia(value: UploadedMedia[], jobs: MediaUploadJob[]): UploadedMedia[] {
  const items = new Map(value.map(item => [item.id, item]))
  for (const job of jobs) if (job.outcome?.ok && !items.has(job.id)) items.set(job.id, job.outcome.media)
  return [...items.values()]
}

// 成功项与所有在途项按客户端条目身份取并集；失败项不占名额。
function occupiedMediaCount(value: UploadedMedia[], jobs: MediaUploadJob[]): number {
  const ids = new Set(value.map(item => item.id))
  for (const job of jobs) if (!job.outcome || job.outcome.ok) ids.add(job.id)
  return ids.size
}

// 统一文件入口、批内顺序与名额管理；is_canva 变化同样切换作用域，阻止旧场景结果迟到回写。
export function useMediaUpload(input: UseMediaUploadInput) {
  const [jobs, setJobs] = useState<MediaUploadJob[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [errorTitle, setErrorTitle] = useState('本批文件未上传，请检查以下问题：')
  const [validating, setValidating] = useState(false)
  const handles = useUploadRuntimeStore(state => state.handlesById)
  const sessionVersion = useAuth(state => state.sessionVersion)
  const userId = useAuth(state => state.user?.id)
  const tenantId = useAuth(state => state.user?.tenant_id)
  const jobsRef = useRef(jobs)
  const latest = useRef(input)
  latest.current = input
  const checking = useRef(false)
  const controllers = useRef(new Set<AbortController>())
  const generation = useRef(0)
  const mounted = useRef(false)
  const contextKey = JSON.stringify([input.context?.project_id, input.context?.canvas_id, input.context?.session_id, input.context?.is_canva ?? false, sessionVersion, userId, tenantId])
  const latestContextKey = useRef(contextKey)
  latestContextKey.current = contextKey

  // 同步更新条目引用，使下一批校验不必等待 React 完成渲染。
  const changeJobs = (update: (current: MediaUploadJob[]) => MediaUploadJob[]) => {
    const next = update(jobsRef.current)
    jobsRef.current = next
    setJobs(next)
  }

  useEffect(() => {
    mounted.current = true
    checking.current = false
    changeJobs(() => [])
    setErrors([])
    setValidating(false)
    return () => {
      // 清理版本先推进，已返回但尚未回写的旧作用域结果也不能进入新列表。
      mounted.current = false
      generation.current += 1
      controllers.current.forEach(controller => controller.abort())
      controllers.current.clear()
    }
  }, [contextKey])

  useEffect(() => {
    // 父组件已经接收成功项后释放其 File 引用，只保留受控列表中的持久化结果。
    const acknowledged = new Set(input.value.map(item => item.id))
    if (jobsRef.current.some(job => job.outcome?.ok && acknowledged.has(job.id))) {
      changeJobs(current => current.filter(job => !(job.outcome?.ok && acknowledged.has(job.id))))
    }
  }, [input.value])

  // 预检释放独立于整批传输完成，按选择顺序插入可能分多轮就绪的成功项。
  const addFiles = async (files: readonly File[], resume?: MediaUploadReceipt) => {
    if (!files.length || latest.current.disabled || checking.current || !mounted.current) return
    checking.current = true
    setValidating(true)
    setErrors([])
    const controller = new AbortController()
    controllers.current.add(controller)
    const version = generation.current
    const scope = latestContextKey.current
    const start = latest.current
    const auth = useAuth.getState()
    const policyKey = JSON.stringify(start.policy)
    const batchOrder = new Map<string, number>()
    let released = false
    // 只允许原挂载和原项目、画布、会话接收异步结果。
    const isCurrent = () => {
      const current = useAuth.getState()
      return mounted.current && generation.current === version && latestContextKey.current === scope
        && current.sessionVersion === auth.sessionVersion && current.user?.id === auth.user?.id && current.user?.tenant_id === auth.user?.tenant_id
    }
    // 每个批次只释放一次自己的预检锁。
    const releaseCheck = () => {
      if (released) return
      released = true
      if (isCurrent()) { checking.current = false; setValidating(false) }
    }
    try {
      await uploadMediaFiles(files, {
        policy: start.policy, context: start.context, resultPolicy: start.resultPolicy, requestTimeoutMs: start.requestTimeoutMs,
        signal: controller.signal, resume,
        occupiedCount: () => occupiedMediaCount(latest.current.value, jobsRef.current),
        onPrepared: prepared => {
          if (!isCurrent()) throw mediaAbortError()
          if (JSON.stringify(latest.current.policy) !== policyKey) throw new Error('上传规则已变化，请重新选择文件')
          // 全批同步占位后才解开添加锁，后续批次会看到尚未开始传输的排队项。
          prepared.forEach((item, index) => batchOrder.set(item.id, index))
          changeJobs(current => [...current.filter(job => !batchOrder.has(job.id)), ...prepared])
          releaseCheck()
        },
        onItemComplete: outcome => {
          if (!isCurrent()) return
          changeJobs(current => current.map(job => job.id === outcome.id ? { ...job, outcome } : job))
          // 查询可能分多轮返回，将迟到项插在本批排在它后面的首个成功项之前，保留其他批次的相对位置。
          if (outcome.ok) latest.current.onChange(current => {
            if (!isCurrent() || current.some(item => item.id === outcome.id)) return current
            const index = batchOrder.get(outcome.id)!
            const next = current.findIndex(item => (batchOrder.get(item.id) ?? -1) > index)
            if (next < 0) return [...current, outcome.media]
            return [...current.slice(0, next), outcome.media, ...current.slice(next)]
          })
        },
      })
    } catch (error) {
      if (isCurrent() && normalizeMediaError(error).name !== 'AbortError') {
        setErrorTitle(error instanceof MediaBatchValidationError ? '本批文件未上传，请检查以下问题：' : '上传遇到问题：')
        setErrors(error instanceof MediaBatchValidationError ? error.issues.map(issue => `${issue.fileName ? `${issue.fileName}：` : ''}${issue.message}`)
          : [normalizeMediaError(error).message])
      }
    } finally {
      releaseCheck()
      controllers.current.delete(controller)
    }
  }

  // 删除仅影响当前列表；在途项不开放删除，不向资产服务或画布发送删除操作。
  const removeItem = (id: string) => {
    if (latest.current.disabled) return
    const job = jobsRef.current.find(item => item.id === id)
    if (job && !job.outcome) return
    changeJobs(current => current.filter(item => item.id !== id))
    latest.current.onChange(current => current.filter(item => item.id !== id))
  }

  // 失败项重新预检并检查名额；已有传输回执时只重试结果获取。
  const retryItem = (id: string) => {
    const job = jobsRef.current.find(item => item.id === id)
    if (!job || !job.outcome || job.outcome.ok) return
    void addFiles([job.file], job.outcome.receipt)
  }

  const media = completedMedia(input.value, jobs)
  const occupiedCount = occupiedMediaCount(input.value, jobs)
  const limit = input.policy.mode === 'single' ? 1 : input.policy.maxCount
  const pending = jobs.filter(job => !job.outcome?.ok).map(job => ({
    id: job.id, fileName: job.file.name, kind: job.kind,
    status: (job.outcome && !job.outcome.ok ? job.outcome.canceled ? 'canceled' : 'failed' : handles[job.id]?.status ?? 'queued') as UploadStatus,
    error: job.outcome && !job.outcome.ok ? job.outcome.error.message : null,
  }))
  return { media, pending, errors, errorTitle, validating, occupiedCount,
    atLimit: limit !== undefined && occupiedCount >= limit, limit, addFiles, removeItem, retryItem }
}
