// 渲染跟随节点且不随画布缩放的下方操作区，并管理参考与提示词联想的局部交互。
import React from 'react'
import type { TaskNodeSubmission } from '../useTaskNodeSubmission'
import { NodeToolbar, Position } from '@xyflow/react'
import { markDraftPromptUsed, suggestDraftPrompts } from '@/api/prompts'
import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { CanvasNodeGenerationControls } from '../../CanvasNodeGenerationControls'
import { importCanvasMediaFiles } from '../../../import/canvasMediaImport'
import { CANVAS_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { getMediaUploadAccept, type MediaUploadPolicy } from '@/lib/assets/mediaValidation'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { isCanvasConnectionAllowed } from '../../../canvasConfigRuntime'
import { getNodeAbsPosition } from '../../../utils/nodeBounds'
import { useRemoveUpstreamReference } from '../../function/reference-remove'
import { ExpandableNodePanel } from './ExpandableNodePanel'
import type { AssetMentionRef } from '../../function/actionHelpers'
import type { TaskNodeCoreType } from '../../taskNodeSchema'
import { collectConnectedUpstreamReferenceItems, type UpstreamReferenceDisplayItem } from '../upstreamReferences'
import { ControlChips } from './ControlChips'
import { NodeCreditEstimate } from '../../NodeCreditEstimate'
import { PromptSection, type MentionSuggestionItem } from './PromptSection'
import type { NodePromptMediaInput } from '../../function/nodePromptReferences'
import type { useNodePromptDraft } from '../useNodePromptDraft'
import { UpstreamReferenceStrip } from './UpstreamReferenceStrip'

const EMPTY_UPSTREAM_REFERENCE_ITEMS: UpstreamReferenceDisplayItem[] = []
// 仅作为操作区的空白提示，接口配置的模式文案优先，不写入节点提示词或生成请求。
const DEFAULT_PROMPT_PLACEHOLDERS: Record<TaskNodeCoreType, string> = {
  video: '描述你想要生成的画面内容，@引用素材',
  image: '可直接文字生图，或上传图片输入文字指令对图片进行编辑；输入 @ 引用素材、/ 调用 Skill',
  audio: '输入你的音频创作需求',
  text: '输入文字生成内容，如：写一条 15 秒短片脚本',
}

type TaskNodeBottomPanelProps = {
  visible: boolean
  nodeId: string
  nodeType: TaskNodeCoreType
  status: string
  viewOnly: boolean
  prompt: string
  setPrompt: (value: string) => void
  onUpdatePrompt: ReturnType<typeof useNodePromptDraft>['updateBottomPanelPrompt']
  mediaInputs?: NodePromptMediaInput[]
  placeholder?: string
  skill: SkillItem | null
  onSkillChange: (skill: SkillItem | null, prompt?: string) => void
  mentionOptions: AssetMentionRef[]
  onMentionApplied: (item: MentionSuggestionItem) => void
  submission: TaskNodeSubmission
}

// 协调参考、正文及引用绑定，面板高度跟随内容；组合输入交给积分预估，原有发送门禁保持不变。
export function TaskNodeBottomPanel({
  visible, nodeId, nodeType, status, viewOnly,
  prompt, setPrompt, onUpdatePrompt, mediaInputs, placeholder, skill, onSkillChange,
  mentionOptions, onMentionApplied, submission,
}: TaskNodeBottomPanelProps) {
  const { handleRun, isRunning, submitting, auditing, submitError, runDisabledReason: submissionDisabledReason } = submission
  const [composingNodeId, setComposingNodeId] = React.useState<string | null>(null)
  // 面板隐藏、切换节点或编辑锁定时可能收不到 compositionend，清理局部状态避免预估一直暂停。
  React.useEffect(() => { setComposingNodeId(null) }, [nodeId, visible, viewOnly, isRunning])
  // 只接收正文输入区的组合事件，不让模型参数或其他控件的输入暂停积分预估。
  function handlePromptCompositionStart(event: React.CompositionEvent<HTMLDivElement>) {
    if (!viewOnly && !isRunning && event.target instanceof HTMLElement && event.target.closest('.task-node-prompt__input-wrap')) {
      setComposingNodeId(nodeId)
    }
  }
  // 正文组合结束或失焦都结束暂停；仅更新局部编辑状态，不拦截输入法、候选菜单或正文回写。
  function handlePromptCompositionEnd(event: React.CompositionEvent<HTMLDivElement> | React.FocusEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLElement && event.target.closest('.task-node-prompt__input-wrap')) setComposingNodeId(null)
  }
  const serializedUpstreamReferenceItems = useRFStore(React.useCallback((state) => {
    if (!visible) return ''
    const items = collectConnectedUpstreamReferenceItems(state.nodes, state.edges, nodeId)
    return items.map(item => JSON.stringify(item)).join('\n')
  }, [nodeId, visible]))
  const upstreamReferenceItems = React.useMemo<UpstreamReferenceDisplayItem[]>(() => {
    if (!serializedUpstreamReferenceItems) return EMPTY_UPSTREAM_REFERENCE_ITEMS
    return serializedUpstreamReferenceItems.split('\n').filter(Boolean)
      .map(item => JSON.parse(item) as UpstreamReferenceDisplayItem)
  }, [serializedUpstreamReferenceItems])
  const uploadInputRef = React.useRef<HTMLInputElement>(null)
  const config = useCanvasModelCatalogStore(state => state.config)
  const uploadPolicy: MediaUploadPolicy = React.useMemo(() => ({
    ...CANVAS_MEDIA_UPLOAD_POLICY,
    rules: Object.fromEntries(Object.entries(CANVAS_MEDIA_UPLOAD_POLICY.rules)
      .filter(([kind]) => config && isCanvasConnectionAllowed(kind, nodeType, config))),
  }), [config, nodeType])
  // 参考上传放在目标左侧；组内节点先换算绝对坐标，上传与身份校验沿用公共入口。
  const handleReferenceUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files || [])
    event.currentTarget.value = ''
    const ui = useUIStore.getState()
    const nodes = useRFStore.getState().nodes
    const target = nodes.find(node => node.id === nodeId)
    if (!files.length || !target || ui.viewOnly) return
    const position = getNodeAbsPosition(target, new Map(nodes.map(node => [node.id, node])))
    await importCanvasMediaFiles(files, {
      position: { x: position.x - 500, y: position.y }, policy: uploadPolicy, targetNodeId: nodeId,
      context: { project_id: ui.currentProject?.id || undefined, canvas_id: ui.currentFlow.id || undefined, canvas_name: ui.currentFlow.name },
    })
  }
  const deleteEdge = useRFStore(state => state.deleteEdge)
  const handleRemoveUpstreamReference = useRemoveUpstreamReference({ deleteEdge })

  const promptSuggestMode = useUIStore(state => state.promptSuggestMode)
  const suggestionsAllowed = promptSuggestMode !== 'off' && nodeType !== 'video'
  const [suggestionsEnabled, setSuggestionsEnabled] = React.useState(() => suggestionsAllowed)
  const [promptSuggestions, setPromptSuggestions] = React.useState<string[]>([])
  const [activeSuggestion, setActiveSuggestion] = React.useState(0)
  const suggestTimeout = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (!suggestionsAllowed && suggestionsEnabled) setSuggestionsEnabled(false)
  }, [suggestionsAllowed, suggestionsEnabled])
  // 与原节点保持相同的 260ms 联想节奏，并在输入变化或卸载时清理待发定时器。
  React.useEffect(() => {
    if (suggestTimeout.current) {
      window.clearTimeout(suggestTimeout.current)
      suggestTimeout.current = null
    }
    const value = prompt.trim()
    if (!value || value.length < 6 || !suggestionsEnabled || !suggestionsAllowed) {
      setPromptSuggestions([])
      setActiveSuggestion(0)
      return
    }
    suggestTimeout.current = window.setTimeout(async () => {
      try {
        const mode = promptSuggestMode === 'semantic' ? 'semantic' : 'history'
        const result = await suggestDraftPrompts({ q: value, ...(mode === 'semantic' ? { mode } : {}) })
        setPromptSuggestions(result.prompts || [])
        setActiveSuggestion(0)
      } catch {
        setPromptSuggestions([])
        setActiveSuggestion(0)
      }
    }, 260)
    return () => {
      if (suggestTimeout.current) {
        window.clearTimeout(suggestTimeout.current)
        suggestTimeout.current = null
      }
    }
  }, [prompt, suggestionsEnabled, suggestionsAllowed, promptSuggestMode])

  // 候选来自共用编辑器，面板只需在菜单展开时允许内容溢出。
  const [mentionOpen, setMentionOpen] = React.useState(false)

  if (!visible) return null
  // 提交状态和素材门禁由共用 Hook 维护；面板额外限制空白草稿，不阻止空文案积分预估。
  const runDisabledReason = submissionDisabledReason || (!prompt.trim() ? '请先填写生成描述' : undefined)
  // NodeToolbar 负责屏幕定位。面板不单独滚动，候选和提示词建议打开时允许浮层越过边界。
  return <NodeToolbar className="tc-task-node__toolbar" position={Position.Bottom} align="center">
    <ExpandableNodePanel nodeId={nodeId}
      data-node-ui-owner={nodeId}
      className={`tc-task-node__toolbar-frame tc-task-node__toolbar-frame--media max-w-[min(650px,_calc(100vw_-_48px))] relative z-10 border-slate-200 shadow-[0_16px_32px_-8px_rgba(15,23,42,0.18)] ${mentionOpen || promptSuggestions.length ? 'overflow-visible' : 'overflow-hidden'}`}
      style={{ width: 'min(650px, calc(100vw - 48px))' }}
    >
      <div className="flex flex-col gap-2.5">
        <div className="tc-task-node__toolbar-body flex flex-col gap-1.5">
          <input ref={uploadInputRef} type="file" hidden multiple accept={getMediaUploadAccept(uploadPolicy)} onChange={handleReferenceUpload} />
          <UpstreamReferenceStrip
            canAddEntity={Boolean(config && isCanvasConnectionAllowed('entity', nodeType, config))}
            disabled={viewOnly || isRunning}
            targetNodeId={nodeId}
            items={upstreamReferenceItems}
            onRemove={handleRemoveUpstreamReference}
            onUpload={() => uploadInputRef.current?.click()}
            uploadDisabled={viewOnly || isRunning || !Object.keys(uploadPolicy.rules).length}
          />
          <div className="tc-task-node__composer flex min-w-0 flex-col gap-2 pt-3"
            onCompositionStartCapture={handlePromptCompositionStart} onCompositionEndCapture={handlePromptCompositionEnd}
            onBlurCapture={handlePromptCompositionEnd}>
          <PromptSection
            targetNodeId={nodeId}
            skillMode={nodeType}
            skill={skill}
            onSkillChange={onSkillChange}
            prompt={prompt}
            mediaInputs={mediaInputs}
            readOnly={isRunning || viewOnly}
            setPrompt={setPrompt}
            onUpdateNodeData={onUpdatePrompt}
            onSubmit={!runDisabledReason && !isRunning ? handleRun : undefined}
            placeholder={placeholder || DEFAULT_PROMPT_PLACEHOLDERS[nodeType]}
            suggestionsAllowed={suggestionsAllowed}
            setSuggestionsEnabled={setSuggestionsEnabled}
            promptSuggestions={promptSuggestions}
            activeSuggestion={activeSuggestion}
            setActiveSuggestion={setActiveSuggestion}
            setPromptSuggestions={setPromptSuggestions}
            markPromptUsed={value => { void markDraftPromptUsed({ prompt: value }).catch(() => {}) }}
            mentionOptions={mentionOptions}
            onMenuOpen={setMentionOpen}
            onMentionApplied={onMentionApplied}
          />
          <div className="tc-task-node__toolbar-footer flex flex-col gap-2">
          <div className="tc-task-node__toolbar-controls tc-task-node__toolbar-controls--footer flex flex-wrap items-center gap-2.5">
            <CanvasNodeGenerationControls nodeId={nodeId} nodeType={nodeType} disabled={viewOnly || isRunning} />
            <div className="ml-auto min-w-0 shrink-0">
              <ControlChips isRunning={isRunning} auditing={auditing} submitting={submitting || status === 'submitting'} label={nodeType === 'image' ? '生成图片' : nodeType === 'video' ? '生成视频' : '生成文本'} onRun={handleRun} runDisabledReason={runDisabledReason}
                estimate={!viewOnly && nodeType !== 'audio' ? <NodeCreditEstimate nodeId={nodeId} prompt={prompt} isComposing={composingNodeId === nodeId && !isRunning} /> : undefined} />
            </div>
          </div>
          {/* 与模型按钮图标左边缘对齐：按钮的 px-2.5 内边距加 1px 透明边框。 */}
          {submitError && <span role="alert" className="pl-[calc(var(--spacing)*2.5+1px)] text-xs text-destructive">{submitError.code !== undefined && <code className="mr-2">{submitError.code}</code>}{submitError.message}</span>}
        </div>
          </div>
        </div>
      </div>
    </ExpandableNodePanel>
  </NodeToolbar>
}
