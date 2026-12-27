// 修正不可编辑 Skill 边界的光标显示；装饰只存在于视图，不写入正文或改变原生输入与选区。
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

// 仅处理折叠文本选区紧邻 Skill 的情况，普通文字、素材和范围选择继续使用原生光标。
function skillCaretBoundary(state: EditorState) {
  const { selection } = state
  if (!(selection instanceof TextSelection) || !selection.empty) return null
  const { $from } = selection
  if ($from.nodeBefore?.type.name === 'chatSkill') return { from: $from.pos - $from.nodeBefore.nodeSize, to: $from.pos, side: 'after' }
  if ($from.nodeAfter?.type.name === 'chatSkill') return { from: $from.pos, to: $from.pos + $from.nodeAfter.nodeSize, side: 'before' }
  return null
}

// 浏览器在原子标签边界画出整行高的插入线；只替换该处的可视光标，按键、粘贴和输入法仍由编辑器处理。
export function createInlineSkillCaretPlugin() {
  return new Plugin({
    key: new PluginKey('inlineSkillCaret'),
    props: {
      // 用节点装饰标记光标所在边，不插入零宽字符或额外文档节点。
      decorations(state) {
        const boundary = skillCaretBoundary(state)
        return boundary ? DecorationSet.create(state.doc, [Decoration.node(boundary.from, boundary.to, { 'data-skill-caret': boundary.side })]) : DecorationSet.empty
      },
      // 标记只影响可编辑且聚焦的输入框，不覆盖禁用态和消息展示。
      attributes(state) { return { class: skillCaretBoundary(state) ? 'has-inline-skill-caret' : '' } },
      handleDOMEvents: {
        // 输入法组合期间恢复浏览器光标及候选定位，不接管组合输入事件。
        compositionstart(view) { view.dom.dataset.skillCaretComposing = ''; return false },
        // 组合结束后按实际选区继续显示边界光标。
        compositionend(view) { delete view.dom.dataset.skillCaretComposing; return false },
        // 焦点丢失可能中断组合事件，避免残留组合标记影响下一次输入。
        blur(view) { delete view.dom.dataset.skillCaretComposing; return false },
      },
    },
  })
}
