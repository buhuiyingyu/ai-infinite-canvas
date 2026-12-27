// 提供与项目 Base UI 风格一致的可折叠区域组件。
import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'

// 装配可折叠区域的状态根节点。
function Collapsible(props: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />
}

// 提供带键盘操作和展开状态语义的触发按钮。
function CollapsibleTrigger(props: CollapsiblePrimitive.Trigger.Props) {
  return <CollapsiblePrimitive.Trigger data-slot="collapsible-trigger" {...props} />
}

// 根据展开状态显示或隐藏子内容。
function CollapsibleContent(props: CollapsiblePrimitive.Panel.Props) {
  return <CollapsiblePrimitive.Panel data-slot="collapsible-content" {...props} />
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
