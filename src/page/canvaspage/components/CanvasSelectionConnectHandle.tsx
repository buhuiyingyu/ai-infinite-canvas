// 在多选外框右侧提供统一连线入口，拖拽预览和插入菜单只在本次选区内存活。
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { getBezierPath, Position, useReactFlow, useStore, useStoreApi } from '@xyflow/react'
import { PanelCard } from '@/components/PanelCard'
import { toast } from '@/components/toast'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useInsertMenuStore } from '@/stores/insertMenuStore'
import { getBatchSelectionFromLayout, planBatchConnections, type BatchDestination, type BatchSelection } from '../canvasBatchConnections'
import type { SelectionLayout } from '../utils/groupFrame'
import { listVisibleCanvasNodeTypes } from '../canvasConfigRuntime'
import { dashedConnectionStyle, solidConnectionStyle } from '../edges/edgeStyle'
import { HANDLE_HORIZONTAL_OFFSET } from '../nodes/taskNodeHelpers'
import { getTaskNodeSchema } from '../nodes/taskNodeSchema'
import NodeCreationMenu, { NODE_CREATION_PANEL_CLASS_NAME } from '../panels/NodeCreationMenu'
import { getConnectionDropHandles } from '../utils/connectionDropTarget'
import { toCanvasViewportPoint, type XY } from '../utils/nodeBounds'
import { CanvasHandlePlus } from './CanvasHandlePlus'

type BatchMenu = { screen: XY; position: XY }
type BatchDrag = { pointerId: number; point: XY; handle: HTMLElement | null }

// 拖动和松手都按当次指针位置取最上层卡片或输入加号，不使用上一帧的目标。
function readDropHandle(root: HTMLElement, point: XY) {
  return getConnectionDropHandles(root, point, 'target', null)[0] ?? null
}

// 只认挂载中的真实输入端口，不从展示层生成节点或端口身份。
function readDestination(handle: HTMLElement | null): BatchDestination | null {
  const nodeId = handle?.closest('.react-flow__node')?.getAttribute('data-id')
  const handleId = handle?.getAttribute('data-handleid')
  return nodeId && handleId ? { nodeId, handleId } : null
}

// 有新增连线时静默完成，只提示未连上或异常；返回值用于新建后清理旧框选遮罩。
function submitBatch(selection: BatchSelection, destination: BatchDestination): boolean {
  try {
    const count = useRFStore.getState().connectSelection(selection.ids, destination)
    if (!count) toast('当前选区没有可连接的节点', 'warning')
    return count > 0
  } catch (error) {
    toast(error instanceof Error ? error.message : '批量连线失败', 'error')
    return false
  }
}

// 按可连性筛选类型，点击外部或选择类型时收起菜单；菜单贴边时仍保留松手时的画布坐标。
function BatchCreationMenu({ selection, menu, onClose }: { selection: BatchSelection; menu: BatchMenu; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const flowStore = useStoreApi()
  const config = useCanvasModelCatalogStore(state => state.config)
  useEffect(() => {
    // 点击菜单以外的区域时，仍允许底层画布正常处理选区。
    const closeOutside = (event: globalThis.PointerEvent) => {
      if (!ref.current?.contains(event.target as Element)) onClose()
    }
    window.addEventListener('pointerdown', closeOutside, true)
    return () => window.removeEventListener('pointerdown', closeOutside, true)
  }, [onClose])
  if (!config) return null
  const options = listVisibleCanvasNodeTypes(config).flatMap(item => {
    const destination = { kind: item.id, position: menu.position }
    const plan = planBatchConnections([], [], selection, destination, config)
    if (!plan.length) return []
    return [{ schema: getTaskNodeSchema(item.id), targetHandleId: plan[0].targetHandle, icon: item.icon,
      label: item.name, description: item.description }]
  })
  // 保持在应用根节点内，画布快捷键才能把菜单点击识别为应用内操作。
  return (
    <PanelCard ref={ref} padding="compact" className={`${NODE_CREATION_PANEL_CLASS_NAME} fixed z-60 w-62 max-w-[calc(100vw_-_24px)] max-h-[calc(100dvh_-_24px)] overflow-y-auto`}
      style={{ left: Math.max(12, Math.min(menu.screen.x + 10, window.innerWidth - 260)),
        top: Math.max(12, Math.min(menu.screen.y + 10, window.innerHeight - (86 + options.length * 60))) }}>
      <NodeCreationMenu title="批量连线 · 新建节点" options={options} emptyMessage="没有可连接的新节点类型"
        onSelect={({ schema }) => {
          onClose()
          // React Flow 在选中新节点后仍会保留旧选框，需解除遮罩才能直接操作新卡片。
          if (submitBatch(selection, { kind: schema.kind, position: menu.position })) {
            flowStore.setState({ nodesSelectionActive: false })
          }
        }} />
    </PanelCard>
  )
}

// 拖线时用虚线跟随指针，命中可连接目标后改用实线和同色圆点。
function BatchPreview({ selection, start, drag, zoom }: { selection: BatchSelection; start: XY; drag: BatchDrag; zoom: number }) {
  const nodes = useRFStore(state => state.nodes)
  const edges = useRFStore(state => state.edges)
  const config = useCanvasModelCatalogStore(state => state.config)
  const canConnect = useMemo(() => {
    const destination = readDestination(drag.handle)
    return destination && config && planBatchConnections(nodes, edges, selection, destination, config).length > 0
  }, [nodes, edges, selection, config, drag.handle])
  const rect = canConnect ? drag.handle?.getBoundingClientRect() : null
  const end = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : drag.point
  // Portal 在画布视口外。先按屏幕坐标取加号右缘，再反算路径坐标，让线宽和虚线间距随画布一起缩放。
  const [path] = getBezierPath({ sourceX: (start.x + 13) / zoom, sourceY: start.y / zoom, sourcePosition: Position.Right,
    targetX: end.x / zoom, targetY: end.y / zoom, targetPosition: Position.Left, curvature: 0.35 })
  return createPortal(
    <svg className="tc-batch-connection-preview pointer-events-none fixed inset-0 z-50 size-full" fill="none" aria-hidden>
      <path d={path} transform={`scale(${zoom})`} style={canConnect ? solidConnectionStyle : dashedConnectionStyle} />
      {rect && <circle cx={end.x} cy={end.y} r={5} fill={solidConnectionStyle.stroke} stroke="#fff" strokeWidth={2} />}
    </svg>, document.body,
  )
}

// 按选框右侧锚点定位加号，捕获指针以支持跨卡片拖动，取消手势、失焦或切换选区时清除预览。
function SelectionOutput({ root, selection }: { root: HTMLElement; selection: BatchSelection }) {
  const transform = useStore(state => state.transform)
  const flow = useReactFlow()
  const [drag, setDrag] = useState<BatchDrag | null>(null)
  const [menu, setMenu] = useState<BatchMenu | null>(null)
  const active = !!drag || !!menu
  useEffect(() => {
    if (!active) return
    // Esc 只结束当前拖线或菜单，保留原选区。
    const cancel = () => { setDrag(null); setMenu(null) }
    // 在画布快捷键之前消费本次取消操作。
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('blur', cancel)
    }
  }, [active])
  const { x: anchorX, y } = toCanvasViewportPoint(selection.anchor, transform)
  const x = anchorX + HANDLE_HORIZONTAL_OFFSET
  const bounds = drag ? root.getBoundingClientRect() : null

  // 固定本次落点，兼容键盘激活加号时直接选择新建类型。
  const openMenu = (screen: XY) => {
    setMenu({ screen, position: flow.screenToFlowPosition(screen, { snapToGrid: false }) })
  }

  // 只有松在真实空白底面才新建。禁用端口、选区自身和遮挡层均不触发新建。
  const finish = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== drag?.pointerId) return
    setDrag(null)
    const point = { x: event.clientX, y: event.clientY }
    const destination = readDestination(readDropHandle(root, point))
    if (destination) return submitBatch(selection, destination)
    const hit = root.ownerDocument.elementFromPoint(point.x, point.y)
    if (!hit || !root.contains(hit)) return
    if (hit.classList.contains('react-flow__pane')) openMenu(point)
    else if (hit.closest('.react-flow__node, .react-flow__nodesselection-rect')) toast('当前目标不可连接', 'warning')
  }
  return (
    <>
      <button type="button" className="nodrag nopan absolute z-20 grid size-[26px] touch-none cursor-crosshair place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-indigo-500"
        aria-label="批量连线" title="拖到目标节点或空白处批量连线" style={{ left: x - 13, top: y - 13 }}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          event.stopPropagation()
          useInsertMenuStore.getState().closeMenu()
          event.currentTarget.setPointerCapture(event.pointerId)
          setDrag({ pointerId: event.pointerId, point: { x: event.clientX, y: event.clientY }, handle: null })
        }}
        onPointerMove={event => {
          if (event.pointerId !== drag?.pointerId) return
          const point = { x: event.clientX, y: event.clientY }
          setDrag({ pointerId: event.pointerId, point, handle: readDropHandle(root, point) })
        }}
        onPointerUp={finish} onLostPointerCapture={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
        onClick={event => {
          event.stopPropagation()
          if (event.detail === 0) {
            const rect = event.currentTarget.getBoundingClientRect()
            openMenu({ x: rect.right, y: rect.top + rect.height / 2 })
          }
        }}>
        <CanvasHandlePlus zoom={transform[2]} screenSpace />
      </button>
      {drag && bounds && <BatchPreview selection={selection} start={{ x: x + bounds.left, y: y + bounds.top }} drag={drag} zoom={transform[2]} />}
      {menu && <BatchCreationMenu selection={selection} menu={menu} onClose={() => setMenu(null)} />}
    </>
  )
}

// 按画布和选区身份隔离局部交互，框选过程和移动节点时不暴露旧起点。
export default function CanvasSelectionConnectHandle({ layout }: { layout: SelectionLayout }) {
  const root = useStore(state => state.domNode)
  const selecting = useStore(state => state.userSelectionActive)
  const flowId = useUIStore(state => state.currentFlow.id)
  const config = useCanvasModelCatalogStore(state => state.config)
  const selection = useMemo(() => !selecting && config ? getBatchSelectionFromLayout(layout, config) : null, [config, layout, selecting])
  if (!root || !selection) return null
  return <SelectionOutput key={JSON.stringify([flowId, selection.ids])} root={root} selection={selection} />
}
