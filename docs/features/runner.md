# 节点执行与生成任务

## 任务结果保存提示

[任务回写](../../src/page/canvaspage/runner/canvasJobs.ts)将一批结果或受理后的任务绑定写入当前页面后，调用 `window.silentSaveProject('job')`。可选参数 `source` 只在浏览器内使用，唯一显式值为字符串 `'job'`，表示有新的任务结果需要进入画布保存快照。省略参数时沿用普通保存的等待语义。仅进度或查询时间变化仍不触发写入。

任务查询不等待保存，保存失败不改变已返回的任务状态。[保存队列](flows.md#单窗口任务回写与连接保存)统一显示具体错误，相同错误只提示一次，不额外弹出警告或提供重试按钮。新结果直接入队，不依赖定时补查或其他冻结快照成功。节点模板核对依据与测试边界见同一节。

## 任务回写与不可用节点

[任务回写](../../src/page/canvaspage/runner/canvasJobs.ts)继续共用画布的串行保存队列。另一端删除无关任务后，已生成的独立任务仍按原 Job 更新，见[并发删除与资源不可用](flows.md#并发删除与资源不可用)。代码在独立生成开始和实际发送前检查不可用状态，避免保存期间失效的目标或引用继续发起生成。

| React Flow 运行态字段 | 类型及约束 | 说明 |
| --- | --- | --- |
| `data.saveUnavailable` | 可选 boolean，缺省不拦截 | 例如 `{"saveUnavailable":true}` 表示前次已保存、本次回读缺失，页面保留草稿并阻止该节点生成。不能据此判断已删除。仅在当前页面使用，不写入节点模板、请求或持久化卡片包。 |

[提交校验](../../src/page/canvaspage/runner/canvasGeneration.ts)阻止重新提交已被服务端拒绝复用的节点。[画布保存](flows.md#显式保存与自动保存)核对后可为有本地修改的卡片写入 React Flow 运行态标记，例如 `{"rejectedDeletedId":true}`（仅展示 data 局部）。`rejectedDeletedId?: boolean` 为可选字段，true 表示已确认失效，缺省不拦截。提交错误提示用户先将内容复制到新节点。该标记不属于模板、生成请求或持久化卡片包。

## 单节点生成与临时占位

[单节点生成](../../src/page/canvaspage/runner/canvasGeneration.ts)在普通发送、审核和冻结快照路径复用[画布保存的过滤函数](../../src/page/canvaspage/import/canvasUploadPlaceholder.ts)，构图和准备引用共用过滤后的节点与连线。明确标记的上传和 Job 占位不参与无关节点的构图。目标、直接上游或草稿引用仍是占位时提示等待，正式节点继续校验原始数据。取消后的清理见[请求停止范围](chat-cancellation.md#请求停止范围)。

[失败卡片](../../src/page/canvaspage/nodes/taskNode/components/GenerationErrorContent.tsx)通过[提交控制](../../src/page/canvaspage/nodes/taskNode/useTaskNodeSubmission.ts)区分“重新发送”和“重试”。浏览器运行态 [GenerationErrorDetail](../../src/page/canvaspage/runner/generationError.ts) 的 `beforeRequest?: true` 是可选布尔标记，仅在 `phase` 为 `submit` 且生成请求确定尚未发出时设置。缺省表示没有此前提，不写入节点协议、保存包或请求。仅此前提成立且无 Job ID 时可按当前输入重新发送，沿用模型、素材、只读和防重复提交检查。已发出但未收到回执时不启用快捷重发。已有 Job 的重试仍按原任务执行。

核对依据为本轮测试站两次 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 留存的模板，与[画布配置说明](canvas-config.md#画布节点结构核对依据)及 [canvasConfig.ts](../../src/api/canvasConfig.ts) 对照。覆盖 text、image、video 的任务节点。模板的 `node_type` 为 `task`，`kind` 为对应类型，`source` 为 `generate`，`group_id` 为 null，版本为数字 0，位置与尺寸对象分量为 null。状态为 idle，错误与任务 ID 为 null，进度为 0。入线、出线、Skill、素材及结果为数组，模型和参数为对象，提示词为字符串，视频另有能力字段。模板占位值不作为已保存身份或生成结果。本次没有调整节点和 HTTP 字段。回归覆盖 `canvasGeneration.test.ts`、`canvasJobBatch.test.ts` 和 `TaskNode.failure.test.tsx`。

本轮用测试站返回的 `data.templates` 在 Vitest 加载时替换仓库旧样例，复跑清单提交、清单落图、批量查询与 Job 回写共 4 个文件的 230 条测试。覆盖当前响应的 `inputs.skill_refs` 和 `status.progress` 字段形态。未改写仓库样例，未向测试站提交修复后的生成请求。

## 参考图来源与去重顺序

画布中的素材关联使用节点 ID。公共图片编辑任务在提交时单独整理图片地址，地址去重不改变画布的 `media_inputs`。例如两个名为 `图.png` 的不同节点可分别绑定 `A` 和 `B`。其中一条浏览器运行态绑定可写为 `{"assetRefId":"A","assetId":"asset-7","name":"图.png","url":"https://example.test/a.png","role":"reference"}`。

| 图片编辑运行态字段 | 类型和约束 |
| --- | --- |
| `assetInputs[].assetRefId` | 必填非空白 string，无默认值，使用来源节点 ID。缺失时直接报错 |
| `assetInputs[].assetId`、`name` | 可选 string 或 null，实际资产 ID 和文件名，均不用于选择来源 |
| `assetInputs[].url` | string，图片传输地址，沿用下述地址过滤规则 |
| `assetInputs[].role`、`note` | 可选 string 或 null，合并时空角色使用 `reference`，说明可省略 |

纯工具引导图只有 `referenceImages` 地址，无画布素材绑定。参考板上的序号仅标识图位，不生成节点 ID。

[assetReference.ts](../../src/page/canvaspage/runner/assetReference.ts) 中的 `readRemoteUrl` 与 `uniqueRemoteUrls` 供素材合并和[节点参考图收集](../../src/page/canvaspage/runner/nodeReferenceInputs.ts)共用。只接收去掉首尾空白的 HTTP(S) 地址，按首次出现顺序去重。显式素材绑定仍优先于同地址的动态引用。

节点参考图依次取自 `referenceImages`、共享锚点和 `assetInputs`。普通参考图已满时跳过后续来源。素材输入仍按有效候选数截断，再参与最终去重。上限为 3 且地址依次为 A、A、B、C 时，单独使用普通参考图得到 A、B、C，单独使用素材输入得到 A、B。该差异由 `nodeReferenceInputs.test.ts` 覆盖。图片和视频调用方的上限及后续优先级保持原样。

### 带编辑引用的图片和视频任务

[远程执行器](../../src/page/canvaspage/runner/remoteRunner.ts) 在处理图片编辑任务、姿势参考或局部引导图时使用下列规则。普通文本、图片和视频仍走 `submitCanvasJob`。

- [提示词组装](../../src/page/canvaspage/runner/promptAssembly.ts) 按入线顺序读取各上游文本节点的当前正文。已清空的正文保持为空，媒体节点的生成提示词不参与拼接。图片先放上游正文，视频先放自身描述。按空白、换行和大小写归一化后的内容去重，保留首次出现的原文。图片继续追加镜头和灯光控制，视频继续处理首帧约束和镜头行。
- [上游引用](../../src/page/canvaspage/nodes/taskNode/upstreamReferences.ts) 按节点 ID 查找来源，倒序读取入线，同一来源只取一次。默认把最近的有效视频封面放在图片前，再按 `upstreamReferenceOrder` 排一次。图片缩略图用于预览，原图用于请求。图片任务的引用地址与[动态素材绑定](../../src/page/canvaspage/nodes/function/actionHelpers.ts)共用这份顺序。
- 远程图片任务最多保留 3 张参考图，局部编辑时给引导图预留最后一位。视频仍最多取 8 张。图片任务与[原地编辑](node-actions.md#图片原地编辑的参考图)共用 `prepareImageReferences` 和 `resolveImageReferences`。同一地址取首条显式素材记录，超过两张时准备带标签的参考板，合成成功才替换地址并重新匹配素材。上传异常直接终止提交。

本次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对在线响应。按[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)、[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)和[三接口字段对照](canvas-image-node-interface-comparison.md)核对现有节点结构。验证涉及文本正文、图片原图、视频封面、选中结果与请求参数，未改节点字段、上传协议或结果回写。请求测试隔离了真实上传和生成服务。

### 远程执行器参数和令牌收尾

[远程执行器](../../src/page/canvaspage/runner/remoteRunner.ts)从当前节点读取模型 ID 和参数快照。图片编辑的尺寸、分辨率和参考图继续按原来字段提交，未设置的 `imageSize` 不进入请求。视频准备与提交共用一份输入，按原顺序传递真实参考图 URL。视频请求保留 `modelAlias`、`modelParameters` 和数值 `durationSeconds: -1`，自动比例时不附加方向。空的旧上传资产、首尾帧地址和规格键不再作为内部中间参数传递。直接完成和排队查询成功都按回执的素材 ID 转换并回写原节点。

图片和视频各自统一在 `finally` 调用一次 `endRunToken`。图片在提交前、开始轮询前或结果写入前取消时，仍执行原有状态与日志处理。收尾不更新画布 Store，令牌由下一次 `beginRunToken` 替换，保留旧响应隔离。普通生成、聊天 Job 及其查询和保存逻辑沿用现有入口。

[执行入口测试](../../src/page/canvaspage/nodeCapabilities.test.ts)在隔离任务网络请求的条件下检查三处取消、视频直接完成和排队完成，核对请求参数、回写及收尾次数。[画布状态测试](../../src/stores/canvasStore.grouping.test.ts)检查收尾时状态引用不变及新旧令牌判断。

## 批量新增的视口通知

独立任务尚无可用正式节点时，`showLoading` 按 `nodeSizes.ts` 为 React Flow 占位设置外框，`nodes/JobNode.tsx` 复用 `NodeShell` 和 `GenerationOverlay` 铺满该外框。文本、图片、视频首次占位为 460×360，音频为 460×220。排队和生成状态居中显示，查询失败在同一外框内显示原错误，临时卡不提供重试。已有正式节点仍原位更新，媒体再次生成保留当前测量高度。

初次视口写入未成功时，正式卡可接续占位的聚焦请求。图片和视频首次预览展开越界时由画布执行[结果适配](canvas-node-placement.md#生成占位与结果适配)，不触发新的 Job、落图或保存。

`trackCanvasJob` 每次接收单条或批量回执时只确定一次聚焦身份。数组内的回执共用该身份，由 `trackSingleCanvasJob` 逐条核对画布、取消状态、日志和既有任务记录。`beginCanvasNodeFocusBatch` 在同步建立占位后汇总 ID 并立即通知，清单与 Job 按各自的同步提交时机结束收集。返回的 `Promise.all` 仍表示查询完成。会话流保持打开时，首个视频占位也能按“查看全部”聚焦。同帧回执与其他批次、无批次新增合并定位，后续新增占位仅与本轮已有目标一起展示。`applyCards` 对比提交前后的节点。当同一 Job 只有一张卡片被移除时，用它的 ID 作为 `replacedId` 交接聚焦目标。占位换成生成中卡片、完成时再次更换正式 ID 都不会重复聚焦，展开出多个新节点时重新适配整批。已有固定节点身份的回执仍执行原校验。相同节点跨帧、跨批次的重复登记和历史恢复不触发自动缩放。非会话 Job 也在占位或额外新节点落图的首个可测量帧按“查看全部”居中，原位更新和任务结束均不另发聚焦。详见[新增节点放置](canvas-node-placement.md#异步与镜头)。批次只在浏览器内存中流转，不改变查询、日志和节点协议。

续接流可能在同一消息中携带历史任务和新任务。`museCanvasRun.ts` 在 `media.submitted` 首次归位且历史消息没有该 Job 时标记独立媒体任务，清单媒体由正式清单负责定位。`trackCanvasJob` 仍整批登记查询。只有无已有日志且实际新建的占位才使用新增来源发送聚焦与身份替换通知，原落图和撤销历史规则不变。

| 浏览器字段 | 类型 | 含义、默认值和约束 |
| --- | --- | --- |
| `CanvasJobScope.focusJobIds` | 可选 `ReadonlySet<string>` | 续接期间首次收到的独立媒体提交 ID，例如 `new Set(['live-job'])`。省略时不额外聚焦恢复任务。只在内存中读取，不进入接口、节点或 Job 日志 |

## 节点任务重试接口（2026-12-17）

节点失败卡片的「重试」调用 `POST /imagestudio/imgapi/v1/canvas/jobs/retry`。协议依据为[画布任务重试接口 · 前端接入指南](https://q6y68vu0j8.feishu.cn/wiki/MM6hwoO34i9IWfkuh1Zcs4awnZ0)。后端检查原任务，仅在原任务失败时使用保存的输入创建或复用后继任务；正在排队、生成、已成功或已取消的任务返回自身。修改当前提示词后使用下方发送才会按新输入生成。

源码入口：[API 封装](../../src/api/canvasGeneration.ts)、[重试协调](../../src/page/canvaspage/runner/canvasJobRetry.ts)、[Job 回写与恢复](../../src/page/canvaspage/runner/canvasJobs.ts)、[批量查询](../../src/page/canvaspage/runner/canvasJobPolling.ts)。重试与普通发送共用节点提交锁，但不依赖当前模型目录、提示词草稿或素材数量门禁；服务端重新校验原任务的权限、配置和素材。

### HTTP 请求与响应

使用现有 Axios 登录态，发送 `Content-Type: application/json` 和 `X-Caller: front`，不发送 `Idempotency-Key`、用户身份或原生成参数。重试请求体仅包含以下两个必填字段。

```json
{ "job_id": "job-A", "node_id": "node-1" }
```

| 边界／字段 | 类型、必填条件与约束 |
| --- | --- |
| 请求 `job_id` | 必填 `string`，当前节点绑定的真实任务 ID；长度 1–64，无首尾空白，无默认值。缺少任务 ID 的节点不能调用重试，按钮提示通过下方发送重新提交；不自行生成、修剪或替换 ID |
| 请求 `node_id` | 必填 `string`，当前点击重试的画布节点 ID，长度 1–64，无首尾空白，无默认值。直接使用传给 `retryCanvasJob` 的 `nodeId`，同一节点换绑任务后沿用该值 |
| 请求额外字段 | 传入 `jobId`、`nodeId`、`job_ids`、`flow_id`、节点输入等额外字段会导致 HTTP 422 |
| 响应 `code/message/data` | `number/string/重试结果`，HTTP 200 且业务码 200 才受理；失败沿用公共错误处理，错误响应的 `data:null` 不覆盖节点绑定 |
| 成功响应 `data.job_id` | 必填 `string`，可能与请求相同；受理后用于查询、保存及下一次显式重试 |
| 成功响应 `data.state` | 必填 `queued/generating/success/failed/cancelled`，无默认值；不能因 HTTP 200 就认定生成成功 |
| `state=success` 的 `data` | 完整 `CanvasJobItem`，与 `jobs/query` 的 `items[]` 共用 [API 类型](../../src/api/canvasGeneration.ts)，直接交给现有结果投影，不再查询 |
| 其他状态的 `data` | 只有 `job_id:string` 和 `state`，不能当成完整节点；保留当前 inputs、content、布局和连接 |

例如，节点 `node-1` 的任务 `job-A` 重试后收到以下回执。

```json
{ "code": 200, "message": "请求成功", "data": { "job_id": "job-B", "state": "queued" } }
```

后续 `jobs/query` 仍使用原画布的 `flow_id`，在 `job_ids` 中将该节点的任务 ID 换成 `job-B`。若 `job-B` 也失败，再次点击重试时提交 `{ "job_id": "job-B", "node_id": "node-1" }`。

| 返回状态 | 节点处理与查询行为 |
| --- | --- |
| `queued` / `generating` | 先绑定返回 ID，分别映射运行态 `queued/running`；解除该 Job 的旧查询停止记录，加入现有同画布批量查询 |
| `success` | 直接复用完整卡片回写及保存，按 `selected_result_id` 选结果；保留原位置和尺寸，不使用 null 布局覆盖 |
| `failed` | 映射 `error`、保留返回 ID，清除上一尝试的错误详情；立即查询一次获取本任务原因，不进入轮询。下一次点击使用返回 ID，如 A→B→C |
| `cancelled` | 映射 `canceled`，停止查询，不自动重启 |

请求期间按钮加载并禁用，与发送、Enter 互斥。一次显式点击只调用一次重试；普通轮询始终只调用 `jobs/query`。请求失败保留原 ID、内容和服务端状态，使用浏览器 `generationError.phase=retry` 展示「任务重试失败」；超时或 503 后只在用户再点击时提交同一 ID。401/403 走已有鉴权／权限处理，422 保留服务端原因供用户调整输入。404/409 额外读取当前画布快照中的目标任务并查询一次，只同步该任务，不整体替换本地画布，也不再次调用重试。

### 浏览器状态与持久化

- HTTP `job_id` 适配为运行态 `jobId`，文本／图片同时更新 `taskId`，视频更新 `videoTaskId`；保存通过现有序列化写入 `status.job_id`，不新增节点协议字段。同一尝试的撤销／重做快照同步绑定，其他任务不变。
- 显式重试受理或 404/409 后的实际任务查询确认，可以清除相应 Job 的 `queryError/syncError`。普通查询错误仍不因刷新而重新查询。服务端明确返回 `not_found` 和旧版占位记录的处理见[任务不存在时的清理](#任务不存在时的清理)。
- 批量查询支持移除单个登记；同 ID 重新登记也使用新队列项，旧批次结果不能覆盖它。同批其他 Job 保持运行。运行态绑定优先于原始卡片中的旧 ID，完整回写前仍检查当前作用域和任务归属。
- 失败原因补查独立执行一次，切换身份／画布、删除或换绑时中止；即使随后回到相同画布，旧响应也不回写。
- 已受理但切走画布时，只在原作用域日志登记，不向新画布落图。返回时要求原节点仍存在，禁止创建占位复活节点；若已到成功／失败终态，补查一次完整结果。
- 原 `canvas-jobs` 浏览器日志新增可选 `retry: { previousJobId: string; state: CanvasJobState }`，仅上述显式协调路径写入，无默认值。它记录上一次绑定及最新已知状态，不进入生成／查询 HTTP 或画布卡片包。连续重试但保存落后时，按同节点的前驱日志追溯并恢复最新 ID；同 ID 续查保留既有前驱关系；正常 Job 日志保持原格式。旧 Chat attempt 的失败历史不由新 Job 改写。

浏览器日志示例（省略其他已有可选字段）：

```json
{
  "canvasProjectId": "project-1",
  "canvasFlowId": "flow-1",
  "nodeId": "node-1",
  "kind": "video",
  "jobId": "job-B",
  "requireExistingNode": true,
  "retry": { "previousJobId": "job-A", "state": "queued" }
}
```

### 节点依据与验证范围

**2026-12-19 重试请求增加 `node_id`**。本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态模板。按[模板类型](../../src/api/canvasConfig.ts)和[已有响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video 的节点结构和结果字段。请求取实际节点的 `id` 和当前绑定的任务 ID，不使用空模板的 `id` 或 `status.job_id` 占位值。`node_id` 只用于标识重试目标，节点及保存格式不变。

`canvasJobRetry.test.ts` 核对三类任务的请求体、连续重试换绑和超时后再次点击。`scripts/canvas-job-retry.browser.test.ts` 在隔离 Edge 中核对实际序列化的重试及查询请求。含生成、查询、回写和失败卡片回归共 6 个文件、238 项通过。未调用真实重试或保存服务。

**2026-12-17 初次接入验证**

本轮请求 `GET https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401「Token 无效」，未核对当前在线响应。已对照 `src/api/canvasConfig.ts`、[结构核对说明](canvas-config.md#画布节点结构核对依据)、既有 `fixtures/node-templates.http.json` 与重试文档的完整成功样例：本次涉及 text/image/video 的任务身份、状态与完整结果投影，不新增 node_type/kind/source/group_id/position/size/connections/inputs/content 字段。模板中的空 ID、null 尺寸和旧 `inputs.skills` 不用于补齐真实结果，当前引用继续遵循 `skill_refs` 协议；audio/entity/group 的协议未改动。

本轮验证：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/runner/canvasJobRetry.test.ts src/page/canvaspage/runner/canvasJobs.test.ts src/page/canvaspage/runner/canvasGeneration.test.ts src/page/canvaspage/nodes/TaskNode.failure.test.tsx src/page/canvaspage/nodes/taskNode/components/TaskNodeBottomPanel.test.tsx src/page/canvaspage/nodes/taskNode/components/GenerationErrorContent.test.tsx src/page/canvaspage/chat/generationChecklistPresentation.test.ts src/page/canvaspage/chat/chatChecklistCanvas.test.ts`：8 文件、223 项通过。覆盖真实 API 封装的最小请求、同 ID 续查、五种响应状态、A→B→C、同批其他任务、超时／鉴权／404／409／422／503、删除／换绑／身份切换、保存与视频任务 ID、普通发送及 Chat 原尝试隔离。
- 专门复现并修复补查期间切走再返回的迟到回写，以及连续重试／同 ID 续查时保存仍停在 A 的恢复问题；查询再次失败后刷新仍只显示停止原因，不自动请求。
- `node node_modules/vitest/vitest.mjs run scripts/canvas-job-retry.browser.test.ts`：隔离 Edge 1 项通过。使用真实 TaskNode、React Flow、Axios 与 Job 协调器，点击按钮检查重复点击互斥、请求体和请求头、同 ID 恢复、直接成功不查询、失败后使用最新 ID、503 后原 ID 再次操作、缺任务 ID 禁用，以及成功缩略图展示。已查看 `artifacts/job-retry/failed.png`、`submitting.png`、`success.png`、`rejected.png`；预览图为本机隔离样例，保存通过真实序列化检查而未调用真实保存服务。
- 浏览器首次样例仅提供 `http_url`，而现有图片节点按约定读取 `thumbnail_url`，导致预览断言失败；补齐测试样例的独立缩略图字段后通过，未修改产品图片回退规则。Vitest 首次因沙箱阻止 esbuild 子进程出现 `spawn EPERM`，获准在沙箱外运行本地工具后完成验证。

- 最终联合运行 `scripts/canvas-job-retry.browser.test.ts` 与 `scripts/canvas-retry-hover.browser.test.ts`：2 文件、2 项通过。后者继续检查 4 种设备像素比例、5 种缩放、按钮底沿与文字绘制、点击不拖动、键盘激活、加载单图标及任务 ID 缺失提示。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与最终生产构建 `node node_modules/vite/bin/vite.js build --mode production --logLevel warn` 均退出 0。构建保留既有 `MediaInfoModule.wasm` 运行时解析提示及超过 500 kB 的分包警告。
- 本次 16 个源码、脚本、测试及说明文件的 UTF-8、行尾空白与修改 TSX 行数检查通过；3 份说明的本地文件链接及新增 JSON 示例解析通过，`git diff --check` 退出 0。

所有测试沿用仓库 `*.test.ts/*.test.tsx` 和原 `.gitignore` 规则。当前模板仍为 401，未使用真实登录态调用重试、生成或保存接口，隔离通过不代表真实后端联调完成。

## 任务不存在时的清理

[批量轮询](../../src/page/canvaspage/runner/canvasJobPolling.ts)、[重试结果补查](../../src/page/canvaspage/runner/canvasJobs.ts)和[重试冲突刷新](../../src/page/canvaspage/runner/canvasJobRetry.ts)共用 `hasJobNotFound`。先按当前请求的 `flow_id` 和 `job_id` 查找 `items`。仅当没有对应结果、且同一对标识出现在 `not_found` 中时，才清理仍有效的任务。请求超时、HTTP 404/409、响应缺项、其他画布或其他任务的 `not_found` 都不能触发清理。`items` 中的 `failed` 仍按正式失败结果回写。

以下为 [jobs/query](../../src/api/canvasGeneration.ts) 的响应 `data` 示例。调用方本次查询的是画布 `flow-1` 的 `job-1`。

```json
{ "items": [], "not_found": [{ "flow_id": "flow-1", "job_id": "job-1" }] }
```

| 边界 | 类型和处理约束 |
| --- | --- |
| HTTP `not_found` | 必填数组，每项的 `flow_id`、`job_id` 均为必填字符串，无默认值。仅处理仍属于本次查询的任务 |
| 浏览器 `canvas-jobs`、`canvasJobStore.records` | 删除对应日志项和内存记录，停止该 Job 的查询。保留同批其他任务，不新增 `queryError` |
| 浏览器 `canvas-job-intent` | 按租户、用户、项目、画布和 Job ID 隔离。原有布尔值 `true` 表示用户删除、`false` 表示解除删除，未写入时不拦截。新增字符串值 `"not_found"` 表示任务已确认不存在，撤销或重做不能解除。仅保存该标记，不保留任务正文、位置或错误信息。定义见 [canvasJobIntent.ts](../../src/page/canvaspage/runner/canvasJobIntent.ts) |
| React Flow 及撤销、重做快照 | 仅删除 `type=jobNode`、`__canvasJobPlaceholder=true`、ID 为 `canvas-job:<jobId>` 且任务匹配的临时卡和关联边。正式节点、上传占位和其他连线保留 |
| 正式任务与保存 | 仍绑定该任务且处于 `queued/running` 的正式节点解除等待，恢复 `idle`、清空失效绑定。输入、内容、选中结果、布局、版本和终态节点不变。原图仍带旧任务时，刷新按标记解除等待。清理不单独触发保存或删除请求，后续正常保存沿用 `status.state` 和可空的 `status.job_id` |

`discardMissingCanvasJobs` 先写入拦截标记，再清除日志和占位。画布加载、聊天历史分页、实时重复回执均通过原有 `isJobSuppressed` 判断。浏览器拒绝存储时保留内存状态并提示用户，不能保证跨刷新生效。

旧版普通占位日志只记录了前端错误文字。恢复时对没有错误码、阶段为 `query` 且消息为“Job 查询未找到目标任务”的非重试、非强制绑定记录，先合并查询确认，期间不展示旧卡。查到任务则恢复正常同步，明确不存在才清理，普通缺项或网络错误按本次异常展示。此过程只查状态，不重发生成。

本次只读请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401「Token 无效」，未核对登录态最新响应。已对照[模板核对依据](canvas-config.md#画布节点结构核对依据)、[模板类型](../../src/api/canvasConfig.ts)和仓库真实样例 `src/page/canvaspage/fixtures/node-templates.http.json`，核对普通任务的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content`、可空的 `job_id` 及各类型结果容器。Job 占位仅存在于浏览器，不改节点协议、Entity 或组结构。

验证入口为 `canvasJobs.test.ts`、`canvasJobBatch.test.ts` 和 `canvasJobRetry.test.ts`。覆盖混合批次、旧错误复查、刷新和聊天回放、历史快照、跨画布迟到响应、正式节点换绑、单次补查与冲突刷新。测试隔离 HTTP，不调用真实生成服务。

## 同画布 Job 合并查询（2026-12-17）

2026-12-18 补充 Chat 轮次取消隔离：`CanvasJobScope` 和浏览器 Job 日志新增可选 `runId:string`（无默认值），与既有 `sessionKey` 绑定真实原消息轮次，不进入查询 HTTP 或画布节点。停止时按该归属修剪队列；独占查询中止，共享批次只丢弃取消项，其他任务继续查询。当前页面的实时／历史重复登记只检查阻塞中的取消反馈，历史补齐归属时也暂停对应查询。abort 失败经接口确认继续后，findBlockingChatCancellation 不再拦截该轮，恢复 Job 查询与结果回写；失败提示仅留在消息区，刷新不恢复取消状态。迟到结果不回写，因此不会触发该结果的保存／回读；已经进入共享保存事务的工作保持原有时序。具体字段、重试及后端取消边界见[聊天停止与取消回执](chat-cancellation.md)。

`runner/canvasJobs.ts` 继续承担回执登记、加载卡、结果回写与恢复；新增 `runner/canvasJobPolling.ts` 管理同一用户／租户、项目、画布的请求队列。节点发送、Chat 连续回执和刷新恢复都使用 `trackCanvasJob`，按 `jobId` 去重，不按聊天会话或媒体类型拆分请求。

- 回执受理后立即写日志并显示已有节点或加载卡；第一项登记后固定收集 50ms，再发送当前队列。新回执不会延长此窗口。
- 同一画布最多一个在途查询；每轮完成后等待 3000ms，再查询仍未结束的全部 Job。在途新增项加入下一轮，既不另发请求，也不受上一轮网络失败影响。
- 响应按 `flow_id/job_id` 匹配，数组顺序不参与身份判断。`success/failed/cancelled` 各自结束并移出队列；`queued/generating` 继续。每项独立 Promise 供 DAG 等待，数组入口返回这些 Promise 的合并观察结果，不阻塞单项落图。
- 命中 `not_found` 时按[任务不存在时的清理](#任务不存在时的清理)移除失效任务。普通缺项、媒体身份或所选结果检查失败、卡片投影错误只停止对应 Job。整次请求失败只为该请求快照内仍有效的 Job 记录 `queryError/syncError/generationError`，不写服务端 `failed`，不自动重试。停止原因仍通过原浏览器日志恢复。
- 删除、撤销或绑定新 Job 时解除旧项等待；同批其他任务继续。切换用户、项目或画布时清理计时器、订阅并中止旧 HTTP 查询，迟到响应不得回写。返回原画布从日志重新合并恢复；中止本地查询不取消后台生成，也不写查询错误。本地只读仍允许已经提交的任务继续同步。
- 有变化的有效结果先逐项投影，再按合并后的完整节点集合整理连接；当前图和包含相应 Job 的历史快照一起提交。某项坏入线只归到提供该入线的目标 Job，不连带停止被引用任务；错误项不落图。同批共用一次原保存队列，保存不阻塞轮询；每项保留自己的布局、结果指纹与镜头权限，不新增撤销步骤。

HTTP 路径仍为 `POST /imagestudio/imgapi/v1/canvas/jobs/query`，请求头仍为 `X-Caller: front`。以下仅为请求体示例，不是节点保存包或 Chat SSE 回执：

```json
{ "flow_id": "flow-1", "job_ids": ["job-1", "job-2", "job-3"] }
```

| 边界／字段 | 类型、条件与约束 |
| --- | --- |
| HTTP `flow_id` | 必填 `string`，当前查询画布，无默认值；一次请求只属于一个画布 |
| HTTP `job_ids` | 必填 `string[]`，队列内去重后的真实 Job ID，非空时才发请求，无默认 ID；未取得后端批量上限，不自行猜测或新增分片协议 |
| HTTP `items` / `not_found` | [接口定义](../../src/api/canvasGeneration.ts)中的 `CanvasJobItem[]` 与 `{flow_id:string,job_id:string}[]`，按当前画布与任务身份分别处理 |
| HTTP `data.items[].progress` | `number`，0～100，无默认值。生成中任务的百分数由查询返回，复用此类型的重试成功回执不要求进度，因此共享类型上为可选字段 |
| 浏览器 `CanvasJobRecord.progress` | 可选 `number`，初始为 `undefined`。查询项 `state === 'generating'` 时直接记录原值，其他查询状态清空。画布节点和生成清单各自按 Job 读取 |
| 浏览器调度态 | 队列、逐项完成 Promise、结果指纹、计时器、AbortController 和订阅仅在内存，不写日志、节点或接口 |
| 浏览器恢复日志 | 原 `canvas-jobs` 格式不变；查询错误仍是每项的 `queryError`，没有批次 ID 或批次状态 |
| 画布持久化 | 沿用完整 `result_graph.nodes` 到 React Flow 再到卡片包的适配；不加入调度字段，不更改素材、尺寸和节点版本协议 |

### 生成清单的查询进度

[从画布独立发送清单节点](chat.md#画布独立发送与任务卡上推)后，清单复用当前项目和画布下节点最新绑定的 Job 查询。普通画布查询的内存记录可以没有 `nodeId`，此时由清单节点的受理身份和媒体类型核对终态。若记录带有 `nodeId`，仍须与清单节点相同。任务卡移回消息后继续订阅，未新增轮询或改变重试逻辑。

以下示例仅摘录 `jobs/query` 响应中与进度展示相关的字段。完整媒体查询项仍须带原节点的 `result_graph` 等字段，沿用现有身份和卡片校验。

```json
{
  "data": {
    "items": [
      { "flow_id": "flow-1", "job_id": "job-1", "node_id": "node-1", "state": "generating", "progress": 60 },
      { "flow_id": "flow-1", "job_id": "job-2", "node_id": "node-2", "state": "generating", "progress": 0 }
    ]
  }
}
```

[applyQueryResults](../../src/page/canvaspage/runner/canvasJobs.ts) 将两项独立更新为 60% 和 0%。[画布节点](canvas.md#画布节点生成进度)和[生成清单](chat.md#生成任务逐项进度)都优先读取节点当前绑定的 Job。两处各自订阅查询记录，互不传递进度，不增加定时器。每个 Job 的画布结果比较范围为 `node_id/kind/state/error/result_graph`，仅百分比或查询时间发生变化时不重新投影卡片、不触发保存。进度不进入节点 `status`、恢复日志或聊天历史。

固定节点任务（`requireExistingNode: true`）在查询校验与投影成功后，把该项的 `node_id` 留在[内存记录](#job-查询-store-精简2026-11-30)。例如第一项生成完成后的浏览器记录为 `{ "jobId": "job-1", "nodeId": "node-1", "kind": "video", "state": "success" }`，此时 `progress` 已清空。画布重试换绑后，未勾选项和只读历史卡也按当前节点与新任务核对终态。旧任务回执不能覆盖当前画布结果。没有新增查询、重试、保存或持久化字段。

本次清单同步核查中，网关的模板 GET 返回 HTTP 401，未取得最新响应。依据[模板说明](canvas-config.md#画布节点结构核对依据)、[类型](../../src/api/canvasConfig.ts)和[接口样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 image、video 的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 及结果结构。实际生成状态和原节点身份来自 [CanvasJobItem](../../src/api/canvasGeneration.ts)，测试通过原有投影核对 `status.job_id`、状态、错误、选中结果 ID 和媒体类型。未修改模板、节点或保存适配。

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 经本机开发代理返回 HTTP 401，未取得当前模板。对照[模板说明](canvas-config.md#画布节点结构核对依据)、[类型](../../src/api/canvasConfig.ts)及[已有响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对图片和视频的身份、布局、状态、连接、输入与结果结构。节点适配保持原样，旧样例的 `inputs.skills` 不作为当前 `skill_refs` 的替代。批量测试使用这两类节点验证乱序返回、进度变化与终态清理，未调用真实生成服务。

### 合并查询的既有验证记录

节点结构核对依据：本轮请求当前 `node-templates` 先遇本机代理连接失败，沙箱外只读 GET 返回 HTTP 401「Token 无效」，未核对当前响应。已对照 `src/api/canvasConfig.ts`、[结构核对说明](canvas-config.md#画布节点结构核对依据)及已有真实快照 `src/page/canvaspage/fixtures/node-templates.http.json`：text/image/video/audio/entity 的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 与 group 壳、成员边界沿用现有协议；模板空 ID、null 坐标和空槽不用于补造查询结果。旧样例中的 `inputs.skills` 以当前 `skill_refs` 协议为准，本次不改变该适配。未触发真实生成、上传或转换。

验证入口为 `runner/canvasJobBatch.test.ts`、`runner/canvasJobs.test.ts`、`canvasHttpProtocol.test.ts`，覆盖批量请求正文、逐项完成与失败、慢请求／慢保存、队列增减、恢复、身份隔离、在途删除以及同批连接与历史。新增批量用例先在旧实现下复现十项发十次请求，再在新实现下通过。订阅只在节点身份／Job 绑定及画布身份变化时清理队列，布局拖动和 dirty 更新不触发全任务核对。

本轮实际验证：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/runner/canvasJobs.test.ts src/page/canvaspage/runner/canvasJobBatch.test.ts src/page/canvaspage/runner/canvasGeneration.test.ts src/page/canvaspage/runner/dag.test.ts src/page/canvaspage/canvasHttpProtocol.test.ts src/page/canvaspage/chat/chatJobEntrypoints.test.tsx src/page/canvaspage/chat/chatJobs.focus.test.ts src/page/canvaspage/chat/museCanvasAdapter.test.ts src/page/canvaspage/chat/museCanvasRun.test.ts`：9 文件、224 项通过。
- 订阅收敛及清单展示调整后，定向执行 `canvasJobs.test.ts`、`canvasJobBatch.test.ts`、`chatChecklistCanvas.test.ts`、`generationChecklistPresentation.test.ts`：4 文件、151 项通过，其中 126 项属于上述重复验证；清单旧尝试不能覆盖新 Job、缺失正式节点不造占位均通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 退出 0；相关源码、测试、三份功能文档 UTF-8 及文档本地链接检查通过。测试受原 Git 忽略规则管理，不强制添加跟踪。
- Vitest 首次受沙箱 esbuild 子进程 EPERM 阻止，在授权执行环境重跑通过。未运行全量测试、生产构建或真实生成服务联调；部分运行出现已有 WebSocket 端口占用提示，但定向测试正常结束。接口批量上限和当前模板仍待有登录态的环境核对。

## Chat 正式清单任务（2026-12-17）

Chat 在有效等待清单出现时用服务端 node_id 创建普通 image/video 任务空卡，复用原子导入及双端有序连接；受理回执只绑定这些正式节点。canvasJobs 的浏览器回执增加 requireExistingNode?:boolean（清单为 true，其余未定义），日志保留该标记，生成 HTTP 和节点保存无此字段。缺失目标不创建 Job 占位，节点换成重试的新 Job 后旧回执不回写。Chat 失败入口只定位原节点，真正重试调用本页的专用任务重试接口；Chat 保留原 attempt 历史。清单落位和取消清理见 [chatChecklistCanvas.ts](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)，占位与正式节点的聚焦差异见[批量新增的视口通知](#批量新增的视口通知)。

节点提示词不可编辑时，内联素材标签及其名称、缩略图统一显示禁用鼠标，解锁后恢复原样式；仅调整展示，不改节点结构或引用范围，见 [素材标签禁用鼠标](chat.md#素材标签禁用鼠标2026-12-14)。

@ 素材候选同步跟随本次触发字符，搜索时不跟随末尾光标；按用户最终要求只调整定位，保留内容高度与现有加载展示。实现与验证见 [@ 素材菜单跟随触发符](chat.md#-素材菜单跟随触发符2026-12-14)。

## 节点 Skill 引用发送（2026-12-14）

节点提示词、富文本正文和普通文本域的 `/` 菜单统一按触发字符定位，随画布平移、缩放及输入区滚动更新。菜单使用视口坐标，定位数据不写入节点或生成请求；实现、入口及验证见 [斜杠菜单跟随触发符](skills.md#斜杠菜单跟随触发符2026-12-14)。 加载采用骨架屏，弹窗固定 320px 高（受 45vh 与可用空间限制），切换加载、少量结果或空结果时不改变高度。

`CanvasGenerationNode.inputs.skill_refs` 替代完整 `inputs.skills`。`prepareCanvasRequestNode` 在最终正文与 @ 名称同步后平移 Skill 范围，只投影 key/name/range；未选择发送空数组。保存卡片包及 DAG 使用同一 inputs 字段，直接 text/image/video 生成不再要求完整目录条目。音频模板和保存共用该字段，音频直接生成仍未开放。

字段定义、交互、迁移边界及本轮验证统一见 [Skill 内联单选与范围](skills.md#skill-内联单选与范围2026-12-14)。

## 下划线协议迁移（2026-12-03）

canvasGeneration.ts 的 HTTP 正文改用 context.project_id/flow_id、capability_key，受理读取 job_id；查询使用 flow_id/job_ids，回写读取 result_graph 及下划线节点。成功媒体属性从 results[] 平铺读取。media_inputs.type 沿用原有必填声明、计数和提交校验，不从来源节点推断缺失值；存在的 range 仍校验 UTF-16；审核异步身份保护和冻结保存不变。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 执行入口收敛（2026-12-03）

删除只有测试调用的文本专用提交包装，文本测试直接调用生产通用入口 `submitCanvasJob('text', nodeId, promptDraft)`。原有草稿覆盖、模型原值、Skill 引用与范围校验、保存前置、错误和 Job 查询断言保留，不改提交、查询或结果回写逻辑。

`runNodeRemote` 仅接收 nodeId 与读取状态的 get，删除未使用的 set 参数及其专用类型。DAG 调度器的 set 仍用于节点状态更新，保留原参数、依赖顺序及失败传播；仅移除两处向远程执行器传递的多余实参。`nodeCapabilities.test.ts` 继续调用真实远程执行入口，`dag.test.ts` 保留上游完成前不发下游、失败阻塞和状态回写检查。

节点依据：本轮 GET `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理拒绝（HTTP 000），未核对在线响应。参照 `src/api/canvasConfig.ts`、[已有模板说明](canvas-config.md#画布节点结构核对依据)及已有测试样例核对 text/image/video 的提交结构与 audio 拒绝边界；不修改 nodeType/kind/source/groupId/position/size/status/connections/inputs/content，Entity/group 结构未调整。测试隔离网络，不触发真实生成。

本轮验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check` 均通过。`node node_modules/vitest/vitest.mjs run` 定向执行以下 7 文件、81 项全部通过：

- `src/page/canvaspage/chat/chatErrorPresentation.test.tsx`：8 项，真实通知入口、空消息、原文及 HTML 转义。
- `src/lib/models/useModelOptions.test.tsx`：1 项，真实目录订阅、模型选择与目录清空。
- `src/page/canvaspage/runner/canvasGeneration.test.ts`：34 项，实际通用提交入口、文本草稿、Skill／身份及失败行为。
- `src/page/canvaspage/runner/dag.test.ts`：3 项，依赖顺序、失败阻塞和状态更新。
- `src/page/canvaspage/nodeCapabilities.test.ts`：23 项，真实远程执行入口与未支持类型拒绝。
- `src/page/canvaspage/nodes/function/image-edit.test.tsx`：7 项，实际任务 modelKey 原值、上传前置、错误与清理。
- `src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx`：5 项，真实发送链路与错误通知。

另执行 `node node_modules/vitest/vitest.mjs run scripts/chat-reference-editor.browser.test.ts`，1 个真实 Edge 场景通过，覆盖查询后的菜单选择、删除、撤销和发送引用。共 8 文件、82 项不同用例；错误通知测试的 beforeEach 回调最初返回了 Vitest 工具对象，已改为空返回并重跑该文件及类型检查通过，未改生产逻辑。

本轮只删除旧菜单及迁移两个编辑器的查询导入，未增加 JSX／状态／事件职责，无需拆分现有组件。文档链接、UTF-8 和已删除标识的残留引用已核对。部分本地测试受既有 `.gitignore` 忽略，未改变跟踪约定；未执行全量单测、生产构建和真实后端联调。

## 公共任务中文错误（2026-12-03）

公共任务继续使用 `requestJson`，提交和查询必须分别指定 `task-submit`、`task-result`。无有效错误正文时提示“提交任务失败”或“查询任务结果失败”及 HTTP 状态；成功状态下正文不是有效 JSON 时提示“任务响应格式无效”，并保留原始解析异常。提交错误中的追踪号标签改为中文，`status/code/details/requestId/rawResponse` 诊断字段和嵌套上游错误提取保持。验证见 [API 清理验证](../engineering/requests.md#验证范围)。

公共任务的 `fetchPublicTaskResult(payload)` 只保留当前使用的 `/api/public/tasks/result` 路径（跟随 `API_BASE`）；已删除无人调用的 target 参数与 BFF 分支。提交和查询继续复用 `requestJson`，保留嵌套错误、状态码和 details，提交额外保留追踪号及原始响应摘要，不改变请求体或查询编排。实现与回归依据见[请求分支收敛](../engineering/requests.md#请求分支收敛2026-12-03)。

## 未调用的错误分类与引用读取清理（2026-12-02）

`taskErrorClassifier.ts` 保留 `resolveTaskErrorDisplay` 和 `buildTaskDiagnosticError`，删除无调用的 `isSafetyBlockedError` 及其专用嵌套对象、关键词读取函数；这是旧错误分类辅助，不是实际素材审核门禁。当前审核仍由素材审核编排与 `auditMaterials` 执行，错误文案、追踪字段和原始详情保持不变。

`nodeReferenceInputs.ts` 保留实际使用的引用图片收集，删除无调用的 `readNodeFirstFrameUrl/readNodeLastFrameUrl` 及其中的旧顶层帧字段回退。`canvasStore.runDag` 包装已删除；底层 `runFlowDag`、选中组执行和 `runSelected` 仍保留。验证与模板不可达限制见[第二轮函数级清理](../engineering/development.md#第二轮函数级冗余清理2026-12-02)。

## 旧拼图执行入口清理（2026-12-02）

当前 DAG 的任务执行统一调用 `runNodeRemote`。`runNodeMosaic` 及其专用处理已删除。[拼图工具](../../src/page/canvaspage/runner/mosaicRunner.ts)保留 `buildMosaicCanvas`，普通 TaskNode 挂载时已停止生成闲置预览。标题和副标题在同一张画布上各排版一次，确定画布尺寸后按原字体、行高和分行结果绘制。拼图与[参考板](../../src/page/canvaspage/runner/referenceSheet.ts)的加载及清理见[批量绘图资源](../engineering/resources.md#批量绘图资源)。

`assetReference.ts` 删除无调用的 `buildImageAssetResultItem`、`buildVideoAssetResultItem` 和仅供它们使用的 `AssetResultItem`；参考素材命名、别名和地址处理保留。`lib/orientation.ts` 删除无调用的 `normalizeOrientation` 和两组别名集合，仅保留执行器实际使用的 `Orientation` 类型，不改变现行参数读取。实际验证与模板核对边界见[函数级冗余清理](../engineering/development.md#函数级冗余清理2026-12-02)。

## Job 查询 Store 精简（2026-11-30）

`canvasJobStore` 保留展示、去重和固定节点归属所需字段，不复制结果节点数组，也不维护 `suppressed`。查询原始回执仍用于校验、投影及更新画布，删除保护仍由 `canvasJobIntent` 处理，终态不重复查询、同步错误停止查询、跨画布隔离和恢复日志均不变。

| `records[key]` 字段 | 类型／必填 | 含义与默认值 |
| --- | --- | --- |
| `jobId` | `string`，必填 | 服务端任务标识，调用方提供，无默认值 |
| `nodeId` | 可选 `string` | 固定节点任务查询通过后取 `CanvasJobItem.node_id`，此前未定义，无默认值。与原 Job 和媒体类型一起用于清单核对，不写入节点和恢复日志 |
| `kind`、`toolCallId` | 可选 `string` | 任务类别及工具关联；缺省未定义，合并时保留已有值 |
| `state` | 可选 `string` | Job 展示和终态去重；首次 track 为 `queued`，之后采用接口状态，协议枚举以 `src/api/canvasGeneration.ts` 为准 |
| `error`、`syncError` | 可选 `string` | 服务端失败消息与本地同步错误；缺省未定义，查询成功清除 syncError |

这些字段仅在浏览器内存中，`records` 初始为 `{}`，不改接口和持久化格式。结果节点身份从画布核对，已通过 Job 专项 103 项回归；完整验证与环境限制见[状态目录](../engineering/state-stores.md#无消费者状态清理2026-11-30)。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

## 未使用私有声明清理（2026-11-27）

`remoteRunner.ts` 删除无调用的 `clampInt`、`resolveActiveVideoTaskId`、两项未使用的视频时长常量和未消费的 `useUIStore` 导入；轮询函数仅移除 `ctx.data` 的局部解构。`mosaicRunner.ts` 移除未使用的地址判断及结果构建函数导入。任务参数、结果转换、轮询取消、超时和错误处理保持原实现；导出执行器及其 `set` 参数继续保留，不据未使用局部参数改动调用契约。节点模板未连通及本轮验证范围见[安全清理验证](../engineering/development.md#安全清理未使用声明2026-11-27)。

新增 Job 加载卡按回执顺序预留位置；查询完成乱序不会重排。首张正式卡片替换占位并保留最新位置／父组，已有节点更新不重新布局，额外根卡片使用共用批次布局。浏览器 Job 日志增加可选 `position: {x:number,y:number}`（预留画布坐标），用于刷新恢复；缺省仍按当前布局回退，内存 batch 和交互计数不写日志。占位通知一次、结果映射 ID，用户继续操作后改为主动定位。完整字段和边界见[新增节点放置](canvas-node-placement.md)。

## 任务新增与结果回写的位置

Job 回写先合并当前画布及同批结果，再移除找不到真实对端的 `connections.incoming/outgoing`，并同步运行态和原图字段。有效关系以下游 incoming 为准，只有 incoming 时同步来源 outgoing；只有 outgoing 时不恢复过期边。查询上游也会读取已有下游的 incoming，不以单次 query 批次判断节点是否存在。旧任务引用缺失节点不会阻断 query、保存或其他节点删除；有效引用与容器扩展字段保留，占位不作为持久化对端。此规则同样适用于包含该 Job 的撤销快照；首次加载与保存回读也容忍缺失对端和单边记录。字段、身份、版本和真实请求错误仍校验，已删除节点仍受迟到回执抑制。实现与验证见[缺失对端与单边连接容错](flows.md#缺失对端与单边连接容错)。

Job 界面占位使用预计展示外框。聊天有来源时，以落图时有效上游的整体右边界加 80、顶部对齐为首格，按回执顺序一行两个，横纵间距 80，遇阻在原列向下避让。刷新后新回执可从已有同源连线和末行坐标恢复下一格。无来源时同轮分段回执共享内存游标。恢复时保留日志坐标，无批次且无恢复坐标时仍局部避让。主卡保留占位的最新位置。额外根卡有实际入线时，`placeNewJobOutputs` 在同批有效边合并后按各自上游落位，快照复用新卡坐标。其余新增结果在聊天中按双列展开，非聊天使用双列网格并保留整批避让，组成员保留相对坐标。当前规则与验证见[新增节点放置](canvas-node-placement.md#批次与避让)。

`replaceNodeFromServer` 保留目标最新的 React Flow `position/parentId`，接口原始对象仍保存在 `data.graphNode`。重新生成、视频编辑／延长及图片编辑新增优先取实际入线，无入线时才取操作来源，按右侧双列续排并向下避让；图片编辑不再通过第二次位置事件覆盖创建结果。以上不改变生成请求或节点协议；适配、样例依据及未核对当前接口的限制见[统一摆放](canvas.md#新增节点统一摆放)。


实时 Job 在新增占位或真实卡片时通知画布，已有节点结果回写不触发。会话与其他任务均按[批量新增的视口通知](#批量新增的视口通知)在可见且可测量的首帧定位，后台和面板完全遮挡期间的新增在恢复后合并展示。`resumeCanvasJobs` 在既有作用域标明 `origin=restore`，由统一通知模块抑制聚焦；来源字段不进入 Job 接口、节点数据或任务日志。批量任务聚焦规则见[新增节点视口聚焦](canvas.md#新增节点视口聚焦)。

本轮立即通知时序、生产构建与浏览器回归结果见[简化验证](canvas.md#新增即聚焦的简化与验证2026-11-24)。

## 三类节点统一生成链路

“重新生成”按钮只通过画布事务建立空结果副本，等待用户在副本下方手动发送。创建与自动保存不进入提交状态，也不调用生成或审核；手动发送复用现有校验、保存与任务处理。音频生成仍未接入。详见[副本手动发送](node-actions.md#副本手动发送2026-11-27)。

文本、图片、视频下方操作区统一调用 `submitCanvasJob`，依次保存、从当前输入组装请求、调用 `generate/{kind}`、登记 Job、经 `jobs/query` 查询并回写完整卡片。每次主动发送重新读取当前模型、模式、参数和本次提示词草稿，生成新幂等键；删除文本旧请求缓存。业务提交失败不重放，查询异常立即停止，同一页面重复登记已查询失败的 Job 也不重启轮询；正常 queued/generating 仍每 3 秒查询，终态停止。公共鉴权层原有 Token 刷新机制不属于生成任务重试，本次未调整。

三类节点发送时按当前模型或模式目录投影节点已有参数键，值保留原始 JSON 类型，不检查是否属于 `options`，也不补默认值；视频仅在当前模型声明已有模式时发送该字段。切换模型清空上一模式和参数，选新模式后采用该层 `fixed/default`，无模式模型使用根层参数。空白节点创建采用当前目录声明的固定／默认值，无需模板逐项占位。发送按钮按当前层 `materials` 判断数量；提示词与参考素材继续执行各自协议处理。

2026-12-02：`CanvasGenerationParameters` 扩展为 `Record<string, CanvasModelParameterValue>`。`PARAMETER_FIELDS` 仅处理既有别名，其他当前目录键（例如 `quality/complexity`）原样提交，包含嵌套 JSON；不发送旧层残留参数，不把 `-1` 作为通用过滤条件。字段表、例子、特殊项和线上模板未取得的限制见[动态参数读写](models.md#画布动态参数完整读写2026-12-02)，定向测试覆盖原节点不变、深拷贝、原型同名键、false/0/null 及字符串时长哨兵。

提交和轮询异常在浏览器节点 `data.generationError` 保存 `{phase: "submit" | "query", message: string, code?: string | number}`。code 仅保留在原错误数据中，节点内容区不展示错误码；该对象不进入生成请求或持久化卡片。界面遇到该对象退出生成蒙层并解锁操作区，原 Job 的服务端状态保持不变，不将网络故障写成 failed。新发送清理本地错误，成功回写用完整节点替换；刷新只恢复尚未停止的 Job 查询；查询异常已记录停止原因时只恢复错误展示，不查询旧 Job、不重发生成。

服务端 failed 使用原 `status.error`，三类卡片统一显示错误说明 message，不单独显示 code；音频失败卡片同样展示原因，但尚未接入节点发送。提交异常、查询异常分别标为“生成提交失败”“任务查询失败”。没有完整卡片的 Job 占位也展示查询错误，不再一直显示生成中。可编辑的文本、图片、视频生成来源节点提供重试按钮，通过专用任务重试接口处理原任务；操作区发送仍按当前输入新发生成，均不会自动重试，Job 占位没有生成重试入口。共享 Job 的 Chat 状态同步显示已停止查询，避免误报正在重试。入口及音频边界见[失败重试](node-actions.md#失败重试与音频错误展示2026-12-10)。

`GenerationErrorContent.tsx` 的重试按钮采用与 `CanvasToolbar.tsx`“添加”按钮相同的紫色背景（`bg-violet-500`，悬停 `hover:bg-violet-600`），文字与图标为白色，并通过 `border-0` 去掉边框；文字前展示 Tabler `IconRefresh` 装饰图标（`aria-hidden`），提交中由 `AppButton` 的加载图标替代，避免同时显示两个图标。按钮局部使用 `transition-none` 即时切换悬停色，透明 1px 实线轮廓为小数缩放时的重绘保留边缘余量；不再对整按钮强制合成，避免文字缩放模糊。保留焦点环、加载与禁用状态及点击事件隔离，不修改通用 Button、其他按钮动画或节点数据；共用组件内文本、图片、视频生成失败的重试入口同步生效。

底沿闪动已通过用户动图逐帧检查和真实 Edge 对照复现：1.23 倍画布缩放、125% 像素比例下，旧过渡使底沿覆盖由约 0.42 短暂降到 0，结束后恢复，期间 DOM 与按钮位置、尺寸均未变化。仅取消过渡仍不完整：100% 像素比例下移出按钮时覆盖可从约 0.53 跳到 0.28；增加固定绘制层后覆盖稳定。`scripts/canvas-retry-hover.browser.test.ts` 复用真实错误卡片、NodeShell、React Flow 与项目样式，按实际设备比例截图并对底沿颜色归一化，区分正常变色与像素缺失；覆盖像素比例 1／1.25／1.5／2 和画布缩放 0.75／1／1.23／1.5，共 16 组、128 帧，并检查点击不拖动节点、键盘焦点与激活、加载单图标及禁用原因。命令与产物见[专项验证](../../.cursor/docs/testing-validation.md#画布重试按钮悬停专项验证)。此脚本遵循现有 `.test.ts` 忽略规则，未强制加入 Git；隔离展示测试不提交真实生成任务。2026-12-14 再次请求当前 node-templates 返回 HTTP 401，未核对当前响应；本次未涉及节点字段或数据适配。

本轮正式组件验证：上述浏览器用例与错误卡片 11 项现有单测共 12 项通过，底沿归一化覆盖最大变化约 0.00485，低于 0.04 的 RGB 取整容差；`git diff --check` 与修改文件 UTF-8 检查通过。未执行全量测试、生产构建或真实生成接口联调。

本次依据现有 `CanvasJobError`、`GraphNode` 与用户提供的真实失败回执；2026-11-24 当前 node-templates 请求返回 401「Token 无效」，未核对最新登录态模板。未新增后端节点协议字段；布局、服务端错误对象及结果仍沿用原协议。验证记录见[开发与维护](../engineering/development.md)。

### 失败内容居中展示（2026-12-16）

`GenerationErrorContent.tsx` 将错误图标、标题、原因和重试区纵向排列，在节点内容区内整体水平、垂直居中。重试按钮和查询阶段提示同样居中；按钮下方不单独展示“模型目录尚未就绪”等禁用原因，仍保留按钮禁用状态及原生悬停提示。长错误消息仍保留换行与纵向滚动。该共用布局作用于文本、图片、视频、音频失败内容及 Job 查询失败占位，沿用原有按钮显隐、加载和事件隔离行为。组件职责仍是独立的失败展示，无需另行拆分。

居中后的按钮落在新的小数坐标，原有 `transform-gpu` 在 0.75 倍缩放下仍出现首次悬停底沿覆盖变化；相同脚本对照原布局通过。最初补充 `will-change-transform` 稳定底沿，但这会使文字参与合成缩放；现已改用下节的透明轮廓处理。

本次只修改展示布局，没有新增或改写节点字段、请求和持久化数据。已对照 `src/api/canvasConfig.ts`、TaskNode／JobNode 调用及[节点结构核对依据](canvas-config.md#画布节点结构核对依据)；当前模板 GET 请求被本机网络代理拒绝，未取得当前接口响应，不能据此声称已完成当前节点协议联调。

验证：TypeScript 检查通过；现有错误组件单测与 `canvas-retry-hover.browser.test.ts` 共 2 个文件、12 项用例通过，浏览器覆盖 16 组缩放／设备像素比例、按钮悬停底沿、点击不拖动、键盘焦点与激活、加载和禁用。已检查真实组件截图的居中效果；未运行全量测试、生产构建或真实生成接口。

### 重试按钮文字清晰度（2026-12-16）

用户反馈按钮文字比同节点正文模糊。真实 Edge 对照确认：整按钮使用 `transform-gpu`／`will-change-transform` 时，文字参与合成缩放；取消这两个属性后，在相同字号、位置、画布缩放和设备像素比例下，文字恢复浏览器直接绘制的效果。新增文字区域像素回归在旧实现的 0.75 倍缩放、1 倍设备像素比例下失败，RGB 通道平均差异约 24.10（容差 1），能够识别仅检查底沿时漏掉的模糊问题。

按钮现移除上述合成样式，改用 `outline-1 outline-solid outline-transparent` 保留边缘重绘余量，并继续禁用颜色过渡；透明轮廓不占布局尺寸，也不替换原有可见焦点环。居中布局、紫色背景、文字字号、生成行为和节点数据均沿用现状，组件不新增独立职责。

`scripts/canvas-retry-hover.browser.test.ts` 增加 1.08 倍画布缩放，并将文字区域截图与取消额外合成后的原生绘制逐像素比较；现覆盖 4 种设备像素比例、5 种画布缩放，共 20 组，同时保留底沿覆盖、点击、键盘、加载和禁用检查。该现有本地脚本继续受 `.test.ts` 忽略规则管理，未强制加入 Git。当前模板请求仍被本机代理拒绝；本次只调整按钮 CSS，不改变节点结构，未核对当前接口响应。

本轮验证：完整 TypeScript 检查、上述浏览器用例及错误组件单测共 2 个文件 12 项通过，20 组文字像素与底沿覆盖检查均通过；已查看 1.08 倍缩放截图，diff 空白与修改文件 UTF-8 检查通过。未运行全量测试、生产构建或真实生成接口联调；临时绘制方案对照脚本已移除。

### 节点内容区隐藏错误码（2026-12-16）

`GenerationErrorContent` 删除独立错误码行及对应格式转换，只保留错误图标、阶段标题、错误说明和原有重试区，整体继续居中。文本、图片、视频、音频卡片及共用组件的 Job 查询失败占位同步生效；接口与浏览器运行态中的原始 `code` 保留，节点下方操作区的独立提示不属于本次调整。组件没有新增职责，无需进一步拆分。

本次仍依据既有失败样例、`src/api/canvasConfig.ts` 与[节点模板说明](canvas-config.md#画布节点结构核对依据)核对展示边界，不修改节点字段或适配；当前模板请求被本机代理拒绝，未核对当前接口响应。错误组件现有用例改为检查只展示 message、不渲染 code；浏览器回归禁用测试服务的热更新，避免其他工作区编辑触发整页刷新并打断像素采样。

验证：TypeScript 检查通过，错误组件与浏览器回归共 2 个文件 12 项通过，包含 20 组缩放／设备像素比例下的文字清晰度、底沿稳定与按钮交互；已查看无错误码的节点截图。diff 空白及修改文件 UTF-8 检查通过，未运行全量测试、生产构建或真实接口联调。

同日精简重试区：删除按钮下方的禁用原因段落，`runDisabledReason` 仍控制按钮 `disabled` 和原生 `title`，不改变模型未就绪时禁止提交的规则。现有浏览器用例已改为检查“模型目录尚未就绪”没有正文元素、按钮保持禁用及原有 title；TypeScript 检查及 2 个文件 12 项回归再次通过。当前模板 GET 仍被本机代理拒绝，本次不改变节点协议，未核对当前接口响应。

## 文本生成动作 ID

经用户确认，`POST /imagestudio/imgapi/v1/canvas/generate/text` 的 `capabilityKey` 固定提交 `text_generate`。文本 Try 点击只打开操作区，随后发送才发起生成。图片继续使用已登记动作 `run_node`；视频按 2026-12-18 用户确认的协议，使用本次请求节点的模式 `inputs.capability`，不再使用 `run_node`。

## 空图片、空视频下方发送

`TaskNodeBottomPanel` 发送调用 `submitCanvasJob`，分别提交 `/imagestudio/imgapi/v1/canvas/generate/image` 和 `/imagestudio/imgapi/v1/canvas/generate/video`。`canvasMediaGeneration.ts` 负责媒体请求适配；模型范围、供应商能力和默认值由服务端判断，文本与媒体共用当前节点参数原值及提交协调。

请求结构为 `{context:{project_id,flow_id},capability_key,graph:{nodes:[目标节点]}}`；图片的 `capability_key` 为 `"run_node"`，视频取目标节点的 `inputs.capability` 原值。Header 为 `X-Caller: front` 和本次操作的 `Idempotency-Key`。媒体请求逐字段投影节点、status、model、connections、content 和 media_inputs，不透传持久化扩展、旧 runId/nodeId 字段、整个图壳、浏览器布局或素材 URL。发送的 `graph.nodes[0].status.error` 固定为 `null`；原画布节点中的失败错误仍用于展示和保存。目标保留真实 `id/version/name/group_id`，必须为匹配路径的 task 节点。已有媒体结果不得清空后重发；queued/running 的运行态目标拒绝再次提交。文本、图片、视频均不缓存或重放失败提交；再次主动发送属于新操作，读取当前输入并使用新幂等键。

视频普通提交读取最终请求的 `node.inputs.capability`；快照／审核提交读取冻结的 `request.inputs.capability`。两者都在 `src/page/canvaspage/runner/canvasGeneration.ts` 组装外层能力，不重新读取后续模式编辑，也不按中文名称映射或补默认值。`src/api/canvasGeneration.ts` 的内部参数类型复用节点可选模式类型，HTTP 序列化逻辑不变。例如全能参考的请求片段为 `{"capability_key":"multi_reference_to_video","graph":{"nodes":[{"inputs":{"capability":"multi_reference_to_video"}}]}}`（省略其他必需字段，不是完整请求）。模式选择、节点内的模式及参数、素材引用、审核、保存、幂等键和任务查询回写保持原逻辑。

2026-12-18 结构核对：当前 `GET http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401「Token 无效」，未取得当前响应。本次依据 `src/api/canvasConfig.ts`、[节点结构核对依据](canvas-config.md#画布节点结构核对依据)及 `src/page/canvaspage/fixtures/node-templates.http.json` 的已有视频样例核对：模式位于 `inputs.capability`，选中值为 string；空模板的空字符串占位不作为发送默认值。视频节点的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 及结果结构不变，仅改变请求外层 `capability_key` 的来源。已有样例用于结构核对，不代表已与当前接口一致。

2026-12-18 验证：修复前，定向回归中 13 项视频模式断言因实际仍为 `run_node` 失败；修复后执行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/runner/canvasGeneration.test.ts src/page/canvaspage/runner/canvasMediaGeneration.test.ts src/page/canvaspage/runner/canvasMaterialAudit.test.ts src/page/canvaspage/canvasHttpProtocol.test.ts src/page/canvaspage/canvasGenerationState.test.ts --maxWorkers=2 --minWorkers=1`，5 文件共 139 项全部通过。覆盖文生视频、全能参考、首帧/首尾帧、视频编辑、视频延长的普通／快照提交，保存及审核期间切换模式仍提交冻结值，图片／文本的固定动作，以及原有参数、素材、状态和 HTTP 序列化回归。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。Vitest 首次受沙箱 `spawn EPERM` 限制，获准在沙箱外执行后完成；测试隔离真实网络。补充的两个既有测试文件仍受 `.gitignore` 忽略，仅在当前工作区验证。未执行生产构建、浏览器操作或真实生成请求。

2026-11-24 此次修改依据 `src/api/canvasGeneration.ts` 的单节点请求结构、`src/api/canvasConfig.ts` 的模板可空字段定义及已有失败卡片样例；只调整生成请求投影，不改变 Job 查询、画布运行态或保存卡片。当前匿名 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401「Token 无效」，未取得登录态模板。`canvasMediaGeneration.test.ts` 与 `canvasGeneration.test.ts` 定向测试共 39 项、`npm run typecheck` 通过；测试覆盖文本、图片、视频历史错误在新请求中变为 null，且原节点错误仍保留。测试文件受现有 `.gitignore` 规则忽略，仅在当前工作区验证；未对真实生成接口发送请求。

| 请求字段 | 类型与约束 |
| --- | --- |
| `capability_key` | string；文本固定 `text_generate`，图片固定 `run_node`；视频有模式时取请求节点的 `inputs.capability` 原值，无默认值。节点可选模式缺省时，外层同样由 JSON 序列化省略；不新增回退值、补模式或提交门禁 |
| `inputs.prompt` | 非空白字符串；原文提交，不裁剪正文 |
| `inputs.model` | 模板模型对象，发送时复制节点已有值，不补模型或版本、不按目录检查 ID |
| `inputs.capability` | 可选 string；文本、图片省略；视频已有非空值且当前模型声明该模式时发送。原投影规则不变，视频外层 `capability_key` 读取这一投影值 |
| `inputs.parameters` | 可选 JSON 对象，只投影当前模型／模式声明且节点已有的键，保留原值，不补默认值；别名之外的键动态提交 |
| `parameters.aspectRatio/resolution` | 生成协议定义为可省略字符串；前端发送时不复核类型 |
| `parameters.durationSeconds` | 生成协议定义为可省略整数或 null；前端不修改原值 |
| `parameters.enableAudio` | 生成协议定义为可省略 boolean；前端保留已有值，包括 false |
| `inputs.skill_refs` | 必填 SkillRef[]，空选择为 []；key/name/range 来源与范围规则见 [Skill 协议](skills.md#skill-内联单选与范围2026-12-14)，不发送完整目录条目或旧 skills |
| `inputs.media_inputs` | `{type,id,name,range?}[]`，type 为 text/image/video/audio/entity，id 为上游节点 ID，name 为必填非空字符串，允许重复 |
| `media_inputs[].range` | 可选二维整数数组，每个 UTF-16 区间 `[start,end)` 不能越界或切开代理对。有 Skill 时逐处覆盖 `@name` 且不得重叠。无 Skill 可保留一般正文定位。无定位时省略 |

文本、图片、视频发送读取当前模型目录，仅投影当前层声明且节点已有的参数键，值原样保留，包括 `false` 和 `null`。视频模式须由当前模型声明才进入请求；目录缺失、模型已移除或模式失效时不补旧参数，由生成接口处理模型身份错误。选择阶段的节点输入见[节点模型层级](models.md#节点模型层级与提交原值)。

一般模式保留已有 `media_inputs` 原数组顺序及独立业务槽位，例如 A/B/A 不重组为 A/A/B。未显式引用的入线素材按参考卡顺序追加，已有 upstreamReferenceOrder 仍按该排序稳定调整。`first_last_frame_to_video` 按当前参考卡顺序稳定排序，确保首尾帧与界面一致，不改持久化输入。逐项检查真实上游节点及 kind、对应入线、自引用、名称非空和同一 Entity 重复引用，上传占位或缺失来源仍拦截。

已有显式引用按来源节点 ID 关联，未绑定正文的同名项均保留原名。仅由入线新增的引用沿用来源节点 ID 作为 name 并省略 range。正文标签以已保存的节点 ID、完整名称和 UTF-16 位置恢复，不扫描正文中的资产 ID 或节点 ID 来补建绑定。

请求中的素材身份始终为上游 node.id。Entity 不从主视图、URL 或 assetId 拼装素材，后端按节点读取四视图。incoming.role 按已经核对真实类型的引用适配，满足 `(id,type)` 与 `(id,role)` 匹配，不修改提交前的画布边。首尾帧模式按 `media_inputs` 中图片的顺序，以第一张为首帧、第二张为尾帧；旧画布保存的 `upstreamReferenceOrder` 仍参与参考卡与请求排序，不再由卡片拖拽写入。前端不再提供角色下拉框，不把 `first_frame`／`last_frame` 写成素材 `type` 或生成请求的连线 `role`；服务端实际解释仍需真实样例联调。

首尾帧顺序依据已有能力配置中 `image.roles = ["first_frame", "last_frame"]` 及当前请求类型。此前媒体请求、素材收集、模型控件三组定向测试共 16 项通过，覆盖旧显式引用逆序、已有参考顺序回读、旧连线角色不被修改，以及连图后不显示素材角色下拉框。当前再次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得当前登录态模板；未运行真实生成。

画布先保存，受理后立即记录原画布 Job 日志；中途切换画布只登记日志，不污染当前画布。目标在受理期间被删除时登记删除意图，迟到回执不重建目标。恢复时每个节点只恢复最新 Job，旧任务终态不会遮蔽未保存的新任务，旧查询不能覆盖当前节点的新 Job。

查询及保存复用 `canvasJobs.ts`。Job 查询异常（含 notFound、回执身份不一致、缺少唯一卡片或成功选中结果）记录同步错误及节点运行态 generationError 后停止本轮查询，不退避、不重发生成、不伪造失败终态；已停止的查询在刷新后只恢复错误。正常 queued/generating 按既有间隔持续查询，终态停止。媒体回写前检查 flow/job/node/kind/state 一致性，全卡回写保留浏览器布局，成功展示选中结果并收起操作区。所有 Job 查询异常均停止，不再自动退避重试。结果字段原样保留，包括 size（生成接口单位 KB）和 urlExpiresAt；本次没有新增签名刷新、取消接口或进度百分比。

图片、视频 `failed` 回执继续按完整节点回写 `status.error`，映射为运行态 `lastError` 后由卡片展示 code 与 message；保存及刷新回读保留该对象，失败终态不继续查询。接口 code 为 200 仅表示查询成功，不能覆盖 Job 的 failed 状态。本次没有改变查询／保存协议，失败卡片的固定尺寸和交互见[图片与视频失败卡片](node-actions.md#图片与视频失败卡片)。

依据为用户提供的 2026-11-20 第 8–9 章协议、`src/api/canvasConfig.ts` 和已有节点样例。2026-11-24 再次使用 Node fetch 请求实际网关 node-templates，仍返回 401 Token 无效；未取得当前模板、模型目录和真实生成结果，不宣称真实联调通过。

2026-11-24 完整链路复核：`npm run typecheck`、`npm run build` 通过（保留既有大分包提示）。canvasGeneration 20 项、canvasMediaGeneration 9 项、canvasJobs 71 项累计 100 项定向测试通过，覆盖重复占槽原序、ID 前缀与无预览地址、UTF-16 代理对、字段投影、媒体失败不重放、查询异常停止、迟到回执及最新 Job 恢复。最后增加的恢复用例首次使用了当前 Vitest 不支持的断言，改用现有断言后复验通过。隔离生产预览 `canvas-toolbar-smoke.mjs --media-generation` 和 `--text-try` 均通过，`git diff --check` 通过。未运行全量单测或真实付费生成，首尾帧模式仍需真实服务验收；测试文件受仓库现有忽略规则影响，仅在工作区运行。

## 统一 Canvas Job 链路（本次实现范围）

单个和多个 Job 共用 `trackCanvasJob`，逐项立即登记并加载；同画布经 50ms 首批窗口及共用轮询合并调用 `jobs/query`，每项以自己的终态或查询错误独立结束。调度、取消与回写边界见[同画布合并查询](#同画布-job-合并查询2026-12-17)。重复登记保留查询状态和已有归属信息，重新进入画布时仍可重建未保存的加载卡。具体接入字段与批量验证范围见 [统一 Chat Job 回执](chat.md#统一-chat-job-回执)。

普通 text/image/video 的顶部运行、`run_node` 和 DAG 执行现已复用 `submitCanvasJob`。DAG 的调用设置 `waitForCompletion: true`，只在查询结束后检查上游是否成功，再推进下游；文本也参与执行依赖。尚未提交的下游不提前写 queued，保存不阻塞查询。携带姿势参考、遮罩或旧 image_edit 标记的路径仍保留原编辑执行，以免把旧 URL 引用静默丢弃；迁移该路径需要确认新接口的业务动作、尺寸参数及派生素材节点引用。

刷新恢复已删除 `Canvas.tsx` 的每 4 秒独立视频查询及 `CanvasApp.tsx` 的 `task_` 旧任务重启；只调用 `resumeCanvasJobs`。旧的 `syncGenericVideoNodeOnce` 已删除，视频不再因画布挂载向公共结果接口额外查询。回归由 `canvasJobs.test.ts` 覆盖各类型恢复，原 `nodeCapabilities.test.ts` 中针对已删除恢复函数的用例随之移除；其他旧主动执行入口仍待迁移。

续查使用 `proxy.config.ts` 的实际目标 `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates`，匿名请求返回 `401 Token 无效`。该结果替代此前对非配置域名的连接判断；当前浏览器无已登录页面，尚未取得模板和真实 Job 响应，不能报告真实联调通过。

`runner/canvasJobs.ts` 是 Chat 回执与节点下方发送共用的查询协调器。收到明确 `jobId` 时，先登记浏览器恢复日志并立即显示 `jobNode` 加载卡；若回执带现存 `nodeId`，则将该节点置为排队。随后同画布按 `{flow_id,job_ids:[...]}` 调用 `POST /imagestudio/imgapi/v1/canvas/jobs/query`，首批等待 50ms，后续每轮完成后等待 3 秒；单项查询异常记录同步错误并停止该项，整次请求失败影响该请求携带的有效任务；正常查询到服务端 `success`、`failed`、`cancelled` 后分别结束。Chat 轮次结束与画布保存均不阻塞查询。查询返回 `result_graph.nodes` 后按有效结果合并更新，浏览器只设置布局与选中态，`generating/failed/cancelled` 分别展示为 `running/error/canceled`；保存使用既有卡片包队列。没有卡片时保留加载卡，不拼造结果。详情见[Chat Job 回执](chat.md#统一-chat-job-回执)及[画布连接](canvas.md#job-节点与连接)。

节点下方文本、图片、视频发送已共用 `submitCanvasJob`：先保存当前画布，再向对应 `/canvas/generate/{kind}` 提交节点快照，拿到 `jobId` 后立即进入上述链路；音频下方发送仍未接入。普通顶部运行及 DAG 同样复用此入口；图片编辑及其他独立旧动作仍可能调用 `src/api/tasks.ts` 的公共任务接口，`/public/tasks/result` 尚未删除，不能把其旧请求直接改成 Job 查询。下文“文本单任务生成”和“任务进度与恢复”包含之前阶段的历史实现与验证记录，以上述当前范围为准。

本次当前节点模板 GET 因本机代理拒绝连接未取得登录态响应；本地定向测试只验证前端时序，真实生成、保存和刷新联调尚未通过。接口数据、浏览器运行态与持久化卡片包的边界见[画布配置](canvas-config.md#画布节点结构核对依据)和[卡片包](flows.md#四个接口与数据边界)。

执行上游图片引用时读取当前结果的 `httpUrl`，参考条展示 `thumbnailUrl`。文本使用当前选中结果或用户手写正文。Entity 按主体引用参与依赖计算，整组执行跳过主体。字段边界见[素材流转](canvas-resource-flow.md#候选预览与审核)。

节点操作区 @ 候选从直接入线读取。Entity 按 node ID 引用，名称取节点，主图读取 results[type=main]，不要求主体业务 ID 或为缺失图片补地址。节点提示词、会话和生成请求共用编号名称与范围映射；旧主体 ID 别名不再解析。

节点分组菜单现纳入直接入线且有有效服务端结果的音频；生成前的 `prepareCanvasRequestNode` 与编辑器共用该候选收集和 `nodePromptMaterials`，音频沿用原有 `type/id/name/range` 绑定，不新增请求字段。候选排序只作用于菜单副本，不改变生成前的素材池顺序或编号，详见[节点候选分类](node-actions.md#节点候选分类)。

## 本地派生媒体上传

`referenceSheet.ts` 的参考拼图和节点图片编辑导出统一调用 `uploadMediaFile`，使用显式单图策略，只取得新接口最终 URL 后提交依赖它的任务。参考图申请、传输或结果查询异常会向运行器抛错，停止本次生成或编辑，不再捕获后继续使用未上传图片；不切换旧接口或生成本地文件流成功结果。新上传结果的 `assetId` 直接用于新节点，旧资产列表仍只用于现有参考素材查询。`mosaicRunner.ts` 现仅提供预览绘制，不再保留独立任务上传入口。

上传协议、单位、场景限制及待联调事项见[公共媒体上传](../engineering/media-upload.md)。视频参考图从现有节点和引用中收集，已移除仅供空上传分支使用的独立类型文件。

## 调度与结果流

`runFlowDag` 从画布运行态选择任务节点，按依赖顺序和传入的并发数调度；`options.only` 可限制执行节点集合。它按当前节点 schema 排除 `text`、`entity`、设置 `skipDagRun: true` 的节点，以及带 `__canvasUploadPlaceholder` 的上传展示占位。参考上传的临时预览边因此不把占位加入待执行 DAG；已有真实媒体仍可由引用准备逻辑读取。上游依赖辅助函数另有按 schema 核心类型排除文本的判断。调度初始化将目标节点置为 `queued`、进度 `0`；检测到环则置为 `error`。

加载期连线的定向测试 `dag.test.ts` 验证上传占位保持排队展示，目标节点仍可进入实际执行队列；预览边的保存边界见[参考上传时序](canvas-resource-flow.md#从节点参考区上传)。

原有图片、视频和 DAG 任务由 `runNodeRemote` 执行；图片和视频请求公共任务接口，音频尚未接入时明确记录错误，不生成占位结果。文本节点下方的发送按钮另走 Canvas 单任务生成接口，详见[文本单任务生成](#文本单任务生成)。运行态状态与图文档状态的映射见 [画布](canvas.md)。

节点模型、能力与参数只写规范 `inputs.model/capability/parameters`；生成器从此输入转换现有任务请求，不维护 `canvasModelSelection`、`imageModel/videoModel`、`modelParameters` 节点镜像。自动能力、隐藏值、保存及未迁移素材路径详见[画布配置接口](canvas-config.md#当前执行与保存边界)。

普通图片生成和编辑都要求显式选择当前目录模型，缺失或失效时拒绝，不在执行时补默认模型。视频读取 `inputs.model.id`，生成参数读取 `inputs.parameters` 并保留原值。新提交校验当前模型、能力、连线素材与参数；已有任务查询不做生成前校验。

视频任务直接读取当前模型参数：duration_seconds=-1 原样提交，不再拒绝或替换成 5 秒；aspect_ratio=adaptive 原样提交，不追加旧方向、尺寸及规格键覆盖。自动时长 -1 在首页、Chat 与节点控件隐藏；adaptive 比例在三个入口均展示，两种原值均保留在请求中。未提供时长参数时不提交 durationSeconds；恢复既有任务无需重新补生成参数。自动时长不写成媒体结果的真实时长，结果完成后不重写生成时长字段。原有图片／视频任务端点仍为 /public/tasks；本地请求构造验证不等于后端生成验收。

## 文本单任务生成

### Chat 文本任务查询与恢复

Chat 的文本受理由 `chat/chatTextJobs.ts` 调用同一个 `queryCanvasJobs`，使用 `POST /imagestudio/imgapi/v1/canvas/jobs/query`、`X-Caller: front` 和 `{flowId,jobIds:[jobId]}`。前提是 Chat 创建的 Job 可被当前用户查询，且 queued/generating 阶段就提供一个完整 `resultGraph.nodes[0]`。缺失卡片、身份或版本不匹配时报错，不创建空业务节点；此条件尚未真实联调。

首张卡片保留服务端 id、version、nodeType、kind、source、groupId、status、connections、inputs、content；校验导入节点及连线后追加。查询卡片的 null 坐标和外框按现有 `computeContextAwarePosition`、`estimateNodeRenderSize` 建立本次画布布局，文本内容及素材结果尺寸不补值。后续完整卡片复用 `applyJobCard`，保持当前画布坐标、外框、版本和连线约束。查询内容有变化即回写，不只比较 state；终态停止。生成状态仍按 generating→running、failed→error、cancelled→canceled 投影，已有 TaskNode 显示加载和正文。

首次立即查询，正常间隔 3 秒；查询失败立即停止并展示错误，不把查询失败写成生成失败。目标 Job 缺失或卡片不合法时停止并提示。画布切换、身份切换、只读或删除意图使后续响应失效；本地查询停止不会调用后台取消。创建和更新标记 dirty，并在保存入口就绪时尝试静默保存，保存失败保留日志。

CanvasApp 加载后先从 Chat 日志恢复，再把这些 Job ID 排除出原 `resumeCanvasTextJobs`，避免两条恢复链路重复查询。已保存终态只恢复删除身份，不重新覆盖正文。首次查询前刷新依靠本地日志恢复，日志字段及范围见[Chat 文本 Job](chat.md#chat-文本-job-落图)。本次验证与当前模板 401 的限制也记录于该节。

### 画布节点主动提交

空文本节点单选后直接显示下方操作区，可填写提示词并点击发送；节点内的 `text_generate` Try 仍可进入生成交互。`TaskNode.tsx` 调用 `runner/canvasGeneration.ts`；它先保存当前画布，取当前节点构造单节点 front 正文，调用 `src/api/canvasGeneration.ts` 的 `POST /imagestudio/imgapi/v1/canvas/generate/text`。请求头包含 `Idempotency-Key`（UUID）与 `X-Caller: front`；同节点提交中的重复点击忽略。每次主动点击均重新读取当前输入并使用新幂等键，不缓存或重放旧请求。受理回执仅读取 `data.jobId`，将该 ID 写入节点任务身份并尝试保存。页面重载后，已保存的 queued/generating 文本 Job 会恢复查询；若受理后保存失败且页面刷新，尚未保存的 ID 无法恢复。

生成正文示例（接口数据；`version`、`model.id` 和节点身份取当前画布，示例值不是默认值）：

```json
{
  "context": { "projectId": "project-1", "flowId": "flow-1" },
  "capabilityKey": "text_generate",
  "graph": { "nodes": [{
    "id": "text-1", "version": 2, "nodeType": "task", "kind": "text", "source": "generate", "name": "文本", "groupId": null,
    "status": { "state": "idle", "jobId": null, "error": null },
    "connections": { "incoming": [], "outgoing": [] },
    "inputs": { "prompt": "生成一段介绍", "model": { "id": "configured-model" }, "media_inputs": [], "skill_refs": [] },
    "content": { "selectedResultId": null, "results": [] }
  }] }
}
```

| 请求字段 | 类型与条件 | 来源和约束 |
| --- | --- | --- |
| `context.projectId`、`flowId` | 必填 `string` | 当前项目与画布 ID；`sessionId` 本入口不提交 |
| `capabilityKey` | 必填 `string` | 固定文本动作 ID `text_generate`；值虽与同名模型能力一致，此字段按文本生成接口约定提交 |
| `graph.nodes` | 必填单元素数组 | 只含目标文本节点；不传旧图的 graph 元数据、坐标和尺寸 |
| 节点 `id/version/nodeType/kind/source/name/groupId` | 必填；版本为非负整数，`groupId` 为 `string \| null` | 保留当前节点身份和版本；类型固定 `task/text/generate`，缺少普通节点的 `groupId` 时拒绝提交 |
| `status` | 必填对象 | state 只提交 `idle/failed/cancelled/success`；`jobId` 保留当前值或 null，`error` 在新生成请求中固定为 null，不改原节点错误 |
| `connections` | 必填双数组 | 当前节点入线和出线；引用项为 `{id,role,order}` |
| `inputs.prompt/model` | 必填 `string` / `{id:string,version?:string}` | 提示词不可全空；模型 ID 必须已选择，不补默认值 |
| `inputs.media_inputs/skill_refs` | 必填数组 | skill_refs 为 key/name/range 引用数组，字段定义见 [Skill 内联协议](skills.md#skill-内联单选与范围2026-12-14)；素材项为 `{type,id,name,range?}`，有定位时 `range` 是按起点升序的 `[number, number][]`，必须与入线 `(id,role)` 对应。当前未完成绑定的上游连线会在前端拒绝提交 |
| `content` | 必填对象 | 保留当前 `selectedResultId/results`；文本允许历史结果 |

随后按 `{ "flowId": "flow-1", "jobIds": ["job-1"] }` 调用 `POST /imagestudio/imgapi/v1/canvas/jobs/query`，每 3 秒查询一次；查询无幂等头。结果信封的 `data.items[]` 包含 `flowId/jobId/nodeId/kind/state/error/resultGraph/createdAt/updatedAt`，`data.notFound[]` 包含 `{flowId,jobId}`。`state` 为 `queued/generating/success/failed/cancelled`；`error` 与节点 `status.error` 为 `null` 或 `{code:string,message:string,retryable:boolean,keys?:string[]|null}`。`resultGraph` 必须是只含一个完整节点的 `{nodes:[...]}`；其 `position` 和 `size` 叶子为 null。前端核对 Job、节点身份、状态与连线后，以当前画布布局和版本适配结果卡片，再用 `replaceNodeFromServer` 整体回写。终态停止轮询；网络查询失败停止并展示运行态错误，`notFound` 或卡片不匹配时显示错误并停止。本入口没有取消接口和百分比进度。

接口、运行态和持久化格式分别处理：生成与查询按上述 front 协议；浏览器运行态将 `generating/failed/cancelled` 映射为 `running/error/canceled`，`jobId` 投影到 `taskId`；画布保存仍使用完整卡片包，沿用当前画布版本与实际布局，不能直接保存查询返回的 null 布局。图片和视频的下方发送已使用 Canvas Job 链路；音频仍禁用。旧顶部动作与 DAG 仍使用公共任务链路，改接协议待确认。

依据为用户提供的《Muse Canvas接口文档》第 8–9 节及现有节点样例。2026-11-21 本地请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得登录态响应，不能据此确认当前模板一致。文本定向测试 3 项、TypeScript 检查、production 构建、`git diff --check` 和隔离浏览器 `--text-try` 通过；浏览器接口均为 Mock，未联调真实生成服务。新测试文件 `canvasGeneration.test.ts` 使用仓库约定的命名，但受现有 `*.test.ts` Git 忽略规则影响。文档指出 `CANVAS_GENERATION_ENABLED` 默认关闭、依赖未配置可返回 503；无 skills 且服务端 `use_lc=false` 的文本任务会原样保存 prompt。

远程执行的图片节点种类只有 `image`；普通图片节点的编辑结果可设置 `taskKind: 'image_edit'`，运行器按参考图及任务参数调用图片编辑模型，`imageEdit` 仍是模型类别而非节点种类。`collectBoundReferenceUrls` 只从明确的 `media_inputs[].id` 读取直接入线，核对类型及原始正文范围后取得素材地址。不会扫描合并后的提示词查找同名节点或资产 ID。图片编辑的参考板可为无节点的工具图显示序号，序号不参与画布绑定。角色卡索引、角色名匹配、自动注图、角色风格锁定与成功后角色卡回填均已移除。场景、道具和其他通用锚点仍可参与素材引用。`character` 或 `imageEdit` 旧节点没有迁移或执行兜底。

前端已删除 `/api/tasks/stream` 的订阅、事件解析和画布事件处理，不接替代接口。节点状态、进度和日志由现有执行器及结果查询更新；聊天 SSE 独立保留，详见[任务进度与恢复](#任务进度与恢复)。

只接受当前注册的 `text / image / video / audio` 节点类型，不把旧裂变、拼图、合成视频或语音类型映射为当前节点；没有调用入口的图像裂变执行器及配套图片拆分、结果猜测和转存函数已删除。

脚本节点已从 schema 删除。DAG 初始化在写入执行状态前校验任务节点的注册类型，未注册类型直接报错。远程执行在构建上下文时查询当前 schema，文本直接返回，其余仅允许图片和视频；未注册或其他不支持远程执行的类型记录错误，不发送请求。

远程执行已删除默认 `task` 类型、`prompt_refine` 任务映射兜底、`runAutoChat` 包装、文本模型选择、文案供应商推断、文本结果累计及成功文案预览。图片执行入口为 `runImageTask`，始终提交图片任务；未返回图片时进入错误状态，不回写文字作为替代结果。整个模拟执行器已删除。视频参数的旧脚本字段与默认值已删除；提示词中的脚本正文和 Agent 阶段 `script_breakdown` 保留其实际业务语义。

再次清理验证：类型检查、7 个文件共 41 项单测及关闭内置 Mock 的 production 构建通过。新增回归覆盖远程入口对未注册类型设置错误且不请求任务，以及无效创建类型不能通过配置或同名复用绕过校验。生产预览的隔离接口检查通过四类节点创建、1440/390/320px 菜单和现有工具栏回归，无页面异常；扫描 340 个源码、公共资源、辅助脚本及生产文件，已删除节点与兜底的专用标识无残留，文档 UTF-8、链接与 diff 空白检查通过。真实生成服务、图片结果及无图片响应未进行线上验收，构建仍有大分包提示。

## 任务请求与结果

公共任务的原始提交与结果查询位于 `src/api/tasks.ts`，通过 `src/api/client.ts` 的 `requestJson` 调用 `apiFetch` 并统一抛出 HTTP 错误；提交时的错误追踪号、详情和原始响应摘要仍供节点诊断使用。各画布入口直接调用原始任务接口，HTTP 失败直接抛错，不切换提交端点。请求统一使用[请求封装](../engineering/requests.md#输入身份和错误字段)从 `access_token` 设置 Bearer 与页面路径。画布的运行态 token 仍用于决定是否启动视频定时恢复。

`runPublicTask` 输入示例：

```json
{
  "request": {
    "kind": "text_to_image",
    "prompt": "绘制示例场景",
    "width": 1024,
    "height": 1024
  }
}
```

| 字段 | 类型 / 条件 | 含义与约束 |
| --- | --- | --- |
| `request` | 必填 `TaskRequestDto` | 具体任务输入 |
| `request.kind` | 必填枚举 | `chat / prompt_refine / text_to_image / image_to_prompt / image_to_video / text_to_video / image_edit` |
| `request.prompt` | 必填 `string` | 任务提示词 |
| `request.width`、`height`、`steps` | 可选 `number` | 尺寸与步数；DTO 未定义统一默认值或数值范围 |
| `request.extras` | 可选 `Record<string, any>` | 任务扩展参数；按实际调用方解释 |

任务仅提交 `/public/tasks`，包含 504 在内的失败直接抛出；已删除 `/public/draw`、平铺请求 DTO 与自动替代提交服务。前端使用的响应为 `{ result: TaskResultDto }`，不读取或依赖服务端可能附带的供应商信息。

| `TaskResultDto` 字段 | 类型 / 条件 | 含义 |
| --- | --- | --- |
| `id` | 必填 `string` | 任务标识 |
| `kind` | 必填 `TaskKind` | 任务种类，同请求枚举 |
| `status` | 必填 `queued / running / succeeded / failed` | 任务状态；不同于界面节点的 `success/error` |
| `assets` | 必填 `TaskAssetDto[]` | 生成媒体；每项必填 `type: image / video`、`url: string`；图片与视频任务结果只接受 HTTP(S) URL 或同源根路径，不接受 blob/data 地址，不在客户端转存未托管结果 |
| `assets[].thumbnailUrl`、`assetId`、`assetRefId`、`assetName` | 可选 `string \| null` | 缩略图和资产身份信息 |
| `raw` | 必填 `any` | 服务端原始结果，未统一约束内部字段 |

任务流专用的事件 DTO 已删除。结果查询继续返回 `TaskResultDto`，没有增加替代事件格式或修改持久化图字段。

提交请求等待期间不按定时器伪造百分比；视频从 `0` 开始，图片多次采样仅按已完成样本及当前样本的服务端进度计算总进度。视频查询直接使用实际百分比，不再补 5%／10% 的起步值或压缩到 95%。图片刷新恢复的空函数及画布定时调用已删除；现有定时恢复只处理已实现的视频任务，不宣称支持图片恢复。

视频结果只读取 `assets` 中明确标记为 `video` 的托管地址，不借用图片结果，也不从 `raw.video_url`、旧 results 或 HTML 中提取地址；没有有效视频时明确失败。任务身份只读取当前 `id`，新视频缺少缩略图时保持为空，不沿用上一次视频的缩略图。

执行器不再调用没有服务端实现的语义资产／视觉引用“保存”函数，不生成本地语义资产 ID 或写入假同步状态。节点锚点仅来自当前 `anchorBindings`，协议来源和绑定动作见[节点按钮说明](node-actions.md)。

## 源码与验证重点

调度动作接收的可写节点引用使用 React 19 `React.RefObject<T>`；执行、取消和远程任务协议不因引用类型更换而变化。

- [DAG 调度](../../src/page/canvaspage/runner/dag.ts)、[远程执行](../../src/page/canvaspage/runner/remoteRunner.ts)、[任务原始接口](../../src/api/tasks.ts)、[公共 HTTP 错误](../../src/api/client.ts)。
- [节点引用准备](../../src/page/canvaspage/runner/nodeReferenceInputs.ts)、[提示词组装](../../src/page/canvaspage/runner/promptAssembly.ts)、[视频输入准备与请求组装](../../src/page/canvaspage/runner/remoteRunner.ts)。
- 未使用的 Agent pipeline 创建与执行请求封装已移除；相关 DTO 仍见 [API 类型](../../src/api/types.ts)，不表示本仓库实现了独立页面或服务端接口。
- 修改时验证依赖顺序、执行范围、环、上下游失败、引用资产及结果回写；改变任务字段时同步核对 [聊天](chat.md)、[模型](models.md) 和 [资产](assets.md)。验证不触发真实付费生成。

任务身份和结果回写后的 `trySilentSaveProject` 触发画布自动保存队列。执行器不等待落盘后再轮询任务；保存 Promise 的失败由画布保存状态提示并保持 dirty，不产生未处理的异步异常。任务节点的卡片包和版本规则见[流程](flows.md)。

[节点能力测试](../../src/page/canvaspage/nodeCapabilities.test.ts)覆盖旧类型拒绝、当前提示词编辑、音频执行报错、图片任务返回 data 地址时明确失败，以及视频拒绝旧 raw／图片／内嵌结果、真实零进度、模型缺失报错和正常视频恢复；模拟执行器和 `mockOutcome` 字段没有运行时代码入口。[请求测试](../../src/api/client.test.ts)验证 504 只提交一次原任务请求，不调用替代端点。


## 统一组件实现

`GenerationOverlay` 共用加载层服务于任务提交／排队／生成和图片／视频的预览等待；预览只通过可选 `label` 替换文案，复用原图标、文字、布局和默认背景，不修改执行状态。具体展示及验证见[画布加载样式统一](canvas.md#图片视频生成与预览高度保持2026-12-15)。空任务节点下方操作区不再渲染 `StatusBanner` 的“执行错误”文案与诊断详情；失败状态及错误数据仍由执行器记录，任务请求、结果写入和保存逻辑不变。

共享规则见 [样式说明](../less-styles.md)。类型检查和 Mock 界面检查不代表真实后端或外部服务验收。


## 导入维护

此前导入整理移除了模拟执行器的 StateCreator 类型绑定，以及远程执行器未调用的 composeLabeledReferenceSheetBlob / collectOrderedUpstreamMediaSources 导入；模拟执行器现已整体删除。导入的引用分析及验证边界见 [开发与维护](../engineering/development.md#未使用导入维护)。

## 本地共享源码

执行器的绑定规范化、参考图收集及机位/灯光提示词拼接已改用本地 `@aideaon/flow-anchor-bindings` 与 `@aideaon/image-view-controls`；旧结构化图片提示词转换器与对应共享包已删除。实现及验证覆盖见 [工程说明](../engineering/development.md#aideaon-共享源码)。本次调整模块来源与名称，沿用现有数据字段和接口请求格式。

## 图片提示词统一为文本

执行器直接读取当前 `data.prompt` 与模型配置，不解析旧结构化提示词、转换别名或在执行前补写旧字段。原图与运行态合并不做旧供应商字段过滤；输入字段由当前图协议和实际控件决定。

当前文本字段及保存约束见 [画布说明](canvas.md#普通文本提示词)。普通提示词润色使用的 `prompt_refine` 任务协议保留；删除的是 JSON 编辑器的专属调用，图片/视频生成请求格式与引用处理保留。

## 已删除的生成参数

本地任务 DTO已移除负向提示词、随机种子与提示词强度专用字段。视频执行器的声音布尔值、预处理结果字段、执行选项和 extras 输出已删除，任务使用服务端模型的默认行为。`runPublicTask` 与节点 API 动作沿用普通请求流程，不增加旧字段过滤、参数迁移或其他专用重试兜底；提交失败直接返回原 HTTP 错误。

图片执行入口不再转换结构化提示词，也没有图片/视频共用的删除参数清理包装或清理日志。删除范围及通用协议边界见 [节点能力配置](../node-capability-config.md#已删除的生成参数)。

## 任务进度与恢复

2026-11-14 按确认范围彻底删除前端任务 SSE；此前暂缓删除并等待替代协议的计划已取消。`tasks.ts` 只保留公共任务提交、结果查询和共用 DTO，`Canvas.tsx` 不再建立任务流连接或按推送更新状态、错误与日志。删除不涉及服务端路由，也不新增替代订阅或提高轮询频率。

- 图片与视频继续提交 `/api/public/tasks`；受理结果为 `queued/running` 时，现有执行器使用 `/api/public/tasks/result` 查询进度和最终媒体，分别沿用 2.5 秒与 3 秒的循环等待间隔。图片编辑动作另有既有查询流程。
- 画布保留有 Token 且非只读时的 4 秒视频恢复检查、同节点查询互斥及卸载清理。图片刷新恢复能力不在本次新增范围，不能把删除任务流视为补齐恢复。
- 任务流独有的推送消息和实时百分比不再显示；提交尚未返回或查询没有进度时，保留现有状态，不生成假进度。执行器自身日志、取消、失败／超时与结果回写继续保留。
- 聊天提交、事件续接、取消及媒体落图沿用独立聊天 SSE 和公共结果查询，见[聊天说明](chat.md)。节点状态、进度及任务 ID 字段仍用于运行和保存，无需数据迁移。

`Canvas.tsx` 本次只删除无界面的订阅及事件处理，未新增 JSX、状态职责或组件；保留相邻视频恢复的生命周期，不顺带拆分存量画布界面。

回归脚本移除该接口的成功响应夹具，检查进入、生成、刷新及切换画布时零请求，并覆盖排队图片通过两次结果查询成功落图和保存。验证命令与实际边界见[开发与维护](../engineering/development.md#前端任务进度订阅删除)。

本次供应商清理使用 `/public/tasks` 和 `/public/tasks/result`，删除图片 504 后的替代提交端点，不新增任务路径或替代重试策略。请求 DTO 已去掉 vendor/vendorCandidates；所有路由由服务端决定。视频恢复按当前节点的 taskId/status 判断，原有运行标识及作用域保护继续拒绝过期结果。请求日志不再生成供应商标签或伪造 vendor:auto。

定向验证覆盖提交失败不切换端点、公共模型选项、图往返、当前文本内容和聊天媒体查询；聊天媒体夹具按实际浏览器运行态 imageResults/imageUrl/assetId 和节点 data 删除抑制入口校正，结果断言不混用持久化图的 content/status 对象。真实任务接口未进行付费生成验收。

参考板与拼图上传显式 isCanva=false，使用 items 顶层媒体地址；不解析服务端图结构，不新增节点导入。 协议见[公共媒体上传](../engineering/media-upload.md)。

## 完整任务节点写回与接口缺口

图片、视频、拼图和图片编辑已经删除 `convertTaskResults` 的结果抽取／合并路径，改用 `convertTaskNode`。该函数只调用已有 `/asset/v1/nodes/convert` 并读取 `data.nodes`，未猜测新的任务接口或响应字段。一次任务必须返回一个完整 node，其 `content.results` 包含本次全部素材；覆盖已有任务时 `id` 必须等于目标 ID。返回多个资产节点、不同 ID 或缺少结果时直接报告协议问题，原节点内容不变。

`canvasStore.replaceNodeFromServer` 原子替换完整节点及其运行态投影，包括名称、输入、状态、全部结果、版本、坐标、组归属和原始尺寸。节点及容器的附加字段保留；不合并旧业务字段，不从任务外层状态填 `node.status`。仅浏览器 `runToken/canceled/logs/museTaskId/museSessionId` 可延续。改变关系时仍须两端引用一致；需要改变另一端的动作应返回完整 graph，前端不造对端引用。单节点动作 `/canvas-graphs/{graphId}/nodes/{nodeId}/actions/{actionId}` 共用此入口，并拒绝跨画布迟到结果。

| 回写数据 | 使用方式与约束 |
| --- | --- |
| `data.nodes` | 单任务必须恰有一个完整任务节点；不选择第一个或合并多个节点 |
| `node.id` | 更新时必须匹配原任务 ID；前端不改写 convert 的资产节点 ID |
| `node.version` | 必须有非负整数；缺少时报错，不补 0 或借旧节点版本 |
| `node.position` | 更新已有任务须提供数值 x/y；无默认坐标，不沿用旧坐标补缺 |
| `node.status` | 原样消费，包括 `{}`、null 子字段；不由外层 succeeded 构造 success |
| `node.content.results` | 后端返回完整结果集合，含全部请求素材和后端希望保留的结果 |
| `node.inputs/content/connections` | 完整容器及附加字段原样保留，不用之前节点补齐 |

用户的 `结构总结.txt` 中 convert 返回的是独立资产节点；`PublicFetchTaskResultResponseDto.result` 当前仍只有 `assets[]`。因此按这些真实样例进行原任务覆盖，会明确报告 ID 不一致，多结果返回多个 node 也会被拒绝。这是尚待后端满足的完整任务 node 协议条件，不能将隔离测试通过当成真实生成回写可用。生成的资产仍由任务服务保存，前端没有伪造完整任务节点，也没有保留旧结果拼接分支。图片尺寸编辑覆盖单镜头同样要求完整原任务 node；仅返回新上传节点时不再抽取该结果覆盖原镜头。

视频执行只读取当前 inputs 的方向及 returnLastFrame；不推断默认横向，不读取或输出 `return_last_frame` 别名。模型比例、分辨率的 null／缺省状态保留，未提供值不替换为空字符串；用户发起执行产生的排队、取消及错误反馈属于运行状态变化，不用于修复后端 node。

## 配置层前置校验删除

`runNodeRemote` 不再调用画布配置的模型／能力／素材／参数检查器；视频参数读取不做时长范围检查，模型适配不做目录资格检查，直接读取规范输入。`-1` 与 `adaptive` 保持原始类型提交。既有任务服务、媒体上传、参考图处理和恢复查询仍沿用各自协议，本次未切换生成接口。配置数量限制由控件展示，后端处理实际业务校验。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](canvas-resource-flow.md#本次严格节点复核验证)。


文本操作区的生成提示词现在为本地草稿，`submitCanvasJob('text', nodeId, promptDraft)` 保存画布正文后，仅在 front 请求快照中将 `inputs.prompt` 替换为该草稿，不通过输入事件改写节点。已有无草稿调用保留读取节点 prompt；回执未知后再次主动发送也使用当次草稿，不重放首次正文。Job 查询没有结果时保留画布原手写 prompt；有结果时整体回写服务端结果，节点正文按 `selectedResultId` 展示，编辑和刷新规则见[文本正文](canvas.md#文本正文与生成提示词)。本次未新增接口字段，模板在线核对因本机代理拒绝连接未完成。

## 生成链路复查：参数、参考与刷新

三类节点共用 `prepareCanvasRequestNode`（位于 `canvasMediaGeneration.ts`）的字段投影和参考素材校验。模型参数只复制当前目录层级声明的键及节点已有原值，不执行参数类型或选项校验。文本和图片省略请求 `inputs.capability`；视频仅发送当前模型声明的已选模式。文本参考入线转为 `media_inputs`，显式引用保持顺序及独立业务槽位；断线、类型不符、上传未完成与无效定位仍按参考素材协议拒绝，不补素材 URL。

查询异常后主动新发使用当前输入及新幂等键，仅请求快照的 status 设为 `{state:"idle",jobId:null,error:null}`；接口禁止将旧 queued/generating 作为新请求状态。这是新任务身份初始化，不修改旧持久化任务的状态，不填充模型参数。保存等待期间同时核对 projectId 和 flowId，切换画布后不提交到旧作用域。

浏览器 Job 日志在原身份字段外增加可选 `queryError: {phase:"query", message:string, code?:string|number}`，保存查询停止原因。旧日志缺少 queryError 时仍按正常未完成任务恢复；有该字段时刷新仅恢复 generationError 展示，重复回执不启动查询。该字段仅在本地 Job 日志中持久化，不进入后端节点、生成正文或 nodes/save。删除意图仍优先，不恢复已删除节点；同节点仅恢复最新日志，新 Job 不受旧停止标记影响。存储失败仍由既有日志保存提示告知，无法保证浏览器拒绝存储时跨刷新保留停止标记。

失败文本刷新后单选即可编辑和再次发送，清理错误后操作区继续保留；卡片大小不变。2026-12-10 增加与发送共用入口的失败重试按钮，具体门禁和验证见[失败重试](node-actions.md#失败重试与音频错误展示2026-12-10)。原字段依据是用户提供的第 8–9 章与真实回执；当时 node-templates 复查返回 401，未取得登录态模板，本次模板访问限制见上述链接。

## 重新生成的提交状态与输入快照（2026-11-25）

历史记录：2026-11-27 已取消重新生成后的自动发送，以下自动发送时序不再由该按钮触发。当前手动发送和审核边界见[副本手动发送](node-actions.md#副本手动发送2026-11-27)。

`regenerateAction → runAction → submitCanvasJob` 通过可选 `saveSnapshot: true` 进入快照路径。同步建立副本后立即设置独立的 `useCanvasSubmissionState`，TaskNode 订阅对应项目、画布、节点和类型的请求，卡片正文显示“提交中”，已展示的底部发送按钮禁用并显示加载。提交状态不存入节点或撤销历史，因此撤销、重做、复制及保存回读不会复活已结束的提交反馈。

| 浏览器运行态／调用参数 | 类型、默认值与约束 |
| --- | --- |
| `NodeActionContext.saveSnapshot`、`submitCanvasJob` 的同名选项 | 可选 boolean；缺省走原普通保存路径，仅重新生成传 true；不属于生成 API 或节点协议 |
| `useCanvasSubmissionState` 的作用域键 | [canvasSubmissionKey](../../src/page/canvaspage/runner/canvasGeneration.ts) 返回 `JSON.stringify([projectId, flowId, nodeId, kind])`，生成、重试、操作区与卡片按同一顺序区分不同画布上的同名节点 |
| 对应键的值 | `isCanvasSubmissionLocked` 按键是否存在判断占用。`true` 展示提交层，`false` 用于任务重试或已受理后继续等待。生成和重试在各自的 `finally` 中调用 `releaseCanvasSubmission`，只移除本次占用的键 |
| 展示用 `status="submitting"` | 仅组件派生字符串；不加入后端 status.state 枚举，不保存到画布 |

按用户确认，生成请求使用点击时的输入快照：提示词、模型及版本、模式、参数、Skill、按上游连接生成的 media_inputs 和连接顺序在第一次异步等待前完成校验与深拷贝。保存使用同时冻结的画布快照，包含上游素材当时的结果；保存期间编辑副本或上游不会改变本次输入。保存和回读成功后，只从 `saved.data.graph.nodes` 读取该副本的数字 version 更新请求，不再重新取当前节点参数；缺少版本直接报错，不猜版本。字段投影和模型参数筛选沿用既有生成请求规则。

保存与生成受理共用一项串行工作，后续无关保存不阻塞本次发送，也不能在受理前改写已保存的上游引用；具体调度见[画布快照保存](canvas.md#重新生成的快照保存时序2026-11-25)。保存失败不调用生成接口，展示已有提交错误并结束加载；保存期间目标被删除或画布切换则取消尚未发出的生成。生成请求已经发出后发生切换，迟到 jobId 仍登记原作用域；目标删除仍使用现有删除抑制规则。收到 jobId 后立即退出“提交中”，显示原有排队／生成状态，DAG 等待终态不会延长提交反馈。其他发送入口保持原有读取最新输入与静默保存等待语义。

本次依照用户提供的完整模板和 `src/api/canvasConfig.ts` 核对 text/image/video/audio 的 nodeType、kind、source、groupId、position、size、status、connections、inputs、content 及结果形态；没有改动协议字段、结果适配或音频接口范围。2026-11-25 当前模板请求被本机代理拒绝，未核对当日在线响应；本次验证范围与结果见[节点动作验证](node-actions.md#本次提交时序优化验证2026-11-25)。

## 节点生成前人脸审核

图片／视频节点的 `submitCanvasJob` 按模型 ID 与节点类型共同匹配目录，仅 `require_face_audit === true` 触发；不根据名称、供应商推断。按钮、Enter、重新生成副本的手动发送、经此入口的运行和 DAG 共用门禁；音频仍未接入节点发送协议，文本保持原路径。目录或模型缺失时不自行推断审核要求，节点输入框已有目录／模型门禁仍生效。

执行顺序为：建立提交锁 → 深拷贝本次节点请求及完整画布快照 → 审核请求 `inputs.media_inputs` 对应的源节点 → 入批素材全部通过 → `saveCanvasSnapshot` 保存及回读版本 → 提交生成。审核时尚未调用本次快照保存或生成；画布原有自动保存独立运行。普通保存期间若最终模型变成需要审核的模型，也转入同一快照路径。审核与保存不重新取后续编辑；用户修改源结果不会把未审的新素材带入本次生成。

`runner/canvasMaterialAudit.ts` 从提交快照收集引用、回写成功字段并处理取消。调用 `chat/chatAuditMaterials.ts`，按最终模型判断是否审核。普通图片和视频只读取当前选中的结果，Entity 按 `main`、`triple` 分别处理，音频和文本不送审。已登记的项和当前目标缓存中已成功的地址跳过。同一 GS 地址出现在多个槽位时只审核一次。

批次创建、立即查询、每 2 秒／最多 60 次轮询直接复用 `registerChatAssets`；只按本次 URL 对应 `SUCCESS` 放行，不用 `allReady` 替代。失败、超时、响应异常阻止生成，保留提示词及素材，释放提交锁；下一次主动发送只重审失败或未完成地址。审核通过后自动继续，保存／生成失败仍走既有错误展示，不自动重发。

### GCS 存储地址审核

批次使用 `storageProvider: 'GCS'`，`items` 仅包含去重后的 `gs://` 存储地址。未登记的素材缺少 GS 地址时跳过该项，不使用 HTTPS、封面或缩略图补齐，不写通过标记。没有待审地址时不创建批次，继续原保存与提交流程。混合引用只等待已入批的素材。字段约束与请求示例见[节点素材注册接口](../engineering/requests.md#节点素材注册接口)。

| 数据边界／字段 | 类型、来源与约束 |
| --- | --- |
| 节点 `content.results[].url` | `CanvasResult` 可选 `string \| null`，无默认值。普通媒体取 `selected_result_id` 匹配的结果，Entity 取各自的图片结果。存储地址保持后端原值 |
| 节点生成使用的 `AuditMaterial` 的 `storageUrl` | 可选 `string`，无默认值，来自当前结果 `url`。仅以 `gs://` 开头的字符串参与审核 |
| Entity `auditViews[].url` | 与节点结果的 `url` 同源。按图片分别读取，单个视图成功不代表整个主体通过 |
| 浏览器 `byUrl`、`successUrls` | 分别为 `Record<string, ChatAuditResult>` 和 `Set<string>`。使用完整 GS 地址，与回执中的 `source_url`（兼容 `sourceUrl`）精确匹配。仅在当前作用域内复用，不持久化 |
| 节点 `http_url`、附件 `url` | 可选 `string \| null`，用于原文件预览等既有用途。HTTPS 签名变化不影响同一 GS 地址的去重、状态展示或成功回写 |

`EntityAuditPopover` 按视图的 GS 地址读取状态。`mergeAuditSuccess` 同时核对节点和结果身份，只合并对应的成功标记。模型条件、取消、失败重试、快照与部分成功保存规则不变。

本次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得在线模板。依据[节点结构核对说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 及[三接口对照](canvas-image-node-interface-comparison.md)核对 image、video、entity 样例。`node_type`、`kind`、`source` 为字符串，`group_id` 可空，`position`、`size`、`status`、`connections`、`inputs`、`content` 均为对象。`content.results` 为数组，样例中的 `url`、`http_url` 是字符串，`is_asset_registered` 是布尔值。模板空字符串不作为审核地址。只调整审核取值，不更改节点、上传回执、Chat 载荷或保存结构。

节点回归覆盖 GS 地址去重、仅有 HTTPS 时跳过、混合引用、回执匹配、Entity 详情、失败重试、取消、保存回读和换图保护。会话展示与发送边界见[会话引用保存与验证](chat.md#会话引用保存与验证)。

项目全量类型检查有 5 个无关测试文件报错，均引用了缺失的 `muse-chat-20261217.json`。仅在验证时排除这 5 个文件后，其余 763 个文件的类型检查通过，未修改 `tsconfig.json`。

### 浏览器审核状态与生命周期

节点参考卡和正文标签新增共用 `useNodeAuditDisplay`，按当前目标模型派生展示缓存。免审核时只隐藏 FAILED 项，原 `useCanvasMaterialAuditStore` 的缓存、控制器、成功回写、保存及重试均不变；切回审核模型恢复失败提示。显示层不改变 `auditCanvasRequestMaterials` 或 `submitCanvasJob`。[共用展示规则与验证](chat.md#模型切换后的审核失败展示)

临时审核状态由 `src/stores/canvasMaterialAuditStore.ts` 管理。`PROCESSING`、`FAILED`、错误原因和控制器不写入节点、卡片包或浏览器持久化存储。节点生成入口收到 `SUCCESS` 后会更新上游的 `is_asset_registered` 并同步已存在的 `isAssetRegistered`，随画布保存。首页与 AI 会话不复用节点的临时审核状态。

| 运行态字段 | 类型与约束 |
| --- | --- |
| Store 键 | `JSON.stringify([projectId, flowId, nodeId])` 字符串；按目标节点隔离，不与会话缓存共享 |
| `projectId` / `flowId` | 必填 string，记录审核发起时的作用域；无默认业务身份 |
| `byUrl` | `Record<string, ChatAuditResult>`，首次为空对象；键为实际存储 URL |
| `byUrl[url].status` | 必填 `PROCESSING` / `SUCCESS` / `FAILED`，不等同节点 `status.state` |
| `byUrl[url].error` | 可选 string，仅用于失败提示；协议来源为共用 `ChatAuditResult` |
| `controller` | `AbortController | null`，审核期间非 null，完成后 null；不得序列化 |

目标或本次引用的源节点删除、切换项目／画布、转只读时订阅立即取消在途请求及等待；画布卸载也取消并清空该画布缓存。收起输入框不取消审核。取消不显示业务失败，不继续保存生成；迟到回调不能更新已清理状态。审核通过后的保存阶段继续检查目标、引用存在性及画布身份。刷新后不恢复临时缓存，成功图标依据已保存并回读的结果／视图登记字段；保存失败时不承诺刷新保留。

### 节点字段核对范围

2026-11-25 请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理 `127.0.0.1` 拒绝（HTTP 000），未核对当日在线响应。对照 `src/api/canvasConfig.ts`、`canvasContent.ts` 及[既有模板依据](canvas-config.md#画布节点结构核对依据)核对 image/video/entity：`nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 容器及原类型保持不变；普通结果 `url/httpUrl/isAssetRegistered` 继续读取；Entity 的旧视图读取已于 2026-11-30 替换为 results 中的 main／triple，见 [Entity 结果协议](canvas-entity-results.md)，不补身份、尺寸或结果值，不引入 `ports/ui`。text/audio 只验证不进入审核，group 不在此次修改范围。新增测试使用既有结构样例及真实运行态投影，不能等同当前真实服务联调。

### 本次审核接入验证（2026-11-25）

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`：退出 0。
- Vitest 首轮对 `canvasMaterialAudit`、`canvasGeneration`、`canvasMediaGeneration`、`chatAuditMaterials`、`chatAssetRegistration`、`useChatSend.assetRegistration`、`CanvasNodeGenerationControls`、`mediaToolbar`、`actions` 共 9 文件执行定向回归，145 项通过；随后补 URL 多槽位去重及 Axios 取消归一，核心 5 文件复跑 70 项通过。最终审核文件补齐超时后实际重试断言，15 项通过。测试路径分别位于 `runner/`、`chat/`、`nodes/` 及 `nodes/function/`；新增审核测试受既有 `.gitignore` 忽略，未强制加入版本控制。
- `node node_modules/vite/bin/vite.js build --mode production`：退出 0，仍有大于 500 kB 的分包体积提示。最终生产包通过 `WEB_BASE=http://127.0.0.1:8927/muse` 下的 `node scripts/canvas-toolbar-smoke.mjs --face-audit`；同一独占预览还执行 `--media-generation`，图片／视频普通发送、提交禁用、Job 回写和刷新回读通过。
- 审核浏览器场景使用真实组件与请求封装、隔离服务响应，验证审核中禁用、收起继续、失败阻断、Entity 键盘详情、Enter 重试和成功图标；审核通过后的生成请求由夹具明确拒绝，不访问真实付费生成。未完成真实审核服务联调，当前在线模板未取得。
- `git diff --check`、新增说明链接与 UTF-8 检查通过。源码中文职责注释已检查；组件拆分范围见[节点输入框说明](node-actions.md#节点输入框人脸审核)。


### 审核成功回写与保存

`runner/canvasMaterialAudit.ts` 负责节点审核的批次、缓存、取消和保存。首页和画布 AI 会话不调用 `auditMaterials` 或发起前端审核。画布接收[会话普通图片通过回执](chat-asset-audit.md#普通图片通过后回写画布)后，与节点生成共用 `canvasAuditRegistration.ts` 的 `mergeMediaAuditSuccess` 合并原图结果及顶层登记字段。会话入口不使用节点生成的 URL 成功缓存，也不负责生成提交或保存生成快照。

`canvasAuditRegistration.ts` 的 `mergeAuditSuccess` 用于节点生成，根据本次引用快照与真实 SUCCESS 的 GS 存储地址合并字段；已有服务端登记项及同一目标缓存中的真实成功也可以补齐对应标记。普通媒体匹配源节点 ID、kind、结果 ID、`media_type`、`asset_id` 和原存储 URL；只能更新本次审核的所选结果，不将同 URL 的另一素材身份视为同一结果。审核期间切换选中结果后，仍存在的旧结果可记为通过，但新结果及节点整体不因此标记通过。替换后旧结果已不存在则跳过运行态写入。

Entity 按快照的 `url` 查询成功集合，按节点 ID、结果 ID、`type`、`asset_id` 和原存储 `url` 匹配图片。只更新对应结果的审核标记，不按数组下标继承，不补节点顶层审核字段。替换图片和音频保持原值。标记写入 `is_asset_registered`，只同步原本存在的 `isAssetRegistered`，详见[画布 HTTP 协议](canvas-http-protocol.md)。

| 位置与边界 | 类型、默认值及写入条件 |
| --- | --- |
| 协议节点顶层 `is_asset_registered` | 可选 `boolean \| null`，无前端默认值；仅普通图片／视频当前引用结果通过时写 true；Entity 不补节点顶层标记 |
| `content.results[].is_asset_registered` | 可选 boolean，无默认值；本次已审核且身份仍匹配的图片／视频结果写 true，其他结果保持原值 |
| `content.results[type=main].is_asset_registered` / `content.results[type=triple].is_asset_registered` | 可选 boolean，无默认值；仅对应通过视图写 true，失败、未完成及新增视图保持原值 |
| React Flow `data.content` / `data.graphNode.content` | 同步更新对应容器；不重建节点、不修改 ID、version、位置、尺寸、状态、模型或素材地址 |
| React Flow `data.graphNode.is_asset_registered` | 对应保存时的节点顶层字段；不另建 `data.is_asset_registered` 镜像，读取／保存仍使用原投影链路 |

节点字段以 `graphDocument.ts` 的 `GraphNode` 和 `canvasContent.ts` 的 `CanvasResult` 为准。以下示例节选自成功回写后的普通图片节点，不包含浏览器审核缓存。

```json
{
  "id": "source-image",
  "is_asset_registered": true,
  "content": {
    "selected_result_id": "result-1",
    "results": [{ "id": "result-1", "media_type": "image", "asset_id": "asset-1", "url": "gs://example/source", "is_asset_registered": true }]
  }
}
```

每个成功回调立即通过 `patchNodeDataWithoutHistory` 合并最新上游节点，标记 dirty 并触发现有自动保存，不创建额外撤销记录。审核函数返回只合并登记字段的冻结节点数组，`submitCanvasJob` 将其写回本次保存快照；提示词、引用、结果及其他冻结值仍按点击时快照，不用最新图替换生成输入。

同批部分失败／超时但已有成功项时，先显式等待 `silentSaveProject` 保存最新画布，再抛出审核错误，不提交生成；保存失败保留 dirty 和成功字段，并沿现有保存／提交错误提示处理。全部成功则通过原 `saveCanvasSnapshot` 保存和回读版本后生成；取消后不再回写迟到结果或发起新的保存／生成，取消前的已写入项不回滚。成功标记经 nodes/save 保存及回读后，刷新和后续节点引用可跳过重复审核，不依赖原目标缓存。

2026-11-25 本轮再次请求当前 node-templates 仍被本机代理拒绝（HTTP 000），未核对在线响应；上述字段使用仓库已有真实样例及类型核对。图片／视频／Entity 的既有容器、字段类型和非审核数据保持原状，仅新增明确授权的 true 写入；实际服务是否接受并保留字段仍需真实环境联调。

### 审核回写验证（2026-11-25）

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/runner/canvasMaterialAudit.test.ts src/page/canvaspage/runner/canvasGeneration.test.ts src/page/canvaspage/chat/chatAuditMaterials.test.ts src/page/canvaspage/chat/chatAssetRegistration.test.ts src/page/canvaspage/chat/useChatSend.assetRegistration.test.tsx`：5 文件、76 项通过，其中审核回写文件 21 项，覆盖普通结果、Entity、部分保存、身份变化、当前选中项切换、新增视图、删除来源和保存失败。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`：退出 0。`node node_modules/vite/bin/vite.js build --mode production`：退出 0，保留已有大分包提示。
- 独占生产预览 `WEB_BASE=http://127.0.0.1:8929/muse` 下执行 `node scripts/canvas-toolbar-smoke.mjs --face-audit`：通过。实际检查 loading／成功标记的透明背景与 `right/bottom: 0px`，第一轮部分成功保存后刷新，第二轮 Entity 成功保存后再次刷新，最终重新生成不增加审核批次；检查 nodes/save 内容、回读的顶层与视图 true，确认成功快照未覆盖回旧值。两张截图已人工查看。
- `node --check scripts/canvas-toolbar-smoke.mjs`、`git diff --check`、本轮说明的 UTF-8 与新增本地链接检查通过。参考卡职责保持原边界，只调整现有状态图标定位，无新增 JSX 区域。
- 真实审核、模板及保存服务未联调；当前模板请求失败原因见上文。测试使用现行结构夹具和真实序列化／组件，不代表服务端已确认字段持久化；本地审核测试仍受仓库既有 `.gitignore` 忽略规则影响。


## 新增入口复核补充（2026-11-25）

实时新 Job 占位登记新增历史；结果更新同时修正包含此 Job 的快照，保留各快照输入、名称、引用、位置和父组，不让撤销其他操作退回失效加载卡。重做恢复在途任务后续接日志，终态和显式查询失败不自动重试。完整组成员首次缺少布局时使用共用批次布局，回写仅扩张受影响父组；已有节点保留当前保存版本，后续轮询不重排。详见[入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。

空结果终态与查询错误同样同步到含该 Job 的历史快照，避免撤销其他操作后恢复旧加载展示。恢复失败查询只还原错误展示、不增加新增历史；只读或非当前画布不恢复占位。查询错误仍只是浏览器运行态，不伪造持久化服务端失败状态。

## 节点名称引用的请求定位

`prepareCanvasRequestNode` 与节点编辑器共用 `nodePromptReferences.ts` 的名称映射。先按画布节点 ID 恢复同名素材，再按最终正文计算二维位置。保存和发送使用相同的 `media_inputs` 引用结构，见[画布说明](canvas.md#节点提示词改用名称引用)。

同名素材验证使用用户导出的画布版本 112 中的第 9 个视频节点。在本地执行 [prepareCanvasRequestNode](../../src/page/canvaspage/runner/canvasMediaGeneration.ts)，保留一条文本、四张图片的来源 ID、名称和顺序，其中三个不同来源的 `name` 均为 `image.png`。原始数据和提示词未变。验证仅覆盖前端请求构造，未发起真实生成。模板核对限制见[画布说明](canvas.md#结构核对与验证范围)。

## 显式引用发送同步

`prepareCanvasRequestNode` 不再直接透传已保存的引用名称和范围。发送时读取最终 `inputs.prompt`，按与节点编辑器共用的名称映射及来源节点 ID 找到引用，将对应显式槽位的 name、range 一起更新；旧范围即使越界也会被当前有效引用范围替换，然后执行原有类型、连线、范围和 Skill 校验。先按保存的来源 ID 恢复引用，再按当前候选名称重写请求副本的 prompt；随后计算全部引用范围。

| 字段 | 类型与处理 |
| --- | --- |
| `media_inputs[].id` | string，真实来源节点 ID，保留原值，不使用同名或素材 assetId 猜身份 |
| `media_inputs[].type` | string，保留原值并继续校验与来源 kind 一致 |
| `media_inputs[].name` | 必填非空 string，可重复，无全局唯一性约束。有绑定时等于最终正文中 @ 后的完整名称及编号，保留扩展名 |
| `media_inputs[].range` | 可选 `[number,number][]`，每次 @ 对应一个 UTF-16 半开区间，包含 @，不包含尾随空格。按位置升序提交，未定位时省略 |

显式槽位必须有非空白字符串节点 ID。先按 ID 确定来源，同一来源占多个槽位时沿用已有有效 @ 绑定，首次绑定选该来源的首个槽位。名称只核对正文，不用于选择槽位。删除最后一个 @ 后清除定位并保留槽位。其他普通正文定位在名称长度变化时逐段平移。

发送同步仅作用于请求副本；编辑阶段另外将正文与绑定一起写入既有 inputs，具体见[持久化引用](canvas.md#节点提示词改用名称引用)。首尾帧排序、素材数量、真实类型及 Entity 禁止重复约束保持。发送不改写原始素材。示例最终正文 `参考 @图片1 和 @图片2` 对应两项引用分别为 `name: "图片1", range: [[3,7]]` 与 `name: "图片2", range: [[10,14]]`，id 使用各自真实节点 ID。

依据：`src/api/canvasGeneration.ts`、`src/api/canvasConfig.ts` 及现有节点样例。此次模板 GET 返回 000，未核对最新响应；不新增或变更节点字段类型。测试先复现四个失败分支，再验证修复：canvasMediaGeneration 19 项、nodePromptReferences 1 项、mediaToolbar 25 项、useHomeChatComposer 19 项、useChatSend.uploadMentions 13 项、museRefs 4 项，共 81 项通过；完整类型检查和 git diff --check 通过。覆盖旧名称、旧范围越界、同名及扩展名、emoji、重复 @、同素材 ID 的不同节点、Skill、有序重复槽位、移除已编号引用、原数据不变及首页／抽屉回归。测试文件部分按仓库 .gitignore 留在本地，未强制加入版本控制；未执行生产构建、真实浏览器或后端联调。

### 保存身份与最终正文同步（2026-11-26）

`prepareCanvasRequestNode` 用 `readNodePromptMentions` 展开已保存的每一处 `@名称`，由 `reconcileChatMentions` 统一更新正文及编号，再用 `groupNodePromptMentions` 复用 AI 会话的 `buildMuseRefs` 聚合所有有效位置。`countCanvasRequestMaterials` 按素材记录计数，同一素材重复 @ 不增加数量。不同名称的业务槽位分别传递，保留 Entity 约束和首尾帧顺序。

[任务回写](../../src/page/canvaspage/runner/canvasJobs.ts)核对当前任务及目标节点。仅当正文未变、同一来源 ID 在原输入和回执中各有一个槽位、类型一致、原位置均匹配回执的 `@名称`，且回执位置是原位置的真子集时，`preserveJobMentionRanges` 补回完整范围。多槽位时保留回执原值，不按名称猜测。历史快照保留各自的输入。断线和保存示例见[画布说明](canvas.md#节点提示词改用名称引用)。

文本独立生成草稿通过 submitCanvasJob 的内部可选 mediaInputsDraft（类型与 inputs.media_inputs 相同、缺省不覆盖）连同 promptDraft 冻结到请求，不修改手写正文。本地草稿在来源断线后清理，发送前再次检查最新 incoming。删除最后一个 @ 时清除对应定位并保留素材。即使与另一来源的标签同名，也不改名或借用对方的 range。审核、幂等重试、真实连线、Skill、首尾帧排序及不同业务多槽的校验沿用原流程。一般正文范围继续遵循原协议，不强制解释为 @。

当前模板接口 HTTP 000，按既有类型及结构样例验证，未宣称与当前响应一致；本次回归与生产预览范围见[专项验证](../engineering/development.md#节点--缩略图专项验证)。

本轮审核验证仅修正 canvasMaterialAudit.test.ts 的生成节点夹具，显式携带现行必填 skills:[]，不放宽生产校验；21 项审核回归通过。额外保存链路 13 项既有失败已用 HEAD 源码对照复现，详见上述专项验证记录。


### 画布本地只读开关

画布小锁仅限制新的生成操作。`canvasJobs.ts` 的已受理任务登记与轮询不再因本地 `viewOnly` 停止，仍按项目、画布、任务身份和删除抑制限制结果回写；失败查询恢复保留原只读限制。`canvasGeneration.ts` 在普通保存完成后重新检查只读，防止保存等待期间锁定后仍发出新请求。

## 闲置生成辅助代码清理

删除无导入方的 `src/lib/videoDuration.ts`、`runner/imageResolution.ts`，以及 `remoteRunner.ts` 中未调用的 `readCanvasNodesFromState`、`readCanvasEdgesFromState`、`readCurrentCanvasScope`。当前生成参数、任务提交、轮询与结果回写链路保持不变；不新增旧字段回退或提示词推断。节点模板核对边界见[画布清理说明](canvas.md#首轮闲置声明清理)。


## 手动重新生成的提交边界（2026-11-27）

`regenerateAction` 不再调用 `runAction` 或 `submitCanvasJob`，也不再设置提交中状态。用户在副本上发送后，`runAction` 使用当前草稿；节点底部发送继续使用 `runNode` 的当前提示词与引用绑定。文本空结果副本的初始提示词来自 `inputs.prompt`，用户编辑后的值优先，不借用原节点未提交的草稿。

`NodeActionContext.saveSnapshot` 已删除；`submitCanvasJob` 的底层 `saveSnapshot?: boolean` 选项仍保留，省略时按普通保存路径执行，需要人脸审核的模型仍自动进入审核快照路径。该选项和 `useCanvasSubmissionState` 都是浏览器调用／展示状态，不进入节点或 API 字段。审核的冻结输入、串行保存队列、取消及失败清理保持原语义。协议依据与验证限制见[节点按钮说明](node-actions.md#副本手动发送2026-11-27)。
