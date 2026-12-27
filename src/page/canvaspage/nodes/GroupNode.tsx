import React from 'react'
import type { Node, NodeProps } from '@xyflow/react'
import type { CanvasNodeConnections } from '../canvasConnections'
import { useStore } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { SchemaNodeControls } from './SchemaNodeControls'
import { EditableNodeName } from './EditableNodeName'
import { useGroupNameEditor } from './function/rename'
import { updateFlatSchemaInput } from './function/schema-input'
import { GroupNodeActionToolbar } from './GroupNodeActionToolbar'

type GroupNodeData = {
  label?: string
  connections?: CanvasNodeConnections
  inputs?: Record<string, unknown>
}

type GroupCanvasNode = Node<GroupNodeData, 'groupNode'>

// 渲染组名与分组交互，顶部动作和选区共用组工具栏。
export default function GroupNode({ id, data, selected, dragging }: NodeProps<GroupCanvasNode>) {
  const label = String(data?.label || '组').trim() || '组'
  const renameGroup = useRFStore((s) => s.renameGroup)
  const updateNodeData = useRFStore((s) => s.updateNodeData)
  const viewOnly = useUIStore(s => s.viewOnly)
  // 组名随画布缩放，顶部按钮条保持屏幕像素尺寸，偏移需按当前 zoom 计算。
  const zoom = useStore(s => s.transform[2])
  const { editing, draftLabel, begin, submit, onDraftChange, onKeyDown } = useGroupNameEditor({ label, id, renameGroup, viewOnly })

  // 将编辑字段交给共用写入模块，组节点仍只接受单层 inputs 字段。
  const changeSchemaField = React.useCallback((field: string, value: unknown) => {
    updateFlatSchemaInput(id, data.inputs, field, value, updateNodeData)
  }, [data.inputs, id, updateNodeData])

  return (
    <div className="tc-group-node w-full h-full"><GroupNodeActionToolbar
        mode="group"
        nodeId={id}
        selected={selected}
        dragging={dragging}
        zoom={zoom}
      />
      {/* 组节点的按钮由画布配置提供，后端节点不再携带 ui.editor。 */}
      <SchemaNodeControls
        editor={[]}
        incoming={data.connections?.incoming}
        inputs={data.inputs as Record<string, unknown>}
        visible={selected && !dragging}
        viewOnly={viewOnly}
        onFieldChange={changeSchemaField}
      />
      {/* 沿用内联 1px 边框占位，避免基础样式重置边框后组名和拖动热区偏移。 */}
      <div data-selected={selected} className="tc-group-node__shell w-full h-full rounded-[14px] box-border relative pointer-events-auto overflow-visible"
        style={{ border: selected ? '1px solid var(--tc-selection-stroke)' : '1px dashed var(--border)' }}>
        {/* 固定组名区域宽高，让展示文字与编辑框保持同一位置。 */}
        <div title="拖这里移动组" className="absolute left-0 h-6 w-[calc(100%_-_8px)] z-[5] pointer-events-auto" style={{top: -26, userSelect: 'none', cursor: dragging ? 'grabbing' : 'grab'}}>
          <EditableNodeName kind="group" label={label} name="组名" editing={editing} draft={draftLabel} viewOnly={viewOnly} onStartEdit={begin}
            onDraftChange={onDraftChange} onCommit={submit} onKeyDown={onKeyDown}
            className="w-full text-[var(--muted-foreground)]" />
        </div>
      </div>
    </div>
  )
}
