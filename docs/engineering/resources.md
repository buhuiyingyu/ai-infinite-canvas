# 图片资源与上传运行态

## 本地静态图标

[音波图标](../../public/sound-wave.svg) 存放于 `public/sound-wave.svg`，尺寸为 240 × 100，透明背景、紫色（`#6366F1`）圆头线条。`ArchiveAudioPlayer.tsx` 已通过带 `import.meta.env.BASE_URL` 前缀的图片地址引用：默认以 `grayscale` 显示灰色，播放中恢复原图紫色，不表示实时音频波形，也不绘制进度竖线。行为见[音频卡片播放器](../features/assets.md#音频卡片播放器)。

## 资源生命周期

图片预览通过资源管理器协调获取、解码、缓存、对象 URL 和所有权。`ResourceHandle` 维护运行态资源，界面通过快照读取展示地址、状态和错误；Blob、ImageBitmap 和对象 URL 不是服务端资产身份，不复制到持久化图中作为永久资源。

申请资源的输入可以选择优先级、目标尺寸、缓存策略和 owner。释放与资源回收需要尊重引用和 owner，避免一个节点卸载时撤销其他节点仍在使用的地址。上传通过 `useUploadRuntimeStore` 的句柄状态衔接排队节点和远程资源，上传 Store 不保存本地文件预览；聊天附件在 `useChatUploads` 内单独持有临时预览，允许同会话并行登记多个选择批次；批次以独立 AbortController 标识，完成只释放自身登记，离开作用域会取消全部批次。预览在成功或删除／卸载时释放，不写入可发送引用和持久化图。节点内图片上传删除后，store 不再维护独立的 `activeNodeImageUploadIds` 列表或相应计数，图片节点只依据绑定到自身的待完成上传句柄展示“上传中”。

上传句柄和图片资源运行态分别定义在 `src/stores/uploadRuntimeStore.ts`、`src/stores/resourceRuntimeStore.ts`。无人调用的 `usePendingUploads` 和 `useResourceActivity` 已移除；上传与资源管理调用方继续直接读取 Store，资源管理服务负责释放。对象 URL、解码结果和上传句柄的所有权及持久化边界保持不变，见[状态目录](state-stores.md)。

### 批量绘图资源

[批量图片加载](../../src/lib/resources/services/batchImageSourceLoader.ts) 使用 `batch:${url}` 标识本次申请，默认优先级为 `visible`。已就绪与订阅后就绪的资源共用图片元素加载和尺寸读取逻辑，宽高分别优先使用自然尺寸。等待期间记录消失、资源失败或取得可用地址时结束订阅。加载失败由加载器释放，成功后由绘制方调用返回的 `release`，重复调用只归还一次。

[拼图预览](../../src/page/canvaspage/runner/mosaicRunner.ts) 和[带标签参考板](../../src/page/canvaspage/runner/referenceSheet.ts) 直接使用批量图片源，沿用[共享队列](../../src/lib/resources/services/batchProcessingQueue.ts)。拼图按输入顺序绘制成功项，记录失败地址，全部失败时抛错。参考板逐格绘制，单图失败仍保留占位。两者均在 `finally` 中释放已取得的图片。本机 Edge 使用本地图片比较了 6 组拼图与 1 组参考板，修改前后的像素、尺寸和释放记录一致。

## 申请输入与资源字段

统一媒体上传不改变以下远程图片资源句柄结构，具体见文末[统一媒体上传](#统一媒体上传)。资源管理器的远程图片 Blob 解码缓存不属于上传失败后的本地文件兜底。

`AcquireImageResourceInput` 示例：

```json
{
  "url": "https://example.com/demo.png",
  "kind": "image",
  "priority": "visible",
  "owner": { "ownerNodeId": "node-demo", "ownerSurface": "task-node-main-image" }
}
```

`url` 为必填字符串，其余字段可选；`owner` 接受部分字段，也可为 `null`。无效参数 `requestedSize/cachePolicy` 及其归一化、默认值与类型已删除；它们此前没有参与实际尺寸选择或缓存策略。下表的默认值来自管理器的实际归一化，不由类型枚举推定。

| 字段 / 类型 | 枚举、含义与约束 |
| --- | --- |
| `kind: ResourceKind` | `image / thumbnail / preview / mosaicSource / videoFrame`，默认 image |
| `variantKey: ResourceVariantKey` | `thumbnail / preview / original / mosaic-source / video-frame`；默认由 kind 决定，image 对应 original |
| `priority: ResourcePriority` | `critical / visible / prefetch / background`，默认 visible |
| `owner` | 缺少 ownerSurface 时忽略该 owner；ownerNodeId 去空后可为 null，未提供请求键时按展示位置和时间生成；完整枚举见类型来源 |
| Handle `state` | `idle / queued / loading / ready / failed / released` |
| Handle `refCount`、`owners` | 数字引用计数和 owner 数组，表示运行态所有权 |
| Handle `descriptor` | 必填 `{ url: string; priority: ResourcePriority }`；url 为去除首尾空白后的原地址，priority 默认 visible。身份保存在 Handle.id，不再重复保存 id/kind/canonicalUrl/variantKey |
| Handle `decoded` | 可空解码结果，仅含 objectUrl、imageBitmap、renderUrl；不再保存 Blob、尺寸或 transport 副本 |
| Snapshot `state`、`renderUrl` | 仅保留这两个必填展示字段；无资源时为 idle/null，已存在时投影实际阶段和可空地址 |

资源 ID 仍由 kind、variantKey 与归一化 URL 生成；去掉 descriptor 中的副本不改变同地址复用、不同类型／变体隔离或多个 owner 的引用计数。`ImageResourceSnapshot` 删除 `id/url/transport/lastError/estimatedBytes/width/height`，对应 Hook 参数中无效的 requestedSize 也已移除。`ManagedImage` 继续依据 state/renderUrl 展示和失败回退；批处理读取句柄的 failureReason 报错，并从实际图片元素取得尺寸，预算仍读取句柄 estimatedBytes。以上全部为浏览器内存协议，不改变上传接口或画布节点结构。

## 上传句柄字段

`UploadHandle` 仅是浏览器内存中的阶段与归属句柄，不是上传接口回执，也不持久化。下列字段全部必填。

| 字段 | 类型 | 含义、默认值与约束 |
| --- | --- | --- |
| `id` | `string` | 调用方提供的客户端上传标识，去空后不能为空；无默认值 |
| `status` | `UploadStatus` | `intent-created / queued / uploading / processing / hosted / failed / canceled`；首次登记为 `intent-created`，同 id 重复登记保留当前阶段 |
| `ownerNodeIds` | `string[]` | 默认 `[]`，可绑定多个节点；去空、去重，重复登记合并 owner |

`registerUploadIntent` 只接收必填 `id: string` 和可选 `ownerNodeId: string | null`。`handleIdsByOwnerNodeId` 保留为实际使用的节点索引，登记、绑定和释放时同步更新。`processing` 继续计入待完成上传、离页保护和节点提示。成功／失败动作只接收 `{ handleId: string }` 并更新阶段；文件名、项目、结果地址及错误正文由上传请求上下文、组件条目和逐项回执维护。

2026-11-30 删除无消费者的 `fileName/projectId/remoteUrl/startedAt/updatedAt/error/feedbackSource` 副本及诊断快照函数。`feedbackSource` 不再是公共上传函数的参数；接口字段、上传结果和错误回执不变。没有删除用户素材或已上传结果。

### 资源预算与释放

`resourceRuntimeStore.diagnostics` 仅保留必填 `totalEstimatedBytes: number`，初始为 0，在资源表变更时按有效正字节数汇总。该值继续参与预算判断及回收；资源队列、并发计数、暂停状态和资源句柄均保留。

删除无人使用的 ready、失败分布、对象 URL 撤销及回收次数统计和诊断快照函数，不改变真实 `ImageBitmap.close()`、`URL.revokeObjectURL()`、请求取消、队列清理或引用计数时序。`releaseImage(id, ownerRequestKey?)` 不再接收仅用于诊断的第三个原因参数；预算回收仍保留 `trimToBudget(reason)`，按原因选择候选。

复查清理删除 `queuedBatchJobs`，待执行任务只存于 [batchProcessingQueue.ts](../../src/lib/resources/services/batchProcessingQueue.ts) 的模块队列，不复制队列长度。批处理并发字段均为必填浏览器内存状态，不持久化：`activeBatchJobs: number` 初始 0，启动时加一，成功或失败后在 finally 减一且不小于 0；`maxConcurrentBatchJobs: number` 初始 1，达到上限时等待活动任务释放槽位。失败仍透传调用方，并继续调度下一任务。

`maxVisibleOriginals/maxActiveDecodedImages` 原来仅初始化、未参与限制，现已删除；实际使用的下载／解码并发上限、字节预算、暂停和所有权状态继续保留。无引用的 `ObjectUrlRevokeReason` 类型同步删除，不影响真实资源释放。批处理失败后的继续执行和计数回落由 `src/stores/runtimeCleanup.test.ts` 覆盖，验证结果见[状态清理验证](state-stores.md#复查补充清理验证2026-11-30)。

再次复查后删除资源句柄的 `lastFailure`、其 `ResourceFailureRecord/ResourceFailurePhase` 类型，以及 Hook 快照中无人消费的 `failurePhase/ownerCount`。失败仍将句柄 `state` 置为 `failed`，保留必填 `failureReason: string | null`（初始 null，失败为原错误文本，成功或重新排队时清空）与 `lastAccessAt: number`（创建、访问和失败时更新的毫秒时间）。`owners` 和 `refCount` 仍参与实际释放，不能以删除派生 `ownerCount` 为由移除。

`DecodedImageResource` 删除 `blob`，下载和待解码数据的 `blob: Blob | null` 继续供 `createImageBitmap` 使用；仅解码结果不再重复保留引用。最终缓存仅持有 `objectUrl: string | null`、`imageBitmap: ImageBitmap | null`、`renderUrl: string | null`，均为必填内存字段，定义以[资源类型](../../src/lib/resources/model/resourceTypes.ts)为准；解码成功填充，整个 `decoded` 初始为 null。图片挂载仍验证加载成功，下载／解码失败、并发槽位归还、对象 URL 撤销与最后引用释放逻辑保留。隔离回归验证下载失败、解码失败及成功时真实 Blob 被传入解码器；不代表真实图片编解码或网络验收。

`ResourceTrimPlan` 仅返回必填 `resourceIds: string[]`（没有候选时为 []），删除无人消费的 reason 与 estimatedBytesReclaimed，不再计算回收量展示副本。`trimToBudget(reason)` 的输入仍保留：budget-exceeded 使用当前字节数决定候选数量，其他原因使用 `buildTrimPlan(entries, 8)`，继续按优先级、最近访问和创建时间选择至多八个无引用资源。验证命令及边界见[资源最终清理验证](state-stores.md#资源副本清理与刷新恢复2026-11-30)。

## 源码与验证重点

公共 `MediaUploader` 和 `uploadMediaFile(s)` 复用同一个上传 Store，全批预检通过后才登记任务。`setUploadStatus` 显式设置阶段；失败和取消也在 finally 清理句柄。组件本地只维护 File、校验错误及逐项回执，不新增全局上传 Store。画布、聊天、Entity 和生成内容均已迁移，完整规则、接口、结果和重试边界见[公共媒体上传](media-upload.md)。

`ManagedImage` 直接写入 React 19 可变 `RefObject`，把图片节点交给可见性观察器，并继续在挂载时设置 `fetchpriority`；资源请求的开启条件不变。

- [资源类型](../../src/lib/resources/model/resourceTypes.ts)、[管理器](../../src/lib/resources/services/resourceManager.ts)、[使用场景](../../src/lib/resources/services/resourceUseCases.ts)（`ViewportSnapshot` 不再声明已删除的节点聚焦字段，预取仍按可见／缓冲节点和拖拽／平移状态决定）、[图片 Hook](../../src/lib/resources/hooks/useImageResource.ts)。
- [上传 store](../../src/stores/uploadRuntimeStore.ts)、[上传服务](../../src/lib/assets/mediaUploadService.ts)、[离开页面保护](../../src/app/pendingUploadGuard.ts)。
- 验证并发申请、多个 owner、视口移出、加载失败、资源释放、回执重试、成功资源回写和离开保护；共享资源调整同时核对 [资产](../features/assets.md)、[画布](../features/canvas.md) 与 [执行](../features/runner.md)。

## 单个媒体下载

[公共素材下载](../../src/page/components/assets/downloadMedia.ts) 供画布工具栏、预览和两处创作档案共用。它先调用 [resolveMediaFilename](../../src/lib/download.ts) 确定名称，再发起下载并更新同一条通知。以下参数仅在浏览器中使用，不新增接口字段或保存字段。除表中标明的开关外，其他参数均无默认值。

| `MediaDownloadSource` 字段 | 类型与条件 | 取值 |
| --- | --- | --- |
| `url` | 必填 string，非空 | [画布结果](../features/canvas-http-protocol.md#节点字段)的 `http_url` 或[创作档案](../features/assets.md)的 `mediaDetail.publicUrl`。传输时保留完整签名 |
| `name` | 可选 string 或 null | 画布当前素材的 `content.results[].name` 或档案 `mediaDetail.metaData.fileName`。节点标题不参与命名 |
| `fileFormat` | 可选 string 或 null | 当前结果的 `file_format`，档案不传。按扩展名处理，不转换 MIME 或媒体类别 |
| `useUrlExtension` | 可选 boolean，默认 `false` | 仅 [ArchiveMediaCard](../../src/page/components/assets/ArchiveMediaCard.tsx) 传 `true`。有名称但缺少扩展名时只用原链接补后缀，不读取 `fileFormat` |

1. 名称去除首尾空白后已有文件主体和扩展名时原样使用，保留大小写和中间的点，即使格式字段不同也不替换。
2. 名称为空时用 `filenameFromUrl` 取原链接的最后一个路径段并解码一次。忽略查询和片段，不把目录名、签名参数或解码出的路径当作文件名。不加时间戳。
3. 名称缺少后缀时，创作档案从解码后的链接文件名取最后一个点后的扩展名，保留原大小写。画布节点和预览继续用结果格式补后缀，无法组成完整名称时才回退到链接文件名。补入的扩展名接受英文字母和数字，不把 `image`、`video`、`audio` 当作格式。
4. 仍无完整名称时返回 `null`，提示“素材文件名或格式异常，无法下载”，不发请求、不点击链接。

档案示例 `{ "url": "/original/视频_123.mp4?sig=abc", "name": "宣传片", "useUrlExtension": true }` 得到 `宣传片.mp4`。同一地址和名称用于画布时，若未提供 `fileFormat`，仍使用 `视频_123.mp4`。

`downloadUrl` 要求调用方明确传入 `filename`。素材优先读取原始 Blob，触发保存后释放对象 URL，返回 `blob`。失败时尝试在新标签页点击原始链接，返回 `direct`，浏览器可能打开页面或自行决定文件名。两者均只表示已发起操作。直接链接也失败时更新为错误通知。用量 CSV 仍指定固定文件名并直接下载。测试见 `src/lib/download.test.ts`、`src/page/canvaspage/nodes/function/actions.test.ts` 及[资产说明](../features/assets.md#素材下载)。


## 统一媒体上传

唯一媒体上传链路是 JSON 申请 `/imagestudio/imgapi/v1/image/async_upload`、向返回的签名地址直传 File、POST `/imagestudio/imgapi/v1/image/upload_result` 获取最终资源。接口及 DTO 由 `src/api/mediaUpload.ts` 定义；`src/api/assets.ts` 保留创作档案分页、隐藏、组工作流资产创建与视频代理等独立业务，不负责文件传输，也不再提供旧项目资产 GET 列表。

一次选择多项时共用申请和查询请求，各项仍有独立句柄。申请期间为 `intent-created`，获得签名后等待并发名额的项为 `queued`，正在直传的项为 `uploading`（每批最多 4 项）。已完成直传、仍等待其他文件或下一轮查询的项为 `processing`。每项取得终态后独立释放，取消一项不影响其余文件。单文件和回执重试路径见[多文件上传](media-upload.md#多文件上传)。

公共上传请求的 file_type 使用 image/video/audio，size/width/height/duration_milliseconds/duration_seconds/resolution/fps 未取得时显式传 null。双时长分别从原始值取整，[分辨率标签](media-upload.md#上传分辨率档位)按图片长边匹配 K 档、视频短边匹配 P 档，音频为 null。上传请求与两个响应 DTO 均移除旧 duration，普通音视频时长读取响应 duration_milliseconds，其空值沿用既有本地预检值，不从秒数反算。视频使用独立 mediainfo.js Worker，共享站内 WASM 下载，原生 video 只补缺失的宽高与时长。图片和音频继续使用原生元素。元数据失败与超时不属于上传失败，主动取消仍终止任务。Worker、临时地址及监听器在结束时释放，本地元数据不补齐服务端画布节点。分阶段时限、缓存和回退规则见[视频预检与降级](media-upload.md#视频预检与降级2026-12-24)。

聊天 `useChatReferences` 通过 `useChatUploads` 对本次全部媒体先预检，并在独立展示列表中立即显示本地缩略图和逐项 loading；只有成功的服务端结果进入可发送引用，失败项只供预览和删除，不提供失败重试。发送前创建对应节点并保存，已有画布节点直接按 nodeId 引用。仍为 Blob/data 的节点不能发送；TXT、Markdown 本地读取，发送前创建 text 节点，不属于媒体上传，也不拼入 prompt。

画布选择、粘贴和拖入本地图片／音视频均经 `canvasMediaImport.ts`：全批预检后创建不含地址的排队节点，成功时用对应回执的 `result_data.nodes` 中的完整节点替换占位。拖入帧的 blob/data 输入必须先转换为 File 上传；已托管的远程帧可直接引用。请求失败或缺少可用节点时报错，不以本地文件流展示。以下是失败分支写入的**浏览器运行态**，不表示新增接口字段或全局默认值：

| 字段 | 本分支的类型和值 | 含义 |
| --- | --- | --- |
| `status` | `string: error` | 上传失败，移除该占位的临时连线，不写素材结果 |
| `lastError` | 非空 `string` | 当前失败原因 |

不再保留旧上传函数、FormData 业务接口、旧响应转换或基于文件属性查询资产的恢复。签名 PUT、最终地址就绪机制、存储 CORS 及新资源与创作档案的关联仍待联调；失败直接返回错误，不尝试另一套协议。任务服务返回的内嵌媒体不在客户端转存；任务结果地址约束见[执行说明](../features/runner.md#任务请求与结果)。

画布导入测试验证空占位、失败清空、成功回写与跨画布隔离，迁移边界测试核对运行代码中没有旧路径及函数；浏览器脚本通过隔离新协议验证画布错误流程和 Entity 上传，不能替代真实服务联调。


普通托管读取 `data.items[]` 顶层 http_url／thumbnail_http_url／url。画布和会话上传使用 `is_canva: true`，按单项原样保留 `result_data` 与查询回执。公共组件可配置 `is_canva`。详见[顶层上传协议](media-upload.md#upload_result-顶层媒体响应)。
