// 管理任务节点生成提示词的本地草稿、引用断线与原子保存，不修改结果正文。
import React from 'react'
import { useMentionApplied } from '../function/mention-reference'
import { useApplyPromptSample } from '../function/prompt-samples'
import type { Data } from '../function/actionHelpers'
import type { ChatMention } from '../../chat/museRefs'
import { useRFStore } from '@/stores/canvasStore'
import { rebaseSkillRefs } from '@/page/components/skills/inlineSkill'
import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import { buildNodeSkillPatch, readNodeSkill } from './nodeSkill'
import { removeNodePromptSources, replaceNodePromptBindings, writeNodePromptMediaInputs, type NodePromptMediaInput } from '../function/nodePromptReferences'

// 只按直接入线识别断开的引用，无变化时跳过草稿写入，避免触发新一轮同步。
function cleanDisconnectedReferences(prompt: string, refs: NodePromptMediaInput[], incoming: ReadonlyArray<{ id: string }>) {
  const connected = new Set(incoming.map(link => link.id))
  const removed = new Set(refs.filter(ref => !connected.has(ref.id)).map(ref => ref.id))
  return removed.size ? removeNodePromptSources(prompt, refs, removed) : undefined
}

// 管理操作区提示词与 Skill 草稿；正文输入、素材和范围一次提交，文本结果保持独立。
export function useNodePromptDraft(id: string, data: Data, isPlainTextNode: boolean, viewOnly = false) {
  const updateNodeData = useRFStore(state => state.updateNodeData)
  const rawPrompt = (isPlainTextNode && typeof data.inputs?.prompt === 'string'
    ? data.inputs.prompt : (data as any)?.prompt) as string | undefined
  const nodeSkill = readNodeSkill(data)
  const restorePrompt = !isPlainTextNode || !data.content?.results?.length || Boolean(nodeSkill?.range?.length)
  // 已有内联 Skill 必须恢复配对正文；其他有结果文本保留从空草稿开始的原行为。
  const [prompt, setPrompt] = React.useState<string>(restorePrompt ? rawPrompt || '' : '')
  // 与正文同步恢复素材绑定；结果回写不覆盖本地未提交的文本草稿。
  const [textPromptMediaInputs, setTextPromptMediaInputs] = React.useState<NodePromptMediaInput[] | undefined>(() =>
    isPlainTextNode && restorePrompt ? data.inputs?.media_inputs as NodePromptMediaInput[] | undefined : undefined,
  )
  // 文本操作区草稿不写手写正文，但断线必须同步清理其独立绑定；暂未加载且仍有入线的来源保留。
  React.useEffect(() => {
    if (!isPlainTextNode || !textPromptMediaInputs?.length || !data.connections) return
    const cleaned = cleanDisconnectedReferences(prompt, textPromptMediaInputs, data.connections.incoming)
    if (!cleaned) return
    setPrompt(cleaned.prompt)
    setTextPromptMediaInputs(cleaned.mediaInputs)
  }, [isPlainTextNode, data.connections, prompt, textPromptMediaInputs])
  // 发送瞬间读取最新入线，覆盖断线后同步副作用尚未执行的窗口，保留未初始化的素材草稿。
  function getTextPromptForSubmission() {
    const connections = useRFStore.getState().nodes.find(node => node.id === id)?.data.connections as Data['connections']
    const cleaned = textPromptMediaInputs && cleanDisconnectedReferences(prompt, textPromptMediaInputs, connections?.incoming ?? [])
    return cleaned ?? { prompt, mediaInputs: textPromptMediaInputs }
  }
  // 文本生成提示词由操作区独立持有，正文或结果回写不覆盖草稿；媒体继续同步节点提示词。
  React.useEffect(() => {
    if (!isPlainTextNode && typeof rawPrompt === 'string' && rawPrompt !== prompt) {
      setPrompt(rawPrompt)
    }
  }, [rawPrompt])
  // 正文、素材与 Skill 范围原子保存到 inputs；文本生成输入不写入手写正文或结果。
  const updateBottomPanelPrompt = React.useCallback((patch: { prompt: string; mentions?: ChatMention[]; synchronize?: boolean; skillRefs?: import('@/api/skillRef').SkillRef[] }) => {
    const current = useRFStore.getState().nodes.find(node => node.id === id)?.data
    const inputs = current?.inputs as Record<string, unknown> | undefined
    const existing = (isPlainTextNode ? textPromptMediaInputs ?? inputs?.media_inputs : inputs?.media_inputs) as NodePromptMediaInput[] | undefined
    const previousPrompt = isPlainTextNode ? prompt : String(inputs?.prompt ?? '')
    const currentSkill = readNodeSkill(current ?? {})
    const skills = currentSkill ? [currentSkill] : []
    // 编辑器总会给出 mentions（包括空数组），只传纯文本的入口替换整段正文。
    const { media_inputs: mediaInputs, skill_refs: skillRefs } = patch.mentions === undefined
      ? replaceNodePromptBindings(existing, skills)
      : { media_inputs: writeNodePromptMediaInputs(patch.prompt, patch.mentions, existing, previousPrompt),
          skill_refs: patch.skillRefs ?? rebaseSkillRefs(previousPrompt, patch.prompt, skills) }
    if (!isPlainTextNode) {
      if (inputs?.prompt === patch.prompt && JSON.stringify(existing ?? []) === JSON.stringify(mediaInputs) && JSON.stringify(inputs?.skill_refs) === JSON.stringify(skillRefs)) return
      // 自动编号属于来源变化的派生状态，不新增撤销步骤，也不能清空重做栈。
      updateNodeData(id, { prompt: patch.prompt, inputs: { ...inputs, prompt: patch.prompt, media_inputs: mediaInputs, skill_refs: skillRefs } }, { deferAutoSave: true, preserveHistory: patch.synchronize })
      return
    }
    setPrompt(patch.prompt)
    setTextPromptMediaInputs(mediaInputs)
    updateNodeData(id, { inputs: { ...inputs, prompt: patch.prompt, skill_refs: skillRefs, media_inputs: mediaInputs } }, { deferAutoSave: true, preserveHistory: patch.synchronize })
  }, [id, isPlainTextNode, prompt, textPromptMediaInputs, updateNodeData])
  // 旧入口选择写入唯一 Skill 引用；正文编辑器通过原子更新同时保存范围。
  const changeNodeSkill = React.useCallback((skill: SkillItem | null, nextPrompt?: string) => {
    if (viewOnly) return
    const current = useRFStore.getState().nodes.find(node => node.id === id)?.data as Record<string, unknown> | undefined
    if (!current) return
    const patch = buildNodeSkillPatch(current, skill)
    if (nextPrompt !== undefined && !isPlainTextNode) {
      patch.prompt = nextPrompt
      patch.inputs = { ...(patch.inputs as Record<string, unknown>), prompt: nextPrompt }
    }
    if (nextPrompt !== undefined) setPrompt(nextPrompt)
    updateNodeData(id, patch, { deferAutoSave: true })
  }, [id, viewOnly, isPlainTextNode, updateNodeData])
  // 旧执行路径只在已启用时读取系统提示词；未启用的节点不为不可见默认值创建图更新和撤销记录。
  React.useEffect(() => {
    if (data.showSystemPrompt && (typeof data.systemPrompt !== 'string' || !data.systemPrompt.trim())) {
      updateNodeData(id, { systemPrompt: '你是一个提示词优化助手。请在保持核心意图不变的前提下，把下面的提示词补全为更具体、更可执行的版本；优先明确主体数量、空间关系、前中后景、镜头与构图、光线与材质细节。除非用户明确要求精简，否则不要主动缩短；避免引入血腥、残酷暴力或肢解等直观血腥描写，可用暗示和留白代替。' })
    }
  }, [id, data.showSystemPrompt, data.systemPrompt, updateNodeData])
  const [promptSamplesOpen, setPromptSamplesOpen] = React.useState(false)
  const handleApplyPromptSample = useApplyPromptSample({ updateBottomPanelPrompt, setPromptSamplesOpen })
  // @ 引用的素材绑定和提示词同属操作区草稿，等待显式或后续图编辑保存。
  const handleMentionApplied = useMentionApplied({ data, updateNodeData: (nodeId, patch) => updateNodeData(nodeId, patch, { deferAutoSave: true }), id })
  return {
    prompt, setPrompt, textPromptMediaInputs, updateBottomPanelPrompt, getTextPromptForSubmission,
    nodeSkill, changeNodeSkill, handleMentionApplied,
    openPromptSamples: () => setPromptSamplesOpen(true),
    promptSamples: {
      opened: promptSamplesOpen,
      onClose: () => setPromptSamplesOpen(false),
      onApplySample: handleApplyPromptSample,
    },
  }
}
