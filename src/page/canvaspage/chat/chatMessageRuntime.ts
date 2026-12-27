// 映射最新历史消息和本次发送的用户附件展示。
import type { MuseHistoryItem } from "@/api/museChatProtocol";
import { mapMuseCanvasHistoryItem } from "./museCanvasAdapter";
import type { ChatMessage } from "@/stores/chatRuntimeStore";
import type { ChatReferenceMedia } from "./ChatAttachments";
import { requireReferenceNodeId } from "../canvasReferenceId";


// 按本地时间格式生成新消息时间。
export function formatNowTime(): string {
  try {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  } catch {
    return "";
  }
}

// 把历史时间格式化为本地消息时间。
export function formatMessageTime(input: string): string {
  const raw = String(input || "").trim();
  if (!raw) return formatNowTime();
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return formatNowTime();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

type UserAttachedAsset = NonNullable<ChatMessage['assets']>[number];

// 保存本轮全部素材的只读展示快照及节点身份，保留审核状态；不作为外发协议或落图数据。
export function buildUserAttachedAssets(
  referenceMedia: readonly (ChatReferenceMedia & { auditStatus?: "PROCESSING" | "SUCCESS" | "FAILED" })[],
): UserAttachedAsset[] {
  const out: UserAttachedAsset[] = [];

  for (const item of referenceMedia) {
    const url = String(item.kind === "entity" ? item.thumbnailUrl || "" : item.url || "").trim();
    const thumb = String(item.thumbnailUrl || "").trim();
    const title = String(item.label || "").trim() || `参考-${out.length + 1}`;
    out.push({
      title,
      url,
      ...(thumb ? { thumbnailUrl: thumb } : null),
      nodeId: requireReferenceNodeId(item.nodeId ?? (item.canvasGraph as { nodes?: Array<{ id?: string }> } | undefined)?.nodes?.[0]?.id),
      mediaType: item.kind,
      ...(item.kind === 'text' ? { textContent: item.textContent } : {}),
      isAssetRegistered: item.isAssetRegistered, auditStatus: item.auditStatus,
    });
  }

  return out;
}

// 将 Muse v2 历史转换为内部气泡；空正文的工具、问答和生成结果消息仍保留。
export function mapMemoryConversationItemToChatMessage(item: MuseHistoryItem): ChatMessage {
  return mapMuseCanvasHistoryItem(item);
}
