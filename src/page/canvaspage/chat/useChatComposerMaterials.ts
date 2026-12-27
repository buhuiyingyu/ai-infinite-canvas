// 协调画布聊天的素材接收、正文引用、计数与首页配置回填。
import React from 'react'
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore'
import { countMediaKinds } from '@/lib/models/canvasModelAvailability'
import { collectChatMaterials } from './chatMaterialOrder'
import type { ChatAttachmentItem } from './ChatAttachments'
import { displayChatAttachment, reconcileComposerMentions } from './chatComposerMaterials'
import { listChatMaterials } from './mention/chatMentionMaterials'
import { chatMaterialSignature } from './useChatModelSelection'
import { useChatReferences } from './useChatReferences'
import type { useChatDialogSession } from './useChatDialogSession'
import type { AiChatPreferenceMode } from './chatPanelLayout'

type ComposerMaterialOptions = Pick<ReturnType<typeof useChatDialogSession>,
  'currentSessionId' | 'currentProjectId' | 'currentFlowId' | 'currentSessionRuntime' | 'transitioning' | 'updateSessionRuntime'
> & {
  fileInputRef: React.RefObject<HTMLInputElement | null>
  setMode: React.Dispatch<React.SetStateAction<AiChatPreferenceMode>>
}

// 会话发送期间仍接收引用。先同步正文，再按素材计数恢复首页选择，最后由模型选择逻辑决定是否补选。
export function useChatComposerMaterials({
  currentSessionId, currentProjectId, currentFlowId, currentSessionRuntime, transitioning, updateSessionRuntime,
  fileInputRef, setMode,
}: ComposerMaterialOptions) {
  const { attachedDocs, selectedEntities } = currentSessionRuntime
  const locked = transitioning || !currentSessionId
  const {
    referenceMedia, attachmentItems, refsLoading, uploadsBlocked, removeReference, clearReferences,
    onUploadReferenceFiles, removeAttachedDoc,
  } = useChatReferences({
    locked, addLocked: locked, currentSessionId, fileInputRef,
    manualReferences: currentSessionRuntime.manualReferences, updateSessionRuntime,
  })

  // 所有加入入口都在这里汇合；Entity 与上传占位共同参与展示、编号及模型门禁，入口不自行切模式。
  const receivedMaterials = React.useMemo(() => collectChatMaterials<ChatAttachmentItem>([
    ...attachmentItems, ...selectedEntities.map(item => item.reference),
  ]), [attachmentItems, selectedEntities])
  const mentionMaterials = React.useMemo(() => listChatMaterials(receivedMaterials, attachedDocs), [receivedMaterials, attachedDocs])
  React.useEffect(() => {
    updateSessionRuntime(currentSessionId, current => reconcileComposerMentions(current, mentionMaterials))
  }, [currentSessionId, currentSessionRuntime.draft, currentSessionRuntime.museMentions, mentionMaterials, updateSessionRuntime])

  const counts = countMediaKinds(receivedMaterials.map(item => item.kind))
  const signature = chatMaterialSignature(counts)
  const homeComposer = useHomeChatEntryStore(state => state.entry?.composer)
  React.useEffect(() => {
    // 目标运行态尚未激活时保留快照，运行锁不阻止这次内部恢复。
    if (homeComposer && useHomeChatEntryStore.getState().applyComposer(currentProjectId, currentFlowId, currentSessionId, signature)) {
      setMode('expanded')
    }
  }, [homeComposer, currentProjectId, currentFlowId, currentSessionId, currentSessionRuntime, signature, setMode])

  // 展示数据不参与引用同步和发送，避免审核状态变化重写草稿。
  const visibleAttachments = receivedMaterials.map(displayChatAttachment)
  return {
    counts, referenceMedia, attachmentItems: visibleAttachments, mentionMaterials: listChatMaterials(visibleAttachments, attachedDocs),
    refsLoading, uploadsBlocked, removeReference, clearReferences, onUploadReferenceFiles, removeAttachedDoc,
  }
}
