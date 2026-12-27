// 查询最新 parts 分页历史；只有首页的 activeRun 可用于运行恢复。
import {
  apiFetch,
  readApiEnvelope,
} from "@/api/client";
import {
  type MuseHistoryRequest,
  type MuseHistoryPage,
} from "./museChatProtocol";

// 直接消费分页协议并保留默认页大小，仅核对用户消息的运行归属，不校验展示字段。
export async function getMemoryContext(
  payload: MuseHistoryRequest,
  signal?: AbortSignal,
): Promise<MuseHistoryPage> {
  const historyRequest = { ...payload, size: payload.size === undefined ? 20 : payload.size };
  const response = await apiFetch(
    "/agent-api/v1/agent/canvas/memory/context",
    {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Agent-Name": "muse_canvas",
      },
      body: JSON.stringify(historyRequest),
    },
  );
  const data = await readApiEnvelope<MuseHistoryPage>(
    response,
    `加载对话历史失败: ${response.status}`,
  );
  if (data.items.some(item => item.role === 'user' && item.id !== item.runId)) throw new Error('历史消息与运行身份不一致');
  return data;
}
