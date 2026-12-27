// 连接提示使用当前配置的节点类型名称。
import type { CanvasConfigData } from '@/api/canvasConfig'

// 缺少对应类型或名称时仅展示操作提示，不显示内部端口标识。
export function getHandleTypeLabel(type: string | null | undefined, config: CanvasConfigData | null) {
  return config?.node_types.find(item => item.id === type)?.name
}
