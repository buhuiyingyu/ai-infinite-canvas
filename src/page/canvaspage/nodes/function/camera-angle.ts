import type { NodeActionModule } from './types'

export const cameraAngleAction: NodeActionModule = {
  execute(context) {
    if (!context.commands?.cameraAngle) throw new Error('当前节点不支持角度')
    return context.commands.cameraAngle()
  },
}
