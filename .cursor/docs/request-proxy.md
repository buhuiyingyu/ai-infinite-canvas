# 请求、身份与代理

## 普通请求

业务接口入口在 `src/api/`，请求封装在 `src/api/client.ts`，服务端 DTO 在 `src/api/types.ts`；普通接口只提交原始入参并返回原始响应。项目、流程、模型与资产的转换位于 `src/lib/` 对应业务模块。新增接口先搜索现有服务和 DTO；直接返回业务数据的普通 JSON 请求使用 `request`，需要保留 Fetch 风格请求配置与任务诊断的公共任务 JSON 请求使用 `requestJson`；Muse 聊天、历史和运行管理使用 `apiFetch/readApiEnvelope` 保留 BFF 错误字段，已有数字 `code/msg/data` 协议的普通接口使用 `requestEnvelope`，成功时保留原始响应，由业务代码校验和使用 `data`；流请求使用 `apiFetch`；媒体上传申请和查询使用 `requestEnvelope`，签名传输独立 fetch 发送原始 File，不附带业务身份。菜单和产品门户通过 `requestEnvelope` 的接口选项要求 `msg` 为字符串并保留原有失败兜底文案。当前字段与调用方式详见 [请求说明](../../docs/engineering/requests.md)，各功能字段从 [文档索引](../../docs/README.md) 定位。

`request` 与 `apiFetch` 均通过公共 Axios 实例发送真实请求；普通请求返回业务数据，流请求采用 fetch adapter 并返回 Response。GET/HEAD 的无响应网络错误最多尝试三次，写请求仅一次，避免重复生成或保存。

## 身份

- `getAuthToken()` 仅从 `localStorage.access_token` 读取原始 Token；store 的 `setToken` 写入、`clear` 删除此键，不读写 Cookie。运行态 token 从同一键初始化，用户初始为 `null`，由 `me` 接口填充。
- 普通请求与 `apiFetch` 共用 Axios 请求拦截器：Token 存在时覆盖 `Authorization: Bearer <token>`，不存在时移除该头；所有真实封装请求都设置 `x-menu-path` 为 `window.location.pathname`，包括 `/public/` 和 `/auth/`。
- `withAuth` 与 `withPublicWorkspace` 已删除，聊天、上传和任务服务直接传请求设置；流请求不再强制包含 Cookie。封装内 HTTP 401 共用一次刷新，成功后保存新 Token 并把原请求重试一次；刷新失败或重试仍为 401 时清理身份并跳转已有的 `/user/login`。字段与时序见[身份与会话](../../docs/features/auth.md)；当前主入口不安装旧 window.fetch 拦截器。
- 两处登录跳转共用 `src/lib/auth/loginRedirect.ts`：Axios 失效跳转在清理身份前记录当前完整 URL，启动时无 Token 也将该 URL 放入登录页 `redirect` 查询参数。格式见[登录跳转参数](../../docs/features/auth.md#登录跳转参数)。

请求头字段、浏览器存储格式及验证重点见 [请求说明](../../docs/engineering/requests.md)。

## 基址与代理

`API_BASE` 优先取 `VITE_API_BASE`；未显式配置时，开发和部署构建均默认同域根路径 `/api`。显式直连地址会绕过开发代理，部署构建则仅接受 `/api`。

Muse 聊天、历史和会话申请在各接口函数内直接声明完整 `/agent-api/` 根路径及 `X-Agent-Name: muse_canvas`，不再支持聊天专用基址环境变量。`apiFetch` 使用空 `baseURL`，不会额外拼接 `/api`；开发和部署沿用现有 `/agent-api/` 转发。

`npm run dev` 启动 Vite 开发服务，默认端口为 8888。`proxy.config.ts` 按路径前缀维护一套固定目标，`vite.config.ts` 通过 `createDevProxy()` 加载，切换 Vite mode 不改变代理目标。`/api/` 等前缀原样转发，仅 `/ws/` 启用 WebSocket 代理。测试与生产构建分别使用 `test`、`production` mode，部署后由 Nginx 按所在环境转发接口，详见[开发与维护](../../docs/engineering/development.md#配置与源码关系)。

静态构建只允许 `test` 或 `production` mode，要求 `/api` 基址；不要通过修改校验来掩盖环境配置错误。

## 流和保存

- 聊天事件由 `agentsChatStream`、`agentsChatRunEventsStream` 等函数处理；解析器只处理 SSE 帧，业务事件由上层分发。
- 项目画布保存由 `src/lib/projects/projectService.ts` 构图并清理数据，`src/lib/flows/cardBundleSave.ts` 按已读版本做差量组包；`src/api/flows.ts` 向资产服务提交 metadata、nodes/save 和 nodes/delete 请求。
- 流式异常、取消和真实后端失败需要分别验证；浏览器隔离夹具不能证明线上契约正确。

相关说明：`.cursor/docs/sse-streaming.md`、`.cursor/docs/canvas-runner.md`。

## 独立请求边界

应用已移除内置 Mock 路由；`VITE_USE_MOCK_DATA` 也不控制请求流向。

资源加载、OAuth、任务进度、工具事件以及部分调试/预览存在独立 fetch 调用，不应声称全部请求都经过 apiFetch。需要隔离检查时使用独立浏览器上下文并拦截真实网络，不修改业务请求逻辑来让检查通过。

本次实际检查范围及结果见 `.cursor/docs/project-audit.md`。
