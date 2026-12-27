// 普通任务与主体节点共用的连接端口，负责两侧加号、权限及历史连线定位。
import { useMemo, useRef, type CSSProperties } from 'react'
import { Handle, Position, useStore, type HandleType } from '@xyflow/react'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { CanvasHandlePlus } from '../../../components/CanvasHandlePlus'
import { getHandleTypeLabel } from '../../../utils/handleLabels'
import { getTaskNodeSchema, type TaskNodeKind } from '../../taskNodeSchema'
import { computeHandleLayout, getStaticTaskHandles, HANDLE_HORIZONTAL_OFFSET, HANDLE_VERTICAL_OFFSET } from '../../taskNodeHelpers'
import { useNodeHandleResize } from '../useNodeHandleResize'

type HandleDef = { id: string; type: string; pos: Position }
type TaskNodeHandlesProps = { kind: TaskNodeKind; isConnectable: boolean }

// 旧宽端口仅用于已有连线测量，不能响应点击或成为拖线目标。
const wideStyle: CSSProperties = {
  position: 'absolute', pointerEvents: 'none', width: 16, height: 'calc(100% - 12px)', top: '50%',
  border: '1px dashed rgba(255,255,255,0.12)', background: 'transparent', opacity: 0, boxShadow: 'none',
}

// 端口身份取自静态节点定义。缩放只调整命中框，禁用的端口仍保留布局供连线测量。
export function TaskNodeHandles({ kind, isConnectable }: TaskNodeHandlesProps) {
  const layerRef = useRef<HTMLDivElement>(null)
  const zoom = useStore(state => state.transform[2])
  const config = useCanvasModelCatalogStore(state => state.config)
  const { targets, sources, layout } = useMemo(() => {
    const { targets, sources } = getStaticTaskHandles(getTaskNodeSchema(kind).handles)
    return { targets, sources, layout: computeHandleLayout([...targets, ...sources]) }
  }, [kind])
  useNodeHandleResize(layerRef, kind)

  const rules = config?.connection_rules
  const inputEnabled = isConnectable && rules?.some(rule => rule.target === kind && rule.allowed === true) === true
  const outputEnabled = isConnectable && rules?.some(rule => rule.source === kind && rule.allowed === true) === true
  const offset = -HANDLE_HORIZONTAL_OFFSET / zoom
  // 覆盖 React Flow 的最小尺寸，放大到 8 倍后仍保持 26px 命中框。
  const plusStyle: CSSProperties = {
    width: 26 / zoom, height: 26 / zoom, minWidth: 0, minHeight: 0,
    border: 0, background: 'transparent', boxShadow: 'none',
  }

  // 类型名称缺失时保留方向提示。
  function labelFor(direction: HandleType, type: string) {
    const label = direction === 'target' ? '输入' : '输出'
    const name = getHandleTypeLabel(type, config)
    return name ? label + ': ' + name : label
  }

  // 输入和输出加号均支持双向拖线，能否连接由本侧权限决定。
  function renderHandle({ id, type, pos }: HandleDef, direction: HandleType) {
    const enabled = direction === 'target' ? inputEnabled : outputEnabled
    const label = labelFor(direction, type)
    const horizontal = pos === Position.Left || pos === Position.Right
    return (
      <Handle
        key={id}
        id={id}
        className={horizontal ? 'tc-handle tc-handle--plus' : 'tc-handle'}
        type={direction}
        position={pos}
        isConnectable={enabled}
        isConnectableStart={enabled}
        isConnectableEnd={enabled}
        aria-disabled={!enabled}
        aria-hidden={!enabled}
        style={{
          position: 'absolute', ...layout.get(id),
          [pos]: horizontal ? offset : -HANDLE_VERTICAL_OFFSET,
          ...(horizontal ? plusStyle : {}),
          pointerEvents: enabled ? 'auto' : 'none',
          visibility: enabled ? undefined : 'hidden',
        }}
        data-handle-type={type}
        data-handle-position={pos}
        title={label}
        aria-label={label}
      >{horizontal && <CanvasHandlePlus zoom={zoom} />}</Handle>
    )
  }

  // 旧连线按首个端口的类型拼接 ID，中心与同侧加号保持一致。
  function renderWideHandle(direction: HandleType) {
    const input = direction === 'target'
    const type = (input ? targets : sources)[0]?.type || 'any'
    const pos = input ? Position.Left : Position.Right
    const label = labelFor(direction, type)
    return (
      <Handle
        id={`${input ? 'in' : 'out'}-${type}-wide`}
        className="tc-handle tc-handle--wide"
        type={direction}
        position={pos}
        isConnectable={false}
        style={{ ...wideStyle, [pos]: offset }}
        data-handle-type={type}
        data-handle-position={pos}
        title={label}
        aria-label={label}
      />
    )
  }

  return (
    <div ref={layerRef} className="tc-handle-layer absolute inset-0 pointer-events-none">
      {targets.map(handle => renderHandle(handle, 'target'))}
      {sources.map(handle => renderHandle(handle, 'source'))}
      {kind !== 'entity' && <>
        {renderWideHandle('target')}
        {renderWideHandle('source')}
      </>}
    </div>
  )
}
