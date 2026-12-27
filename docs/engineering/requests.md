# 请求、接口与流式通信

## 续接请求控制

[事件订阅](../../src/api/chat.ts)只将 `sessionId`、`runId` 和可选 `afterMessageId` 写入查询串。以下是本地调用参数示例 `agentsChatRunEventsStream({ sessionId: 's', runId: 'r', managedRetry: true }, handlers, signal)`。两个开关都不进入 HTTP 请求。

| 参数 | 类型与必填 | 省略行为 | 作用 |
| --- | --- | --- | --- |
| `agentsChatRunEventsStream.input.managedRetry` | 可选 boolean | 未启用 | 为 true 时由[聊天续接](../features/chat.md#断网续接与手动重试)统一调度，向公共层传 `retryNetworkErrors: false`。 |
| `apiFetch.init.retryNetworkErrors` | 可选 boolean | true | false 时禁用 [send](../../src/api/client.ts) 的 GET／HEAD 网络重试。鉴权刷新逻辑保持不变，POST 不因断网自动重发。 |

## 接口数据直接消费（2026-12-07）

聊天、历史与 Skill 已移除 Zod 及逐字段替代校验；保留 TypeScript 声明，读取 BFF 信封后直接消费数据。没有字符串长度、必填、枚举、数值范围或字段类型检查，也不裁剪扩展字段。格式问题可能在消费处暴露，不再生成 Zod issues；HTTP 状态、JSON 解析、服务端业务错误及诊断保持原链路。`getMemoryContext` 仅在 size 未传时使用默认 20。

业务身份、权限、取消、恢复与保存保护仍由业务函数执行。下文带日期的 Schema 描述属于历史记录，当前边界以[依赖移除说明](development.md#移除-zod-与字段校验2026-12-07)为准。

## 类型导出收敛（2026-12-03）

本轮只清理静态类型：`museCanvasTypes.ts` 移除 6 个无调用别名（`MuseCanvasQuestion`、`MuseCanvasAskCard`、`MuseCanvasGeneratedAsset`、`MuseCanvasHistoryItem`、`MuseCanvasHistoryRequest`、`MuseCanvasChatRequest`）；`types.ts` 删除 `CanvasSkillDto` 及资产类型通配再导出，`SelectedSkill` 同步移除旧字段交叉类型。资产类型直接从 `src/api/assets.ts` 导入；任务类型再导出仍由 runner 消费，继续保留。

现有请求入口、环境配置、SSE 处理、错误诊断和 Schema 校验均不调整，不清洗运行时对象或迁移持久化数据。`MuseAssistant` 仍被浏览器测试脚本使用，保留原声明。选择快照约束见 [Skill 说明](../features/skills.md#查询与接口数据)，剩余聊天类型见 [聊天类型别名](../features/chat.md#类型别名清理2026-12-03)。

验证：完整 TypeScript 检查通过；`skills.test.ts`、`skillSelection.test.ts`、`SkillAvailability.test.tsx`、`useSkillCatalog.test.tsx`、`museCanvasAdapter.test.ts`、`museCanvasRun.test.ts` 共 6 个现有测试文件、118 项全部通过。三个源码文件在相同 TypeScript 选项下移除类型和注释后的 JavaScript 输出与修改前逐一哈希一致。源码及脚本没有已删除名称的残留引用；差异空白、UTF-8／冲突标记及文档链接检查通过。未新增或修改测试，未执行生产构建或浏览器／真实后端联调；本次不涉及节点结构或请求字段变化。


## 过时测试修复验证（2026-12-03）

前序 API 清理留下的 6 项测试失败已按现行规则更新：快照不恢复视口；加载消费一致投影，断线由编辑操作负责；创建使用模型目录声明的默认参数；文本正文读取所选结果。修改仅涉及 `acCanvas.test.ts`、`canvasConfigTransitions.test.ts`、`CanvasTryActions.test.tsx` 及对应功能文档，未修改生产逻辑。修复前的 222 项通过、6 项失败保留为历史结果，不代表本轮状态。

新增真实 Try DOM 生命周期验证，并纠正完整组件文件中另一个过时的 Entity 点击预期；保留禁用、单次执行、挂载内隐藏、其他节点隔离、连接两端、排序、模型参数和撤销历史等业务断言。具体规则见 [流程](../features/flows.md#快照与加载测试对齐2026-12-03)、[画布配置](../features/canvas-config.md#配置联动测试对齐2026-12-03)和 [节点动作](../features/node-actions.md#try-组件测试对齐2026-12-03)。

最终定向回归沿用前序 16 个文件，并加入 `canvasConnections.test.ts`、`canvasGenerationState.test.ts`、`CanvasTryActions.test.tsx`，共 **19 个文件、275 项全部通过**。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。首次运行完整 Try 文件暴露 Entity 旧点击预期，单独运行仍复现；依据当前素材规则改为隐藏断言后完成上述回归。`git diff --check`、本轮修改文件的 UTF-8／冲突标记和相对文档链接检查通过。

三个测试文件均受现有 `.gitignore` 忽略，本次更新本地文件但不强制加入 Git；测试执行结果不代表已纳入版本控制。当前模板接口返回 HTTP 401，未验收真实后端；本轮未执行生产构建或完整浏览器联调。

## API 冗余清理与中文提示（2026-12-03）

`requestJson` 只用于公共任务提交与查询，第四参数必填 `task-submit | task-result`；删除无消费者的普通 JSON 错误分支及 `throwApiError`。普通接口继续复用 `request/requestEnvelope`，BFF 与 SSE 继续复用 `apiFetch/readApiEnvelope`，没有新建请求实例或业务包装。`VITE_API_BASE`、素材转换上限 `VITE_CANVAS_CONVERT_MAX_IDS`、身份头、401 刷新、幂等读取重试、取消及会话绑定校验继续保留。

`types.ts` 仅保留正在消费的项目／画布、Dreamina、提示词样例、Muse 模式／生成选项及任务再导出；删除旧 Agents 请求、响应、流事件、流水线、模型管理及记忆 DTO。`liveChatRunStore` 和 `agentsStreamError` 直接使用 `museChatProtocol.ts` 的 `MuseStreamEvent`；`museCanvasTypes.ts` 删除无人使用的类型别名，连带移除仅服务旧媒体 DTO 的 `museMediaOutputSchema` 和无消费者的 `MuseMediaResult`。现行事件、历史、请求 Schema 和字段约束不变。

前端自行生成的网络、超时、取消、HTTP 默认错误、任务失败、无效会话回执、历史／确认参数和流事件格式提示使用中文；错误码和追踪号的页面标签也使用中文。Axios 错误仍为原对象，保留 `code/status/response`，默认英文异常记录在 `cause`；JSON 格式错误保留 `cause`，Schema 错误保留 `details` 校验条目。服务端业务消息与原始响应内容不自动翻译，避免丢失诊断含义；任务提交仍保留 `requestId/rawResponse`，BFF 仍保留 `data.errorCode` 和运行身份。

### 验证范围

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check`、修改文件的 UTF-8／冲突标记及新增相对文档链接检查通过；源码中已无本轮删除入口或旧事件类型的残留引用。`museChatProtocol.ts` 另经 AST 对比确认：除两个无调用声明删除外，其余差异仅为排版，没有变更当前协议。

定向运行 `client`、`chat.muse`、`chatStreamProtocol`、`projectVersion`、`acCanvas`、`runtimeCleanup`、`canvasConfigTransitions`、`canvasConfigRuntime`、`museCanvasRun`、`homeChatEntryRecovery`、`chatCancellation`、`useChatRunRecovery`、`useChatSend.serverValidation`、`chatErrorPresentation`、`skills`、`useSkillCatalog` 共 16 个测试文件：222 项通过，6 项失败。新增断言覆盖完整配置 URL、中文默认错误及原始诊断保留、严格历史／SSE／确认校验、已有会话选择与重复身份拒绝；删除只服务已删除函数的测试，不放宽生产校验。

6 项失败在使用 HEAD 版本加载有改动的生产模块后完全复现：`acCanvas.test.ts` 一项仍期待运行态顶层 `viewport`，`canvasConfigTransitions.test.ts` 五项仍期待旧节点字段、空参数默认值或旧文本结果。相关画布实现本次未修改，也未为使断言通过恢复旧协议。定向检查不能记为全部通过。部分测试（包含本轮更新的 `acCanvas.test.ts`、`projectVersion.test.ts`）受现有 `.gitignore` 忽略，本次未强制加入 Git。

节点模板接口当前请求返回 HTTP 401；本次仅把配置 URL 写为完整同源路径，未改变节点字段或声称已核对最新响应。未执行生产构建或浏览器／真实后端联调。

## 请求分支收敛（2026-12-03）

### 固定完整同源 URL

`chat.ts` 的发送、续接、恢复、取消及会话申请，以及 `memory.ts` 的历史查询，都在接口函数内直接声明完整 `/agent-api/` 根路径；events 只追加 `URLSearchParams` 编码后的查询串。各入口显式写入 `X-Agent-Name: muse_canvas`，Skills 沿用原完整同源路径并直接声明相同业务头。公共 `client.ts` 不再导出 Muse 专用目标或身份常量。

`apiFetch` 继续以 `baseURL: ''` 调用公共 Axios，因此不会在这些完整路径前再拼 `/api`。开发复用 `proxy.config.ts` 的 `/agent-api/` 代理，部署由站点转发；普通 `API_BASE/VITE_API_BASE` 不受影响。聊天专用地址覆盖已退役，旧环境变量即使仍由外部部署注入也不会改变请求地址；仓库现有 `.env*` 和配置文件未发现该设置。

本轮 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check`、UTF-8 及新增文档链接检查通过；源码与测试已无退役配置引用。定向回归沿用下文同一组 10 个文件，共 162 项通过：删除 5 项已退役基址配置用例和 1 项 Skills 网关覆盖用例，新增会话申请固定路径及回执校验，现有断言直接检查发送、续接、恢复、取消、历史的完整路径和业务头。第一次检查发现替换时误删 Skills 请求头值的语法错误，修正后重跑通过。错误解包、SSE、历史和 Skill Schema、鉴权与取消实现未改变；未执行生产构建或真实后端／浏览器联调。

### 前序分支清理与验证

统一传输仍位于 `src/api/client.ts`：普通 JSON 使用 `request/requestEnvelope`，需要 `Response` 的 BFF 与 SSE 使用 `apiFetch`，公共任务使用 `requestJson` 保留任务错误诊断；这些入口共用 Axios、Token、当前页面菜单头和 401 恢复。没有新增请求实例、工厂或另一套鉴权。

删除未被业务调用的 `ChatApiTarget`、`DEFAULT_CHAT_API_TARGET`、非 Muse 聊天与历史分支、任务结果查询的 BFF 分支及 `requestJson` 的 `chat` 错误模式。`MUSE_CANVAS_API_TARGET`、`MUSE_CANVAS_AGENT_NAME` 及 `VITE_MUSE_CANVAS_API_BASE` 读取已删除；各接口直接声明完整同源 URL 和 `X-Agent-Name: muse_canvas`，不再拼接业务基址或提供目标覆盖。

| 前端函数 | 当前参数与结果 | 边界 |
| --- | --- | --- |
| `agentsChatStream(payload, handlers, signal?)` | `MuseChatRequest`、Muse 事件回调、可选 `AbortSignal`；返回本地断流函数 | 原样提交 JSON；HTTP 200、SSE 类型与事件 Schema 校验保留 |
| `agentsChatRunEventsStream(input, handlers, signal?)` | `input` 必填 `sessionId/runId: string`，可选 `afterMessageId: string`；返回本地断流函数 | 不接受 `sessionKey/afterSeq`；只订阅现行 events 路径 |
| `abortAgentsChatRun(input)` | 必填 `sessionId/runId: string`；返回 `{ aborted: boolean }` | 独立取消信号，15 秒超时；身份检查和 BFF 失败上抛保留。仅 aborted 严格为 true 时界面立即结束原轮，不等待 SSE done，见[取消回执](../features/chat-cancellation.md) |
| `getMemoryContext(payload, signal?)` | `MuseHistoryRequest`、可选 `AbortSignal`；返回 `MuseHistoryPage` | 第二参数直接是取消信号；请求和整页响应继续校验 |
| `fetchPublicTaskResult(payload)` | `PublicFetchTaskResultRequestDto`；返回原公共任务结果 | 固定使用 `API_BASE + /public/tasks/result`，不接收 target |

上表是前端调用签名，不是接口新字段或持久化格式。删除 `src/api/museCanvas.ts` 的转发包装后，恢复调用方直接使用 `chat.ts`，将运行控制器的 signal 传给续接请求；关闭本地连接不发后端 abort，取消命令、同轮游标和恢复时序保持原职责。

`requestEnvelope` 与 `readApiEnvelope` 继续分开：前者返回完整正文并保留外层数字业务码；后者返回 BFF 的 `data`，失败时保留 `status`、`data.errorCode` 和 `details`（含 runId）。不得用普通信封处理覆盖 BFF 错误语义。Skills 继续复用 `apiFetch/readApiEnvelope` 和现有 Schema，只删除为错误补造 `INVALID_RESPONSE` 的逻辑；结构错误保留中文消息和校验 `details`，服务端业务错误继续传播，网络与取消错误保留身份和诊断字段；当前中文默认提示见上文。

本次 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；定向命令 `node node_modules/vitest/vitest.mjs run src/api/client.test.ts src/api/chat.muse.test.ts src/api/skills.test.ts src/api/chatStreamProtocol.test.ts src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/homeChatEntryRecovery.test.ts src/page/canvaspage/chat/chatCancellation.test.ts src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx src/page/components/skills/useSkillCatalog.test.tsx` 共 10 文件、167 项通过。覆盖 BFF 失败身份与错误码、任务查询嵌套错误、提交诊断、严格 SSE、仅 done 终态、取消传播、历史校验／交接、Skill 格式拒绝与页面重试。

改动前相同核心范围的基线有 4 项失败：旧事件夹具缺少当前 Schema 必填字段、使用无效 UUID 或断言解析后仍为同一对象引用。本次按现有 Schema 更新夹具，并增加拒绝缺字段、身份不一致等断言，没有放宽生产校验。沙箱首次因 esbuild `spawn EPERM` 未能启动，允许子进程后执行通过。`skills.test.ts`、`chatStreamProtocol.test.ts`、`homeChatEntryRecovery.test.ts` 是本地已存在且受 `.gitignore` 忽略的测试，本次更新未强制加入 Git。未执行全量测试、生产构建或真实后端／浏览器联调；当前节点模板接口返回 401，节点协议未修改。

`client.ts` 已移除无人使用的 `MUSE_CANVAS_CHAT_ENABLED` 常量与旧标签页开关注释，不再读取 `VITE_MUSE_CANVAS_CHAT`。当前普通请求默认基址、身份头、401 恢复和错误处理均保留；删除常量不改变请求路由。验证见[第二轮函数级清理](development.md#第二轮函数级冗余清理2026-12-02)。

## 分层与调用

公共媒体异步上传由 `src/api/mediaUpload.ts` 定义 `POST /imagestudio/imgapi/v1/image/async_upload` 和 `POST /imagestudio/imgapi/v1/image/upload_result`，使用 `requestEnvelope` 与 `baseURL: ''`。申请固定补入 `source_system: 'MUSE'`，项目、画布、会话和 `is_canva` 位于根级，文件名、类型、大小、宽高、双时长、分辨率和帧率位于 `files[]`。同批文件一次申请，签名按数组下标分配。结果查询以 POST JSON 发送 `asset_ids: string[]`，只查询已直传且未取消的项，按 `asset_id` 匹配回执。多文件默认合并轮询未就绪项，单文件默认查询一次，详见[多文件上传](media-upload.md#多文件上传)。公共请求拦截器对上传、聊天、历史及其他业务请求统一设置 `x-menu-path: window.location.pathname`，覆盖调用方旧值，不按接口路径或智能体区分。开发复用已有 `/imagestudio/` 代理并保留完整路径，部署站点需转发此前缀。签名文件传输是独立原生 fetch，不经过鉴权实例。请求／响应字段、PUT 与结果就绪待联调项统一见[公共媒体上传](media-upload.md)。

`src/api/<功能>.ts` 的普通接口只定义路径、方法、原始请求字段及响应类型，不在接口函数内校验、提取或转换业务数据。`src/api/types.ts` 汇总共用 DTO，Muse v2 独立使用 `museChatProtocol.ts` 的 Schema 和推导类型，在网络边界校验请求、历史和 SSE；页面使用的归一化流程类型位于 `src/lib/flows/flowTypes.ts`。`src/api/client.ts` 放请求、身份和公共错误封装。画布图转换和保存保护位于 `src/lib/flows/`，项目保存编排位于 `src/lib/projects/`，模型目录映射位于 `src/lib/models/`，项目文本素材筛选位于 `src/lib/assets/`。`canvasGraphActions.ts` 保留原始动作请求。直接返回业务数据的普通 JSON 接口继续使用 `request<T>`；需要保留 Fetch 响应和专用错误诊断的公共任务 JSON 接口使用 `requestJson<T>`；其他已有 `{ code, msg?, message?, data? }` 协议的接口使用 `requestEnvelope<T>`，成功时保留原始正文，业务方读取和校验 `data`；画布三个公共配置接口使用 `request<T>`，直接保留响应。流式服务仍使用 `apiFetch` 得到 `Response`，再由各服务解析。SSE 公共帧解析在 `src/api/sse.ts`，事件语义与恢复行为见 [聊天](../features/chat.md)。

`requestEnvelope<T>` 只对明确采用三字段协议的普通请求检查数字 `code`，`200` 成功；其他业务码按 `msg`、`message` 生成 Error，并保留数字 `code`。菜单与产品门户通过接口选项要求 `msg` 为字符串，缺失或类型错误仍视为无效响应；业务失败且 `msg` 为空时，分别使用原有的“菜单加载失败”“产品列表加载失败”兜底文案，产品响应格式错误使用“产品列表响应格式错误”。公共层不为普通失败自动弹提示；页面决定错误状态、重试及提示方式。无效或缺少数字 `code` 的正文在公共层报“接口响应格式无效”（产品门户使用上述专用格式错误文案）；`data` 内的权限、链接、必填字段和逐项结果由业务层校验，TypeScript 响应类型不代替运行时校验。非三字段接口、二进制响应及流式请求不按业务码解析。

`request` 通过 Axios 实例访问 `API_BASE`，`apiFetch` 通过 Axios 的 fetch adapter 处理流并保留 HTTP 状态。GET/HEAD 的无 HTTP 响应网络错误最多尝试三次；其他方法仅一次，取消请求和已有 HTTP 响应错误不按此规则重试。

上述次数属于 `send` 的网络错误重试，独立于 Axios 响应拦截器中的 401 身份恢复：并发 401 共用刷新结果，每个原请求最多因鉴权失败重试一次；刷新失败或再次 401 时沿用既有身份清理与登录跳转。这两类边界均保留，不为写请求新增网络错误自动重试。

`apiFetch` 与普通 `request` 都通过公共 Axios 实例发送请求；浏览器不再按 Vite mode 拦截业务接口。所有文件入口共用异步申请与结果查询接口，签名文件传输独立进行，不保留旧上传协议；详见[上传运行态](resources.md#统一媒体上传)。

应用请求封装已无内置 Mock 分流；测试中的 Mock 由测试或浏览器验证环境拦截，不能视为应用路由，也不代表真实服务验收。[API 规则](../../.cursor/rules/api.mdc)与 [API 开发工作流](../../.cursor/skills/api-service-development/SKILL.md)据此区分测试隔离和真实请求，并保留现有重试约束；相关代理及 Mock 边界见[请求、身份与代理](../../.cursor/docs/request-proxy.md)。

## 输入、身份和错误字段

| 入口 / 字段 | 类型或设置 | 行为 |
| --- | --- | --- |
| `API_BASE` | 字符串 | 优先非空 `VITE_API_BASE`，未设置时所有模式均默认同域根路径 `/api`；部署构建仅接受 `/api` |
| `request<T>(config)` | `AxiosRequestConfig` | 普通服务传 `url`、`method`、`params`、`data` 等；不把它当作 fetch 的 `RequestInit` |
| `requestEnvelope<T>(config)` | `AxiosRequestConfig`，返回原始 `T` | 仅用于已有数字 `code` 的普通三字段协议；失败抛错，成功保留 `code/msg/data` 供业务层读取 |
| `requestEnvelope<T>` 的接口选项 | 可选 `requireMsg`、`invalidMessage`、`failureMessage` | 只对原协议要求消息字段的接口打开 `requireMsg`；错误兜底由公共层抛出，调用方继续处理错误状态 |
| `requestJson<T>(input, init, errorPrefix, errorMode)` | URL、`RequestInit`、错误前缀；必填 `task-submit` 或 `task-result` | 公共任务检查 HTTP 状态并返回 JSON 正文；提交保留追踪号与响应摘要，正文损坏返回中文提示，不转换业务数据 |
| `apiFetch(input, init?)` | `RequestInfo \| URL`、可选 `RequestInit` | 输入为实际 URL，流式调用自行组装请求 body 和 headers；`init.credentials` 不用于启用 Cookie |
| `localStorage.access_token` | 可选非空字符串，原始 Token | 唯一持久化 Token 键；缺失、空白或存储不可用时不发送 Bearer，不读取旧键或 Cookie |
| `Authorization` | 可选请求头，`Bearer <token>` | 每次封装内真实请求读取当前 `access_token`；有值时覆盖调用方同名请求头，缺失时移除；`/auth/` 和 `/public/` 也遵循此规则 |
| `x-menu-path` / `X-Menu-Path` | 字符串请求头 | 所有封装内业务请求统一取请求发起时的 `window.location.pathname`，覆盖调用方同名头；包含部署前缀，不含查询参数和 hash。上传、聊天与历史没有固定菜单特例，页面切换后按最新路径发送；无 `window` 时公共拦截器不添加。独立 Token 刷新请求也使用当前 pathname |
| `withCredentials` | Axios 普通请求不主动设置；`apiFetch` 为 `false` | 请求身份由 Bearer 头控制，不再为流请求强制包含 Cookie |
| 错误 `status`、`code` | 可选数字；可选数字或字符串 | HTTP 状态和业务错误码；HTTP 正文的 `msg/message/error` 用于错误消息 |
| 错误 `details`、`progress` | 可选 `unknown` | 业务错误扩展内容 |
| 任务提交错误 `requestId`、`rawResponse` | 可选 `string` | 从 `x-request-id`、`x-trace-id`、`cf-ray` 依次读取追踪号；错误正文折叠空白后最多保留 800 字符供诊断 |

`getAuthToken()` 只读取 `localStorage.access_token`。`src/stores/authStore.ts` 的 `setToken` 写入此键，`clear` 删除此键；运行态 `token` 从该键初始化并供画布视频定时恢复判断。`user` 是由 `me` 接口填充的运行态数据，刷新 Token 时保持不变。公共任务的普通 JSON 请求通过 `requestJson` 调用 `apiFetch`；Muse 聊天、历史与运行管理通过 `apiFetch/readApiEnvelope` 保留 BFF 错误语义，聊天流继续按协议调用 `apiFetch`，媒体上传业务接口使用 `requestEnvelope`、签名直传使用独立 fetch，不再经 `withAuth` 或 `withPublicWorkspace` 拼装身份。封装内 HTTP 401 会用当前 Bearer Token 调用 `POST /api/v1/auth/token/refresh`（无请求体），成功后保存新 Token 并将原请求重试一次；刷新失败或重试仍为 401 时清理身份并跳转 `/user/login`。并发 401 共用刷新，刷新请求绕过本实例的响应拦截器；协议、字段和时序见[身份与会话](../features/auth.md)。当前主入口没有安装旧版 window.fetch 401 拦截器。

Axios 失效跳转先从 `window.location.href` 构造包含完整原页面地址的 `redirect`，再清理会话并跳转；启动时无 Token 的跳转使用同一个地址构造函数。查询参数格式与示例见[登录跳转参数](../features/auth.md#登录跳转参数)。

`getCurrentUser()` 以完整路径 `/api/v1/func/users/me` 请求，并覆盖该次请求的 `baseURL` 为空字符串，以免默认 `/api` 再次拼接。其他服务仍按各自的 `url` 与 `API_BASE` 规则请求。

画布 Skill 菜单复用 `SkillPickerPanel`；旧的分类／分页专用请求封装及映射器无业务调用，已移除。现用 Skill 请求入口见 [聊天说明](../features/chat.md#画布-skill-能力选择)，开发服务仍使用 `/agent-api/` 代理。

画布模型目录经 `request<T>` 请求同域根路径 `GET /imagestudio/imgapi/v1/canvas/config/models`，设置 `baseURL: ''`；画布初始化不传查询参数，所有模式均访问真实接口。开发服务使用 `/imagestudio/` 代理。业务层检查三个响应的业务 code、必要结构和实际消费引用后统一写入内存状态；version 原样保留，不生成、不比较、不参与逻辑。会话区和节点操作区按类型读取，不各自发请求。接口结构、节点选择状态及运行边界见[画布配置接口](../features/canvas-config.md)和[模型配置](../features/models.md#画布模型目录接口)。

Entity 管理和 AI 服务位于同域根路径 `/asset/` 和 `/agent-api/`，媒体上传统一由 `src/api/mediaUpload.ts` 访问 `/imagestudio/imgapi/v1/image/`。`src/api/entity.ts` 通过 `requestEnvelope` 共用 Bearer、401 恢复及业务码错误处理，每次设置 `baseURL: ''`，避免默认 `/api` 前缀改写服务地址；接口函数原样返回正文。`src/page/components/entity/entityService.ts` 负责主体详情、保存、AI 及新上传结果到主体引用的转换，不申请或提交会话。接口数据与部署转发边界见 [Entity 主体](../features/entity.md)。

项目创建同样请求同域根路径 `POST /asset/v1/projects`，由 `src/api/projects.ts` 设置 `baseURL: ''` 并使用 `requestEnvelope` 处理公共成功／失败状态；请求只发送 UUIDv7 `operationId` 和 `name`，同名重试沿用操作 ID。`CreatedProjectResponse` 描述完整响应；首页创建校验项目与首画布 ID 后，以响应 `data` 初始化运行态并构造 Studio URL。自动保存创建在会话绑定成功后初始化运行态；失败重试期间调用链保留已确认的创建回执，避免重复创建。开发服务经已有 `/asset/` 代理访问真实网络。字段与导航行为见[项目](../features/projects.md#项目画布绑定契约)，内存边界见[状态目录](state-stores.md#项目创建响应与画布运行态)。

请求头示例（浏览器运行态，假设当前路径为 `/design/studio`，`access_token` 为示例值；不是持久化对象或服务端响应）：

```http
Authorization: Bearer example-token
x-menu-path: /design/studio
```

前端页面部署前缀为 `/design/`，只用于页面和静态资源。普通请求和流式请求默认使用同域名根路径 `/api`；新媒体上传业务接口使用同域 `/imagestudio/imgapi/v1/image/`，签名文件直传使用返回的完整地址；开发时由 Vite 按 `local`、`test`、`prod` 模式代理，部署后由所在站点的 Nginx 转发，保留各接口的原始根路径前缀。开发时显式设置非空 `VITE_API_BASE` 仍会覆盖默认值，绝对地址会绕过代理；测试与生产构建只接受 `/api`。浏览器不再提供内置示例数据，三套代理模式不受旧的 `VITE_USE_MOCK_DATA` 设置影响。其他 `/mdapi/` 等路径仅在调用方实际请求对应同域前缀时才会经过代理，不能由代理表推断当前业务已经使用这些路径。配置、命令与部署示例见 [开发与维护](development.md#配置与源码关系)。

浏览器身份持久化格式仅为 `localStorage` 的键 `access_token` 和原始字符串值，不带 `Bearer ` 前缀；用户资料不单独存储，页面启动时通过 `me` 重新获取。身份模块不读写 Cookie。

普通服务的格式、字段默认和 URL 参数由各功能文档维护，例如 [项目](../features/projects.md)、[模型](../features/models.md) 和 [记忆](../features/memory.md)。接口层保留服务端原始图 `FlowResponseDto.data: CanvasGraph`；业务层转换为带 React Flow 节点和边的 `FlowDto`，并维持原图缓存与项目保存版本保护。模型选项由共享公共目录派生；提示词预设的列表格式判断和项目文本筛选由业务层承担；Chat 历史接口校验 v2 分页响应并返回 items/nextCursor/hasMore/total/activeRun，恢复和翻页分别消费。通用请求错误示例：

```json
{ "message": "画布快照已过期", "code": "flow_snapshot_stale", "details": {} }
```

这是服务端错误正文示例；封装生成的 JavaScript Error 还可以带 `status`。具体兼容判断见 [项目保存](../features/projects.md)，不把示例中的 code 当作所有接口的统一枚举。

产品切换的 `getPortalProducts()` 以完整同域路径 `GET /sb-server/client/v1/portal/products` 请求并设置 `baseURL: ''`，沿用普通请求的 Bearer、`x-menu-path` 和 401 处理。开发服务走 `/sb-server/` 代理，静态部署需要站点转发。字段与权限展示见[产品切换](../features/product-switcher.md)。

工作区菜单的 `getWorkspaceMenu()` 以完整同域路径 `GET /sb-server/client/v1/products/design/workspace` 请求并设置 `baseURL: ''`，沿用相同身份头与 401 处理；用户或会话切换时传递取消信号。响应仅接受 `data.product_code: "design"` 与 `data.menu_tree` 新结构，没有旧菜单回退。开发服务走 `/sb-server/` 代理，静态部署需要站点转发。字段和页面授权见[菜单与路由](../features/menu-routing.md)。

项目分页列表走同域 `POST /asset/v1/projects/page`，使用 `baseURL: ''`、Bearer、公共 401 恢复与 `requestEnvelope`；`src/api/projects.ts` 返回 `data.items/nextCursor`，不经过默认 `/api` 基址。首页只取 3 项。全部项目页的无限画布列表首批发送 `size: 17`，续页发送 `size: 18`，Image 和 Reel 的 `GET /agent-api/v1/agent/conversations` 首批发送 `page_size=17`，续页发送 `page_size=18`。字段、搜索和游标约束见[项目分页列表](../features/projects.md#项目分页列表)。旧 `GET /api/projects` 列表封装已删除，项目详情和复制仍使用独立路径；改名与删除使用下述资产服务新接口。

创作档案分页经 `requestEnvelope` 请求同域根路径 `POST /asset/v1/page`，由 `src/api/assets.ts` 设置 `baseURL: ''` 并原样返回正文。空间页与画布浮层统一发送 `size: 18`、`sortOrder: desc / asc`（默认显式传 desc）、可选大写 `fileType`、自然日筛选的 `startTime/endTime` 和翻页 `offset`；日期按浏览器本地自然日计算，并以已确认的 `YYYY-MM-DD` 字符串传入，分页沿用首屏冻结范围与排序，改变排序后清空旧 offset 并重查首屏，不传 `timezone`、`utc_start`、`utc_end`；菜单头继续由公共拦截器取请求发起时的 `window.location.pathname`，无单独固定头。原始响应为 `data.items/nextOffset`，字段、示例及旧查询剩余调用方待办见[资产分页](../features/assets.md#服务端资产与画布资产)。现有 `/asset/` 代理可复用，部署站点需同源转发。

### 节点素材注册接口

首页和画布 AI 会话只展示已有审核标记，不调用下列接口。图片／视频节点生成按所选模型的 `require_face_audit` 判定。需要审核且存在待注册的 `gs://` 地址时才创建批次，前端不调用 `/asset/v1/byteplus/resolve`。`src/api/assetRegistration.ts` 通过 `request<T>` 与 `baseURL: ''` 调用下列接口，保留原始响应。开发复用 `/asset/` 代理，部署需要同源转发。

| 接口 | 请求字段 | 响应字段与检查 |
| --- | --- | --- |
| `POST /asset/v1/byteplus/asset-registration-batches` | JSON `storageProvider` 为必填字符串，固定 `GCS`。`items: string[]` 必填且非空，仅传本次去重后的 `gs://` 存储地址。两字段均无缺省值。`signal` 只用于取消请求 | `code` 必须为 200，创建后读取非空字符串 `data.batch_id`（兼容 `batchId`）。`msg?: string` 可提供失败文案，创建回执中的 `items` 和 `all_ready` 不用于判定通过 |
| `GET /asset/v1/byteplus/asset-registration-batches/{batchId}` | `batchId: string` 必填，取创建结果并 URL 编码；无查询参数或请求体；可取消 | `code?: number` 必须为 200；`msg?: string` 失败文案；`data?.items?: AssetRegistrationItem[]` 必须为数组；`data?.allReady?: boolean` 和返回的 `batchId` 不参与判断 |

查询项 `source_url?: string`（兼容 `sourceUrl`）必须与某条已提交的 `gs://` 地址完全相同才能匹配。HTTPS 地址和其他存储桶中的同名文件无法命中。未匹配的待审项继续轮询，不能以 `all_ready` 或 `allReady` 放行。`status` 必填，取值 `SUCCESS`、`PROCESSING`、`FAILED`，分别表示通过、继续等待、失败。`error_msg?: string | null`（兼容 `errorMsg`）为逐项失败文案，去空白后为空时显示“素材审核失败”。地址来源和调用时序见[节点生成前人脸审核](../features/runner.md#节点生成前人脸审核)。

下例使用虚构的 GS 地址。

```json
{
  "storageProvider": "GCS",
  "items": ["gs://bucket/main.png", "gs://bucket/triple.png"]
}
```

## 独立调用与验证

项目改名与软删除已迁到 `PUT/DELETE /asset/v1/projects/{project_id}`，旧改名与删除封装已移除。两者设置 `baseURL: ''` 并复用 `requestEnvelope`；DELETE 同样通过 `data` 发送 JSON。幂等操作 ID 和项目版本由业务层传入，接口层只组装契约字段。公共层检查成功业务码，业务不推测写响应 `data`，改名和删除成功后均刷新项目分页列表。字段和版本生命周期见[项目改名与软删除](../features/projects.md#项目改名与软删除)。

画布三个配置请求 `GET /imagestudio/imgapi/v1/canvas/config`、`/models`、`/node-templates` 均由 `request<T>` 以 `baseURL: ''` 访问真实服务；开发服务需有对应 `/imagestudio/` 代理或同源转发。接口失败时画布配置状态显示错误；三个配置接口不提供自动／手动重试，同一用户失败状态不重复初始化请求。

普通请求和聊天流请求均通过公共 Axios 实例访问服务端；资源加载及工具相关服务可能拥有自己的请求逻辑，不能由 `client.ts` 的存在推断所有网络调用均通过它。资源与上传生命周期见 [资源说明](resources.md)。

已删除仅覆盖旧画布 Skill 封装的测试；聊天目录与 [SSE 协议测试](../../src/api/chatStreamProtocol.test.ts)使用独立请求／事件夹具验证网络契约，不代表真实后端验收。依赖内置演示数据的旧聊天浏览器脚本及网络服务夹具已删除。

- [请求封装](../../src/api/client.ts)、[普通请求测试](../../src/api/client.test.ts)、[身份 store](../../src/stores/authStore.ts)、[SSE 解析器](../../src/api/sse.ts)。请求测试覆盖三字段响应的必填消息和错误兜底、任务诊断错误，以及上传、聊天、普通请求和绝对服务地址统一使用当前 pathname；包括旧菜单头覆盖、页面切换及查询／锚点排除。鉴权恢复、真实 HTTP、取消和代理仍需相应验证，不能由此测试推断为已覆盖。
- 修改共享请求时追踪 `src/api/` 调用方，验证 Token 覆盖、路径头、HTTP 错误正文、取消与重试；同步更新直接受影响的功能说明。API 基址和代理变动另更新 [开发与维护](development.md)。


## 统一聊天与暂定项目会话接口

Chat 请求以 `sessionId` 标识会话、UUID `requestId` 标识发送。完整字段与响应约束见[聊天说明](../features/chat.md#请求格式与核心字段)。

| 函数 | 方法 | 完整路径 |
| --- | --- | --- |
| getMemoryContext | POST | `/agent-api/v1/agent/canvas/memory/context` |
| agentsChatStream | POST SSE | `/agent-api/v1/agent/canvas/public/agents/chat` |
| agentsChatRunEventsStream | GET SSE | `/agent-api/v1/agent/canvas/public/agents/chat/events?sessionId=...&runId=...` |
| resumeAgentsChatRun | POST | `/agent-api/v1/agent/canvas/public/agents/chat/resume` |
| abortAgentsChatRun | POST | `/agent-api/v1/agent/canvas/public/agents/chat/abort` |
| fetchPublicTaskResult | POST | `/api/public/tasks/result` |

已删除 listActiveAgentsChatRuns 和 fetchChatTaskResult。活动运行从 memory/context 的 activeRun 获取；events 使用 URLSearchParams 编码会话和运行参数，可带当前连接链的 afterMessageId，不携带 afterSeq。resume/abort 在 JSON 中携带 sessionId、runId。媒体使用公共任务接口及其错误诊断。

Chat 与历史发送固定 Muse 请求头，业务响应使用 readApiEnvelope 保留 data.errorCode 和 data.runId。SSE 以 done 正常结束；未取消运行的 EOF 与回调异常直接续接，续接失败再核对历史，本地 detach 不调用 abort。显式停止在 abort 业务成功后直接结束原轮，取消屏障阻止自动续接。409 保留本窗口输入后恢复，不重发 POST。

项目详情和 Skill 接口仍采用各自契约；会话 GET 通过公共请求器访问真实服务。Chat v2 POST 请求体必填 `projectId` 与小写 f 的 `flowId`，不再发送 `canvasProjectId/canvasFlowId` 或大写 `FlowId`；真实服务联调需使用真实画布。浏览器内部 activeRun 和媒体日志的旧字段属于独立运行态格式。浏览器 HTTP/SSE 夹具使用隔离 v2 响应，执行结果见开发说明，不能证明真实服务已上线。

Chat SSE 由 `chatStreamProtocol.ts` 对白名单事件做运行时校验，未知事件忽略；开流要求 HTTP 200 与 text/event-stream。60 秒原始流无活动进入恢复，finally 回收 reader 与心跳计时器。正文解析与消费错误由流层直接续接或交给历史协调器核对，断线不重发 POST。恢复、取消、待确认提交的字段见[Chat](../features/chat.md)。

第 1、2 阶段补充：events 在 HTTP 建连阶段失败同样核对历史；发送的网络无结论、408、5xx 保留原提交身份，不等同明确拒绝。resume 失败沿用事实核对，不自动重发回答；abort 失败按当前[取消回执](../features/chat-cancellation.md)保留屏障，不自动查询或续流，只允许用户明确重试取消。普通连接恢复沿用既有上限和查询策略，显式取消不进入该分支。普通发送不以历史查询或画布保存为前提，在会话锁内校验并替换旧本地记录后请求 chat；有无附件节点计划或 museRefs 均不调用画布保存入口，不由发送流程请求 `/api/flows` 或其他流程保存接口。409／`TURN_IN_PROGRESS` 后再按既有流程核对历史。原本独立结束待确认的手动入口已移除，具体提交与重试边界见[聊天说明](../features/chat.md)。

第 3 阶段：同源窗口通过 Web Locks 串行协调提交、回答和取消；会话仅消费项目详情绑定，不发起独立创建，锁包含用户与会话身份。用户命令不排队为下一次请求；其他窗口的命令完成通知只触发历史核对。每窗口保留自己的 SSE，不通过广播复制事件流。历史响应在应用前检查恢复记录是否仍为查询时的版本，过期结果不能解锁另一窗口的新运行。Web Locks 不替代后端 requestId 幂等及 409／问答过期校验，也不提供跨设备互斥。

第 4 阶段：Chat 公共媒体结果查询按任务互斥，取得锁后检查最新缓存；查询期间任务状态推进时，旧非成功响应不覆盖新状态，并补查一次。轮询仅处理 pending、timeout 或成功但资产尚不可用的任务；保存重试复用完整资产缓存，不重新生成。卸载画布作废旧查询的本地挂载版本；请求可能完成，但不能向新挂载的画布写节点。媒体保存继续走现有版本化画布接口，未改动公共任务 DTO 或后端并发协议。
## Muse v2 请求边界

历史只发送 sessionId/cursor?/size（默认 20）；追问只发送 answers；发送前持久化浏览器待确认记录，有引用时写入本地节点映射并落图，不等待画布保存。museRefs 只含 type/id/name/range?，requiredSkills 为全部所选 key；接口字段唯一来源见[Chat](../features/chat.md)。不递归改写工具 input/output 的开放字段；只有已定生成任务 tasks[].taskId 用于发现任务。共用内部 store 由 museChatAdapter 转换喂入，非 Muse 公共 DTO 与普通任务协议不改。

## 供应商请求退役

Web 已移除旧 model-catalog/vendors、model-catalog/models、model-config 的全部读写封装及 Mock 路由，普通任务提交／绘图／查询和资产上传不再组装供应商字段。公共鉴权、401 恢复、API_BASE 和代理保持原职责。服务端可能返回的额外供应商字段不参与前端路由，原始业务数据不做全局递归删除。

安全规则和风险入口已统一为 HTTP 鉴权失败与任务业务错误的区分，不再描述已退役的前端供应商请求；本次没有修改公共鉴权或错误恢复逻辑。

前端 `/api/tasks/stream` 订阅及专用事件解析已删除，不接替代接口。`/api/public/tasks`、`/api/public/tasks/result`、聊天 SSE、公共 `apiFetch`、鉴权及 `/api/` 代理保持原职责；任务进度沿用执行器结果查询，边界见[执行说明](../features/runner.md#任务进度与恢复)。


## 2026-11-21 Muse Chat 协议收敛

Muse 请求、历史和事件统一使用 museChatProtocol 的新 Schema；museCanvasTypes 与 types.ts 的 Muse DTO 引用同一来源。Muse Chat 出站请求直接序列化会话载荷，业务校验交后端；SSE 继续按新协议解析；历史旧 sessionKey/limit 包装不再转换到 Muse。2026-12-03 已删除没有业务调用的非 Muse 聊天、历史及动态 target 分支，当前签名见本文「请求分支收敛」。

resume 当前使用[三卡六字段协议](../features/chat-protocol-20261217.md)，不沿用旧决定／答案根字段。abort 网络／业务异常上抛，不用 aborted:false 掩盖失败；15 秒超时显示结果待确认。普通连接以 done 结束，显式取消以 aborted:true 立即收尾。公开消息与节点状态仍按服务端协议消费，浏览器取消状态独立保存，见[取消回执](../features/chat-cancellation.md)。

### 2026-11-21 Chat 出站校验职责调整

`agentsChatStream` 不再调用请求 Schema；普通发送和原请求重试不会因模型目录状态、参数缺失或枚举、素材数量、Skill 或引用有效性提前失败。待提交记录仅保留结构与身份检查，避免持久化再次触发业务校验。原始正文、现有面板值与所选 Skill 交给 `/chat`；不加默认提示词、不补造参数、不兼容旧字段。后端 HTTP 错误按现有 `{code,msg,data}` 解包，SSE 错误仍展示原文。节点准备、会话锁、存储保护与受理后落图不变。详见[发送校验职责](../features/chat.md#chat-发送校验职责2026-11-21-调整)。

### Chat HTTP 开流与本地落图分开确认

首次 Chat 的 `onOpen` 由 `agentsChatStream` 在 HTTP 200、SSE 响应头和正文检查完成后调用，且早于 SSE 事件消费；`useChatSend` 在这里写入用户消息和助手占位。等待响应或 HTTP 拒绝时不提前入列。匹配 initial 后仍执行原受理落图，但只有落图与事务转换完成才清理输入；失败保留输入、继续原流，不重新发送。新增的 `pendingSubmission.acceptedRunId` 仅为浏览器事务字段，不写入后端 body；后端待确认字段及审核协议不变。

## 2026-11-21 上传完整结果与校验清理

Chat 的 museAssets 已接入完整上传结果单项（uploadResult），包括 resultData 和扩展字段；本地事务只验证四个身份字段，不解析模型／参数／素材业务结构。Entity 将完整节点（含 content.entityObjects）放入 museAssets[]，已有节点读取当前协议字段；创作档案按最新确认将完整 convert.data.nodes[] 单项直接放入同一数组。实际结构见[Chat 入参核查](../features/chat-request-payload.md)。

验证及当前接口核对边界见[聊天说明](../features/chat.md#2026-11-21-完整上传结果透传与剩余校验清理)。
