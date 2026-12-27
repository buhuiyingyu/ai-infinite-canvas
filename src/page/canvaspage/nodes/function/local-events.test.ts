// 验证节点内事件迁移后保留字段路径限制、数据镜像和 @引用文本边界。
import { describe, expect, it, vi } from 'vitest'
import { acceptPromptSuggestion, findPromptMention, insertPromptMention } from './prompt-edit'
import { updateFlatSchemaInput, updateTaskSchemaInput } from './schema-input'

describe('节点内事件的数据处理', () => {
  it('任务节点更新嵌套输入且不修改旧对象', () => {
    const inputs = { config: { source: 'old' } }
    const update = vi.fn()
    updateTaskSchemaInput('n1', inputs, 'inputs.config.source', 'new', update)
    expect(update).toHaveBeenCalledWith('n1', { inputs: { config: { source: 'new' } } })
    expect(inputs.config.source).toBe('old')
    updateTaskSchemaInput('n1', { ...inputs, prompt: '' }, 'inputs.prompt', 'hello', update)
    expect(update).toHaveBeenLastCalledWith('n1', { inputs: { ...inputs, prompt: 'hello' }, prompt: 'hello' })
  })

  it('已有嵌套输入格式错误时不静默覆盖', () => {
    const update = vi.fn()
    expect(() => updateTaskSchemaInput('n1', { config: 'invalid' }, 'inputs.config.source', 'new', update)).toThrow('节点输入字段格式无效')
    expect(update).not.toHaveBeenCalled()
  })

  it('组及输入输出节点拒绝嵌套或无效字段', () => {
    const update = vi.fn()
    updateFlatSchemaInput('n1', {}, 'inputs.config.source', 'x', update)
    updateFlatSchemaInput('n1', {}, 'inputs.__proto__', 'x', update)
    expect(update).not.toHaveBeenCalled()
    updateFlatSchemaInput('n1', { source: '' }, 'inputs.source', 'x', update)
    expect(update).toHaveBeenCalledWith('n1', { inputs: { source: 'x' } })
  })

  it('在光标所在的 @范围插入引用并保留后续文本', () => {
    const prompt = '看向 @fang树下'
    const range = findPromptMention(prompt, 8)
    expect(range).toEqual({ at: 3, caret: 8, filter: 'fang' })
    expect(insertPromptMention(prompt, range, 'alice')).toEqual({ value: '看向 @alice 树下', caret: 10 })
    expect(findPromptMention('看向 @fang 树下', 11)).toBeNull()
  })

  it('采用智能建议时写回节点提示词并记录使用情况', () => {
    const setPrompt = vi.fn()
    const updateNodeData = vi.fn()
    const clearSuggestions = vi.fn()
    const markPromptUsed = vi.fn()
    acceptPromptSuggestion('建议内容', setPrompt, updateNodeData, clearSuggestions, markPromptUsed)
    expect(setPrompt).toHaveBeenCalledWith('建议内容')
    expect(updateNodeData).toHaveBeenCalledWith({ prompt: '建议内容' })
    expect(clearSuggestions).toHaveBeenCalledOnce()
    expect(markPromptUsed).toHaveBeenCalledWith('建议内容')
  })
})
