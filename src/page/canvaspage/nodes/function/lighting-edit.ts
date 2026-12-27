import type { NodeActionModule } from './types'

export const lightingEditAction: NodeActionModule = {
  execute(context) {
    if (!context.commands?.lightingEdit) throw new Error('当前节点不支持打光')
    return context.commands.lightingEdit()
  },
}
