// 为现有子元素附加提示，并保留子元素及外部调用方的 ref。
import * as React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip'

type HintProps = Omit<React.HTMLAttributes<HTMLElement>, 'children' | 'content'> & { children: React.ReactElement; content: React.ReactNode; side?: React.ComponentProps<typeof TooltipContent>['side']; delay?: number; ref?: React.Ref<HTMLElement> }
// 合并子元素事件与引用，并用共用 Tooltip 呈现提示内容。
export function Hint({ children, content, side = 'top', delay = 140, className, ref, ...props }: HintProps) {
  // React 19 将 ref 作为元素 props 暴露，不能再从 element.ref 读取。
  const childRef = (children as React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }>).props.ref
  // 同时通知子元素和 Hint 调用方；卸载时传递 null，避免保留失效节点。
  const mergedRef = React.useCallback((node: HTMLElement | null) => {
    for (const target of [childRef, ref]) {
      if (typeof target === 'function') target(node)
      else if (target) target.current = node
    }
  }, [childRef, ref])
  const child = React.cloneElement(children as React.ReactElement<React.HTMLAttributes<HTMLElement> & { ref?: React.Ref<HTMLElement> }>, { ...mergeProps(children.props as React.HTMLAttributes<HTMLElement>, props), ref: mergedRef })
  return <TooltipProvider delay={delay}><Tooltip><TooltipTrigger render={child} /><TooltipContent side={side} className={className}>{content}</TooltipContent></Tooltip></TooltipProvider>
}
