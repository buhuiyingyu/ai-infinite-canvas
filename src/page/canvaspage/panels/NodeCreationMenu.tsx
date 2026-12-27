import { CanvasNodeTypeIcon } from '../nodes/CanvasNodeTypeIcon'

import { Button } from '@/components/AppButton'

import type { TaskNodeSchema } from '../nodes/taskNodeSchema'

// 添加节点与连线创建共用无描边浮层外观；宽度及定位仍由各入口维护。
export const NODE_CREATION_PANEL_CLASS_NAME = 'tc-canvas__insert-menu rounded-[13px] border-0 bg-white p-[7px] ring-0 shadow-[0_1px_2px_rgba(30,40,60,0.06),0_10px_28px_rgba(30,40,60,0.12)]'

export type NodeCreationOption = {
  schema: TaskNodeSchema
  targetHandleId: string | null
  label: string
  description: string
  icon: string
}

type Props = {
  title: string
  sectionLabel?: string
  options: NodeCreationOption[]
  emptyMessage?: string
  onSelect: (option: NodeCreationOption) => void
}

// 按配置展示节点选项，菜单的收起由各入口处理。
export default function NodeCreationMenu({ title, sectionLabel, options, emptyMessage, onSelect }: Props) {
  return (
    <div className="flex flex-col">
      <span title={title} className="tc-canvas__insert-menu-title min-w-0 truncate px-[9px] pt-[6px] pb-[7px] text-[10.5px] leading-5 font-normal text-[#989cab]">{title}</span>
      {options.length > 0 ? (
        <>
          {sectionLabel && <span className="px-[9px] py-1 text-[10.5px] text-[#989cab]">{sectionLabel}</span>}
          <div className="flex flex-col">
            {options.map((option) => {
              const { schema } = option
              return (
                <Button key={schema.kind} variant="ghost" onClick={() => onSelect(option)} className="tc-canvas__insert-menu-action group h-auto w-full justify-start gap-[10px] rounded-[9px] border-0 p-[9px] text-[13px] text-[#1a1d23] hover:bg-[#f6f5fc] hover:text-[#1a1d23] focus-visible:bg-[#f6f5fc] transition-colors duration-150 motion-reduce:transition-none active:translate-y-0!">
                  <CanvasNodeTypeIcon name={option.icon} className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-[#f7f9fc] text-[#4a5160] transition-colors motion-reduce:transition-none group-hover:bg-[#efe9ff] group-hover:text-[#7b5bff] group-focus-visible:bg-[#efe9ff] group-focus-visible:text-[#7b5bff] [&_svg]:size-[15px]" />
                  <span className="flex min-w-0 flex-1 flex-col text-left whitespace-normal">
                    <span className="font-semibold leading-[1.4] break-words">{option.label}</span>
                    {option.description && <span className="text-[11.5px] font-normal leading-[1.4] text-[#9aa3b2] break-words">{option.description}</span>}
                  </span>
                </Button>
              )
            })}
          </div>
        </>
      ) : (
        <span className="px-[9px] py-3 text-[11.5px] text-[#9aa3b2]">{emptyMessage || '暂无可用选项'}</span>
      )}
    </div>
  )
}
