// 管理聊天抽屉和输入卡片的文件拖放，区分两处的传播边界与锁定反馈。
import React from 'react'

type FileDrag = React.DragEvent<HTMLDivElement>

// 抽屉独占来自画布的文件拖放，输入卡片只在提供上传入口时接收文件。
export function useChatFileDrop(target: 'dialog' | 'composer', disabled: boolean, onFiles?: (files: FileList) => void) {
  const [isDragOver, setIsDragOver] = React.useState(false)
  const depth = React.useRef(0)
  const dialog = target === 'dialog'

  // 普通文字和节点拖动继续传播，嵌套元素之间移动时保持拖入提示。
  function captureFileDrag(event: FileDrag) {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes('Files')) return false
    event.preventDefault()
    if (dialog) event.stopPropagation()
    return true
  }

  // 抽屉锁定时仍拦截文件，卡片锁定时不展示可上传提示。
  function onDragEnter(event: FileDrag) {
    if (!captureFileDrag(event)) return
    depth.current += 1
    if (dialog || !disabled) setIsDragOver(true)
  }

  // 卡片通过鼠标反馈提示禁用，抽屉在放下时检查素材添加锁。
  function onDragOver(event: FileDrag) {
    if (!captureFileDrag(event)) return
    event.dataTransfer.dropEffect = !dialog && disabled ? 'none' : 'copy'
  }

  // 完全离开接收区后再清除高亮。
  function onDragLeave(event: FileDrag) {
    if (!captureFileDrag(event)) return
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setIsDragOver(false)
  }

  // 抽屉以实际文件列表为准，卡片即使收到空文件列表也要撤销提示。
  function onDrop(event: FileDrag) {
    if (dialog) {
      if (!event.dataTransfer?.files?.length) return
      event.preventDefault()
      event.stopPropagation()
    } else if (!captureFileDrag(event)) return
    depth.current = 0
    setIsDragOver(false)
    if (!disabled && event.dataTransfer.files.length) onFiles?.(event.dataTransfer.files)
  }

  return { isDragOver, dropHandlers: onFiles ? { onDragEnter, onDragOver, onDragLeave, onDrop } : {} }
}
