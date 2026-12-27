// 协调组节点工具栏、工作流保存对话框及模板封面上传。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Node as FlowNode, Edge as FlowEdge } from '@xyflow/react'
import { IMAGE_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { readFlowNodeData } from './canvasConnectionHandles'
import { resolveNodePrimaryImageUrl } from './useCanvasImageResources'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { InputField as TextInput, TextareaField as Textarea } from '@/components/form-fields'
import { Button } from '@/components/AppButton'
import type { GroupSelectionActionModule, GroupWorkflowDialogState, ToolbarLeafAction } from './nodes/function/types'
import { useRFStore } from '@/stores/canvasStore'
import { toast } from '@/components/toast'
import { useUIStore } from '@/stores/uiStore'
import { type ProjectDto } from '@/api/types'
import { createServerAsset } from '@/api/assets'
import { uploadMediaFile } from '@/lib/assets/mediaUploadService'
import { getMediaUploadAccept } from '@/lib/assets/mediaValidation'
import { listAllProjectPages } from '@/lib/projects/projectService'
import { formatErrorMessage } from './utils/formatErrorMessage'
import { GroupTemplateModal, type TemplateSaveMode, type TemplateVisibility } from './components/GroupTemplateModal'

// 按一层分组约束收集目标组及直属节点、组内连线，供创建动作和弹窗提交使用。
function collectGroupSubgraph(groupId: string): { nodes: FlowNode[]; edges: FlowEdge[]; groupLabel: string } | null {
  const { nodes: stateNodes, edges: stateEdges } = useRFStore.getState()
  const rootGroup = stateNodes.find(node => node.id === groupId && node.type === 'groupNode')
  if (!rootGroup) return null

  const nodes = stateNodes
    .filter(node => node.id === groupId || node.parentId === groupId)
    .map(node => ({ ...node, selected: false, dragging: false }))
  const includedNodeIds = new Set(nodes.map(node => node.id))
  const edges = stateEdges
    .filter(edge => includedNodeIds.has(edge.source) && includedNodeIds.has(edge.target))
    .map(edge => ({ ...edge, selected: false, animated: false }))
  const groupLabel = String(readFlowNodeData(rootGroup).label || groupId).trim() || groupId
  return { nodes, edges, groupLabel }
}

// 从已收集的子图节点中查找预览图片，避免重新读取并遍历画布。
function resolveSubgraphPreviewImageUrl(nodes: readonly FlowNode[]): string | null {
  for (const node of nodes) {
    const imageUrl = resolveNodePrimaryImageUrl(node, 'thumbnailUrl')
    if (imageUrl) return imageUrl
  }
  return null
}

// 组选区共享同一执行上下文，弹窗在画布内原位置挂载并保留上传和取消时序。
export function useCanvasGroupActions(selectedGroupIds: string[], singleGroupId: string | null, dragging: boolean) {
  const currentProject = useUIStore(s => s.currentProject)
  const [runningGroupId, setRunningGroupId] = useState<string | null>(null)
  const [savingWorkflowGroupId, setSavingWorkflowGroupId] = useState<string | null>(null)
  const [workflowNameDialog, setWorkflowNameDialog] = useState<GroupWorkflowDialogState | null>(null)
  const [workflowNameInput, setWorkflowNameInput] = useState('')
  const [workflowDescriptionInput, setWorkflowDescriptionInput] = useState('')
  const [workflowCoverUrlInput, setWorkflowCoverUrlInput] = useState('')
  const [templateSaveMode, setTemplateSaveMode] = useState<TemplateSaveMode>('create')
  const [templateVisibility, setTemplateVisibility] = useState<TemplateVisibility>('private')
  const [templateProjects, setTemplateProjects] = useState<ProjectDto[]>([])
  const [selectedTemplateProjectId, setSelectedTemplateProjectId] = useState('')
  const [templateCoverUploading, setTemplateCoverUploading] = useState(false)
  const templateCoverUploadInputRef = useRef<HTMLInputElement | null>(null)

  // 组选区排序只作用于单独选中的一个组；混合选区和多组选区不构成排序范围。
  const layoutScope = useMemo(() => {
    return !dragging && singleGroupId ? { groupId: singleGroupId } : null
  }, [dragging, singleGroupId])

  const canSaveSelectedGroupWorkflow = !!singleGroupId && !savingWorkflowGroupId
  // 打开组创建弹窗并初始化本次编辑值，固定文案由弹窗模式决定。
  const openWorkflowNameDialog = useCallback((state: GroupWorkflowDialogState) => {
    setWorkflowNameDialog(state)
    setWorkflowNameInput(state.initialName)
    setWorkflowDescriptionInput('')
    setWorkflowCoverUrlInput('')
    if (state.mode === 'template') {
      setTemplateSaveMode('create')
      setTemplateVisibility('private')
      setTemplateProjects([])
      setSelectedTemplateProjectId('')
    }
  }, [])

  // 关闭时清空上次创建或更新模板时填写的内容。
  const closeWorkflowNameDialog = useCallback(() => {
    setWorkflowNameDialog(null)
    setWorkflowNameInput('')
    setWorkflowDescriptionInput('')
    setWorkflowCoverUrlInput('')
    setTemplateSaveMode('create')
    setTemplateVisibility('private')
    setTemplateProjects([])
    setSelectedTemplateProjectId('')
    setTemplateCoverUploading(false)
  }, [])

  useEffect(() => {
    if (workflowNameDialog?.mode !== 'template') return
    let cancelled = false
    const controller = new AbortController()

    void listAllProjectPages(controller.signal)
      .then((projects) => {
        if (cancelled) return
        setTemplateProjects(projects)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        console.error('加载模板项目失败:', error)
        setTemplateProjects([])
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [workflowNameDialog])

  useEffect(() => {
    if (workflowNameDialog?.mode !== 'template') return
    if (templateSaveMode !== 'update') return
    if (!selectedTemplateProjectId && templateProjects.length > 0) {
      setSelectedTemplateProjectId(templateProjects[0].id)
      return
    }
    const selectedProject = templateProjects.find((project) => project.id === selectedTemplateProjectId) ?? null
    if (!selectedProject) return

    setWorkflowNameInput((selectedProject.name || '').trim())
    setWorkflowDescriptionInput('')
    setWorkflowCoverUrlInput('')
    setTemplateVisibility('private')
  }, [selectedTemplateProjectId, templateProjects, templateSaveMode, workflowNameDialog])

  // 上传完成前不重复打开文件选择器。
  const triggerTemplateCoverUpload = useCallback(() => {
    if (templateCoverUploading) return
    templateCoverUploadInputRef.current?.click()
  }, [templateCoverUploading])

  // 模板封面仅使用新上传结果，接口异常直接展示错误。
  const handleTemplateCoverUploadInputChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files || [])
    event.currentTarget.value = ''
    const imageFile = files.find((file) => String(file.type || '').startsWith('image/'))
    if (!imageFile) {
      toast('请选择图片文件', 'warning')
      return
    }

    const uploadProjectId = (() => {
      if (templateSaveMode === 'update') {
        const targetId = selectedTemplateProjectId.trim()
        if (targetId) return targetId
      }
      const currentId = String(currentProject?.id || '').trim()
      return currentId || undefined
    })()

    setTemplateCoverUploading(true)
    try {
      const uploaded = await uploadMediaFile(imageFile, { policy: IMAGE_UPLOAD_POLICY, context: { project_id: uploadProjectId, is_canva: false } })
      setWorkflowCoverUrlInput(uploaded.url)
      toast('模板封面上传成功', 'success')
    } catch (error: unknown) {
      console.error(error)
      toast(formatErrorMessage(error), 'error')
    } finally {
      setTemplateCoverUploading(false)
    }
  }, [currentProject?.id, selectedTemplateProjectId, templateSaveMode])

  // 单组和多组共用执行入口，多组一次交给会话动作处理。
  const runGroupNodeAction = useCallback((action: ToolbarLeafAction<GroupSelectionActionModule>) => {
    void action.handlerFile.execute({
      canSaveSelectedGroupWorkflow,
      // 只有一个组壳与普通节点混选时，保留原先只添加直接选中节点的规则。
      selectedGroupIds: !singleGroupId && selectedGroupIds.length === 1 ? [] : selectedGroupIds,
      projectId: currentProject?.id,
      layoutScope,
      runningGroupId,
      setRunningGroupId,
      collectGroupSubgraph,
      resolveSubgraphPreviewImageUrl,
      openWorkflowNameDialog,
    })
  }, [canSaveSelectedGroupWorkflow, collectGroupSubgraph, currentProject?.id, layoutScope, openWorkflowNameDialog, resolveSubgraphPreviewImageUrl, runningGroupId, selectedGroupIds, singleGroupId])

  // 组节点顶部按钮共用画布执行上下文，点击时由各自的 handlerFile 处理。
  const groupActionExecutor = useMemo(() => ({
    execute: runGroupNodeAction,
    runningGroupId,
    selectedGroupId: singleGroupId,
  }), [runGroupNodeAction, runningGroupId, singleGroupId])

  // 提交前重新读取组成员和当前项目，禁止保存已解散的组。
  const submitWorkflowNameDialog = useCallback(async () => {
    const dialog = workflowNameDialog
    if (!dialog) return
    const name = workflowNameInput.trim()
    const description = workflowDescriptionInput.trim()
    if (!name) {
      toast('请输入名称', 'warning')
      return
    }

    const projectId = String(currentProject?.id || '').trim()
    if (!projectId) {
      toast('请先选择项目', 'warning')
      return
    }

    const subgraph = collectGroupSubgraph(dialog.groupId)
    if (!subgraph || subgraph.nodes.length <= 1) {
      toast('组内没有可保存的工作流节点', 'warning')
      closeWorkflowNameDialog()
      return
    }

    if (dialog.mode === 'asset') {
      const coverUrl = workflowCoverUrlInput.trim() || dialog.previewUrl || ''
      setSavingWorkflowGroupId(dialog.groupId)
      try {
        await createServerAsset({
          name,
          projectId,
          data: {
            kind: 'workflow',
            source: 'group_workflow_asset',
            groupId: dialog.groupId,
            title: name,
            description,
            coverUrl,
            nodes: subgraph.nodes,
            edges: subgraph.edges,
            savedAt: new Date().toISOString(),
          },
        })
        toast('已保存为个人工作流资产', 'success')
        closeWorkflowNameDialog()
      } catch (error: unknown) {
        console.error(error)
        toast(formatErrorMessage(error), 'error')
      } finally {
        setSavingWorkflowGroupId(null)
      }
      return
    }
  }, [
    closeWorkflowNameDialog,
    currentProject?.id,
    workflowDescriptionInput,
    workflowCoverUrlInput,
    workflowNameDialog,
    workflowNameInput,
  ])

  const dialogs = (
    <>
      {workflowNameDialog?.mode === 'template' ? (
        <GroupTemplateModal
          coverUploading={templateCoverUploading}
          previewUrl={workflowNameDialog.previewUrl}
          coverUrl={workflowCoverUrlInput}
          saveMode={templateSaveMode}
          visibility={templateVisibility}
          name={workflowNameInput}
          description={workflowDescriptionInput}
          templateProjects={templateProjects}
          selectedTemplateProjectId={selectedTemplateProjectId}
          onClose={closeWorkflowNameDialog}
          onSubmit={() => { void submitWorkflowNameDialog() }}
          onSaveModeChange={(value) => {
            setTemplateSaveMode(value)
            if (value === 'create') {
              // 切回创建模式时清空历史模板的编辑值。
              setWorkflowNameInput(workflowNameDialog.initialName)
              setWorkflowDescriptionInput('')
              setWorkflowCoverUrlInput('')
              setTemplateVisibility('private')
              setSelectedTemplateProjectId('')
              return
            }
            if (templateProjects.length > 0) {
              setSelectedTemplateProjectId(templateProjects[0].id)
            }
          }}
          onVisibilityChange={setTemplateVisibility}
          onNameChange={setWorkflowNameInput}
          onDescriptionChange={setWorkflowDescriptionInput}
          onSelectedTemplateProjectIdChange={setSelectedTemplateProjectId}
          onTriggerCoverUpload={triggerTemplateCoverUpload}
        />
      ) : (
        <Modal open={Boolean(workflowNameDialog)} onOpenChange={(open) => { if (!open) closeWorkflowNameDialog() }} title="创建工作流">
          <div className="flex flex-col gap-3">
            <TextInput label="名称" value={workflowNameInput} onChange={(event) => setWorkflowNameInput(event.currentTarget.value)}
              placeholder="请输入名称" autoFocus onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                void submitWorkflowNameDialog()
              }} />
            <Textarea label="描述" value={workflowDescriptionInput} onChange={(event) => setWorkflowDescriptionInput(event.currentTarget.value)}
              placeholder="可选：一句话说明这个工作流用途" rows={2} />
            <TextInput label="封面 URL" value={workflowCoverUrlInput} onChange={(event) => setWorkflowCoverUrlInput(event.currentTarget.value)}
              placeholder="可选：https://..." />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" onClick={closeWorkflowNameDialog}>取消</Button>
              <Button onClick={() => { void submitWorkflowNameDialog() }} loading={Boolean(savingWorkflowGroupId)}>保存</Button>
            </div>
          </div>
        </Modal>
      )}
      <input ref={templateCoverUploadInputRef} type="file" accept={getMediaUploadAccept(IMAGE_UPLOAD_POLICY)} onChange={handleTemplateCoverUploadInputChange} className="hidden" />
    </>
  )

  return { groupActionExecutor, dialogs }
}
