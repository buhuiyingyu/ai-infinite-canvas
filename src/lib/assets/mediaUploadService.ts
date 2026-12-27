// 编排媒体整批预检、批量申请、限并发签名直传和结果查询，不创建画布节点或删除服务端资产。
import {
  getMediaUploadResults,
  requestMediaUpload,
  type AsyncMediaUploadItem,
  type MediaUploadContext,
  type MediaUploadFileInput,
  type MediaUploadResultItem,
} from "@/api/mediaUpload";
import {
  useUploadRuntimeStore,
  type UploadStatus,
} from "@/stores/uploadRuntimeStore";
import {
  mediaAbortError,
  normalizeMediaError,
  throwIfMediaAborted,
  validateMediaBatch,
  validateMediaCount,
  type MediaKind,
  type MediaUploadPolicy,
  type MediaValidationIssue,
  type PreparedMediaFile,
} from "./mediaValidation";

export type { MediaUploadContext } from "@/api/mediaUpload";
export type MediaResultPolicy =
  | { mode: "once" }
  | { mode: "poll"; intervalMs?: number; timeoutMs?: number };
export type UploadedMedia = {
  id: string;
  assetId: string;
  kind: MediaKind;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  contentType: string;
  url: string;
  thumbnailUrl: string | null;
  storageUrl: string | null;
  width?: number;
  height?: number;
  durationMs?: number;
  canvasGraph?: unknown;
  uploadResult?: MediaUploadResultItem;
};
export type MediaUploadReceipt = {
  assetId: string;
  contentType: string;
  isCanva?: boolean;
  media: Omit<
    UploadedMedia,
    "assetId" | "contentType" | "url" | "thumbnailUrl" | "storageUrl"
  >;
};
export type MediaUploadOutcome =
  | { id: string; ok: true; media: UploadedMedia }
  | {
      id: string;
      ok: false;
      error: Error;
      canceled: boolean;
      receipt?: MediaUploadReceipt;
    };
export type UploadMediaOptions = {
  policy: MediaUploadPolicy;
  context?: MediaUploadContext;
  ownerNodeId?: string;
  occupiedCount?: number | (() => number);
  signal?: AbortSignal;
  resultPolicy?: MediaResultPolicy;
  requestTimeoutMs?: number;
  onPrepared?: (files: PreparedMediaFile[]) => void;
  getItemSignal?: (file: PreparedMediaFile) => AbortSignal | undefined;
  onItemComplete?: (outcome: MediaUploadOutcome) => void;
};

// 整批预检错误保留全部明细，调用方一次性展示，不发起上传请求。
export class MediaBatchValidationError extends Error {
  // 保存文件级校验结果，不将校验失败误报为传输失败。
  constructor(public readonly issues: MediaValidationIssue[]) {
    super(
      `本批文件未上传：${issues.map((issue) => `${issue.fileName ? `${issue.fileName}：` : ""}${issue.message}`).join("；")}`,
    );
    this.name = "MediaBatchValidationError";
  }
}

// 开发配置必须在传输前检查，不能等文件已写入存储后才发现查询策略无效。
function assertUploadRuntimeOptions(options: {
  resultPolicy?: MediaResultPolicy;
  requestTimeoutMs?: number;
}): void {
  if (
    options.requestTimeoutMs !== undefined &&
    (!Number.isFinite(options.requestTimeoutMs) ||
      options.requestTimeoutMs <= 0)
  )
    throw new Error("上传请求超时配置必须大于零");
  const policy = options.resultPolicy;
  if (!policy) return;
  if (policy.mode !== "once" && policy.mode !== "poll")
    throw new Error("结果查询策略无效");
  if (
    policy.mode === "poll" &&
    ((policy.intervalMs !== undefined &&
      (!Number.isFinite(policy.intervalMs) || policy.intervalMs <= 0)) ||
      (policy.timeoutMs !== undefined &&
        (!Number.isFinite(policy.timeoutMs) || policy.timeoutMs <= 0)))
  )
    throw new Error("结果查询间隔或超时配置无效");
}

// 对业务请求、存储传输和结果查询统一施加超时，并向底层转发取消。
async function withUploadTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
  timeoutMs = 30000,
): Promise<T> {
  throwIfMediaAborted(signal);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0)
    throw new Error("上传请求超时配置必须大于零");
  const controller = new AbortController();
  // 外部取消与内部超时分别保留错误语义。
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const result = await operation(controller.signal);
    if (controller.signal.aborted) throw new Error("请求已中止");
    return result;
  } catch (error) {
    throwIfMediaAborted(signal);
    if (controller.signal.aborted)
      throw new DOMException("上传请求超时", "TimeoutError");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

// 轮询等待可被组件卸载或调用方取消立即打断。
function waitForUploadResult(
  delayMs: number,
  signal?: AbortSignal,
): Promise<void> {
  throwIfMediaAborted(signal);
  return new Promise((resolve, reject) => {
    // 完成与取消都释放监听器，防止多轮查询累积订阅。
    const finish = (canceled: boolean) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (canceled) reject(mediaAbortError());
      else resolve();
    };
    // 等待期间取消不再安排下一次结果请求。
    const abort = () => finish(true);
    const timer = setTimeout(() => finish(false), delayMs);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

// 普通音视频读取顶层毫秒时长，缺失时沿用本地预检值；画布场景原样交付服务端完整图。
function resolveUploadedMedia(
  item: MediaUploadResultItem,
  receipt: MediaUploadReceipt,
): UploadedMedia | null {
  if (item.fail_reason) throw new Error(item.fail_reason);
  if (receipt.isCanva) {
    if (!item.result_data || typeof item.result_data !== 'object' || Array.isArray(item.result_data)) return null;
    // 本地文件描述仅标识上传条目。画布的尺寸、时长和名称由节点 content 提供。
    const { width, height, durationMs, ...file } = receipt.media;
    return { ...file, assetId: receipt.assetId, contentType: receipt.contentType,
      url: item.http_url ?? '', storageUrl: item.url ?? null, thumbnailUrl: item.thumbnail_http_url ?? null,
      canvasGraph: item.result_data, uploadResult: item };
  }
  if (!item.http_url) return null;
  // 文件描述来自原 File；接口 size 可为空、fileType 可为 MIME，不覆盖已确认的原始属性。
  return {
    ...receipt.media,
    ...(receipt.media.kind === "audio" ? {} : {
      width: item.width ?? receipt.media.width,
      height: item.height ?? receipt.media.height,
    }),
    ...(receipt.media.kind === "image" ? {} : { durationMs: item.duration_milliseconds ?? receipt.media.durationMs }),
    assetId: receipt.assetId,
    contentType: receipt.contentType,
    url: item.http_url || '',
    thumbnailUrl: item.thumbnail_http_url || null,
    storageUrl: item.url || null,
  };
}

type ResultOptions = Pick<UploadMediaOptions, "signal" | "resultPolicy" | "requestTimeoutMs">;

// 每轮只查询仍在等待的资产，消费方返回 null 时按策略继续等候，所有轮次共用一个截止时间。
async function queryUploadResults<T>(
  options: ResultOptions,
  pendingIds: () => string[],
  consume: (items: Map<string, MediaUploadResultItem>) => T | null,
): Promise<T> {
  const policy = options.resultPolicy ?? { mode: "once" };
  const interval = policy.mode === "poll" ? (policy.intervalMs ?? 1000) : 0;
  const timeout =
    policy.mode === "poll"
      ? (policy.timeoutMs ?? 60000)
      : (options.requestTimeoutMs ?? 30000);
  const deadline = Date.now() + timeout;
  for (;;) {
    throwIfMediaAborted(options.signal);
    const remaining = deadline - Date.now();
    if (remaining <= 0)
      throw new Error("文件已传输，等待最终资源地址超时，可重试获取结果");
    const response = await withUploadTimeout(
      (signal) => getMediaUploadResults(pendingIds(), signal),
      options.signal,
      Math.min(remaining, options.requestTimeoutMs ?? 30000),
    );
    const result = consume(new Map(response.data?.items?.map(item => [item.asset_id, item])));
    if (result !== null) return result;
    // 结果或地址尚未就绪时沿用调用方的单次／轮询策略，不按 status 枚举增加门槛。
    if (policy.mode === "once")
      throw new Error("文件已传输，最终资源地址尚未就绪，可重试获取结果");
    if (Date.now() >= deadline)
      throw new Error("文件已传输，等待最终资源地址超时，可重试获取结果");
    await waitForUploadResult(
      Math.min(interval, deadline - Date.now()),
      options.signal,
    );
  }
}

// 单文件及回执重试默认只查一次，仍按申请回执的资产身份读取结果。
export async function resolveMediaUploadResult(
  receipt: MediaUploadReceipt,
  options: ResultOptions = {},
): Promise<UploadedMedia> {
  assertUploadRuntimeOptions(options);
  return queryUploadResults(options, () => [receipt.assetId], items => {
    const item = items.get(receipt.assetId);
    return item ? resolveUploadedMedia(item, receipt) : null;
  });
}

// 保留明确的画布场景布尔值；公共上传缺省为非画布，不根据 canvasId 或页面路径推断。
function uploadContext(context?: MediaUploadContext): MediaUploadContext {
  const { is_canva: isCanva = false, ...fields } = context ?? {};
  return {
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => typeof value === "string" && value.trim())),
    is_canva: isCanva,
  };
}

// 仅缺失值转为 null；已有数值沿用四舍五入规则，零值不丢弃。
function uploadMetadataInteger(value: number | null | undefined): number | null {
  return value == null ? null : Math.round(value);
}

// 上传申请与占位标题共用原始毫秒换算的整数秒；未知或图片返回 null，原始零值及亚秒舍入的 0 均保留。
export function getUploadDurationSeconds(media: Pick<PreparedMediaFile, "kind" | "durationMs">): number | null {
  return uploadMetadataInteger(media.kind === "image" || media.durationMs == null ? undefined : media.durationMs / 1000);
}

const IMAGE_RESOLUTION_TIERS = [1024, 2048, 4096, 8192];
const VIDEO_RESOLUTION_TIERS = [144, 240, 360, 480, 540, 576, 720, 900, 1080, 1440, 2160, 4320];

// 从升序像素档位中选出最近值，只在距离更小时替换，等距时保留较低档位。
function nearestResolutionTier(pixels: number, tiers: readonly number[]): number {
  return tiers.reduce((best, tier) =>
    Math.abs(tier - pixels) < Math.abs(best - pixels) ? tier : best
  );
}

// 上传申请按图片长边生成 K 标签、视频短边生成 P 标签，不改写媒体宽高。
function uploadResolution({ kind, width, height }: Pick<PreparedMediaFile, "kind" | "width" | "height">): string | null {
  if (kind === "audio" || width == null || height == null) return null;
  const shortSide = Math.min(width, height);
  const pixels = kind === "image" ? Math.max(width, height) : shortSide;
  // 任一边为零时仍发送 0P，异常尺寸沿用原始短边标签，避免误分到正常档位。
  if (shortSide <= 0 || !Number.isFinite(pixels)) return `${shortSide}P`;
  if (kind === "image") return `${nearestResolutionTier(pixels, IMAGE_RESOLUTION_TIERS) / 1024}K`;
  return `${nearestResolutionTier(pixels, VIDEO_RESOLUTION_TIERS)}P`;
}

// 逐项组装文件描述，单选和多选共用同一套元数据与空值规则。
function describeUploadFile(prepared: PreparedMediaFile): MediaUploadFileInput {
  // 两种单位分别从原始时长舍入，避免毫秒先取整导致秒数在边界处进位；亚秒的 0 秒保留。
  const durationMs = prepared.kind === "image" ? undefined : prepared.durationMs;
  return {
    file_name: prepared.file.name,
    file_type: prepared.kind,
    size: uploadMetadataInteger(prepared.file.size),
    width: prepared.kind === "audio" ? null : uploadMetadataInteger(prepared.width),
    height: prepared.kind === "audio" ? null : uploadMetadataInteger(prepared.height),
    duration_milliseconds: uploadMetadataInteger(durationMs),
    duration_seconds: getUploadDurationSeconds(prepared),
    resolution: uploadResolution(prepared),
    fps: prepared.kind === "video" ? uploadMetadataInteger(prepared.fps) : null,
  };
}

// 同批申请只发送文件描述，文件内容留给各自的签名地址。
async function requestUploadTickets(files: PreparedMediaFile[], options: UploadMediaOptions) {
  const store = useUploadRuntimeStore.getState();
  files.forEach(file => store.setUploadStatus(file.id, "intent-created"));
  const response = await withUploadTimeout(
    signal => requestMediaUpload({
      ...uploadContext(options.context),
      files: files.map(describeUploadFile),
    }, signal),
    options.signal,
    options.requestTimeoutMs,
  );
  return response.data?.items;
}

// 仅在签名直传确认成功后生成回执，后续查询失败可凭它单独重试。
async function transferMediaFile(
  prepared: PreparedMediaFile,
  ticket: AsyncMediaUploadItem | undefined,
  options: UploadMediaOptions,
): Promise<MediaUploadReceipt> {
  const store = useUploadRuntimeStore.getState();
  if (!ticket?.asset_id || !ticket.upload_url || !ticket.content_type)
    throw new Error("上传申请缺少资产身份、地址或内容类型");
  store.setUploadStatus(prepared.id, "uploading");
  // TODO(联调)：签名传输方法尚未确认，当前按 GCS 常规 PUT 直传；不附加业务 Token 或菜单头。
  await withUploadTimeout(
    async (signal) => {
      const response = await fetch(ticket.upload_url, {
        method: "PUT",
        body: prepared.file,
        headers: { "Content-Type": ticket.content_type },
        credentials: "omit",
        signal,
      });
      if (!response.ok) throw new Error(`文件传输失败：${response.status}`);
    },
    options.signal,
    options.requestTimeoutMs,
  );
  return {
    assetId: ticket.asset_id,
    contentType: ticket.content_type,
    isCanva: options.context?.is_canva === true,
    media: {
      id: prepared.id,
      kind: prepared.kind,
      fileName: prepared.file.name,
      fileType: prepared.fileType,
      sizeBytes: prepared.file.size,
      ...(prepared.kind === "audio"
        ? {}
        : { width: prepared.width, height: prepared.height }),
      ...(prepared.durationMs === undefined
        ? {}
        : { durationMs: Math.round(prepared.durationMs) }),
    },
  };
}

// 取消与请求超时分别处理，仅已完成直传的条目可携带查询回执。
function failedUpload(
  id: string,
  cause: unknown,
  signal: AbortSignal,
  receipt?: MediaUploadReceipt,
): MediaUploadOutcome {
  const store = useUploadRuntimeStore.getState();
  const reason = normalizeMediaError(cause);
  const canceled =
    signal.aborted || reason.name === "AbortError";
  const error = canceled ? mediaAbortError() : reason;
  if (canceled) store.setUploadStatus(id, "canceled");
  else store.failUpload({ handleId: id });
  return {
    id,
    ok: false,
    error,
    canceled,
    ...(receipt ? { receipt } : {}),
  };
}

// 单选保留原申请、直传和查询时序，重试已有回执时跳过前两步。
async function uploadPreparedFile(
  prepared: PreparedMediaFile,
  options: UploadMediaOptions & { signal: AbortSignal },
  receipt?: MediaUploadReceipt,
): Promise<MediaUploadOutcome> {
  const store = useUploadRuntimeStore.getState();
  try {
    throwIfMediaAborted(options.signal);
    if (!receipt) {
      const tickets = await requestUploadTickets([prepared], options);
      receipt = await transferMediaFile(prepared, tickets?.[0], options);
    }
    store.setUploadStatus(prepared.id, "processing");
    const media = await resolveMediaUploadResult(receipt, options);
    throwIfMediaAborted(options.signal);
    store.commitUploadHosted({ handleId: prepared.id });
    return { id: prepared.id, ok: true, media: { ...media, id: prepared.id } };
  } catch (cause) {
    return failedUpload(prepared.id, cause, options.signal, receipt);
  }
}

const MAX_CONCURRENT_TRANSFERS = 4;
type BatchUploadTask = {
  file: PreparedMediaFile;
  index: number;
  controller: AbortController;
  receipt?: MediaUploadReceipt;
};

// 一批只申请一次。申请后即使中途取消也不能压缩队列，否则同名文件可能拿到别人的签名地址。
async function transferUploadBatch(
  tasks: BatchUploadTask[],
  options: UploadMediaOptions,
  fail: (task: BatchUploadTask, cause: unknown) => void,
): Promise<void> {
  const tickets = await requestUploadTickets(tasks.map(task => task.file), options);
  // 位置是唯一的映射依据，回执数量不等时不能确定缺少哪一项，禁止错传。
  if (tickets?.length !== tasks.length) throw new Error("上传申请回执数量与文件数量不一致");
  const store = useUploadRuntimeStore.getState();
  for (const task of tasks) {
    if (!task.controller.signal.aborted) store.setUploadStatus(task.file.id, "queued");
  }
  const queue = tasks.entries();
  // 每个空闲位置立即接手下一项，单个慢文件不阻塞其他位置。
  const worker = async () => {
    for (const [index, task] of queue) {
      const { signal } = task.controller;
      if (signal.aborted) continue;
      try {
        task.receipt = await transferMediaFile(task.file, tickets[index], { ...options, signal });
        if (!signal.aborted) store.setUploadStatus(task.file.id, "processing");
      } catch (cause) {
        if (!signal.aborted) fail(task, cause);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(tasks.length, MAX_CONCURRENT_TRANSFERS) }, worker));
}

// 多文件共用申请和查询请求，单项取消只中止自己的直传，最后一项退出时再中止共享请求。
async function uploadPreparedBatch(
  prepared: PreparedMediaFile[],
  options: UploadMediaOptions,
  ownedHandles: Set<string>,
): Promise<MediaUploadOutcome[]> {
  const store = useUploadRuntimeStore.getState();
  const shared = new AbortController();
  const tasks = prepared.map((file, index) => ({ file, index, controller: new AbortController() }));
  const pending = new Set<BatchUploadTask>(tasks);
  const outcomes: MediaUploadOutcome[] = [];
  const cleanup: Array<() => void> = [];
  const callbackErrors: unknown[] = [];

  // 终态按原下标保存。回调异常在并发任务清理后抛出，避免把已传输的文件当成传输失败。
  const finish = (task: BatchUploadTask, outcome: MediaUploadOutcome) => {
    pending.delete(task);
    outcomes[task.index] = outcome;
    if (outcome.ok) store.commitUploadHosted({ handleId: outcome.id });
    try {
      options.onItemComplete?.(outcome);
    } catch (cause) {
      callbackErrors.push(cause);
    } finally {
      store.finishUpload(outcome.id);
      ownedHandles.delete(outcome.id);
    }
  };
  // 已完成的项不受后续共享请求失败或整批取消影响。
  const fail = (task: BatchUploadTask, cause: unknown) => {
    if (pending.has(task)) finish(task, failedUpload(task.file.id, cause, task.controller.signal, task.receipt));
  };
  // 主动取消时立刻释放该项，即使其他文件仍在等待签名或轮询。
  const cancel = (task: BatchUploadTask) => {
    if (!pending.has(task)) return;
    task.controller.abort();
    fail(task, mediaAbortError());
    if (!pending.size) shared.abort();
  };
  // 整批信号只订阅一次，避免文件越多越重复订阅同一个信号。
  const cancelBatch = () => pending.forEach(cancel);
  try {
    options.signal?.addEventListener("abort", cancelBatch, { once: true });
    if (options.signal?.aborted) cancelBatch();
    for (const task of pending) {
      const signal = options.getItemSignal?.(task.file);
      if (!signal) continue;
      // 申请前取消的项不占用签名，申请后取消的项保留原始下标。
      const abort = () => cancel(task);
      if (signal.aborted) abort();
      else {
        signal.addEventListener("abort", abort, { once: true });
        cleanup.push(() => signal.removeEventListener("abort", abort));
      }
    }
    const batch = { ...options, signal: shared.signal };
    if (pending.size) await transferUploadBatch([...pending], batch, fail);
    if (pending.size) {
      // 直传全部结束后，剩余项都已有回执。查询按资产 ID 匹配，跳过失败、取消和已就绪的项。
      await queryUploadResults(
        { ...batch, resultPolicy: options.resultPolicy ?? { mode: "poll" } },
        () => Array.from(pending, task => task.receipt!.assetId),
        items => {
          for (const task of pending) {
            const receipt = task.receipt!;
            const item = items.get(receipt.assetId);
            if (!item) continue;
            try {
              const media = resolveUploadedMedia(item, receipt);
              if (media) finish(task, { id: task.file.id, ok: true, media });
            } catch (cause) {
              fail(task, cause);
            }
          }
          return pending.size ? null : outcomes;
        },
      );
    }
  } catch (cause) {
    pending.forEach(task => fail(task, cause));
  } finally {
    options.signal?.removeEventListener("abort", cancelBatch);
    cleanup.forEach(release => release());
  }
  if (callbackErrors.length) throw callbackErrors[0];
  return outcomes;
}

// 全批预检通过后登记句柄，按本次文件数选择批量或单文件流程，单文件回执重试不发起新申请。
export async function uploadMediaFiles(
  files: readonly File[],
  options: UploadMediaOptions & {
    resume?: MediaUploadReceipt;
  },
): Promise<MediaUploadOutcome[]> {
  assertUploadRuntimeOptions(options);
  // 数量读取函数用于组件在元数据读取后再次检查最新名额。
  const occupied = () =>
    typeof options.occupiedCount === "function"
      ? options.occupiedCount()
      : (options.occupiedCount ?? 0);
  const validation = await validateMediaBatch(files, {
    policy: options.policy,
    occupiedCount: occupied(),
    signal: options.signal,
  });
  if (!validation.ok) throw new MediaBatchValidationError(validation.errors);
  throwIfMediaAborted(options.signal);
  const countError = validateMediaCount(
    options.policy,
    occupied(),
    files.length,
  );
  if (countError) throw new MediaBatchValidationError([countError]);
  if (options.resume && files.length !== 1)
    throw new Error("结果重试只允许单个文件");
  if (
    options.resume &&
    (options.resume.media.fileName !== files[0].name ||
      options.resume.media.sizeBytes !== files[0].size ||
      options.resume.media.fileType !== validation.files[0].fileType ||
      options.resume.media.kind !== validation.files[0].kind)
  ) {
    throw new Error("上传回执与重试文件不匹配");
  }
  const store = useUploadRuntimeStore.getState();
  const prepared = validation.files.map((file) =>
    options.resume ? { ...file, id: options.resume.media.id } : file,
  );
  if (prepared.some((item) => store.handlesById[item.id]))
    throw new Error("该文件仍有上传任务，请等待完成后再重试");
  const outcomes: MediaUploadOutcome[] = [];
  const ownedHandles = new Set<string>();
  try {
    for (const item of prepared) {
      store.registerUploadIntent({
        id: item.id,
        ownerNodeId: options.ownerNodeId,
      });
      store.setUploadStatus(item.id, "queued");
      ownedHandles.add(item.id);
    }
    options.onPrepared?.(prepared);
    if (prepared.length > 1) return await uploadPreparedBatch(prepared, options, ownedHandles);
    for (const item of prepared) {
      const signals = [options.signal, options.getItemSignal?.(item)].filter((signal): signal is AbortSignal => Boolean(signal));
      const controller = new AbortController();
      // 任一作用域取消都中止当前文件；逐项释放监听，不要求浏览器实现 AbortSignal.any。
      const abort = () => controller.abort();
      signals.forEach(signal => {
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
      });
      try {
        const outcome = await uploadPreparedFile(item, { ...options, signal: controller.signal }, options.resume);
        outcomes.push(outcome);
        options.onItemComplete?.(outcome);
      } finally {
        signals.forEach(signal => signal.removeEventListener('abort', abort));
        // 单项完成即移交句柄；旧批次末尾不能清掉使用同一条目 id 的新重试。
        store.finishUpload(item.id);
        ownedHandles.delete(item.id);
      }
    }
    return outcomes;
  } finally {
    ownedHandles.forEach((id) => store.finishUpload(id));
  }
}

// 单文件入口共用整批预检和传输逻辑；失败时抛出包含已传输回执的错误。
export async function uploadMediaFile(
  file: File,
  options: UploadMediaOptions,
): Promise<UploadedMedia> {
  const [result] = await uploadMediaFiles([file], options);
  if (result.ok) return result.media;
  throw Object.assign(result.error, { receipt: result.receipt });
}

// 将上传运行态转成用户可理解的阶段文字，不展示接口枚举或签名细节。
export function getMediaUploadStatusText(status?: UploadStatus): string {
  return status
    ? {
        "intent-created": "正在申请上传",
        queued: "等待上传",
        uploading: "正在上传",
        processing: "正在获取资源",
        hosted: "上传完成",
        failed: "上传失败",
        canceled: "已取消",
      }[status]
    : "等待上传";
}
