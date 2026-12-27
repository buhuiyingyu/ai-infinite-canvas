# 聊天流与运行恢复

## 分层入口

| 入口 | 作用 |
| --- | --- |
| `src/api/sse.ts` | `createSseEventParser`，缓冲分片、解析 event/data/id/retry、结束时清理尾帧 |
| `src/api/chat.ts` | 聊天提交、运行事件订阅和服务端取消 |
| `src/page/canvaspage/chat/AiChatDialog.tsx` | 聊天 UI 及运行编排 |
| `src/stores/liveChatRunStore.ts` | 工具调用、媒体结果与运行状态 |
| `src/page/canvaspage/chat/chatRunRecovery.ts` | 真实运行指针与待确认提交日志 |
| `src/page/canvaspage/chat/museCanvasRun.ts` | Muse 流事件消费、工具与媒体卡片更新 |
| `src/page/canvaspage/chat/museCanvasMedia.ts` | 按 taskId 查询媒体结果并回写原画布 |

## 协议事实

Muse 对外事件以 `museChatProtocol.ts` 的 `MuseStreamEvent` 为准，运行 Store 与错误展示直接使用该类型，旧 `AgentsChatStreamEvent` 已删除；运行时白名单由 `src/api/chatStreamProtocol.ts` 校验。不要在文档中维护另一份完整枚举。thinking 表示面向用户的进度文本。

`agentsChatStream` 提交 sessionId/requestId；initial 只提供 requestId/runId，segment 提供助手消息 ID。events 使用 sessionId/runId，当前页面断流可带最后完整消息 afterMessageId；刷新不带，不发送 afterSeq。流内只有 done 结束整轮；恢复时成功历史 activeRun=null 也可确认无运行。abort HTTP 不直接解锁。完整字段见[聊天文档](../../docs/features/chat.md)。

SSE 解析器不承担身份、自动重连和业务去重的全部职责；这些能力需要查看实际请求方法与 UI 恢复链路。

## 修改时追踪

- 会话键与项目/画布/会话绑定，初始运行信息如何写入恢复指针。
- 当前分段完整快照如何续接，重复事件和已应用结果如何处理。
- 本地 abort、服务端取消、断线、页面卸载及恢复之间的差异。
- 终态如何结束加载及工具状态，失败时如何展示可读信息。
- 媒体和画布结果如何通过 `museCanvasMedia.ts`、`canvasInsertion.ts` 合并；旧 `canvasStreamSync.ts` 与 `canvasMutation.ts` 已从当前 Chat 源码中移除。

定向检查至少覆盖本次改动涉及的正常结束、失败、取消或恢复路径；不重新提交运行来替代事件续接。

## 聊天 SSE 与普通任务查询

前端普通任务 SSE 及专用帧解析已删除，不接替代接口。`src/api/tasks.ts` 只保留公共任务提交、结果查询和共用 DTO；`Canvas.tsx` 不再订阅任务流，但保留有 Token 时的视频定时恢复。旧 `src/api/toolEvents.ts` 和 `src/api/taskProgress.ts` 也不在当前源码中，不能据历史说明恢复旧订阅入口。

聊天首次提交、runId 事件续接、取消和媒体落图继续使用当前聊天协议。普通任务依靠现有结果查询更新状态和进度，修改 SSE 解析器不能作为查询轮询已验证的依据。

当前 Chat 使用隔离 HTTP/SSE 夹具验证续接与中断；任务订阅删除使用隔离生产预览检查零请求、图片结果查询和保存。验证命令及实际结果见 `docs/engineering/development.md`，运行边界见[执行说明](../../docs/features/runner.md#任务进度与恢复)。
## v2 恢复边界

segment 无 trigger，message.item 与历史助手共用定义并整条替换；result 为 messageId/text，todo_list 用 runId，media_result 无 pending。取消只由 done(reason=aborted) 终结，无 aborted 事件；abortedBy 可省略，提供时仅允许 user，字段来源见[聊天事件说明](../../docs/features/chat.md)。刷新先首页历史；运行中断线直接 events，完整消息游标仅内存保留，正常 events done 不重载。历史翻页 activeRun=null 不能解锁。详见[历史分页](../../docs/features/memory.md)。
