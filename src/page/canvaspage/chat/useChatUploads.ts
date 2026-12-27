// 管理会话附件的临时预览、逐项取消和上传结果；本地地址不进入可发送引用或持久化数据。
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import { selectedCanvasResult } from '../canvasContent'
import React from 'react'
import { uploadMediaFiles } from '@/lib/assets/mediaUploadService'
import { CHAT_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { identifyMedia } from '@/lib/assets/mediaValidation'
import { createUuid } from '@/lib/uuid'
import { useUIStore } from '@/stores/uiStore'
import { useAuth } from '@/stores/authStore'
import type { ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import type { ChatAttachmentItem, ChatReferenceMedia } from './ChatAttachments'
import { classifyUploadedFile } from './attachedDocs'
import { showChatError } from './chatErrorPresentation'
import { chatStorageKey } from './chatStorage'
import { projectUnplacedCanvasResourceNodes } from '../import/canvasResourceNodes'
import { collectChatMaterials, reserveChatMaterialOrder } from './chatMaterialOrder'

export type ChatUploadInput = {
  locked: boolean
  addLocked: boolean
  currentSessionId: string
  fileInputRef: React.RefObject<HTMLInputElement | null>
  updateSessionRuntime: (tabId: string, updater: (current: ChatSessionRuntimeState) => ChatSessionRuntimeState) => void
}
type UploadEntry = {
  item: ChatAttachmentItem
  file: File
  tabId: string
  scope: string
  controller: AbortController
  localUrl: string
}

// 只释放本 Hook 创建的临时地址；关闭预览后也不会影响已托管资源。
function releasePreview(entry: UploadEntry) {
  if (entry.localUrl) URL.revokeObjectURL(entry.localUrl)
  entry.localUrl = ''
}

// 聊天媒体按画布场景上传；失败项保留供删除，批次前置错误原文进入会话提示，不取消正在生成的任务。
export function useChatUploads(input: ChatUploadInput) {
  const projectId = useUIStore(state => state.currentProject?.id || '')
  const flowId = useUIStore(state => state.currentFlow.id || '')
  useAuth(state => state.user)
  const scope = chatStorageKey('scope', projectId, flowId)
  const entries = React.useRef(new Map<string, UploadEntry>())
  const batches = React.useRef(new Map<AbortController, string>())
  const [, refresh] = React.useReducer((value: number) => value + 1, 0)
  const mounted = React.useRef(false)

  React.useEffect(() => {
    mounted.current = true
    refresh()
    return () => {
      mounted.current = false
      batches.current.forEach((_tabId, controller) => controller.abort())
      batches.current.clear()
      entries.current.forEach(entry => { entry.controller.abort(); releasePreview(entry) })
      entries.current.clear()
    }
  }, [scope])

  // 同步移除身份再取消网络，防止迟到回调将已删除条目重新加入附件。
  const removeUpload = (key: string) => {
    const entry = entries.current.get(key)
    if (!entry || entry.tabId !== input.currentSessionId || input.locked) return
    entries.current.delete(key)
    entry.controller.abort()
    releasePreview(entry)
    refresh()
  }

  // 每次选择按文件顺序预留序号并清空输入；申请传 isCanva=true，格式不符整批拒绝并展示错误原文。
  const onUploadReferenceFiles = async (files: FileList | null) => {
    const tabId = input.currentSessionId
    if (!files?.length || input.addLocked || !tabId) return
    const selectedFiles = Array.from(files)
    if (input.fileInputRef.current) input.fileInputRef.current.value = ''
    const batch = new AbortController()
    batches.current.set(batch, tabId)
    const added: UploadEntry[] = []
    const preparedEntries = new Map<string, UploadEntry>()
    // 同时检查身份与取消状态，离开画布后结果不能回写旧草稿。
    const isCurrent = () => {
      const current = useUIStore.getState()
      return mounted.current && !batch.signal.aborted && scope === chatStorageKey('scope', current.currentProject?.id || '', current.currentFlow.id || '')
    }
    // 本地预览只表示用户选中的文件；错误状态不能伪装成成功引用。
    const markFailed = (entry: UploadEntry, message: string) => {
      if (!entries.current.has(entry.item.key) || entry.controller.signal.aborted) return
      entry.item = { ...entry.item, uploadStatus: 'failed', error: message.replace(/，可重试获取结果$/, '，请删除后重新选择文件') }
    }
    try {
      // MIME 的大类不足以判断可上传格式（例如 video/webm）；复用公共后缀与 MIME 规则，避免先展示失败条目。
      const classified = selectedFiles.map(file => {
        const media = identifyMedia(file, CHAT_MEDIA_UPLOAD_POLICY)
        if (media) return { kind: media.kind, file }
        const item = classifyUploadedFile(file)
        return item.kind === 'doc' ? item : { kind: 'unsupported' as const, file }
      })
      // 文本节点来源待 B09 确认，在加入阶段明确拒绝，避免留下无法发送的附件。
      if (classified.some(item => item.kind === 'doc')) throw new Error('文本附件暂不支持发送，请将内容粘贴到正文')
      const unsupported = classified.filter(item => item.kind === 'unsupported')
      if (unsupported.length) throw new Error(`本批文件未上传，文件格式不支持或 MIME 与后缀不匹配：${unsupported.map(item => item.file.name).join('、')}`)
      for (const item of classified) {
        if (item.kind !== 'image' && item.kind !== 'video' && item.kind !== 'audio') continue
        const localUrl = URL.createObjectURL(item.file)
        const entry: UploadEntry = { file: item.file, localUrl, tabId, scope, controller: new AbortController(),
          item: { key: createUuid(), addedOrder: reserveChatMaterialOrder(), kind: item.kind, label: item.file.name, url: localUrl, uploadStatus: 'uploading' } }
        entries.current.set(entry.item.key, entry)
        added.push(entry)
      }
      refresh()
      if (!isCurrent()) return
      const ui = useUIStore.getState()
      await uploadMediaFiles(added.map(entry => entry.file), {
        policy: CHAT_MEDIA_UPLOAD_POLICY, signal: batch.signal,
        context: { is_canva: true, project_id: ui.currentProject?.id || undefined, canvas_id: ui.currentFlow.id || undefined,
          canvas_name: ui.currentFlow.name, session_id: tabId },
        onPrepared: prepared => {
          prepared.forEach((file, index) => preparedEntries.set(file.id, added[index]))
        },
        getItemSignal: file => preparedEntries.get(file.id)?.controller.signal,
        // 完成后只接纳当前会话尚未取消的上传，读取完整节点及当前结果的审核标记。
        onItemComplete: outcome => {
          const entry = preparedEntries.get(outcome.id)
          if (!isCurrent() || !entry || !entries.current.has(entry.item.key) || entry.controller.signal.aborted) return
          if (!outcome.ok) markFailed(entry, outcome.error.message)
          else {
            const media = outcome.media
            let canvasNode: ReturnType<typeof projectUnplacedCanvasResourceNodes>[number]
            try {
              const graph = media.canvasGraph as { nodes?: unknown[] } | undefined
              // 上传时只读取素材引用，发送时再按全部附件的最终顺序排版。
              const projected = projectUnplacedCanvasResourceNodes(graph?.nodes ?? [], [])
              if (projected.length !== 1 || projected[0].data.kind !== media.kind) throw new Error('上传结果的画布节点类型无效')
              canvasNode = projected[0]
            } catch (error) {
              markFailed(entry, error instanceof Error ? error.message : '上传结果缺少画布节点')
              refresh()
              return
            }
            const selected = selectedCanvasResult(canvasNode.data)
            const resultUrl = selected && typeof selected.http_url === 'string' ? selected.http_url : ''
            if (!resultUrl) { markFailed(entry, '上传结果缺少主素材 http_url'); refresh(); return }
            // 会话上传已请求画布结果；附件地址与缩略图也只取该节点当前主结果。
            const ref: ChatReferenceMedia = { key: entry.item.key, addedOrder: entry.item.addedOrder, kind: media.kind, label: String(canvasNode.data.label),
              url: resultUrl, storageUrl: typeof selected?.url === 'string' ? selected.url : undefined,
              thumbnailUrl: typeof selected?.thumbnail_url === 'string' ? selected.thumbnail_url : undefined,
              assetId: typeof selected?.asset_id === 'string' ? selected.asset_id : undefined, isAssetRegistered: readAssetRegistered(selected), canvasGraph: media.canvasGraph, uploadResult: media.uploadResult }
            entry.item = ref
            input.updateSessionRuntime(tabId, current => ({ ...current, manualReferences: [...current.manualReferences, ref] }))
            releasePreview(entry)
          }
          refresh()
        },
      })
    } catch (error) {
      if (isCurrent()) {
        const message = error instanceof Error ? error.message : '上传失败'
        added.forEach(entry => markFailed(entry, message))
        if (!added.length) showChatError(tabId, message)
      }
    } finally {
      batches.current.delete(batch)
      if (mounted.current) refresh()
    }
  }

  const currentEntries = [...entries.current.values()].filter(entry => entry.scope === scope && entry.tabId === input.currentSessionId)
  const pending = currentEntries.filter(entry => entry.item.uploadStatus).map(entry => entry.item)
  const refsLoading = [...batches.current.values()].includes(input.currentSessionId)
  // 占位与成功引用共用加入序号，接收处合并 Entity 时继续使用相同的去重和排序规则。
  const attachmentItems = (references: ChatReferenceMedia[]): ChatAttachmentItem[] => {
    return collectChatMaterials([...references, ...pending])
  }
  return { onUploadReferenceFiles, removeUpload, refsLoading, uploadsBlocked: refsLoading || pending.length > 0, attachmentItems }
}
