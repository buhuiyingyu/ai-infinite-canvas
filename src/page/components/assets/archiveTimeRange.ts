// 将创作档案时间选项转换为浏览器本地自然日的接口日期范围。
export type ArchiveTimeRange = "all" | "today" | "recent" | "earlier";
export type ArchiveDateRange = { startTime?: string; endTime?: string };

// 使用本地年月日拼接接口日期字符串，避免通过 ISO 格式化引入时区换算。
function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 按本地零点加减自然日；克隆传入时间，避免修改调用方的 Date 对象。
export function getArchiveDateRange(
  range: ArchiveTimeRange,
  now = new Date(),
): ArchiveDateRange {
  if (range === "all") return {};
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  const today = formatLocalDate(date);
  if (range === "today") return { startTime: today, endTime: today };
  date.setDate(date.getDate() - (range === "recent" ? 2 : 3));
  const boundary = formatLocalDate(date);
  return range === "recent"
    ? { startTime: boundary, endTime: today }
    : { endTime: boundary };
}
