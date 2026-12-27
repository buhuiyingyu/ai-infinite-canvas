import { NodeShell } from './NodeShell'
import type { NodeProps } from '@xyflow/react'
import { Handle, Position } from '@xyflow/react'
import type { GraphPort } from '../graphDocument'
import type { NodeActionModule, ToolbarLeafAction } from './function/types'
import { SchemaNodeControls } from './SchemaNodeControls'
import { createNodeActionContext } from './function/context'
import { dispatchNodeAction } from './function/dispatch'
import { updateFlatSchemaInput } from './function/schema-input'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'

type Data = { label?: string; kind: 'io-in' | 'io-out' | 'input' | 'output'; types?: string[]; inputs?: Record<string, unknown> }

// 渲染画布输入输出节点并处理节点操作。
export default function IONode(props: NodeProps) {
  const { id, selected } = props
  const data = (props.data || {}) as Data
  const viewOnly = useUIStore(state => state.viewOnly)
  const updateNodeData = useRFStore(state => state.updateNodeData)
  // 将顶部按钮点击交给其绑定的处理文件，节点上下文在点击时读取。
  const execute = (action: ToolbarLeafAction<NodeActionModule>) => {
    void dispatchNodeAction(createNodeActionContext(id), action)
  }
  const isIn = data.kind === 'io-in' || data.kind === 'input'
  const types = Array.isArray(data.types) && data.types.length ? data.types : ['any']
  const ports = types.map((dataType): GraphPort => ({ id: `${isIn ? 'out' : 'in'}-${dataType}`, direction: isIn ? 'output' : 'input', dataType }))
  const itemH = 14
  const paddingY = 6
  const height = Math.max(22, paddingY * 2 + ports.length * itemH)
  const width = 104
  return (
    <NodeShell selected={Boolean(selected)} className="io-node items-start justify-center gap-1.5 text-xs pt-1" style={{width, height}}><SchemaNodeControls
      actions={[]}
      editor={[]}
      inputs={data.inputs as Record<string, unknown>}
      visible={Boolean(selected) && !props.dragging}
      viewOnly={viewOnly}
      onExecute={execute}
      onFieldChange={(field, value) => {
        updateFlatSchemaInput(id, data.inputs, field, value, updateNodeData)
      }}
    /><div title={data.label || (isIn ? '入口' : '出口')} className="io-node-label absolute top-1 left-1.5 right-1.5 truncate text-xs text-[var(--muted-foreground)]">{data.label || (isIn ? '入口' : '出口')}</div>{ports.map((port, idx: number) => {
        const top = paddingY + idx * itemH
        return port.direction === 'output' ? (
          <Handle key={port.id} id={port.id} data-handle-type={port.dataType} title={port.label || port.dataType} type="source" position={Position.Right} className="io-node-handle w-2 h-2 bg-[var(--primary)]" style={{top, right: -6}} />
        ) : (
          <Handle key={port.id} id={port.id} data-handle-type={port.dataType} title={port.label || port.dataType} type="target" position={Position.Left} className="io-node-handle w-2 h-2 bg-[var(--primary)]" style={{top, left: -6}} />
        )
      })}</NodeShell>
  )
}
