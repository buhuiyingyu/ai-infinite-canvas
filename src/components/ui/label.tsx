"use client"

// 提供 shadcn base-nova 官方字段标签，保留原生 label 关联与禁用状态样式。
import * as React from "react"
import { cn } from "cn"

// 渲染字段标签并透传原生关联属性。
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="label" className={cn(
    "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
    className
  )} {...props} />
}

export { Label }
