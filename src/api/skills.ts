// 封装 Muse Skills 分类、分页列表和收藏写入，读取 BFF 信封并直接返回业务数据。
import { apiFetch, readApiEnvelope } from "./client";

export type SkillMode = "image" | "video" | "audio" | "text" | "agent";
export type SkillSource = "chat" | "node";

export type SkillMedia = {
  type: 'image' | 'video'; id: string; url: string; http_url: string | null
  thumbnail_url: string | null; thumbnail_http_url: string | null; width: number | null; height: number | null
}
export type SkillSummary = {
  id: string; key: string; name: string; description: string; covers: SkillMedia[]
  categories: { id: string; value: string }[]; mediaTypes: SkillMode[]; canvasVisible: boolean; disabled: boolean
}
export type SkillDetail = SkillSummary & {
  // 按库页约定预接个人收藏状态；后端列表尚待补齐，不从收藏数推导。
  collect: boolean
  library: { credits: number | null; introduction: string; useCases: string; howToUse: string; outputDescription: string }
  projectDisplay: { displayTags: string[]; outputsLabel: string; outputs: string[] }
  homeDisplay: { author: { name: string }; usageCount: number; likeCount: number }
}
export type SkillItem = SkillSummary & Partial<Pick<SkillDetail, 'collect' | 'library' | 'projectDisplay' | 'homeDisplay'>>
export type SkillCategory = { value: string; label: string; kind: 'category' | 'recommended' | 'discover'; disabled: boolean }
export type SkillCategoriesData = { categories: SkillCategory[] }

// 节点入口只识别对象容器，不检查 Skill 内部字段；完整条目按接口声明消费。
export function isSkillItem(value: unknown): value is SkillItem {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export type SkillListRequest = {
  mode?: SkillMode;
  canvas?: boolean;
  source?: SkillSource;
  categoryId?: string;
  query?: string;
  cursor?: string;
  size?: number;
};
export type SkillListData<T extends SkillItem = SkillItem> = {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
};

export type SkillCollectResult = { skillId: string; collected: boolean }

// 按 Skill 主键幂等收藏或取消；回执的 collected 与列表 collect 分属不同协议边界。
export function collectSkill(skillId: string, action: 'collect' | 'uncollect', signal?: AbortSignal): Promise<SkillCollectResult> {
  return callSkills('collect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ skillId, action }),
    signal,
  })
}
// 复用公共请求与 BFF 错误解析；直接按接口类型返回原始数据，不逐字段校验。
async function callSkills<T>(
  path: string,
  init: RequestInit,
): Promise<T> {
  const response = await apiFetch(`/agent-api/v1/agent/canvas/skills/${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "X-Agent-Name": "muse_canvas",
      ...init.headers,
    },
  });
  return readApiEnvelope<T>(
    response,
    `获取 Skill 数据失败: ${response.status}`,
  );
}

// 按模式和画布场景获取分类及 disabled，直接保留后端数据与展示顺序。
export async function listSkillCategories(
  { mode, canvas }: Pick<SkillListRequest, "mode" | "canvas"> = {},
  signal?: AbortSignal,
): Promise<SkillCategoriesData> {
  const params = new URLSearchParams();
  if (mode !== undefined) params.set("mode", mode);
  if (canvas !== undefined) params.set("canvas", String(canvas));
  const query = params.size ? `?${params}` : "";
  return callSkills(
    `tags${query}`,
    { method: "GET", signal },
  );
}

// 查询完整或精简列表，保留后端 disabled、游标与排序，不按媒体类型二次筛选。
export function listSkills(
  req: SkillListRequest & { source: SkillSource },
  signal?: AbortSignal,
): Promise<SkillListData<SkillSummary>>;
export function listSkills(
  req: SkillListRequest & { source?: undefined },
  signal?: AbortSignal,
): Promise<SkillListData<SkillDetail>>;
export function listSkills(
  req: SkillListRequest,
  signal?: AbortSignal,
): Promise<SkillListData>;
// 直接返回列表信封内的数据，字段有效性交由接口协议负责。
export async function listSkills(
  req: SkillListRequest,
  signal?: AbortSignal,
): Promise<SkillListData> {
  return callSkills(
    "list",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    },

  );
}
