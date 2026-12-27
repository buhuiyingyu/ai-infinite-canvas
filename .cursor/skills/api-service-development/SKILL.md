---
name: api-service-development
description: 新增或修改接口函数、DTO、请求身份、接口测试隔离或 Vite 代理时使用。
---

# API 开发

遵循 `.cursor/rules/global.mdc`；验证统一参考 `.cursor/rules/testing.mdc` 和 `.cursor/docs/testing-validation.md`。

开发和修复前必须读取并使用当前宿主提供的 `systematic-debugging` 技能，按 [AI 开发补充规范](../../rules/ai-development.mdc) 调查协议、现有实现和验收场景，异常先定位根因；技能不可用时如实说明。后端数据按协议直接使用，不擅自增加存在性、类型、格式判断、兼容或兜底。

## 相关上下文

- `.cursor/rules/api.mdc`。
- `.cursor/rules/security.mdc`。
- `.cursor/docs/request-proxy.md`：涉及该领域时按需读取。

## 工作步骤

1. 在 `src/api/<功能>.ts` 定位业务接口与调用方；公共请求封装在 `src/api/client.ts`。先确认是否有可复用函数。
2. 核对实际后端契约、方法、查询/body、返回值及身份封装，新增类型仅覆盖已确认的数据。
3. 保留 API_BASE、鉴权、错误及现有重试语义，不引入第二套请求库。当前请求封装无内置 Mock 分流，测试 Mock 由验证环境隔离；幂等请求重试和 401 身份恢复的边界遵循 `.cursor/rules/api.mdc` 与 `docs/engineering/requests.md`。
4. 涉及流式响应时读取 `.cursor/docs/sse-streaming.md`；涉及画布保存时读取 `.cursor/docs/canvas-runner.md`。
5. 修改调用方需要同时处理失败、取消和 loading 收尾；共享协议沿用工作区源文件。
6. 验证接口变化和必要类型，注明 Mock 与真实服务验证的区别；更新对应接口说明。

## 本项目核查重点

浏览器隔离验证前检查普通请求、直接 fetch 和身份头的当前行为，拦截未授权的真实网络。
