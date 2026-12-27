# 聊天停止与取消回执

本文说明停止按钮的即时展示、本轮请求终止和其他任务隔离。取消反馈不持久化，任务字段和状态以接口为准；此前“取消失败跨刷新保留发送限制”的方案已取消。首帧前关闭已发出的请求提示“取消结果未确认”。abort 失败显示“取消失败”，接口确认原任务继续执行后显示“取消失败，任务继续执行中”。接口字段以 [Chat 类型](../../src/api/museChatProtocol.ts)和 [请求说明](../engineering/requests.md)为准。

## 操作与状态

点击停止后先同步登记“取消中”，按本轮 requestId／runId 选择本地请求中止或后台取消。未取得 runId 时由原连接确认主动中止，随即只读核对会话；已取得 runId 时才调用 abort。临时反馈不改写消息 parts、任务或节点状态。操作很快完成时允许直接呈现结果，不人为延迟成功提示。

[useChatRunControls](../../src/page/canvaspage/chat/useChatRunControls.ts) 按会话保存准备任务、流连接和停止中的 Promise。连续点击停止复用同一次操作。停止前记录连接与运行身份，等待准备任务退出后复核挂载状态、项目、画布和当前连接。旧连接清理时只注销自身。执行项目操作或切换画布时，[对话控制器](../../src/page/canvaspage/chat/useAiChatDialogController.ts) 复用 `cancelPreparation`，只取消原会话尚未发出的准备任务。

取消中、取消成功或取消失败均保留接口已经返回的正文、公开活动摘要、工具、媒体状态和卡片。图片、视频、音频的[生成提示](chat.md#本轮末尾的生成提示)按类型和显示状态合并，排在本轮助手内容下方，其他片段保留原位。`ChatBubble` 沿用接口状态，例如停止前最后收到两次正在执行的视频生成调用，列表仍显示“正在生成视频…（2）”。既有卡片只读／操作门禁、清单媒体归属和悬浮宿主规则保持原样。`ChatMessageList` 在本轮最后一条匹配消息及生成提示之后追加一条取消反馈，多段助手消息不重复追加，也不挪到其他轮之后。无匹配消息时沿用列表末尾提示。公开摘要仍可展开查看。

保留已接收内容不代表重新消费停止后的迟到事件；本轮断流、Job 停止与其他任务隔离继续执行原逻辑。取消反馈仅属于当前页面内存，不写回接口内容或浏览器持久化状态。

取消成功后，原轮加载图标暂停旋转，底部继续显示“取消成功”。进行中和已完成的思考活动固定使用脑形图标，无旋转动画。工具、媒体、生成清单、Todo 胶囊及 Portal 中的步骤弹层通过 `animation-play-state: paused` 暂停加载图标。原轮气泡同时移除[状态文字扫光](chat.md#进行中状态文字扫光)及其遮罩，避免文字停在半亮状态。保留图标、接口状态文案和已返回内容，不改变 part.status 或任务进度。取消中、取消失败和其他运行不套用成功暂停。接口确认失败后任务继续执行时沿用正常动画。刷新仍按接口恢复，不持久化动画状态。

取消提示区不再提供“重试取消”按钮，也不持有发请求的事件处理。失败后按原接口恢复流程处理；原任务恢复运行时，用户通过正常停止按钮再次停止。`ChatCancellationNotice` 只接收 `record`，将取消结果交给 [ChatSubmissionNotice](../../src/page/canvaspage/chat/ChatSubmissionNotice.tsx) 统一显示原有文案及图标。取消中和取消成功优先于同轮的本地“发送中…”与“正在思考…”提示，已返回的思考片段仍按接口显示。展示参数见[助手思考提示](chat.md#助手思考提示)。

`ChatBubble`、`MuseToolPartCard`、`GenerationChecklistCard` 和 `TodoProgressCard` 新增可选展示参数 `loadingPaused?: boolean`，默认 `false`；仅由匹配原轮的取消反馈 `status === 'cancelled'` 派生。它与既有操作门禁独立，不属于 API、消息／节点协议或持久化结构。卡片迁入悬浮宿主及 Todo 弹层 Portal 时继续传递该参数，避免 DOM 父级变化后恢复旋转。

展示回归：5 个文件／41 项定向测试、2 个文件／3 项隔离 Edge 用例通过，覆盖内容保留、原轮末尾唯一提示、其他任务继续与 760／360px 布局。类型检查的既有夹具缺失限制及验证依据见[核查记录](../../.cursor/docs/project-audit.md#2026-12-19-取消期间保留接口已返回内容)。

| 浏览器状态 | 消息展示 | 请求与输入 |
| --- | --- | --- |
| `cancelling` | 旋转图标和带扫光的“取消中” | 停止原流消费及本轮 Job 查询；等待 abort，停止按钮禁用 |
| `cancelled` | 静态 `IconBan` 和“取消成功”，原轮加载图标暂停、文字恢复原色 | 已取得运行身份且 abort 返回 `data.aborted === true`；释放本轮输入，不等待 SSE `done` |
| `cancel-unknown` | 取消结果未确认，后台任务可能仍在执行 | 仅停止本地接收，核对期间允许编辑，禁止提交。失败后可手动重试查询 |
| `failed`，尚未核对 | 警示图标＋取消失败，无重试按钮 | abort 未确认取消，触发一次历史／activeRun 核对，按接口状态恢复 |
| `failed`，接口确认原运行继续 | 警示图标＋取消失败，任务继续执行中 | 恢复 events、Job、卡片及正常停止按钮；提示不再暂停任务，done 后移除 |

abort 的 HTTP 200 不单独表示取消成功。该接口使用独立 `AbortController`，15 秒超时后显示“取消失败”，不跟随 Chat SSE 一起取消。`aborted:false`、HTTP／业务失败和网络失败不显示成功。原 chat 主动断流、超时、网络断连及页面卸载均不能作为服务端取消成功的依据。错误原因仅留在当前页面的操作记录。

取消意图和回执仅保存在页面内存，不写 localStorage／sessionStorage。旧 `cancellation` 与 `run-cancellations` 存储值不再读取或迁移，不恢复提示、不重建计时器。删除本地 30 秒推导失败的期限；保留 abort HTTP 请求本身的 15 秒超时，网络失败属于请求反馈，不代表后端任务已失败。跨窗口仍只发布原有命令完成通知，由其他窗口重新读取接口。

准备阶段先在原用户气泡显示“取消中”，`waitForChatPreparation` 立即结束本轮等待，随后显示“取消成功”并释放本轮锁；共享保存继续完成，迟到成功或拒绝均不能再发送 Chat。这些状态仅存于本地消息 submission，不创建后台取消事务。

发送时已立即入列并清空本次输入，取消成功、失败或接口恢复都不把原内容回填输入框，也不覆盖下一轮草稿。解锁后若输入为空，发送按钮仍因没有内容而禁用；输入新内容后按原门禁判断是否可发送。消息保留原提交内容与反馈，模型、模式和参数选择不由取消结果重置。

已发出 Chat 但尚无匹配 `initial` 时，关闭原 HTTP/SSE。`cancelPendingRequest(requestId)` 只确认本地停收，`cancelChatSession` 返回 false，保留 pendingSubmission，登记 `cancel-unknown`。恢复入口只读查询 `memory/context`。查询期间及失败时允许编辑下一轮草稿，`useChatSend` 同步拦截按钮与键盘提交。成功核对后清除本次取消门禁，有活动运行按原规则续接，空闲时可发送。未匹配身份的本地提交仍在独立提示中可展开，刷新后以真实历史为准。禁止从活动运行推测原请求身份，禁止自动补发 Chat 或 abort。

abort 失败后，恢复 Hook 发起一次只读 `memory/context` 查询：`activeRun:null` 清除原反馈并解锁；返回原 runId 且非 pendingAsk 时，保留“取消失败，任务继续执行中”提示，同时按真实运行续接 events、恢复 Job、卡片及停止按钮。返回其他运行或 pendingAsk 时清理旧取消提示，正常展示接口中的运行或待回答卡片。空闲不推导为取消成功，不把原取消绑定到另一个运行。接口核对后移除原气泡的本地提交记录，恢复中的等待提示由当前运行和已返回的内容决定；查询失败或字段无效时走原错误逻辑，不猜测继续执行、不循环查询、不重发 Chat 或 abort。再次取消先暂停本轮并废弃旧查询；done 到达后移除过时的继续执行提示。

## 请求停止范围

收到当前取消操作的 `aborted: true` 后，[取消入口](../../src/page/canvaspage/chat/chatCancellation.ts)调用 [clearCancelledChatPlaceholders](../../src/page/canvaspage/runner/canvasJobs.ts)。仅匹配当前项目、画布、会话、运行和 Job 身份，且节点必须同时为 `jobNode`、带明确的 Job 占位标记、ID 等于 `canvas-job:<jobId>`。从当前图、撤销和重做快照移除这些占位及临时边。等待取消、取消失败和本地尚无运行身份的中止均不做该清理。正式节点、已返回结果、其他任务和受理日志保留，刷新后按原流程核对后台任务状态。验证见 `canvasJobBatch.test.ts` 的取消成功与拒绝场景。

- `museCanvasRun.ts` 同步观察当前页面取消反馈，无论是否已有 runId 都关闭本轮请求，忽略迟到正文、卡片和媒体回执。失败释放本地等待和控制柄，后续只由接口核对结果决定是否重新续接。
- `canvasJobs.ts` 按浏览器日志中的 `sessionKey/runId/jobId` 移除本轮登记。独占的在途查询被中止；共享批量查询继续服务其他任务，取消项的响应不回写，下一轮查询不再携带这些 ID。
- 迟到结果不再改变画布，也不会由这些结果触发新的自动保存或保存回读。已经进入共享画布保存事务的请求继续原有时序，避免中断其他任务及用户编辑的保存；浏览器中止请求不能撤销服务端已受理的写入。
- 409 指定运行的观察流、清单延迟补位、Job 和旧卡动作统一使用 `findBlockingChatCancellation`。接口确认恢复后的失败反馈仅供展示，不能再关闭连接、屏蔽结果或禁用动作。刷新不保留屏障，新的接口结果决定后续处理。
- 新轮、其他会话、独立画布生成和原节点的独立重试保持自己的身份。旧回执不清除新轮指针，不解除新轮输入锁。

前端停止的是本轮请求链及展示消费；服务端是否真正终止已受理的模型任务，仍由 abort 的后端取消实现保证。本次不新增 Job 取消接口，不把浏览器回执写成服务端节点状态。

## 数据边界

### HTTP

请求仍为 `POST /agent-api/v1/agent/canvas/public/agents/chat/abort`，正文 `{ "sessionId": "session-example", "runId": "run-example" }`。两个字段均为必填非空 string，无默认值，保持 camelCase。业务信封 `data.aborted` 为 boolean，仅严格 `true` 确认取消成功。

### 当前页面的临时取消反馈

`chatCancellationState.ts` 使用按租户／用户／会话隔离的内存 Map，复用 `chatStorageKey` 只生成身份键，不调用存储 API。`chatCancellation.ts` 的取消意图同样只存在内存。以下字段仅为当前点击的协调参数，不是新增后端业务字段，不进入 HTTP、历史 parts、React Flow 节点、画布保存包或浏览器持久化。接口核对后仅保留原任务继续执行的失败反馈，其他旧反馈清除；页面刷新后从接口重新取状态。

| 字段 | 类型／必填 | 含义与约束 |
| --- | --- | --- |
| `operationId` | string，必填 | 浏览器 UUID；同次取消及其重试原位更新，无服务端含义 |
| `runId` | string，必填 | 已确认的原运行 ID；initial 前为 `""`，取得真实 ID 后绑定 |
| `requestId` | string，必填 | initial 前的原请求 ID；直接取消已知运行且没有对应 pending 时为 `""` |
| `status` | string，必填 | `cancelling/cancelled/failed/cancel-unknown`；点击写入 cancelling，不由消息文字推导 |
| `error` | string，可选 | failed 的原因记录，界面统一展示“取消失败”；其他状态省略，无默认值 |
| `resumedRunId` | string，可选 | 仅 failed 经接口确认原运行继续时复制 activeRun.runId，必须等于原 runId 且非 pendingAsk；缺省省略。用于追加继续执行文案并解除本次操作暂停，不是任务状态，重试和终态清除 |

`runId/requestId` 至少有一个有效身份。示例只描述页面内存值，不是存储格式：

```json
[
  {
    "operationId": "00000000-0000-4000-8000-000000000001",
    "runId": "run-example",
    "requestId": "",
    "status": "cancelled"
  }
]
```

失败后经接口确认继续执行的页面内存示例：

```json
{"operationId":"00000000-0000-4000-8000-000000000002","runId":"run-example","requestId":"","status":"failed","resumedRunId":"run-example"}
```

### Job 归属

`CanvasJobScope` 和 `canvas-jobs` 日志新增可选 `runId:string`，无默认值。Chat 实时入口使用公开消息的原 `runId`，历史恢复逐条按消息归属登记；不得把所有历史 Job 归到最新轮次。既有 `sessionKey:string` 同样可选。独立任务无需这些字段，不根据同一画布推断它们属于某次 Chat。

画布扫描可能先于历史返回。历史补齐 Job 归属后，已有查询也通过同一日志核对取消状态，并移除对应登记。删除意图仍由 `canvas-job-intent` 管理，不复用删除标记冒充取消，不删除已存在节点或修改后端 `status`。

## 源码与验证

- 取消协调：[chatCancellation.ts](../../src/page/canvaspage/chat/chatCancellation.ts)、[chatCancellationState.ts](../../src/page/canvaspage/chat/chatCancellationState.ts)、[museCanvasRun.ts](../../src/page/canvaspage/chat/museCanvasRun.ts)。
- 展示：[ChatMessageList.tsx](../../src/page/canvaspage/chat/ChatMessageList.tsx)、[ChatCancellationNotice.tsx](../../src/page/canvaspage/chat/ChatCancellationNotice.tsx)、[ChatBubble.tsx](../../src/page/canvaspage/chat/ChatBubble.tsx)。列表确定回执所属位置，取消组件只映射状态，共用提交组件展示，原消息 DOM 顺序和 Portal 归属保留。
- 请求隔离：[canvasJobs.ts](../../src/page/canvaspage/runner/canvasJobs.ts)、[chatJobs.ts](../../src/page/canvaspage/chat/chatJobs.ts)、[useChatRunRecovery.ts](../../src/page/canvaspage/chat/useChatRunRecovery.ts)、[useChatConflictRun.ts](../../src/page/canvaspage/chat/useChatConflictRun.ts)。
- 定向回归覆盖已发送后首帧前主动中止显示未确认、HTTP 200／initial 间隙、本轮迟到响应隔离、abort 业务失败／网络异常、原运行恢复／其他运行／pendingAsk／空闲、失败提示不阻止流和 Job、done 后清理、不持久化及其他任务隔离。浏览器使用持续 HTTP SSE 验证真实续接和结束，命令见[开发与验证](../../.cursor/docs/testing-validation.md#聊天停止专项验证)。

本次实际验证与类型检查限制见[取消分支核查](../../.cursor/docs/project-audit.md#2026-12-19-chat-主动取消与-abort-失败恢复)。此前结果保留为历史记录，不代表本轮基线。未执行全量测试或生产构建。

本次 GET `http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前模板响应。Job 验证使用已有真实模板样例 `src/page/canvaspage/fixtures/node-templates.http.json`；本次删除取消持久化及本地期限，不修改节点字段或类型，沿用原 Job／落图适配。Mock 验证不代表后端真正终止模型任务已联调。
