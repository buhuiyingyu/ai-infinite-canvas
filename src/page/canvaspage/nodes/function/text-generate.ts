// 响应空文本节点的生成入口，打开现有下方操作区供用户填写描述。
import type { NodeActionModule } from './types'

export const textGenerateAction: NodeActionModule = {
  // 只切换界面；真正发送仍由操作区的执行按钮负责。
  execute(context) {
    if (!context.commands?.openGenerationPanel) throw new Error('当前节点不支持文本生成操作区')
    context.commands.openGenerationPanel()
  },
}
