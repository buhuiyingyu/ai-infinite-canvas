// 读取 Reel 和 Image 会话目录，保留服务端游标与会话原始字段。
import { requestEnvelope } from '@/api/client'

export type ConversationAgent = 'Reel' | 'Image'

export type AgentConversation = {
  session_id: string
  title: string
  agent_family: string
  agent: string
  cover_url: string | null
  execution_status: string
  read_status: string
  latest_stream_id: string | null
  icon: string | null
  agent_label: string
  created_at: string | null
  updated_at: string | null
}

export type AgentConversationPage = {
  items: AgentConversation[]
  total: number
  next_cursor: string | null
  has_more: boolean
}

// 按目录指定的每页条数读取产品会话，续页保留关键词并追加游标。
export async function getAgentConversationPage(agent: ConversationAgent, pageSize: number, keyword?: string, cursor?: string, signal?: AbortSignal): Promise<AgentConversationPage> {
  const params = new URLSearchParams({ page_size: String(pageSize) })
  if (keyword) params.set('keyword', keyword)
  params.set('agent_family', 'Muse')
  params.set('agent', agent)
  if (cursor) params.set('cursor', cursor)
  const response = await requestEnvelope<{ code: number; msg: string; data: AgentConversationPage }>({
    baseURL: '', url: `/agent-api/v1/agent/conversations?${params}`, method: 'GET', signal,
  })
  const page = response.data
  if (!page || !Array.isArray(page.items) || typeof page.has_more !== 'boolean' ||
    (page.next_cursor !== null && typeof page.next_cursor !== 'string') ||
    (page.has_more && !page.next_cursor) || page.items.some((item) =>
      !item || typeof item.session_id !== 'string' || !item.session_id.trim() || typeof item.title !== 'string' ||
      (item.cover_url !== null && typeof item.cover_url !== 'string') ||
      (item.updated_at !== null && typeof item.updated_at !== 'string'))) {
    throw new Error('会话列表响应格式无效')
  }
  return page
}

// 将纯文本标题写入指定会话；会话 ID 仅用于路径定位，不附加项目版本字段。
export function renameAgentConversation(sessionId: string, title: string): Promise<{ code: number; msg?: string }> {
  return requestEnvelope({
    baseURL: '', url: `/agent-api/v1/agent/conversations/${encodeURIComponent(sessionId)}/title`,
    method: 'PUT', data: { title },
  })
}

// 删除指定 Reel 或 Image 会话；确认弹窗由页面负责，接口不发送额外正文。
export function deleteAgentConversation(sessionId: string): Promise<{ code: number; msg?: string }> {
  return requestEnvelope({
    baseURL: '', url: `/agent-api/v1/agent/conversations/${encodeURIComponent(sessionId)}`,
    method: 'DELETE',
  })
}
