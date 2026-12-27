import { toast } from '@/components/toast'
import type { NodeActionModule } from './types'

export const upscaleAction: NodeActionModule = {
  // 当前高清按钮仅保留前端占位提示。
  execute() {
    // TODO：确认高清处理的前端交互与业务逻辑。
    toast('高清处理逻辑待确认', 'info')
  },
}

