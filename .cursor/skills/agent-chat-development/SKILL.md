---
name: agent-chat-development
description: 修改 AI 聊天事件、运行恢复、取消、工具进度或聊天结果同步画布时使用。
---

# 聊天开发

遵循 `.cursor/rules/global.mdc`；验证统一参考 `.cursor/rules/testing.mdc` 和 `.cursor/docs/testing-validation.md`。

开发和修复前必须读取并使用当前宿主提供的 `systematic-debugging` 技能，按 [AI 开发补充规范](../../rules/ai-development.mdc) 核实协议、调用链及验收场景，异常先定位根因；技能不可用时如实说明。事件消费不得擅自增加后端字段校验、兼容或兜底，涉及 Entity 展示时先确认尚未明确的展示要求。

## 相关上下文

- `.cursor/rules/sse-agent-chat.mdc`。
- `.cursor/docs/sse-streaming.md`：涉及该领域时按需读取。

## 工作步骤

1. 确定影响首次请求、runId 事件订阅、恢复还是结果落地，追踪 `src/api/chat.ts`、`src/page/canvaspage/chat/AiChatDialog.tsx` 及实际控制器的调用链。
2. 按 `src/api/museChatProtocol.ts` 的 `MuseStreamEvent` 和 `src/api/chatStreamProtocol.ts` 确认当前 Muse v2 事件契约，不把底层帧解析与业务恢复混为一层。
3. 检查会话作用域、活跃运行指针和结果去重；恢复游标遵循 `.cursor/rules/sse-agent-chat.mdc`：未刷新断流可带最后完整消息的 `afterMessageId`，刷新不带，永不发送 `afterSeq`。状态变更时读取 `.cursor/docs/state-storage.md`。
4. 区分本地断开、服务端取消、页面卸载和后台继续执行，按实际终态收尾。
5. 画布相关变更同时读取 `.cursor/rules/canvas-runner.mdc`，保留节点标识、布局及项目归属。
6. 针对所改行为核查失败、取消、重复事件或恢复场景；更新流式说明，不在测试中重复触发真实生成。

## 本项目核查重点

明确本次修改属于聊天运行流还是普通任务结果查询；前端普通任务订阅及独立工具事件入口已删除，不能将聊天 SSE 验证当作任务轮询已覆盖。
