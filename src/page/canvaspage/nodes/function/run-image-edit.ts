import type { NodeActionModule } from './types'
import { executeNodeApiAction } from './api'

export const runImageEditAction: NodeActionModule = {
  // 当前处理文件发起图片编辑请求，公共函数负责输入透传和响应回写。
  execute: (context, action) => executeNodeApiAction(context.nodeId, action.id),
}

