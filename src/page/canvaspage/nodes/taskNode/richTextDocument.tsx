// 将生成结果 HTML 转换为编辑器临时文档并渲染预览，不定义节点持久化字段。
import { generateJSON, generateText, getSchema, type JSONContent } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { renderToReactElement } from '@tiptap/static-renderer/pm/react'

export const textExtensions = [
  StarterKit.configure({ link: { openOnClick: false, HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } } }),
  Image.configure({ inline: true, HTMLAttributes: { loading: 'lazy', referrerPolicy: 'no-referrer' } }),
  TableKit.configure({ table: { resizable: false } }),
  TaskList,
  TaskItem.configure({ nested: true }),
]

const schema = getSchema(textExtensions)

// 提取编辑器文档的纯文本，供正文转换验证使用。
export function textDocumentPlainText(document: JSONContent): string {
  return generateText(document, textExtensions, { blockSeparator: '\n' })
}

// 只按结果原有 HTML 建立文档，交由 Tiptap 当前节点与标记规则解析。
export function resolveTextDocument(html: string): JSONContent {
  const result = generateJSON(html, textExtensions)
  schema.nodeFromJSON(result).check()
  return result
}

// 使用编辑器同一扩展渲染临时文档，任务项在预览中不可交互。
export function renderTextDocument(document: JSONContent) {
  return renderToReactElement({
    content: document,
    extensions: textExtensions,
    options: {
      nodeMapping: {
        taskItem: ({ node, children }) => (
          <li data-type="taskItem" data-checked={Boolean(node.attrs.checked)}>
            <label><input type="checkbox" checked={Boolean(node.attrs.checked)} disabled aria-label="任务完成状态" /></label>
            <div>{children}</div>
          </li>
        ),
      },
    },
  })
}
