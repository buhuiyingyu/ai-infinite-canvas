import { Button } from '@/components/AppButton'
import { useCallback, useRef, useState } from 'react'
import { ReactFlow, Background, BackgroundVariant, Controls, MiniMap, ReactFlowProvider, ConnectionLineType, addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import TaskNode from '@/page/canvaspage/nodes/TaskNode'
import { solidConnectionStyle } from '../edges/edgeStyle'
import { useRFStore } from '@/stores/canvasStore'

import { usePreventBrowserSwipeNavigation } from '@/lib/usePreventBrowserSwipeNavigation'

type Props = { nodeId: string; onClose: () => void }

// 展示子流程编辑弹层，并将保存与关闭操作交给原有画布流程。
export default function SubflowEditor({ nodeId, onClose }: Props) {
  const node = useRFStore(s => s.nodes.find(n => n.id === nodeId))
  const updateNodeData = useRFStore(s => s.updateNodeData)
  const [open] = useState(true)
  const [nodes, setNodes] = useState<Node[]>(() => (node?.data as any)?.subflow?.nodes || [])
  const [edges, setEdges] = useState<Edge[]>(() => (node?.data as any)?.subflow?.edges || [])
  const rootRef = useRef<HTMLDivElement | null>(null)

  usePreventBrowserSwipeNavigation({ rootRef, withinSelector: '.tc-subflow-editor__flow' })

  const onNodesChange = useCallback((changes: any[]) => setNodes((nds) => applyNodeChanges(changes, nds)), [])
  const onEdgesChange = useCallback((changes: any[]) => setEdges((eds) => applyEdgeChanges(changes, eds)), [])
  const onConnect = useCallback((c: Connection) => setEdges((eds) => addEdge({ ...c, type: 'smoothstep', animated: true }, eds)), [])

  const save = () => {
    updateNodeData(nodeId, { subflow: { nodes, edges } })
    onClose()
  }

  if (!open) return null
  return (
    <div className="tc-subflow-editor fixed inset-0 bg-muted z-50 flex items-center justify-center"><div ref={rootRef} className="w-[88%] h-[88%] bg-[var(--card)] text-inherit rounded-lg overflow-hidden shadow-sm border border-border"><div className="p-2.5 flex justify-between items-center" style={{borderBottom: '1px solid rgba(127,127,127,.2)'}}><h5 className="font-semibold tracking-tight text-lg">编辑子工作流 - {String(node?.data?.label || nodeId)}</h5><div className="flex flex-wrap items-center gap-2"><Button size="xs" onClick={save} >保存</Button><Button size="xs" variant="secondary" onClick={onClose} >关闭</Button></div></div><div className="h-[calc(100%_-_44px)]"><ReactFlowProvider>
            <ReactFlow
              className="tc-subflow-editor__flow"
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              nodeTypes={{ taskNode: TaskNode }}
              fitView
              connectionLineType={ConnectionLineType.SmoothStep}
              connectionLineStyle={solidConnectionStyle}
            >
              <MiniMap  position="bottom-left" />
              <Controls  position="bottom-left" />
              <Background  gap={16} size={1} color="#2a2f3a" variant={BackgroundVariant.Dots} />
            </ReactFlow>
          </ReactFlowProvider></div></div></div>
  )
}
