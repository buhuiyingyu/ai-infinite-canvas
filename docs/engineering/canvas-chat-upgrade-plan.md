# 画布 AI Chat 前端改造实施方案

## 2026-12-17 最新协议实施

本方案原事件表和旧三方待确认记录保留为历史。最新实现已转为独立三卡、message.* 生命周期和 media.* 逐项回执；resume 为六字段，失败重试使用画布原节点。当前事实、数据字段、实施入口及验证边界统一见 [Chat 三卡协议与会话画布联动](../features/chat-protocol-20261217.md)，不再按旧嵌套工具卡开发。

本文供前端开发、后端对接和测试拆分任务，按实施顺序说明最新 Chat 协议接入、素材准备、受理后落图、人脸审核、计划与 QA 交互、历史恢复及旧逻辑删除。本文原为实施方案；用户已授权实施，2026-11-21 已完成明确部分的代码和文档改造。任务状态与实际验证见第 10 节，后端待确认项仍保留，不能将其视为已联调。

## 1 依据与实施边界

协议依据为用户提供的《Muse Canvas Chat 后端技术开发文档 (3).md》，本机来源为 `E:/Muse Canvas Chat 后端技术开发文档 (3).md`，采用其中截至 2026-11-20 的 Chat 第五轮及第四轮代码核对修订内容。主要依据为 1.3.2～1.3.11、4.1、5.1～5.2 和第 6 节。原文不在仓库内，实施人员须取得同一版原文及后端确认的补充契约；本文未定义的字段不可根据旧前端对象推断。

用户确认的产品要求：

1. 上传素材、Entity 加入会话时准备好服务端画布节点数据；素材引用与最终落图使用同一节点身份。
2. 保留发送受理后把本次新素材直接加入画布的行为，以匹配当前请求的 `initial` 为受理依据。
3. 人脸审核直接复用代码中已有的批次创建、轮询、逐项判定、取消和错误处理逻辑；Entity 的主图和全部衍生图都纳入审核，真实审核通过后必须展示通过 icon。
4. QA 每道题的选项下方提供独立回答输入框；主聊天输入框不能承接 QA 答案。
5. 前端不补造后端业务内容和状态；后端返回什么业务结果，就按协议展示什么结果。
6. 不考虑旧历史数据，不做旧字段兼容、双读、旧缓存迁移或旧数据修复；完全使用最新 MD 的接口字段。

“不考虑旧历史数据”不等于删除历史功能。最新协议产生的消息历史、分页、刷新恢复、挂起恢复和断线接续仍属于本次交付。旧协议存量不作为验收输入；不能为了让旧样例继续通过而保留兼容分支。

普通网络错误提示、表单校验、请求防重、按协议重连、取消订阅、跨窗口命令协调及防止跨画布回写仍需保留。这些属于前端职责。后端未返回的素材身份、结果、成功状态和业务终态不得由这些机制推导出来。

当前功能实现说明见 [聊天](../features/chat.md)、[记忆](../features/memory.md)、[素材与 Entity 入画布](../features/canvas-resource-flow.md)。实施完成前不能把这些现状说明整体改写为已完成的新行为。

本次补充确认：`isCanva:true` 上传已经返回画布节点，Entity 加入会话区使用已有 convert 接口取得画布节点，这两项不是待后端设计的新能力。审核以 `src/api/assetRegistration.ts`、`src/page/canvaspage/chat/chatAssetRegistration.ts` 及发送调用方的现有行为为准，不另写一套审核接口或改造轮询策略。用户提供的审核成功截图作为现有返回字段的辅助依据；截图中的真实批次和素材地址不录入文档。

## 2 实施前核对基线

| 范围 | 当前源码事实 | 本次改造方向 |
| --- | --- | --- |
| Chat 素材传输 | `museRefs` 发送节点 `id/type/name/range`；完整待落图节点保存在本地提交记录 | 保留引用职责，按新契约增加 `museAssets`；不把全量节点自动塞进引用字段 |
| 上传 | `isCanva:true`，使用 `resultData.nodes`；上传服务输出经过整理的 `UploadedMedia` | 同时保留原始上传结果与接口节点，避免组装 Chat 时丢失 `museAssets` 内容 |
| Entity | 加入会话时主要保存 `entityId/name/imageUrl`；发送时转换或复用已有节点 | 将节点准备前移到加入会话时 |
| 档案素材 | 加入会话时保留业务素材信息，发送时按真实 `assetId` 转换 | 与 Entity 一样在加入会话阶段取得节点 |
| 落图 | 匹配的 `initial` 到达后，按待提交记录调用 `materializeChatReferenceNodes` | 保留时机和节点身份；重复受理不得重复插入 |
| 审核 | 指定图片／视频模型要求审核时，提交 GCS 素材并查询逐项结果 | 沿用现有接口与编排，补齐 Entity 主图和全部衍生图的收集与状态展示 |
| 审核图标 | `isAssetRegistered:true` 可以展示；本次 `auditStatus:SUCCESS` 被标签逻辑隐藏 | 两种真实成功依据都立即显示 `FaceAuditIcon` |
| QA | 已有每题选项下方输入框，主输入有问答提示；协议仍依赖旧问答字段 | 复用表单，改读独立 `ask_user` 和 `questions[].options`，接续原轮次 |
| 消息 | 历史与快照仍读取消息级正文、工具、资产、Todo 和单一问答 | 改为助手 `parts[]`，卡片和资产归属对应工具片段 |
| 挂起 | `done` 缺少独立挂起处理，普通收尾会清理运行身份 | 挂起只关闭本次 SSE，保留活动轮次和操作卡片 |
| 最终正文 | `result` 仅在没有正文和完整快照时补字 | 对已有部分增量进行正文校正，保留完整快照优先规则 |

## 3 数据边界和最新字段

### 3.1 素材身份与传输边界

| 数据边界 | 内容 | 约束 |
| --- | --- | --- |
| 业务素材身份 | `assetId`、Entity 的 `entity_id` | 用于调用转换接口，不能充当 `museRefs.id` |
| 服务端画布节点 | 上传 `resultData.nodes` 或转换接口 `data.nodes` | 按当前节点接口校验原始结构；不补造素材结果、状态、尺寸或节点 ID |
| React Flow 运行态 | 展示节点、布局、选中态和界面数据 | 与接口节点分开；不能把整个 React Flow 对象当 Chat DTO 或保存卡片包 |
| Chat 引用 | `museRefs` | 仅发送本轮素材的节点身份、类型、名称及可选正文范围 |
| Chat 上传结果 | `museAssets` | 原样携带约定层级的上传结果；粒度待 B01 确认 |
| 本地提交记录 | 原请求、`requestId`、待落图节点和受理状态 | 只服务新协议提交及重试，不读取旧格式 |
| 画布持久化 | 当前项目规定的卡片包 | 沿用保存边界，不能将上传回执或模板外层直接当保存请求 |

节点取得方式已经确定：上传直接消费 `resultData.nodes`；Entity 从主体库加入会话区时调用 `/asset/v1/nodes/convert`，读取 `data.nodes`。两者都保留服务端节点，前端只做展示适配和布局，不再自行拼一套素材节点。已有画布节点加入会话则复用其身份。

B01～B03 仅核对 Chat 请求序列化以及 AS 对新节点的读取，不再询问“上传是否返回画布节点”或“Entity 是否使用 convert”。这些问题不阻止先完成素材准备和审核接入。取得节点与将节点发送给 Chat 是两个边界；当前 Chat 的 museRefs 仍只有节点引用，不能把用户对节点来源的确认理解为已经新增了全量节点外发字段。

### 3.2 Chat 请求字段

| 字段 | 类型 | 必填条件与约束 | 默认或省略语义 |
| --- | --- | --- | --- |
| `sessionId` | string | 必填；当前用户拥有的画布会话 | 无默认 |
| `requestId` | UUID string | 必填；8-4-4-4-12，保持大小写原值；同次重试保持不变 | 新消息由前端生成 |
| `prompt` | string | 必填、非空；正文与引用范围必须使用同一最终字符串 | 无默认 |
| `projectId`、`flowId` | string | 必填且含非空白字符 | 无默认 |
| `museMode` | string | 必填；`image/video/agent` | 协议无默认 |
| `museRefs` | object[] | 可选；类型为 `entity/image/video/audio/text` | 后端默认 `[]` |
| `museRefs[].id` | string | 画布节点 ID | 无默认，不用资产 ID 替代 |
| `museRefs[].name` | string | 前端必须发送非空白名称；AS 会丢弃空名称引用 | 不依赖 BFF 补空字符串 |
| `museRefs[].range` | `[number,number][]` | 可选；UTF-16 半开区间，在正文内且非空，从 `@` 起，不截断字符 | 无正文定位时省略 |
| `museAssets` | object[] | 可选；上传接口完整结果，具体层级见 B01 | 后端默认 `[]` |
| `requiredSkills` | array 或 null | 推荐发送执行 key 字符串；image/video 去重后最多 1 项，agent 最多 10 项 | 省略具体归一化不由前端猜测 |
| `generationOptions` | object 或 null | image/video 必须只含对应面板；agent 可省略、`{}` 或 null | 无统一默认；前端 Agent 可固定发送 `{}` |
| 面板 `model` | string | 图片／视频必填非空模型 ID | 无默认 |
| 面板 `params` | object | 图片／视频必填 | 无默认 |
| `params.aspect_ratio`、`params.resolution` | string | 图片／视频必填非空字符串 | 取真实模型目录，不自行填造 |
| `params.capability` | string | 视频必填；`first_last_frame_to_video/multi_reference_to_video` | 不使用面板顶层旧 `capability` |
| `params.duration_seconds` | integer | 视频必填 | 取真实配置 |
| `params.enable_audio` | boolean | 视频可选（2026-11-21 用户确认后端已改） | 未提供时省略，不补 true/false；已选值沿用目录原始类型映射，合法性由后端校验，后端缺省行为未约定 |

MD 仍允许 `requiredSkills` 的 `{key}` 形式，这是现行 BFF 能力；本前端只需采用推荐的字符串数组，不为此保留旧选择对象的宽松透传。不得把移除旧兼容理解为擅自修改后端允许的字段。

### 3.3 气泡与片段结构

| 对象 | 新字段与归属 | 删除的旧读取方式 |
| --- | --- | --- |
| 用户历史条目 | `id/role/runId/content/createdAt/skills/museRefs/museAssets`，`id=runId` | 不从旧 `skillMention`、旧 UI 快照恢复 |
| 助手历史条目 | `id/role/runId/index/createdAt/parts` | 不再要求助手消息级 `content/assets/toolCalls/todo/askUserPrompt` |
| 文字片段 | `type:text`、`partIndex`、`content` | 不用单一气泡正文覆盖全部交错顺序 |
| 工具片段 | `type:tool`、`partIndex`、调用 ID、名称、状态、输入、输出、摘要、错误与时间字段 | 不再从独立扁平工具数组重建顺序 |
| 工具计划 | 工具片段的 `todo:{sourceToolCallId,items,confirm}`；无需审批时 `confirm:null` | 不使用气泡级单一 Todo 作为唯一来源 |
| 工具问答 | 工具片段的 `ask`，与问答事件同形，片段提供位置 | 不使用气泡级单一 `askUserPrompt` 作为协议 |
| 工具资产 | 工具片段的 `assets[]` | 不使用助手条目顶层 `assets[]` |

工具状态为 `running/succeeded/failed/cancelled`；媒体任务状态为 `running/succeeded/failed`，两者不能共用错误的枚举。工具时间与错误字段按文档允许 null，不以 `Date.now()` 或零补造缺失完成时间。

媒体 `result` 可为 null；成功时 `assetId` 与 `result` 也允许缺乏可用值，不加“成功必须有资产 ID 或 URL”的额外 schema 规则。结果对象中的 `url/thumbnailUrl/mimeType/width/height/durationMs` 缺失值按文档为 null；原文未完整列出的组合与枚举见 B08。

### 3.4 接续和停止请求

计划确认请求示例，示例身份均为虚构：

```json
{
  "sessionId": "session-example",
  "runId": "run-example",
  "actionId": "plan-example",
  "decision": "confirm"
}
```

问答提交请求示例：

```json
{
  "sessionId": "session-example",
  "runId": "run-example",
  "actionId": "ask-example",
  "answers": {
    "style": "简约",
    "elements": "人物, 背景"
  }
}
```

`decision` 与 `answers` 必须二选一，不发送另一个字段，连 null 也不发送。`decision` 仅允许 `confirm/cancel`。`answers` 必须非空，键与当前题目 ID 一一对应，每个值为含非空白字符的 1～16000 字符字符串。禁止旧顶层 `answer`，禁止额外题号和额外顶层字段。停止仅发送 `sessionId/runId`，读取 `aborted`。

## 4 实施顺序总表

所有任务初始状态均为待实施。后端确认项只阻止对应依赖的功能定稿，其余已明确协议的工作可以继续。

| 顺序 | 任务 | 前置条件 | 完成出口 |
| --- | --- | --- | --- |
| T01 | 固定协议样例与数据边界 | 本文及最新 MD | 字段、样例和 B 类问题有明确归属 |
| T02 | 更新唯一协议定义和 API | T01 已明确部分 | 最新请求与事件能解析，无旧字段回退 |
| T03 | 素材加入会话时完成节点准备 | 已有上传和 convert 能力；B01～B03 仅影响 Chat 发送对接 | 上传、档案、Entity 都有真实节点可供引用和落图 |
| T04 | 复用审核并补齐 Entity 全图与 icon | T03；审核范围已确认，B05 仅涉及刷新后持久展示 | 主图与全部衍生图进入现有审核，全部通过后整组显示 icon |
| T05 | 发送、引用、幂等和受理后落图 | T02～T04；B01～B03 | 同一请求同一节点，受理前不落图、受理后不重复 |
| T06 | 有序片段状态及气泡渲染 | T02；B06 影响全文校正 | 实时、快照和历史有相同展示结构 |
| T07 | 计划与 QA 卡片交互 | T06 | 卡内答题、操作互斥、原轮次接续 |
| T08 | 恢复、停止和异常展示 | T05～T07 | 挂起、断线、错误均不伪造业务终态 |
| T09 | 媒体结果与画布同步 | T06、T08；真实任务及转换样例 | 正确归位、迟到更新、删除后不复活 |
| T10 | 删除旧逻辑、验证和说明同步 | 各模块改造完成 | 删除清单逐项闭合，验收矩阵通过 |

## 5 按顺序实施的详细任务

### T01 固定协议样例和节点依据

**任务**：整理首次流、计划确认／取消、QA 回答、挂起停止、普通 Todo、历史首页、分页、完整消息和媒体更新的脱敏样例。MD A～E 是节选，不能拿省略字段的帧当完整合法响应；F 可用于首次计划挂起完整帧校验。补充完整问答与媒体帧由后端提供。

涉及素材、Entity、加载或落图实现之前，核对 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 当前响应、上传结果和 `/asset/v1/nodes/convert`。按涉及的节点类型检查 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 及结果字段、可空性和类型。禁止写入已删除的 `ports/ui`。

**涉及文件**：`src/api/canvasConfig.ts`、`src/api/canvasResources.ts`、`src/api/mediaUpload.ts`；[画布配置](../features/canvas-config.md)、[图片节点三接口对照](../features/canvas-image-node-interface-comparison.md)、[公共媒体上传](media-upload.md)。此阶段以读取核对为主。

**删除要求**：新夹具不继续复制旧消息结构、旧问答字段、旧上传顶层补节点逻辑；不创建旧格式转新格式的迁移器。

**验收标准**：每类请求／响应能追溯到 MD 小节或真实接口；没有真实样例的字段标记待确认，不能宣称已与当前接口一致。真实令牌不得进入样例、日志或截图。

### T02 更新协议类型和接口封装

**任务**：以 `museChatProtocol.ts` 维护当前 Chat 的唯一传输定义和运行时校验。清理 `museCanvasTypes.ts`、`types.ts` 中重复声明的旧 Muse 结构；仍有调用方的类型从唯一来源导出，不再维护另一套字段。内部界面类型可以独立，但不可携带旧协议解析分支。

SSE 支持 `initial/segment/content/tool/todo_list/ask_user/media_result/thinking/message/result/error/done`。保留 `partIndex`；允许文档明确的空值。普通 Todo 与计划 Todo 按各自字段处理，不再对所有 Todo 强制要求 `sessionId/runId`。独立 `ask_user` 必须进入处理器。

API 在各接口内声明完整同源 URL：会话申请为 `/agent-api/v1/agent/session`，聊天与历史直接写出 `/agent-api/v1/agent/canvas/` 下的完整路径，不再使用业务基址配置或环境变量覆盖。会话、聊天和历史均直接声明 `X-Agent-Name:muse_canvas`。复用身份、菜单路径和可用页面追踪头。JSON 检查 HTTP 与外层 `code`；会话申请尤其不能只看 HTTP 200。

`resume` 新增计划 `decision`，问答只发 `answers`；成功必须读取 `accepted`。`abort` 只按真实 `aborted` 判定。`events` 发送 `sessionId/runId/afterMessageId?`；不发送无效的序号游标。历史请求支持 `cursor` 省略或 null，`size` 为 1～100 整数，默认 20。

**涉及文件**：`src/api/museChatProtocol.ts`、`src/api/chatStreamProtocol.ts`、`src/api/chat.ts`、`src/api/memory.ts`、`src/api/museCanvasTypes.ts`、`src/api/chat.ts`（旧 `museCanvas.ts` 转发层已于 2026-12-03 删除）、`src/api/types.ts`；必要时核对 `src/api/client.ts`。

**删除要求**：旧 `answer`、旧问答输出结构、助手扁平历史结构、旧 `aborted` SSE 分支、Muse 的旧 `/chat/runs/...` 路由和 `afterSeq` 逻辑。共享接口若还有非 Muse 真实调用方，仅移除 Muse 对旧路径的依赖，不扩大到无关业务。

**验收标准**：最新 MD 的完整样例通过；仅含旧字段的样例明确失败；null 合法值不被误拒；损坏的已知事件显示协议错误，不降级旧字段；未知事件沿既定非业务处理策略忽略，不伪造消息。

### T03 素材加入会话时完成节点准备

**任务**：上传保持 `isCanva:true`，取得 `resultData.nodes` 后才进入可发送素材。公共上传服务保留原始上传结果，节点消费与原始结果传输分别处理，不从本地预览地址重建结果。

Entity／档案选择后立即以真实业务 ID 调用转换接口；若来源已经是明确的画布节点则直接使用。转换期间展示准备中，失败时展示错误并禁用发送该条目。异步返回需核对用户、会话、画布和条目是否仍存在，用户移除后不得重新插回。

会话素材记录包含真实节点及必要来源身份；界面名称、预览、审核信息从对应节点读取。普通节点读取当前选中结果；Entity 按当前 `canvasContent.ts` 的结构读取 `content.entityObjects.main_view` 和 `content.entityObjects.multi_views[]`，保留 snake_case 与 camelCase 的业务边界。`reference_view` 是另一个生成接口的请求字段，不作为 Entity 画布节点衍生图集合的读取回退。移除会话素材只移除草稿引用，不删除画布节点。

Entity 从主体库加入时执行 convert，而不是只保存主体列表的名称和缩略图。转换返回的节点需保留主图、全部衍生图、各图真实地址和已有审核标记；会话区可用主图做缩略图，但不能因此把其他视图丢掉。节点转换完成后即可建立完整审核清单，后续 @、发送和受理后落图复用这一份节点数据，不再转换一次生成另一身份。

已有画布节点加入会话使用明确 nodeId；Entity 业务 ID 对应多个画布节点时，不任意挑一个。复用策略应保留用户选择来源或通过转换得到本次节点。

**涉及文件**：`src/lib/assets/mediaUploadService.ts`、`src/api/mediaUpload.ts`、`src/api/canvasResources.ts`、`src/page/canvaspage/import/canvasResourceNodes.ts`；聊天目录的 `useChatUploads.ts`、`useChatReferences.ts`、`chatReferencePreparation.ts`、`chatNodeReference.ts`、`ChatAttachments.tsx`、`ChatEntityChip.tsx`；`src/stores/chatRuntimeStore.ts`；`src/page/canvaspage/panels/CanvasEntityMenu.tsx`、`CanvasArchivePanel.tsx`。

**删除要求**：Entity 只存简化三字段、直到发送才取完整节点的主流程；发送阶段反复进行同一转换；利用上传外层回执、旧 URL、浏览器尺寸补全节点；前端凭空创建 Entity 身份。文本附件当前自行组装节点的路径须按 B09 决定合法实现，不能继续当作已符合节点契约。

**验收标准**：上传、Entity、档案进入可发送状态时均已有服务端节点；准备中与失败条目不放行；移除后迟到结果不回写；已有画布引用不重传文件、不重复转换；节点字段未经前端补造。

### T04 人脸审核与通过图标

**任务**：复用现有审核实现，改造集中于审核对象收集和结果在会话素材上的展示。现有图片／视频模式按模型 `require_face_audit` 触发，Agent 调用策略沿当前代码，不在本次另行设计模式策略。进入审核阶段后，Entity 的主图和全部衍生图都必须覆盖，不能再因引用 `kind=entity` 而整组跳过。

**已有接口和编排直接沿用**：

| 步骤 | 现有实现规则 |
| --- | --- |
| 创建 | `POST /asset/v1/byteplus/asset-registration-batches`，正文 `{storageProvider:"GCS",items:["gs://…"]}`，取 `data.batchId` |
| 查询 | `GET /asset/v1/byteplus/asset-registration-batches/{batchId}`，创建成功后立即查，随后每 2 秒查一次，最多 60 次 |
| 匹配 | 按 `items[].sourceUrl` 匹配本次提交地址；同一真实地址去重后只请求一次，结果回到所有对应视图 |
| 通过 | 逐项 `status:SUCCESS`；所有本次待审地址成功才继续 Chat |
| 等待 | `PROCESSING` 或本次地址尚未返回时按现有逻辑继续查询 |
| 失败与取消 | `FAILED` 使用该项 `errorMsg`；请求错误、未知状态、超时或取消按现有实现停止本次发送并提示，不自动放行 |
| 批次字段 | `allReady` 保留接口原值，沿现有逻辑不作为放行条件；不能替代逐项匹配 |
| 重复发送准备 | 本会话同一 URL 已成功则复用；已带对应 `isAssetRegistered:true` 的素材沿现行规则跳过重复注册 |

现有编排在批次异常或中止时会给尚未完成项写本地 FAILED 及说明，此行为本次按用户要求保留，不列为重写事项。界面呈现其已有提示，不把该本地提交结果回写成节点的服务端审核标记，也不能显示通过 icon。真实 `SUCCESS` 项继续保留，不因同批其他项失败而被清掉。

**Entity 审核对象收集**：

1. 从转换节点读取主图 `content.entityObjects.main_view` 与全部已返回的衍生图 `content.entityObjects.multi_views[]`，不只取第一张衍生图或当前显示图。
2. 读取各视图的真实存储 `url`，沿现有 GCS 审核协议提交，不能拿 `thumbnail_http_url` 当原图送审。接口没有返回的衍生图不补造；已返回但缺少必要送审地址的视图不能静默算作通过。
3. 维护节点、主图／衍生图与 sourceUrl 的关联；多个 Entity 共享同一图片可以共享 URL 查询结果，但各 Entity 都要核对自身全部视图。
4. 将尚未有真实成功依据的地址与本轮普通图片／视频地址合并，直接交给现有 `registerChatAssets`，不新增 Entity 专用审核服务。
5. 逐图回填本地审核展示。某视图成功即能展示该视图通过标记；Entity 整体只有主图及全部当前衍生图均有成功依据时才显示整体通过 icon。
6. 主图通过而任一衍生图待审／失败时，Entity 不能显示整组通过，也不能通过本次审核门槛。新增或替换某张衍生图后重新核对该图，不能沿用旧图成功结果。

**审核截图的使用边界**：截图可见 `code:200`、`message`、`data.batchId/allReady/items`，单项含 `sourceUrl/status/errorMsg/assetType/assetURL`，其中示例状态为 SUCCESS。本文只记录字段，不复制真实值。现有代码消费的判定字段为 sourceUrl、status 和 errorMsg；不因为截图新增 assetURL 或 allReady 成功门槛。`assetURL` 是注册结果地址，不能替换画布节点 ID、业务 assetId 或预览地址，也不据此新增 Chat 请求字段。需要后续消费时再按所属协议接入，当前允许其作为额外返回数据存在。

**icon 规则**：普通素材已有真实 `isAssetRegistered:true` 或本次返回 SUCCESS，均立即显示现有 `FaceAuditIcon`。Entity 不能只看主图的 `isAssetRegistered` 认定整组成功，须汇总上述全部视图。会话素材栏与本次已发送用户消息保留相同成功依据；刷新后历史／画布持久状态仍按 B05 的接口依据处理，不伪造节点字段。

**涉及文件**：复用且原则上无需改写 `src/api/assetRegistration.ts`、`src/page/canvaspage/chat/chatAssetRegistration.ts`；接入调整位于 `useChatSend.ts`、`useAiChatDialogController.ts`、`ChatReferenceChip.tsx`、`ChatAttachments.tsx`、`ChatUserMessageContent.tsx`、`chatNodeReference.ts`、`ChatEntityChip.tsx` 和 `src/stores/chatRuntimeStore.ts`；字段来源核对 `src/page/canvaspage/canvasContent.ts`，图标复用 `src/page/components/FaceAuditIcon.tsx`。

**删除要求**：隐藏本次 SUCCESS icon 的条件；Entity 在审核对象收集时被 image/video 筛选完全漏掉的路径；仅取主图判断 Entity 整组通过；只取一张衍生图；按名称关联审核或在图被替换后继承旧状态。保留现有批次接口、查询节奏、失败和取消处理。

**验收标准**：节点已有成功和本次审核成功均显示 icon；主图与所有衍生图地址完整进入现有流程；任一需审核视图未通过则不发送；主图成功不能掩盖衍生图失败；同 URL 去重但不漏视图；批次异常按现有逻辑停止；成功后才进入发送与 initial 落图；刷新未有依据不伪造持久标记。

### T05 发送请求与受理后落图

**任务**：最终正文生成后一次性计算 `museRefs.range`，后续不可单独 trim 或拼接正文造成范围偏移。每个节点一条引用，多次 `@` 合并范围；未 `@` 的素材不带 range。引用必须有真实非空名称。不能把 Entity 业务 ID 或 assetId 当节点 ID。

图片／视频参数从真实模型目录生成并满足最新 Chat 约束；外发能力放视频 `params.capability`，浏览器内选择状态可以保留 `capabilityKey`。`museAssets` 依 B01 携带原始上传结果，重复引用不重复装入。不能凭空造额外请求字段解决 B02、B03。

审核通过后，在 POST 前保存完整本次请求、UUID 和待落图节点。发送未确认时保留输入。匹配的 `initial.requestId` 到达后绑定 `runId`，把本次尚未入画布的服务端节点放入原画布，再清理对应已提交输入。已有节点继续复用；重复受理、同次重试都不能新增副本。落图后沿用项目现有保存和错误展示机制。

重试使用相同 requestId 和原始正文／素材／参数。后端 409 有 `runId` 时核对指定轮次，无值时读历史；400 `MESSAGE_ID_CONFLICT` 表示请求身份冲突，不能悄悄换 ID 重发同一不明请求。首次请求已经受理但本地落图失败时，只处理本地落图问题，不能再次 POST 创建新轮。

**涉及文件**：聊天目录 `useChatSend.ts`、`chatSendRequest.ts`、`museRefs.ts`、`chatGenerationOptions.ts`、`src/lib/models/canvasModelAvailability.ts`、`chatReferencePreparation.ts`、`chatRunRecovery.ts`、`chatStorage.ts`、`museCanvasRun.ts`、`useChatConflictRun.ts`；`src/api/museChatProtocol.ts`、`src/api/types.ts`。

**删除要求**：面板顶层外发 `capability`；以旧 payload 继续重试的适配；丢失完整上传结果后用展示资产重建 `museAssets`；受理前提前落图、受理后换新节点 ID；无依据的新请求自动重发。

**验收标准**：最终请求仅有最新字段；UTF-16 范围覆盖 emoji 等字符边界；匹配 initial 后落图，不匹配时不能落图；失败保留输入；重试身份稳定；已有引用不重复；前端节点字段与当前模板／转换实际样例一致。

### T06 有序片段状态和渲染

**任务**：建立以 `runId/messageId/partIndex` 归属的界面状态，正文、工具、计划、QA、媒体使用同一个片段来源。历史映射、实时事件和完整快照消费同一组转换规则，避免多个 mapper 分别解释同一协议。

按 `segment.index` 排本轮气泡；按片段位置渲染交错内容。同一文字 part 的 delta 连续合并。工具的开始、完成和挂载卡片更新同一工具；迟到事件通过调用 ID／任务 ID 找回原工具。MD 明确允许 `partIndex:null` 的补充事件可暂存，但不猜位置，不能挂到当前气泡充数。

`message.item` 按 messageId 全量替换消息及增量缓存；替换后仍可应用后到的合法任务更新。`result.text` 修正目标气泡未持有完整快照的正文，不能仅在空正文时补字；多文字片段校正位置待 B06，不能把全文插在每个片段。错误与 notice 独立于正文。

UI 按片段显示，复用 Markdown、工具行、媒体预览和卡片；`thinking` 只作为等待信息，不占可见片段编号。保留空正文但有工具或卡片的气泡。

**涉及文件**：`src/stores/chatRuntimeStore.ts`、`src/stores/liveChatRunStore.ts`；聊天目录 `museCanvasRun.ts`、`museCanvasAdapter.ts`、`museChatAdapter.ts`、`chatMessageRuntime.ts`、`chatMessageState.ts`、`ChatBubble.tsx`、`ChatMessageList.tsx`、`AgentTraceTimeline.tsx`、`useChatMessageAutoScroll.ts`。

**删除要求**：助手顶层扁平协议映射；按时间重排可见片段；工具全部排正文之后；仅支持一张气泡级 QA；`parentToolCallId` 在 Muse 正文中的旧过滤；以输出字符串猜卡片；仅无正文才应用 result。纯展示派生数据可按需计算，但不继续维护两套可分别更新的消息真相。

**验收标准**：文字—工具—文字顺序在首次流、message 快照、刷新和分页中一致；同一气泡多个工具／卡片互不覆盖；迟到事件归位准确；整条替换不重复正文；空值和空正文不被伪造替代。

### T07 计划和 QA 交互

**计划任务**：普通 Todo 按 items 展示；有 `confirm` 的计划卡根据 `awaiting/confirmed/cancelled` 展示状态。等待时使用后端 actions 的顺序和文案，提交相应 decision；状态变化是否要求重新审批由后端决定。确认保留计划内容，取消按实际空清单展示，停止后的 abandoned 项按返回展示。

**QA 任务**：消费独立 `ask_user` 事件和工具片段的 `ask`。每题显示 header、question、options、multiSelect；每题选项下方显示独立自定义输入框，卡片底部整卡提交。选项与自定义答案互斥，多选提交 value 的逗号空格串，答案按题目 ID 对齐。前端输入状态按 actionId 和 questionId 隔离。

主输入保留原草稿，done 后允许直接发送新 Chat，不把 QA 内容写进 draft、prompt 或新用户消息。问答卡归位到原工具片段，避免对话内只读卡与底部另一张可编辑卡产生双状态。紧凑模式可引导展开到原卡片，不能复用主输入回答。

两类操作均防重复，`accepted:true` 后由发起窗口直接开启原 sessionId/runId 的 events，同时保留跨窗口命令通知。已受理到终态到达之间显示提交状态，不自行伪造 `answered/confirmed`。`actionId` 在 awaiting 必须非空，终态可 null，按 sourceToolCallId 与片段定位。

期限严格按 MD 1.3.7.3：优先 expiresAt；缺失／不可解析时按卡片 createdAt 加 24 小时；两者均不可用时按构造卡片时刻加 24 小时。这是最新契约的**展示期限**，不写回后端状态、不伪造 decidedAt，也不证明后端已取消。createdAt 的实际来源与是否保持这项展示规则见 B07；后端若修订契约再同步调整，前端不能自行删除文档明确规则。

**涉及文件**：聊天目录 `AskUserPendingCard.tsx`、`AskUserTraceRow.tsx`、`askUserPrompt.ts`、`useChatAskSubmission.ts`、`AiChatDialog.tsx`、`useAiChatDialogController.ts`、`ChatConversation.tsx`、`ChatCompactEntry.tsx`、`ChatComposer.tsx`、`TodoProgressCard.tsx`、`ChatBubble.tsx`、`chatWindowSync.ts`。计划审批可新增本页面专用组件，文件名在实现时确定。

**删除要求**：网络字段 `optionItems`、`awaiting_user_reply`、`awaitingReply/expired/askedAt` 的旧协议读取；从 tool.outputJson 识别问答的唯一入口；顶层 answer；主输入回答 QA 的任何残留；受理后只发跨窗口通知而不接回；本地直接将卡片标为业务终态。

**验收标准**：单题／多题均在对应选项下答题；主输入不改变；题号无缺失或多余；计划确认／取消发送正确字段；发起窗口立即续接；actionId 为 null 的终态正确更新原卡；切换或刷新后的卡片由新历史恢复。

### T08 恢复 停止和异常展示

**任务**：区分 SSE 连接状态、用户轮次状态、工具状态、媒体任务状态。`done(awaiting_user)` 只结束本次连接，保留轮次和卡片；不能调用普通完成路径清除 runId 或作废卡片。

刷新先取历史首页，根据 activeRun 恢复；pendingAsk 同时包括计划和问答。历史页内按服务端正序展示，更早分页前插；size 不作为实际条数上限，total 为 null 不伪造总数。翻页不能改变首页确定的活动轮次。

断线在没有 done 时按原 runId 接续；afterMessageId 仅指完整持有的本轮助手，刷新不使用旧持久化游标；SSE id 不作重连游标。心跳计入连接活跃时间。连接失败与工具失败分别显示，不能以连接关闭推断服务端已完成。

停止保留原 runId 绑定。aborted:false 或请求异常不能本地宣布已停止。挂起状态无在线流时，停止受理后开 events 或回读历史。所有 done（含 error）直接解锁；没有 done 的停止失败仍核对活动轮次。命令响应不明时读历史，不自动重复提交答案或新建运行。

服务端约定错误字段按原意展示，不把 error、notice 拼入生成正文；不得通过 JSON／堆栈样式正则静默隐藏服务端业务错误。渲染按文本转义。客户端缺字段或网络异常单独提示，不编造后端 errorCode。

**涉及文件**：`src/api/chat.ts`、`src/api/memory.ts`；聊天目录 `museCanvasRun.ts`、`useChatRunRecovery.ts`、`useChatHistoryPages.ts`、`useChatConflictRun.ts`、`chatCancellation.ts`、`chatMessageState.ts`、`chatErrorPresentation.ts`、`agentsStreamError.ts`、`chatWindowSync.ts`。

**删除要求**：所有 done 无条件清除活动轮次；停止失败强制 aborted；流结束批量置卡片过期；历史失败当空历史／空闲；后端业务错误静默过滤；根据本地旧快照压住服务端新状态。

**验收标准**：挂起仍可回答且可直接发送新 Chat；断流不显示生成失败；停止失败保留真实状态；历史分页不干扰流；409 无 runId 可通过首页核对；ASK_NOT_PENDING／ASK_EXPIRED 正确回读历史；旧连接和旧查询不能串写新作用域。

### T09 媒体结果与画布同步

**任务**：从最新工具片段 assets、工具输出 tasks 和 media_result 识别 taskId，保持对应工具归属。重复状态携带新 nodeId、结果或错误信息时仍更新；不能只按 taskId/status 永久跳过后续信息。

历史任务快照可以从实时 timeout 的 failed 回到 running，之后再到 succeeded；按最新来源应用，不建立“失败永不恢复”的前端状态机。成功但无可用资产时展示成功状态及实际已有信息，不能造 URL 或素材。按现有公共任务结果查询读取真实结果，查询失败独立显示，不覆盖为后端生成失败。

落图继续使用真实节点或按真实资产 ID 转换，保留一个任务不重复落图、用户删除抑制、主结果选择、跨画布返回隔离、保存失败反馈和作用域清理。不要为补画布资料重发 Chat。

**涉及文件**：聊天目录 `museCanvasMedia.ts`、`chatMediaJournal.ts`、`museCanvasAdapter.ts`、`museCanvasRun.ts`、`mediaToolStatus.ts`；`src/stores/liveChatRunStore.ts`、`src/api/tasks.ts`、`src/page/canvaspage/import/canvasResourceNodes.ts`。

**删除要求**：从旧助手顶层 assets/toolCalls 发现任务；旧 pending 外发协议；失败锁死；使用另一素材或旧字段补结果；把首个媒体错误复制为整个工具错误；没有后端依据时按本地耗时判定任务业务失败。

**验收标准**：多个任务归原工具；同状态补结果生效；timeout 后真实成功能回写；删除节点不因重放复活；结果和节点身份均可追溯服务端；没有可用结果时不伪造预览。

### T10 删除旧逻辑与完成交付

**任务**：按第 6 节逐项核对调用方、类型导出、测试、夹具、脚本和说明；删除无调用的旧 Muse 模块，不单凭文件名称判定整个文件可删。新协议只保留一条实际执行路径，不设置旧新协议切换开关。

旧缓存不迁移、不做字段转换、不提交旧待发送 payload。可为新协议恢复记录使用独立版本命名空间，使旧记录不被读取；这是隔离策略，不是兼容适配。不得通过清空整个 localStorage 删除用户登录态、项目数据或无关功能记录。新协议仍需保留其自身的待提交记录和活动轮次恢复能力。

**涉及文件**：前述全部改动入口及其调用方；重点核对 `src/api/types.ts`、`src/api/museCanvasTypes.ts`、`src/api/chat.ts`（旧 `museCanvas.ts` 转发层已于 2026-12-03 删除）、`museCanvasAdapter.ts`、`museChatAdapter.ts`、`chatRunRecovery.ts`、`chatStorage.ts`、旧测试样例和相关浏览器脚本。

**验收标准**：删除项逐条完成；新格式测试通过；类型检查与生产构建、受影响页面验证完成；原有非 Muse 共享调用未破坏；同步文档与代码注释符合仓库约定；真实后端未验证项单列，不写成通过。

## 6 需要删除的旧逻辑清单

下表保留原删除要求；本轮执行结果见第 10 节。涉及共用类型时先确认真实调用者，删除 Muse 的旧协议路径，不误删其他业务现行字段。

| 编号 | 删除或替换对象 | 主要入口 | 替代与验收依据 |
| --- | --- | --- | --- |
| D01 | 助手顶层扁平 content/assets/toolCalls/todo/askUserPrompt 读取 | 两套协议、两个 adapter、chatMessageRuntime | 助手 parts；用户 content 和工具 assets 仍保留 |
| D02 | 网络 questions.optionItems、旧单题 question/options/answer 包装 | askUserPrompt、协议、adapter | questions.options、answers；新 options 字段本身不能误删 |
| D03 | awaiting_user_reply 及旧卡片布尔值协议推导 | askUserPrompt、museCanvasAdapter | 独立 ask_user.status |
| D04 | 仅从 completed tool.outputJson 建立问答卡 | museCanvasRun | ask_user 事件和历史工具 ask |
| D05 | resume 顶层 answer、sessionKey 外发别名 | chat.ts、提交 Hook | sessionId/runId/actionId 与 decision 或 answers |
| D06 | 所有 todo_list 必须有 sessionId/runId | 协议、museCanvasRun 身份检查 | 按普通 Todo 与审批 Todo 分支校验 |
| D07 | Muse 旧 /chat/runs 路径、afterSeq 和旧 aborted 事件 | chat.ts（museCanvas.ts 转发层已删除） | 当前六接口及 done |
| D08 | 丢弃 partIndex、按时间或正文优先重排 | store、ChatBubble、AgentTraceTimeline | 服务端可见片段顺序 |
| D09 | 单一气泡级 Todo／QA 覆盖同气泡多工具 | chatRuntimeStore、消息映射 | 工具片段持有卡片 |
| D10 | 所有 done 都清理活动轮次及卡片 | museCanvasRun | awaiting_user 单独关闭订阅 |
| D11 | result 仅在正文为空时补字 | museCanvasRun | 校正未有完整快照的目标气泡，B06 定稿 |
| D12 | 受理后仅更新本地卡片和通知其他窗口 | useChatAskSubmission | 当前窗口直接订阅原轮次 events |
| D13 | Entity 只存简化标签，发送时才准备节点 | EntityMenu、store、chatReferencePreparation | 加入会话时准备真实节点 |
| D14 | 用展示资产重建上传结果 | 上传服务、useChatSend | museAssets 保留原始对象，B01 定稿 |
| D15 | 隐藏本次审核 SUCCESS icon | ChatReferenceChip | 后端真实成功立即显示 |
| D16 | Entity 被审核筛选漏掉、仅主图通过就标记整组通过 | useChatSend、chatNodeReference、ChatEntityChip | 主图和全部 multi_views 纳入现有审核，整组成功才显示通过；不重写审核编排 |
| D17 | 面板顶层外发 capability 及旧参数回退 | chatGenerationOptions、canvasModelAvailability、types | 视频 params.capability；UI capabilityKey 可保留 |
| D18 | 停止失败／连接错误被伪装为业务终态 | museCanvasRun、chatCancellation、恢复 Hook | 按响应或新历史确认 |
| D19 | 用旧字段、外层回执、模板占位补造节点结果 | 上传／转换／媒体落图 | 当前接口返回节点与真实转换 |
| D20 | 旧 pending、永久失败锁、用本地快照拒绝最新任务状态 | 媒体日志、adapter、store | 最新 status 及任务快照；合法内部展示字段按需保留 |
| D21 | 静默过滤服务端业务错误内容 | chatErrorPresentation | 显示约定错误字段，文本转义 |
| D22 | 旧缓存迁移、旧 payload 重试、旧字段双读 | chatStorage、chatRunRecovery | 只读写新协议记录，不迁移旧存量 |
| D23 | 维持旧协议成功的测试和模拟响应 | 相关 test 和浏览器夹具 | 新协议正向样例及旧字段拒绝样例 |
| D24 | 多份互相漂移的 Muse 传输定义和历史解释 | museCanvasTypes、museCanvasAdapter、museChatAdapter | 唯一协议来源，共用新映射；无调用后删除多余实现 |

不属于旧逻辑的项目：新协议历史与分页、requestId 幂等、afterMessageId 接续、节点身份检查、当前模板校验、人脸审核的现有接口与批次编排（包括查询、失败、超时和取消处理）、保存保护、删除抑制、跨窗口命令锁，以及 MD 明确的显示期限算法。不得借清理将这些功能整体删除。

## 7 后端协议待确认清单

可直接转发给后端的逐项问题、功能影响、字段／接口样例要求和回复格式见[独立后端待确认清单](canvas-chat-backend-confirmation.md)。该文档沿用本节编号；下表保留实施任务对应关系。

以下事项已经由用户结合代码明确，不再请求后端重复确认：

| 已确认事项 | 实施结论 |
| --- | --- |
| 上传节点来源 | isCanva:true 返回画布节点结构，直接消费 resultData.nodes |
| Entity 节点来源和时机 | 从主体库加入会话区时调用 convert，保留返回的完整节点 |
| Entity 审核范围 | 主图和全部衍生图都覆盖，不能只审主图 |
| 审核接口逻辑 | 直接执行代码中已有的批次创建、查询、逐项判断与失败／取消逻辑 |

原 B04 已关闭，编号保留用于对应上一版方案；不存在 Entity 审核范围待定的实施阻塞。下面只列其余待确认的 Chat 传输或返回问题，不把它们扩大成对已有上传、convert、审核能力的质疑。补充结论写回本文和对应协议说明，前端不自行创造兼容路径。

| 编号 | 待确认问题 | 后端需提供的结论或样例 | 影响任务 |
| --- | --- | --- | --- |
| B01 | museAssets 的“完整上传结果”是哪个对象层级；多文件、重复引用怎么组织 | 非空数组请求、原始 upload_result 和历史 museAssets 的对应样例；明确单项／resultData／其他层级 | T02、T03、T05、用户附件回显 |
| B02 | Chat 首次引用已取得但前端尚未落图的新节点时，AS 的读取路径 | 针对已确定的上传／转换结果给出首次 Chat 联调样例，说明按 id 读取或请求承载关系；不再确认节点结构来源 | T05；不阻止 T03 的节点准备 |
| B03 | Entity／档案转换节点在 Chat DTO 中的承载关系 | convert 返回节点已确定；只需明确 Chat 用 museRefs 解析已有登记节点，还是还有 MD 已定义的载荷 | T05；不新增手造字段，不推迟 Entity 加入时转换 |
| B05 | 审核通过如何反映到转换节点、画布和用户历史 | 正式字段路径和刷新后返回样例；本次注册成功是否更新 isAssetRegistered | T04 持久展示；当前窗口 icon 不依赖此项 |
| B06 | result.text 如何校正多个文字片段；重连 content 快照与增量如何切换 | 文字—工具—文字的完整流、截断后 events、最后 result 和历史；明确可替换范围及重放边界 | T06 正文校正与无重复接续 |
| B07 | 卡片 expiresAt 缺失时 createdAt 来自哪里；是否继续执行 MD 展示期限算法 | 完整 awaiting 事件和历史样例；若要求完全禁止客户端期限替代，后端修订 MD 并保证期限字段 | T07；当前按最新 MD 明确算法实施 |
| B08 | 最新 parts/tool/media_result 的完整类型和可空组合 | 完整 schema 或实际样例，特别是 kind、taskId、toolCallId、result.url、可选挂载字段，以及允许 partIndex:null 的事件组合 | T02、T06、T09；避免从旧前端推断 |
| B09 | 文本附件如何取得合法文本节点并让 Chat 读取 | 当前 text 模板／转换能力、正文载荷和新节点解析流程；若本期不支持，明确产品范围 | T03、T05；禁止保留不完整手造节点 |
| B10 | activeRun 缺失但仍有未过期 awaiting 卡片的处理保证 | 说明后端一致性约束与错误返回；提供已处理、过期、停止后的首页样例 | T07、T08；前端不自行拼出活动 run |

B01～B03 仅影响 Chat 发送载荷与服务端读取关系的最终联调，不阻止已确定的素材节点准备、Entity 全图审核和 icon 实现；B06 影响混合片段最终正文校正。B05 只影响刷新后持久展示，不阻止当前窗口按真实审核结果显示 icon。

## 8 验收矩阵

以下均为待执行标准，不代表当前测试已通过。

| 编号 | 输入或操作 | 预期结果 |
| --- | --- | --- |
| A01 | 上传图片／视频／音频 | isCanva:true；从真实 nodes 准备，未发送不落图 |
| A02 | Entity／档案加入会话 | 加入阶段转换；节点与业务身份分开；转换失败不能发送 |
| A03 | 转换中删除素材或切换画布 | 迟到结果不重新加入或串写 |
| A04 | 同一节点多次 @、含 emoji 正文 | 一条引用多个合法 UTF-16 范围，原文匹配 |
| A05 | 素材栏存在但正文未 @ | 有 museRefs 且不带 range |
| A06 | 原始上传结果包含额外业务数据 | 按 B01 完整保留，不被展示映射或 schema 裁掉 |
| A07 | 一成功一失败审核批次 | 各项真实状态；成功显示 icon，Chat 未发送 |
| A08 | 审核断网／超时／缺项 | 沿现有轮询和错误处理；缺项继续查，异常或超时停止发送并提示，不显示通过 icon |
| A09 | 节点已有 isAssetRegistered:true | 展示通过 icon，符合现行规则时跳过重复审核 |
| A10 | 审核成功后立即发送 | 图标和本次消息保留真实成功依据 |
| A11 | 正常 initial／错误 requestId／重复 initial | 仅匹配请求落图，重复不新增节点 |
| A12 | 发送明确失败／受理前断线 | 保留输入和记录，不提前认定已落图或新建另一轮 |
| A13 | 同次重试 | 原 requestId、正文、参数和素材不变，无重复落图 |
| A14 | image/video/agent 各模式 | 请求面板正确；视频能力、时长、音频类型正确 |
| A15 | 文字—工具—文字及多气泡 | 按 index／partIndex 展示，正文不重复 |
| A16 | partIndex:null 的合法先到事件 | 暂存后归原工具，不随意挂当前气泡 |
| A17 | message.item 完整快照 | 全量替换消息与缓存，空正文也保留 |
| A18 | 部分 content 后 result | 最终正文校正，工具位置按 B06 保持 |
| A19 | 计划确认／取消／仅 Todo 状态变化 | decision 正确；卡片终态和清单来自服务端 |
| A20 | 单题／多题 QA | 每题下方输入，按题号提交，主 draft 不变化 |
| A21 | 空白／超长／多余题号答案 | 请求前明确校验，不发送不合法 answers |
| A22 | accepted:true | 发起窗口直接开原轮次 events，不依赖其他窗口 |
| A23 | 卡片终态 actionId:null | sourceToolCallId 和片段定位原卡，按钮收起 |
| A24 | done awaiting_user | 连接结束并解锁输入，运行身份和卡片保留至新 Chat 受理 |
| A25 | 挂起时停止／aborted:false | 成功观察取消收尾；失败不伪造停止 |
| A26 | ASK_EXPIRED／ASK_NOT_PENDING | 按响应更新操作入口并读新历史，不自动重答 |
| A27 | 刷新／断线／恢复历史分页 | 使用新协议；完整消息游标正确；旧页不改 activeRun |
| A28 | 历史 size 超出请求值／total:null | 完整展示服务端页，不裁条、不伪造总数 |
| A29 | 同任务重放／同状态补结果 | 不重复落图，真实新字段生效 |
| A30 | timeout 后历史 running、后续 succeeded | 按最新事实展示和更新，不锁死失败 |
| A31 | 已删除节点／切换画布后的任务返回 | 不复活已删除节点，不写错画布 |
| A32 | 后端业务错误／非法必填字段 | 错误可见，不吞掉、不补造业务结果 |
| A33 | 仅旧字段响应／旧本地恢复数据 | 不兼容、不迁移、不提交旧 payload |
| A34 | 两窗口同时答题或停止 | 本地防重，最终按后端事件或历史确认 |
| A35 | 新历史回显附件和审核信息 | 使用最新 museAssets 及已明确审核字段，不借旧缓存补全 |
| A36 | Entity 主图和多张衍生图均未审核 | main_view 和全部 multi_views 的原图地址进入现有审核；不只提交缩略图或第一张图 |
| A37 | Entity 主图 SUCCESS，某张衍生图 FAILED／PROCESSING | 不显示整组通过 icon，不继续发送；仍保留各图已有的真实成功 |
| A38 | Entity 全部视图已通过或本次均 SUCCESS | 整组显示 FaceAuditIcon，之后发送，匹配 initial 后落图 |
| A39 | 多个 Entity 共享图片／发送前新增衍生图 | sourceUrl 去重后一次审核并回到全部关联视图；新增图没有旧成功依据时仍需审核 |
| A40 | 返回 allReady:true 但本次地址缺项，或附带 assetURL | 不绕过逐项查询；assetURL 不替换节点 ID、源地址或预览地址，不新增请求字段 |

## 9 验证方式和文档同步

实施验证依据 [.cursor/docs/testing-validation.md](../../.cursor/docs/testing-validation.md)。修改协议和状态逻辑后运行类型检查及对应单测；完成 UI 和执行链路后做生产构建与隔离页面验证，再按真实后端验收矩阵联调。不能把 Mock 或旧测试通过当成后端验收。

现有测试入口可从 `src/api/chatStreamProtocol.test.ts`、`src/page/canvaspage/chat/museCanvasRun.test.ts`、`museCanvasAdapter.test.ts`、`useChatRunRecovery.test.tsx`、`museCanvasMedia.test.ts` 及发送、审核、QA 相关测试中选用，运行前核对实际文件存在。新增测试只用 `*.test.ts` 或 `*.test.tsx`；已有忽略规则下还要核对交付的测试文件是否实际纳入版本管理。

| 代码范围 | 同步更新的说明 |
| --- | --- |
| 请求、事件、片段、计划、QA、审核、交互 | [聊天](../features/chat.md) |
| 新历史结构、分页、activeRun 和恢复 | [记忆](../features/memory.md) |
| Entity／档案加入时转换、受理后落图、节点身份 | [素材与 Entity 入画布](../features/canvas-resource-flow.md) |
| 原始上传结果保留、isCanva 与 museAssets 边界 | [公共媒体上传](media-upload.md) |
| 模型面板参数与能力字段 | [模型配置](../features/models.md) |
| 协议统一、接口调用和错误展示 | [请求与接口](requests.md) |
| 状态结构与新缓存隔离 | [状态目录](state-stores.md) |

新增文件写中文职责说明；新增或修改函数、Hook、组件写中文职责注释，复杂异步与状态分支解释约束。达到仓库规定的 TSX 拆分检查阈值时审查本次业务区域，计划卡、QA 卡和片段渲染分别承担清楚职责，父组件负责请求和跨区域协调，不传整个 store。

完成标准：T01～T10 及 D01～D24 逐项闭合；B 类剩余问题有协议结论或明确未交付范围，已关闭的 B04 不重复索要确认；A01～A40 记录真实结果；文档、字段表、示例、源码入口与最终代码一致。不能以单独更新审计记录代替对应功能说明。

初版文档任务只做静态核对。下面记录用户授权实施后的结果，替代“全部待执行”的状态。


## 10 本轮实施记录

执行日期：2026-11-21。按 T01 → T10 实施已明确范围；不跨过 B 类协议问题自行补字段。第 2 节是改造前基线，第 5／6／8 节保留原任务与验收要求，实际交付以本节和功能文档为准。

| 任务 | 本轮结果 | 未闭合部分 |
| --- | --- | --- |
| T01 | 读取最新 MD、节点三接口对照及仓库真实样例，整理新协议测试数据 | 当前 node-templates 请求 401；不能宣称已核对线上最新节点 |
| T02 | 唯一 Schema 和 DTO，parts／ask_user／confirm／done／resume／模型参数已改；显式 Muse 目标也执行新校验 | B01 的 museAssets 层级、B08 未定义完整组合仍需样例 |
| T03 | 上传保留原始条目和 resultData.nodes；Entity／档案加入即 convert；发送不二次转换 | B09 文本文件选择时提示暂不支持，合法已有画布文本引用保留 |
| T04 | 原审核服务与轮询不变；主图及全部衍生图审核；逐图及整体图标，缺必要地址阻止发送 | B05 审核结果持久化与刷新历史字段 |
| T05 | 最终正文范围、模型字段、稳定 requestId、匹配 initial 后原节点落图、重复受理去重；落图失败保留已受理身份 | B01～B03 发往 Chat 的额外载荷与受理前节点读取关系未猜测实现 |
| T06 | parts 有序展示、工具跨气泡归位、先到事件缓存、完整消息替换、单文本 result 校正 | 多文本 result 和既有片段重连增量判定待 B06，依赖完整 message 校正 |
| T07 | QA 每题卡内输入、计划按钮、原轮次 resume+events、原答案保留、防重与 accepted 展示；终态运行不开放旧卡动作 | B07 createdAt 正式来源，B10 不一致历史；没有推造 activeRun |
| T08 | 挂起保留运行；终态收尾、停止不明／断流／历史错误核对；错误单独显示 | 真实网络中止、权限与跨窗口行为仍须联调；B10 保持未确认 |
| T09 | 工具 assets/output.tasks 恢复任务；保留查询、删除抑制和保存补偿；真实结果 convert 落图，删除手造占位 | B08 空字段组合与真实任务／保存接口待联调 |
| T10 | 删除旧协议适配、组件和快照字段；缓存改 v4；类型、相关测试、构建与交互检查，功能文档同步 | 未把整个 A01～A40 标为真实后端验收完成 |

### 已删除与明确保留

- D01～D10、D12～D13、D15～D22、D24 对应旧 Muse 业务路径已删除或替换。通用非 Muse 聊天 API 的既有协议独立保留，不作为 Muse 回退。浏览器运行态的 sessionKey 等内部身份不外发为旧字段。
- D11：已校正唯一文本片段；多片段规则待 B06。D14：已保留原始上传条目，没有用展示素材重建 museAssets；正式发送映射待 B01。
- D23：本轮执行的单测和新的隔离浏览器夹具使用最新协议。仓库本地忽略的旧 smoke 脚本若仍含旧协议数据，不纳入本次成功验收，不为了它们保留旧字段读取。
- 已删除 `museChatAdapter.ts`、`AgentTraceTimeline.tsx`、`AskUserTraceRow.tsx`；QA 恢复辅助仅从 parts 读取，没有旧 output 解析和全局答案状态。
- 保留 `assetRegistration.ts`、`chatAssetRegistration.ts` 原始接口和编排；保留 initial 落图、已有引用复用、画布保存、任务删除抑制、请求幂等、历史分页及跨窗口 Web Locks。

### 验证与覆盖边界

已执行定向命令：

```text
node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat src/api/chat.muse.test.ts src/api/chatStreamProtocol.test.ts src/page/canvaspage/graphDocument.test.ts scripts/chat-upgrade.browser.test.ts
npm run build
```

回归覆盖新字段、UTF-16 引用、受理幂等落图、awaiting_user 保留、先到事件归位、快照覆盖、重连新片段、停止不确定、历史恢复／分页、Entity 全视图审核、媒体删除保护、跨画布迟到及用户原消息不被媒体更新清空。

隔离 Edge 使用真实 ChatBubble、MuseToolPartCard、AskUserQuestionsCard 和 useChatAskSubmission：验证每题输入、选项互斥、503 后答案保留、主输入草稿不变、accepted 禁用、计划决策字段、原 sessionId/runId events。390px 无横向溢出；已查看 `artifacts/chat-upgrade/qa-390.png` 和 `plan-1024.png`。请求全部本机拦截，未触发真实 Chat 或付费生成。测试结束关闭该浏览器及独占服务。

本轮初次浏览器冷编译导航超时，单独预热后通过；新增测试曾发现媒体状态更新误清用户正文，已修复并回归。新增本地测试按既有 .gitignore 规则被忽略，未强制加入 Git；已跟踪测试的改造保留在工作区。

node-templates 本次返回 401；现有 Chrome 调试会话被占用，未关闭用户浏览器，后续使用隔离 Edge 做模拟验证。B01/B02/B03/B05/B06/B07/B08/B09/B10 全部保留待确认，不以 Mock 响应替代真实契约。完整 A01～A40 的真实后端验收尚未执行。


最终检查结果：

| 检查 | 实际结果 |
| --- | --- |
| TypeScript | 最终 `tsc --noEmit -p tsconfig.json` 退出 0 |
| 定向回归与隔离卡片交互 | 22 个测试文件、170 项通过；另执行素材转换生命周期测试 1 文件／3 项通过，合计 23 文件／173 项 |
| production 构建 | 退出 0；保留现有超过 500 kB 分包提示 |
| 完整生产 Chat 页面 | `WEB_BASE=http://127.0.0.1:8899/muse node scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 通过；真实控制器从历史恢复 QA、卡内提交、原运行 events、answered/done 后解锁主输入；390px 截图已检查 |
| 原整套画布 smoke | 未通过：在原脚本 `canvas-graph-v1` 本地保存断言处失败，尚未进入聊天断言；本轮没有修改画布保存去迎合该断言，不能宣称整套 smoke 通过 |
| 文档与差异 | UTF-8、变更文档本地链接和 `git diff --check` 检查；未做真实后端验收 |

`--chat-upgrade` 是已有生产冒烟脚本的独立分支，使用最新 parts 历史和原 sessionId/runId 接续，绕开与本任务无关的旧本地保存断言；其他分支行为不变。截图为 `artifacts/canvas-action-bar/chat-upgrade-390.png`。未提交 Git、未部署。

收尾额外验证 `src/page/canvaspage/panels/chatResourcePreparation.test.tsx`：正常 Entity 加入仅转换一次；Entity 关闭再打开、档案关闭再打开均丢弃原转换结果。浮层生命周期与画布／会话身份共同限制异步回写，未改变转换接口。

## 2026-11-21 追加实施：Chat 校验交给后端

本节按用户最新要求覆盖 T02/T05 中发送前业务校验的旧约定；不改变新字段、B01～B09 待确认事项及人脸审核策略。

1. 删除 `/chat` 发送入口的请求 Schema.parse，以及待发送记录中的 superRefine 业务检查；保存记录仍检查结构、事务身份与写入成功。
2. 删除发送和重试中的模型目录、素材数量／种类、参数选项、视频能力、Skill 适用性及已有节点引用复核。目录不可用、参数不完整照常送 Chat 校验。
3. 按当前正文、Skill key 和面板值组装；空正文不补写提示词，未知参数值保留，发送时不补 default/fixed；已知控件字符串还原为目录原始 JSON 类型。
4. 保留上传／convert 的真实节点准备、人脸审核、成功 icon、会话锁、幂等与持久化保护、匹配 initial 后落图。QA/resume 的表单协议与响应解析不变。
5. 验收覆盖多参考缺字段、目录不可用、引用节点已移除、空正文带素材、多个／失效 Skill 均能到达 POST；后端拒绝显示原错误并保留输入，原审核失败仍不发送，受理后节点只落图一次。

源码：`src/api/chat.ts`、`museChatProtocol.ts`、`chatRunRecovery.ts`、`chatGenerationOptions.ts`、`src/lib/models/canvasModelAvailability.ts`、`chatSendRequest.ts`、`useChatSend.ts`、`useAiChatDialogController.ts`。当前职责与字段以[聊天说明](../features/chat.md#chat-发送校验职责2026-11-21-调整)和[模型说明](../features/models.md#2026-11-21-chat-生成面板)为准。

验证结果：相关 22 文件／139 项回归已通过（其中重试断言修正后定向复测），类型检查和生产构建通过；真实后端未联调。详细范围及样例边界见[聊天验证记录](../features/chat.md#本次发送职责调整的验证)。

## 2026-11-21 追加修复：落图失败保留输入、HTTP 200 后入列

- `useChatSend` 改为 HTTP 200 且有效 SSE 开流后添加用户消息和助手占位；请求等待、HTTP 拒绝时不提前展示。
- `museCanvasRun.persistPointer(true)` 返回本地落图与受理转换结果；失败不调用清空回调，保留草稿、素材、@ 和 Skill，原运行继续。
- `chatRunRecovery` 的本地 pending 保存可选 `acceptedRunId`；活动运行结束后仍保留已受理证据，禁止通过原请求重试重新 POST Chat。后续 segment 不清空落图错误。
- `museAssets` 等待确认字段不补齐；人脸审核接口、触发条件、Entity 主图及衍生图、通过 icon 保持现有逻辑。
- 验收及数据边界见[聊天说明](../features/chat.md#2026-11-21-修复落图失败清空与消息入列时机)。这次没有新增手动落图修复入口，也没有将失败草稿改为刷新持久化。

修复验证：22 文件／139 项回归、类型检查、生产构建、文档链接与 `git diff --check` 全部通过。当前节点模板接口返回 HTTP 401，沿用已有节点样例验证时序，未修改节点结构或声称完成真实接口联调。

## 2026-11-21 上传完整结果与校验清理

按用户最新指令，上传完整 uploadResult 已通过 museAssets 发送并随原 payload 持久化，覆盖此前 B01 暂缓发送的安排；B01 后续只确认 AS 关联、历史回显及跨消息复用。Entity convert 仍待 B03。删除完整业务 Schema 的本地解析、素材超限提示及计算、Skill 模式限制、参数回调枚举拦截和 Chat 目录错误展示；保留 range、审核与 icon、HTTP 200 后入列、initial 后落图。acceptedRunId 保留本轮受理证据，落图失败继续保留输入；当前画布 done 后可主动发新 Chat，已删除原请求重试入口。

验证及当前接口核对边界见[聊天说明](../features/chat.md#2026-11-21-完整上传结果透传与剩余校验清理)。

## 2026-11-21 Entity 空状态与主体对象实施

> 下述为历史实施记录，主体对象发送形态已于 2026-11-26 替换为完整节点；当前实现与验证见[完整节点协议](../features/chat-request-payload.md#entity-完整节点链路2026-11-26)。

覆盖此前 Entity 载荷暂缓结论：用户确认 museAssets[] 直接放完整 entityObjects。已修复 Entity state:null 的解析及状态存在检查，原始图状态类型支持 null，未编辑保存原样保留。普通档案及 Entity 均消费 convert 完整 data.nodes；Chat 继续从完整 referenceNodes 快照落图。上传回执和 Entity 主体对象分别透传，museRefs/range、审核、200 后入列、失败保留输入且不重发保持不变。档案发送形态现已由用户明确为完整 convert 节点，实施补充见下节。

验证汇总见[聊天说明](../features/chat.md#2026-11-21-entity-主体对象发送与空状态修复)。


## 2026-11-21 档案完整节点发送实施

用户已确认创作档案完整 convert 节点通过 museAssets[] 发送，覆盖此前档案承载待确认的安排。useChatSend 直接发送本轮计划中的原始 graphNode，上传完整 uploadResult 和 Entity 完整 entityObjects 保持原结构；引用范围、审核、200 后入列和快照落图不变。已扩展混合请求、档案多次 @／重试与审核回归，后端清单仅保留读取关联及历史回显问题。实施细节与验证见[聊天说明](../features/chat.md#2026-11-21-创作档案完整节点发送)。


2026-11-30 当前实现按用户最新确认调整：done 后直接发 Chat，不增加上一条受理确认门禁、提示或同步／重试按钮。awaiting_user 保留旧卡身份，新 initial 替换身份；详情及对旧验收项的覆盖见[聊天说明](../features/chat.md#done-后直接发送-chat2026-11-30)。
