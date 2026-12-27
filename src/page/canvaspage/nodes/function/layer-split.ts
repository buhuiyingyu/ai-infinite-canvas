import { toast } from '@/components/toast'
import type { NodeActionModule } from './types'

export const layerSplitAction: NodeActionModule = {
  execute() {
    toast('图层拆分逻辑待确认', 'info')
  },
}
