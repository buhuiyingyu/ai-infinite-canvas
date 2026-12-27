// 为快捷连线和插入菜单选择节点类型对应的默认输入、输出端口。
import type { Node as FlowNode } from '@xyflow/react'
import { getStaticTaskHandles } from './nodes/taskNodeHelpers'
import { normalizeTaskNodeKind, getTaskNodeSchema } from './nodes/taskNodeSchema'

// 从 React Flow 运行态读取节点数据。
export function readFlowNodeData(node: FlowNode | null | undefined): Record<string, unknown> {
  const data = node?.data
  return data && typeof data === 'object' && !Array.isArray(data)
    ? data as Record<string, unknown>
    : {}
}

// 读取连接类型所需的字符串字段。
export function getNodeDataString(node: FlowNode | null | undefined, key: string): string | undefined {
  const value = readFlowNodeData(node)[key]
  return typeof value === 'string' ? value : undefined
}

// 快捷连线复用卡片的端点定义，保证持久化端口与屏幕上的加号一致。
export const pickDefaultSourceHandle = (kind?: string | null) => {
  if (!normalizeTaskNodeKind(kind)) return null
  return getStaticTaskHandles(getTaskNodeSchema(kind).handles).sources[0]?.id ?? null
}

// 优先使用匹配来源类型的端点，再尝试该节点声明的通用或首个端点。
export const pickDefaultTargetHandle = (kind?: string | null, sourceKind?: string | null) => {
  if (!normalizeTaskNodeKind(kind)) return null
  const { targets } = getStaticTaskHandles(getTaskNodeSchema(kind).handles)
  return (targets.find(handle => handle.type === sourceKind) ?? targets.find(handle => handle.type === 'any') ?? targets[0])?.id ?? null
}
