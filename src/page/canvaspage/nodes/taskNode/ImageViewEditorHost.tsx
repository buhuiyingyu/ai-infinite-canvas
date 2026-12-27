import React from 'react'
import { useImageViewEditor } from './ImageViewEditor'

export type ImageViewEditorHandle = {
  openCamera: () => void
  openLighting: () => void
}

type ImageViewEditorHostProps = Parameters<typeof useImageViewEditor>[0]

// 暴露图片视角与光照编辑入口，并保持弹窗的挂载时序。
export function ImageViewEditorHost({ ref, ...props }: ImageViewEditorHostProps & { ref?: React.Ref<ImageViewEditorHandle> }) {
  const editor = useImageViewEditor(props)
  React.useImperativeHandle(ref, () => ({
    openCamera: editor.openCameraEditor,
    openLighting: editor.openLightingEditor,
  }), [editor.openCameraEditor, editor.openLightingEditor])
  return editor.modal
}
