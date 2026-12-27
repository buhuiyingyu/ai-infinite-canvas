// 提供提示词样例及草稿建议接口。
import { request } from '@/api/client'
import type {
  PromptSampleDto,
  PromptSampleInput,
} from '@/api/types'

/** 按服务端查询字段获取提示词样例。 */
export function fetchPromptSamples(params?: { q?: string; nodeKind?: string; source?: 'official' | 'custom' | 'all' }) {
  return request<{ samples: PromptSampleDto[] }>({
    url: '/ai/prompt-samples', params,
  })
}

export function parsePromptSample(payload: { rawPrompt: string; nodeKind?: string }) {
  return request<PromptSampleInput>({ url: '/ai/prompt-samples/parse', method: 'POST', data: payload })
}

export function createPromptSample(payload: PromptSampleInput) {
  return request<PromptSampleDto>({ url: '/ai/prompt-samples', method: 'POST', data: payload })
}

export async function deletePromptSample(id: string): Promise<void> {
  await request({ url: `/ai/prompt-samples/${encodeURIComponent(id)}`, method: 'DELETE' })
}

/** 按搜索词获取草稿提示词建议，不附加供应商筛选。 */
export function suggestDraftPrompts(params: { q: string; mode?: 'semantic' }) {
  return request<{ prompts: string[] }>({
    url: '/drafts/suggest', params,
  })
}

/** 标记已使用的草稿提示词，不附加供应商身份。 */
export function markDraftPromptUsed(params: { prompt: string }): Promise<void> {
  return request<void>({ url: '/drafts/mark-used', params })
}
