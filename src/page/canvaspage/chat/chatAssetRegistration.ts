// 在节点生成前核对 GCS 素材注册批次，逐项结果只作用于本次提交的存储地址。
import { createAssetRegistrationBatch, getAssetRegistrationBatch } from '@/api/assetRegistration'

export type ChatAuditResult = { status: 'PROCESSING' | 'SUCCESS' | 'FAILED'; error?: string }

// 等待下一次查询；取消时立即结束等待，避免停止生成后继续轮询。
function waitForNextQuery(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('审核已取消', 'AbortError')); return }
    const abort = () => { clearTimeout(timer); reject(new DOMException('审核已取消', 'AbortError')) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, 2000)
    signal.addEventListener('abort', abort, { once: true })
  })
}

// 所有本次 URL 均返回 SUCCESS 才放行；失败或响应无效时将尚未完成的项一并标为失败。
export async function registerChatAssets(urls: string[], onUpdate: (url: string, result: ChatAuditResult) => void, signal: AbortSignal): Promise<void> {
  if (!urls.length) return
  const pending = new Set(urls)
  let failure = '素材审核失败'
  let itemFailed = false
  try {
    const created = await createAssetRegistrationBatch(urls, signal)
    // 审核服务独立升级，优先使用新键并兼容旧批次回执，不改变既有请求格式。
    const batchId = created.data?.batch_id ?? created.data?.batchId
    if (created.code !== 200 || !batchId?.trim()) throw new Error(created.msg?.trim() || failure)
    for (let attempt = 0; attempt < 60; attempt++) {
      if (signal.aborted) throw new DOMException('审核已取消', 'AbortError')
      const response = await getAssetRegistrationBatch(batchId, signal)
      if (response.code !== 200 || !Array.isArray(response.data?.items)) throw new Error(response.msg?.trim() || '查询素材审核结果失败')
      const results = new Map(response.data.items.flatMap(item => {
        const url = item.source_url ?? item.sourceUrl
        return url && pending.has(url) ? [[url, item] as const] : []
      }))
      for (const url of pending) {
        const item = results.get(url)
        if (item?.status === 'SUCCESS') { pending.delete(url); onUpdate(url, { status: 'SUCCESS' }) }
        else if (item?.status === 'FAILED') {
          failure = (item.error_msg ?? item.errorMsg)?.trim() || '素材审核失败'
          pending.delete(url)
          onUpdate(url, { status: 'FAILED', error: failure })
          itemFailed = true
        } else if (item && item.status !== 'PROCESSING') throw new Error('素材审核结果状态无效')
      }
      // 同一批中的成功项也要先记录，再因任一失败项阻止本次节点生成。
      if (itemFailed) throw new Error(failure)
      if (!pending.size) return
      if (attempt < 59) await waitForNextQuery(signal)
    }
    throw new Error('素材审核超时，请稍后重试')
  } catch (error) {
    failure = error instanceof Error ? error.message : failure
    for (const url of pending) onUpdate(url, { status: 'FAILED', error: itemFailed ? '同批其他素材审核失败，本次未完成' : failure })
    throw error
  }
}
