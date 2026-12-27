// @vitest-environment jsdom
// 验证生成结果与手写正文的富文本展示、编辑清空和保存回读。

import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { resolveTextDocument, renderTextDocument, textDocumentPlainText } from './richTextDocument'
import { buildTextNodeRichTextPatch, hasTextNodeDraftChanges, reconcileTextNodePatch, resolveTextNodePlainText } from './textNodeContent'
import { selectedCanvasResult } from '../../canvasContent'

describe('text node rich text', () => {
  it('结果 HTML 保留标题、表格、图片与任务项展示', () => {
    const source = '<h1>标题</h1><p><strong>重点</strong> 和 <a href="https://example.com">链接</a></p><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>已完成</p></li></ul><table><tbody><tr><th>名称</th><td>中文</td></tr></tbody></table><p><img src="https://example.com/a.png" alt="图片"></p><pre><code>const a = 1</code></pre>'
    const document = resolveTextDocument(source)
    const html = renderToStaticMarkup(renderTextDocument(document))
    expect(html).toContain('<h1>标题</h1>')
    expect(html).toContain('<strong>重点</strong>')
    expect(html).toContain('<table')
    expect(html).toContain('data-type="taskItem"')
    expect(html).toContain('data-checked="true"')
    expect(html).toContain('https://example.com/a.png')
    expect(html).toContain('<pre>')
    expect(textDocumentPlainText(document)).toContain('已完成')
  })

  it('生成结果的 text 按 HTML 富文本展示', () => {
    const text = '<h2>提示词设定</h2><p><strong>核心任务：</strong>针对输入数值 <code>3545435</code> 进行分析。</p><ul><li>任务背景</li></ul>'
    const document = resolveTextDocument(text)
    const html = renderToStaticMarkup(renderTextDocument(document))
    expect(html).toContain('<h2>提示词设定</h2>')
    expect(html).toContain('<strong>核心任务：</strong>')
    expect(html).toContain('<code>3545435</code>')
    expect(html).toContain('<li>')
    expect(html).not.toContain('&lt;h2&gt;')
  })

  it('普通文本中的 Markdown 标记不转换为格式', () => {
    const html = renderToStaticMarkup(renderTextDocument(resolveTextDocument('**重点**\n# 标题')))
    expect(html).toContain('**重点**')
    expect(html).toContain('# 标题')
    expect(html).not.toContain('<strong>')
    expect(html).not.toContain('<h1>')
  })

  it('生成结果 HTML 不渲染脚本和不安全链接', () => {
    const document = resolveTextDocument('<p>安全正文<script>alert(1)</script><a href="javascript:alert(1)">危险链接</a></p>')
    const html = renderToStaticMarkup(renderTextDocument(document))
    expect(html).toContain('安全正文')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('href="javascript:')
  })

  it('清空文档后不恢复之前的正文或生成结果', () => {
    const document = resolveTextDocument('')
    const current = { content: { selected_result_id: 'r', results: [{ id: 'r', media_type: 'text' as const, text: '<p>旧正文</p>' }] } }
    const patch = buildTextNodeRichTextPatch({ html: '' }, current)
    expect(resolveTextNodePlainText(patch)).toBe('')
    expect(resolveTextDocument(resolveTextNodePlainText(patch))).toEqual(document)
    expect(patch.content.results[0]).toEqual({ id: 'r', media_type: 'text', text: '' })
    expect(patch).not.toHaveProperty('prompt')
    expect(resolveTextNodePlainText({ ...patch, inputs: { prompt: '' }, text: '旧文本', content: { selected_result_id: 'r', results: [{ id: 'r', media_type: 'text', text: '' }] } })).toBe('')
  })

  it('不把运行日志当作文本正文', () => {
    const data = { prompt: '', logs: ['queued', 'running', 'success'] }
    expect(resolveTextNodePlainText(data)).toBe('')
  })

  it('显式提示词补丁保留原逻辑，正文结果补丁不覆盖提示词', () => {
    const current = { prompt: '生成指令' }
    expect(reconcileTextNodePatch(current, { prompt: '新正文' })).toEqual({ prompt: '新正文' })
    expect(reconcileTextNodePatch(current, { text: '旧字段' })).toEqual({ text: '旧字段' })
    expect(reconcileTextNodePatch(current, { textFontSize: 20 })).toEqual({ textFontSize: 20 })
    const cleared = { ...current, ...reconcileTextNodePatch(current, { prompt: '' }) }
    expect(resolveTextNodePlainText(cleared)).toBe('')
    expect(reconcileTextNodePatch(current, current)).toEqual(current)
    const content = { selected_result_id: 'first', results: [
      { id: 'first', media_type: 'text', text: '选中正文' }, { id: 'last', media_type: 'text', text: '其他结果' },
    ] }
    expect(reconcileTextNodePatch({ ...current, kind: 'text' }, { content })).toEqual({ content })
  })

  it('生成结果优先于提示词，编辑结果后保存回读且保留生成参数', () => {
    const current = { kind: 'text', inputs: { prompt: '新正文111', model: { id: 'm' } },
      prompt: '旧投影', text: '旧字段',
      content: { selected_result_id: 'r', results: [{ id: 'r', media_type: 'text' as const, text: '生成历史' }] } }
    expect(resolveTextNodePlainText(current)).toBe('生成历史')
    expect(textDocumentPlainText(resolveTextDocument(resolveTextNodePlainText(current)))).toBe('生成历史')
    const draft = { html: '<h2><strong>再次编辑</strong></h2>' }
    const next = { ...current, ...reconcileTextNodePatch(current, buildTextNodeRichTextPatch(draft, current)) }
    const restored = JSON.parse(JSON.stringify({ ...next.inputs, inputs: next.inputs, content: next.content }))
    expect(restored.inputs).toMatchObject({ prompt: '新正文111', model: { id: 'm' } })
    expect(resolveTextNodePlainText(restored)).toBe(draft.html)
    expect(renderToStaticMarkup(renderTextDocument(resolveTextDocument(resolveTextNodePlainText(restored))))).toContain(draft.html)
    expect(next.content.results[0]).toEqual({ id: 'r', media_type: 'text', text: draft.html })
    expect(buildTextNodeRichTextPatch(draft, current)).not.toHaveProperty('prompt')
    const cleared = { ...next, ...buildTextNodeRichTextPatch({ html: '' }, next) }
    expect(resolveTextNodePlainText(JSON.parse(JSON.stringify(cleared)))).toBe('')
    expect(restored.inputs).not.toHaveProperty('textDocument')
  })

  it('只改样式也标记修改，保留选中结果身份及其他结果，保存后不重复标记', () => {
    const current = { kind: 'text', inputs: { prompt: '生成指令' }, content: { selected_result_id: 'selected', results: [
      { id: 'other', media_type: 'text' as const, text: '<h1>其他结果</h1>' },
      { id: 'selected', media_type: 'text' as const, text: '正文', asset_id: 'asset-id' },
    ] } }
    const draft = { html: '<p><strong>正文</strong></p>' }
    expect(hasTextNodeDraftChanges(draft, current)).toBe(true)
    const next = { ...current, ...buildTextNodeRichTextPatch(draft, current) }
    expect(next.content.selected_result_id).toBe('selected')
    expect(next.content.results[0]).toEqual(current.content.results[0])
    expect(next.content.results[1]).toEqual({ ...current.content.results[1], text: draft.html })
    expect(next.inputs).toEqual(current.inputs)
    expect(hasTextNodeDraftChanges(draft, next)).toBe(false)
  })

  it('首次手写创建选中结果，保存回读及再次编辑保留 HTML 和结果身份', () => {
    // 沿用用户请求中的空结果和 null 尺寸，验证只改正文容器，不补造节点字段。
    const current = { id: 'text-manual', version: 2, node_type: 'task', kind: 'text', source: 'generate', name: '文本', group_id: null,
      position: { x: 2384, y: 2400 }, size: { width: null, height: null },
      status: { state: 'idle', job_id: null, error: null }, connections: { incoming: [], outgoing: [] },
      inputs: { prompt: '234234234', skills: [], model: { id: 'model-id', version: '' }, media_inputs: [], capability: 'text_generate' },
      content: { selected_result_id: '', results: [] } }
    const draft = { html: '<h2><strong>自己编写的正文</strong></h2>' }
    expect(hasTextNodeDraftChanges(draft, current)).toBe(true)
    const patch = buildTextNodeRichTextPatch(draft, current)
    expect(Object.keys(patch)).toEqual(['content'])
    const restored = JSON.parse(JSON.stringify({ ...current, ...patch }))
    const result = selectedCanvasResult(restored)!
    expect(result).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/i), media_type: 'text', text: draft.html })
    expect(renderToStaticMarkup(renderTextDocument(resolveTextDocument(result.text!)))).toContain(draft.html)
    expect({ ...restored, content: current.content }).toEqual(current)
    expect(current.content.results).toEqual([])
    expect(hasTextNodeDraftChanges(draft, restored)).toBe(false)
    const edited = { html: '<p><em>再次编辑</em></p>' }
    const next = { ...restored, ...buildTextNodeRichTextPatch(edited, restored) }
    expect(next.content.selected_result_id).toBe(result.id)
    expect(next.content.results).toEqual([{ ...result, text: edited.html }])
    const cleared = { ...next, ...buildTextNodeRichTextPatch({ html: '' }, next) }
    expect(resolveTextNodePlainText(cleared)).toBe('')
    expect(cleared.content.results).toEqual([{ ...result, text: '' }])
    expect(cleared.inputs).toEqual(current.inputs)
  })

  it('空白手写不创建结果，生成提示词不参与正文变化判断', () => {
    const current = { kind: 'text', inputs: { prompt: '生成指令' }, content: { selected_result_id: '', results: [] } }
    expect(hasTextNodeDraftChanges({ html: '' }, current)).toBe(false)
    expect(buildTextNodeRichTextPatch({ html: '' }, current)).toEqual({ content: current.content })
    expect(() => buildTextNodeRichTextPatch({ html: '<p>正文</p>' }, {})).toThrow('文本节点缺少结果容器')
  })

  it('首次手写不覆盖未选中的历史结果及容器扩展', () => {
    const current = { content: { selected_result_id: '', trace: 'original', results: [{ id: 'old', media_type: 'text' as const, text: '<p>历史</p>' }] } }
    const patch = buildTextNodeRichTextPatch({ html: '<p>手写</p>' }, current)
    expect(patch.content.results).toHaveLength(2)
    expect(patch.content.results[0]).toEqual(current.content.results[0])
    expect(patch.content.selected_result_id).toBe(patch.content.results[1].id)
    expect(patch.content).toHaveProperty('trace', 'original')
  })
})
