// 定义 Design 工作区菜单的接口路径及请求、响应字段。
import { requestEnvelope } from './client'

export type WorkspaceMenuNode =
  | { code: string; type: 'directory'; name: string; icon?: string | null; children: WorkspaceMenuNode[] }
  | { code: string; type: 'page'; name: string; icon?: string | null; path: string; hidden_entry: boolean; open_in_new_tab: boolean; allowed: boolean; children: WorkspaceMenuNode[]; actions: unknown[] }

export type WorkspaceMenuResponse = {
  code: number
  msg: string
  data: { product_code: 'design'; menu_tree: WorkspaceMenuNode[] }
}

// 请求 design 工作区的完整同域接口路径并返回原始响应；由菜单 Provider 取消过期请求。
export function getWorkspaceMenu(signal: AbortSignal): Promise<WorkspaceMenuResponse> {
  return requestEnvelope<WorkspaceMenuResponse>({
    baseURL: '',
    url: '/sb-server/client/v1/products/design/workspace',
    method: 'GET',
    signal,
  }, { requireMsg: true, failureMessage: '菜单加载失败' })
}
