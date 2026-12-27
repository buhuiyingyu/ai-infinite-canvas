import React from 'react'
import { createPortal } from 'react-dom'

type BodyPortalProps = {
  children: React.ReactNode
}

// 在浏览器中把内容挂载到 body，服务端渲染时直接返回子内容。
export default function BodyPortal({ children }: BodyPortalProps) {
  if (typeof document === 'undefined') {
    return <>{children}</>
  }
  return createPortal(children, document.body)
}
