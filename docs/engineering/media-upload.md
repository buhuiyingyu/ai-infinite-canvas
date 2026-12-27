# 公共媒体上传组件与函数

本文说明各入口共用的媒体校验、上传协议、浏览器运行态和验证方法。

## 视频预检与降级（2026-12-24）

[预检入口](../../src/lib/assets/mediaValidation.ts)通过格式和大小校验后，并行启动 [MediaInfo 解析](../../src/lib/assets/videoMetadata.ts)与原生 `<video preload="metadata">`。所有入口共用此逻辑，`is_canva` 不影响取值。原生读取只等 `loadedmetadata`，避免早到的 `durationchange` 导致尺寸缺失。主解析器已取得宽、高和时长时立即释放原生元素，无须等待浏览器解码。

| 运行态字段 | 类型与取值 | 申请字段 |
| --- | --- | --- |
| width、height | 可选 number，优先保留视频轨道原值，包括 0。缺失时分别取原生 videoWidth、videoHeight，原生元素未识别视频轨时的零尺寸不作为兜底 | width、height，按两者计算 resolution |
| durationMs | 可选 number，优先取 General.Duration，缺失时取原生有限 duration，均从秒换算为毫秒 | duration_milliseconds、duration_seconds 分别从未取整值换算 |
| fps | 可选 number，只取视频轨道 FrameRate，原生元素不估算帧率 | fps |

可选值无默认数值。上传申请沿用[请求字段表](#请求与原始响应字段)，缺失时发 null。举例，MediaInfo 未就绪而原生读取到 320×180、1.001 秒时，单文件申请可为

```json
{"is_canva":true,"source_system":"MUSE","files":[{"file_name":"clip.mp4","file_type":"video","size":32770,"width":320,"height":180,"duration_milliseconds":1001,"duration_seconds":1,"resolution":"144P","fps":null}]}
```

[Vite 配置](../../vite.config.ts)将 `mediainfo.js` 纳入开发预构建，避免 Worker 首次导入时触发整批依赖重打包。部署应使用 `application/wasm`。首次视频预检才下载站内 WASM，同一页面共享下载和成功的 Blob。收到旧缓存的 `application/octet-stream` 时，将 Blob 类型设为 `application/wasm`，避免库回退时重复从网络下载。此方式会先下载完整资源，再由各 Worker 独立编译。只保留解析器二进制，不缓存视频或解析结果。

| 浏览器内部消息 | 类型与时序 |
| --- | --- |
| 主线程 → Worker | 每次发送一次 `{ file: File, wasm: Blob }`，均必需，无默认值，不进入业务请求或持久化数据 |
| Worker → 主线程 | 初始化成功先发字符串 `ready`，再发 MediaInfoResult 对象。任一阶段失败发 null，按是否已就绪区分阶段 |

初始化默认 30 秒，含 Worker 启动、资源下载与编译。下载失败最多重试一次，共用原期限。就绪后另计 10 秒解析文件。原生读取独立限时 10 秒，显式传入 timeoutMs 时各阶段分别采用该时限。取消会终止本文件的 Worker、释放临时地址和监听器，所有等待者均退出才中止未完成的共享下载。失败不缓存，初始化失败会丢弃无效资源。控制台以 `[视频预检]` 记录失败阶段与耗时或最终缺失的字段名，不记录视频内容和文件名。已知时长仍受场景限制，未知字段不额外阻断上传。

本次本地代理及测试站的节点模板 GET 均返回 HTTP 401。按[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)、[模板类型](../../src/api/canvasConfig.ts)及[三接口对照](../features/canvas-image-node-interface-comparison.md)复核视频节点的结构边界。预检只影响上传申请和临时占位，正式节点仍取 `upload_result` 的 `result_data.nodes`，不将浏览器数据写入节点、保存包或资产转换结果。

### 本轮验证

- 独立 production 构建、改动模块和相关单测的定向类型检查通过。Chrome 159 使用内存生产构建和真实 HEVC 文件，模拟旧 MIME 和 11 秒下载延迟。两次画布申请均为 3840×2160、24 fps、4042 毫秒、4 秒、2160P，合计下载一次。测试站静态资源最终复查返回 `application/wasm`。
- [浏览器测试](../../scripts/media-upload.browser.test.ts) 设置 `MEDIA_UPLOAD_BROWSER_CHECK=1`，可用 `MEDIA_UPLOAD_BUILD_DIR` 指向独立构建目录，默认读取 dist。Edge 验证三段 MP4 合并一次申请、旧 MIME 仅一次下载、阻断 WASM 后原生补齐尺寸和双时长且 fps 为 null，以及生产 Worker 解析旋转与变帧率视频。业务接口和存储传输均隔离，未向服务端上传视频。
- [解析器](../../src/lib/assets/videoMetadata.test.ts)、[上传服务](../../src/lib/assets/mediaUpload.test.ts)、失败重试、迁移、接口和序列化合计 195 项通过。画布导入另有 37 项通过，3 项图片裁剪交接用例在原版预检代码下同样失败。全仓类型检查仍有聊天夹具缺失、旧裁剪和收藏测试等诊断。下文早期验证记录描述各自当时的实现。

## 多文件上传

画布选择、拖入、粘贴、节点参考上传、首页会话、画布聊天、Entity 参考图和公共组件统一使用 [uploadMediaFiles](../../src/lib/assets/mediaUploadService.ts)。一次选择或一次拖放、粘贴构成一批。不同批次可独立执行，不合并项目、画布、会话或上传场景。

1. 全批预检并复核名额，任一文件不合格时不发上传请求。通过后按输入顺序登记句柄并调用 `onPrepared`，排除申请前已取消的文件。
2. 多文件一次 POST `async_upload`。按已确认的接口约定，`data.items[i]` 对应 `files[i]`。同名文件也按位置配对。回执数量不符时整批停止直传，避免写错签名地址。单个签名缺少必需值只影响该项。
3. 每批最多同时执行 4 个签名 PUT，每个请求使用对应的 `upload_url`、`content_type` 和原始 File。有空位即开始下一项。申请发出后取消某项不会改变其他签名与文件的对应关系。
4. 待本批直传全部结束，按申请顺序将成功且未取消的资产 ID 合并为一次 POST `upload_result`。没有可查项时跳过。按 `asset_id` 匹配乱序回执，已就绪项立即交付，`fail_reason` 非空的项单独失败。默认每隔 1000 ms 仅查剩余项，自首轮查询起最多等待 60000 ms。查询请求失败或超时只影响仍在等待的项，保留各自的直传回执，不自动重传。
5. `onItemComplete` 按就绪情况逐项调用，函数最终返回的 `MediaUploadOutcome[]` 保持输入顺序。[公共列表](../../src/storeHooks/useMediaUpload.ts)按批内位置插入后续轮次就绪的文件。单项取消只中止对应的直传或忽略其迟到结果，全部取消才中止共享请求。已交付的项不回滚。

即使入口允许多选，实际只传一个文件时仍按单文件流程执行，一次申请、一次 PUT、默认一次查询。单项凭回执重试仍只查该资产。显式传入 `resultPolicy` 时优先使用指定策略。

下例为同一次选择图片和音频的完整 HTTP 请求正文，字段约束见[请求与原始响应字段](#请求与原始响应字段)。

```json
{
  "is_canva": false,
  "source_system": "MUSE",
  "files": [
    {"file_name":"one.png","file_type":"image","size":1024,"width":640,"height":480,"duration_milliseconds":null,"duration_seconds":null,"resolution":"1K","fps":null},
    {"file_name":"two.wav","file_type":"audio","size":32044,"width":null,"height":null,"duration_milliseconds":2000,"duration_seconds":2,"resolution":null,"fps":null}
  ]
}
```

假设两个位置分别返回 `asset-a` 和 `asset-b`。两次直传都成功时首轮发送 `{"asset_ids":["asset-a","asset-b"]}`，若仅后者尚未就绪，下一轮发送 `{"asset_ids":["asset-b"]}`。

## 上传分辨率档位

自 2026-12-15 起，[公共上传服务](../../src/lib/assets/mediaUploadService.ts) 在组装 `async_upload` 的 `files[].resolution` 时，按预检得到的原始宽高逐文件计算。图片和视频都选取像素差的绝对值最小的档位，等距取较低档，超出范围取最近的端点。

- 图片取长边，基准像素为 `1024、2048、4096、8192`，分别发送 `1K、2K、4K、8K`。按整数长边计算，1～1536 为 1K，1537～3072 为 2K，3073～6144 为 4K，6145 及以上为 8K。512×512 也发送 1K。
- 视频取短边，基准像素为 `144、240、360、480、540、576、720、900、1080、1440、2160、4320`，发送档位数值加大写 `P`。
- 音频或任一维度缺失时发送 `null`。短边为 0 时保留 `0P`。短边为负数或用于分档的边长不是有限数时，沿用原始短边加大写 `P` 的处理。

| 原始宽高 | 视频申请 | 图片申请 |
| --- | --- | --- |
| 853×479 或 479×853 | `480P` | `1K` |
| 1024×1024 | `1080P` | `1K` |
| 1920×800 | `720P` | `2K` |
| 1920×810 | `720P` | `2K` |
| 1920×811 | `900P` | `2K` |
| 3840×2160 或 2160×3840 | `2160P` | `4K` |
| 7680×4320 | `4320P` | `8K` |

分档不改变文件、请求宽高、占位布局或标题。上传回执及 `result_data.nodes` 仍由服务端提供，前端不回填申请标签。当前节点模板 GET 返回 HTTP 401，未取得在线模板，已依据 [模板类型](../../src/api/canvasConfig.ts)、[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json) 和[三接口对照](../features/canvas-image-node-interface-comparison.md) 核对申请与画布节点的边界。

本次验证使用隔离的业务和存储请求，未向真实后端上传文件。

- 上传接口、Axios 序列化、视频元数据、上传服务、失败重试、协议迁移、组件、画布导入、主体、图片编辑保存和会话附件等 12 个文件共 264 项定向测试通过。`mediaUploadPayload.test.ts` 覆盖图片 4 档、视频 12 档、横竖屏、分界点、缺失和异常值，以及同一批图片分别分档。混合上传测试沿用[现有布局规则](../features/canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)，音频占位高度为 220。
- 设置 `MEDIA_UPLOAD_BROWSER_CHECK=1` 和 `UPLOAD_PLACEHOLDER_BROWSER_CHECK=1` 后，`scripts/media-upload.browser.test.ts` 和 `scripts/upload-placeholder.browser.test.ts` 均通过。真实 PNG 的 1600×900 与 900×1600 均发送 `2K`，800×800 发送 `1K`。MP4 的 320×180 保持 `144P`，音频和解析失败的文件均为 `null`。上传申请使用当前源码，Worker/WASM 加载检查复用已有生产包。
- `node scripts/media-upload-smoke.mjs` 通过，公共组件的 PNG 和 WAV 共完成 3 次申请、直传和结果查询。TypeScript 检查及独立目录的 production 构建通过。构建仍提示 MediaInfo 的 WASM URL 留到运行时解析、部分分包大于 500 kB。
- `scripts/chat-upload.browser.test.ts` 因旧模型夹具的菜单项禁用、`scripts/entity-smoke.mjs` 因等待主体列表超时，均在上传前停止。另在本地 Edge 隔离挂载 `useChatUploads` 和 `EntityEditorDialog`，核对七次真实 PNG 申请。会话上传的 853×479、1080×1920、4096×256、256×8192 依次发送 `1K、2K、4K、8K` 并成功回写附件。主体裁剪后的 90×160 主图发送 `1K`，90×160 和 2048×1200 参考图分别发送 `1K`、`2K`。此检查仅覆盖上传入口，未验收上述两个完整页面流程。

## 本地元数据零值与缺失值（2026-12-14）

本地元数据读取、上传申请组装和临时占位仅将 `null/undefined` 视为缺失，移除正数、有限数与安全整数过滤。已取得的 0 正常保留；解析失败、超时或字段未取得时仍发送 null，不阻断上传。媒体适用范围不变：图片无双时长、音频无宽高／resolution，非视频无 fps，这些字段仍明确发送 null。文件格式、非空文件、大小／数量及场景时长限制保持原逻辑。

数值字段沿用 `Math.round`：双时长分别从原始毫秒计算，不串联舍入；0 毫秒发送 0／0，400 毫秒发送 400／0，1499.6 毫秒发送 1500／1。帧率 29.97 仍发送 30。图片和视频的 0×720 均得到 `0P`。视频仍取默认视频轨道（没有则首轨）、`General.Duration` 总时长，旋转处理不变。

HTTP 仍采用原生 JSON 序列化：数值 `NaN/Infinity` 在该边界会成为 null，这是 JSON 的行为，前端没有新增转换或阻断。短边本身为非有限数时，`resolution` 仍保留原值加大写 P。临时占位不经过这次 JSON 序列化，已读到的数值原样参与展示。

图片／视频临时宽高在两者非空时记录，音视频临时秒数在原始时长非空时记录，0 可显示为 `0 × 720 · 0.0s`。布局层仍只用有限正宽高计算比例，其余沿用默认外框，不改写标题或申请元数据。失败保留、重新选择文件上传、成功替换及保存排除临时字段保持原逻辑，见[占位数据边界](../features/canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。正式节点不从本地元数据补值。

下文既往验证数量为各阶段记录；旧过滤规则已由本节及对应字段说明更新。当前节点模板 GET 返回 401，未取得最新在线响应；本次沿用已有真实模板样例、`src/api/canvasConfig.ts` 和用户提供的上传响应核对，不修改服务端节点协议。

本轮验证：

- `node node_modules/vitest/vitest.mjs run src/lib/assets/videoMetadata.test.ts src/lib/assets/mediaUpload.test.ts src/api/mediaUploadPayload.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/nodeSizes.test.ts src/page/canvaspage/nodes/taskNode/components/mediaDuration.test.tsx --reporter=dot`：6 文件、162 项通过。覆盖 MediaInfo 空字段与零值、图片／音频原生零值、视频零帧率、真实 Axios JSON、原始毫秒独立舍入、失败／超时放行、占位零宽高和 0.0s、默认外框、成功替换及保存排除。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。
- 设置 `UPLOAD_PLACEHOLDER_BROWSER_CHECK=1` 后运行 `node node_modules/vitest/vitest.mjs run scripts/upload-placeholder.browser.test.ts --reporter=dot`：Edge 1 项通过。真实 PNG、12.5 秒 MP4、0.4 秒 WAV 及不可解码图片验证申请元数据、标题、批量比例布局、失败保留、重新上传、成功替换及保存无临时字段；业务与存储请求为隔离回执。零尺寸／原始零时长由上述定向测试注入验证，不宣称来自真实媒体文件。记录在 `artifacts/upload-placeholder/verification.json`。

本轮没有修改 TSX 业务组件、视频轨道／时长来源、持久化格式或已有上传策略；未运行生产构建、全量测试或真实后端上传。测试沿用仓库 `*.test.ts(x)` 忽略规则。

## 上传占位标题元数据（2026-12-14）

画布导入在既有整批预检成功后的 `onPrepared` 中，用同一次 `PreparedMediaFile` 的宽高和原始毫秒时长填充非持久化占位展示信息。`TaskNode` 仅在 `__canvasUploadPlaceholder === true` 时读取这些字段，标题复用 `TaskNodeHeader` 的“宽高 · 一位小数秒数”格式；图片显示尺寸，音频只显示秒数，未知项省略，没有额外预检或请求。占位没有本地媒体地址，也不构造 `content.results`。

申请和占位共用 `mediaUploadService.ts` 的 `getUploadDurationSeconds`：图片返回 null；音视频在原始毫秒非空时除以 1000，再按 `Math.round` 取整。12500 毫秒 → 13 秒 → `13.0s`，1499.6 毫秒 → 1 秒 → `1.0s`，400 毫秒或 0 毫秒 → 0 秒 → `0.0s`；缺失时不写临时秒数，上传请求显式传 null。不再额外过滤原始数值。

临时字段定义见[上传占位数据边界](../features/canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。失败保留标题信息；画布上传失败节点没有原地重试按钮，重新选择文件会发起新上传并建立新占位，旧失败占位由用户删除。公共上传组件的结果查询重试属于另一条流程，不能视为画布原地重试；不为标题新增重试逻辑。保存过滤继续排除占位及其关联边，成功原位替换后丢弃临时宽高和秒数。正式节点始终读取当前主结果，即使服务端宽高或 duration_seconds 缺失，也不从占位元数据补齐；节点身份、状态、尺寸和持久化协议不变。

当前模板 GET 返回 401，未取得最新在线响应；边界按 `src/api/canvasConfig.ts`、仓库真实模板样例及用户提供的上传响应核对。本次只在既有临时占位增加展示值，TaskNode 只选择标题数据来源，布局和播放器组件职责不变，没有新增独立界面区域。

本轮验证：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/import/canvasMediaImport.test.ts src/api/mediaUploadPayload.test.ts src/lib/assets/mediaUpload.test.ts src/page/canvaspage/nodeSizes.test.ts --reporter=dot`：4 文件、128 项通过；补充占位时长换算、图片无时长、亚秒 0、未知／非有限／非正值、失败保留、保存排除及正式结果缺字段不补值。
- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/nodes/taskNode/components/mediaDuration.test.tsx src/page/canvaspage/graphDocument.test.ts --reporter=dot`：3 文件、93 项通过；与上一组重复的 32 项导入测试不重复计数，两组共覆盖 6 文件、189 项。类型检查 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。
- 设置 `UPLOAD_PLACEHOLDER_BROWSER_CHECK=1` 后执行 `node node_modules/vitest/vitest.mjs run scripts/upload-placeholder.browser.test.ts --reporter=dot`：Edge 1 项通过。真实三张 PNG、不可解码 PNG、12.5 秒 MP4 和 0.4 秒 WAV 共六项，暂停首个申请时验证尺寸／标题已就绪、三列布局保持原样；视频显示 `320 × 180 · 13.0s`、音频显示 `0.0s`、未知图片标题无元数据。六项继续完成申请／直传／查询，正式结果改用 32×32 且无秒字段时不保留本地时长，临时字段未进入保存图。截图和记录位于 `artifacts/upload-placeholder/pending.png`、`verification.json`，截图已复核。
- 首次浏览器冷启动时 Worker 依赖触发 Vite 临时优化，视频按已有非阻断规则降级为未知元数据；验证服务新增 `optimizeDeps.include: ['mediainfo.js']` 后重跑通过，仅影响测试服务，不修改产品超时或降级行为。脚本复用本机 Python/imageio_ffmpeg 生成夹具，不下载媒体或安装依赖。

本轮 9 个涉及文件 UTF-8、259 个本地文档链接和 `git diff --check` 通过。未执行生产构建、全量测试或真实后端上传；新增测试沿用项目 `*.test.ts(x)` 忽略规则，未强制加入 Git。

### 上传失败、重传与保存复核（2026-12-14）

本轮仅补充回归测试与说明，未修改业务实现。`failUpload` 保留占位 data 中的本地宽高和秒数，并同步当前图及撤销／重做快照的失败状态；成功时 `replaceUploadPlaceholderWithServerNode` 用完整服务端节点替换当前图和历史快照，保留最新位置、父组和选中态，不合并临时元数据。正式保存入口 `saveProjectFlow` 先过滤上传占位及关联边，再构建图、清理持久化数据并交给卡片包保存，覆盖排队和失败占位。

重试边界：画布重新选文件会重新预检并创建新占位，旧失败占位不会被自动删除或改写。公共 `useMediaUpload.retryItem` 则会沿用既有预检流程；已有直传回执时只重试结果查询，不重新申请或 PUT。没有给画布增设原地重试，也没有为本次标题展示新增解析或网络请求。

本轮验证：

- 上传服务 60 项、画布导入 34 项、公共上传组件 7 项，共 101 项通过。新增用例覆盖视频查询重试时原回执元数据不变、读取新的服务端元数据、不重复申请／直传，以及失败占位撤销重做后保留宽高与时长。调用真实 `saveProjectFlow`，仅隔离最终 `saveCanvasCardBundles` 写入边界，确认排队／失败的图片、视频、音频占位和关联边不进入待保存图，已有正式结果保持原样，输入快照未被修改。
- `UPLOAD_PLACEHOLDER_BROWSER_CHECK=1` 下运行 `scripts/upload-placeholder.browser.test.ts`，独立 Edge 1 项通过。真实视频 PUT 失败与音频最终查询失败均保留 `320 × 180 · 13.0s`／`0.0s`；重新选择文件建立新占位并保留相同标题，旧失败节点不变。成功回执返回不同元数据时更新为 `32 × 32 · 5.0s`／`2.0s`；首批成功回执缺少秒字段时不保留临时时长。失败、重新上传等待、成功替换、删除旧失败节点各阶段均核对保存图无 `__canvasUpload` 字段；只有正式节点进入保存图。
- 类型检查 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。测试文件沿用项目忽略规则。

额外运行 `src/lib/flows/cardBundleSave.test.ts`：42 项中 29 项通过、13 项失败；单独执行该文件仍得到相同结果，排除了新增上传测试的 Mock 干扰。失败涉及原错误消息、版本回写预期，以及历史测试允许无效回执但当前实现校验身份／ID／version／isDeleted 的差异。`cardBundleSave.ts` 及该测试文件本轮未修改；记录在 `artifacts/upload-placeholder/save-regression.json`，不能把完整卡片保存回归报告为通过。按“其他逻辑保持不变”未修改这部分业务或测试预期。未重跑生产构建、全量测试或真实后端联调；在线节点模板此前返回 401，本轮没有变更协议。

## 上传时长下游清理（2026-12-14）

视频抽帧和历史视频卡片统一读取节点结果 `duration_milliseconds`，分别在采样和显示边界除以 1000；采样间隔、最小时间、缺失值处理与按钮操作保持原逻辑。`CanvasResult` 及媒体预览 `PreviewDetails` 删除旧 `duration` 声明，预览只展示新毫秒字段，不保留旧时长标签或回退。字段与显示规则见[画布视频结果时长](../features/canvas.md#视频结果时长读取2026-12-14)和[媒体预览](../features/assets.md#预览运行态与字段来源)。浏览器 HTMLMediaElement 的原生 `duration`、MediaInfo 原始字段、内部 `durationMs`、生成参数及独立资产接口 `mediaDetail.duration` 均保留。

`scripts/media-upload-smoke.mjs`、`scripts/chat-upload.browser.test.ts`、`scripts/entity-smoke.mjs`、`scripts/canvas-toolbar-smoke.mjs` 的上传夹具使用下划线请求／响应字段，媒体类别为 image/video/audio，双时长、resolution、fps 明确传值或 null；画布上传夹具返回 `result_data.nodes`。独立资产或 Entity 业务接口不随上传协议改名。组件与会话脚本使用各自的 Vite 缓存并关闭 HMR，避免验证服务互相影响；会话入口移除已删除的 PendingUploadsBar 引用。

当前节点模板 GET 返回 401，结构核对采用已有真实模板样例及用户提供的上传响应，未验证最新登录态接口。浏览器场景隔离业务接口与存储，不代表真实后端联调。

本轮验证：

- `node node_modules/vitest/vitest.mjs run src/api/mediaUpload.test.ts src/api/mediaUploadPayload.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts src/lib/assets/videoMetadata.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/nodeSizes.test.ts src/page/components/assets/MediaUploader.test.tsx src/page/canvaspage/chat/useChatReferences.test.tsx src/page/components/entity/entityService.test.ts src/page/canvaspage/nodes/taskNode/videoDuration.test.tsx src/page/assetpage/components/previewMedia.test.ts --reporter=dot`：13 文件、210 项通过，覆盖图片／视频／音频、公共组件、会话、Entity、画布导入及下游时长消费。新时长定向用例验证 12.5 秒、亚秒、0、null、缺失、长视频采样和旧字段禁止读取。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；三个修改的 `.mjs` 脚本 `node --check` 通过。
- `node scripts/media-upload-smoke.mjs` 退出 0，真实 PNG／WAV 完成 3 次申请、直传、查询；验证图片空时长和音频 2000 毫秒／2 秒。截图在 `artifacts/media-upload-smoke/`。
- 设置 `MEDIA_UPLOAD_BROWSER_CHECK=1` 后运行 `node node_modules/vitest/vitest.mjs run scripts/media-upload.browser.test.ts --reporter=dot`：1 项通过，真实 MP4 验证 1001 毫秒／1 秒、24／30／60 帧率、实际短边分辨率，以及 WASM 失败传 null 仍成功上传；查询毫秒映射和画布原始结果也通过。记录在 `artifacts/media-upload/verification.json`。该脚本同时检查已有生产包的 Worker/WASM；本轮没有重建生产包。
- 会话浏览器脚本实际执行，但旧模型夹具的 `Gemini Omni 1.1 Flash` 菜单项处于禁用状态，上传前点击超时；不能算通过，不为验证修改模型选择业务逻辑。会话上传由上述 Hook 定向测试覆盖。Entity 与完整画布浏览器脚本本轮只校验语法和上传夹具字段，未运行完整页面流程；未执行全量测试或真实后端上传。

新增与修改测试沿用项目 `*.test.ts(x)` 忽略规则，保留于工作区，未强制加入 Git。

## 上传响应双时长（2026-12-14）

依据用户提供的 `async_upload` 与 `upload_result` 两阶段真实图片响应，共用 `MediaUploadAssetFields` 移除旧 `duration`，声明可空的 `duration_milliseconds`、`duration_seconds`、`resolution`、`fps`。普通音视频的 `UploadedMedia.durationMs` 改读 `item.duration_milliseconds ?? receipt.media.durationMs`：服务端 0 原样保留，null／缺失时继续沿用已有本地预检值；本地也未知则保持 undefined，不读取旧 duration，也不从整数秒反算。resolution、fps 与秒时长只由 DTO 声明并随原始回执保留，不新增普通上传展示字段或转换。

申请回执仍只提供 asset_id/upload_url/content_type 用于直传；即使已有 result_data.nodes，也不提前落图。签名直传后继续查询最终结果，fail_reason、status、地址就绪判断、查询重试及占位原位替换保持原逻辑。画布原样交付 result_data，不把外层双时长或分辨率补进节点。最新图片样例的像素为 2048×2048、resolution 为 2048P，节点 size 为 320×208；两阶段节点身份不变，最终节点 http_url／thumbnail_url 从 null 变为可用地址。测试样例使用替代 ID 与 URL，不保存用户签名凭据。

当前节点模板 GET 返回 401，未取得最新登录态响应；结构核对采用上述用户提供的真实上传样例、`src/api/canvasConfig.ts` 和已有模板夹具，不修改节点适配、身份、状态或持久化字段。当前验证范围与响应字段表见下文；其他独立接口不因本次迁移而改名。

响应迁移验证：`node node_modules/vitest/vitest.mjs run src/api/mediaUpload.test.ts src/api/mediaUploadPayload.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts --reporter=dot`，6 文件、142 项通过；覆盖两阶段真实样例形态、新毫秒优先、0／null／缺失、本地预检未知、旧字段不读取、秒数不反算，以及画布回执与节点内容原样保留。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。

设置 `$env:MEDIA_UPLOAD_BROWSER_CHECK='1'` 后执行 `node node_modules/vitest/vitest.mjs run scripts/media-upload.browser.test.ts --reporter=dot`，1 项通过，随后移除环境变量。无头 Edge 实测本地 WASM 被阻断时申请元数据仍为 null，模拟查询响应的 duration_milliseconds=1001 正确映射为普通视频 durationMs=1001，上传继续完成；视频请求与画布原始结果回归通过。记录位于 `artifacts/media-upload/verification.json`。测试使用隔离业务／存储回执，未执行真实后端上传；脚本同时复验已有生产包内未改动的 Worker/WASM，本次未重新构建生产包。未修改 TSX 或依赖，测试文件按既有规则保留在工作区。

## 双时长与实际短边分辨率（2026-12-14）

上传申请 `files[]` 删除 `duration`，改传 `duration_milliseconds`、`duration_seconds` 并新增 `resolution`；批量时序见[多文件上传](#多文件上传)。公共 `mediaUploadService.ts` 在请求组装时统一处理，覆盖全部上传入口。两个时长字段分别从预检的原始 `durationMs` 计算 `Math.round(durationMs)` 和 `Math.round(durationMs / 1000)`，不将已取整毫秒再换算秒；12.5 秒发送 12500／13，0.4 秒发送 400／0，1499.6 毫秒发送 1500／1。原始 0 和舍入得到的 0 均保留；仅原始时长缺失时主动转为 null。内部时长限制继续使用原始精度，不以整数秒校验。

`resolution` 按[上传分辨率档位](#上传分辨率档位)生成，图片取长边，视频取短边。任一维度缺失时标签为 null，不影响另一维度或其他已知字段。音频 resolution 为 null，图片双时长为 null，非视频 fps 为 null。可选字段始终显式传值或 null，解析失败／超时继续上传；默认占位尺寸不能充当素材分辨率。

申请字段升级阶段仅修改申请 DTO 和请求组装，之后按用户提供的真实回执完成了上节所述响应迁移；内部 `durationMs`、返回 `result_data.nodes`、画布比例占位与持久化格式不变。请求计算规则不用于补齐节点结果。申请阶段模板 GET 因本机 TLS 凭据失败返回 HTTP 000，未取得当时在线响应；节点边界参考 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 及[三接口对照](../features/canvas-image-node-interface-comparison.md)，没有修改节点适配。

请求字段升级阶段验证（响应迁移前）：`node node_modules/vitest/vitest.mjs run src/api/mediaUpload.test.ts src/api/mediaUploadPayload.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts src/lib/assets/videoMetadata.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/nodeSizes.test.ts --reporter=dot`，8 文件、151 项通过。新增真实 Axios 序列化断言覆盖横竖屏、800P／1024P、无效或单边缺失、图片／音频适用条件、亚秒 0、1499.6 毫秒的独立舍入、旧请求字段缺席；当时尚未迁移响应时长字段，当前响应规则以上节为准。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。

浏览器验证：在 PowerShell 设置 `$env:MEDIA_UPLOAD_BROWSER_CHECK='1'` 与 `$env:UPLOAD_PLACEHOLDER_BROWSER_CHECK='1'` 后执行 `node node_modules/vitest/vitest.mjs run scripts/media-upload.browser.test.ts scripts/upload-placeholder.browser.test.ts --reporter=dot`，2 文件、2 项通过；结束后移除这两个环境变量。当时的真实 MP4 请求含 180P（现按最近档位发送 144P）、约 1001 毫秒／1 秒、取整 fps；阻断 WASM 后新字段为 null 且继续上传。当时横竖 PNG 请求含 900P、方图含 800P（当前分别发送 2K、1K），解码失败图片传 null，比例占位／布局／原位替换保持不变。记录分别在 `artifacts/media-upload/verification.json` 与 `artifacts/upload-placeholder/verification.json`；业务与存储请求使用模拟回执，无真实后端上传。视频脚本另复验已有生产包内未修改的 Worker/WASM；本次未重建生产包，上传字段验收运行当前开发源码。测试文件依现有忽略规则保留在工作区，无 TSX 或依赖改动。

## 可选元数据与视频解析（2026-12-14）

所有入口经同一公共预检和上传服务发送 `files[]`。`file_name` 为原 File 名称，`file_type` 为 `image / video / audio`；`size/width/height/duration_milliseconds/duration_seconds/resolution/fps` 在请求中始终存在，未取得或不适用时明确传 `null`，已取得的 0 正常保留。完整请求定义与示例见下文[请求与原始响应字段](#请求与原始响应字段)。浏览器 `PreparedMediaFile.fileType`、`UploadedMedia.fileType` 和重试回执仍是小写无点后缀；请求类别读取 `kind`，不混用两者。

图片和音频复用原生元素读取，视频使用固定版本 `mediainfo.js@0.3.9` 的 object 输出。视频默认轨道（`Default === 'Yes'`，否则首个视频轨道）提供 Width、Height、FrameRate；General.Duration 是文件总时长，单位秒，转为毫秒后参与时长限制比较。发送请求时分别对双单位时长和 fps 四舍五入，23.976、29.97、59.94 帧率分别发送 24、30、60。VFR 只取 FrameRate，不取最大值或模拟播放帧数；旋转视频保留轨道 Width/Height，不根据 Rotation 交换尺寸或改写节点。字段独立保留；某个字段缺失不丢弃其他已知值。

`videoMetadata.ts` 每次视频解析按需创建独立 Worker，[videoMetadata.worker.ts](../../src/lib/assets/videoMetadata.worker.ts) 通过 `File.slice().arrayBuffer()` 分片读取，只分析一个文件，正常结束调用 close。主线程在成功、失败、超时或取消时 terminate。Vite 通过 `MediaInfoModule.wasm?url` 产出带哈希的站内资源，适配 `/design/`。当前 locateFile 使用 Worker 为共享 Blob 创建的临时地址，具体时限与兜底见[视频预检与降级](#视频预检与降级2026-12-24)。相关能力与单位依据：[mediainfo.js 用法](https://mediainfo.js.org/docs/getting-started/usage/)、包内 `MediaInfoResult.d.ts`。

**可选元数据不阻断上传**：普通、画布、聊天场景均尝试读取；移除旧 `serverMetadata` 跳过分支。Worker/WASM 初始化失败、文件解析失败或超时，只留下缺失字段，继续申请和直传；图片／音频解码失败同样处理。未知字段不填 0、不生成失败条目、不要求用户确认，已读数值不额外过滤。主动取消仍传播 AbortError，清理资源并停止后续请求；上传申请、直传、查询失败仍属于上传错误。结果查询重试沿用原流程，重新预检但不再次申请或传输文件。

格式、MIME、数量、已知大小上限和零字节限制不变。配置时长限制时，仅在取得有效时长且确实越界时阻止整批上传；未知时长放行，不表示前端已验证时长符合限制。最终文件可接受性仍由服务端处理。本地数据描述上传申请及非持久化上传占位的展示比例、标题宽高与时长，不补齐接口结果或 `result_data.nodes`；画布返回节点仍原样交给所属适配层。

画布入口在 `onPrepared` 中复用本次预检的图片／视频宽高，先按比例确定占位外框，再统一排版和开始上传；宽高缺失时用默认 460×360，不增加预检或上传失败条件。本地宽高与换算秒时长只写入临时占位字段，供比例布局和标题展示，成功替换时丢弃，不写入正式节点结果或保存数据。字段与外框计算见[上传占位按素材比例预布局](../features/canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。

本轮按 `src/api/canvasConfig.ts`、[节点模板核对依据](../features/canvas-config.md#画布节点结构核对依据)及[三接口对照](../features/canvas-image-node-interface-comparison.md)检查 image/video/audio 共享节点边界，未改节点字段、身份、状态、尺寸、结果或保存结构。当前模板 GET 初次因代理失败返回 HTTP 000，重试返回 401，未取得当前登录态响应；既有真实样例用于回归，不代表线上协议已验收。

验证：`node node_modules/vitest/vitest.mjs run src/lib/assets/videoMetadata.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts src/api/mediaUpload.test.ts src/api/mediaUploadPayload.test.ts src/page/components/assets/MediaUploader.test.tsx src/page/canvaspage/import/canvasMediaImport.test.ts src/page/mainpage/useHomeChatComposer.test.tsx src/page/components/entity/EntityEditorDialog.recrop.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx --reporter=dot`，11 文件、174 项通过。覆盖字段独立缺失、三类媒体读取失败、音频超时、Worker 超时／取消／并发隔离、已知大小／时长限制、回执重试、接口序列化及页面入口回归。

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `node node_modules/vite/bin/vite.js build --mode production` 均退出 0。生产构建输出约 2.64 MB 的独立 WASM；库内未使用的默认 WASM URL 产生构建提示，实际 locateFile 已指向 Vite 产物并通过浏览器验证；原有大分包提示仍存在。本次 16 个修改／新增文件 UTF-8、115 个本地文档链接、本轮新增锚点与 git diff --check 检查通过；锁文件未升级或移除已有依赖。未修改 TSX 页面，没有新增界面职责或组件拆分。

真实浏览器验证：先完成上述生产构建，在 PowerShell 设置 `$env:MEDIA_UPLOAD_BROWSER_CHECK='1'` 后执行 `node node_modules/vitest/vitest.mjs run scripts/media-upload.browser.test.ts --reporter=dot`，1 项通过，结束后 `Remove-Item Env:MEDIA_UPLOAD_BROWSER_CHECK`。脚本需要本机 Edge、Python 的 imageio_ffmpeg（本次已安装；脚本不会安装依赖），用其 FFmpeg 生成本地 MP4 测试文件。真实 23.976/29.97/59.94 视频请求分别传 24/30/60、1001 毫秒；阻断 WASM 后仍完成申请／直传／查询且当时的可选媒体元数据均为 null；当前请求双时长字段见上文。生产预览验证普通、旋转及 VFR 视频，三个 WASM 请求均在 `/design/assets/` 返回 200。夹具和请求记录写入 `artifacts/media-upload/verification.json`。业务接口与存储请求均隔离，无真实后端上传；测试文件沿用 `*.test.ts(x)` 忽略规则，未自动纳入 Git。

## 下划线协议迁移（2026-12-03）

公共上传 API 的请求和回执改用 snake_case：is_canva/source_system、files[].file_name/file_type、asset_id/upload_url/content_type、asset_ids、fail_reason/result_data。撤回新增的 status=1 门槛，沿用既有失败原因与结果／地址存在判断；画布取 result_data.nodes。UploadedMedia 与重试 receipt 是浏览器展示状态，仍保留各自字段，不能用它们补造画布节点。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](../features/canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 上传运行态精简（2026-11-30）

终态入口 `commitUploadHosted` 与 `failUpload` 保留原有参数，去除句柄 ID 两端空白并跳过空值后，复用 [setUploadStatus](../../src/stores/uploadRuntimeStore.ts) 写入 `hosted` 或 `failed`。已释放的句柄不会重新创建，状态切换不重建节点归属索引，最终释放仍由 `finishUpload` 完成。

公共上传链路只向 `uploadRuntimeStore` 登记客户端 id、阶段与节点归属，不再复制文件名、项目、地址、时间或错误。删除没有读取方的 `feedbackSource` 参数及首页／画布聊天传参；成功结果和失败信息仍通过 `MediaUploadOutcome` 返回，逐项取消、并行批次、重试与 finally 清理保持原时序。完整句柄字段见[资源与上传](resources.md#上传句柄字段)。本次不改变申请、签名上传或查询接口的正文及响应边界。

本文说明唯一现行上传协议、场景校验、可复用组件与函数。以本次上传接口文档为准：公共服务从 data.items[] 顶层取媒体展示字段；画布场景另外保留 resultData 原始图，由画布入口检查节点结构。文件传输和失败回执由同一服务处理，接口异常不将本地 File／Blob/data 补成成功资源。聊天允许在独立附件展示层预览本地文件，仍禁止将它作为上传结果提交或落图。

## 分层与源码

| 入口 | 职责 |
| --- | --- |
| [mediaUpload.ts](../../src/api/mediaUpload.ts) | 两个 POST、原始 DTO、固定 MUSE 来源；result_data 仅声明 unknown |
| [mediaValidation.ts](../../src/lib/assets/mediaValidation.ts) | 格式、数量、大小、已知时长的整批预检与非阻断元数据读取 |
| [videoMetadata.ts](../../src/lib/assets/videoMetadata.ts) / [videoMetadata.worker.ts](../../src/lib/assets/videoMetadata.worker.ts) | 视频分片解析、轨道选择、超时、取消及 Worker/WASM 生命周期 |
| [mediaUploadPolicies.ts](../../src/lib/assets/mediaUploadPolicies.ts) | 各场景共用图片 30M／视频 50M／音频 30M 的单文件限额，数量按场景声明 |
| [mediaUploadService.ts](../../src/lib/assets/mediaUploadService.ts) | 批量申请、限并发签名直传、按资产 ID 查询及映射、超时、取消与回执重试 |
| [canvasMediaImport.ts](../../src/page/canvaspage/import/canvasMediaImport.ts) | 拖入文件或帧图、粘贴图片、文件选择器和节点参考上传均在预检后整批放置占位，立即[查看全部](../features/canvas-node-placement.md#异步与镜头)。逐项上传完成只替换占位，不重复聚焦 |
| [useMediaUpload.ts](../../src/storeHooks/useMediaUpload.ts) | 受控列表、在途名额、场景与身份隔离 |
| [MediaUploader.tsx](../../src/page/components/assets/MediaUploader.tsx) / [MediaUploadList.tsx](../../src/page/components/assets/MediaUploadList.tsx) | 单个／批量入口、错误汇总、大图弹窗和单项删除 |

## 场景 isCanva

`is_canva` 是申请 JSON 根级参数。接口允许省略；公共组件和函数默认明确发送 false，可在 context 配置 true。false 不被上下文过滤器丢弃，也不根据 canvas_id、ownerNodeId 或页面路径推断场景。Hook 将场景加入作用域，切换时取消旧任务并忽略迟到回写。

| 入口 | is_canva | 行为 |
| --- | --- | --- |
| 画布工具栏选择、文件拖入、图片粘贴、本地帧导入 | true | canvasMediaImport 统一设置；预检后创建空占位节点，成功从 `result_data.nodes` 回写画布结构，顶层字段只供上传运行态 |
| 首页与画布 Chat 本地附件 | true | useHomeChatComposer 和 useChatUploads 暂存每项完整回执及 `result_data.nodes`，发送时复用节点 |
| Entity 主图与参考图 | false | 主图单选，参考图支持多选，按原选择顺序将顶层媒体映射为主体保存字段 |
| 模板封面 | false | 只取托管媒体地址 |
| 姿态／局部引导图与参考板 | false | 作为编辑任务输入使用托管资源 |
| 拼图导出 | false | 使用上传返回的业务素材 ID 取得规范结果，更新目标节点 |
| 视频剪辑导出 | false | 以 `assetId` 调用 `/asset/v1/nodes/convert`，画布接收返回的视频节点 |
| 画布尺寸编辑导出 | true | 使用 `result_data.nodes` 中的新节点或对应镜头结果 |
| 公共上传组件／函数 | 默认 false，调用方可显式 true | 可跨页面复用 |

画布整批预检失败时不建节点；通过后节点无本地媒体地址。失败只写运行态错误和原因，结束等待状态，不查询资产列表猜测结果。成功结果按 `result_data.nodes` 投影，服务端节点 ID、状态、结果替换当前画布占位节点；占位位置仅用于展示落点。`is_canva=true` 是否具有服务端落图副作用仍需联调。

## 场景规则

`MediaUploadPolicy` 是浏览器配置，不是业务接口或持久化协议。

| 字段 | 类型、条件 | 默认值与约束 |
| --- | --- | --- |
| `mode` | 必填 `'single' \| 'multiple'` | 无默认；single 的有效总量为 1，已有项须先移除，不隐式替换 |
| `maxCount` | 可选 `number` | 正整数；multiple 省略时不增加前端数量上限；single 若提供只能为 1 |
| `rules` | 必填对象 | 至少启用一种媒体类型 |
| `rules.image` | 可选 `MediaFileRule` | 缺失表示不允许图片 |
| `rules.audio/video` | 可选 `TimedMediaRule` | 缺失表示不允许对应类型 |
| `formats` | 已启用类型必填 `MediaFormat[]` | 非空；每项同时声明同一种格式的后缀和 MIME 别名 |
| `formats[].extensions` | 必填 `readonly string[]` | 非空，小写、不带点，只含字母数字 |
| `formats[].mimeTypes` | 必填 `readonly string[]` | 非空、明确的小写 MIME，前缀匹配 image/audio/video，不支持通配符 |
| `maxSizeBytes` | 可选 `number` | 正整数字节；缺失不增加前端大小上限 |
| `minDurationMs/maxDurationMs` | 音视频规则可选 `number` | 有限非负毫秒数；下限不能超过上限；缺失不检查对应上下限 |

大小和时长等于边界时允许；超限提示按类型显示“图片大小不能超过 30M”“视频大小不能超过 50M”“音频大小不能超过 30M”，整批任一文件不合格时不发送上传申请或文件传输请求；时长用浏览器读取的实际浮点毫秒比较，发送接口时才四舍五入为整数。零字节文件始终拒绝。`accept` 由同一规则生成，仅是选择器提示，拖拽、粘贴和函数入口同样预检。

当前所有业务上传入口共用 `MEDIA_UPLOAD_MAX_SIZE_BYTES`：图片 30M（31,457,280 字节）、视频 50M（52,428,800 字节）、音频 30M（31,457,280 字节）。界面中的 `1M = 1024 × 1024 字节`，即 MiB；限制针对每个文件，不累加整批大小。公共校验仍通过 `policy` 接收规则，所有现有业务配置都显式引用共享限额；新增入口须复用对应场景规则。数量与时长仍按场景声明：

| 配置 | 模式与格式 | 明确限制 |
| --- | --- | --- |
| `IMAGE_UPLOAD_POLICY` | 单图；jpg/jpeg/png/webp | 每图 30M，单个 |
| `CANVAS_IMAGE_UPLOAD_POLICY` | 批量图片子规则，由画布媒体组合配置复用 | 每图 30M |
| `CANVAS_MEDIA_UPLOAD_POLICY` | 批量；图片、音频、视频 | 每图 30M、每段视频 50M、每段音频 30M；不设置时长上限 |
| `CHAT_MEDIA_UPLOAD_POLICY` | 批量；图片、音频、视频 | 每图 30M、每段视频 50M、每段音频 30M；不设置数量／时长上限 |
| `ENTITY_IMAGE_UPLOAD_POLICY` | 单图；jpg/jpeg/png/webp | 每图 30M |
| `ENTITY_REFERENCE_UPLOAD_POLICY` | 批量；jpg/jpeg/png/webp | 参考图总数 10，每图 30M；已存在参考图占名额 |
| `VIDEO_CLIP_UPLOAD_POLICY` | 单个 MP4 | 每段视频 50M；不设置时长上限 |

音频目录支持 mp3/wav，视频目录支持 mp4；扩展名与 MIME 的具体对应只在配置源码维护。格式目录表示浏览器允许尝试读取，不保证所有容器编码可解码或后端支持，真实资源仍需联调。

后缀与 MIME 必须属于同一条格式规则。MIME 缺失或为 `application/octet-stream` 时，允许按后缀识别并尝试读取元数据；不能读取时仍上传，可选字段传 null。不能据此保证文件有效或服务端支持全部编码，服务端仍需实际文件校验。

`mediaValidation.ts` 导出同步 `identifyMedia(file, policy)`，供展示前格式拦截与 `validateMediaBatch` 共用同一套规则：支持时返回 `{ kind, fileType, rule }`，不支持时返回 `null`；不解码、不创建对象 URL、不发请求，不能替代完整预检。聊天 `useChatUploads` 在创建素材条前调用它，WebM 等未支持格式或媒体 MIME 不匹配仅 toast 提示并拒绝本批，不显示失败条目。合法格式仍由 `uploadMediaFiles` 校验大小和已知时长；元数据不可读取时不阻断上传；真实上传失败保留逐项状态，失败原因由素材条感叹号提示展示，首页不提供原条目重传。文档分类沿用聊天原规则。此调整不改变其他上传入口、请求或持久化格式，具体交互见[聊天附件](../features/chat.md#聊天附件)。

## 全入口大小统一（2026-12-08）

覆盖画布选择／拖入／粘贴／本地帧、节点参考素材上传、首页与画布聊天、Entity 主图及参考图、模板封面、参考板、图片编辑导出与视频剪辑导出。各入口继续使用现有公共预检；Entity 裁剪前和导出上传前均按 30M 校验。Entity 主图提示直接读取共享限额，避免文案与规则分离。单个／批量模式、参考图数量、支持格式和时长规则保持原有行为。

本次仅调整浏览器上传规则与错误提示，不修改申请或回执字段、节点结构及持久化协议。核对依据为 `src/api/canvasConfig.ts`、[节点结构核对依据](../features/canvas-config.md#画布节点结构核对依据)及[三接口字段对照](../features/canvas-image-node-interface-comparison.md)的已有样例。当前模板 GET 请求被本机代理 `127.0.0.1` 拒绝，HTTP 状态为 `000`；未取得当前响应，也未以真实文件验证后端／存储限额。大小校验发生在上传前，不读取或补造节点字段。

定向验证入口：`node node_modules/vitest/vitest.mjs run src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts`。大小回归覆盖 7 个场景配置、11 个媒体规则组合的上限前 1 字节／等于上限／超过 1 字节，分别走浏览器和服务端元数据模式；另覆盖三类媒体超限时整批零上传请求。测试用 `File.size` 与 DOM 解码桩验证前端边界，不代表真实大文件、浏览器编码或后端上传验收。

本次实际执行上述三份测试，以及 `src/api/mediaUpload.test.ts`、`src/api/mediaUploadPayload.test.ts`、`src/page/components/assets/MediaUploader.test.tsx`、`src/page/canvaspage/import/canvasMediaImport.test.ts`、`src/page/mainpage/useHomeChatComposer.test.tsx`，共 8 个文件、128 项全部通过。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check`、本次文件 UTF-8 与相关文档链接／锚点检查通过。测试文件沿用现有 `.gitignore`，本地可执行但未自动纳入版本控制。本次未运行生产构建、浏览器页面回归或真实服务上传；Entity 主图组件仅更新现有提示的数据来源，没有新增可拆分的界面职责。

## 文件选择器与规则一致（2026-12-08）

Entity 主图、Entity 参考图与画布聊天的原生文件选择器统一调用 `getMediaUploadAccept`，分别传入 `ENTITY_IMAGE_UPLOAD_POLICY`、`ENTITY_REFERENCE_UPLOAD_POLICY`、`CHAT_MEDIA_UPLOAD_POLICY`。扩展名与 MIME 来自同一公共格式目录：Entity 仅图片，聊天允许图片／视频／音频；移除 Entity 原有的 GIF 提示，以及聊天原有的媒体通配符和 TXT／Markdown 提示。`accept` 只过滤选择器，不替代上传前的格式、MIME、大小校验；拖入文件、选择器中切换“所有文件”和函数调用仍经过原有预检。

本次仅调整三个 `input.accept` 的来源及相关导入、中文函数注释，不修改节点结构、上传请求或校验规则。已检查两个超过 300 行的组件：本次仅替换既有输入属性，没有新增独立展示、状态或事件职责，因此不额外拆分。Entity 裁剪回归的媒体校验 mock 改为保留真实格式生成函数，仅替代解码预检。

验证：`node node_modules/vitest/vitest.mjs run src/lib/assets/mediaUpload.test.ts src/page/components/entity/EntityEditorDialog.recrop.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx --reporter=dot`，3 文件、80 项全部通过；`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。额外以 TypeScript AST 核对三个真实文件输入绑定的场景规则，并执行公共函数核对完整扩展名／MIME 列表，结果通过；`git diff --check`、本次文档 UTF-8 与链接检查通过。测试沿用现有忽略规则；未运行生产构建、系统文件选择弹窗或真实服务上传。

## 组件使用

以下是**浏览器组件示例**；大小引用全入口统一限额，数量、格式和时长仅为场景演示。实际场景优先复用已有规则。

```tsx
import { useState } from 'react'
import { MediaUploader } from '@/page/components/assets/MediaUploader'
import type { MediaUploadPolicy } from '@/lib/assets/mediaValidation'
import { MEDIA_UPLOAD_MAX_SIZE_BYTES } from '@/lib/assets/mediaUploadPolicies'
import type { UploadedMedia } from '@/lib/assets/mediaUploadService'

const policy: MediaUploadPolicy = {
  mode: 'multiple',
  maxCount: 6,
  rules: {
    image: {
      formats: [{ extensions: ['jpg', 'jpeg'], mimeTypes: ['image/jpeg'] },
        { extensions: ['png'], mimeTypes: ['image/png'] }],
      maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.image,
    },
    audio: {
      formats: [{ extensions: ['mp3'], mimeTypes: ['audio/mpeg'] }],
      maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.audio,
      maxDurationMs: 60_000,
    },
    video: {
      formats: [{ extensions: ['mp4'], mimeTypes: ['video/mp4'] }],
      maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.video,
      maxDurationMs: 30_000,
    },
  },
}

// 父组件保存成功值；上传组件不会创建节点、保存画布或删除资产。
export function ExampleUpload() {
  const [media, setMedia] = useState<UploadedMedia[]>([])
  return <MediaUploader value={media} onChange={setMedia} policy={policy}
    context={{ project_id: 'project-demo', canvas_id: 'canvas-demo', is_canva: false }} />
}
```

| Props | 类型、条件 | 行为 |
| --- | --- | --- |
| `value` | 必填 `UploadedMedia[]` | 成功列表；父级负责保存和在业务作用域变化时重置 |
| `onChange` | 必填 `Dispatch<SetStateAction<UploadedMedia[]>>` | 接收函数更新器，可直接传 React 的 setter；其他表单库需适配函数更新，不能当普通数组回调使用 |
| `policy` | 必填 `MediaUploadPolicy` | 见规则表；预检期间变化会阻止该批传输 |
| `context` | 可选 `MediaUploadContext` | is_canva 场景（默认 false）、项目、画布、会话与名称，见接口字段表；不在异步结束时重取当前画布 |
| `disabled` | 可选 `boolean` | 缺省按 false；禁止添加、移除和重试，已成功图片仍可查看 |
| `label` | 可选 `string` | 默认“上传媒体” |
| `className` | 可选 `string` | 组件外层布局类 |
| `resultPolicy` | 可选查询策略 | 单文件默认 `{ mode: 'once' }`，多文件默认 `{ mode: 'poll' }`。轮询可配置 `intervalMs` 和 `timeoutMs`，均为有限正数，单位毫秒，默认 1000 和 60000 |
| `requestTimeoutMs` | 可选 `number` | 默认 30000，有限正数；用于每次申请、传输和查询 |

图片用缩略图展示、用原图打开 `DialogPanel`；支持 Escape、关闭和返回原缩略图焦点，不提供缩放、拖动或裁剪。删除只从当前列表移除对应 `id`，不调用服务端 DELETE、不删除节点；没有全选、批量删除和全部删除。此公共组件正在上传的项不开放删除，失败项提供单项重试与移除。聊天使用专用素材标签栏，鼠标悬停时通过 `PreviewCard` 展示媒体，点击素材无弹窗；上传中可以逐项取消，失败项只允许删除且不提供重试。两者的展示交互不混用，详见[聊天附件](../features/chat.md#聊天附件)。

## 函数使用与返回值

```ts
import { uploadMediaFile, uploadMediaFiles, MediaBatchValidationError } from '@/lib/assets/mediaUploadService'
import { validateMediaBatch } from '@/lib/assets/mediaValidation'

// 以下是三个独立入口示例；上传函数本身会校验，不要求先手动预检或重复上传。
// 只做整批预检，无上传请求；结果为 { ok: true, files } 或 { ok: false, errors }。
const check = await validateMediaBatch(files, { policy, occupiedCount: 2, signal })

// 单文件失败抛错；整批预检失败抛出带 issues 的 MediaBatchValidationError。
const image = await uploadMediaFile(file, { policy, context, signal })

// 整批预检通过后一次申请、限并发直传并合并查询，按原顺序返回每项结果。
const outcomes = await uploadMediaFiles(files, {
  policy, context, signal,
  occupiedCount: () => currentOccupiedCount,
})
```

`uploadMediaFile` 内部共用 `uploadMediaFiles`，不提供绕过预检的公共传输入口。空批次返回空结果。单文件函数同样使用传入场景的总量规则。

| 函数选项 | 类型 / 默认 | 约束 |
| --- | --- | --- |
| `policy/context/signal/resultPolicy/requestTimeoutMs` | 场景规则、上下文、可选 AbortSignal 与查询参数 | 与组件同义；规则与操作超时配置在请求前校验 |
| `occupiedCount` | 可选数字或 `() => number`，默认 0 | 当前区域成功和在途项的总量；必须非负整数；预检前后各读一次 |
| `ownerNodeId` | 可选 `string` | 仅用于前端上传句柄，不发送给接口 |
| `onPrepared` | 可选回调，参数 `PreparedMediaFile[]` | 全批通过、名额复核和句柄登记后同步调用，早于首个上传请求 |
| `getItemSignal` | 可选 `(file: PreparedMediaFile) => AbortSignal \| undefined`，默认无单项信号 | 在 onPrepared 后、上传申请前读取，与整批 `signal` 合并；任一取消即中止当前项，单项取消不影响其他文件；预检仍受整批信号控制 |
| `onItemComplete` | 可选回调，参数 `MediaUploadOutcome` | 每项取得终态后调用；回调错误向调用方传播，不自动重传文件 |
| `resume` | 仅批量函数可选 `MediaUploadReceipt` | 只允许一个匹配文件，重新预检和占名额后仅查询原 assetId；不重新申请或传输 |

独立函数无法得知调用方列表的数量或防止外部并发写入：调用方需要传入最新 `occupiedCount` 并协调添加；组件已实现预检互斥和同步名额登记。

## 业务结果 UploadedMedia

这是前端业务结果，不是接口 DTO 或完整画布图：

| 字段 | 类型／条件 | 来源 |
| --- | --- | --- |
| id | string，必填 | 客户端条目 UUID |
| assetId | string，必填 | 申请回执，并按该 ID 匹配查询项 |
| kind | image/audio/video，必填 | 场景预检分类 |
| fileName/fileType/sizeBytes | string/string/number，必填 | 原 File 的名称、小写无点后缀与字节数，不被响应 MIME 或 null size 覆盖 |
| contentType | string，必填 | 申请返回值，签名传输使用 |
| url | string，必填 | item.http_url，仅判断是否存在，不校验类型／URL 有效性 |
| thumbnailUrl/storageUrl | string 或 null，必填 | item.thumbnail_http_url / item.url，缺失为 null；存储地址不作展示地址 |

Chat 本地附件继续使用 `url` 作预览与节点展示，`useChatUploads` 保留当前结果的 `storageUrl`。首页与画布会话按素材已有标记[展示审核图标](../features/chat.md#人脸审核图标)，不使用这些地址发起审核。
| width/height | 图片／视频可用；音频省略 | 顶层宽高，缺失保留同文件预检值，不取图或节点尺寸 |
| durationMs | 音视频可用；图片省略 | 顶层 duration_milliseconds，0 保留，null／缺失保留本文件预检毫秒值；不读旧 duration 或反算 duration_seconds |

公共服务将画布回执的对象型 `result_data` 保存为 `canvasGraph`，整项保存为 `uploadResult`，由画布与会话入口解析节点。查询不根据 `status` 枚举分支。`fail_reason` 非空时该项失败。普通托管缺少 `http_url` 或画布缺少对象型 `result_data` 时，按查询策略等待或返回带回执的失败结果。不从图结构、存储地址、上传签名地址或本地文件补成成功结果。

MediaUploadOutcome 成功为 `{ id, ok: true, media }`；失败为 `{ id, ok: false, error, canceled, receipt? }`。有 receipt 表示文件传输已确认，可只重新查询结果，不重新申请／传输。同一回执不允许并发重试。申请或直传未获得成功确认则没有完成回执，手动重试重新申请，不假定存储端幂等。

## 请求与原始响应字段

| 方法 | 路径 | 正文 |
| --- | --- | --- |
| POST | /imagestudio/imgapi/v1/image/async_upload | 根级上下文及同批文件描述数组 files |
| POST | /imagestudio/imgapi/v1/image/upload_result | `{ "asset_ids": ["asset-a", "asset-b"] }`，必填 string[]，无默认值。仅包含已完成直传且仍需查询的资产 ID，空列表不发请求 |

两个业务接口使用 requestEnvelope、空 baseURL，复用 Bearer／401 恢复；菜单头按本次要求保持当前页面 pathname，不使用文档示例中的固定菜单头。复用已有 /imagestudio/ 代理。签名传输独立 fetch，PUT 原始 File、使用返回 content_type，credentials=omit，不附加业务 Token／菜单头，不使用 FormData。

| 申请字段 | 类型、条件、约束 |
| --- | --- |
| source_system | 必填字面量 MUSE，由接口层固定补入，调用方不传、不覆盖 |
| is_canva | 接口可选 boolean；前端服务明确发送配置值，默认 false |
| session_id/project_id/canvas_id/canvas_name | 可选 string；空白字符串不发送，无默认值 |
| files | 必填 MediaUploadFileInput[]，无默认值。按选择顺序发送同批待申请文件，单选时长度为 1，数量按场景限制 |
| files[].file_name | 必填 string；实际 File.name，包含后缀，无默认值 |
| files[].file_type | 必填 string；枚举 image/video/audio，来自预检 kind，无默认值，不发送后缀或 MIME |
| files[].size | 服务端可选 integer/null，默认 null；前端明确发送 File.size（byte），缺失时 null；既有零字节文件预检仍拒绝 |
| files[].width/height | 服务端可选 integer/null，默认 null；图片／视频分别发送已取得的像素尺寸并沿用四舍五入，保留 0；缺失或音频为 null |
| files[].duration_milliseconds | 服务端可选 integer/null，默认 null；音视频原始时长按毫秒四舍五入，缺失或图片为 null；原始 0 及舍入得到的 0 均保留 |
| files[].duration_seconds | 服务端可选 integer/null，默认 null；音视频原始时长按秒四舍五入，不从已取整毫秒计算；缺失或图片为 null，原始 0 及亚秒舍入的 0 均保留 |
| files[].resolution | 服务端可选 string/null，默认 null，最长 64 字符；图片按长边取 1K、2K、4K 或 8K，视频按短边取 P 档，均按[最近档位](#上传分辨率档位)计算。短边为 0 时保留 0P，音频或任一宽高缺失为 null |
| files[].fps | 服务端可选 integer/null，默认 null；视频 FrameRate 四舍五入，保留 0，缺失或图片／音频为 null；不得默认填 30 |

下例是完整上传申请正文，字段均为 HTTP 下划线协议；不是运行态或画布持久化格式。前端 DTO 将七个非必填元数据声明为必传的可空字段（resolution 为 `string | null`，其余为 `number | null`），表示本客户端始终显式发值或 null，不代表服务端将它们设为必填。旧 duration 已从上传请求及两个上传响应 DTO 中移除；普通音视频时长读取 duration_milliseconds。

```json
{"is_canva":false,"files":[{"file_name":"clip.mp4","file_type":"video","size":1181148,"width":1920,"height":800,"duration_milliseconds":12500,"duration_seconds":13,"resolution":"720P","fps":30}],"source_system":"MUSE"}
```

## upload_result 顶层媒体响应

async_upload 与 upload_result 共用下表媒体字段，均不再声明或读取旧 duration。两接口原始正文为 `{ code: number, message?: string, data?: { items?: [...] } | null }`。公共层处理 HTTP 和业务码错误。单文件取首项，多文件按申请数组位置一一对应并核对数量。每项沿用 asset_id/upload_url/content_type 存在性检查。查询按 asset_id 匹配，不依赖返回顺序。

| items 单项字段 | 类型与消费方式 |
| --- | --- |
| asset_id | string，申请必需，查询按回执匹配 |
| upload_url/content_type | 申请单项必需 string，签名直传所需 |
| url/http_url/thumbnail_url/thumbnail_http_url | string 或 null；展示用 http_url、缩略图用 thumbnail_http_url、存储用 url；thumbnail_url 本轮仅保留 DTO，不新增业务字段 |
| width/height | number 或 null，媒体像素尺寸 |
| duration_milliseconds | 可选 number/null，单位毫秒，默认 null；普通音视频映射为 durationMs，0 原样保留，null／缺失沿用本地预检值 |
| duration_seconds | 可选 number/null，单位秒，默认 null；原样保留，不用于补算毫秒时长 |
| resolution | 可选 string/null，默认 null，最长 64 字符；例如 2048P，原样保留，不以本地宽高改写响应 |
| fps | 可选 number/null，单位帧／秒，默认 null；原样保留，不对响应再次取整或补默认值 |
| file_name/file_type | 可选 string；按原响应保留，浏览器文件描述仍使用原 File，不将响应类型回填请求类别 |
| size | 可选 number/null；不覆盖浏览器记录的原 File.size |
| status/fail_reason | 查询字段 number / string 或 null；status 不处理，fail_reason 有值报错 |
| result_data | unknown，可为 null；公共服务原样保留；is_canva=true 的画布与会话入口检查 nodes 后投影 |

非画布申请回执示例，最终地址尚未就绪；画布场景的 result_data.nodes 保留服务端返回的节点结构：

```json
{"code":200,"message":"请求成功","data":{"items":[{"asset_id":"asset-a","upload_url":"https://storage.example.test/signed-upload","content_type":"image/png","url":"gs://bucket/image.png","http_url":null,"thumbnail_url":null,"thumbnail_http_url":null,"file_name":"image.png","file_type":"image","width":2048,"height":2048,"size":5514790,"duration_milliseconds":null,"duration_seconds":null,"resolution":"2048P","fps":null,"result_data":null}]}}
```

非画布查询成功示例；画布请求 true 时仍只从最终 result_data.nodes 消费节点内容，不以外层媒体字段补齐：

```json
{"code":200,"message":"请求成功","data":{"items":[{"asset_id":"asset-a","status":1,"fail_reason":null,"url":"gs://bucket/image.png","http_url":"https://example.com/image.png","thumbnail_url":"gs://bucket/preview.png","thumbnail_http_url":"https://example.com/preview.png","file_name":"image.png","file_type":"image","width":2048,"height":2048,"size":5514790,"duration_milliseconds":null,"duration_seconds":null,"resolution":"2048P","fps":null,"result_data":null}]}}
```

## 生命周期与数量

数量按当前上传区域的成功项和全部在途项的客户端 id 并集计算，包括排队、申请、传输和结果获取。失败项不占名额，重试前重新校验名额和文件。预检期间入口互斥；全批通过后先同步登记全部排队项，再允许下一批添加。不能边校验边上传，超限不截取文件。

共享句柄状态为 `intent-created/queued/uploading/processing/hosted/failed/canceled`，`processing` 仍是 pending，影响页面离开保护和节点所属上传查询。服务通过 `registerUploadIntent` 登记、`setUploadStatus` 显式设置阶段，移除旧动作和文件／元数据去重键。每项终态立即释放自己的句柄，批次异常只清理尚由它持有的项，避免旧批次清掉同一条目的新重试；所有终态及异常退出均清理句柄。

Hook 只保留本区域的 File、校验错误和逐项回执，上传阶段从原 Store 读取。成功回执在父组件接收前临时参与占位，确认后释放 File。规则变化、卸载、项目／画布／会话或用户／租户／会话版本变化阻止迟到回写；Token 正常刷新不改变作用域。

图片／音频读取使用对象 URL 和原生 Image/audio，默认每文件 10 秒超时。视频按[独立阶段计时](#视频预检与降级2026-12-24)。取消、失败和成功都清理各自资源。图片 load、音频 loadedmetadata／durationchange 事件到达时直接读取原生数值，包括 0，无事件超时或解码失败按缺失处理，最终请求发送 null，不阻断上传。单文件查询默认 once，多文件默认 poll。poll 默认间隔 1000ms、总时限 60000ms，每次请求不超过 requestTimeoutMs 或剩余时限。无重叠查询，不自动重试 POST 或存储写入；两个上传业务接口均为 POST，网络失败不自动重发，规则见[请求说明](requests.md)。

当前组件不显示虚构百分比，也不提供在途项删除；卸载和作用域变化会取消本组件请求。客户端取消不表示服务端资产已删除。上传后部分失败保留成功项，不执行远程回滚。

## 验证

### 批量上传验证

- 运行本文[视频解析章节](#可选元数据与视频解析2026-12-14)列出的 11 个定向 Vitest 文件，279 项通过。覆盖混合媒体、同名文件、最多 4 个并发 PUT、分轮乱序回执、超时、取消、部分失败、回调异常、单文件与回执重试。接口层使用实际 Axios 序列化并隔离网络。
- `node scripts/media-upload-smoke.mjs` 在本机 Edge 中混选 PNG 和 WAV 后再单选 PNG。首次加载遇到 Vite 缓存重建超时，复跑通过。混选产生 1 次申请、2 次 PUT 和 1 次查询，单选各 1 次。
- 生产构建输出到 `artifacts/media-upload-preview`。隔离预览运行 `scripts/canvas-toolbar-smoke.mjs --reference-cycle`，验证一次申请两张图、两次 PUT 和一次合并查询。等待检查临时连线后才逆序交付两个节点，检查原图和新增引用序号、保存、刷新及逐条断线。专项按当前静态参考卡、节点边缘连线和隐藏的禁用端口校验，不依赖旧版缩略图悬停浮层。
- 生产源码及本次涉及的测试通过定向类型检查。全仓类型检查在修改前后均有聊天测试夹具 `muse-chat-20261217.json` 缺失及其相关参数类型错误。未运行全仓测试，未向真实存储上传文件。当前节点模板匿名请求返回 401，核对范围见[画布上传](../features/canvas-resource-flow.md#同批文件上传与占位替换)。

[服务与预检测试](../../src/lib/assets/mediaUpload.test.ts)、[异常边界](../../src/lib/assets/mediaUploadFailure.test.ts)、[迁移检查](../../src/lib/assets/mediaUploadMigration.test.ts)、[接口测试](../../src/api/mediaUpload.test.ts)、[组件测试](../../src/page/components/assets/MediaUploader.test.tsx)、[画布测试](../../src/page/canvaspage/import/canvasMediaImport.test.ts)覆盖顶层取值、显式 true/false、画布结果节点投影、仅嵌套地址失败、预检、数量、取消、回执与预览删除。

[组件浏览器脚本](../../scripts/media-upload-smoke.mjs)独占本机 Vite（默认 8896，可配置 MEDIA_UPLOAD_SMOKE_PORT），同时覆盖画布 true 和非画布 false；[画布脚本](../../scripts/canvas-toolbar-smoke.mjs)验证 true 与申请失败无本地结果；[Entity 脚本](../../scripts/entity-smoke.mjs)验证 false 与顶层结果。均使用独立 Edge、隔离网络，不操作真实资产。执行要求见[开发与验证](../../.cursor/docs/testing-validation.md)。

### 早期单文件协议检查

12 个定向文件、112 项通过，包含场景切换后迟到结果隔离；生产构建通过，保留既有大分包提示；类型检查仍只有原有 useChatConflictRun.test.tsx:21 错误。组件、画布和 Entity 三个隔离浏览器脚本均退出 0，确认 true/false 请求和顶层媒体消费、预览删除及失败无本地结果。本轮不重复运行全量单测。签名 PUT、存储 CORS、结果就绪时机、资产服务关联及 isCanva 服务端副作用仍需真实后端联调。

首次组件浏览器检查遇到 Vite 依赖重新预构建及服务清理未完成退出；依赖缓存完成后串行复跑通过，最终夹具修改后再次通过。三个脚本语法、修改文件 UTF-8、本地链接和 git diff --check 已检查；本轮创建的浏览器与预览服务均已关闭。

## async_upload 的唯一请求格式

以用户确认的请求及服务端 `body.files: Field required` 错误为依据，使用 files 数组。is_canva、source_system 和项目／画布／会话上下文字段在根级；文件描述及可选元数据仅放 files[] 内，不兼容根级文件字段，不进行两种格式自动重试。普通上传读取 data.items[] 顶层媒体字段，画布入口读取 result_data.nodes。完整字段约束见[请求与原始响应字段](#请求与原始响应字段)。

```json
{"is_canva":false,"files":[{"file_name":"1778071526742.png","file_type":"image","size":1181148,"width":576,"height":1024,"duration_milliseconds":null,"duration_seconds":null,"resolution":"1K","fps":null}],"source_system":"MUSE"}
```

file_type 为 image/video/audio；只有浏览器运行态 fileType 仍表示小写无点后缀。size 单位为 byte，双时长分别为整数毫秒与整数秒，图片 resolution 用长边匹配 K 档，视频用短边匹配 P 档。音频宽高与分辨率为 null，图片双时长与 fps 为 null；所有可选元数据未知时明确传 null。JSON 数字与布尔保留原类型，没有外层 data 包装。同批文件的描述一次提交，文件内容只进入各自的签名 PUT。

[参数序列化回归](../../src/api/mediaUploadPayload.test.ts) 验证图片长边与视频短边就近分档、等距取低档、宽高保持原有取值以及音频发送 null 的实际 JSON、files 数组、根级不含文件名／类型／大小、false 保留、MUSE 固定来源和当前 pathname 菜单头。服务测试覆盖单选和多选，组件脚本验证混合媒体合并请求，画布脚本的 --reference-cycle 覆盖双图。

本轮 13 个相关文件、115 项通过；生产构建退出 0，保留既有大分包提示；组件、画布和 Entity 三个隔离浏览器脚本均退出 0，确认 files 数组及当前场景请求。类型检查仍仅有既有 useChatConflictRun.test.tsx:21 错误，无新增诊断。三个脚本语法、12 个修改文件 UTF-8、67 个本地链接和 git diff --check 通过，本轮浏览器与预览服务已关闭；未重跑全量单测。源请求的 sourceSystem 枚举校验曾被真实后端拒绝，本次按用户最新明确要求继续固定 MUSE，没有猜改成其他产品来源；恢复 files 不能证明该枚举问题已解决，仍需后端对齐并实测。

## files 协议全入口复核

画布导入、Chat、Entity、模板封面、图片编辑／拼图／参考板、视频剪辑及公共组件均调用 uploadMediaFile(s)，唯一申请组装位于 mediaUploadService。申请只发送根级上下文和 files 数组，source_system 由 API 层固定 MUSE。批次划分、并发和查询见[多文件上传](#多文件上传)。

展示媒体仍读 data.items[] 顶层，画布入口读取 result_data.nodes；上传申请、直传和查询异常返回失败，不生成本地 File／Blob/data 成功结果；可选元数据异常不属于上传失败。裁剪、元数据读取、抽帧与下载的对象 URL 仍各有用途，不作为接口失败展示。Entity 自身保存／AI 使用的 snake_case 字段不属于上传旧解析。

序列化回归保留上传服务、接口函数、Axios JSON 序列化及拦截器，仅隔离媒体预检、网络 adapter 和签名传输。双文件场景核对一次申请、两次独立直传、一次结果查询、无根级文件字段、固定 MUSE 与乱序回执按资产 ID 交付。隔离用例不代表真实服务已验收。

## isCanva 成功结果的画布节点

`UploadedMedia.canvasGraph?: unknown` 保存查询条目的 `result_data` 原值；`is_canva:true` 时公共服务要求它为对象，但不代替画布节点校验。画布与会话入口要求 `result_data.nodes` 含可投影节点；缺失或结构无效时将该项标记失败，不用顶层 URL 自行拼节点。普通上传的顶层 `http_url` 供上传列表展示；会话区的画布上传只读取主结果 `http_url` 作为附件地址，缺失则报错。落图后的画布卡片取节点结果 `thumbnail_url`，预览和下载取结果 `http_url`，原始 `url` 为存储地址。接口片段、字段约束和落图时序见[素材与 Entity 入画布](../features/canvas-resource-flow.md#上传结果与会话恢复)。历史测试与旧协议段落仅记录当时行为，不能作为当前结果解析规则。

画布上传尝试采集请求元数据，但缺失不阻断；画布展示使用的媒体宽高、时长仍只取服务端节点，不回填本地预检值。会话与画布共用[三接口字段对照](../features/canvas-image-node-interface-comparison.md)。


## 2026-11-21 Chat 原始结果保留

`UploadedMedia` 增加可选 `uploadResult: MediaUploadResultItem`，isCanva:true 分支保存 `/image/upload_result` 的原始单项对象，供 Chat 协议确认后使用；不从节点回构上传回执。现有 `canvasGraph` 仍保存该项 `result_data`，调用方用 nodes 校验投影。普通上传入口及预检、签名上传、轮询接口不变。该新增字段是浏览器运行态，不等于 Chat museAssets 或持久化节点格式；后者层级仍待 B01。详见[Chat 实施方案](canvas-chat-upgrade-plan.md#7-后端协议待确认清单)。

## 节点上游参考入口

`TaskNodeBottomPanel` 的文件选择器复用 `CANVAS_MEDIA_UPLOAD_POLICY`，按目标节点当前允许的入线类型收窄格式，经 `importCanvasMediaFiles` 使用现有预检、批量上传、`is_canva:true` 与完整节点替换链路。该入口不创建第二套上传服务。可选 `targetNodeId` 是画布导入层参数，不属于 `MediaUploadContext` 或请求 JSON；连接发生在真实节点落图之后。失败、目标删除与作用域切换边界见[素材流转](../features/canvas-resource-flow.md#从节点参考区上传)。
