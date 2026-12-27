import { SkillTextarea } from '@/page/components/skills/SkillTextarea'
import { SkillChips } from '@/page/components/skills/SkillElements'
import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import type { SkillMode } from '@/api/skills'
import { NodeBottomPanel } from './NodeShell'
import { GraphActionToolbar } from './GraphActionToolbar'
import { NodeToolbar, Position } from '@xyflow/react'
import { NODE_TOOLBAR_GAP } from './nodeToolbarLayout'
import type { GraphField } from '../graphDocument'
import type { CanvasNodeConnections } from '../canvasConnections'
import type { NodeActionModule, ToolbarLeafAction } from './function/types'

function getValue(inputs: Record<string, unknown>, path: string): unknown {
  if (!path.startsWith('inputs.')) return undefined
  return path.slice('inputs.'.length).split('.').reduce<unknown>((value, key) => (
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>)[key] : undefined
  ), inputs)
}

// 展示节点编辑字段、上游对端引用和配置动作，顶部工具栏与节点内名称保持统一屏幕间距。
export function SchemaNodeControls({
  actions = [],
  skillMode, skill, onSkillChange,
  editor,
  incoming = [],
  inputs,
  prompt,
  activeActionId,
  visible,
  viewOnly,
  onExecute,
  onFieldChange,
}: {
  skillMode?: SkillMode
  skill?: SkillItem | null
  onSkillChange?: (skill: SkillItem | null, prompt?: string) => void
  actions?: ToolbarLeafAction<NodeActionModule>[]
  editor: GraphField[]
  incoming?: CanvasNodeConnections['incoming']
  inputs: Record<string, unknown>
  prompt?: string
  activeActionId?: string
  visible: boolean
  viewOnly: boolean
  onExecute?: (action: ToolbarLeafAction<NodeActionModule>) => void
  onFieldChange: (field: string, value: unknown) => void
}) {
  // 工具栏只转发点击，实际操作由按钮绑定的处理文件执行。
  const activate = (action: ToolbarLeafAction<NodeActionModule>) => {
    if (viewOnly) return
    onExecute?.(action)
  }

  // 按字段协议渲染编辑与素材引用控件，提示词支持节点 Skill 选择。
  const renderField = (field: GraphField) => {
    if (field.visible === false) return null
    // 旧资产选择控件没有数据源，直接隐藏，避免落入文本输入分支并改坏数组输入。
    if (field.control === 'asset-picker') return null
    const value = getValue(inputs, field.field)
    const disabled = viewOnly || field.enabled === false
    if (field.control === 'reference-list') return <div key={field.field} className="text-sm">
      <div className="mb-1">{field.label}</div>
      {incoming.length ? <ul className="space-y-1">{incoming.map(connection => <li key={connection.id} className="rounded border px-2 py-1">{connection.id}{connection.role && ` · ${connection.role}`}</li>)}</ul> : <div className="text-muted-foreground">暂无上游参考</div>}
    </div>
    // SkillTextarea 内含交互标签，只为该分支避开外层 label；普通控件保留原生标签关联。
    const FieldLabel = field.control === 'textarea' ? 'div' : 'label'
    return <FieldLabel key={field.field} className="block text-sm">
      <span className="mb-1 block">{field.label}</span>
      {field.control === 'textarea' ? <SkillTextarea skillMode={field.field === "inputs.prompt" ? skillMode : undefined} skillSource="node" aria-label={field.label} onSkillPick={(selected, text) => onSkillChange?.(selected, text)} className="w-full rounded border bg-transparent p-2" value={String(value ?? '')} disabled={disabled} onChange={event => onFieldChange(field.field, event.target.value)} />
        : field.control === 'select' ? <select aria-label={field.label} className="w-full rounded border bg-background p-2" value={String(value ?? '')} disabled={disabled} onChange={event => onFieldChange(field.field, event.target.value)}>
          {(field.options || []).map(option => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
        </select>
          : <input aria-label={field.label} className="w-full rounded border bg-transparent p-2" type={field.control === 'number' ? 'number' : 'text'} value={String(value ?? '')} disabled={disabled} onChange={event => onFieldChange(field.field, field.control === 'number' ? Number(event.target.value) : event.target.value)} />}
    </FieldLabel>
  }

  return <>
    {visible && actions.length > 0 && onExecute && <NodeToolbar position={Position.Top} align="center" offset={NODE_TOOLBAR_GAP} className="z-20"><GraphActionToolbar
      actions={actions}
      activeActionId={activeActionId}
      prompt={prompt ?? (typeof inputs.prompt === 'string' ? inputs.prompt : undefined)}
      viewOnly={viewOnly}
      onAction={activate}
    /></NodeToolbar>}
    {visible && editor.length > 0 && <NodeBottomPanel className="nodrag nopan nowheel absolute left-0 top-[calc(100%+8px)] z-30 w-full min-w-[280px]" onKeyDown={event => event.stopPropagation()}>
      <div className="mb-3 font-medium">节点编辑</div>
      <div className="space-y-3">{skill && <SkillChips skills={[skill]} disabled={viewOnly} onRemove={() => onSkillChange?.(null)} />}{editor.map(renderField)}</div>
    </NodeBottomPanel>}
  </>
}
