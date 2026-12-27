import type { ImageEditInsertion } from './image-edit-types'
import { adjacentCanvasPosition, adjacentCanvasNodeOptions, inheritCanvasParent } from '../../canvasPlacement'
import type { Node as FlowNode } from '@xyflow/react'
import type { GraphNode } from '../../graphDocument'
import { convertTaskNode } from '../../import/canvasResourceNodes'
import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import { appendImageEditFocusGuidePrompt } from '@/page/canvaspage/nodes/taskNode/imageEditFocusGuide'
import {
  normalizeCanvasResizeSize,
  normalizeImageEditSize,
  parseImageEditSizeDimensions,
  toAspectRatioFromImageEditSize
} from '@/page/canvaspage/nodes/taskNode/imageEditSize'
import { useRFStore } from '@/stores/canvasStore'
import {
  appendReferenceAliasSlotPrompt,
  buildReferenceSheetMeta,
  prepareImageReferences,
  resolveImageReferences,
} from '@/page/canvaspage/runner/assetReference'
import { runNodeDagToTarget } from '@/page/canvaspage/runner/dag'
import { uploadMergedReferenceSheet } from '@/page/canvaspage/runner/referenceSheet'
import { collectOrderedUpstreamReferenceItems } from '../taskNode/upstreamReferences'
import { fetchPublicTaskResult, runPublicTask } from '@/api/tasks'
import React from 'react'
import { Data, buildDynamicUpstreamReferenceEntries } from './actionHelpers'
import type { NodeActionModule } from './types'

type UpdateNodeData = (id: string, patch: Record<string, unknown>) => void

// 将姿态编辑器的提示词保存到任务节点。
export function savePosePrompt(id: string, value: string, setPrompt: (value: string) => void, updateNodeData: UpdateNodeData): void {
  setPrompt(value)
  updateNodeData(id, { prompt: value })
}

// 保存用户在姿态编辑器中选择的输出尺寸，素材结果尺寸由接口返回。
export function savePoseImageEditSize(id: string, value: string, setImageEditSize: (value: string) => void, updateNodeData: UpdateNodeData): void {
  const normalized = normalizeImageEditSize(value)
  setImageEditSize(normalized)
  updateNodeData(id, { imageEditSize: normalized })
}

// 将本地裁切导出的尺寸选择保存到任务节点。
export function savePoseCanvasResizeSize(id: string, value: string, setCanvasResizeSize: (value: string) => void, updateNodeData: UpdateNodeData): void {
  const normalized = normalizeCanvasResizeSize(value)
  setCanvasResizeSize(normalized)
  updateNodeData(id, { canvasResizeSize: normalized })
}

export type UsePoseSavedOptions = {
  prompt: string
  data: Data
  imageEditSize: string
  editingShotSourceIndexRef: React.RefObject<number | null>
  updateNodeData: (id: string, patch: Record<string, unknown>) => void
  id: string
  imageModel: string
  kind: import("@/page/canvaspage/nodes/taskNodeSchema").TaskNodeKind
  setEditingShotSourceIndex: React.Dispatch<React.SetStateAction<number | null>>
  addNode: (type: string, label?: string, extra?: Record<string, unknown>) => void
  currentProject: { id?: string | null; name: string; owner?: string | null; ownerId?: string | null; ownerName?: string | null } | null
  editingShotSourceIndex: number | null
  sampleCount: number
}

// 保存图片编辑结果，新卡按来源双列追加；覆盖当前节点必须取得后端完整目标 node，不能拼接素材结果。
export function usePoseSaved(options: UsePoseSavedOptions) {
  const { prompt, data, imageEditSize, editingShotSourceIndexRef, updateNodeData, id, imageModel, kind, setEditingShotSourceIndex, addNode, currentProject, editingShotSourceIndex, sampleCount } = options
  return React.useCallback(
    ({ mode, poseStickmanUrl: stickmanUrl, poseReferenceImages: refs, baseImageUrl, maskUrl, prompt: posePrompt, imageEditSize: nextImageEditSizeRaw, resizedNode, insertion }: { mode: 'pose' | 'depth' | 'size'; poseStickmanUrl: string | null; poseReferenceImages: string[]; baseImageUrl: string; maskUrl?: string | null; prompt?: string; imageEditSize?: string; resizedNode?: FlowNode; insertion?: ImageEditInsertion }) => {
      const ui = useUIStore.getState()
      if (insertion && (ui.viewOnly || ui.currentProject?.id !== insertion.canvasProjectId || ui.currentFlow.id !== insertion.canvasFlowId)) return
      const normalizedBaseImageUrl = String(baseImageUrl || '').trim()
      const normalizedRefs = Array.from(
        new Set(
          [
            normalizedBaseImageUrl,
            ...(refs || []).map((x) => String(x || '').trim()),
          ].filter(Boolean),
        ),
      )
      const effectivePrompt = (posePrompt || prompt || (data as any)?.prompt || '').trim()
      const normalizedMaskGuideUrl = mode === 'depth' ? String(maskUrl || '').trim() : ''
      const normalizedEditRefs = normalizedMaskGuideUrl
        ? [...normalizedRefs.filter((url) => url !== normalizedMaskGuideUrl).slice(0, 7), normalizedMaskGuideUrl]
        : normalizedRefs.slice(0, 8)
      const imageEditPrompt = appendImageEditFocusGuidePrompt(
        effectivePrompt || '保持原构图，修复不合理细节并提升质量',
        Boolean(normalizedMaskGuideUrl),
      )
      const nextImageEditSize = normalizeImageEditSize(nextImageEditSizeRaw || imageEditSize)
      const nextImageEditAspect = toAspectRatioFromImageEditSize(nextImageEditSize)
      const nextImageEditDimensions = parseImageEditSizeDimensions(nextImageEditSize)
      const requestedTargetIndex = editingShotSourceIndexRef.current
      const shouldOverwriteInPlace = typeof requestedTargetIndex === 'number'
      if (mode === 'size' && shouldOverwriteInPlace) {
        if (!resizedNode) throw new Error('尺寸调整缺少画布节点')
        const raw = resizedNode.data.graphNode as GraphNode | undefined
        if (!raw || raw.id !== id) throw new Error('尺寸调整缺少原任务的完整 node，不能用新资产节点拼接镜头')
        useRFStore.getState().replaceNodeFromServer(raw)
        toast(`镜头 ${requestedTargetIndex + 1} 已按 ${nextImageEditSize} 尺寸更新`, 'success')
        return
      }

      if (shouldOverwriteInPlace) {
        // 编辑任务只有在引用板上传成功后才提交模型请求。
        // 执行当前镜头编辑；无论上传或任务失败，都恢复编辑状态。
        const run = async () => {
          try {
            const ui = useUIStore.getState()
            const persist = ui.assetPersistenceEnabled
            // 原样使用所选 ID；保留原来的微任务让出时机，再读取画布和提交任务。
            const modelKey = await imageModel
            const { nodes, edges } = useRFStore.getState()
            const orderedItems = collectOrderedUpstreamReferenceItems(nodes, edges, id)
            const prepared = prepareImageReferences({
              assetInputs: data.assetInputs,
              dynamicEntries: buildDynamicUpstreamReferenceEntries(nodes, orderedItems),
              referenceImages: normalizedEditRefs,
            })
            // 仅需合成时等待上传，失败直接进入外层错误提示与清理。
            const sheet = prepared.sheetEntries
              ? await uploadMergedReferenceSheet({ id, entries: prepared.sheetEntries })
              : null
            const { referenceImages, assetInputs } = resolveImageReferences(prepared, sheet)
            const internalImageEditPrompt = appendReferenceAliasSlotPrompt({
              prompt: imageEditPrompt,
              assetInputs,
              referenceImages,
              enabled: referenceImages.length > 0 && !sheet,
            })
            const taskRes = await runPublicTask({
              request: {
                kind: 'image_edit',
                prompt: internalImageEditPrompt,
                ...nextImageEditDimensions,
                extras: {
                  nodeKind: kind,
                  nodeId: id,
                  modelKey,
                  aspectRatio: nextImageEditAspect,
                  imageEditSize: nextImageEditSize,
                  size: nextImageEditSize,
                  resolution: nextImageEditSize,
                  image_size: nextImageEditSize,
                  referenceImages,
                  ...(assetInputs.length ? { assetInputs } : {}),
                  ...(sheet ? { referenceSheet: buildReferenceSheetMeta(sheet) } : {}),
                  persistAssets: persist,
                },
              },
            })

            let result = taskRes.result
            const taskId = String(result?.id || '').trim()
            if ((result.status === 'queued' || result.status === 'running') && taskId) {
              for (let i = 0;i < 24;i += 1) {
                await new Promise((r) => window.setTimeout(r, 1500))
                const polled = await fetchPublicTaskResult({
                  taskId,
                  taskKind: 'image_edit',
                  prompt: internalImageEditPrompt,
                })
                result = polled.result
                if (result.status === 'succeeded' || result.status === 'failed') break
              }
            }

            if (result.status !== 'succeeded') {
              throw new Error('单镜头微调失败：任务未成功完成')
            }
            const ids = result.assets.filter(asset => asset.type === 'image').map(asset => asset.assetId)
            const next = await convertTaskNode('image', ids, id)
            if (useUIStore.getState().currentFlow.id !== ui.currentFlow.id) return
            useRFStore.getState().replaceNodeFromServer(next)
            toast(`镜头 ${requestedTargetIndex + 1} 已更新（覆盖当前节点）`, 'success')
          } catch (err: any) {
            toast(err?.message || '单镜头更新失败', 'error')
          } finally {
            editingShotSourceIndexRef.current = null
            setEditingShotSourceIndex(null)
          }
        }
        void run()
        return
      }

      if (mode === 'size') {
        if (!resizedNode) throw new Error('尺寸调整缺少画布节点')
        const afterAdd = useRFStore.getState()
        if (afterAdd.nodes.some(node => node.id === resizedNode.id)) throw new Error('画布节点 ID 重复')
        if (!afterAdd.nodes.some(node => node.id === id)) throw new Error('原节点已移除')
        const [newNode] = inheritCanvasParent(afterAdd.nodes, id, [{ ...resizedNode, position: insertion?.position ?? adjacentCanvasPosition(afterAdd.nodes, id), selected: true }])
        afterAdd.appendImportedNodes([newNode], [{
          source: id,
          sourceHandle: 'out-image',
          target: newNode.id,
          targetHandle: 'in-image',
        }], { ...insertion, placement: { sourceIds: [id], anchor: insertion?.position } })
        toast(`已生成 ${nextImageEditSize} 新图`, 'success')
        return
      }

      const stateBefore = useRFStore.getState()
      const beforeIds = new Set(stateBefore.nodes.map((n) => n.id))
      const targetKind = 'image'

      addNode('taskNode', undefined, {
        ...adjacentCanvasNodeOptions(stateBefore.nodes, id, insertion?.position),
        interactionVersion: insertion?.interactionVersion,
        connectFrom: { source: id, sourceHandle: 'out-image', targetHandle: 'in-image' },
        kind: targetKind,
        prompt: effectivePrompt,
        sampleCount,
        inputs: { ...data.inputs, prompt: effectivePrompt },
        imageEditSize: nextImageEditSize,
        poseStickmanUrl: stickmanUrl || null,
        poseReferenceImages: normalizedRefs.slice(0, 8),
        poseMaskUrl: normalizedMaskGuideUrl || null,
      })

      const afterAdd = useRFStore.getState()
      const newNode = afterAdd.nodes.find((n) => !beforeIds.has(n.id))
      if (!newNode) {
        toast('图片编辑已保存，但未能创建新图像节点', 'error')
        return
      }


      if (!effectivePrompt) {
        toast('已创建新图片节点，请填写提示词后再运行', 'info')
        return
      }

      runNodeDagToTarget(newNode.id, useRFStore.getState, useRFStore.setState, { concurrency: 1 }).catch((err) => {
        console.error('auto run pose image failed', err)
        toast(err?.message || '新图片编辑生成启动失败', 'error')
      })
    },
    [addNode, currentProject?.id, data, editingShotSourceIndex, id, imageEditSize, imageModel, kind, prompt, sampleCount, updateNodeData],
  )
}

export const imageEditAction: NodeActionModule = {
  // 图片编辑按钮直接复用任务节点的 PoseEditor 打开命令。
  execute(context) {
    if (!context.commands?.imageEdit) throw new Error('当前节点不支持图片编辑')
    return context.commands.imageEdit()
  },
}
