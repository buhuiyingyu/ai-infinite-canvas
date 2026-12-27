// 协调首页草稿、即时上传、主体转换和一次性画布交接。
import { displayChatAttachment, reconcileComposerMentions } from '@/page/canvaspage/chat/chatComposerMaterials'
import React from 'react'
import { useNavigate } from 'react-router'
import { buildStudioUrl } from '@/app/routes'
import { createUuid, createUuidV7 } from '@/lib/uuid'
import { useAuth } from '@/stores/authStore'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useHomeChatEntryStore, type HomeChatComposerSnapshot } from '@/stores/homeChatEntryStore'
import { useChatModelSelection } from '@/page/canvaspage/chat/useChatModelSelection'
import { countMediaKinds } from '@/lib/models/canvasModelAvailability'
import { pickChatSkill } from '@/page/canvaspage/chat/chatSkillActions'
import type { SkillItem } from '@/api/skills'
import type { EntityPageItem } from '@/api/entity'
import { uploadMediaFiles } from '@/lib/assets/mediaUploadService'
import { CHAT_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { identifyMedia } from '@/lib/assets/mediaValidation'
import { projectUnplacedCanvasResourceNodes } from '@/page/canvaspage/import/canvasResourceNodes'
import { readChatNodeReference } from '@/page/canvaspage/chat/chatNodeReference'
import { convertChatResources } from '@/page/canvaspage/chat/chatReferencePreparation'
import { readChatAuditDisplay } from '@/page/canvaspage/chat/chatAuditMaterials'
import type { ChatAttachmentItem } from '@/page/canvaspage/chat/ChatAttachments'
import type { CanvasChatSession } from '@/api/projectChat'
import { listChatMaterials } from '@/page/canvaspage/chat/mention/chatMentionMaterials'
import { buildUserAttachedAssets } from '@/page/canvaspage/chat/chatMessageRuntime'
import { CHAT_SUBMISSION_RETRY_WINDOW_MS, clearPendingChatSubmission, readChatRecoveryState, updateChatSubmission, writePendingChatSubmission } from '@/page/canvaspage/chat/chatRunRecovery'
import { acceptHomeChat, ensureHomeChatSession, prepareHomeChatRequest, type HomeProjectProgress } from './homeChatSubmission'
import { withChatWindowLock } from '@/page/canvaspage/chat/chatWindowSync'
import { chatStorageKey } from '@/page/canvaspage/chat/chatStorage'

type Upload = { key: string; item: ChatAttachmentItem }

// 首页仅展示素材已有的审核标记；发送冻结配置，清空后丢弃迟到上传／转换结果。
export function useHomeChatComposer() {
  const navigate = useNavigate()
  const [tabId] = React.useState(() => `home:${createUuid()}`)
  const runtime = useAiChatRuntimeStore(state => state.runtimeBySessionId[tabId])
  const userId = useAuth(state => state.user?.id)
  const [busy, setBusy] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')
  const [uncertain, setUncertain] = React.useState(false)
  const [uploads, setUploads] = React.useState<Upload[]>([])
  const [uploadingCount, setUploadingCount] = React.useState(0)
  const uploadsInFlight = React.useRef(0)
  const [preparingEntities, setPreparingEntities] = React.useState(0)
  const entitiesInFlight = React.useRef(new Set<string>())
  const attachmentOrder = React.useRef(new Map<string, number>())
  const nextAttachmentOrder = React.useRef(0)
  const clearVersion = React.useRef(0)
  const progress = React.useRef<HomeProjectProgress>({ operationId: createUuidV7(), name: '未命名项目' })
  const sessionPromise = React.useRef<Promise<CanvasChatSession> | null>(null)
  const pendingOperation = React.useRef(false)
  const frozenComposer = React.useRef<{ requestId: string; composer: HomeChatComposerSnapshot } | null>(null)
  const lifetime = React.useRef(new AbortController())
  React.useEffect(() => {
    lifetime.current = new AbortController()
    useAiChatRuntimeStore.getState().activateSession(tabId)
    // 仅初始化首页草稿，不改变画布会话的默认模式或用户后续手动选择。
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current, composerMode: 'agent' }))
    return () => {
      lifetime.current.abort()
      if (useAiChatRuntimeStore.getState().currentSessionId === tabId) useAiChatRuntimeStore.getState().clearCurrentSession()
    }
  }, [tabId])
  React.useEffect(() => { if (userId) void useCanvasModelCatalogStore.getState().loadForUser(userId) }, [userId])
  const mode = runtime?.composerMode ?? 'agent'
  const selection = runtime?.composerSelections[mode === 'image' ? 'image' : 'video'] ?? { modelId: '', capabilityKey: '', values: {} }
  const locked = Boolean(busy) || uncertain
  // 上传占位与成功结果沿用同一身份；按加入时序排列，避免异步完成后跳到列表末尾。
  const compareAttachmentOrder = (a: { key: string }, b: { key: string }) => (attachmentOrder.current.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (attachmentOrder.current.get(b.key) ?? Number.MAX_SAFE_INTEGER)
  const media = React.useMemo(() => [...(runtime?.manualReferences ?? []), ...(runtime?.selectedEntities.map(item => item.reference) ?? [])].sort(compareAttachmentOrder), [runtime?.manualReferences, runtime?.selectedEntities])
  // 素材条和正文引用使用相同的登记状态，切换创作模式不发起审核。
  const attachments = React.useMemo(() => [
    ...media.map(displayChatAttachment), ...uploads.map(item => item.item),
  ].sort(compareAttachmentOrder), [media, uploads])
  // 上传占位与成功引用沿用同一 key，只计数一次；未就绪上传仍单独阻止发送。
  const models = useChatModelSelection(tabId, mode, selection, locked,
    countMediaKinds(new Map(attachments.map(item => [item.key, item.kind])).values()))
  const materials = React.useMemo(() => listChatMaterials(attachments, []), [attachments])
  // 素材条保留原名，编号只由正文引用携带。
  React.useEffect(() => {
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => reconcileComposerMentions(current, materials))
  }, [tabId, materials])
  // 并发上传共用一次项目／会话准备；失败后清除 Promise，重试继续复用已创建项目。
  const ensureSession = async () => {
    const pending = sessionPromise.current ?? ensureHomeChatSession(progress.current)
    sessionPromise.current = pending
    try { return await pending }
    catch (cause) { if (sessionPromise.current === pending) sessionPromise.current = null; throw cause }
  }
  // 每次提交、上传或主体转换开始时独立记录页面和登录会话，避免迟到结果写入新草稿。
  const captureOperation = () => {
    const signal = lifetime.current.signal
    const authVersion = useAuth.getState().sessionVersion
    // 同一账号重新登录后用户 ID 可能不变，仍需核对登录版本。
    const isCurrent = () => {
      if (signal.aborted) return false
      const auth = useAuth.getState()
      return auth.user?.id === userId && auth.sessionVersion === authVersion
    }
    return { signal, isCurrent }
  }
  // 提交独占操作锁覆盖建项目及等待受理；上传和 Entity 准备不锁编辑器。
  const run = async (label: string, operation: (signal: AbortSignal, isCurrent: () => boolean) => Promise<void>) => {
    if (pendingOperation.current || lifetime.current.signal.aborted) return
    pendingOperation.current = true; setBusy(label); setError('')
    setSubmitting(true)
    const { signal, isCurrent } = captureOperation()
    try { await operation(signal, isCurrent) }
    catch (cause) { if (isCurrent()) setError(cause instanceof Error ? cause.message : '操作失败，请重试') }
    finally { pendingOperation.current = false; if (isCurrent()) { setBusy(''); setSubmitting(false) } }
  }
  // 上传批次可并行加入会话；失败项保留供移除，批次未完成前始终禁止发送。
  const upload = async (files: File[]) => {
    if (!files.length || locked || pendingOperation.current || lifetime.current.signal.aborted) return
    const classified = files.map(file => ({ file, media: identifyMedia(file, CHAT_MEDIA_UPLOAD_POLICY) }))
    if (classified.some(item => !item.media)) { setError('本批文件未上传：仅支持 PNG、JPEG、WebP、MP4、MP3、WAV，请检查文件格式'); return }
    setError('')
    const entries: Upload[] = classified.map(({ file, media }) => {
      const key = createUuid()
      attachmentOrder.current.set(key, nextAttachmentOrder.current++)
      return { key, item: { key, kind: media!.kind, label: file.name, url: '', uploadStatus: 'uploading' } }
    })
    uploadsInFlight.current += 1
    setUploadingCount(uploadsInFlight.current)
    setUploads(previous => [...previous, ...entries])
    const { signal, isCurrent } = captureOperation()
    try {
      const session = await ensureSession()
      if (!isCurrent()) return
      const mapping = new Map<string, Upload>()
      await uploadMediaFiles(files, { policy: CHAT_MEDIA_UPLOAD_POLICY, signal,
        context: { is_canva: true, project_id: session.projectId, canvas_id: session.flowId, canvas_name: progress.current.canvasName, session_id: session.sessionId },
        onPrepared: prepared => prepared.forEach((file, index) => mapping.set(file.id, entries[index])),
        onItemComplete: outcome => {
          if (!isCurrent()) return
          const entry = mapping.get(outcome.id)
          // 上传中移除的条目不能因迟到成功结果重新进入会话。
          if (!entry || !attachmentOrder.current.has(entry.key)) return
          try {
            if (!outcome.ok) throw outcome.error
            const graph = outcome.media.canvasGraph as { nodes?: unknown[] } | undefined
            // 首页先收集引用，发送快照统一确定新素材在画布上的位置。
            const nodes = projectUnplacedCanvasResourceNodes(graph?.nodes ?? [], [])
            if (nodes.length !== 1 || nodes[0].data.kind !== outcome.media.kind || !outcome.media.uploadResult) throw new Error('上传结果缺少完整画布节点或上传回执')
            const ref = readChatNodeReference(nodes[0])
            if (!ref) throw new Error('上传节点不能作为会话素材')
            useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current, manualReferences: [...current.manualReferences,
              { ...ref, key: entry.key, nodeId: undefined, canvasGraph: outcome.media.canvasGraph, uploadResult: outcome.media.uploadResult }] }))
            setUploads(previous => previous.filter(item => item.key !== entry.key))
          } catch (cause) {
            const message = cause instanceof Error ? cause.message : '上传失败'
            setUploads(previous => previous.map(item => item.key === entry.key ? { ...item, item: { ...item.item, uploadStatus: 'failed', error: message } } : item))
          }
        },
      })
    } catch (cause) {
      if (!isCurrent()) return
      const message = cause instanceof Error ? cause.message : '上传失败'
      setUploads(previous => previous.map(item => entries.some(entry => entry.key === item.key) ? { ...item, item: { ...item.item, uploadStatus: 'failed', error: message } } : item))
    } finally {
      uploadsInFlight.current -= 1
      if (isCurrent()) setUploadingCount(uploadsInFlight.current)
    }
  }
  // 每次点击都转换为独立节点；清空前发起的转换不再追加回草稿，不按主体业务 ID 去重。
  const addEntity = async (entity: EntityPageItem) => {
    if (locked || pendingOperation.current || lifetime.current.signal.aborted) return
    const addedOrder = nextAttachmentOrder.current++
    const version = clearVersion.current
    entitiesInFlight.current.add(String(addedOrder))
    setPreparingEntities(entitiesInFlight.current.size)
    setError('')
    const { isCurrent } = captureOperation()
    try {
      const references = await convertChatResources([], [entity.entity_id], [])
      if (!isCurrent() || version !== clearVersion.current) return
      references.forEach(reference => attachmentOrder.current.set(reference.key, addedOrder))
      useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current, selectedEntities: [...current.selectedEntities, ...references.map(reference => ({ reference }))] }))
    } catch (cause) { if (isCurrent() && version === clearVersion.current) setError(cause instanceof Error ? cause.message : '操作失败，请重试') }
    finally {
      entitiesInFlight.current.delete(String(addedOrder))
      if (isCurrent()) setPreparingEntities(entitiesInFlight.current.size)
    }
  }
  // 移除只影响当前草稿；在途上传的迟到结果按排序身份丢弃，不删除服务端资源。
  const remove = (key: string) => {
    if (locked) return
    attachmentOrder.current.delete(key)
    setUploads(previous => previous.filter(item => item.key !== key))
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current,
      manualReferences: current.manualReferences.filter(item => item.key !== key), selectedEntities: current.selectedEntities.filter(item => item.reference.key !== key) }))
  }
  // 清空当前首页素材并作废在途条目；保留正文、Skill、模型和已准备的会话身份，不删除服务端资源。
  const clearReferences = () => {
    if (locked) return
    clearVersion.current += 1
    attachmentOrder.current.clear()
    setUploads([])
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current,
      manualReferences: [], selectedEntities: [], attachedDocs: [], museMentions: [],
    }))
  }
  // 使用画布单 Skill 选择规则，必要时由共享逻辑切换至 Agent。
  const pickSkill = (skill: SkillItem) => { if (!locked) pickChatSkill(tabId, skill) }
  // 模式切换保留 Skill；与画布一致由 Chat 接口校验业务适用性。
  const setMode = (next: typeof mode) => {
    if (!locked && runtime) useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current, composerMode: next }))
  }
  const materialLimitReason = models.materialLimitReason
  const canSend = Boolean(runtime && !locked && !uploadingCount && !preparingEntities && !uploads.length && !materialLimitReason && (runtime.draft.trim() || media.length || runtime.selectedSkills.length))
  // 准备好素材后冻结请求；重试只在原创建时间有效且未超期时发送同次快照，匹配 initial 后交接导航。
  const send = async (retry = false) => {
    if ((!retry && (!canSend || uploadsInFlight.current > 0 || entitiesInFlight.current.size > 0)) || !runtime) return
    await run('正在准备会话…', async (signal, isCurrent) => {
      const session = await ensureSession()
      if (!isCurrent()) return
      // 首页冻结与提交也持有画布共用会话锁，避免另一窗口同时改写该事务。
      await withChatWindowLock(chatStorageKey('submit-lock', session.sessionId), async () => {
        let pending = readChatRecoveryState(session.sessionId).pendingSubmission
        if (retry) {
          const now = Date.now()
          // 时间依据丢失不能补成当前时间，否则会重新开放幂等窗口；拒绝时保留原事务。
          if (pending && (!Number.isFinite(pending.createdAt) || pending.createdAt > now)) throw new Error('原请求时间无效，请进入项目核对对话记录')
          if (!pending || now - pending.createdAt >= CHAT_SUBMISSION_RETRY_WINDOW_MS) throw new Error('原请求已超出重试窗口，请进入项目核对对话记录')
        }
        if (!pending) {
          const prepared = prepareHomeChatRequest(runtime, media, session, createUuid())
          if (!isCurrent()) return
          writePendingChatSubmission(prepared.payload, { text: runtime.draft, skills: runtime.selectedSkills.map(({ key, name }) => ({ key, name })), skillRefs: prepared.payload.skillRefs,
            museRefs: prepared.payload.museRefs, assets: buildUserAttachedAssets(media.map(item => ({ ...item, ...readChatAuditDisplay(item) }))) }, prepared.referenceNodes)
          pending = readChatRecoveryState(session.sessionId).pendingSubmission
          frozenComposer.current = { requestId: prepared.payload.requestId, composer: prepared.composer }
        }
        if (!pending) throw new Error('提交记录读取失败')
        const snapshot = frozenComposer.current
        if (snapshot?.requestId !== pending.payload.requestId) throw new Error('首页配置快照已失效，请进入项目核对对话记录')
        updateChatSubmission(session.sessionId, pending.payload.requestId, { phase: 'posting' })
        setBusy('正在发送…')
        try {
          const entry = await acceptHomeChat(pending.payload, signal)
          if (!isCurrent()) return
          useHomeChatEntryStore.getState().setEntry({ ...entry, composer: snapshot.composer })
          frozenComposer.current = null
          navigate(buildStudioUrl(entry))
        } catch (cause) {
          if (!isCurrent()) return
          const status = (cause as { status?: number }).status
          if (status && status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
            clearPendingChatSubmission(session.sessionId, pending.payload.requestId); setUncertain(false)
          } else setUncertain(true)
          throw cause
        }
      })
    })
  }
  return { tabId, runtime, mode, selection, models, busy, submitting, error, uncertain, locked, canSend, materialLimitReason, attachments, materials, uploads, uploadingCount, preparingEntities,
    upload, remove, clearReferences, addEntity, pickSkill, setMode, send }
}
