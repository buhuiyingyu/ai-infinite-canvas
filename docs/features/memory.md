# 聊天历史与活动运行

## 当前恢复投影（2026-12-17）

历史外层 id/runId/createdAt/index 与 activeRun 保持 camelCase，助手 parts 使用 snake_case；文本为 output_text，三卡是独立 card.*，工具 type 为实际工具名，媒体为 media。实时、message.snapshot 与历史共用同一投影，旧版本、旧动作和已核实 Job 终态受保护。afterMessageId 仅使用本轮已完整持有的完成助手消息；不发送 afterSeq。done 各种原因均释放输入，awaiting_user 仅保留原轮指针和卡片，插问后原卡仍可操作。下文旧嵌套工具片段、message.item 和等待时锁主输入的描述已替代。详见 [公开消息和状态](chat-protocol-20261217.md#公开消息和状态)。

## 分页历史直接消费（2026-12-07）

`getMemoryContext` 直接发送请求并读取 `MuseHistoryPage`，不检查请求或响应各字段的类型、必填、格式或范围，也不裁剪扩展字段。仅 size 为 undefined 时发送默认 20，其余值原样序列化。静态类型继续描述已知协议，实际缺失或错误结构可能在消费处报错。

仅保留历史用户消息 id/runId 一致性，避免把错误消息用于恢复；当前运行匹配、取消及防重发流程不变。HTTP、JSON 与服务端错误保持原链路，不再生成 Schema issues。下文历史严格检查描述由本节替代；验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

运行状态的业务判断位于 `useChatRunRecovery.ts`：只有明确的 `activeRun: null` 才允许清理运行和取消记录；缺失或无法识别真实运行身份时保留事务与输入锁，不把未知状态当成空闲。该判断不改变分页接口返回值或重新检查消息字段，详见[运行状态未确认时保留事务](chat.md#运行状态未确认时保留事务2026-12-07)。

## 历史校验提示（2026-12-03）

`getMemoryContext` 请求或整页响应未通过原有 Schema 时，分别提示“对话历史查询参数无效”和“对话历史响应格式无效”，校验条目保存在错误 `details` 中。Schema、默认分页大小、取消信号、BFF 错误及历史恢复规则保持；不再把 Zod 默认英文异常直接作为页面提示。旧记忆 DTO 已删除，历史类型只由 `museChatProtocol.ts` 推导。验证见 [API 清理验证](../engineering/requests.md#验证范围)。

首页创作交接仅在 `homeChatEntryStore.entry` 存在且项目、画布、会话匹配时启用 context 串行轮询，空页间隔 1 秒、总超时 60 秒。`getMemoryContext(payload, signal?)` 只接受当前 Muse 历史协议，第二参数为可选 `AbortSignal`，它只控制 HTTP 取消，不进入请求体。按用户项 `id === runId` 匹配本轮，必要时遍历 cursor；activeRun 始终使用最新页。轮询由原恢复 Hook 管理，成功同步或离开后停止，刷新不重建入口标识。详见[首页会话创作](home-chat.md)。

本页定义最新 parts 协议的历史分页。源码入口为 `src/api/memory.ts`，请求、响应及历史消息共用 Schema 在 `src/api/museChatProtocol.ts`；没有独立记忆面板或旧协议兼容。2026-12-03 已删除旧 `/memory/context` 请求分支、target 参数及重载；BFF 错误字段和请求／响应 Schema 校验保留，验证见[请求分支收敛](../engineering/requests.md#请求分支收敛2026-12-03)。

POST `/agent-api/v1/agent/canvas/memory/context` 在 `memory.ts` 中直接声明完整同源 URL 和 `X-Agent-Name: muse_canvas`，通过公共请求层发送，不再使用可配置业务基址；`x-menu-path` 统一使用请求发起时的 `window.location.pathname`，不在历史接口内设置固定菜单值；请求头规则见[请求说明](../engineering/requests.md#输入身份和错误字段)。

| 请求字段 | 类型、必填与默认 | 约束 |
| --- | --- | --- |
| sessionId | 必填 string，无默认 | 非空会话身份 |
| cursor | 可选非空 string，无默认 | 首页省略；下一页原样发送 nextCursor，不解析或自行生成 |
| size | 可选 integer，前端补 20 | 1–100；按整轮边界返回时 items 可超过 size，不裁剪 |

完整请求示例：`{"sessionId":"session-demo","size":20}`；下一页：`{"sessionId":"session-demo","size":20,"cursor":"服务端不透明游标"}`。

| 响应字段 | 类型、必填与含义 |
| --- | --- |
| items | 必填 HistoryItem[]，页内从早到晚；空数组合法 |
| nextCursor | 必填 string 或 null；hasMore=true 时非空，末页为 null |
| hasMore | 必填 boolean，指向更早消息 |
| total | 必填 null，不展示伪造总条数 |
| activeRun | 必填 null 或 {runId:string,waiting:boolean,pendingAsk:boolean}；仅首页用于运行恢复，翻页固定 null 不解锁 |

HistoryItem 公共字段 id/runId/createdAt 为必填 string。用户 role=user、runId=id，另含 content、skills、museRefs 和 museAssets；助手 role=assistant，另含正整数 index 和 parts。助手不读取消息级 content/assets/toolCalls/todo/askUserPrompt。parts 的文本元素含 partIndex/content，工具元素含 partIndex/toolCallId/toolName/status/input/output/outputPreview/errorMessage/startedAt/finishedAt/durationMs，可挂 todo、ask、assets。工具与卡片／媒体状态各自独立；可空条件以唯一 Schema 为准。`message.item` 与助手历史同形。用户 museAssets 暂存原始对象，预览映射待协议 B01，不根据旧字段拼装。详情见[聊天协议](chat.md)。

`useChatRunRecovery` 加载首页、合并权威快照并恢复 activeRun；`applyMuseCanvasHistoryPage` 在一次 Store 更新中提交消息、最旧游标与首页版本；`useChatHistoryPages` 单独处理向前页，不接触运行锁。首页与缓存有交集才保留更早页；无交集时重新建立连续窗口，不能把两段历史拼接后继续使用旧游标。首页首条消息已在缓存中时沿用原最旧游标，否则使用新的首页游标；仍在订阅的运行正文优先于首页快照。前插按 id 去重，现有实时消息优先。

同一次页面挂载、同一用户／租户＋项目＋画布＋会话作用域只发起一次自动初始化。初始化在微任务中检查生命周期版本，StrictMode 首轮清理后不发送作废请求；Hook 内的 `initialRequested` 为初始 `false` 的内存布尔标记，任何首页查询开始后置为 `true`，不持久化，作用域变化或真正卸载重进后重新初始化。重复的 `initial-load` 在请求中及请求后都直接跳过，不追加排队请求。

合法的空列表 `items: []` 与非空列表一样提交首页、游标及版本，算加载完成；仍单独读取 `activeRun`，不能以空列表判断没有后台运行。初始化失败显示错误并保留恢复信息，不因聚焦、重渲染或重复初始化而自动重试。空数据必须符合上表协议，不把 `data: null`、字段缺失或请求失败当作成功空页。

`useChatRunRecovery` 返回 `{ recover, loading, retryConnection }`，`retryConnection(): void` 在当前会话的离线等待、重连失败或发送待确认阶段触发只读核对。 `loading` 是按用户／项目／画布／会话作用域隔离的 Hook 内存状态，不进入接口或持久化数据。初始化及必要核对请求期间置为 `true`，历史提交后置为 `false`，不等待后续活动运行的事件订阅；请求失败同样结束加载，旧作用域响应不能清除当前加载状态。`AiChatDialog` 经控制器将此状态传给 `ChatConversation`：空消息区在加载时居中显示转圈图标和“数据加载中”，完成后恢复创作提示或消息列表；已有消息在后台核对期间继续展示，向前翻页仍使用顶部原有加载提示。加载提示使用 `role="status"`，减少动态效果偏好下停用转圈动画。

加载状态的定向验证位于 `useChatRunRecovery.test.tsx`，覆盖延迟请求、空页完成、会话切换时旧请求结束及当前请求失败；这类隔离测试不代表真实后端联调。

2026-11-30 加载提示验证：`npm run typecheck` 通过；定向运行 `useChatRunRecovery.test.tsx`、`chatDoneSubmission.test.tsx`、`useAiChatDialogController.materials.test.tsx`，3 个文件共 76 项通过。恢复回调调用方和控制器夹具已同步适配新的返回结构。未执行真实接口浏览器联调；本次只调整聊天加载展示及 Hook 状态，不改节点结构、转换或落图协议。

首页查询或转换失败时保留运行指针和已有输入锁。普通历史查询最多等待 30 秒，首页创作交接沿用自己的超时。断线耗尽会核对历史，仍有活动运行时提供“重新连接”，待回答状态恢复卡片。原轮尚未出现在历史中时保留对应本地消息。具体路径见[断网续接与手动重试](chat.md#断网续接与手动重试)。

聊天恢复订阅关闭 `window.focus` 通知，切换窗口或展开／收起聊天面板不会重查首页。跨窗口运行／提交身份变化、命令通知、存储清空、查询期间恢复记录改变仍可触发必要核对；内部 `state-changed` 原因与一次性 `initial-load` 分开，避免初始化去重吞掉这些查询。手动重试、命令结果不明及接回失败的恢复继续保留，请求中收到必要核对仍按既有队列合并执行。`useChatHistoryPages` 的用户翻页不受初始化标记限制。

恢复队列按以下优先级合并。`retry` > `online` > `reconnect-failed` > `command-uncertain` > `stream-ended` > `state-changed` > `initial-load`。自动联网用 `online`，手动点击用 `retry`，已有订阅或查询时不并发。仅在手动查询的有效响应合并后，移除本次请求的待确认提示，保留持久化提交记录。若旧查询已因离线中止，联网通知可排队一次。查询期间记录冲突会丢弃旧响应并重新核对，但保留当前查询及已排队请求中较强的语义，不能把命令核对拆旧流或重连失败后暂停自动续接降级为普通状态查询。恢复测试额外覆盖三类排队覆盖、重连失败查询自身的记录冲突，以及同一 sessionId 切换画布时清理旧连接、媒体作用域和待查队列；旧响应不得提交历史、恢复媒体或重新订阅。

当前标签运行态包含 historyNextCursor（string 或 null，初始 null）、historyHasMore（boolean，初始 false）、historyRevision（number，初始 0，每次首页成功应用加 1）；三者均必填，不持久化。刷新重新请求首页。顶部滚动及“加载更早消息”触发请求，同一首页版本不并发；锚定首个可见气泡恢复滚动位置。失败显示重试，400 不回退旧参数或自动循环。项目、用户、标签或首页版本变化后丢弃迟到页；Store 写入点再次检查版本及原游标，覆盖状态先更新而 React 尚未重渲染的竞争窗口。过期页不触发媒体恢复或滚动调整。

409 指定运行通过独立 events 核对，结果保存在独立核对状态，不插入连续历史或改变分页游标；顶部提交提示区已移除，页面不再单独展示这组结果。当前 activeRun 槽位只保存首页或新请求 initial 确认的运行。events 接续不要求一定有 initial，仅在收到与待确认 requestId 及运行身份明确匹配的 initial 时归并原提交，见[聊天恢复](chat.md)。

刷新先历史，再按 activeRun 订阅 events 且不带 afterMessageId；当前页面已知运行断流直接 events。分页发现媒体任务时复用媒体日志、删除抑制与公共结果查询，不自动复活用户删除的节点。首页失败保留本地恢复信息，不能视为空闲。

续接收到 done:awaiting_user 后只释放连接、保留指针和主输入锁。收到 finished/aborted/error 后，终态清理等待会话提交锁，在锁内再次核对 runId，先清理匹配的活动指针与取消意图，再解锁输入。该终态事务不能采用普通观察写入的“锁忙时跳过”，否则会留下“输入已解锁、发送仍因旧身份禁用”的窗口；后续运行已经接管身份时不清除它。正常完成不重载历史，done:error 触发核对。

验证入口：[恢复测试](../../src/page/canvaspage/chat/useChatRunRecovery.test.tsx)覆盖 StrictMode 初始化、恢复队列、跨窗口通知、会话切换和迟到结果。完整生产页面使用 `scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 验证新 parts 历史中的 QA 恢复、原轮次提交和终态解锁；当前执行结果见[实施记录](../engineering/canvas-chat-upgrade-plan.md#10-本轮实施记录)。不再引用已不存在的旧控制器测试文件。

单会话入口由 `useCanvasChatSession` 读取后端项目绑定；历史只查询该 sessionId，不遍历本地打开／关闭会话目录。刷新仍恢复历史和 activeRun，但不恢复未提交正文或问答填写。严格 V2 历史 Schema 不因取消标签与草稿而放宽，缺失 items、nextCursor、hasMore、total 的接口响应仍报告错误。

2026-11-14 浏览器隔离验证：使用 Edge 和 Vite development（保留 StrictMode），空／非空历史初始化均只有一次真实网络请求；显式派发三次 `focus` 后仍为一次。有数据时点击“加载更早消息”另发一次带 `opaque-older` 游标的请求并显示旧消息；首页 503 后手动重试另发一次并清除错误；空列表带 activeRun 时只连接一次 events，显示 result 并在 done 后不重查历史。同源第二页面写入 command 键产生真实 storage 事件，四种场景各补一次必要核对，无页面异常。窗口切换已执行，但无界面及有界面自动化环境均未产生原生 focus，因此系统窗口焦点行为仍需人工复核，不能以显式派发代替该项验收。未连接真实后端。

原 `searchMemoryEntries`、`updateMemoryEntry`、`deleteMemoryEntry` 无业务调用，前端封装已移除；分页历史 `getMemoryContext` 仍是现用入口。

2026-11-21 已迁移 parts 历史和挂起恢复，移除旧快照类型及全局 QA 输入。当前验证结果与真实接口限制见[实施记录](../engineering/canvas-chat-upgrade-plan.md#10-本轮实施记录)。此前带日期的验证只说明对应时点，不作为本次新协议验收。
