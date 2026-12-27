import React from 'react'
import { usePoseEditor } from './PoseEditor'

export type PoseEditorHandle = {
  open: (baseImageUrl?: string) => void
}

type PoseEditorHostProps = Parameters<typeof usePoseEditor>[0]

// 暴露姿态编辑器打开方法，并保持编辑器弹窗的挂载时序。
export function PoseEditorHost({ ref, ...props }: PoseEditorHostProps & { ref?: React.Ref<PoseEditorHandle> }) {
  const editor = usePoseEditor(props)
  React.useImperativeHandle(ref, () => ({ open: editor.open }), [editor.open])
  return editor.modal
}
