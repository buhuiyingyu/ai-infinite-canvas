// 管理主动加入的 nodeId 引用和待落图附件，保留来源身份。
import { setChatInsertionSource } from './canvasInsertion'
import React from 'react'
import { toast } from '@/components/toast'
import { useRFStore } from '@/stores/canvasStore'
import type { ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import { ADD_NODE_TO_CHAT_EVENT, type AddNodeToChatDetail } from '../nodes/function/add-to-chat'
import { readChatNodeReference } from './chatNodeReference'
import { useChatUploads } from './useChatUploads'
import { saveTextNodeChanges } from '../nodes/function/text-edit'
import { reserveChatMaterialOrder } from './chatMaterialOrder'

type Input = {
  locked: boolean
  addLocked: boolean
  currentSessionId: string
  manualReferences: ChatSessionRuntimeState['manualReferences']
  fileInputRef: React.RefObject<HTMLInputElement | null>
  updateSessionRuntime: (tabId: string, updater: (current: ChatSessionRuntimeState) => ChatSessionRuntimeState) => void
}

// 组只展开直属成员。按画布顺序一次筛选，避免同一节点既被直接框选又随组重复加入。
function resolveChatTargets(detail: AddNodeToChatDetail) {
  const { nodes } = useRFStore.getState()
  const node = 'nodeId' in detail ? nodes.find(item => item.id === detail.nodeId) : undefined
  if ('nodeId' in detail && !node) return null
  if (node && node.type !== 'groupNode') return { node, scope: '', targets: [node] }
  const groupIds = new Set('selection' in detail ? detail.groupIds : [detail.nodeId])
  const targets = nodes.filter(item => item.type !== 'groupNode' && (
    (!node && item.selected) || (item.parentId && groupIds.has(item.parentId))
  ))
  return { node, groupIds, scope: node ? '组内' : '选区内', targets }
}

// 组合主动引用与上传预览，来源失效时撤下旧预览和送审地址，不改变节点或本轮快照。
export function useChatReferences(input: Input) {
  const nodes = useRFStore(state => state.nodes)
  const uploads = useChatUploads(input)
  const latest = React.useRef(input)
  latest.current = input
  const referenceMedia = React.useMemo(() => {
    const manual = input.manualReferences.map(ref => {
      if (!ref.nodeId) return ref
      const node = nodes.find(node => node.id === ref.nodeId)
      // 失效引用仍保留身份，同时清除旧素材的存储地址和预览信息。
      if (!node) return { ...ref, url: '', storageUrl: undefined, thumbnailUrl: undefined, textContent: undefined, auditViews: undefined, entityFunctionType: undefined, label: '节点已删除' }
      const updated = readChatNodeReference(node)
      return updated ? { ...updated, addedOrder: ref.addedOrder } : { ...ref, url: '', storageUrl: undefined, thumbnailUrl: undefined, auditViews: undefined, entityFunctionType: undefined }
    })
    return [...new Map(manual.map(ref => [ref.nodeId ? `node:${ref.nodeId}` : ref.key, ref])).values()]
  }, [nodes, input.manualReferences])

  // 节点入口直接保留 nodeId，不要求素材资产 ID，也不重新上传已有画布资源。
  React.useEffect(() => {
    let active = true
    // 点击时固定选区或组成员并预留序号，避免文本保存期间切换选区导致误加。
    const add = async (event: Event) => {
      const detail = (event as CustomEvent<AddNodeToChatDetail>).detail
      if (!detail) return
      const resolved = resolveChatTargets(detail)
      if (!resolved) return
      event.preventDefault()
      const current = latest.current
      if (current.addLocked || !current.currentSessionId) { toast('请等待当前任务结束后添加引用', 'info'); return }
      const { node, groupIds, scope, targets } = resolved
      if (!targets.length) { toast(`${scope}没有可添加的节点`, 'info'); return }
      const orders = new Map(targets.map(item => [item.id, reserveChatMaterialOrder()]))
      const textIds = targets.filter(item => item.data.kind === 'text').map(item => item.id)
      if (textIds.length) {
        try { await saveTextNodeChanges(textIds) }
        catch (error) { toast(error instanceof Error ? error.message : '文本保存失败', 'error'); return }
        if (!active || latest.current.currentSessionId !== current.currentSessionId || latest.current.addLocked) return
      }
      const freshNodes = new Map(useRFStore.getState().nodes.map(item => [item.id, item]))
      const refs = targets.map(item => {
        const fresh = freshNodes.get(item.id)
        // 等待保存期间已离组的成员不再属于本次组引用。
        if (item.parentId && groupIds?.has(item.parentId) && fresh?.parentId !== item.parentId) return null
        const ref = fresh ? readChatNodeReference(fresh) : null
        return ref ? { ...ref, addedOrder: orders.get(item.id) } : null
      })
      const validRefs = refs.filter(ref => ref !== null)
      const invalidCount = refs.length - validRefs.length
      if (!validRefs.length) { toast(`${scope || '该'}节点没有可引用的媒体或文本`, 'error'); return }
      const existingIds = new Set(latest.current.manualReferences.map(item => item.nodeId))
      const newRefs = validRefs.filter(ref => !existingIds.has(ref.nodeId))
      if (!newRefs.length) {
        toast(scope ? `${scope}可引用节点已在会话区` : `节点【${validRefs[0].label}】已经在会话区，不能重复添加`, 'info')
        return
      }
      // 多选没有唯一来源，后续落图按实际引用集合定位。
      setChatInsertionSource(current.currentSessionId, node?.id)
      current.updateSessionRuntime(current.currentSessionId, state => ({ ...state,
        manualReferences: [...state.manualReferences, ...newRefs.filter(ref => !state.manualReferences.some(item => item.nodeId === ref.nodeId))],
      }))
      if (scope && invalidCount) toast(`已添加 ${newRefs.length} 个节点，${invalidCount} 个节点没有可引用内容`, 'info')
    }
    window.addEventListener(ADD_NODE_TO_CHAT_EVENT, add)
    return () => { active = false; setChatInsertionSource(latest.current.currentSessionId); window.removeEventListener(ADD_NODE_TO_CHAT_EVENT, add) }
  }, [])

  // 混排区按引用 key 统一移除 Entity、节点引用或上传条目，保留主体库、画布节点及其选中态。
  const removeReference = (key: string) => {
    if (input.locked) return
    uploads.removeUpload(key)
    const ref = referenceMedia.find(item => item.key === key)
    input.updateSessionRuntime(input.currentSessionId, current => ({ ...current,
      manualReferences: current.manualReferences.filter(item => item.key !== key && (!ref?.nodeId || item.nodeId !== ref.nodeId)),
      selectedEntities: current.selectedEntities.filter(item => item.reference.key !== key),
    }))
  }
  // 从输入删除文本附件，不删除已经进入画布的节点。
  const removeAttachedDoc = (id: string) => {
    if (!input.locked) input.updateSessionRuntime(input.currentSessionId, current => ({ ...current, attachedDocs: current.attachedDocs.filter(doc => doc.id !== id) }))
  }
  // 先取消当前会话上传并释放预览，再一次清空素材与引用绑定；正文、Skill 和其他会话保留。
  const clearReferences = () => {
    if (input.locked || !input.currentSessionId) return
    uploads.attachmentItems(referenceMedia).forEach(item => uploads.removeUpload(item.key))
    input.updateSessionRuntime(input.currentSessionId, current => ({ ...current,
      manualReferences: [], selectedEntities: [], attachedDocs: [], museMentions: [],
    }))
  }
  return { ...uploads, referenceMedia, attachmentItems: uploads.attachmentItems(referenceMedia), removeReference, removeAttachedDoc, clearReferences }
}
