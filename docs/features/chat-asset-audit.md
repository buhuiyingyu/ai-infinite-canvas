# 会话素材审核回执与图标

本文说明 Agent Chat 的 `media.asset_audit` 接入、素材展示、普通图片通过后的画布同步及恢复边界。审核事件依据《Muse Canvas Chat 后端技术开发文档.md》4.15 和补充 SSE 示例，协议类型统一维护于 [museChatProtocol.ts](../../src/api/museChatProtocol.ts)。

## 展示与职责

[共用素材展示函数](../../src/page/canvaspage/chat/chatComposerMaterials.ts) 先移除素材条目的旧审核提示，再从 `readChatAuditDisplay` 读取当前标记。首页与画布输入区复用这一展示规则，首页的上传占位仍按上传状态单独展示。画布保留原始引用用于发送与正文同步，展示副本用于素材条和正文候选。历史消息仍使用原轮的审核快照。

后端执行审核，前端只消费回执。在已发送用户消息的素材缩略图及原有正文引用标签上，`SUCCESS` 显示现有通过图标，`FAILED` 显示不通过图标。`PROCESSING`、`UNKNOWN` 和没有回执均不显示结论图标；不显示新的审核中图标、不新增审核明细或按钮、不改变素材边框和图片布局。

同一轮同一素材被多个 Job 使用时，有明确失败就显示不通过；全部已关联 Job 明确成功才显示通过。清单已受理项中的 `media_inputs` 仅用于识别尚未回执的相关 Job，不能用另一 Job 的成功补齐其结论；审核快照到达后，实际参与审核的素材完全以该快照为准。未经回执关联的 Job 不从模型名或生成成功状态推定审核通过。

匹配使用素材的 `node_id/result_id/asset_id` 三元组。普通素材读取发送快照中的选中结果，Entity 按实际 `triple` 结果关联；原主图布局和全部素材的顺序不变。仅有名称、URL 或节点 ID 而缺完整结果身份时不猜测匹配。新结果、新轮次不继承旧结论；输入区草稿不接收旧 Job 的审核回写。

消息的 `auditPassed` 只用于展示。审核通过后仅修改当前画布上对应的普通图片，发送时的 `museAssets`、上传回执、引用、草稿和原始消息不变。独立节点的生成、审核和重试入口保持现状。

## 普通图片通过后回写画布

[chatAssetAuditCanvas.ts](../../src/page/canvaspage/chat/chatAssetAuditCanvas.ts) 在消息归并后处理本批明确为 `SUCCESS` 的素材。实时帧和重连的 `message.snapshot` 先合并待绑定回执，再核对事件身份和最新修订。每张图沿用消息图标的 `readChatAssetAuditMark` 判断，原轮所有关联 Job 都明确成功才写入。多图互相独立，其他图片失败不影响已通过的图片。失败、超时、处理中、未知、缺少回执或生成完成均不改审核字段，后续失败也不撤销已写入的 `true`。

1. 按原助手消息的 `runId` 找到用户发送快照。[chatUserMaterials.ts](../../src/page/canvaspage/chat/chatUserMaterials.ts) 从上传回执的 `result_data.nodes` 或档案、已有节点的完整对象取图，使用发送时的 `content.selected_result_id`。
2. 使用 `materials[].node_id/result_id/asset_id` 匹配原图。顶层 `node_id` 是生成目标。核对当前项目、画布和会话，跳过只读、取消、已删除、占位和非普通图片节点。视频、Entity、音频和文本不参与回写。
3. [mergeMediaAuditSuccess](../../src/page/canvaspage/canvasAuditRegistration.ts) 在当前画布节点上核对原结果 ID、媒体类型、资产 ID 和存储地址。切换选图后，仍保留的原结果可以标为通过，新的选中结果和节点顶层保持原值。原结果被替换则跳过。
4. 仅数据变化时调用 `patchNodeDataWithoutHistory`，由[画布自动保存](../../src/page/canvaspage/useCanvasAutoSave.ts)合并提交。保留位置、连线、选择和其他编辑，不新增撤销记录，不发起审核或生成请求。未成功保存时不保证刷新后仍有标记。

[useChatRunRecovery.ts](../../src/page/canvaspage/chat/useChatRunRecovery.ts) 只补当前活动轮、首页交接轮或断线前记录的运行，按此顺序确定一轮。普通历史浏览和翻页只恢复消息展示，不批量写入旧记录。独立的 409 运行核对不把其他运行的回执写入当前用户素材。

| 数据位置 | 类型与写入条件 |
| --- | --- |
| 节点 `content.results[].is_asset_registered` | 可选 boolean，无默认值。仅原图片结果审核通过写 `true` |
| 节点顶层 `is_asset_registered` | 可选 boolean 或 null，无默认值。仅通过的原图仍为选中结果时写 `true` |
| 同位置的 `isAssetRegistered` | 与相应新字段类型一致。沿用[双命名规则](canvas-http-protocol.md#参数原-key-读写与审核兼容)，只同步已存在的旧键 |
| React Flow 的 `data.content` 和 `data.graphNode` | 同步结果内容，顶层标记只写入 `graphNode`。保存使用现有[节点字段及示例](runner.md#审核成功回写与保存)，不写入会话回执、错误码或展示字段 |

## 接口字段

实时事件为 `event: media.asset_audit`；历史及 `message.snapshot.parts[]` 的类型为 `type: media.asset_audit`。两者其余字段相同，均没有默认值。

| 字段 | 类型、必填条件 | 含义与约束 |
| --- | --- | --- |
| `message_id`、`part_index` | string、number；必填 | 原助手消息及独立审核片段位置；位置从 1 起，与生成媒体片段独立 |
| `job_id`、`node_id` | string；必填 | 本次 Job 及生成目标节点；不把顶层 `node_id` 当作上游素材 |
| `event_id` | string；必填 | 同身份审核事件去重标识；SSE `id` 不参与跨连接审核版本比较 |
| `audit_revision` | number；必填 | 同 Job 的正的安全整数，只有更大修订可替换整份快照 |
| `materials` | array；必填 | 非空、三元组无重复的完整审核快照，不作为素材增量追加 |
| `materials[].node_id/result_id/asset_id` | string；必填 | 实际被审核的上游节点、结果及资产身份 |
| `materials[].status` | string；必填 | `PROCESSING/SUCCESS/FAILED/UNKNOWN`；审核状态与生成状态独立 |
| `materials[].error_code` | string；可选，无默认值 | `ASSET_AUDIT_REJECTED/ASSET_AUDIT_TIMEOUT/ASSET_AUDIT_UNKNOWN/ASSET_AUDIT_EXPIRED`；仅在 `FAILED` 时显示失败原因，缺码显示“素材审核未通过” |

以下为合成的完整审核事件示例，不包含真实素材：

```text
id: 1797638400002
event: media.asset_audit
data: {"message_id":"msg-1","part_index":4,"event_id":"audit-c-1","job_id":"job-video-c","node_id":"target-video-c","audit_revision":1,"materials":[{"node_id":"node-image-a","result_id":"result-a","asset_id":"asset-a","status":"SUCCESS"},{"node_id":"node-image-b","result_id":"result-b","asset_id":"asset-b","status":"UNKNOWN"}]}

```

审核通过或失败不改变生成状态；例如同一 Job 已收到 `media.completed`，素材 B 的 `UNKNOWN` 仍保持未确认。审核片段不进入 `readMusePartJobs` 的任务提取，也不创建生成任务、修改进度或触发重试。

## 归并与恢复

- [chatAssetAuditParts.ts](../../src/page/canvaspage/chat/chatAssetAuditParts.ts) 维护原消息、Job、目标节点与事件身份。首次实时审核先查可信绑定；没有绑定时由原连接缓冲，待媒体、清单回执或快照补齐后归并。独立冲突运行读取同样保留早到审核。
- [museMessageParts.ts](../../src/page/canvaspage/chat/museMessageParts.ts) 独立处理审核类型，按 `event_id` 去重并保护修订。相同／较小修订、重复事件和素材三元组集合错配均不覆盖已确认事实；新修订整份替换，不能合并成不同尝试的素材集合。
- [museCanvasRun.ts](../../src/page/canvaspage/chat/museCanvasRun.ts) 回读快照后继续处理待绑定审核，不因普通快照覆盖而丢失更高审核修订。关闭连接或取消原轮后拒绝迟到实时审核。
- [useChatConflictRun.ts](../../src/page/canvaspage/chat/useChatConflictRun.ts) 在独立连接回调中消费早到审核，再向 React 发布消息快照，避免 StrictMode 重复执行状态更新器而丢失缓冲事件。审核事件本身不触发 Job 同步，切换会话会释放原连接及缓冲。
- [chatMessageState.ts](../../src/page/canvaspage/chat/chatMessageState.ts) 合并历史时保留较新审核；活跃轮仍使用本地实时正文，但允许历史补齐更高审核修订。首次打开／刷新从服务端历史与快照恢复，不依赖本地通过缓存，也不重发生成或审核请求。
- [chatAssetAuditDisplay.ts](../../src/page/canvaspage/chat/chatAssetAuditDisplay.ts) 从当前列表的消息派生按原轮次与 Job 隔离的只读索引。文字确认新轮更新原卡时仍按原助手消息 `runId` 关联素材，不把其审核贴到新轮素材上。
- `ChatMessageList` 在自身 Context 中提供索引；`ChatUserMessageContent` 只派生素材副本，`ChatReferenceChip` 只更新角标。审核片段不渲染助手明细，不产生额外空行或独自结束“正在思考”提示。

## 浏览器运行态

| 字段 | 类型与存在条件 | 默认行为与持久化边界 |
| --- | --- | --- |
| `ChatAttachmentItem.resultId` | string；完整素材具有结果身份时提供 | 直接取已发送节点的选中结果／Entity triple 的 `id`；不推测或回写 |
| `ChatAttachmentItem.assetId` | string；接口结果提供资产身份时使用 | 沿用已有展示字段，配合节点和结果 ID 匹配审核；缺失不按 URL 补齐 |
| `ChatAttachmentItem.auditPassed` | 可选 boolean 或 null；消息素材派生时提供 | true 为通过，false 为不通过，null 为未确认；均只属于展示。其他入口未提供时继续沿用自身规则 |
| `ChatAttachmentItem.auditError` | 可选 string；明确失败时提供 | 公开错误码对应的图标提示，不新增明细。无结论／通过时省略 |
| `ChatMessage.assetAuditEventIds` | 可选 string[]；接纳审核时产生 | 本窗口按消息、Job、目标节点、事件 ID 组成的去重键；不发往接口、不写入浏览器持久化或画布 |

## 验证范围

### 普通图片回写验证

新增 `chatAssetAuditCanvas.test.ts`，使用仓库 [HTTP 模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json) 的图片结构、合成业务身份和隔离接口验证。覆盖上传、档案、已有图片、多任务、早到与旧修订、切换选图、原资产被替换、取消和跨画布保护。恢复测试挂载真实会话与自动保存 Hook，核对只提交通过图片的卡片包，模拟保存回执和查询后核对版本及两个登记字段。普通历史、失败回执不触发保存。

当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得登录态响应。已对照 [配置类型](../../src/api/canvasConfig.ts)、[节点结构说明](canvas-config.md#画布节点结构核对依据)及[三接口字段对照](canvas-image-node-interface-comparison.md)核对图片结构。`node_type/kind/source` 为字符串，`group_id` 可空，`position/size/status/connections/inputs/content` 仍为原有对象，`results` 为数组。未改变上传、转换、SSE 或保存协议。此次测试结果和限制见[验证记录](../../.cursor/docs/project-audit.md#2026-12-21-会话图片审核通过后回写画布)。

### 早期图标展示验证

专项入口：`src/page/canvaspage/chat/chatAssetAudit.test.tsx`、`useChatConflictRun.assetAudit.test.tsx`、`scripts/chat-asset-audit.browser.test.ts`。覆盖完整 SSE 分帧、重复事件、旧修订、整份替换、Job 提取隔离、结果身份变化、多素材与多 Job 汇总、登记字段不变、Entity triple、原轮取消、审核早到、历史恢复与活跃轮历史补齐。独立恢复 Hook 额外覆盖普通模式／StrictMode、会话切换后拒绝迟到事件，以及审核更新不触发任务同步。既有素材／消息回归使用 `chatUserMaterials.test.tsx` 和 `museMessageParts.test.ts`。

浏览器脚本使用独立随机端口 Vite 与隔离 Edge，真实 SSE 和历史请求均在测试边界拦截；不发起真实生成、审核或保存。截图写入 `artifacts/chat-asset-audit/`。测试文件沿用仓库 `*.test.ts/tsx` 忽略规则，不代表已纳入版本控制。

本次定向验证共通过 90 项单测和 1 项浏览器用例；包括上述专项以及 `useChatRunRecovery.test.tsx`、`chatCancellationPresentation.test.tsx`、`chatCancellationFlow.test.tsx` 回归。浏览器核对双素材、双 Job、重复回放、未知→失败→通过、刷新恢复、760／390px 展示和登记字段始终不变，未产生生成、审核或保存请求。

使用 `node node_modules/vitest/vitest.mjs run` 加上述测试路径执行。排除本地 `*.test.ts/tsx` 后的源码 TypeScript 检查通过；完整 `tsc --noEmit -p tsconfig.json` 仍有 8 条既有测试诊断，来自缺失的 `fixtures/muse-chat-20261217.json`、`flowConfirmation` 导入及相关参数推断，不涉及本次生产代码或新增测试。未为消除这些诊断改动其他任务的测试文件。

本次当前节点模板 GET 返回 HTTP 401，未取得登录态响应。展示读取依据 `src/api/canvasConfig.ts`、`canvasContent.ts`、仓库已有真实节点样例及用户补充审核报文；没有修改节点结构、上传、转换或保存协议。隔离验证不能替代真实服务联调。
