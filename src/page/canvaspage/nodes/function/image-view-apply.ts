import { adjacentCanvasNodeOptions } from '../../canvasPlacement'
import { toast } from '@/components/toast'
import {
  normalizeImageEditSize
} from '@/page/canvaspage/nodes/taskNode/imageEditSize'
import type { ImageViewEditorApplyPayload } from '@/page/canvaspage/nodes/taskNode/ImageViewEditor'
import { useRFStore } from '@/stores/canvasStore'
import { runNodeDagToTarget } from '@/page/canvaspage/runner/dag'
import React from 'react'
import { Data, hasActiveImageCameraControl, hasActiveImageLightingRig, normalizeImageCameraControl, normalizeImageLightingRig } from './actionHelpers'

export type UseApplyImageViewEditOptions = {
  basePoseImage: string
  updateNodeData: (id: string, patch: Record<string, unknown>) => void
  id: string
  data: Data
  imageEditSize: string
  addNode: (type: string, label?: string, extra?: Record<string, unknown>) => void
  prompt: string
  sampleCount: number
}

// 应用普通图片节点的视角和灯光编辑，按目标选项更新当前节点或创建后继 image 节点。
export function useApplyImageViewEdit(options: UseApplyImageViewEditOptions) {
  const { basePoseImage, updateNodeData, id, data, imageEditSize, addNode, prompt, sampleCount } = options
  return React.useCallback(
    ({ cameraControl, lightingRig, applyTarget }: ImageViewEditorApplyPayload) => {
      const normalizedBaseImageUrl = String(basePoseImage || '').trim()
      if (!normalizedBaseImageUrl) {
        toast('请先上传或生成图片', 'warning')
        return
      }

      const normalizedCameraControl = normalizeImageCameraControl(cameraControl)
      const normalizedLightingRig = normalizeImageLightingRig(lightingRig)
      const shouldPersistCamera = hasActiveImageCameraControl(normalizedCameraControl)
      const shouldPersistLighting = hasActiveImageLightingRig(normalizedLightingRig)

      if (!shouldPersistCamera && !shouldPersistLighting) {
        toast('请先启用角度或灯光控制', 'warning')
        return
      }

      if (applyTarget === 'inPlace') {
        updateNodeData(id, {
          ...(shouldPersistCamera ? { imageCameraControl: normalizedCameraControl } : null),
          ...(shouldPersistLighting ? { imageLightingRig: normalizedLightingRig } : null),
        })
        runNodeDagToTarget(id, useRFStore.getState, useRFStore.setState, { concurrency: 1 }).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : '原地重跑图片编辑失败'
          console.error('auto run image view edit (in-place) failed', error)
          toast(message, 'error')
        })
        return
      }

      const stateBefore = useRFStore.getState()
      const beforeIds = new Set(stateBefore.nodes.map((node) => node.id))
      const sourceDataRecord = data as Record<string, unknown>
      const nextImageEditSize = normalizeImageEditSize(
        imageEditSize,
      )

      addNode('taskNode', undefined, {
        ...adjacentCanvasNodeOptions(stateBefore.nodes, id),
        connectFrom: { source: id, sourceHandle: 'out-image', targetHandle: 'in-image' },
        kind: 'image',
        prompt: prompt.trim(),
        sampleCount,
        inputs: { ...data.inputs, prompt: prompt.trim() },
        imageEditSize: nextImageEditSize,
        referenceImages: [normalizedBaseImageUrl],
        ...(Array.isArray(sourceDataRecord.anchorBindings) ? { anchorBindings: sourceDataRecord.anchorBindings } : null),
        ...(Array.isArray(sourceDataRecord.assetInputs) ? { assetInputs: sourceDataRecord.assetInputs } : null),
        ...(shouldPersistCamera ? { imageCameraControl: normalizedCameraControl } : null),
        ...(shouldPersistLighting ? { imageLightingRig: normalizedLightingRig } : null),
      })

      const afterAdd = useRFStore.getState()
      const newNode = afterAdd.nodes.find((node) => !beforeIds.has(node.id))
      if (!newNode) {
        toast('图片编辑配置已生成，但未能创建新节点', 'error')
        return
      }


      runNodeDagToTarget(newNode.id, useRFStore.getState, useRFStore.setState, { concurrency: 1 }).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : '新图片编辑生成启动失败'
        console.error('auto run image view edit failed', error)
        toast(message, 'error')
      })
    },
    [addNode, basePoseImage, data, id, imageEditSize, prompt, sampleCount, updateNodeData],
  )
}
