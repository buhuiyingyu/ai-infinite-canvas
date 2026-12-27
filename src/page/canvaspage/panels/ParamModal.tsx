import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { Button } from '@/components/AppButton'
import { TextareaField as Textarea } from '@/components/form-fields'
import React, { useEffect } from 'react'

import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { updateTaskSchemaInput } from '../nodes/function/schema-input'

// 编辑当前图片或视频的真实 inputs.prompt；只提交用户编辑项，不复制旧节点快照或补默认字段。
export default function ParamModal() {
  const nodeId = useUIStore(s => s.paramNodeId)
  const close = useUIStore(s => s.closeParam)
  const nodes = useRFStore(s => s.nodes)
  const update = useRFStore(s => s.updateNodeData)
  const runSelected = useRFStore(s => s.runSelected)
  const n = nodes.find(n => n.id === nodeId)
  const kind = (n?.data as any)?.kind as string | undefined
  const [prompt, setPrompt] = React.useState<string>()
  useEffect(()=>{
    if (n) {
      const inputs = n.data.inputs as Record<string, unknown>
      setPrompt(typeof inputs?.prompt === 'string' ? inputs.prompt : undefined)
    }
  },[nodeId])

  // 提交时使用最新节点输入，保留弹窗打开后到达的服务端字段及其他用户编辑。
  const saveRun = () => {
    if (!n || prompt === undefined) return
    updateTaskSchemaInput(n.id, n.data.inputs as Record<string, unknown>, 'inputs.prompt', prompt, update)
    runSelected()
    close()
  }
  const isPromptSupportedKind =
    kind === 'image' ||
    kind === 'video'

  return (
    <Modal open={!!nodeId} onOpenChange={(open) => { if (!open) (close)(); }} title="参数" className="param-modal">{!n && <div className="param-modal-empty">节点不存在</div>}{n && (
        <div className="param-modal-body">
          {isPromptSupportedKind && (prompt === undefined ? <div role="alert">节点缺少 inputs.prompt，无法编辑</div>
            : <Textarea label="提示词" rows={4} value={prompt} onChange={event => setPrompt(event.currentTarget.value)} className="param-modal-field" />)}
          <div className="param-modal-footer flex flex-wrap items-center gap-3 justify-end mt-3"><div className="param-modal-footer-actions flex flex-wrap items-center gap-2"><Button variant="ghost" onClick={close} className="param-modal-cancel">取消</Button><Button onClick={saveRun} disabled={!isPromptSupportedKind || prompt === undefined} className="param-modal-save">保存并执行</Button></div></div>
        </div>
      )}</Modal>
  )
}
