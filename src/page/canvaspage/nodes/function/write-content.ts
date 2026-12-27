// 响应空文本节点的手写入口，打开正文编辑器并由节点协调 Try 显隐。
import type { NodeActionModule } from './types'

export const writeContentAction: NodeActionModule = {
  // 明确进入编辑，避免复用顶部编辑按钮的开关行为。
  execute(context) {
    if (!context.commands?.openTextEditor) throw new Error('当前节点不支持文本编辑')
    return context.commands.openTextEditor()
  },
}
