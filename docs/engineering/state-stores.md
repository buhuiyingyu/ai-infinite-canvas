# Zustand 状态目录与 React 读取

## 会话连接状态

[chatRuntimeStore](../../src/stores/chatRuntimeStore.ts) 的会话状态仅在当前窗口内存中维护。断网示例为 `{ "connectionPhase": "offline" }`，只展示变化字段。该字段不进入 HTTP、消息片段、跨窗口恢复记录或节点保存包。

| 字段 | 类型与必填 | 初始值 | 取值及约束 |
| --- | --- | --- | --- |
| `ChatSessionRuntimeState.connectionPhase` | 可选字符串 | 未设置 | `offline` 离线等待，`reconnecting` 等待或建立订阅，`syncing` 核对历史，`failed` 可重连，`uncertain` 可重新查询发送结果。正常连接和结束时清除。手动重新查询成功后关闭待确认提示，即使原请求仍处于 posting 阶段也不在此次核对中重建提示。 |

[连接调度](../../src/page/canvaspage/chat/chatConnection.ts)同步读取当前会话阶段。发送锁、取消回执与业务错误 `errorNotice` 继续独立。下文历史记录中的刷新恢复说明由[断网续接与手动重试](../features/chat.md#断网续接与手动重试)更新。

## 当前窗口发送提示与取消门禁（2026-12-19）

`ChatMessage.submission` 是当前窗口的可选发送元数据，只保留 requestId、展示状态及可选发送错误，字段与示例统一见[聊天说明](../features/chat.md#本地消息-submission-字段)。不新增全局 Store，不复制完整请求，不改变持久化 pendingSubmission／activeRun 结构。历史无交集时保留本地提交，明确受理后以真实 runId 归并；同一错误由消息提示与会话 errorNotice 去重展示。

`runningSessionIds` 继续承担当前会话运行限制。尚无 runId 的原 chat 只有在用户主动中止且连接确认成功时释放本轮锁；已知后台运行要依据 abort 业务回执或接口恢复。取消意图和回执只用内存 Map，旧 cancellation／run-cancellations 存储不读不写。abort 失败后一次只读核对：空闲解锁，原运行继续则保留展示反馈并恢复执行，其他运行或 pendingAsk 正常按接口处理。可选 resumedRunId 仅复制接口确认的原 runId，表示失败提示不再暂停请求，不存业务状态；done 后移除。查询失败不循环请求，未知请求不绑定其他运行。字段、临时控制方法与持久化边界见[聊天停止说明](../features/chat-cancellation.md)。

## 聊天恢复仅保留事务保护（2026-12-07）

`chatRecoveryData.ts` 声明 `ActiveChatRunPointer/PendingChatSubmission`，仅检查用于锁、去重和受理证明的身份与提交阶段；`chatRunRecovery.ts` 继续负责存储、跨窗口锁与恢复时序。不检查 payload 正文、时间戳、display 或 referenceNodes 内部字段，不裁剪扩展值、不迁移缓存。`chatCancellation.ts` 只识别取消操作身份及运行／请求身份。

真实运行不能使用 m_ai_ 占位身份；phase 仍为 preparing/canvas_saved/posting，已受理记录不能退回可重发状态。会话一致性、requestId/runId 匹配及存储失败处理保留。身份有效不保证展示字段完整，损坏数据可能在恢复消费处报错。目录 Skill 只识别对象容器。验证见[依赖移除说明](development.md#移除-zod-与字段校验2026-12-07)。

恢复状态和重试操作另有两项业务前提：历史必须明确返回 `activeRun: null` 才能清理事务，无法识别真实运行身份时保留原状态；首页重试必须有有效且未满 24 小时的 `createdAt`，拒绝时不改写原记录。存储读取仍不检查时间或展示字段，判断分别放在 `useChatRunRecovery.ts` 与 `useHomeChatComposer.ts` 的实际操作处，见[保护规则与验证](development.md#恢复状态与重试期限保护2026-12-07)。

## 统一会话错误展示状态（2026-12-04）

`chatRuntimeStore.ts` 使用 `ChatSessionRuntimeState.errorNotice?: string` 保存当前会话最新错误原文，初始省略／`undefined`。原 `sendNotice?: 'turn-in-progress'` 已替换，不再按业务错误码维护固定文案枚举。`showChatError(sessionId, message)` 核对当前会话身份、忽略空字符串，相同原文去重，新错误覆盖上一条；`clearChatError(sessionId)` 在新消息或答卡成功受理时清除。展示层不另写标题、解释或建议。

该值仅存在当前窗口内存，不进入接口、服务端消息或恢复事务；切换会话和清理会话时一起释放，同页历史更新通过原有对象展开保留。仍不恢复旧 `historyLoadError/connectionError/commandError/recoveryError` 四份正文副本；它们仅作为错误来源分类使用。字段约束、展示参数、示例及验证见[统一消息列表错误提示](../features/chat.md#统一消息列表错误提示)。

## 聊天事件类型统一（2026-12-03）

`liveChatRunStore.recordEvent` 直接接收 `Extract<MuseStreamEvent, { event: 'initial' }>`，类型来自 `src/api/museChatProtocol.ts`；旧 `AgentsChatStreamEvent` 已删除。运行身份与终态字段、初始化／结束／清理行为不变，不增加事件适配或状态副本。运行状态清理测试通过，整体范围见 [API 清理验证](requests.md#验证范围)。

## 无调用动作清理（2026-12-02）

`canvasStore` 删除无调用的 `runDag/removeGroupById` 声明与实现；保留选中节点／组执行、实际删除与解组入口、撤销重做和只读门禁，暂缓的布局动作不动。`uiStore` 删除无调用的 `openSubflow/openParamFor/toggleEdgeRoute/setPromptSuggestMode/setAssetPersistenceEnabled`，保留 `subflowNodeId/paramNodeId/edgeRoute/promptSuggestMode/assetPersistenceEnabled` 及其实际读取、关闭和离开清理；媒体持久化偏好仍从原 `canvas_asset_persist` 键初始化。

`chatRuntimeStore` 仅删除无调用的 `setTransitioning`，`transitioning` 字段、会话清理复位和输入锁判断继续保留。此次不删除状态字段，不更改默认值、持久化格式或恢复行为；验证与节点模板核对限制见[第二轮函数级清理](development.md#第二轮函数级冗余清理2026-12-02)。

## 无消费者状态清理（2026-11-30）

当前 Store 只删除已确认无业务读取的数据；共享模型目录完整响应、用户信息、当前项目与画布、消息与分页、输入锁、审核缓存、上传节点索引、资源队列及预算继续保留。`paramNodeId/subflowNodeId/edgeRoute/promptSuggestMode` 仍有界面消费者，本轮不改变这些功能或入口。

| 范围 | 已删除 | 保留的实际用途 |
| --- | --- | --- |
| `canvasJobStore` | `suppressed`、结果节点副本 `records[*].nodes` | `jobId/kind/toolCallId/state/error/syncError` 支持查询去重、错误与工具展示。固定节点的查询记录另保留可选 `nodeId` 核对原任务，`progress` 仅保存[生成中的查询百分数](../features/runner.md#生成清单的查询进度)。按用户、租户、项目、画布与 Job 隔离，不持久化。删除保护继续由 `canvasJobIntent` 维护 |
| `canvasStore` | 无业务用途的 `nextId` 及创建、导入、加载时的维护 | UUID 节点身份、`nextGroupId`、图数据和撤销重做 |
| `uiStore` | `creationSession`、进度归一化／序列化及全部进度 action；加载与聊天 Hook 的对应调用 | 原图中的 `sceneCreationProgress` 继续由图文档保留，不再复制到 UI Store |
| `liveChatRunStore` | `assistantPreview/todoItems/agentTraceItems/toolCallsByTurn`、`turnOrder/currentTurnId`、`completeRun`；复查后继续删除 `projectId/flowId/assistantMessageId/startedAt/updatedAt/finishedAt/errorMessage`、无写入方的 `succeeded` 状态和旧工具记录类型 | `runId/status/sessionKey/requestId/userMessageId`、initial 绑定及终态；取消、恢复和旧回调身份核对不变 |
| `chatRuntimeStore` | `runtimeBySessionId[*].sessionKey`、消息派生副本 `generatedAssets`、未使用的 `ChatTabRuntimeState/UploadedReferenceAssetMeta/createEmptyChatTabRuntime` | 字典键与 `currentSessionId` 为会话身份来源；工具资产直接由消息 `parts` 提供 |
| 上传与资源 | 上传句柄冗余元数据、反馈来源、无消费者诊断统计、`queuedBatchJobs/maxVisibleOriginals/maxActiveDecodedImages` 和 `ObjectUrlRevokeReason` | 批处理活动计数及并发上限继续调度，待执行任务只保存在模块队列；详见[上传句柄及资源预算](resources.md#上传句柄字段) |

以上均为浏览器内存状态清理，不新增持久化格式，不删除聊天恢复事务或服务端协议字段。TSX 修改只移除状态维护与 Hook 参数，未新增完整界面职责；检查过大组件后不做无关拆分。

节点依据：当前模板 GET 被本机代理拒绝（HTTP 000），未核对最新响应；依据 `src/api/canvasConfig.ts`、[既有模板说明](../features/canvas-config.md#画布节点结构核对依据)及已有测试样例验证。本次仅移除浏览器计数和副本，text/image/video/audio/entity/group 的字段、节点适配及保存格式均不改。

首轮清理验证：`npm run typecheck` 通过。定向执行 18 个文件／337 项：首轮 336 项通过，1 项仍断言已删除的 Job nodeId 副本；调整为核对真实画布节点身份后，单独复跑 `canvasJobs.test.ts` 的 103 项全部通过。最终这 18 个文件的相关用例均通过；不把首轮记成全绿。当时新增 `runtimeCleanup.test.ts` 的 5 项覆盖上传 processing／终态与多 owner、聊天 initial 身份和终态重启、资源预算回收及最后引用释放。原画布插入回归改为验证 UUID，保留连线、撤销重做与保存回读；上传及工具测试同步移除旧字段夹具。

本次测试文件：`src/stores/{runtimeCleanup,canvasStore.chatMedia,canvasStore.grouping,canvasStore.videoDownstream,canvasStore.contextMenu,homeChatEntryStore,canvasModelCatalogStore}.test.ts(x)`、`src/page/canvaspage/Canvas.insert.test.tsx`、`src/page/canvaspage/chat/{museCanvasRun,useChatRunRecovery,useChatSend.acceptance,useChatReferences,MuseToolPartCard}.test.ts(x)`、`src/page/canvaspage/runner/canvasJobs.test.ts`、`src/lib/assets/{mediaUpload,mediaUploadFailure}.test.ts`、`src/api/mediaUploadPayload.test.ts`、`src/lib/projects/projectService.test.ts`。花括号与 `.ts(x)` 仅用于列举，执行时传入实际文件名。

最终 `git diff --check`、31 个修改文件的 UTF-8 解码及 420 个本地文档链接的目标文件检查通过；已复核修改函数的中文注释。

Vitest 首次受沙箱限制无法启动 esbuild（spawn EPERM），经允许启动本地子进程后执行。保留既有 Zustand 弃用提示；未执行生产构建、浏览器冒烟或真实后端联调。新增回归及本次调整的既有测试受 `.gitignore` 规则忽略；本地可执行不代表已纳入 Git。

## 复查补充清理验证（2026-11-30）

本轮继续清理上表列出的聊天元信息、消息派生资产、资源队列统计和旧类型／工具；同步删除仅维护这些副本的事件转发、队列计数函数及调用参数。没有改动节点结构、画布结果适配、接口协议或持久化事务。UI Store 文件头已修正为当前职责。

`npm run typecheck` 通过。以下实际命令退出码为 0，10 个文件／163 项全部通过，覆盖运行身份、旧回调隔离、受理后清输入、取消与恢复、done 解锁、错误展示、工具资产和资源生命周期；`runtimeCleanup.test.ts` 新增失败释放批处理并发槽位并继续执行的用例，当前为 6 项。

```powershell
node node_modules/vitest/vitest.mjs run src/stores/runtimeCleanup.test.ts src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/museCanvasAdapter.test.ts src/page/canvaspage/chat/chatDoneSubmission.test.tsx src/page/canvaspage/chat/chatCancellation.test.ts src/page/canvaspage/chat/chatErrorPresentation.test.tsx src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx
```

首次 Vitest 因沙箱阻止 esbuild 子进程而退出（spawn EPERM），允许本地子进程后同一命令通过。`git diff --check`、当前工作区 34 个修改文件的 UTF-8 解码及 449 个本地文档链接目标检查通过，相关中文注释已核对。`museCanvasRun.test.ts` 已跟踪；本轮修改的 `runtimeCleanup.test.ts` 与 `useAiChatDialogController.materials.test.tsx` 仍受既有忽略规则管理，未强制纳入 Git。未执行生产构建、浏览器交互或真实接口联调；该结果不代表真实后端验收。保留的 `src/api/types.ts` 中 `generatedAssets: boolean` 属于接口能力开关，与已删消息数组不是同一个字段。

## 再次复查清理与错误提示（2026-11-30）

本轮删除聊天消息 `createdAt/kind`、无读写的 `turnVerdict/diagnosticFlags` 声明、会话四个只写错误字段、UI 当前画布的 `updatedAt`、资源句柄 `lastFailure`、解码结果 `blob`，以及 Hook 派生的 `failurePhase/ownerCount`。同步移除仅服务这些字段的类型、初始化、清空和传参。接口同名字段、聊天持久化指针、资源下载暂存 Blob、失败原因、排序时间、所有权、消息序号和运行锁继续保留。

错误来源分类迁至 `chatErrorPresentation.ts` 作为通知参数。控制器对当前会话的非空错误按来源更新现有 Toast；问答／计划失败直接提示，发送拒绝和中断继续使用已有提示，消息内错误仍保留。没有删除 catch、取消／重连、受理身份判断、失败保留草稿及卡片的逻辑。具体边界见[聊天错误来源](../features/chat.md#窗口输入与错误来源)、[资源预算与释放](resources.md#资源预算与释放)和[画布元数据](../features/canvas.md#浏览器冗余状态清理2026-11-30)。

验证命令如下，退出码为 0，12 个文件／146 项全部通过。`runtimeCleanup.test.ts` 当前 9 项，新增覆盖下载失败、解码失败和成功时 Blob 仍用于解码及资源释放；控制器回归新增通知分类、空消息／其他会话不提示，卡片回归新增提交失败仍提示并保留卡片。原测试中对已删错误字段的断言已改为核对通知或提示回调；项目版本／改名测试移除无消费者更新时间夹具，保留保存身份与版本断言。

```powershell
node node_modules/vitest/vitest.mjs run src/stores/runtimeCleanup.test.ts src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/chatDoneSubmission.test.tsx src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/museCanvasAdapter.test.ts src/page/canvaspage/chat/chatErrorPresentation.test.tsx src/page/canvaspage/chat/chatCancellation.test.ts src/api/projectVersion.test.ts src/page/canvaspage/renameCanvasProject.test.ts
```

Vitest 首次在沙箱内因 esbuild `spawn EPERM` 无法启动，允许本地子进程后同命令通过。类型检查首次提示测试仍引用旧字段，调整夹具和断言后通过，最终 `npm run typecheck` 退出码为 0。`git diff --check` 通过；检查范围内 44 个修改文件的 UTF-8 解码、457 个本地文档链接目标检查通过，已核对本轮修改函数的中文注释。测试复用现有文件，忽略规则不变，未强制纳入 Git。资源解码器和业务网络均隔离；未运行生产构建、真实浏览器、真实接口或当前节点模板核对，本轮不改节点结构和保存协议。

## 资源副本清理与刷新恢复（2026-11-30）

资源 descriptor 只保留 url/priority，删除 id/kind/canonicalUrl/variantKey 副本及没有实际策略消费者的 requestedSize/cachePolicy；资源 ID 仍按原规则生成。decoded 只保留实际展示和释放使用的 objectUrl/imageBitmap/renderUrl，Hook 快照只保留 state/renderUrl；下载 Blob、资源错误、并发、所有权和预算继续保留。回收计划不再返回 reason/estimatedBytesReclaimed；预算计算、候选排序和非预算八项上限不变。具体字段、默认值及边界见[资源说明](resources.md#申请输入与资源字段)。

重连失败改为提示刷新页面恢复连接，与实际初始化恢复入口一致；运行指针和输入锁仍保留，刷新时查询历史并续接真实运行。删除无人调用的 retryHomeEntry 返回项，修正 liveChatRunStore 中仍声称保存会话错误副本的注释。没有新增 UI 区域或重试按钮，也不改变取消、恢复身份校验及异常处理。

`npm run typecheck` 通过；首次检查发现资源测试仍使用已删除字段，修正夹具后复跑通过。定向执行以下实际命令，退出码为 0，12 个文件／149 项全部通过。新增回归覆盖同地址多 owner 复用、资源类型与变体隔离、非预算回收八项上限，以及重连失败后保留浏览器事务并重新挂载恢复 Hook、按原 runId 续接。`runtimeCleanup.test.ts` 当前 11 项，`useChatRunRecovery.test.tsx` 当前 27 项。

```powershell
node node_modules/vitest/vitest.mjs run src/stores/runtimeCleanup.test.ts src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/chatDoneSubmission.test.tsx src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/museCanvasAdapter.test.ts src/page/canvaspage/chat/chatErrorPresentation.test.tsx src/page/canvaspage/chat/chatCancellation.test.ts src/api/projectVersion.test.ts src/page/canvaspage/renameCanvasProject.test.ts
```

沿用本会话已允许的本地子进程执行方式，避免已确认的沙箱 esbuild spawn EPERM 限制。最终 `git diff --check`、检查范围内 50 个修改文件的 UTF-8 解码和 479 个本地文档链接目标检查通过；旧类型、旧重试文案与无调用回调在运行源码中无残留。测试在隔离网络／解码环境执行；刷新验证是 Hook 重新挂载，不是实际浏览器刷新。未执行生产构建、浏览器交互或真实接口联调。测试复用现有文件，部分文件仍受忽略规则管理，未强制加入 Git。

## 未使用局部声明清理（2026-11-27）

`canvasStore` 删除未使用的 `NodeSize` 类型导入；`chatRuntimeStore` 删除只互相关联且没有消费者的 `ChatRuntimeById`／`ChatRuntimeSetter` 类型别名；当轮 `uiStore.rollbackCreationSessionLastUnit` 只清理未使用声明；该进度状态及操作已在上述 2026-11-30 清理中删除。当轮 Store 字段、公开 action、初始化和持久化保持原实现；组件侧清理订阅不代表删除对应 Store 能力。实际检查见[安全清理验证](development.md#安全清理未使用声明2026-11-27)。

首页交接增加可选 `entry.composer`，由 `homeChatEntryStore.applyComposer` 检查目标身份及运行态后写入 `chatRuntimeStore`，成功立即移除该配置，保留交接身份直到历史／素材保存完成。配置快照不持久化；运行态只另外保存可选 `composerSelectionBaseline` 以阻止默认选型覆盖，素材计数变化或主动选择后解除，离开会话时一并清理。具体字段与原始参数类型统一见[首页配置回填](../features/home-chat.md#模型配置的一次性回填)。

新增 `src/stores/homeChatEntryStore.ts`，仅保存首页已受理提交到画布的 `entry: HomeChatEntry | null`，无持久化中间件及浏览器存储读写。字段为 projectId、flowId、sessionId、requestId、runId，均为必填字符串；默认 null，刷新后重新初始化。按 requestId 消费可避免旧回调清理新提交；离开目标路由或身份变化时清理。`chatRuntimeStore` 不再保存旧 homeSendScope，画布不再通过路由 state 自动发送。既有 Chat 持久化事务与入口标识分离，详见[首页交接字段](../features/home-chat.md#一次性标识与持久化边界)。

本文说明共享状态的源码位置、订阅方式及迁移后保持的生命周期边界。接口数据、浏览器运行态和持久化格式仍以各功能说明为准。

## 源码入口

主要业务状态位于 `src/stores/`；仅组合读取需要时提供 `src/storeHooks/`。聊天媒体日志模块在自身目录提供轻量 revision 订阅，不复制资产状态。仓库不提供 `src/stores/index.ts`，调用方按需导入具体文件，避免应用入口因鉴权或弹窗状态提前加载画布模块。

| 状态文件 | React hook | 职责 |
| --- | --- | --- |
| [uiStore.ts](../../src/stores/uiStore.ts) | [useUIActions.ts](../../src/storeHooks/useUIActions.ts) | 面板、当前项目和画布运行态；preview 使用 MediaPreview 携带只读结果详情，字段及清理边界见[媒体预览](../features/assets.md#预览运行态与字段来源) |
| [canvasStore.ts](../../src/stores/canvasStore.ts) | [useCanvasHistoryActions.ts](../../src/storeHooks/useCanvasHistoryActions.ts) | Store 保留图节点、连线、编辑与历史操作。该 Hook 仅返回 `redo`，画布不绑定 Ctrl+Z 或 Cmd+Z。`endRunToken` 保留[任务收尾入口](../features/runner.md#远程执行器参数和令牌收尾)，不写入 Store 或触发整图连线同步。[组内节点排列](../features/canvas.md#组内节点排列)由 `planGroupLayout` 计算成员外框，Store 负责组框补偿、集中写入与原有撤销时机。`connectSelection` 将[选区批量连线](../features/canvas.md#选区批量连线)及可选的新节点合为一次图更新和一条历史记录。`disconnectSelection` 按方向[断开选区外部连线](../features/canvas.md#断开上下游连线快捷键)，同步清理匹配的历史快照，不新增撤销步骤 |
| [canvasJobStore.ts](../../src/stores/canvasJobStore.ts) | `canvasJobs.ts` 读写，[useChecklistTerminalJobs.ts](../../src/storeHooks/useChecklistTerminalJobs.ts) 订阅终态 | 保存当前窗口 Job 查询状态和同步错误。[清单](../features/chat.md#生成任务逐项进度)按原尝试读取终态，百分比仍由各行单独订阅，固定节点的 `nodeId` 定义见[执行说明](../features/runner.md#job-查询-store-精简2026-11-30)。明确命中 `not_found` 后，`remove(keys)` 只删除本画布对应的记录。跨刷新拦截由 [canvasJobIntent](../features/runner.md#任务不存在时的清理) 负责 |
| [authStore.ts](../../src/stores/authStore.ts) | [useAuthStatus.ts](../../src/storeHooks/useAuthStatus.ts) | Token、当前用户与会话版本 |
| [uploadRuntimeStore.ts](../../src/stores/uploadRuntimeStore.ts) | 直接读取上传 Store（无独立列表 Hook） | 上传句柄与所属节点，阶段切换共用 `setUploadStatus` |
| [resourceRuntimeStore.ts](../../src/stores/resourceRuntimeStore.ts) | 无组件 Hook | 图片资源、调度队列及活动计数 |
| [insertMenuStore.ts](../../src/stores/insertMenuStore.ts) | [useInsertMenuState.ts](../../src/storeHooks/useInsertMenuState.ts) | 插入菜单屏幕位置、抽线松手时固定的画布落点与来源；`flowPosition` 随关闭或下一次普通打开清除，仅浏览器瞬态，字段与坐标边界见[抽线新建](../features/canvas.md#抽线新建节点) |
| [chatRuntimeStore.ts](../../src/stores/chatRuntimeStore.ts) | `CanvasSkillMenu` 直接读取 `updateSessionRuntime` | 当前窗口单会话输入、消息、技能选择及运行锁 |
| [canvasModelCatalogStore.ts](../../src/stores/canvasModelCatalogStore.ts) | [useCanvasModels.ts](../../src/storeHooks/useCanvasModels.ts) | 画布模型目录完整响应、加载状态与菜单重试；在内存中按类型读取 |
| [liveChatRunStore.ts](../../src/stores/liveChatRunStore.ts) | 按会话订阅运行记录 | 会话运行身份和终态；展示内容由消息 parts 维护 |
| [modalStore.ts](../../src/stores/modalStore.ts) | [useModalState.ts](../../src/storeHooks/useModalState.ts) | 通用弹窗展示数据与确认回调 |

## 读取与更新

画布 `useRFStore` 使用 `zustand/traditional` 的 `createWithEqualityFn` 创建。`useCanvasImageResources.ts` 和 `useCanvasSelection.ts` 分别为主图绑定与选中节点传入自定义比较函数，不能改回普通 `create`，否则 Zustand 4 会发出 `[DEPRECATED]` 警告。未传比较函数的订阅保留默认相等判断，`getState/setState/subscribe`、编辑动作、节点协议与持久化格式不变；其他不需要自定义比较的 Store 继续使用原入口，不统一替换默认比较规则。

定向回归 `src/stores/canvasStore.subscription.test.ts` 挂载真实 Store，检查自定义比较跳过无关更新、所选值变化触发渲染、普通订阅更新以及无弃用警告；只调整浏览器订阅入口，不涉及节点创建、转换或保存字段，本次不作当前节点模板接口一致性声明。该测试按仓库 `*.test.ts` 规则被 Git 忽略，本地执行不代表纳入版本控制。

无消费者状态清理：`uiStore` 不再保存 `compact`、`addPanelOpen`、`aiChatWatchAssetsEnabled`，对应 setter 与 `canvas_ai_chat_watch_assets` 的读写入口一并删除；旧浏览器键不读取、不迁移，也不主动删除。聊天折叠仍由 `chatPanelLayout.ts` 和聊天控制器维护，画布面板继续使用 `activePanel`。`assetPersistenceEnabled` 仍有媒体操作消费者，保持现有行为。

`liveChatRunStore` 不再保存 `logs`、`requestText`、`displayText`、`projectName`、`skillName`、`sessionId`、`doneReason`，同时移除日志摘要、日志追加和调用方仅为这些字段提供的参数。消息正文、Skill 展示及提交恢复仍由原消息与提交记录维护；运行 store 仅保留连接身份及终态；2026-11-30 删除 assistantPreview、工具快照、待办、展示轨迹及无人读取的时间和元信息，不再额外保存消息内容。字段与动作约束见[聊天运行态](../features/chat.md#运行-store-展示副本清理2026-11-30)。

`canvasStore` 删除无写入方的 `aiSessionRunningByNode` 和三个登记／清理 action；任务节点不再订阅该表或向标题传递对应标记。生成状态继续读取节点 `data.status`，见[画布说明](../features/canvas.md)。当轮未调整接口缓存、创作进度、运行记录清理时机及事务恢复格式；项目创建回执与用户资料的后续清理见下文，模型目录仍保持原状。

2026-11-14 本轮清理验证：`npm run typecheck`、`git diff --check` 通过。执行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatSend.test.tsx src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/page/canvaspage/chat/museCanvasMedia.test.ts src/stores/canvasStore.chatMedia.test.ts src/stores/canvasStore.grouping.test.ts src/page/canvaspage/nodes/function/rename.test.tsx`，8 个文件／164 项通过。Vitest 首次因沙箱阻止 esbuild 子进程报 `spawn EPERM`，获准在沙箱外重跑后通过。只调整既有测试夹具，无新增测试文件；本轮未执行生产构建、浏览器冒烟或真实接口联调，节点名称检查覆盖编辑 Hook，不代表完整页面视觉验收。

`useMediaUpload` 复用上传句柄阶段，组件本地保留文件、预检错误与逐项回执，成功值由父组件受控维护；不创建第二份全局任务表。`processing` 阶段参与所有 pending 派生和离页保护，`registerUploadIntent`、`setUploadStatus` 驱动新链路，旧上传动作、去重计数和本地预览字段已删除。Store 只保留客户端 id、阶段和 owner；文件名、项目、远程结果和错误由上传调用链及逐项回执维护，不再复制到句柄。聊天临时预览与逐项取消在 `useChatUploads` 中按作用域管理，不加入全局 Store，字段见[上传句柄表](resources.md#上传句柄字段)。项目、画布、会话及鉴权身份变化时中止本组件任务并忽略迟到回调；完整生命周期见[公共媒体上传](media-upload.md)。

组件读单个字段时直接用 `useStore((state) => state.field)`；多个字段组成对象时由对应 hook 使用 `useShallow` 浅比较。hook 只选择当前界面实际需要的字段或稳定 action，不返回完整画布或资源状态。`usePendingUploads` 只在句柄表变化时重新计算待完成列表；原 `useResourceActivity` 无调用方，已移除。

```ts
import { useAuth } from '@/stores/authStore'
import { useAuthStatus } from '@/storeHooks/useAuthStatus'

const token = useAuth((state) => state.token) // 单字段订阅
const { user, userLoading } = useAuthStatus() // 组合订阅
```

非 React 的 API、运行器和资源服务继续通过同一个 store 的 `getState`、`setState`、`subscribe` 读写；React hook 不能代替这些调用。`ModalsProvider` 保留在 `src/components/ui/modals.tsx`，从 `modalStore.ts` 读取状态并保持确认回调完成后关闭的时序。旧 store 路径不保留另一份 `create` 实例。

当前 Token 仍用 `localStorage.access_token`；画布手动 `canvas-graph-v1` 存取入口已移除，画布内容由资产服务卡片包自动保存，浏览器图只作为运行态和序列化校验结构。`uiStore` 不保存画布视口；React Flow 自行维护当前平移与缩放，接口返回的视口不用于恢复页面视角。上传中的 `__canvasUploadPlaceholder` 节点只在 React Flow 内存图展示，自动保存比较和业务服务构图均排除它及其临时连线；完整上传结果节点替换后才进入持久化图，上传入口不再额外显式调用保存。聊天恢复记录及其他持久化键继续按所属功能维护；格式分别见[身份与会话](../features/auth.md)、[画布](../features/canvas.md)和[流程](../features/flows.md)。聊天运行、上传句柄和图片资源依旧按原作用域与管理器清理。

## 项目创建响应与画布运行态

`uiStore.initializeCreatedProject(project)` 只消费 `POST /asset/v1/projects` 的 `data`，将接口 `id/name/version` 原名一次写入当前项目运行态、第一张画布的 `id/name`，并清理初始视图与 dirty 标记。画布 `updatedAt` 仍设为 `null`，等待画布读取接口提供保存基线，不使用项目更新时间替代。首页、项目页与画布首次创建共用此操作；`currentProject/currentFlow` 继续作为选择与编辑运行态。

完整创建回执、独立绑定结果和旧的 `selectCreatedProject/selectCreatedFlow/selectCreatedSession` 不再保存在 `uiStore`。Studio 由 URL 定位项目和画布；实际图版本及会话目录由画布读取接口提供。画布自动保存不创建项目或绑定会话；`ensureProjectChatSession` 的 `pendingBindings` 保存失败重试所需的绑定正文、结果和在途 Promise。该调用链内存记录不写入浏览器持久化，身份变化时清理。

`currentProject.version?: number` 是当前已读取的项目版本，0 是有效值。创建时取回执 `version`；分页直接使用接口 `version`，卡片在 Router `state.project` 中携带列表 `id/name/version`，默认入口将版本传入当前项目。后续画布快照从 `projectData.name/version` 更新项目名称与版本，顶层画布 `version` 不参与项目改名；项目改名成功后的回读只更新项目基础信息，不覆盖未保存画布。创建版本不是画布保存基线，也不代表后续写操作的最新版本。刷新或复制链接仍通过 URL 与接口恢复项目、画布和会话，不重发创建请求。

本次缓存清理验证：`npm run typecheck` 通过；Vitest 定向执行项目服务、请求客户端、聊天媒体和运行恢复的 4 个文件／57 项通过。项目服务测试新增用户字段投影、创建时运行态初始化和完整回执不驻留检查；创建与绑定重试代码保持原有实现。未执行真实接口或浏览器联调。

## 统一聊天生命周期

`useCanvasChatSession` 使用 URL 会话；URL 没有会话 ID 时，读取已确认归属的画布快照目录，只有明确空列表才申请并绑定会话；`chatRuntimeStore` 只保留当前会话的内存输入、消息、附件、Skill、模式和模型参数。刷新、离开画布或身份变化均清空未发送输入；重新查询同一绑定和收起面板不清空。`liveChatRunStore` 按后端 sessionId 保存运行事件。

Chat 模型选择由 `useChatModelSelection` 复用既有 `composerSelections`：切换模型／能力时，一次 `updateSessionRuntime` 更新 modelId、capabilityKey 和 values，当前窗口不出现中间参数组合，其他窗口不接收输入；参数回写还核对当前模型与能力身份。素材数量和可用状态实时派生，不持久化、不新增 Store；菜单只置灰，不追加禁用原因。问答选项与自定义内容也一次写回answerInputs[actionId] 的 selected/custom 内存对象，重新挂载时按当前 questions 过滤。对应约束见[模型说明](../features/models.md#chat-素材与参数约束)和[聊天说明](../features/chat.md)。

`runningSessionIds` 按真实 sessionId 控制输入与 Skill；收起不取消任务。`useChatRunRecovery` 只恢复当前绑定的一个会话，离开画布或身份变化释放订阅。旧 `chatMediaJournal` 已删除；Job 删除意图与恢复日志由 `canvasJobIntent.ts`、`canvasJobs.ts` 管理。

运行初始化仅对同一次仍在运行的真实 runId 或 initial 前请求消息身份去重，空 runId 不作为公共身份。结束/失败记录不能阻止后续初始化。恢复区分普通查询、流错误、流结束、命令不明及手动操作；连接失败计数不阻止历史查询。

提交与运行身份合并到 recovery 类别的一条记录，保留 pendingSubmission 与 activeRun 两槽。initial 一次更新，避免先删发送日志再写身份；展示快照固定到原提交。旧 run/submission 类别不再读写。整轮停止使用仅内存的取消意图和 operationId，旧 cancellation 存储不再读取；迟到响应仍须核对原事务及身份。 QA 与 Todo 卡片取消统一通过 resume 提交 decision=cancel，复用 submit-lock／control-lock 和 answered 受理回执，不再写取消事务或 qa-cancelled 展示回执。submitting／accepted 为 Hook 内存态，仅服务端 ask.status=cancelled 隐藏 QA；旧 qa-cancelled 值不再读取或迁移。失败通过现有恢复核对后再开放操作，原答案保留；字段与保留范围见[QA 取消的受理与显示边界](../features/chat.md#qa-取消的受理与显示边界)。所有结构、默认值和清理条件统一见聊天存储表。

运行存储读取失败或损坏不会当成空记录；媒体逐项隔离，删除标记不明时阻止重建。`chatWindowSync` 的 Web Locks 保留提交、取消、问答及媒体事务互斥；storage 与前台通知只触发运行事实补读。输入不存储、不跨窗口同步，无目录／输入合并或锁。

新存储键为 muse.chat.v4，按用户隔离，不迁移 tabs.v2/session.v1 等格式。字段与清理条件见[聊天存储](../features/chat.md#浏览器存储)。

第 4 阶段媒体更新通过 `updateMediaEntry` 在日志键的 Web Lock 内重读并合并，禁止异步返回覆盖整份旧日志。独立 `media-intent` 任务键同步记录删除／恢复操作；canvasStore 的 undo/redo 对比任务存在性，任务日志缺失也能抑制迟到重建。保存使用 saveAttemptId 与资产、状态和意图快照核对回执；这些都是浏览器记录，不新增 BFF 字段。媒体挂载版本仅在内存中，用于作废离开画布之前的查询与计时器。
## Chat v2 状态职责

未发送输入只在内存，类型和默认值见[窗口输入](../features/chat.md#窗口输入与错误来源)。pendingSubmission 仍保存原 payload、展示快照和 referenceNodes，用于已发起提交的幂等核对；不再保存 draftFingerprint。画布 AI 对话在点击时记录输入指纹，取得提交锁并通过同步检查后固定正文、素材、Skill、模型参数与清单快照，立即入列并清空本次正文、@ 引用、手动素材、主体、文档和 Skill；模型、模式和参数保持原值。仅当输入指纹和选区身份各自未变化时清理对应输入与本次引用节点的选中。initial 仍负责受理和落图，不再清空输入；失败、取消和迟到回执不回填旧内容，不改后续草稿，不删除历史消息、画布节点或资产。首页交接沿用独立生命周期。

当前待落图节点的 `type` 必填（taskNode/groupNode），`position` 必填（含数值 x/y），两者没有恢复默认值。画布 Store 手动创建任务时保留当前完整模板的 `data.graphNode`，用户名称覆盖模板占位名称；已有素材由资源导入入口提供完整 node。保存缺少当前原节点时失败，不从图缓存或旧运行态重建。详见[配置创建边界](../features/canvas-config.md)与[保存协议](../features/flows.md)。

消息保留 runId/index/ts、skills，接口 createdAt 只用于派生 ts，不再复制到消息；无消费者的 kind 和可选声明 turnVerdict/diagnosticFlags 已删除。生成任务元数据保存在工具 parts 中；历史经 museCanvasAdapter 映射为 ChatMessage，实时片段由 museMessageParts 更新，liveChatRunStore 不再保存工具或 turnId。分页 historyNextCursor/historyHasMore/historyRevision 只在当前会话运行态，首页由 applyMuseCanvasHistoryPage 原子更新消息、游标和递增版本；完整消息 afterMessageId 只在当前连接链，均不写 localStorage。追问副作用在 useChatAskSubmission，分页副作用在 useChatHistoryPages；没有新增全局 store。

历史、连接、命令、恢复记录错误已不再存入无人读取的会话字段，改由当前会话的错误通知展示；发送拒绝、中断、卡片提交和消息内错误仍保留各自提示，边界见[错误来源](../features/chat.md#窗口输入与错误来源)。没有增加错误面板或重试按钮。已删除草稿存储错误、保存重试、字段合并和失效 Skill 草稿隔离；新的目录 Skill 只识别对象容器，不检查内部字段。工具错误由消息 parts 展示，Job 错误由 canvasJobStore 保存，不再复制到 liveChatRunStore；媒体删除保护不变。

待确认提交增加必填 phase 与 conflictRunId，枚举、默认值及恢复约束以[聊天持久化表](../features/chat.md)为唯一来源。referenceNodes.inserted 仅表示内存插入，不能据此判断保存成功；posting 在 POST 前落盘，持久化失败阻止请求。409 目标不进入 activeRun 槽位；useChatConflictRun 的独立结果、核对状态与错误仅为组件运行态，刷新按持久化目标重新查询，不保存完整历史、不改变当前运行锁。旧格式校验失败继续隔离并提示，不补默认值或迁移。

## 退役供应商状态

uiStore 不再定义 publicApiKey、setPublicApiKey、publicVendorCandidates、setPublicVendorCandidates，activePanel 及其 setter 没有 models 分支。状态初始化只读取当前使用的配置；旧供应商缓存的定向 removeItem 清理已删除，不读取、迁移或恢复退役设置。

模型选项仅由共享公共目录派生，目录切换用户或清空后组件同步得到空列表，没有独立供应商缓存或刷新事件。图内旧字段转换见[画布说明](../features/canvas.md#退役供应商字段)。

useMediaUpload 将 context.isCanva（默认 false）纳入异步作用域，切换场景取消并隔离迟到回写。上传结果只读 items 顶层字段。 协议见[公共媒体上传](media-upload.md)。

项目业务版本不再保存旧属性或维护版本字段映射；画布查询保留 `projectData.version` 与独立的画布顶层 `version`，项目同步直接使用 `projectData`。不读取或迁移旧 Router state。相关类型、功能入口与验证见[项目说明](../features/projects.md#业务版本只保留-version)。


2026-11-21：ChatMessage 的助手展示源改为 parts，删除消息级工具、轨迹、Todo、QA 快照和全局 answerInputs；content 从 parts 派生，generatedAssets 副本已在 2026-11-30 复查清理。用户增加 museAssets 原对象保存；selectedEntities.reference 必含加入阶段准备好的节点。QA 输入由所属卡片本地维护。完整消息替换 parts，等待用户只关闭 SSE 不清 activeRun；历史／连接失败保留输入锁直至核对。现有独立错误字段继续保留，额外错误区已移除，未建立第二套全局状态。对应结构和验证见[聊天](../features/chat.md)。

### Chat 已受理但落图未完成的记录

浏览器 `PendingChatSubmission` 包含字段 `acceptedRunId?: string`：无默认值，匹配 requestId 的 initial 到达后，在落图前与 activeRun 一起保存真实 runId。它不属于 Chat 请求协议。落图失败保留 pending，不回填入列时已清空的输入或覆盖后改草稿；done／历史空闲仍可正常清除 activeRun，但 pending 中的受理证据不随之丢失，原请求重试据此停止，不重发 POST。落图成功并完成受理转换后才删除 pending。

`useChatSend` 的用户消息与助手占位现在只在 HTTP 200 建立有效 SSE 后写入会话消息数组；`liveChatRunStore` 的请求准备身份和运行锁仍可在此前建立，不等于已展示消息。字段、错误优先级及验证见[受理与落图边界](../features/chat.md#受理与本地落图的状态边界)。

## 2026-11-21 上传完整结果与校验清理

Chat 待提交记录仅检查 payload 的 sessionId/requestId/projectId/flowId；不再以完整请求 Schema 解析业务数据。完整 uploadResult 随 payload.museAssets 原样持久化。acceptedRunId 保留时普通发送和显式重试均停止，避免保留输入后重复执行。

验证及当前接口核对边界见[聊天说明](../features/chat.md#2026-11-21-完整上传结果透传与剩余校验清理)。

2026-11-21 Entity 发送补充：payload.museAssets 同时保留完整上传结果、档案完整 convert 节点与完整 entityObjects，后者不包含节点外壳。referenceNodes 仍保存完整节点，其中 Entity status.state:null 原样保留；不能用发送主体对象替代落图记录。原请求重试直接复用 payload，不按新目录或新审核结果重建主体对象。


2026-11-21 用户消息展示：ChatMessage.museAssets 同时保留首次 HTTP 200 入列与历史返回的原素材对象。浏览器展示 assets[].nodeId 为可选 string，mediaType 扩展为 image/video/audio/text/entity；pending.display.assets 同步保留这两个展示字段和审核状态，不影响外发 payload 和 referenceNodes。历史与首次发送共用只读素材映射，详见[用户消息素材](../features/chat.md#2026-11-21-用户消息素材与历史预览)。

## 严格节点写入与恢复格式

canvasStore 的加载和创建不再调用生产元数据归一化，不补 productionLayer、creationStage、approvalStatus；展示读取也不从 kind 或执行 status 推断审批字段。`replaceNodeFromServer` 整体替换完整节点及布局，保留范围见[执行说明](../features/runner.md#完整任务节点写回与接口缺口)。appendImportedNodes 不跳过缺少原始 node 的普通节点。复制及当前图文件导入保留 node 完整内容，只更新用户明确创建的身份和引用。

Chat recovery 只消费 `{activeRun,pendingSubmission}` 双槽格式。旧单条提交不再被包装成 pendingSubmission；异常原文通过读取层的 `invalidRecord?: unknown` 保留诊断，返回 damaged，不触发重发或迁移。该标记属于浏览器恢复层，不是 node 或 Chat 请求字段，没有服务端默认值。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](../features/canvas-resource-flow.md#本次严格节点复核验证)。

## 节点素材联动与撤销记录

[canvasStore.ts](../../src/stores/canvasStore.ts) 的 `applyNodeDataPatch` 按唯一节点 ID 定位一次，先同步文本节点的正文与输入，再只比较补丁涉及的字段。相同值沿用原节点引用，新增值为 `undefined` 的自有字段仍算变更。手动编辑保留任务类型校验、只读保护和延迟保存逻辑，只有组内节点需要比较组框所用尺寸。运行任务通过 `patchNodeDataWithoutHistory` 回写，不清空重做分支，也不调整组框。

Store 用 `WeakMap` 记录已完成连线同步的节点数组及其对应的边数组。仅当两个引用都匹配，且本次操作明确不改变连接关系时，才复用两端引用。位置、测量、选中和名称等操作可复用。手动编辑和运行补丁还要确认 `data.connections` 引用及上传、任务占位身份未变。内部标记 `connectionsUnchanged` 只用于本次提交，不进入状态、快照或保存数据。

加载、外部换图或撤销重做后，未记录的数组组合在首次节点写入时仍需校准。节点增删、替换、拖动后解散小组和实际改线走[完整连线维护](../features/canvas.md#缺失节点与单边连线)。[回归用例](../../src/stores/canvasStore.grouping.test.ts)检查首次补齐、连续拖动与编辑复用、外部换图后的重新同步，以及多目标断线后的编号、正文引用和撤销重做。

`appendUndoSnapshot` 保存操作前的节点和连线，撤销和重做栈各保留最近 50 份快照。是否清空重做分支仍由操作入口决定。批量连线沿用规划前捕获的图，版本回写、上传占位替换与方向断线仍按各自规则同步已有历史。建组与复制的入口差异见[画布说明](../features/canvas.md#建组和批量复制)。

`canvasStore.updateNodeData` 的浏览器选项新增 `preserveHistory?: boolean`：缺省或 false 时保留原行为，追加撤销记录并清空重做；true 时保留当前 historyPast/historyFuture，只更新节点。此选项不是节点字段或接口参数。`CanvasNodeGenerationControls` 自动补选传 `{deferAutoSave:true,preserveHistory:true}`，避免撤销素材操作后又被补选吞掉重做记录；用户手选模型仍记录独立撤销步骤。模型、模式、参数一次更新，素材、节点版本及连接不被替换。相关规则与验证见[模型说明](../features/models.md#素材驱动的自动选择)。

## 节点素材审核状态

[canvasMaterialAuditStore.ts](../../src/stores/canvasMaterialAuditStore.ts) 保存按项目／画布／目标节点隔离的 URL 审核结果及在途控制器，由统一提交入口写入，模型栏、发送按钮及参考栏按需订阅。生命周期属于画布，不属于输入框；卸载或切换时释放缓存、取消请求，审核函数负责解除 Store 订阅。无持久化中间件，不进入撤销历史，首页和 AI 会话不读写该缓存。临时 Store 自身仍不持久化；节点编排层另外将真实成功写入 canvasStore 的对应 content 和 graphNode，经既有自动保存／快照保存持久化。字段及取消规则统一见[浏览器审核状态](../features/runner.md#浏览器审核状态与生命周期)。

## 画布浮层的离开清理

全局 Store 的寿命长于画布路由；`CanvasApp` 卸载时仅重置浮层相关字段并关闭 `insertMenuStore`、`modalStore`，不整体重置 `uiStore`。清理范围见[画布说明](../features/canvas.md#离开画布时的浮层状态)。聊天折叠改为控制器本地状态，布局存储只保留宽度与停靠偏好，字段见[聊天说明](../features/chat.md#抽屉开关的页面生命周期)。

## 会话素材加入序号

`chatRuntimeStore` 的 `manualReferences` 和 `selectedEntities[].reference` 可携带浏览器字段 `addedOrder?: number`，上传占位也携带同一字段；完整约束见[会话排序运行态](../features/chat.md#排序运行态与发送边界)。序号由 `chatMaterialOrder.ts` 在异步操作前预留，只用于当前引用比较，不新增 Store 或存储键，不写入节点、接口或持久化卡片包。删除引用时该字段随引用释放；重新加入预留新序号。会话接收处派生混排、编号及模型统计，不存储第二份素材数组。


### 画布本地只读开关

`uiStore.viewOnly` 是当前画布本地只读开关：开启时清理活动编辑面板和连线悬浮状态；项目或画布 ID 改变后复位，同 ID 的名称更新保留。`canvasStore` 的删除、名称／参数修改、撤销重做、分组、导入与布局等用户命令增加只读门禁；后台结果及版本同步不通过这些用户门禁。


### done 释放会话区（2026-11-30）

四种 done 均结束 live 状态并清除对应运行锁；awaiting_user 继续保留 activeRun 作为卡片身份，不把“待回答”当作“正在发送”。pendingSubmission 和 acceptedRunId 不再决定画布 canSendMessage；每次主动新 Chat 持锁替换 pending，直到 initial 才替换 activeRun，旧卡届时不可操作。不新增 lastDone 或 submissionUncertain 持久化字段，不提供确认提示、同步或原请求重试入口。首页链路保持原规则。该约定覆盖上文旧的 acceptedRunId 普通发送门禁；完整规则见[聊天](../features/chat.md#done-后直接发送-chat2026-11-30)。


同日复查补修：接续 SSE 捕获订阅开始时的 pending 身份，仅后来的新提交使旧流失效；既有 pending／acceptedRunId 不阻止任何 reason 的 done 解锁。旧停止回执核对连接对象或运行身份、状态，不能写入新一轮。取消意图在新 Chat initial 前只绑定新 requestId，保留的旧卡 activeRun 不作为该次 abort 目标。记录格式与 Store 均未新增；详见[复查补修](../features/chat.md#done-与迟到回执复查补修2026-11-30)。

## Chat 三卡运行态（2026-12-17）

chatRuntimeStore 增加可选 messageStatus、checklistSelections 和 checklistSource。它们分别用于消息生命周期、本窗口版本勾选和文字操作来源，不新增服务端历史字段。liveChatRunStore.recordEvent(initial) 接收 SSE request_id/run_id，内存 record 继续使用原 camelCase。清单节点的本地去重、版本和编辑保护记录独立于画布内容；完整类型、默认及持久化边界见 [浏览器状态边界](../features/chat-protocol-20261217.md#浏览器状态边界)。
