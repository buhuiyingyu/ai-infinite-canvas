# 开发与验证

以下命令均在仓库根目录执行，使用已安装依赖。项目使用 npm 与 `package-lock.json`；不要为了运行验证自动升级依赖或修改锁文件。

测试文件统一使用 `*.test.ts` 或 `*.test.tsx`，根目录 `.gitignore` 已包含这两种命名；不得新增其他命名或扩展名的测试文件。现存旧命名测试已重命名，下列路径及命令按当前名称维护。被 Git 忽略的本地测试仍可由 Vitest 发现并执行，但执行通过不代表文件已纳入版本控制；跟踪边界见[开发与维护](../../docs/engineering/development.md)。

## 命令入口

| 用途 | 命令 | 说明 |
| --- | --- | --- |
| 开发 | `npm run dev` | Vite 开发服务使用 `proxy.config.ts` 中的固定代理目标，联调需要对应后端和网络可用 |
| 类型检查 | `npm run typecheck` | 检查项目源码与本地共享模块 |
| 定向测试 | `npx vitest run src/api/client.test.ts` | 普通局部任务只执行相关用例 |
| 全部现有单测 | `npm test` | 执行当前 Vitest 单测 |
| 覆盖率 | `npm run test:coverage` | 执行 Vitest 并生成覆盖率报告 |
| 测试构建 | `npm run build:test` | 使用 test 模式输出 `dist/`，需由测试 Nginx 转发接口 |
| 生产构建 | `npm run build` / `npm run build:prod` | 使用 production 模式输出 `dist/`；所有构建命令不可并行共用同一输出目录 |
| 构建预览 | `npm run preview` | 预览已构建产物，不等于验证真实接口 |
| 组合检查 | `npm run check` | 依次运行类型检查、全部单测和生产构建；按任务实际需要执行 |

当前没有独立 lint 或完整端到端测试脚本。安装了 Playwright 也不等于存在可运行的完整端到端测试方案。

最新导入清理检查见 [清理记录](project-audit.md#2026-10-13-清理未使用导入)；此前代码恢复检查见 [恢复记录](project-audit.md#2026-10-13-恢复被还原的样式优化代码)；此前 Less 恢复检查见 [恢复记录](project-audit.md#2026-10-13-恢复-less-样式来源)；此前样式迁移检查见 [2026-10-13 记录](project-audit.md#2026-10-13-shadcn-与-tailwind-统一迁移)；生产分包复查见 [2026-10-09 分包修复验证](project-audit.md#2026-10-09-生产分包修复验证)，此前失败基线保留在 [初次核查](project-audit.md#2026-10-09-代码与说明文档复查)。生产构建退出 0 后还需启动预览检查模块初始化，并验证受影响的动态编辑器；不能只用构建结果替代生产可用性验收。生产预览的模拟接口验证也不等于真实后端验收。

## 本地工具入口

### 聊天停止专项验证

取消展示回归：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/chatCancellationPresentation.test.tsx src/page/canvaspage/chat/chatCancellationFlow.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/chatUserMaterials.test.tsx src/page/canvaspage/chat/useChatSend.lifecycle.test.tsx`。核对取消中／成功／失败及失败恢复后，接口已返回的正文、公开摘要、工具、媒体与卡片仍展示，原轮最后一条消息之后只追加一次提示且不提供重试按钮，其他轮顺序、原片段状态和卡片动作门禁不变。

发送生命周期定向入口：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatSend.lifecycle.test.tsx src/page/canvaspage/chat/useChatStopController.test.tsx src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/chatCancellationFlow.test.tsx src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/chatCancellationState.test.ts src/page/canvaspage/chat/useChatMessageAutoScroll.test.tsx`。覆盖准备前入列并清空输入、提交锁获取期间的新草稿保护、同步门禁保留未提交输入、共享保存可取消等待、迟到保存不发 Chat、HTTP 等待取消、重复停止、原目标重试、历史合并及滚动。取消状态专项检查主动中止 chat 成功、HTTP 200 至 initial 间隙、旧存储不读取、操作不落盘、接口空闲解锁／原运行续接／其他运行／pendingAsk，以及继续执行提示不阻止流、Job、卡片，done 后清理和重试期间旧查询失效。

`node node_modules/vitest/vitest.mjs run scripts/chat-send-lifecycle.browser.test.ts scripts/chat-cancellation.browser.test.ts` 运行隔离 Edge 场景，使用独立 Vite 服务并拦截业务请求，不调用真实生成。前者挂载真实编辑器、发送和恢复 Hook、消息列表及停止入口，检查即时清空、原始 prompt、HTTP 等待期间取消、abort 失败恢复、done 清理、刷新和 760／360px 布局。`reply` 和 `reply-narrow` 场景用真实自动滚动 Hook 和分段 HTTP 流检查 760px 与 360px 布局。响应头到达后仍显示“发送中…”，匹配 initial 后在同一行切到“正在思考…”。逐帧比对[等待提示](../../docs/features/chat.md#助手思考提示)与真实思考片段直至完成的图标、文字起点、行高、气泡和滚动位置，截图位于 `artifacts/chat-send-lifecycle/`。后者验证已知运行的取消中、取消成功均保留已返回正文／工具／媒体，取消提示在原轮内容之后且无重试按钮；通过计算样式核对仅成功后的原轮图标为 paused，生成清单、Todo 悬浮宿主与步骤弹层 Portal 一并暂停，同页其他轮的工具图标为 running，其他 Job 继续，检查两类取消存储键未写入、刷新后旧成功提示消失及重新提供运行后可查询任务。输入清空与参数快照回归还包括 `useChatSend.assetRegistration.test.tsx`、`useChatSend.uploadMentions.test.tsx`、`useChatSend.serverValidation.test.tsx` 和 `useAiChatDialogController.materials.test.tsx`。实际结果与类型检查限制见[本轮核查](project-audit.md#2026-12-19-ai-对话发送即清空输入)。

定向回归：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/chatCancellationFlow.test.tsx src/page/canvaspage/chat/chatCancellation.test.ts src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/runner/canvasJobBatch.test.ts`。覆盖点击即时取消状态、abort 成功无需 done、initial 前停止、失败重试、旧回执不影响新轮、独占查询中止、共享批次其他任务继续、迟到结果不保存及接口确认后恢复 Job。

浏览器：`node node_modules/vitest/vitest.mjs run scripts/chat-cancellation.browser.test.ts`。使用隔离 Edge、随机端口 Vite 和内存入口，挂载真实 `ChatSendButton`、`ChatMessageList`、流控制器及 Job 调度器；仅拦截网络，不调用真实生成或取消服务。检查取消中、成功图标、按钮恢复、迟到正文不插入、其他 Job 继续、刷新丢弃取消反馈及 760／360px 布局。截图写入 `artifacts/chat-cancellation/`，独立缓存位于 `node_modules/.vite-chat-cancellation/`；不会复用或关闭用户开发服务。实现及协议限制见[聊天停止说明](../../docs/features/chat-cancellation.md)。

### 画布重试按钮悬停专项验证

执行 `node node_modules/vitest/vitest.mjs run scripts/canvas-retry-hover.browser.test.ts src/page/canvaspage/nodes/taskNode/components/GenerationErrorContent.test.tsx`。浏览器脚本使用已安装的 Edge 和独立随机端口 Vite 服务，开发依赖缓存隔离在 `node_modules/.vite-retry-hover/`，不复用或关闭用户的开发服务。复用真实组件、节点外壳和 React Flow，覆盖 4 种设备像素比例与 5 种画布缩放（0.75／1／1.08／1.23／1.5）；按设备比例截图并对底沿覆盖率做像素断言，同时将按钮文字区域与取消额外合成后的原生绘制比较，防止整按钮合成导致文字模糊。另检查鼠标点击、键盘焦点与激活、加载和禁用。测试回调只计数，不调用生成接口。逐帧截图及 `regression.json` 写入 `artifacts/retry-hover/`；首次预打包可能较慢。像素解码复用当前已安装 Playwright 的 PNG 工具，不新增依赖。问题原因及修复边界见[执行说明](../../docs/features/runner.md)。

### 用量统计专项验证

单测：`node node_modules/vitest/vitest.mjs run src/api/usage.test.ts src/page/usagepage/usageDateRange.test.ts src/page/usagepage/useUsageData.test.tsx src/app/menu/usagePermission.test.ts src/app/menu/menu.test.ts`。用量 API 测试使用 Axios adapter 隔离网络，验证筛选目录不传日期、明细完整条件及导出剔除分页参数；通过实际 Axios URL 序列化检查模型数组使用重复 model_code 键，覆盖空数组／省略、单个模型、多个模型和特殊字符编码。日期测试固定当前日期，覆盖近 30 天默认范围、未来日期、跨年／闰日、180／181 天边界、较早历史短范围及日初／日末直接使用 toISOString() 的毫秒精度转换；可在 PowerShell 分别设置 `$env:TZ='Asia/Shanghai'`、`$env:TZ='America/New_York'` 后运行日期测试，检查夏令时对自然日计数的影响。Hook 测试覆盖旧请求取消、迟到结果隔离及切换日期在加载／空结果时保持筛选目录。浏览器用例同时检查自定义保留草稿、快捷项不立即请求、四项同一行及月／年导航上限。

浏览器检查使用已启动的独立开发服务或生产预览；在 PowerShell 中设置 `$env:USAGE_PREVIEW_URL = 'http://127.0.0.1:8892/design'`，再执行 `node node_modules/vitest/vitest.mjs run scripts/usage-page.test.ts`。端口须与实际服务一致。该用例需要已安装的 Edge；未设置变量时跳过，不在普通单测中隐式启动服务。脚本复用身份夹具，拦截项目列表、菜单及用量三个接口；用量数据仅为测试夹具，禁止进入产品代码。检查后端选项联动、原生模型多选与逐项取消／全部清空、切换任务清空模型且更新分组、翻页和日期变化保留完整数组、明细与 CSV 下载使用相同重复键、负积分、CSV BOM、失败重试及空列表，并回归日期／权限／窄屏。结果和截图写入 `artifacts/usage-page/`。验证完可用 `Remove-Item Env:USAGE_PREVIEW_URL` 清除当前终端的测试变量。

浏览器还在暂停明细响应和返回空列表时验证任务／模型值保留且可操作，日期应用不重复请求筛选目录，并核对 180 天边界下明细与下载的四项条件一致、181 天禁用应用且不发请求。开始日历专项断言覆盖结束日期变化时即时禁选、上下界月／年导航、方向键不能越过边界、无有效结束日期时禁选，以及选中／hover 按钮实际尺寸为 28×28px；结束日历保留历史月份和年份导航。日期单测另覆盖按结束日计算窗口、闰日、夏令时及四位年份下限。日期及权限覆盖范围、已通过结果和真实后端联调边界见[用量统计](../../docs/features/usage.md#验证)。

### 已安装工具命令

若包管理器尝试安装依赖或受环境限制，可直接调用已安装文件，执行前确认文件存在：

- 类型检查：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`。
- 定向测试：`node node_modules/vitest/vitest.mjs run src/api/client.test.ts`。
- 全部现有测试：`node node_modules/vitest/vitest.mjs run`。
- 测试构建：`node node_modules/vite/bin/vite.js build --mode test`；生产构建：`node node_modules/vite/bin/vite.js build --mode production`。两者要求 `VITE_API_BASE=/api` 或未设置。
- 隔离开发服务：`node node_modules/vite/bin/vite.js --mode development --host 127.0.0.1 --port 8891 --strictPort`。端口被占用时换空闲端口，不关闭用户已有服务。

2026-09-29 的全量运行结果已记录在 `.cursor/docs/project-audit.md`：单测通过，类型检查及生产构建未通过，隔离 Mock 三个入口能渲染。以该记录为当次基线，不以更早的单文件成功结果替代全量检查。

2026-09-30 清理配置后，3 个测试文件共 9 项测试通过，生产构建通过；类型检查仍存在既有应用和共享协议错误。

包管理器曾尝试自动安装，沙箱也曾阻止 esbuild 子进程；这些环境限制与代码检查结果必须区分。按执行环境权限流程运行已安装工具，不为绕过限制复制依赖或修改锁文件。

## 页面检查与脚本前提

公共媒体上传定向测试：`node node_modules/vitest/vitest.mjs run src/api/mediaUpload.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadMigration.test.ts src/lib/assets/mediaUploadFailure.test.ts src/page/canvaspage/nodes/function/image-edit-save.test.tsx src/page/components/assets/MediaUploader.test.tsx src/page/canvaspage/import/canvasMediaImport.test.ts src/api/client.test.ts src/api/entity.test.ts src/page/components/entity/entityService.test.ts src/page/canvaspage/chat/museCanvasReferences.test.ts src/page/canvaspage/nodeCapabilities.test.ts`。迁移测试核对运行代码不再出现旧上传路径／函数，以及画布空占位、接口失败不写本地文件地址和跨画布迟到结果。浏览器检查运行 `node scripts/media-upload-smoke.mjs`，自行启动独占本机服务（默认 8896）并拦截业务网络，验证真实 PNG／WAV 元数据、整批拒绝、单个与批量、大图焦点和单项移除。完成 production 构建并启动独占预览后，设置 `WEB_BASE` 运行 `canvas-toolbar-smoke.mjs` 和 `entity-smoke.mjs`，检查实际页面的新接口失败及成功流程；结束后关闭本轮服务。以上不覆盖真实视频容器或真实后端，字段和联调边界见[公共媒体上传](../../docs/engineering/media-upload.md)。 异常边界回归覆盖三个网络阶段失败、最终地址缺失及图片编辑本地主图拒绝；不通过测试夹具推定真实存储服务可用。

浏览器冒烟脚本统一调用 `scripts/auth-smoke-fixture.mjs`，注入占位 `access_token` 并拦截 `me` 与工作区菜单，以适应启动鉴权；业务接口仍遵循各脚本自己的前提。详情见 [开发与维护](../../docs/engineering/development.md#辅助脚本与验证边界)。

启动鉴权浏览器检查：完成 production 构建，启动预览服务，再执行 `node scripts/auth-startup-smoke.mjs`；脚本验证无 Token、错误页、401 刷新与失效跳转，并检查两处登录地址的完整 `redirect`，具体隔离范围见 [开发与维护](../../docs/engineering/development.md#辅助脚本与验证边界)。

画布工作区懒加载检查：执行 production 构建，启动 `npm run preview -- --host 127.0.0.1 --port 8893 --strictPort`，再执行 `node scripts/canvas-route-loading-smoke.mjs`。该脚本使用已安装 Edge、独立上下文与隔离接口，拦截工作区菜单新接口，覆盖我的空间与 Skill库的页面标题、侧栏品牌链接、侧栏无新建按钮、用户菜单触发器、接口菜单图片、当前项标记、目录展开与父子可见性、画布菜单隐藏、旧 `/assets` 和 `/workspace` 进入 404、创作档案无名称媒体卡、大写类型筛选、播放控件、添加音频节点和 offset 翻页、画布创作档案浮层默认服务端图片卡片、无来源切换和添加按钮、侧栏与主内容区持续挂载、项目卡片进入画布、390px 窄屏导航、按需请求、加载提示、路由和文本保存刷新；它不检查真实资产服务数据；创作档案图片和视频不可拖拽，列表请求不带项目 ID；其他节点图片拖拽不在此脚本范围，命令前提与未覆盖范围见 [开发与维护](../../docs/engineering/development.md#辅助脚本与验证边界)。

页面检查可使用 Playwright 驱动已安装 Edge（channel 为 msedge）并创建独立浏览器上下文；是否有默认浏览器二进制需核查，不能假定安装 npm 包即已安装浏览器。

所有业务 API 均可能访问真实网络。隔离页面检查时仅放行本次本机服务，记录 #root 是否渲染、页面异常和失败响应；检查完成后关闭浏览器与本轮创建的服务器。

`scripts/design-key-route-capture.mjs`、`scripts/design-checklist-screenshots.mjs` 是专用截图脚本，只注入 `localStorage.access_token`；运行前核查 WEB_BASE、输出路径、项目标识、开发 Token 对应服务是否认可，以及 `me` 接口是否可用。它们包含环境和业务前提，不能当作默认测试执行。

实际运行的 `scripts/*-smoke.mjs` 需分别报告结果。已删除依赖内置示例数据库的首页脚本；工具栏脚本使用生产预览、独立模拟接口，并等待小地图入场动画，执行前提和覆盖范围见 [开发与维护](../../docs/engineering/development.md#辅助脚本与验证边界)。历史临时适配结果不能替代当前脚本实测。

## 共享模块迁入验证

四项 `@aideaon/*` 别名直接使用 `src/shared/aideaon/`，无需外部仓库。当前没有 `src/shared/aideaon/sharedModules.test.ts`；迁入或更新时需实际检查类型、生产构建及受影响入口；图片提示词兼容包及其 CommonJS/ESM 处理已删除。源码入口与实现说明见 [开发与维护](../../docs/engineering/development.md#aideaon-共享源码)。

当前没有图片拖拽与请求身份的定向测试文件；修改这两处时需按实际存在的用例与页面检查验证，不运行已删除的测试路径。验证重点分别见 [资产说明](../../docs/features/assets.md#媒体拖拽数据) 与 [请求说明](../../docs/engineering/requests.md)。

## 按风险选择

前端任务订阅删除的定向命令：`node node_modules/vitest/vitest.mjs run src/api/client.test.ts src/page/canvaspage/nodeCapabilities.test.ts src/page/canvaspage/chat/museCanvasMedia.test.ts src/api/chat.muse.test.ts src/api/chatStreamProtocol.test.ts src/page/canvaspage/chat/museCanvasRun.test.ts`。完成 production 构建并启动独占本机预览后，设置 `WEB_BASE` 执行 `node scripts/supplier-removal-smoke.mjs` 与 `node scripts/canvas-toolbar-smoke.mjs`，检查任务流零请求、单次图片提交、结果查询、保存刷新与切换画布；现有单测覆盖视频恢复和聊天 SSE／媒体处理。脚本使用隔离接口，不验证真实任务服务；详细范围和结果见[前端任务进度订阅删除](../../docs/engineering/development.md#前端任务进度订阅删除)。

全面复核在上述 Vitest 命令后追加 `src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/useChatSend.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/stores/canvasStore.chatMedia.test.ts`，覆盖聊天发送、恢复、历史及媒体 Store；还需检查 `src/api/types.ts` 的类型再导出，不能只搜索接口字符串。历史备份、旧临时构建与浏览器产物按来源区分，不能将其中的旧文本当作当前应用依赖。

- 文档与规则：检查 UTF-8、结构、引用、命令和旧内容残留，无需构建应用。
- 每次修改代码必须同步更新对应功能或工程说明；新增、修改或删除测试也需更新验证依据和覆盖边界。对应文档从 `docs/README.md` 查找，不能用审计结果代替功能说明。
- 类型或接口：选择类型检查；区分原有错误和本次引入的错误。
- 行为修复：优先运行对应 Vitest 文件。现有例子包括 `src/api/client.test.ts`、`src/page/canvaspage/nodeCapabilities.test.ts`、`src/page/canvaspage/nodes/taskNode/richTextDocument.test.tsx`；富文本测试声明了 jsdom 环境。
- UI：仅维护浅色样式，按改动核查深色系统偏好下仍为浅色、键盘焦点、浮层、画布交互及错误状态；默认样式回归可运行 `node scripts/default-style-smoke.mjs`，前提和范围见 [开发与维护](../../docs/engineering/development.md)。共用组件静态渲染测试在 `src/components/ui/core-components.test.tsx`；需要时运行相关行为测试。
- 代理、别名或打包：选择生产构建及受影响入口检查，不通过关闭生产保护来获得绿色结果。
- 流与保存：覆盖本次涉及的取消/恢复/去重/快照冲突，不为测试触发真实付费生成。

报告实际命令、退出结果和测试数量；未运行的检查应说明原因。命令可解析、测试被发现、测试通过和真实服务可用是不同结论。

上传接口协议回归同时核对 `/imagestudio/` 完整路径、固定 MUSE 来源和 POST JSON `{ asset_ids: string[] }`；响应只检查值存在，不额外校验类型或地址有效性。浏览器上传及 Entity 夹具已使用 POST 正文，不再读取 GET 参数。

上传结果夹具使用 items 顶层媒体字段，画布 is_canva=true、非画布 false；公共上传服务将 result_data 作为不透明值保留，画布与会话落图入口再检查其中的 nodes，并核对结果内 `thumbnail_url`、`http_url`、`name` 与尺寸字段。

上传全入口复核新增边界：mediaUploadMigration.test.ts 检查运行代码及上传 DTO 不含旧结构并约束响应判断范围；mediaUploadFailure.test.ts 验证仅旧结构、仅 gs://、错误 asset_id 或非空 fail_reason 不会转为本地媒体成功。Entity 自身协议字段不作为上传旧结构删除。

## 创作档案资产分页

定向运行 `node node_modules/vitest/vitest.mjs run src/api/assets.test.ts src/page/components/assets/ArchiveGallery.test.tsx src/page/components/assets/archiveTimeRange.test.ts src/api/client.test.ts`，验证固定 `size: 18`、本地自然日日期字符串、本地零点、传入 Date 不被修改、跨月／闰年／跨年、跨午夜分页冻结、切换时间作废旧页，以及新根路径、POST JSON、当前 pathname 菜单头、不附加时区字段、三类筛选、固定映射对未知／缺失及原型同名字符串的跳过行为、完整查询快照在续页保持条件、游标与异步隔离、空页和失败重试，以及画布添加保留原始媒体地址和 assetId。两处入口另有保留真实接口封装／拦截器的完整链路测试，在 `React.StrictMode` 下验证首屏只发一次网络请求、真正卸载再进入仍查询，并覆盖筛选后续页保留条件、返回全部清空游标及所有请求只能使用新路径。两处卡片不展示名称；旧项目资产 GET 查询及其调用方已删除，画布内节点引用仍保留。生产预览浏览器验证仍按上述路由和操作条脚本前提执行；只为当前资产分页提供夹具；空间页专项检查 1440／1024／768／390／320px 的六／四／三／两／两列、3:4 竖版及无网格横向溢出，画布操作条脚本在 768／390px 检查创作档案保持两列与 16:9，两个入口的时间按钮与菜单继续等宽。不将隔离通过等同真实服务可用。

普通上传消费顶层媒体字段，画布上传原样保留 result_data 并由入口校验 nodes；canvas-toolbar 检查 is_canva=true，Entity 检查 false，组件浏览器同时覆盖两种场景。

async_upload 参数核查增加 src/api/mediaUploadPayload.test.ts：经真实 Axios adapter 边界断言 Content-Type、Bearer、当前页面菜单头、无 data 外包装、根级 is_canva／source_system 及 files 数组，单选与多选均不请求真实服务。

async_upload 的 files 数组按选择顺序放入每个待上传文件的 file_name/file_type/size/width/height/duration_milliseconds/duration_seconds/resolution/fps，一次提交同批描述。双时长分别从原始值取整，图片 resolution 按长边匹配 K 档，视频按短边匹配 P 档，均就近选取且等距取低档，音频为 null，未知可选字段显式传 null；旧 duration 从请求和响应 DTO 移除，普通音视频改读响应 duration_milliseconds；验证 0 保留、null／缺失沿用原预检值且不从秒数或旧字段补值。序列化单测断言 files.length 等于本次申请文件数、文件名不放根级及各字段的实际 JSON 值，当前浏览器命令与范围见[公共媒体上传验证](../../docs/engineering/media-upload.md#上传分辨率档位)。前端 validateMediaBatch 的 files 是整批预检集合，不直接当作申请正文发送。

files 协议完整链路回归在 mediaUploadPayload.test.ts 中，保留真实服务／API／Axios 层，检查两个文件合并申请、独立 PUT、合并查询、MUSE 固定及乱序回执按 asset_id 交付；本地网络 adapter 及文件直传被隔离，不等同真实后端验收。 `mediaUpload.test.ts` 另覆盖每批最多 4 个并发 PUT、同名文件、取消和失败隔离、仅轮询剩余项与回执重试。`MediaUploader.test.tsx` 检查跨轮次成功的展示顺序。

### 创作档案排序的当前定向入口

运行 `node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx`，覆盖 page／canvas 默认排序、筛选组合、排序切换重置游标、完整续页快照、过期响应隔离和创建日期，当前共 4 项。菜单组件在单测中替换为受控选择器，实际菜单键盘与焦点由两个现有浏览器脚本验证。历史命令中的 assets.test.ts、archiveTimeRange.test.ts 在本轮工作区不存在，不将历史测试数计入本次结果。新补测试仍受现有 `.gitignore` 规则忽略；生产预览实际结果及路由脚本的 Skill库夹具阻塞见[资产排序验证](../../docs/features/assets.md#创建时间排序验证2026-11-14)。

## 上传时长下游回归

`src/page/canvaspage/nodes/taskNode/videoDuration.test.tsx` 验证真实抽帧 Hook 的毫秒换算、末帧／长视频采样、缺失值及历史视频卡片标签和按钮；`src/page/assetpage/components/previewMedia.test.ts` 验证预览只读实际毫秒时长，旧字段与秒字段不能补值。浏览器原生 duration 和独立资产接口字段不作迁移。脚本当前结果、失败原因及未执行范围见[上传时长下游清理](../../docs/engineering/media-upload.md#上传时长下游清理2026-12-14)。
