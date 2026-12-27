# Chat 实际发送入参、素材引用、审核图标与落图核查

## 素材审核回执接入

会话消息素材的审核角标以 `media.asset_audit` 及同类型历史片段为准。从已发送完整节点读取普通选中结果或 Entity triple 的节点／结果／资产身份，在消息列表中派生 `auditPassed`。`true/false/null` 分别表示通过、不通过和未确认。展示字段不进入 Chat 请求、上传回执或原始 `museAssets`。普通图片明确通过时，[单独更新画布对应结果的登记标记](chat-asset-audit.md#普通图片通过后回写画布)，以后再次引用该节点时按原流程读取已更新的完整节点。其他状态保留画布原值。

## 发送展示与请求边界（2026-12-19）

画布聊天通过现有同步检查后立即入列、清空本次输入并在[共用活动行](chat.md#助手思考提示)显示“发送中…”。仅收到 HTTP 200 响应头时维持原文案，匹配的 initial 到达后原位改为“正在思考…”，首个有效回复接管该位置。requestId、正文和素材／Skill／模型／清单选择在清空前固定；已有节点仍在原保存边界后投影真实内容，完整上传回执及转换节点原样发送。HTTP 200 不重复插入用户消息；匹配 initial 后绑定真实 runId，再按原条件落图，不再清理输入。发送失败保留用户消息且不回填草稿，历史归并保留本地提交提示。字段表见[本地消息 submission](chat.md#本地消息-submission-字段)，取消行为见[聊天停止](chat-cancellation.md)。

取消分支不改变 Chat 出站字段或持久化 payload/referenceNodes 结构。未取得 runId 时主动中止原 chat，清除匹配请求的 pendingSubmission 并显示取消成功；不补发 Chat／abort，也不因迟到 initial 创建或保存素材。已有 runId 时只按真实身份调用 abort，失败后恢复事件订阅而非重新生成。当前节点模板 GET 返回 401；核对使用 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 及发送回归中的上传／转换样例，未完成当前线上模板核对。

## 生成清单操作来源（2026-12-17）

Agent 发聊可增加 generation_checklist，来自浏览器 generationChecklist，含 checklist_id:string、version:number、selected_item_ids:string[]、run_id:string、action_id:string。无默认值；手选卡片优先，没有手选来源时仅自动采用唯一有效卡。图片／视频模式省略。原 muse_refs、muse_assets、skill_refs 及 generation_options 的字段映射不变。initial 改读 request_id/run_id，resume 改为六字段独立三卡动作，具体示例与必填条件见 [当前 HTTP 请求边界](chat-protocol-20261217.md#http-请求边界)。

## Chat HTTP 字段命名（2026-12-14）

依据本次用户提供的字段对照图，`src/api/chat.ts` 的 `agentsChatStream` 在序列化 POST `/agent-api/v1/agent/canvas/public/agents/chat` 时统一更名。首页和画布共用此入口；`MuseChatRequest`、浏览器运行态与持久化的 `pending.payload` 保持原字段，本文其他章节中的驼峰名表示这些内部数据，实际 HTTP 字段以第 2 节为准。

| 浏览器字段 | HTTP 字段 | 类型与约束 |
| --- | --- | --- |
| `sessionId` / `requestId` | `session_id` / `request_id` | 必填 string；保留原会话及请求身份，无新增默认值 |
| `projectId` / `flowId` | `project_id` / `flow_id` | 必填 string；保留原项目与画布身份 |
| `museMode` | `muse_mode` | 必填 `agent` / `image` / `video`，保留当前选择 |
| `skillRefs`（旧名 `requiredSkills` 已退役） | `skill_refs` | 可选 `SkillRef[]`；沿用当前 key/name/range 对象结构，不恢复旧 key 字符串数组 |
| `museRefs` | `muse_refs` | 可选引用数组；类型、名称、range、顺序和数量不变 |
| `museRefs[].id` | `muse_refs[].ids` | 内部为 string；HTTP 为必填非空 string[]，当前每条引用发送 `[id]`，使用画布节点 ID（含 Entity），无默认值，不同时发送引用 id |
| `museAssets` | `muse_assets` | 可选 object[]；完整对象原样传递，不递归更名内部字段 |
| `generationOptions` | `generation_options` | 可选 object；image/video/model/params 层级及值不变 |

`prompt` 保持原名。可选字段未提供时继续省略，已提供的空数组、空对象及参数中的 `false`、`0`、`null` 原样保留，不新增默认值。引用更名及 ID 数组包装使用新对象，不修改冻结载荷；素材和生成参数不转换。SSE 响应、历史、resume、abort、events 与其他接口不在本次改名范围内，素材节点内容、上传／转换及保存协议也未修改。

此前字段更名阶段的隔离验证执行 `chat.muse.test.ts`、`useChatSend.acceptance.test.tsx`、`useChatSend.serverValidation.test.tsx`、`chatMaterialEntrypoints.test.tsx`、`chatDoneSubmission.test.tsx`，66 项中 65 项通过。当时错误地按 string 断言引用 ids，不能证明数组协议正确，该断言已由本次 400 修复更新；其他覆盖包括最终 HTTP 字段、完整素材／参数透传、冻结请求不被修改、业务错误、受理及后续发送。唯一失败是既有 Entity 删除展示用例：期待 `entity（节点已删除）`，未修改的 `useChatReferences.ts` 实际显示 `节点已删除`；该用例未调用 Chat 发送，不调整其业务行为。初次测试启动因沙箱 esbuild 子进程 EPERM 失败，取得执行权限后完成。修正测试中两处可选数组访问后，`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`git diff --check` 通过。

本地忽略的发送、受理、素材入口及完成状态测试同步调整 HTTP 断言；`chat-send.browser.test.ts`、`model-options.browser.test.ts`、`model-switch.browser.test.ts` 的请求捕获也已同步新字段，本轮未执行这三个浏览器脚本。测试中的 Harness 继续只组合既有入口，没有新增界面职责，不另拆组件。未执行生产构建、真实 Chat 后端联调或当前节点模板核对；本次仅改 Chat 包装字段，未改素材节点内部结构。协议命名依据为用户截图，不能据此声称节点已与当前线上响应一致。

### ids 数组与 400 修复（2026-12-14）

依据用户最新字段对照图、实际错误 `muse_refs.0.ids Input should be a valid list` 和《Muse Canvas Chat 后端技术开发文档 (8)》1.3.8.1 的非空节点 ID 数组约束，保留现有全部 HTTP 下划线字段，只将 `agentsChatStream` 的 `ids: id` 改为 `ids: [id]`。当前每个节点仍是一条引用，顺序、数量、type/name/range 不变，不增加多节点分组功能。浏览器运行态、本地提交记录继续保存 `museRefs[].id: string`；请求引用不双传 id/ids，muse_assets 内的节点 id 不包装。

修改前更新 API 契约断言，复现了字符串与数组不符的失败。素材入口测试同步检查最终 HTTP 的二维 ID 集合及内部单 ID 快照。当前节点模板 GET 被本机代理拒绝（HTTP 000），未核对最新响应；对照 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)，本次仅修改 Chat 引用外层，不调整五类素材节点的结构、结果、上传／转换或持久化格式。

修复后执行 `node node_modules/vitest/vitest.mjs run src/api/chat.muse.test.ts src/page/canvaspage/chat/chatMaterialEntrypoints.test.tsx src/page/canvaspage/chat/useChatSend.acceptance.test.tsx`，32 项中 31 项通过。API 契约 15 项、受理流程 8 项全部通过，素材入口发送相关 8 项通过；唯一失败仍是此前记录的 Entity 删除展示名称差异，未调用发送逻辑。本次覆盖五类素材 ID 数组、顺序、完整素材透传、range、下划线字段及内部冻结载荷不变。素材入口测试沿用本地 Git 忽略规则，未强制加入版本控制；仅修改既有测试辅助函数，无新增 JSX、状态或界面职责，不拆分测试 Harness。未执行生产构建、浏览器验收或真实 Chat 后端联调。

本轮 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 和 `git diff --check` 通过。测试初次在沙箱中因 esbuild 子进程 EPERM 无法启动，按权限流程运行后取得上述结果；运行时另有 WebSocket 端口占用提示，但三个测试文件均执行完成。

## Skill 请求字段更新（2026-12-14）

Skill 与素材分开提交：`skillRefs` 保存目录 key、name 和正文 range，`museRefs` 仍保存素材引用。新请求删除 `requiredSkills`，不得双传；发送前以冻结 prompt 核对 `/名称`，保留前后空白。本文旧日期核查记录中的旧字段不代表当前发包。

字段定义、交互、迁移边界及本轮验证统一见 [Skill 内联单选与范围](skills.md#skill-内联单选与范围2026-12-14)。

## 业务调用链清理与验证（2026-12-03）

`useChatSend.ts` 不再推导不存在的正文前缀：displayText 和 requestText 均为本次输入快照的 draft，`buildChatSendRequestPayload` 原样写入 prompt。`buildMuseRefs` 仍按最终正文检查整数范围、边界、名称匹配和重复身份；请求复用构造结果的深拷贝，展示与请求的数组、引用对象和 range 不共享可变对象。空正文／空白正文且有附件的请求仍携带不带 range 的素材引用。

本次不改变接口字段、节点内容、上传回执、审核、落图或保存协议。2026-12-03 尝试 GET `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理拒绝（HTTP 000），未取得当前响应；核对依据为 `src/api/canvasConfig.ts`、[既有节点模板说明](canvas-config.md#画布节点结构核对依据)和既有上传／转换夹具。验证涉及 image/video/audio/entity 引用及 text 不生成行内范围；group 结构未修改，不声称已与当前线上响应一致。

验证入口：`useChatSend.uploadMentions.test.tsx`、`useChatSend.serverValidation.test.tsx`、`mention/chatMentionMaterials.test.ts`、`textReferences.test.tsx`、首页 `useHomeChatComposer.test.tsx` 和 `scripts/chat-reference-editor.browser.test.ts`。远程请求、任务与上传均隔离，不触发真实生成费用。

本次实际验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`git diff --check` 通过。以 `node node_modules/vitest/vitest.mjs run` 定向执行以下 18 个单测文件，共 222 项：

- Skill／模型／配置：`src/page/components/skills/skillSelection.test.ts`、`src/lib/models/useModelOptions.test.tsx`、`src/lib/models/canvasModelAvailability.test.ts`、`src/page/canvaspage/canvasConfigRuntime.test.ts`、`src/page/canvaspage/canvasGenerationState.test.ts`、`src/page/canvaspage/runner/canvasMediaGeneration.test.ts`。
- 聊天目录：`mention/chatMentionMaterials.test.ts`、`textReferences.test.tsx`、`chatModelValidation.test.ts`、`useChatModelSelection.test.tsx`、`useAiChatDialogController.materials.test.tsx`、`useChatSend.uploadMentions.test.tsx`、`useChatSend.serverValidation.test.tsx`、`useChatSend.acceptance.test.tsx`、`useChatSend.assetRegistration.test.tsx`。
- 首页与编辑：`src/page/mainpage/useHomeChatComposer.test.tsx`、`src/page/canvaspage/nodes/function/image-edit.test.tsx`、`src/page/canvaspage/nodes/function/image-edit-save.test.tsx`。

首轮有一项既有尺寸编辑测试绑定旧默认坐标 420；改为捕获操作开始时的真实布局锚点，并断言移动来源后仍返回原锚点，6 项图片保存用例重跑通过。未更改布局或图片保存生产逻辑。另执行 `node node_modules/vitest/vitest.mjs run scripts/chat-reference-editor.browser.test.ts src/page/canvaspage/nodes/function/image-edit-save.test.tsx src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx`，3 文件 12 项通过，其中包含 1 个真实 Edge 编辑器场景；菜单定位按当前名称查找，类型描述仍由分组提供，不再依赖旧的“名称 图片”拼接。

累计覆盖 19 个文件、223 项不同用例。测试初次启动曾因沙箱 esbuild 子进程 EPERM 受阻，获得执行权限后完成。新增及部分迁移测试仍受仓库既有 `.gitignore` 规则忽略，在工作区可运行但未自动纳入 Git；未改变忽略规则。检查了文档文件链接及 UTF-8 编码；未执行全量单测、生产构建或真实后端联调。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

首页提交也使用本文同一套 `museAssets`／`museRefs`和参数协议。`homeChatSubmission.prepareHomeChatRequest` 从上传完整回执与 Entity 转换节点构造请求。首页与画布会话仅展示已有的审核标记。首页先 Chat、后进入画布，context 确认本轮用户消息后才落图保存；一次性交接标识只在内存。接口清单与字段边界见[首页会话创作](home-chat.md)。

本文记录 2026-11-21 当前源码实际组装和发送的数据，区分 HTTP 请求、浏览器素材对象及待落图记录。用于排查上传素材或 @ 引用是否漏传，不代表后端协议已经联调通过。协议依据为用户提供的《Muse Canvas Chat 后端技术开发文档 (3).md》1.3.8.1 及前端改造验收章节；本文没有替后端决定未确认字段。

首次核查仅更新文档；随后按用户指令修复了落图失败清空输入与 HTTP 200 前入列的问题，第 6 节已更新为修复后的行为。浏览器调试连接被已有会话占用，未取得当前用户操作的 Network 请求；下列 JSON 是按生产发送器重建的结构示例，ID、模型和值为示意，不是实际抓包或真实接口样例。

## 1. 核查结论

| 项目 | 当前事实 | 结论及影响 |
| --- | --- | --- |
| 上传素材的节点引用 | 上传成功后以服务端节点 ID 进入 `museRefs`，未被 @ 的素材也发送 | 正常就绪素材没有因为未 @ 而被遗漏 |
| 上传结果完整对象 | `useChatSend` 将每份会话上传的完整 `uploadResult` 写入 `payload.museAssets` | 已补齐首次发送及原请求重试；Entity 另发送完整节点，档案 convert 发送完整节点 |
| @ 引用 | 同一节点只发送一条引用，多次 @ 合并为二维 `range` | 正常绑定的 @ 传 ID、名称、类型和位置，不传节点全文或文件；异常范围会被省略，详见第 4 节 |
| 新节点首次可读性 | 新上传／convert 节点在收到 initial 后才进入前端画布，发送流程不先保存画布 | 后端能否仅凭节点 ID 读取仍待 B02/B03，不能用前端落图成功证明后端已读到素材 |
| 受理后落图 | `initial.request_id` 匹配后调用原节点落图逻辑 | 正常路径保留；输入已在入列时清空，落图失败不回填、不重发 Chat，见第 6 节 |
| 人脸审核与 icon | 素材条、正文、消息与 Entity 详情沿用已有标记 | 首页与画布会话的 Agent、图片和视频模式均不调用审核接口，节点生成仍按模型要求审核 |

上传完整结果已接入，不因缺少 @ 而漏传；Entity 已按最新确认发送完整节点；档案也发送完整 convert 节点；后端读取／历史回显仍待联调。

### 2026-11-25 全部素材进入会话路径复查

在已有媒体节点补齐修复后，全局检索 `manualReferences`、`selectedEntities` 的写入点及 `agentsChatStream` 调用点，确认当前只有首页与画布两处请求构造入口。下表区分会话添加来源及最终发送形态；本轮没有发现其他静默漏传分支，未再修改业务实现。

| 进入路径 | 数据与发送链路 | museAssets 行为与验证 |
| --- | --- | --- |
| 画布聊天上传按钮／文件拖入，图片、视频、音频 | `AiChatDialog` → `useChatUploads` → `manualReferences` → `useChatSend` | 两个 UI 入口调用同一上传函数；完整 uploadResult 单项透传，三类同地址也不合并，移除项不再发送 |
| 创作档案直接加入会话，图片、视频、音频 | `CanvasArchivePanel` → `convertChatResources` → `manualReferences` | 真实 assetId 批量转换，完整 convert 节点进入请求；本轮集成测试保留转换适配器与浮层回调，仅隔离目录 UI 和网络 |
| Entity 目录加入会话 | `CanvasEntityMenu` → `convertChatResources` → `selectedEntities` | 完整 convert 节点，包括 content.results 的完整结果及节点外层字段，引用仍用节点 ID |
| 已有单节点加入会话 | `ADD_NODE_TO_CHAT_EVENT` → `useChatReferences` → `useChatSend` | 图片／视频／音频发送当前完整节点；画布 Entity 发送当前完整节点。上传、档案、生成结果先入画布后再引用均走此分支 |
| 组加入会话 | 同一事件携带组 ID，展开直属成员 | 混合图片／视频／音频／Entity／文本共 5 项引用，前 4 项进入 museAssets；组壳不作为素材发送，不重复落图 |
| 首页上传按钮／文件拖入与 Entity 选择 | `useHomeChatComposer` → `prepareHomeChatRequest` | 上传完整回执与 Entity 完整节点按加入顺序混排；新增三类媒体各与 Entity 混合发送、首次网络中断及原请求重试验证 |
| 正文 @、重复 @、删除 @ | 仅从当前素材池派生，`buildMuseRefs` 记录 range | @ 不负责添加或移除附件，也不会复制 museAssets；未 @ 的素材仍发送，纯文本粘贴不伪造附件身份 |
| 发送重试、首页交接及历史恢复 | `pending.payload` 冻结，交接只查询／落图／保存，历史映射保留 museAssets | 原请求重试原样复用载荷，不重新上传／convert；交接不重新 POST，也不从展示字段重建请求 |

文本节点继续按既有协议先保存，再仅发 `museRefs`；本地文档上传尚无服务端节点协议，加入阶段明确拒绝，不伪造空素材。上传中或上传失败会阻止发送；删除／移除、失效会话的迟到回调属于主动排除，不算请求漏传。Skill 发送到 `skillRefs`，不属于素材数组。

验证新增 `chatMaterialEntrypoints.test.tsx`：真实上传接收 Hook、档案／Entity 浮层、节点／组事件、发送 Hook、恢复记录及 API JSON 序列化均参与，断言最终 `apiFetch` 的 body 中完整素材与冻结载荷相同；目录 UI、上传／转换网络及流运行器隔离。首页补充 `useHomeChatComposer.test.tsx`，断言交给同一 Chat API 的载荷与导航前后快照一致。相关 13 文件／104 项通过，包括既有上传时序、关闭浮层、审核、受理、@ 与首页交接回归。测试按现有 `*.test.tsx` 忽略规则保留本地，不能视为已纳入版本控制。

本轮未增加 TSX 产品区域；测试 Harness 仅组合现有入口，职责清楚，无需拆分 UI。结构依据仍为已有接口样例、`src/api/canvasConfig.ts` 与[三接口对照](canvas-image-node-interface-comparison.md)；当前模板 GET 再次被本机代理阻断（HTTP 状态 000），未核对当前登录态模板，也未运行真实上传／Chat／AS 联调。上述结论限定为当前源码与隔离回归覆盖范围。

## 2. 实际 HTTP 请求

入口：`agentsChatStream(payload)`，固定完整同源路径为：

```text
POST /agent-api/v1/agent/canvas/public/agents/chat
Content-Type: application/json
Accept: text/event-stream
X-Agent-Name: muse_canvas
```

接口内直接声明上述完整 URL 和 `X-Agent-Name: muse_canvas`，不再读取聊天专用环境变量覆盖地址。开发与部署均由现有 `/agent-api/` 代理转发；公共请求层追加当前登录身份和菜单头，接口继续附加页面追踪头，本文不记录真实 Token。Muse 请求在发送边界按上述对照更名后执行 `JSON.stringify`，不添加普通聊天的 `stream:true`，不执行请求业务 Schema 校验。

### 2.1 新消息当前实际包含的全部顶层字段

| 字段 | 实际类型与来源 | 当前发送行为 |
| --- | --- | --- |
| `session_id` | string；当前项目／画布绑定的会话身份 | 必传，固定到本次提交的会话 |
| `request_id` | UUID string；新提交调用 `createUuid()` | 必传；显式重试复用原值 |
| `prompt` | string；会话草稿 | 必传；不 trim 改写正文，不补提示词。只有素材／Skill 时可为 `""`，是否接受由后端决定；全空输入按钮仍不发送 |
| `project_id` | string；发起时项目 ID | 必传；不是 `canvasProjectId` |
| `flow_id` | string；发起时画布 ID | 必传；不是 `canvasFlowId` 或 `FlowId` |
| `muse_mode` | `image` / `video` / `agent` | 必传；来自当前会话模式 |
| `skill_refs` | SkillRef[]；目录 key/name 和可选 range | 无选择为 `[]`，新内联选择携带 UTF-16 区间；不传完整目录信息，不双传 requiredSkills |
| `generation_options` | object；当前面板选择 | Agent 为 `{}`；图片为 `{image:{model,params}}`；视频为 `{video:{model,params}}` |
| `muse_refs` | `{type,ids:string[],name,range?}[]` | 无素材为 `[]`；来源是会话就绪素材及选中 Entity，按节点 ID 去重，每条 ids 为单元素节点 ID 数组 |
| `muse_assets` | object[]；完整 uploadResult、档案 convert 节点、已有媒体节点或完整 Entity 节点 | 每份素材一项；没有这些素材时为 []。已有文本仍只发 muse_refs。不裁剪扩展字段，Entity 保留节点外层，不加接口回执包装 |

**当前新消息发送 `muse_assets`，没有上传、档案、已有媒体节点和 Entity 时为 `[]`。** 上传项直接取完整 uploadResult（包括全部 resultData），Entity 项取完整节点（新素材取 convert 节点，已有节点取当前协议节点），档案项直接取完整 convert 节点；已有图片、视频、音频节点复用 `fromReactFlowGraph` 生成当前完整节点，保留扩展字段及当前结果。`assets`、`referenceNodes`、`canvasGraph`、`uploadResult`、`auditViews`、`auditStatus`、`isAssetRegistered`、`isCanva` 都不作为顶层字段传给 Chat。上传本身的请求、审核请求和 Chat 请求是不同接口。

### 2.2 多参考视频的完整顶层字段示例

假设会话有上传图 A、未被 @ 的画布图 B、转换后的 Entity，未被 @ 的上传音频及档案视频；正文为 `@图A @主体 @图A`。下面用 `imageUploadResult`、`audioUploadResult` 变量代表各自完整的 `upload_result.data.items[]` 原始单项，Entity 使用变量 entityNodeA 代表完整 Entity 转换节点。archiveNodeA 代表 convert.data.nodes[] 中的完整档案节点。内部字段不展开、不重新拼装。示例素材组合和参数能否被选中模型接受由后端判断：

```js
const payload = {
  "session_id": "session-example",
  "request_id": "9cdef123-4567-4890-8abc-0123456789ab",
  "prompt": "@图A @主体 @图A",
  "project_id": "project-example",
  "flow_id": "flow-example",
  "muse_mode": "video",
  "skill_refs": [],
  "generation_options": {
    "video": {
      "model": "selected-video-model-id",
      "params": {
        "aspect_ratio": "16:9",
        "resolution": "720p",
        "duration_seconds": 5,
        "enable_audio": true,
        "capability": "multi_reference_to_video"
      }
    }
  },
  "muse_assets": [imageUploadResult, existingImageNodeB, audioUploadResult, archiveNodeA, entityNodeA],
  "muse_refs": [
    { "type": "image", "ids": ["uploaded-image-node-id"], "name": "图A", "range": [[0, 3], [8, 11]] },
    { "type": "image", "ids": ["existing-image-node-id"], "name": "图B" },
    { "type": "audio", "ids": ["uploaded-audio-node-id"], "name": "音频C" },
    { "type": "video", "ids": ["converted-archive-node-id"], "name": "档案视频" },
    { "type": "entity", "ids": ["converted-entity-node-id"], "name": "主体", "range": [[4, 7]] }
  ]
}
```

Entity 被追加在普通素材之后，引用数组不按正文 @ 的出现顺序排序；`range` 指向正文位置。

`existingImageNodeB` 表示已有画布图 B 的当前完整协议节点，`id` 为 `existing-image-node-id`；不包含 React Flow 外层的 `data`、`selected` 等字段。

`enable_audio` 已由用户确认后端改为**可选**。上例表示当前面板已选音频开启；未选择时删除该键即可，不需要传 `false`、`null` 或占位值。省略后的后端默认行为尚未约定。当前前端已支持缺少该字段，无需改动发送代码。

以上 `params` 不是前端固定补齐的模板：发送器只遍历现有控件值，视频额外写入所选 `capability`。已知选项还原目录 JSON 原值（如 number、boolean），未命中目录的值保留当前字符串；没有字段就不补。图片不额外加入 capability，Agent 不生成媒体面板。详情见[生成面板说明](models.md#2026-11-21-chat-生成面板)。

显式重试读取 `pending.payload`，不重新选择模型、补字段或根据新目录改写旧请求；完整上传结果随 payload 持久化并原样复用，不因新目录、显示名或审核状态而重写。

## 3. 上传／转换数据实际停留在哪里

| 数据阶段 | 普通上传 | Entity／档案转换 | 是否进入 Chat body |
| --- | --- | --- | --- |
| 素材准备接口 | 上传申请 `isCanva:true`，轮询上传结果 | `/asset/v1/nodes/convert`，按真实 assetId/entityId 调用 | 这两类请求不等于 Chat 请求 |
| 完整结果保存 | `mediaUploadService` 将上传结果单项保存为 `uploadResult`，`resultData` 保存为 `canvasGraph` | 转换节点以 `canvasGraph.nodes` 保留 | 上传完整单项、档案完整转换节点及 Entity 的完整节点通过 museAssets 发送，同时保留落图快照 |
| 会话素材 | `manualReferences[]` 保留地址、缩略图、审核信息、`canvasGraph`、`uploadResult` | 档案进入 `manualReferences[]`；Entity 进入 `selectedEntities[].reference`，含主图及衍生图审核视图 | 整个浏览器对象不序列化到 Chat |
| 发送计划 | 从原节点建立 React Flow 投影及待落图 `referenceNodes` | 消费加入时的转换结果，发送时不重复 convert | 待落图节点只进浏览器恢复记录 |
| Chat 素材字段 | 由计划生成 `museRefs` | 同样生成 `museRefs`，Entity id 是转换后的节点 ID | 上传同时发送引用与完整回执；Entity 同时发送引用与完整节点；档案同时发送引用与完整 convert 节点 |
| 本轮用户气泡 | 保留完整 museAssets，并保存全部素材的本轮展示 assets／审核状态 | Entity 主图与全视图审核状态独立读取 | **气泡能看到附件不证明 `museAssets` 已发出**；上传／档案／Entity 详情显示在气泡上方，音频保留音频类型 |

按用户最新指令，`museAssets[]` 取会话保存的完整 `uploadResult`（上传结果单项），不取单独 resultData，也不拼装外层 code/data 包装。只收集仍在会话中的上传素材；不按 URL 合并不同上传，不因多次 @ 重复添加。Entity 不需要上传回执，将完整 convert 节点加入 museAssets；已有画布 Entity 通过保存适配器读取当前完整节点。创作档案 convert 的每个完整节点直接加入 museAssets，不包 code/data/nodes，不裁剪为 content.results。已有图片、视频、音频同时发送 museRefs 和当前完整节点，不猜造原转换或上传回执；文本沿用保存后只发送 museRefs 的约定。

已有媒体按 `nodeId` 读取当前运行态，复用保存适配器保留节点身份、版本、分组、坐标、尺寸、状态、连接、inputs、content 及原有扩展；不能只读可能过期的 `data.graphNode` 基线。适配器的图元数据不进入 Chat，只有节点进入 museAssets；已有节点不加入待落图列表，不会重复创建。引用已删除或缺少完整节点结构时停止发送并保留草稿，不再静默发送空素材。显式重试复用已保存 payload，不随之后切换结果或编辑节点而改变。

浏览器待提交记录结构为 `payload / createdAt / phase / acceptedRunId? / conflictRunId / display / referenceNodes`。其中：

- `payload` 才是实际 Chat body。
- `acceptedRunId` 是本地可选非空字符串，由匹配 initial 的真实 runId 写入，不是新增后端请求字段；落图失败后保留，阻止原请求重发。
- `display` 是本轮用户气泡的正文、Skill、附件预览和引用快照。
- `referenceNodes` 是受理后落图所需的 `id / label / data / inserted / type / position / parentId?`，`data.graphNode` 保存服务端节点。它不是接口请求字段。
- 完整上传回执保存在 `payload.museAssets` 中，不另设第二份持久化槽位；落图失败仍保留原 payload 与输入。

## 4. @ 引用是否漏传

正常链路为：素材进入会话 → 派生候选 `sourceKey` → 选择 @ 候选记录 `start/end` → 发送时将 `upload:<key>` 解析为服务端节点 ID → 合并到 `museRefs`。

| 场景 | 当前结果 |
| --- | --- |
| 上传后未 @ | 仍发送一条引用，省略 `range` |
| 同一素材 @ 多次 | 同一节点仅一条引用，`range` 保留多个位置 |
| 不同节点同名 | 候选名称编号后发送不同节点 ID，不因同名合并 |
| 上传节点在正文中的临时身份 | 通过 `sourceNodeIds` 换成真正节点 ID；不应发送 `upload:<key>` 作为最终 ID |
| 已有画布节点主动加入会话 | 复用 `nodeId`，不重新上传或 convert |
| 单纯选中画布节点 | 不自动加入会话，也不发送 |
| Entity 选择后没有 @ | 仍将其转换后节点加入 `museRefs` |
| 手工输入形似 `@名称` 的普通文字、未选择候选 | 没有绑定关系，不靠文本猜节点身份；不会自动产生对应 range |
| 删除会话素材 | 对应绑定移除；正文保留普通名称文字，该素材不再作为会话引用发送 |
| 范围不合法或正文切片不等于 `@名称` | `buildMuseRefs` 仍会省略该次 `range`；素材在素材栏中则仍以无范围引用发送 |
| mention 找不到素材栏对应节点 | 不额外创建孤立引用，不携带该 mention 的 range |

需要准确区分：上一轮取消的是**阻止整个请求发送的业务校验**，当前仍有引用身份映射、去重和无效位置过滤。因此发送体不是整个会话运行态对象的无处理透传。若要求连无效范围也原样提交，需要另行调整引用组装规则，不能把当前实现描述为已如此处理。

已有画布 `text` 节点可以引用；本地文本文件附件的节点来源仍待 B09，当前不能作为完整上传文本素材发送，不能归为“已经完整支持上传的类型”。

## 5. 人脸审核与通过 icon

### 5.1 发送与审核分离

首页和画布 AI 会话发送、重试时均不调用素材注册批次的 POST 或 GET 接口。`require_face_audit` 不触发会话审核。图片、视频和 Entity 即使带有未登记的 GS 地址也保留原值进入 Chat。只有[节点生成](runner.md#节点生成前人脸审核)按模型要求发起审核，批次格式见[节点素材注册接口](../engineering/requests.md#节点素材注册接口)。

### 5.2 图标与持久化

`readChatAuditDisplay` 将现有登记标记映射到素材条、正文标签及本轮用户消息。图片和视频取当前结果，Entity 的 `main`、`triple` 图片须全部通过才显示整体通过。画布会话保留逐图详情。历史消息沿用原始素材和展示快照，详见[人脸审核图标](chat.md#人脸审核图标)。

`payload.museAssets`、上传回执、Entity 节点和 `referenceNodes` 均不因会话发送新增或改写审核标记。原请求重试复用冻结载荷和 requestId，受理后按原流程落图保存。

## 6. 发送受理后落图

保留的实际时序为：

```text
上传／convert 已返回真实节点
→ 点击发送通过同步检查，固定提交快照、用户消息入列并清空已发送输入
→ 读取已有标记用于展示，按原条件保存画布已有改动
→ 保存 payload、展示快照和待落图 referenceNodes
→ POST Chat（请求使用原快照，用户消息已在列表）
→ 用户消息已在异步准备前入列；HTTP 200 且事件流就绪，只加入助手占位
→ SSE initial.request_id 匹配本次 requestId
→ 记录真实 runId
→ materializeChatReferenceNodes 插入缺少的节点
→ 记录插入状态，画布标脏
→ 本地落图与受理记录完成后移除发送提示，不再改写输入
  失败则保留原消息、真实 runId 和恢复证据，继续接收原运行，禁止重发 Chat
```

- 不是点击发送或 HTTP 200 就落图，也不等待最终生成完成才落图；关键回执是匹配的 `initial`。
- 已在画布的引用不再创建副本；新上传和 convert 节点保留原身份、内容，前端仅建立展示布局。
- 正常情况下重复 initial、同请求恢复不会重复插入；不在发送前调用画布保存接口。
- 受理前后端明确拒绝或网络失败，不提前插入本次新素材；原内容保留在消息列表，不回填输入，按原恢复规则处理。

`persistPointer(true)` 返回本地处理结果，捕获落图异常时返回 false，外层不执行 `onAccepted`。画布输入已在发送入列时清空，不再由该回调清理；若用户后来编辑，成功、失败及重放都保留新输入。真实运行和待落图节点保留，后续 segment 不清空落图错误。浏览器 pending 的 `acceptedRunId` 在 done 后可保留，但不再限制画布主动发送新的 Chat；不自动重发原请求；没有新增自动重发或手动落图修复入口。

## 7. 后续需要确认或处理的内容

1. **B01：关联与历史回显联调。** 上传完整单项已通过 museAssets 发送并随原请求重试保留。请后端提供非空请求对应的 AS 读取与历史响应，确认节点 ID 关联及后续消息再次引用的要求；历史预览解析已接入三种明确结构，见[用户素材展示](chat.md#2026-11-21-用户消息素材与历史预览)。
2. **B02/B03：确认首次新节点读取。** 明确上传和 convert 是否已登记可读节点，AS 能否在前端尚未落图时通过 `museRefs[].id` 获取完整节点；Entity 的完整节点发送格式已明确；档案完整节点载荷也已明确，后端关联读取仍需联调，不能以提前落图或另加字段替代。
3. **审核触发边界**由入口决定。首页与画布会话只展示已有状态，节点生成继续使用模型目录中的审核配置。
4. **本地落图失败后的输入边界：已调整。** 输入在发送入列时清空，落图失败保留消息、真实 runId 与恢复证据，不回填旧输入或覆盖新草稿，禁止原请求重发；不改变后端执行结果。
5. **B05：审核持久化。** 后端提供审核后重新获取节点／历史的字段样例，前端才能正确保证刷新后的 icon。

后端问题原清单见[后端待确认清单](../engineering/canvas-chat-backend-confirmation.md)，本次未把未确认载荷补成一种猜测实现。

## 8. 核查来源与验证

| 范围 | 生产源码 |
| --- | --- |
| 实际 payload 和 POST | [useChatSend](../../src/page/canvaspage/chat/useChatSend.ts)、[请求基础字段](../../src/page/canvaspage/chat/chatSendRequest.ts)、[生成面板](../../src/page/canvaspage/chat/chatGenerationOptions.ts)、[Chat API](../../src/api/chat.ts) |
| 上传数据保留 | [上传服务](../../src/lib/assets/mediaUploadService.ts)、[会话上传](../../src/page/canvaspage/chat/useChatUploads.ts) |
| 引用与待落图记录 | [引用准备](../../src/page/canvaspage/chat/chatReferencePreparation.ts)、[museRefs](../../src/page/canvaspage/chat/museRefs.ts)、[恢复记录](../../src/page/canvaspage/chat/chatRunRecovery.ts) |
| 受理后落图 | [运行事件处理](../../src/page/canvaspage/chat/museCanvasRun.ts) |
| 人脸审核和 icon | [展示状态](../../src/page/canvaspage/chat/chatAuditMaterials.ts)、[节点审核信息](../../src/page/canvaspage/chat/chatNodeReference.ts)、[素材标签](../../src/page/canvaspage/chat/ChatReferenceChip.tsx)、[Entity 标签](../../src/page/canvaspage/chat/ChatEntityChip.tsx) |

本轮运行现有 12 文件／66 项测试，全部通过：`chat.muse`、`useChatSend.uploadMentions`、`useChatSend.serverValidation`、`useChatSend.assetRegistration`、`chatAuditMaterials`、`chatAssetRegistration`、`museRefs`、`chatMentionMaterials`、`museCanvasReferences`、`museCanvasRun`、`useChatReferences`、`chatResourcePreparation`。

测试覆盖正常引用映射／多次 @／受理前后落图、会话不发起审核、Entity 全视图、icon、接口透传及素材转换作用域。首次核查的“museAssets 未组装”现已修复；落图异常后继续 onAccepted 已在后续修复。首次核查未新增或修改测试、未运行生产构建；后续修复验证见[聊天说明](chat.md#2026-11-21-修复落图失败清空与消息入列时机)。未完成真实上传 → Chat → AS → 历史全链路联调，也未重新取得当前节点模板响应。

最新校验、UI 删除与验证范围见[完整上传结果透传](chat.md#2026-11-21-完整上传结果透传与剩余校验清理)。发送仍保留上传就绪、节点落图结构和事务保护；不兼容旧字段。

Entity 最新发送字段及 null 状态验证见[Entity 主体对象发送](chat.md#2026-11-21-entity-主体对象发送与空状态修复)。当前 museAssets 与落图快照均保留完整节点，两者均不回写审核结果。


## 已有文本节点的无范围引用

画布文本节点加入会话以及首次发送前，均等待其最新编辑通过既有 nodes/save 保存成功。Chat 按既有节点身份发送，示例为 `"museRefs":[{"id":"node-text-example","type":"text","name":"文案"}]`；id/name 来自真实节点及素材名称，本例仅为字段示意。文本不允许 @，因此省略 range。正文预览 `textContent?: string` 仅保留在浏览器素材、消息和恢复展示快照中，不进入请求字段，也不把文本节点重新包装成 museAssets。失败及保存时序见[文本节点加入会话与预览](chat.md#文本节点加入会话与预览)。

### 会话混排顺序与请求隔离

`prepareChatResources` 在发送前将普通素材和直接加入的 Entity 按引用身份去重，并按浏览器 `addedOrder` 排列，沿用会话接收处相同的排序函数。`planChatReferenceNodes` 按该素材序列准备引用；正文绑定的引用仍保留各自 range。`addedOrder` 不附加到 `museAssets`、`museRefs` 或 `referenceNodes`；上传仍携带完整回执、档案仍携带完整节点、Entity 仍携带完整节点。字段与入口说明见[会话统一接收](chat.md#会话接收处统一混排与模式校验)。


## Entity 完整节点链路（2026-11-26）

Entity 的数据单位统一为 convert 响应 `data.nodes[]` 中的完整节点，不是裸 `entityObjects`，也不是 `{code,message,data}` 回执。弹窗加入画布继续保留完整节点基线；弹窗加入会话保留 `reference.canvasGraph.nodes`；画布加入会话保留 `nodeId`，首次发送时通过 `fromReactFlowGraph` 读取当前协议节点。因此已有节点的名称、版本、分组、布局坐标、连接、inputs 和 content 反映当前画布状态，原服务端扩展及素材尺寸继续保留，不将 React Flow 的 style/measured/selected 当协议字段发送。

### 请求字段与来源

| 字段 | 类型、必填与约束 | 来源／默认值 |
| --- | --- | --- |
| `museAssets[]` Entity 单项 | object；有 Entity 时一节点一项，包含下列完整节点字段 | 新主体为 convert 节点；已有主体为当前完整协议节点；无素材为 [] |
| `id / nodeType / kind / source / name` | string；Entity 为 task/entity/entity，id 是画布节点身份 | 服务端原值，不生成另一份业务身份 |
| `version` | number；转换校验允许省略，存在时为非负整数 | 样例为 0，不补默认值 |
| `groupId` | string 或 null；必填 | 未分组样例为 null；已有节点按当前分组 |
| `position / size` | object；转换的坐标及宽高允许 number、null 或缺省 | 新主体保留样例的 null；已有节点坐标取画布布局，尺寸取 persistedSize，不使用展示宽度补值 |
| `status` | object；样例 state/jobId/error 均为 null | 保留空状态，不补 idle；已有节点使用当前协议状态 |
| `connections` | object；incoming/outgoing 为数组；引用项为 id:string、role:string、order:integer或null | 新主体原值；已有节点保留当前连接，不补造引用 |
| `inputs` | object；必填，保留扩展 | 样例为 {}，不加默认模型、提示词或 Skill |
| `content.selectedResultId / results` | string或null / array；必填，Entity 没有普通结果 | 本次真实样例为空字符串和 []，不得把空字符串改为 null |
| `content.results` | 结果对象数组；type 为 main / triple / audio，每种最多一个 | 完整保留 camelCase 结果和扩展；字段与空值见[Entity 新结果协议](canvas-entity-results.md) |
| `museRefs[]` | id/type/name 为 string；type 为 entity，range 为可选位置数组 | id 等于完整节点 id；不是 entity_id；无 @ 时省略 range |

主体各字段与可空约束以 `canvasContent.ts` 的 `canvasEntitySchema` 及 [Entity 说明](entity.md) 为准，节点定义来源为 `graphDocument.ts`、转换边界为 `canvasResourceNodes.ts`。服务端额外字段保留，浏览器的 addedOrder、auditViews、canvasGraph 不附加到协议节点。上述空值是本次响应原值，不是前端统一默认值。

请求示意（变量代表完整原对象，不省略其字段）：

```ts
const entityNode = convertResponse.data.nodes[0]
const payload = {
  // 其余 Chat 字段沿用本页定义
  museAssets: [entityNode],
  museRefs: [{ type: 'entity', id: entityNode.id, name: entityNode.name }]
}
```

首页与画布会话均发送完整 Entity 节点，历史从 content.results 读取主图、衍生图及审核标记；museRefs 只引用 node ID。请求与重试 payload 冻结，待落图副本保留原登记状态；已有节点不重复转换，新节点仍在受理后落图。

### 结构核对与验证边界

本次以用户提供的真实 Entity convert 响应核对 task/entity/entity、groupId:null、position/size 的 null、status 三个 null、version:0、空连接、inputs:{}、selectedResultId:""、results:[] 和完整主体主图／多视图。已对照 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)。当前模板 GET 被本机代理 127.0.0.1 拒绝，curl HTTP 000，未取得最新模板响应，不声称完成线上一致性验证。

验证结果：`npm run typecheck` 与 `git diff --check` 通过。定向 Vitest 10 文件、147 项通过，文件为 `useChatSend.uploadMentions`、`useChatSend.assetRegistration`、`useChatSend.acceptance`、`chatMaterialEntrypoints`、`chatUserMaterials`、`useHomeChatComposer`、`homeChatEntryRecovery`、`canvasResourceNodes`、`graphDocument`、`chatAuditRegistration`（均为既有 *.test.ts/tsx 文件）。覆盖完整 HTTP body、首页重试、目录转换、单节点／组引用、当前字段与连接、null/空字符串/false/0/扩展值、审核副本、历史预览、受理落图与保存往返；同步修正两条旧测试按响应位置取值的预期，以当前选择顺序和业务身份核对。部分本地测试仍按仓库规则被 Git 忽略，未强制纳入版本控制；已跟踪的 graphDocument.test.ts 随本次变更同步更新。初次运行因 esbuild 子进程 EPERM 受限，获准后运行通过；未运行生产构建、浏览器端到端或真实 Chat 服务联调。本次仅调整 .ts 数据处理，不涉及 TSX 展示区域拆分。

## 同名引用编号（2026-11-26）

Chat 编号仅调整 prompt 中有绑定的 @ 名称、museRefs[].name 及对应 range。未 @ 的引用仍用原名且无 range；museAssets、上传回执及待落图节点使用原名。编号来自草稿的统一引用映射，不在发送时全局替换文本，重试沿用冻结载荷。

计数以完整 name 精确比较，扩展名、大小写和首尾空格都参与判重，不改引用区原名。图片／Entity 原图回退只影响浏览器展示，不进入请求身份。首页和抽屉使用同一规则；画布 `media_inputs` 与会话 `muse_refs` 均使用二维 `range`，节点身份字段分别是 `id` 和 `ids`，见[节点最终正文同步](runner.md#保存身份与最终正文同步2026-11-26)。验证范围见[专项验证](../engineering/development.md#节点--缩略图专项验证)。

重复 @、增删和重命名仍先按身份更新草稿，再由 buildMuseRefs 对照最终 prompt 构造所有 UTF-16 范围；同一素材在 Chat 中仍是一项加多个 range。原始 museAssets、模型参数、Skill、审核、请求身份和重试快照不改。节点编辑器将 `sourceKey` 映射为来源节点 ID 后复用同一聚合方法。


### 画布主动新 Chat 的载荷（2026-11-30）

画布已删除原请求重试入口；每次主动发送从当前输入构造新 payload 和 requestId，旧 pending／acceptedRunId 不阻止 done 后的提交。上传及完整节点字段不变，上一条冻结载荷不会自动重放。上文“原请求重试”描述仅保留作为历史验证及首页独立链路说明，画布当前规则见[done 后直接发送](chat.md#done-后直接发送-chat2026-11-30)。
