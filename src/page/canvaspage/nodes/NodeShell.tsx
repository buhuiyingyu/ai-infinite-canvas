import React from 'react'
import { cn } from 'cn'
import './graphActionToolbar.less'

// 渲染节点外壳；选中使用半透明紫色外描边与投影，抵消画布缩放保持描边粗细，不改变布局尺寸。
export function NodeShell({ selected, selectionZoom = 1, style, className, ref, ...props }: React.ComponentPropsWithRef<'div'> & { selected: boolean; selectionZoom?: number }) {
  return <div ref={ref} {...props} style={{ '--node-selection-ring-width': `${1.25 / selectionZoom}px`, ...style } as React.CSSProperties} data-selected={selected} className={cn('canvas-node-shell relative box-border flex min-h-0 min-w-0 flex-col rounded-[10px] border border-border bg-[#f7f9fc] p-1 text-foreground shadow-[0_6px_18px_-8px_rgba(15,23,42,0.16)] transition-colors data-[selected=true]:border-transparent data-[selected=true]:shadow-[0_0_0_var(--node-selection-ring-width)_rgba(123,91,255,0.55),0_5px_20px_rgba(123,91,255,0.15),0_2px_6px_rgba(30,33,50,0.06)]', className)} />
}

// 多选打组与各类节点共用顶部操作条外观，定位和显隐仍由各入口控制。
export function NodeTopToolbar({ className, ref, ...props }: React.ComponentPropsWithRef<'div'>) {
  return <div ref={ref} {...props} className={cn('canvas-node-top-toolbar graph-action-toolbar pointer-events-auto relative z-10 flex min-h-[39px] max-w-[min(92vw,980px)] items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded-[10px] border-0 bg-[#1F2230] p-1 text-white shadow-[0_8px_28px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.14)] [scrollbar-width:none] [--foreground:#fff] [--muted:#333] [--border:rgba(255,255,255,0.2)]', className)} />
}

// 渲染节点底部面板并暴露容器 ref。
export function NodeBottomPanel({ className, ref, ...props }: React.ComponentPropsWithRef<'div'>) {
  return <div ref={ref} {...props} className={cn('canvas-node-bottom-panel pointer-events-auto relative box-border flex min-w-0 flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-card p-3.5 text-foreground shadow-sm', className)} />
}
