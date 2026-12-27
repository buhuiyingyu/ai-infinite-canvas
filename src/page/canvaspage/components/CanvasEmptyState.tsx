// 空画布快捷创建入口：仅负责展示，配置数据和创建操作与添加面板共用。
import { IconPointer } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { CanvasNodeTypeIcon } from '../nodes/CanvasNodeTypeIcon'
import { useNodeCreation } from '../panels/useNodeCreation'

// 在画布中央展示可创建类型，窄屏换行；悬停轻微上浮并加深名称，减少动态效果时保持位置不变。
export default function CanvasEmptyState() {
  const { options, addTaskNode, emptyMessage } = useNodeCreation()
  return (
    <div className="canvas-empty-state pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center justify-center px-6">
      <section aria-label="快速新建节点" data-ux-panel className="nodrag nopan nowheel pointer-events-auto flex max-w-[784px] flex-col items-center gap-7"
        onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
        {options.length > 0 ? <>
          <div className="flex flex-wrap justify-center gap-4">
            {options.map(option => (
              <Button key={option.schema.kind} variant="outline" title={option.description || undefined}
                onClick={() => addTaskNode(option.schema.kind)}
                className="group h-[74px] w-[184px] max-w-full gap-3 rounded-[20px] border-border/60 bg-background/50 text-base font-semibold text-muted-foreground shadow-none transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-violet-200 hover:bg-background hover:text-foreground hover:shadow-sm focus-visible:border-violet-200 focus-visible:bg-background focus-visible:text-foreground motion-reduce:translate-y-0! motion-reduce:transition-none">
                <CanvasNodeTypeIcon name={option.icon} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted/60 transition-colors duration-200 ease-out group-hover:bg-violet-50 group-hover:text-violet-400 group-focus-visible:bg-violet-50 group-focus-visible:text-violet-400 motion-reduce:transition-none" />
                <span className="truncate">{option.label}</span>
              </Button>
            ))}
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><IconPointer aria-hidden className="size-4" />点击快速新建</p>
        </> : <p role="status" className="text-sm text-muted-foreground">{emptyMessage || '暂无可用选项'}</p>}
      </section>
    </div>
  )
}
