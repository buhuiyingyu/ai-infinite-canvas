// 处理节点编辑字段及能力参数写入，保持不同节点原有的字段路径约束。
type UpdateNodeData = (id: string, patch: Record<string, unknown>) => void
// 写入已存在的单层 inputs 字段，缺少容器或字段时报告接口问题。
export function updateFlatSchemaInput(id: string, inputs: Record<string, unknown> | undefined, field: string, value: unknown, updateNodeData: UpdateNodeData): void {
  if (!/^inputs\.[A-Za-z][A-Za-z0-9_]*$/.test(field)) return
  if (!inputs || !Object.prototype.hasOwnProperty.call(inputs, field.slice(7))) throw new Error(`节点缺少输入字段：${field}`)
  updateNodeData(id, { inputs: { ...inputs, [field.slice(7)]: value } })
}

// 修改任务节点已存在的输入路径并同步提示词；不补造缺失的中间容器或字段。
export function updateTaskSchemaInput(id: string, inputs: Record<string, unknown> | undefined, field: string, value: unknown, updateNodeData: UpdateNodeData): void {
  if (!field.startsWith('inputs.')) return
  const parts = field.slice('inputs.'.length).split('.')
  if (!parts.every(part => /^[A-Za-z][A-Za-z0-9_]*$/.test(part))) return
  if (!inputs) throw new Error('节点缺少 inputs')
  const nextInputs: Record<string, unknown> = { ...inputs }
  let cursor = nextInputs
  for (const part of parts.slice(0, -1)) {
    const child = cursor[part]
    if (!child || typeof child !== 'object' || Array.isArray(child)) {
      throw new Error(`节点输入字段格式无效：${field}`)
    }
    cursor[part] = { ...child as Record<string, unknown> }
    cursor = cursor[part] as Record<string, unknown>
  }
  const leaf = parts[parts.length - 1]
  if (!Object.prototype.hasOwnProperty.call(cursor, leaf)) throw new Error(`节点缺少输入字段：${field}`)
  cursor[leaf] = value
  updateNodeData(id, { inputs: nextInputs, ...(field === 'inputs.prompt' ? { prompt: value } : null) })
}
