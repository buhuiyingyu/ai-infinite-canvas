# 开发配置、脚本与说明维护

## 现有入口的冗余清理与验证

节点操作区只保留实际调用的[提示词编辑器](../features/prompts.md#节点提示词输入框)，文本正文复用[滚轮处理函数](../features/canvas.md#节点内部滚轮与画布视口)。上传终态复用已有的[阶段更新](media-upload.md#上传运行态精简2026-11-30)，聊天的文件拖入和引用查找分别共用[对话框与素材模块的函数](../features/chat.md#输入与历史恢复的有效入口)。旧的普通文本域定位脚本、独立测试用的预览和拼图能力、任务互斥与取消流程均保留。

本地测试中清理了聊天审核、取消、素材控制器、发送生命周期、积分、媒体时长、Skill 轮播和用量页面的 10 个闲置导入。所涉及的 9 个既有测试文件由 Git 忽略，未改变用例或断言。旧记录中的 `PromptSection` 两个未读参数已随旧分支移除。未为消除诊断删除 `canvasMediaImport.test.ts` 中缺少断言的用例。

- 清理前后 20 个定向测试文件均为 303 项通过。另 9 个本地测试文件中 82 项通过，素材控制器有 1 项仍按旧的 `auditStatus` 期待审核图标，现行展示依据[审核回执](../features/chat-asset-audit.md)。全项目类型检查仍有 8 条测试诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 与参数化测试类型。排除测试、启用未使用声明与参数检查时，业务源码无诊断。
- 隔离 Edge 的积分输入防抖测试通过。[样式对照](../less-styles.md#无引用类名与重复声明清理)覆盖两种宽度，另挂载真实正文 Hook 和节点操作区，检查滚轮边界、缩放放行、Enter 确认素材、Shift+Enter 换行与普通 Enter 提交。处理函数的 1260 组滚轮输入及 80 组拖拽事件序列在清理前后结果一致。
- `node-wheel.browser.test.ts` 等待旧 Entity 滚动容器超时，`reference-editor-mixed-menu.browser.test.ts` 未找到预期的 Skill 菜单。两项浏览器失败和上述审核图标失败均已用清理前的业务源码复现。未改动这些交互的预期或断言。未做生产构建和真实服务联调。

## 画布视频播放验证

在本机启动生产预览后运行 `node scripts/canvas-toolbar-smoke.mjs --video-hover`。脚本默认访问 `http://127.0.0.1:8893/design`，可通过 `WEB_BASE` 指定其他本地预览地址。可选参数 `--video-shape` 默认为 `portrait`（9∶16），追加 `--video-shape=landscape` 或 `--video-shape=square` 可分别检查 16∶9 和 1∶1。

独立 Edge 上下文使用仓库中的 HTTP 模板样例建立视频和音频节点，拦截业务请求。浏览器录制与封面同比例的 MP4，夹具响应字节范围请求以提供可跳转的播放时间轴。

`--video-hover` 先暂缓首次 MP4 响应，确认播放按钮禁用且仅显示一个旋转加载图标，保存 `artifacts/canvas-action-bar/video-loading-<形状>.png`。放行后检查暂停按钮恢复可用，再继续操作。

运行 `node scripts/canvas-toolbar-smoke.mjs --video-retry --video-shape=landscape` 验证加载失败和重试。脚本挂起首次 MP4 请求，等待 10 秒超时后检查原播放器已移除，刷新按钮可用，保存 `artifacts/canvas-action-bar/video-retry-landscape.png`。首次点击刷新模拟 HTTP 404，确认按钮立即恢复为刷新图标。第二次点击返回录制的 MP4，继续检查静音播放和控制栏交互。

鼠标操作覆盖悬停静音循环、暂停跳转、恢复播放、调音量、将进度条拖到节点外再松手，以及拖动画面移动节点。脚本核对操作控件前后的画面位置、保存次数和下游静态引用卡，截图写入 `artifacts/canvas-action-bar/`。音量通过媒体元素的静音状态和音量数值核对。具体交互与数据边界见[视频节点封面与悬停播放](../features/canvas.md#视频节点封面与悬停播放)。

缓存专项使用 `node scripts/canvas-toolbar-smoke.mjs --video-cache`。同一画布加载 50 个视频节点，分别使用独立媒体地址。检查首次悬停前没有原片请求，连续访问 A、B、C、A、D，核对第二次访问 A 复用同一实例、B 被淘汰、仅一个播放器活动和没有节点保存。命中时检查原播放器没有触发新的 `loadstart`，样片没有从头重新请求。浏览器可以按需补读尾部字节，脚本单独输出这些 `Range` 请求。耗时从原生 `mouseenter` 算到 `requestVideoFrameCallback` 回调，结果只代表本次本地样片的运行情况。60 秒边界和空闲计时重置使用 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/components/VideoContent.test.tsx` 验证。

## 单节点连线与任务卡片回归

`scripts/canvas-selection-handles.browser.test.ts` 启动隔离的 Vite 和 Edge，从已加载的图片、主体卡片验证悬停遮挡、点击置顶、取消选择、单选与多选连线。新增图片自动聚焦后，叠放用例明确点击右上方画布空白，避免点中移入左上角的卡片。组工具条用例先模拟多选槽位为空、单组误用节点级动作的配置，再切换到有效配置，检查默认和配置按钮的顺序、图标、建组及会话事件。连线用例沿实际 SVG 路径移动鼠标，在 33%、100% 和 120% 缩放下检查曲线和折线的断开按钮均为 20×20px，图标尺寸不随画布缩放，核对按钮中心落在连线上。另检查剪刀显隐、选框内断线，以及单组、组内外混选和多组时的[流光范围](../features/canvas.md#曲线与折线的共用显示)。用例还覆盖 Alt 取消、重复边、环路、反向起线、吸附清理和历史宽端口的定位。图片编辑器延迟加载时切换选区的行为由 `TaskImageEditors.test.tsx` 覆盖。

生产预览运行时，将 `WEB_BASE` 指向该预览的 `/design` 根路径，执行 `node scripts/canvas-toolbar-smoke.mjs --connection-drop --connection-target=video`。目标可选 `video`、`image`、`text`、`audio`、`entity`。该专项从已有 HTTP 模板生成两张无边卡片，保留成员的 `node_type`、`group_id` 和嵌套结果结构，并在浏览器中拦截空节点操作区的积分预估。验证正文和加号落点、移出预览、反向拖线、缩放和撤销，图片及视频还检查下方参数区。

`scripts/canvas-audio.browser.test.ts` 分开验证空音频节点的来源规则。生成来源隐藏 Try，上传来源在配置匹配时显示 Try 并保留图标间距，两种空态都保持 220px 高。行为说明见[任务卡片与连线端口](../features/canvas.md#任务卡片与连线端口)。

## 节点模型连线浏览器验证（2026-12-16）

执行 `node node_modules/vitest/vitest.mjs run scripts/canvas-model-connection.browser.test.ts --maxWorkers=1 --minWorkers=1`。脚本自行启动随机端口 Vite 和独立无界面 Edge，加载完整 `/design/studio` 页面；开发缓存隔离在 `node_modules/.vite-model-connection/`，结束后关闭本轮浏览器和服务器，不操作用户已有服务。

模型目录、鉴权、画布读取与保存、积分预估等业务接口全部在浏览器中隔离；目录第一项最多支持三张图片，用户选择的第二项最多支持两张，仅用于明确制造边界，不代表线上模型能力。通过真实菜单修改模型及三个参数，再用 `page.mouse` 从来源端口拖至目标端口；浏览器读 Store 仅用于核对结果，不直接建边、调用连接回调或写入预期状态。逐次检查界面、模型／参数／版本、连接及实际保存请求，并在超限切换后刷新回读。

阶段截图和 `results.json` 写入 `artifacts/canvas-model-connection/`；失败时保留现场截图和接口／页面异常记录。结果及当前模板接口限制见[节点连线保留可用模型](../features/models.md#节点连线保留可用模型2026-12-16)。脚本遵循已有 `*.test.ts` Git 忽略规则；不依赖额外录屏工具，不调用真实生成接口。

本次最终执行 1 项通过：五个阶段覆盖连线前、一张、两张、三张超限及刷新；真实鼠标操作建立三条边，前两张保持原模型与 `2K / 9:16 / 精细`，第三张才切换后备模型及默认参数。记录 3 次保存请求，页面异常和未配置请求均为 0。首次尝试发现本机缺少录屏 ffmpeg，已去除录屏依赖；其后修正测试菜单定位及 Vitest 对浏览器动态导入的转换，中间失败不计作产品验证通过。最终截图已复核，测试脚本语法、文档 UTF-8 和差异空白检查通过。没有修改业务实现或重复生产构建。

## 共用正文编辑器验证

混合查询回归使用 `src/page/components/reference-editor/ReferenceEditor.skill-menu.test.tsx` 和 `scripts/reference-editor-mixed-menu.browser.test.ts`。三入口分别覆盖 Skill 有候选、无候选和加载中，每种状态验证键盘与鼠标选中素材后继续按 Enter 不提交，以及退出菜单后普通 Enter 可提交。浏览器另检查 Shift+Enter，目录请求和发送回调均隔离。两个文件按现有 `.gitignore` 规则仅保留在本机。

2026-12-15 修复验证中，新增 9 个用例在修复前全部复现菜单错误关闭，修复后与输入锁、素材候选、引用范围、Skill 及历史用例合计 7 个文件、32 项通过。混合查询浏览器检查覆盖 18 种入口、状态和选择方式组合，与素材及 Skill 定位脚本合计 3 个文件通过。`npm run typecheck` 和差异空白检查通过。本轮未重复生产构建或调用真实发送、生成接口。节点模板 GET 返回 HTTP 401，沿用既有模板样例核对输入边界，未修改节点或请求字段。

[首页、AI 对话和节点操作区](../features/chat.md#共用正文编辑器)使用真实 Tiptap 实例进行回归。新增本地用例 `src/page/components/reference-editor/ReferenceEditor.test.tsx` 受 `.gitignore` 忽略，覆盖三个入口的名称与 ID 搜索差异、已有空格处理、确认候选不触发发送，以及 emoji 后多次引用同一素材的 UTF-16 范围。另用 `editorLoading.test.tsx`、`ChatMaterialGroups.test.tsx`、`inlineSkill.test.tsx` 和节点编辑器用例核对锁定、排序、键盘、撤销和回读。

浏览器定位检查使用 `scripts/material-menu-position.browser.test.ts` 和 `scripts/skill-slash-position.browser.test.ts`。本次在同一 Edge 实例中分别挂载改动前后的入口，固定视口、鼠标、动画与光标，比较每个入口的空态、桌面和窄屏 Skill 菜单、窄屏素材菜单及重复引用锁定态。15 组整屏截图一致，另核对了会话审核标识更新和节点滚轮传播。

三项旧浏览器检查在重构前后均未通过。`chat-reference-editor.browser.test.ts` 对输入框上边缘断言间距，当前菜单跟随触发字符。`chat-reference-audit.browser.test.ts` 使用存储地址而当前审核按原图地址匹配。`node-wheel.browser.test.ts` 等待当前 Entity 视图中不存在的独立滚动列。保留原脚本和断言，单独记录这些限制。

## 画布素材二维引用验证

[画布引用协议](../features/canvas.md#节点提示词改用名称引用)采用每个来源一条正文引用、每次 @ 一个区间的格式。节点编辑器用例从 `mediaToolbar.test.tsx` 拆到 [NodePromptReferenceEditor.test.tsx](../../src/page/canvaspage/nodes/NodePromptReferenceEditor.test.tsx)，覆盖同名来源编号、缩略图、Portal 候选及 Skill 内联选择。旧工具栏脚本 `scripts/canvas-toolbar-smoke.mjs` 的引用夹具与断言也改为按 `media_inputs` 的二维位置逐处比对。该脚本其他历史场景不作为本轮浏览器验收依据。

生产预览专项在安装了 Edge 的环境运行。先执行 `npm run build`，再单独运行本地测试。新测试按仓库的 `.gitignore` 规则保留在本机。

```powershell
$env:CANVAS_RANGE_PREVIEW = '1'
node node_modules/vitest/vitest.mjs run scripts/canvas-mention-ranges.browser.test.ts
```

2026-12-15 隔离 Edge 使用「视频-10」的文件名和位置，实际在 Skill 后再次选择同一素材。三次保存与一次拦截的生成请求都只有一条素材引用，范围为 `[[14,61],[69,116]]`，Skill 保持 `[[62,68]]`。模拟失败回执仅返回首处，回写并刷新后两个标签的缩略图都加载成功。未发送真实生成请求。模板 GET 返回 401，使用仓库快照及用户样例，未验证线上保存、生成与查询接口对新格式的支持。

## main_phase_two 合入 main_chat（2026-12-11）

本次拉取远端后，将 `origin/main_phase_two` 的 `ff64d420b` 合入 `main_chat`（合并前为 `9c0f7b72d`）。引入节点挂载与端口批量测量优化、操作区提交状态修复，以及 Skill 详情、媒体轮播和收藏；保留 `main_chat` 的媒体节点宽度、聊天发送按钮与已有连线层级调整。唯一分支冲突位于 `docs/features/canvas.md`，保留两侧各自的功能说明；源码自动合并，无额外协议或业务逻辑调整。

合并结果的 TypeScript 类型检查通过；画布挂载、失败重试、抽帧、操作区、端口测量、视频预览、Skill API、详情与轮播共 11 个测试文件／164 项通过。`git diff --cached --check` 通过。本次没有重跑生产构建、浏览器或真实后端验证，既有性能数字仍属于原分支的历史测量。

## 连线流光压力测试

本地执行 `node node_modules/vitest/vitest.mjs run scripts/canvas-edge-flow-performance.test.ts`。脚本启动随机端口的独立 Vite 和无头 Edge，缓存隔离在 `node_modules/.vite-edge-performance/`，不关闭已有开发服务。实际加载 `TypedEdge`、`OrthTypedEdge`、流光组件及样式，复用 `Canvas.tsx` 的展示边映射；节点只使用简化占位，全部连线放在视口内，不访问业务后端或保存画布。

测试覆盖 100／300／500 条总连线、500 条总连线中 5／10／25／50／100／300／500 条关联选中节点的并发流光。每档交替开关流光，预热 500ms，采样至少 2 秒，重复三轮；浏览器空闲动画结束后，再模拟连续平移缩放并验证现有移动分支不挂载流光、结束后恢复。帧指标来自 `requestAnimationFrame` 间隔，不等同显示器实际呈现帧率；同时记录超过 33.4ms 的间隔、长任务以及 CDP 主线程任务／脚本／布局／样式耗时。比较中不并行执行构建或其他压力测试，开发模式、集显硬件加速和窗口尺寸均写入产物。

输出为 `artifacts/edge-flow-performance/environment.json`、逐轮 `results.json` 和两种走线的截图。结果中的 `intervals`、`elapsed`、`longTasks`、`p95`、`max` 使用毫秒，`fps` 为每秒 rAF 回调次数，`paths` 为实际流光描边数，`metricDelta` 中的 CDP 耗时使用秒；`total/active` 分别表示总连线数与关联选中节点的连线数，`enabled` 表示采样时是否启用流光，移动样本单独标记 `moving: true`。不要把“测试执行通过”当作流畅性通过，应按帧间隔和开关对照给出结论。脚本遵循本仓库的 `*.test.ts` 忽略规则，本地运行不代表已纳入版本控制。实测结果及局限见[大量连线性能检查](../features/canvas.md#大量连线性能检查2026-12-14)。

## 画布挂载性能诊断

`scripts/canvas-mount-performance.test.ts` 是本地独立浏览器诊断入口，需先启动 `http://localhost:8888/design/` 开发服务及安装 Edge。执行 `node --experimental-strip-types scripts/canvas-mount-performance.test.ts before` 或 `after`；标签只用于产物命名，不切换业务实现。脚本检查入口仍包含 StrictMode，三次均使用独立页面，阻止真实业务网络，不提交真实生成任务。

脚本复用 `canvas-toolbar-smoke.mjs` 首次导航前的隔离路由；旧夹具节点字段仅在诊断进程内改为当前下划线命名，不给正式代码加入兼容。它用浏览器响应插入节点渲染计数和 Store 写入记录，CDP 捕获快照请求的 `XHRLoad` 主线程耗时；两组比较必须使用相同夹具、计数和采样设置，且不并行执行测试或构建。计数本身有测量开销，数据不等于真实后端、生产构建或大量节点的性能。

记录输出至 `artifacts/loadend-profile/<标签>-<次数>.trace.json`，可导入 DevTools Performance；同名 `.json` 记录渲染和写入，`<标签>-summary.json` 汇总三次范围及中位数。录制结束后另检查空视频节点操作区可编辑、切换选中后草稿保留、未触发生成；交互不计入首次挂载时长。脚本及新增单测遵循 `*.test.ts(x)` 忽略规则，本地执行不代表已纳入版本控制。

端口批量测量复测使用 `raf-before`／`raf-after` 标签。每次记录增加 `animationFrames: { count, totalMs, maxMs }`：分别为录制区间内 `FireAnimationFrame` 回调次数、累计耗时和单次最长耗时，毫秒值来自 CDP 微秒时长换算；不是网络等待时间，也不等于一帧全部工作耗时。录制后还改变图片节点内部端口层高度，断言外框高度不变但连线路径更新，恢复尺寸后路径恢复。对应定向测试为 `TaskNodeHandles.resize.test.tsx` 与 `TaskNodeHandles.test.tsx`；当前 2 文件／11 项与类型检查通过。性能范围、数字和真实页面未复现的限制见[端口尺寸批量测量](../features/canvas.md#刷新时的端口尺寸批量测量2026-12-11)。

首次优化的代码范围、性能数据及节点模板接口限制见[画布首次挂载开销](../features/canvas.md#strictmode-下的首次挂载开销2026-12-11)。定向回归为 `TaskNode.mount.test.tsx`（四种普通节点无挂载写回、旧启用状态与既有正文、无后台拼图预览）及 `function/video-frames.test.tsx`（StrictMode 空清理不渲染、有帧清理仍释放 URL），同时回归 `TaskNode.failure.test.tsx`、`mediaToolbar.test.tsx`、`TaskNodeBottomPanel.test.tsx` 与 `VideoContent.test.tsx`。

## 积分预估开发代理（2026-12-11）

积分预估请求使用 `/sb-server/client/` 路径。开发时，`proxy.config.ts` 将 `/sb-server/` 和 `/client/` 都转发到 `https://client-gw.mesocial.cn`，保留原路径并启用 `changeOrigin`。`src/api/modelCredits.test.ts` 核对这两个前缀的目标和选项。生产静态部署仍需网关提供同源转发，Vite 开发代理不会随构建包部署。请求字段、功能验证及真实接口限制见[节点预估积分](../features/node-credit-estimate.md)。

## 用量页面日期依赖与验证（2026-12-08）

为官方 shadcn base-nova Calendar 添加 `react-day-picker@10.0.2` 和 `date-fns@4.4.0`，同步 package.json／package-lock.json；仅安装所需三包（含间接 `@date-fns/tz`），未升级已有依赖，安装时禁用生命周期脚本。组件来源见[样式说明](../less-styles.md#用量统计基础组件2026-12-08)。业务接口尚未提供，不新增应用环境变量、代理或模拟接口分流，交付边界见[用量统计](../features/usage.md)。

新增 `src/page/usagepage/usageDateRange.test.ts` 和 `src/app/menu/usagePermission.test.ts`，分别覆盖自然日范围／校验与独立菜单授权；浏览器验证 `scripts/usage-page.test.ts` 由 Vitest 执行，仅在显式指定 `USAGE_PREVIEW_URL` 时启动隔离 Edge，普通单测发现时跳过。复用现有身份夹具并拦截菜单请求，不发送真实业务请求。命令见[用量专项验证](../../.cursor/docs/testing-validation.md#用量统计专项验证)。测试文件沿用现有 Git 忽略规则，执行通过不代表已纳入版本控制。实际结果见用量功能说明。

## 恢复状态与重试期限保护（2026-12-07）

在移除字段校验后补齐两处业务前提：`useChatRunRecovery.ts` 只把明确 null 视为空闲，无法识别运行身份时在任何状态提交前提示并停止，保留事务与输入锁；`useHomeChatComposer.ts` 在重试前确认原创建时间为有限数值、不在未来且不足 24 小时，拒绝时不重发、不补时间、不清除受理记录。分别见[聊天恢复](../features/chat.md#运行状态未确认时保留事务2026-12-07)和[首页重试](../features/home-chat.md#重试时间依据2026-12-07)。接口、节点内容及存储结构未变，没有恢复通用字段检查或引入依赖。

验证：先在修复前运行新增回归，44 项中 12 项失败，复现错误状态清理及缺失／字符串／未来时间重发；修复后运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/mainpage/useHomeChatComposer.retry.test.tsx src/page/mainpage/useHomeChatComposer.test.tsx src/page/canvaspage/chat/chatCancellation.test.ts`，4 文件共 69 项通过。覆盖真实 Hook、正常运行恢复、明确空闲、取消意图保留、原请求重试及期限边界，接口与路由隔离。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。

生产修改仅涉及两个普通 Hook 文件，没有新增 JSX、展示区域或状态源；新重试专项测试独立成文件，原有大测试不继续追加。新增及原有未跟踪测试仍按 `.gitignore` 忽略规则管理，不强制纳入 Git。本轮不重复生产构建、浏览器检查或全量测试，未联调真实后端；此前构建结果不作为本轮验证结果。

## 移除 Zod 与字段校验（2026-12-07）

依用户要求移除 `zod` 依赖及锁文件条目，并删除上一轮替代 Zod 的逐字段校验。聊天协议、Skill、画布结果与连线保留显式 TypeScript 类型供开发使用；接口响应直接消费，不再检查每个字段的类型、必填、枚举、长度或数值范围，也不裁剪扩展字段、不补造默认数据。静态类型断言不提供运行时校验保证；格式不符合接口约定时，错误可能在具体消费处暴露，不再统一抛 Schema 错误。

| 范围 | 当前实现 |
| --- | --- |
| 聊天与历史 | `museChatProtocol.ts` 仅声明类型；已知 SSE 事件直接返回数据，未知事件忽略；仅保留消息快照身份一致性、历史用户消息 id/runId 一致性和 resume 事务条件。历史 size 未传时仍发送 20。 |
| Skill | `skills.ts` 读取 BFF 信封后直接返回；`isSkillItem` 只识别对象容器，不逐项检查条目。 |
| 菜单与产品 | 名称、图标、描述等直接读取；保留 design 归属、同域路径和授权判断。菜单页面只有 allowed === true 才进入授权树。 |
| 画布 | `canvasContent.ts`、`canvasConnections.ts` 只保留类型和业务读写；素材节点不再逐字段检查，仍保护节点与结果身份、结果归属、图关系、撤销和保存。 |
| 本地恢复 | `chatRecoveryData.ts` 保留记录类型及事务身份判断；不检查时间戳、展示快照或引用节点字段。运行身份、受理证据、提交阶段与跨窗口锁仍用于防重发。 |

删除通用字段检查工具与聊天字段检查文件，不引入替代库。HTTP 状态、JSON 解析、BFF 错误、鉴权、取消、业务审核及保存回执／版本冲突保护保持现有职责；不生成 Zod issues。`src/api/directData.test.ts` 覆盖直接消费及保留的导航、权限、身份边界；旧 Schema 测试改为实际接口或业务函数测试。新增和未跟踪测试仍遵循 `.gitignore`，没有强制加入 Git。没有修改生产 TSX 或界面生命周期。

节点核对依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 及[三接口对照](../features/canvas-image-node-interface-comparison.md)。本轮 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理拒绝连接，HTTP 000，未取得当前响应。不改变 text/image/video/audio/entity/group 的字段名、上传／转换路径、结果命名或保存适配；Entity 仍直接消费。类型声明描述已知协议，不代表本轮已完成在线核对。

本轮实际验证：

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。
- 定向 Vitest 第一组 14 文件、301 项通过、1 项因未设置 MENU_RESPONSE_SAMPLE 跳过；包括 API 直接读取、Skill、SSE、菜单、画布 HTTP／连接／导入／图、聊天取消／恢复／问答／模型选择。第二组 10 文件、197 项通过，覆盖真实消费方、历史恢复与聊天发送。补充连接容错、节点 Skill 和媒体生成 3 文件最终 52 项通过。去重合计 27 文件、550 项通过、1 跳过。相关回归先发现旧节点 Skill 的 4 项字段拒绝断言，改为检查原样保留后复跑通过；没有恢复字段检查来满足旧断言。
- `node node_modules/vite/bin/vite.js build --mode production` 退出 0，保留既有大于 500 kB 分包提示。`node --experimental-strip-types scripts/design-base.browser.test.ts` 退出 0：独占开发服务与生产预览、独立 Edge、隔离接口，验证资源分包、菜单授权、产品切换、刷新及登录回跳，无页面异常；结束后关闭本轮服务与浏览器。
- `npm ls zod --all` 返回空依赖树；源码与 package／lock 无 Zod 或旧字段检查工具引用。差异空白、修改文件 UTF-8 及本次文档本地链接检查通过。生产 TSX 未修改；问答测试仅变更夹具与删除 Schema 断言，没有新增界面职责。

未运行全量单测、完整画布浏览器交互或动态媒体编辑器专项，未联调真实后端；当前模板接口核对限制见上文。

此前独立核对过 `cardBundleSave.test.ts` 的 13 项失败：修改前 HEAD 隔离副本与当时工作区均为 29 通过／13 失败，属于既有保存回执、错误文案及版本断言问题；本轮未修改该文件或放宽保存保护，不以本轮定向回归代表全量单测通过。

## 品牌文案与 Skill 作者名（2026-12-07）

侧栏文字、无障碍名称和收起提示、首页会话标题、项目页画布页签及项目卡片标签统一使用小写 `design`；`ProductSwitcher.tsx` 的图片图标与绿色样式按 `product_code: "design"` 匹配。相关浏览器断言同步使用新文案和产品夹具，`scripts/design-base.browser.test.ts` 增加实际项目页签、卡片标签及产品图标／颜色检查。

Skill 作者名直接保留接口的 `homeDisplay.author.name`，删除固定 `Muse 官方` 枚举；已有 `SkillList` 直接展示该字段，服务端返回的品牌文字不重写。字段及验证入口见[作者名直接展示](../features/skills.md#作者名直接展示2026-12-07)。`muse_canvas`、`agent_family=Muse`、上传来源 `MUSE`、聊天字段、工具名、服务地址及 `muse.chat.v4:` 缓存均按用户要求保持现状。

本轮检查了组件职责：项目页为 441 行，修改范围仅为已有页签中的品牌文字；其他组件也仅替换文案或映射键，不新增 JSX 区域、状态、事件或 props，沿用现有拆分与请求生命周期。

本轮验证：Skill 接口与可用性 81 项测试、类型检查、生产构建通过，构建保留既有大分包提示。新生产包已包含 `/products/design/workspace`，不再含旧菜单接口及旧前端品牌文案。`scripts/design-base.browser.test.ts` 在独立 Edge 中验证侧栏品牌、项目页签／卡片文字、design 图片图标与绿色样式、菜单授权、刷新及登录回跳，无页面异常；首次图标断言误用了旧 class，按已安装 Tabler 的 `tabler-icon-photo` 修正测试选择器后通过，业务代码未因此调整。验证脚本改用 Vite 的 `production.close()` 统一清理预览连接和进程监听器。相关功能说明、脚本语法、UTF-8、本地文档链接与差异空白检查通过。未运行完整首页浏览器流程、全量测试或真实后端联调。

浏览器执行边界：一次修正选择器后的运行正常退出 0；最后一次使用 `production.close()` 的运行全部断言通过并输出 Edge／预览关闭完成后，进程仍未自然退出，已手动结束该测试进程，不将该次执行报告为退出 0。此问题限于隔离脚本的进程退出，未发现页面异常。

## 部署基址切换（2026-12-07）

前端唯一部署基址改为 `/design/`。`vite.config.ts` 为开发、测试构建、生产构建及本地预览统一提供基址；`src/main.tsx` 的 Router、菜单路径转换、产品当前态及公共图片继续读取 `import.meta.env.BASE_URL`。`vitePageRedirect.ts` 只为 `/design` 补斜杠并保留查询参数，基址外未知页面统一进入 `/design/404`，没有旧页面路径的透传、别名或迁移分支。`public/_headers` 的资源缓存规则同步使用 `/design/assets/*` 与 `/design/robots.txt`。

后端菜单的页面 `path` 与门户产品 `entry_path` 应使用 `/design` 基址。工作区菜单接口后续按用户指定切换为 `/sb-server/client/v1/products/design/workspace`，源码与浏览器请求拦截均直接使用新地址，不回退旧接口。随后依据用户提供的实际响应，将菜单 `product_code` 的类型、校验和夹具统一改为 `"design"`；`muse_canvas`、聊天字段及存储键保持原定义；请求中的 `x-menu-path` 与登录 `redirect` 自动取当前页面地址。用户已说明后端与 Nginx 完成修改，本次不修改部署站点。

`scripts/` 的冒烟脚本、鉴权注入、菜单夹具、请求放行条件及本地浏览器测试均改用新页面地址；`src/` 中相关本地测试同步更新。`WEB_BASE` 仍是无末尾斜杠的完整应用地址，例如 `http://127.0.0.1:8893/design`。历史章节中的旧基址保留为当时的验证记录，重跑命令时必须改用 `/design`。新增及原先未跟踪的 `*.test.ts(x)` 仍受现有 `.gitignore` 忽略，不强制加入 Git；已跟踪的 `src/api/client.test.ts` 正常出现在变更中。

验证入口：`vitePageRedirect.test.ts` 检查新入口、查询参数、接口和资源放行、未知路径及旧页面地址不再被接受。先完成 production 构建，再运行 `node --experimental-strip-types scripts/design-base.browser.test.ts`，脚本自行启动独占开发服务和生产预览，检查公共资源、生产 JS/CSS 分包请求、项目页菜单授权与刷新、产品当前态及完整登录回跳；业务网络使用隔离夹具，结束后关闭本轮服务和 Edge。原有 `scripts/auth-startup-smoke.mjs` 仍可在 `WEB_BASE` 指向 `/design` 时检查完整鉴权流程。验证只涉及 URL 和资源加载，不调整节点结构、上传协议或画布保存数据。

本轮验证：迁移前路径用例复现 7 项失败；迁移后 `vitePageRedirect.test.ts`、`src/api/client.test.ts`、`src/api/mediaUploadPayload.test.ts` 共 3 文件／50 项通过，类型检查通过。production 构建退出 0，产物图标与 JS/CSS 入口均使用 `/design/`，保留既有大于 500 kB 的分包提示。独立浏览器脚本最终退出 0，上述开发与生产场景全部通过，无页面异常；首次运行页面断言通过后因未消费图片响应体停留在服务清理，补齐响应读取和连接关闭后重跑正常退出。变更文件语法、UTF-8、文档本地链接及差异空白检查通过。未执行全量单测、完整画布与动态编辑器交互、原有全部冒烟脚本或真实后端／Nginx 联调；分包 HTTP 检查不代表编辑器功能验收。

## 三入口模型切换验证（2026-12-03）

规则见[手动切换模型保留模式](../features/models.md#手动切换模型保留模式2026-12-03)，保存修复见[可选输入保存](../features/flows.md#模型切换后保存可选输入2026-12-03)。最初的真实 Hook 回归复现“切模型覆盖首尾帧为全能参考”；修复选择规则后，生产浏览器又发现无模式节点保存时补回旧 capability。四类节点的图往返新增用例在修复前全部失败，修复后通过。

### 三入口模式与参数检查

`scripts/model-switch.browser.test.ts` 使用合成模型目录、现有 HTTP 节点样例及真实页面控件，不替换组件或 Store。三处均检查保留当前模式、缺失／置灰时按菜单顺序回退、全部模式不可用时禁用模型、无模式时切到根层参数、fixed false、切换参数重置和重复点击保留编辑值。素材计数、隐藏模式、全能参考自动补选和运行锁由定向测试补充。合成目录用于制造边界条件，不代表线上模型能力。

先构建生产包，再执行：

```powershell
node --max-old-space-size=4096 node_modules/vite/bin/vite.js build --mode production
node --experimental-strip-types scripts/model-switch.browser.test.ts
```

脚本自行启动随机端口生产预览及独立无界面 Edge；业务 API 全部隔离，无真实生成或保存。首页、聊天检查实际发送的 `generationOptions`，节点检查实际 `nodes/save` 报文及回读。截图和结构化结果位于 `artifacts/model-switch-browser/`，运行结束关闭本轮服务及浏览器。

最终执行退出 0，首页、聊天、节点三个场景全部通过；实际捕获两次 Chat 请求，模型与参数原值符合最终选择。三个场景均无 `pageerror` 或未配置业务请求。

### 节点保存刷新检查

节点依次切换到保留原模式、缺失模式、原模式置灰及无模式的目标模型，每次编辑参数后通过拖动触发原有自动保存，收到保存响应再刷新。分别核对模型 ID、最终模式、参数原值、模型版本和刷新后的控件；无模式配置不能重新出现初始 capability。text/image/video/audio 无模式且无参数的删除语义另由 `graphDocument.test.ts` 验证真实选择补丁、序列化及 JSON 回读。没有改变仅参数编辑延迟保存的既有时机。

最终四次保存和四次刷新全部通过，保留模式与两种回退模式仍为保存后的选择，根层模型没有恢复旧 capability，编辑后的参数和模型版本保持一致。首次扩展逐次刷新时，页面自动适配单节点导致放大到约 240%，测试的第二次拖动没有触发保存；脚本改为每次刷新后用真实缩放按钮回到常用比例再拖动，随后三场景重跑通过，未因这一测试坐标问题调整业务代码。

### 定向测试与构建检查

最终运行以下 14 个文件：`canvasModelAvailability.test.ts`、`canvasModelCatalog.test.ts`、`useChatModelSelection.test.tsx`、`CanvasNodeModelControls.test.tsx`、`useHomeChatComposer.test.tsx`、`useAiChatDialogController.materials.test.tsx`、`canvasModelParameters.test.ts`、`mediaToolbar.test.tsx`、`graphDocument.test.ts`、`canvasStore.grouping.test.ts`、`canvasMediaGeneration.test.ts`、`canvasSaveQueue.test.ts`、`cardBundleSave.test.ts`、`useChatSend.uploadMentions.test.tsx`。共 301 项通过、13 项失败，不能报告为全绿。失败均在 `cardBundleSave.test.ts`，涉及错误文案、回执版本／身份及字段校验的历史断言；使用临时 Vite 前置转换仅加载本次四个生产文件的 HEAD 版本，不回滚工作区文件，对照运行仍为同样的 13 项失败，失败名称逐项一致。当前与基线报告分别在 `unit-results.json`、`card-bundle-baseline.json`；本次不修改这些存量断言。

最终类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；production 构建退出 0，保留既有大于 500 kB 的分包提示。测试和构建首次遇到沙箱子进程限制时，在允许的本地执行环境重跑；中断的构建不计为通过。未运行全量单测；当前 `node-templates` GET 返回 401，未核对最新模板，也未进行真实后端联调。

`git diff --check` 退出 0；本次修改文件及本地验证脚本的 UTF-8 检查、新增／修改的说明链接与标题锚点检查通过。

新增浏览器脚本与部分既有本地测试按 `.gitignore` 规则忽略，未强制纳入 Git；可复跑文件仍在工作区。修改的具名函数均维护中文职责注释，新增脚本有文件头说明；未新增业务 JSX 区域，无需拆分界面组件。

## 下划线协议迁移（2026-12-03）

model-options.browser.test.ts 的节点、生成与 Job 查询夹具更新为下划线协议，音频统一使用 enable_audio，不再映射；资产保存、Chat/SSE 外层继续按各自协议。运行时通过 MODEL_CATALOG_FILE 传真实 models 响应，脚本自行启动隔离生产预览和 Edge，需先完成 production 构建。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](../features/canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 全局五项冗余清理（2026-12-03）

本轮仅处理已确认的五项：节点 Schema 改为静态表直接查询；删除无业务调用的图分组函数；删除共享锚点绑定合并函数；删除未使用的 Framer Motion 类型扩展；移除环境变量示例中的失效管理员开关。历史布局模块和 `MediaUploader` 保留，业务请求、校验、错误处理和运行行为不变。节点与分组的实际入口和测试迁移分别见[节点动作](../features/node-actions.md#静态节点查询精简2026-12-03)及[流程](../features/flows.md#分组测试使用真实入口2026-12-03)。本轮没有修改 TSX 页面或组件。

### 类型检查

执行 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`，退出 0。`src/types/compat.d.ts` 原先只给 `AnimatePresenceProps` 添加 `className`，唯一消费者 `ProjectPanel.tsx` 仅传 `mode="wait"`，删除后使用依赖自身类型。

### 定向测试

```powershell
node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodeCapabilities.test.ts src/page/canvaspage/graphDocument.test.ts src/stores/canvasStore.grouping.test.ts src/page/canvaspage/canvasConfigRuntime.test.ts src/stores/canvasStore.contextMenu.test.ts src/lib/flows/groupPersistence.test.ts --maxWorkers=1 --minWorkers=1
```

实际运行 6 文件／145 项，141 项通过、4 项失败。修改或迁移涉及的节点注册、图文档、Store 分组及节点菜单／模板相关 5 文件共 133 项全部通过。测试继续走真实静态能力查询、配置创建和 Store 分组／图序列化；保存集成测试仅隔离 HTTP 回执。

### 既有失败基线核对

将清理前 `HEAD` 导出至独立系统临时目录，复用相同已安装依赖并复制同一 `groupPersistence.test.ts`，复跑仍为 8 项通过、同样 4 项失败：一项旧用例允许组根携带 `groupId`，被现有组根校验拒绝；一项组框宽度期望 1106、实际 1246；两项手动缩放宽度期望 1146、实际 1286。当前与基线的失败名称、位置和数值相同，确认并非本轮清理引入，未修改这些断言或生产布局行为。

当前模板 GET 被本机代理 `127.0.0.1` 拒绝（HTTP 000），只能以已有样例核对，不能声称已与当前接口一致。本轮未运行全量测试、生产构建、浏览器回归或真实后端联调。

### 环境示例与共享模块

`.env.example` 删除无读取方的 `VITE_DEV_ALL_ADMIN` 注释配置，保留请求根路径、转换批量上限及开发绑定地址等真实配置。该删除不影响权限或菜单授权。

`src/shared/aideaon/flow.anchor-bindings.ts` 删除无调用的 `mergePublicFlowAnchorBindings`，保留绑定规范化、键生成去重和图片地址收集。当前由 `runner/nodeReferenceInputs.ts` 直接使用共享实现。已移除无调用的 `utils/semanticBindings.ts`，锚点字段、去重规则及输入边界不变。

## 第二轮函数级冗余清理（2026-12-02）

本轮按只读复查清单清理 16 个业务源码文件（含删除 `chat/museCanvasReferences.ts`）及 1 个对应测试文件：删除旧 tab/lane 会话兼容、未调用的 Schema 构造和缓存、错误关键词分类、素材及项目辅助包装、失效聊天开关和 8 个无调用 Store 动作。当前会话身份校验、节点注册表、实际审核、输入锁、上传离开保护、状态字段和持久化格式保留。实现说明分别同步至[聊天](../features/chat.md#会话兼容分支与引用辅助清理2026-12-02)、[节点动作](../features/node-actions.md#节点-schema-与素材辅助清理2026-12-02)、[执行](../features/runner.md#未调用的错误分类与引用读取清理2026-12-02)、[项目](../features/projects.md#无调用的项目适配清理2026-12-02)、[请求](requests.md)和[状态目录](state-stores.md#无调用动作清理2026-12-02)。

保留 `assignIncrementalPositions`、三个布局处理器、公共上传组件／Hook、配置草稿、没有断言的导入测试及此前暂缓参数；不扩展清理共享模块、依赖或产物。清理前源码快照与当前 `src/public/scripts` 逐文件比较：只有上述 17 个文件变化，另外 679 个文件字节一致。203 个保留函数／方法文本一致；保留函数中只有会话解析删除旧分支、Schema 构造函数删除专用缓存初始化。两处修改均维护中文职责注释，本轮没有 TSX 页面或组件改动。

### 类型与定向回归

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。增加 `--noUnusedLocals --noUnusedParameters --pretty false` 后仍为原有 7 项诊断：测试中的 `url/asset/entity`、`PromptSection` 的 `mentionFilter/maxRows`、`remoteRunner` 的 `set` 以及 `endRunToken` 的 `id`；没有新增诊断，也未清理这些保留项。

以下命令实际运行 18 文件／229 项，227 项通过、2 项失败，退出码为 1：

```powershell
node node_modules/vitest/vitest.mjs run src/api/client.test.ts src/api/acCanvas.test.ts src/lib/projects/projectService.test.ts src/stores/canvasStore.grouping.test.ts src/stores/canvasStore.contextMenu.test.ts src/stores/runtimeCleanup.test.ts src/page/canvaspage/nodeCapabilities.test.ts src/page/canvaspage/canvasConfigRuntime.test.ts src/page/canvaspage/canvasPlacement.test.ts src/page/canvaspage/runner/dag.test.ts src/page/canvaspage/runner/generationError.test.ts src/page/canvaspage/runner/canvasMaterialAudit.test.ts src/page/canvaspage/chat/chatAuditMaterials.test.ts src/page/canvaspage/chat/chatAuditRegistration.test.ts src/page/canvaspage/chat/museCanvasReferences.test.ts src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/chatDoneSubmission.test.tsx src/page/canvaspage/chat/useChatNavigationGuard.test.tsx --maxWorkers=1 --minWorkers=1
```

失败分别为 `acCanvas.test.ts:31` 仍期待运行态 `data.viewport`、`projectService.test.ts:36` 仍期待 `currentFlow.updatedAt: null`；现有图适配器和 UI 创建初始化均不返回这些字段。使用清理前源码快照和同一安装依赖重跑这两个文件，仍为 5 项通过、同样 2 项失败，确认不是本次清理新增，未修改它们的断言或业务逻辑。另在内存中对清理前后会话解析执行 7 项断言，覆盖有效身份、缺会话、跨项目、跨画布、缺项目、缺画布与空白会话 ID，全部通过。

### 构建与生产预览

`vite build --mode production --outDir <本轮系统临时目录>/build` 通过，仍有大于 500 kB 的分包提示。使用独占端口 8946 预览该产物，运行 `canvas-toolbar-smoke.mjs --manual-regenerate` 通过，覆盖画布模块初始化、复制、提示词回填、自动保存与刷新零生成、编辑草稿及手动单次发送；接口隔离，产物和截图均写入本轮系统临时目录，结束后已关闭本轮预览服务。测试、构建和浏览器通过权限流程启动已安装的本地子进程。

本次节点模板 GET 仍被本机代理 `127.0.0.1` 拒绝（HTTP 000），未取得当前响应；核对依据为 `src/api/canvasConfig.ts`、[已有模板说明](../features/canvas-config.md#画布节点结构核对依据)及现有配置、节点能力、分组和落图回归样例。本轮未改 text/image/video/audio/entity/group 的字段、类型、结果或运行态与保存适配，不宣称已与当前接口一致。未运行全量测试、动态媒体编辑器专项或真实后端联调；隔离预览不替代线上验收。

## 函数级冗余清理（2026-12-02）

本轮按已确认的审计范围删除零调用函数、专用辅助声明及无法触发的项目加载分支；不扩展到其他闲置导出。功能归属见[项目加载](../features/projects.md#项目加载冗余分支清理2026-12-02)、[拼图与执行](../features/runner.md#旧拼图执行入口清理2026-12-02)、[聊天辅助](../features/chat.md#无调用辅助代码清理2026-12-02)、[模型标识](../features/models.md#模型标识闲置包装清理2026-12-02)、[节点辅助与图动作](../features/node-actions.md#无调用辅助与图动作清理2026-12-02)和[shadcn 工具入口](../less-styles.md#shadcn-工具入口精简2026-12-02)。

暂缓的 `assignIncrementalPositions`、布局模块、公共上传组件及配置草稿保持不变；`canvasMediaImport.test.ts` 中没有断言的用例及其他保留参数均未修改。既有 `chatDoneSubmission.test.tsx` 只移除一个无用常量，该测试受原 Git 忽略规则约束。保留用户已有未跟踪的模型参数核查清单、配置、依赖和历史产物；生产构建使用系统临时目录。

节点协议依据为 `src/api/canvasConfig.ts` 与[已有模板说明](../features/canvas-config.md#画布节点结构核对依据)。本轮模板 GET 被本机代理拒绝，HTTP 000，未取得当前响应；按已有类型和样例核对本次不改 text/image/video/audio/entity/group 的 nodeType、kind、source、groupId、position、size、status、connections、inputs、content、结果及持久化适配，不声称与当前在线接口一致。

修改范围为 17 个业务源码文件（其中删除 `skipProjectFlowLoad.ts`）和 1 个既有本地测试，代码合计净减少 582 行，另同步本节及 6 份对应功能／样式说明。与清理前系统临时备份逐文件对照，其他源码字节保持一致；修改文件中保留的 103 个顶层声明正文一致，仅 `CanvasApp` 删除恒假分支、`nodeMaterial` 删除无消费者读取。两处函数原中文职责注释仍准确，失效的文件头和被删除函数注释一并维护；未新增源码文件。TSX 检查未发现本次需新增拆分的界面职责。

验证结果：普通 `tsc --noEmit -p tsconfig.json` 通过；加强 `--noUnusedLocals --noUnusedParameters` 检查从 10 条降至 7 条，退出 1，剩余为保留的 `client.test.ts` 参数、无断言测试的两个局部变量、`PromptSection` 两个参数、`remoteRunner` 的 `set` 和 `canvasStore` 的 `id`，没有关闭或抑制检查。

13 个定向 Vitest 文件共 183 项，181 项通过、2 项失败。文件为 `chat.muse.test.ts`、`useModelOptions.test.tsx`、`projectService.test.ts`、`graphDocument.test.ts`、`function/api.test.ts`、`function/actions.test.ts`、`chatUserMaterials.test.tsx`、`chatDoneSubmission.test.tsx`、`museRefs.test.ts`、`chatMentionMaterials.test.ts`、`dag.test.ts`、`useChatSend.acceptance.test.tsx`、`useChatReferences.test.tsx`。`chat.muse.test.ts:109` 预期两次事件回调但实际为零；`projectService.test.ts:36` 仍期望已移除的 `currentFlow.updatedAt: null`。使用清理前完整源码及相同依赖在系统临时目录复验，两个文件仍为 9 项通过、相同 2 项失败；本轮未修改它们的代码、夹具或断言。

production 构建通过，保留大于 500 kB 的分包提示。独占预览端口 8944 运行 `canvas-toolbar-smoke.mjs --manual-regenerate` 通过，覆盖画布加载、复制、提示词回填、自动保存刷新、草稿编辑和手动单次发送；另用 Edge 加载产物中的 `mosaicRunner` 动态模块，以两张本地图片绘制出 512×512 拼图，无失败图片或页面异常。首次模块检查缺少测试身份而被登录导航中断，复用现有鉴权夹具后通过。

`project-default-session-smoke.mjs:101` 未通过：指定 `canvas-second` 后，旧断言期望 URL 改为 `canvas-first`，实际仍为 `canvas-second`。在清理前源码的独占开发服务（8945）复验，同一断言失败；首次开发冷启动导航超时，依赖预热后得到上述业务断言结果。对照环境为开发服务，未另构建清理前生产包，因此不将该脚本或其后续场景报告为通过。两项浏览器脚本和拼图检查均使用本地隔离数据，不代表真实后端验收；未运行全量单测、完整浏览器套件或动态媒体编辑器专项。预览和对照服务已关闭。

删除符号的源码／脚本引用、暂缓项和无断言测试的未修改状态、7 份说明的 UTF-8 与新增本地链接，以及 `git diff --check` 均已核查。测试、构建和浏览器验证使用已安装依赖及所需子进程权限，没有新增依赖或修改已有验证脚本。

## 闲置源码文件清理（2026-12-02）

本次删除 17 个经应用入口、静态／动态导入、动作注册及本地测试引用核查的闲置源码文件，共 515 行：4 个通用 UI 组件、5 个节点参数处理模块及其专用视频规格工具、5 个富文本辅助模块、2 个画布工具。具体范围与保留入口见[样式说明](../less-styles.md#未接入的-ui-组件清理2026-12-02)、[节点按钮](../features/node-actions.md#闲置处理模块清理2026-12-02)和[画布工具](../features/canvas.md#闲置画布工具清理2026-12-02)。

仅整文件删除，无新增或修改函数，不需要给保留源码追加注释或调整组件结构。布局处理模块、公共上传组件及 Hook、配置样例、测试、依赖、用户已有文档和历史产物均保留。验证采用已安装工具，生产构建使用系统临时目录，避免覆盖现有 `dist/`。

验证结果：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。8 个定向 Vitest 文件共 151 项，150 项通过；`CanvasTryActions.test.tsx:121` 的 Entity 场景查找 `button:disabled` 返回 null，随后调用 `.click()` 失败。将当前源码复制到系统临时目录、从 HEAD 恢复本次删除的 17 个文件，并复用相同依赖后，该文件仍为 14 项通过、同一项失败，确认属于清理前已有问题；本次不改动其夹具、断言或业务代码。定向范围为动作注册、模型控件、Try、视频模式、富文本文档、富文本 Skill 交互、节点放置及图文档。

production 构建通过，保留大于 500 kB 的分包提示。临时产物在独占端口 8943 运行现有 `canvas-toolbar-smoke.mjs --manual-regenerate` 通过，覆盖画布模块加载、复制节点、提示词回填、自动保存与刷新零生成、草稿编辑及手动单次发送；业务请求使用隔离夹具，脚本工作目录也设为系统临时目录，未覆盖仓库历史产物，结束后关闭本轮预览服务。未运行全量单测、完整浏览器套件、动态媒体编辑器专项或真实后端联调。

首次 Vitest 启动被沙箱禁止 esbuild 子进程（`spawn EPERM`）；按权限流程重跑后取得上述结果。临时对照首轮因 Windows 短路径与真实路径不一致未加载用例，改用完整路径后完成对照。节点模板 GET 为 HTTP 000，核对边界见节点按钮说明。删除范围、剩余引用、4 份说明的 UTF-8／本地链接和 `git diff --check` 均已核查；保留原有未跟踪的模型参数核查清单。

## Tabler 接口图标按需加载

`src/components/TablerIcon.tsx` 直接使用已安装 `@tabler/icons-react@3.46.0/dist/esm/dynamic-imports.mjs` 的官方名称与加载器，组件只触发当前名称的动态导入。成功结果和进行中请求按名称缓存，失败结束本次请求并允许后续挂载再次调用加载器。没有新增依赖、手写图标映射、业务白名单或外部 CDN；所有可能被接口选中的官方图标仍需随构建发布，但浏览器只下载本次使用的模块和共享依赖。原有界面固定图标继续正常静态导入，不为它们新增请求逻辑。

当前包内加载表引用不存在的 `./icons/*.ts`，实际发布文件为 `.mjs`。`vite.config.ts` 的 `tabler-dynamic-imports` 转换仅匹配此文件（含开发服务追加版本查询参数的 URL），将官方动态导入的后缀修正为 `.mjs`；不改变键、范围或导入方式，不编辑依赖文件。该入口从 `optimizeDeps` 排除，让开发服务先执行修正；`ssr.noExternal` 确保 Vitest／SSR 也使用同一转换。`src/types/tabler-dynamic-imports.d.ts` 仅补充官方入口缺少的类型声明。以后升级到官方已修正的版本时，可核对并删除这处兼容配置。开发模式仍由 Vite 分析官方加载表的路径元数据，不意味着浏览器下载全部图标模块。

`useTablerIcon` 只在挂载和名称变化时加载，不在 render 中发请求；名称切换按当前名称读缓存，并在 effect 清理后忽略旧请求通知。`GraphActionToolbar` 将单项展示抽为同文件 `GraphToolbarItem`，从而让每个动作独立订阅图标；等待／失败时保留文字，加载完成保持按钮和弹层身份。字段协议及未核对在线节点模板的限制见[画布配置](../features/canvas-config.md#接口图标统一使用-tabler-名称)。

### 产物与验证

同一工作区的 Vite 生产构建报告对比（十进制 kB）：

| 指标 | 前轮整库命名空间 | 本轮单图标加载 |
| --- | --- | --- |
| 主入口 JS | 5,654.58 kB | 2,357.48 kB，减少约 58.3% |
| 主入口 gzip | 1,162.59 kB | 720.02 kB，减少约 38.1% |

最终主入口文件实测为 2,373,497 字节（gzip 720,018 字节；Vite 未压缩报告按文本长度计量）。产物包含 6,132 个 `Icon*.js` 小分包，最大 5,464 字节，不是另一个全量图标异步大包；原本静态使用的固定图标仍由对应应用模块提供。部署需保留全部按需资源，浏览器不会预先下载全部图标。主包与 CanvasApp 仍超过 500 kB，构建保留相关提示。

`npm run typecheck` 和最终 `npm run build` 通过。`TablerIcon.test.tsx`、`CanvasTryActions.test.tsx`、`mediaToolbar.test.tsx`、`canvasConfigRuntime.test.ts` 四文件共 93 项通过，覆盖官方名称、数字名称与实心图标、未知名称不请求、同名合并、缓存、迟到结果隔离、失败后重新挂载调用加载器，以及工具栏加载前文字、加载后 DOM 与焦点保持。测试使用现有依赖，没有修改锁文件。

前轮浏览器入口为本地忽略文件 `tmp/tabler-icons.browser.test.ts`，通过 `TABLER_ICON_BASE` 选择独占开发服务，省略时使用独占生产预览。场景覆盖 Reel/Image × 网格/列表、390px、图片封面优先和失败、菜单仍按 URL 展示，以及画布名称／空态／Try／顶部按钮；人工中断 `air-balloon` 模块下载后，按钮仍展示“查看提示词”且能点击。网络记录保存在 `artifacts/tabler-icons/production-requests.json` 与 `development-requests.json`：会话场景均只新增 `scooter`、`star-filled`、`antenna`、`notes` 四个图标请求，各一次，切换页签或视图不重复请求，未用到的 `acorn` 不请求。已检查两张截图。测试与截图使用隔离接口，不代表真实业务接口验收；线上节点模板请求仍因本机代理不可达未核对。开发验证最初发生导航超时；补齐加载表带版本查询参数的匹配并完成依赖预构建后复验通过，不将已预构建的页面检查等同于所有机器的冷启动性能。

Image/Reel 会话的 `icon` 已根据用户确认恢复为图片链接，直接使用 `cover_url || icon`；不适用上述 Tabler 名称协议。前轮会话夹具与四个图标请求记录仅描述当时实现，不能证明真实会话接口正确；本地浏览器用例已改为验证 SVG 链接，当前行为及本次验证见[会话图标与封面](../features/projects.md#image--reel-会话图标与封面)。其他图标按需加载与菜单未改动。

## 输入框引用标签无 X 检查

输入标签等距留白由 `chat-reference-audit.browser.test.ts` 在 900／390／320px 检查：外框、缩略图和图片圆角均为 4px，图片上下左侧内留白与右侧图文间隔均为 1px，审核图标距外框右侧 2px（含边框）。`mediaToolbar.test.tsx` 覆盖节点正文的已注册图片、Entity 多视图审核状态变更、换图及目标节点缓存隔离，并断言审核更新不调用正文回写。

节点素材卡片序号与输入框标签分开：`mediaToolbar.test.tsx` 检查 Entity 和普通卡片按列表顺序从 1 编号，以及列表增删后的连续编号；`chat-material-layout.browser.test.ts`、`reference-preview.browser.test.ts` 的独立卡片夹具显式传入 `ordinal={1}`。输入框 @ 标签仍不增加序号。

输入框 @ 标签取消 X 后，`scripts/chat-reference-editor.browser.test.ts` 改用 Backspace 删除第二个引用，`scripts/chat-reference-audit.browser.test.ts` 改用 Delete 删除第一个引用，并核对撤销恢复完整正文与引用；审核布局检查以最右审核图标为准，不再定位删除按钮。两者都断言标签内没有按钮；前者保留素材条删除、编号及请求引用检查，后者保留桌面／窄屏尺寸、审核状态与预览检查。运行 `node node_modules/vitest/vitest.mjs run scripts/chat-reference-audit.browser.test.ts scripts/chat-reference-editor.browser.test.ts --maxWorkers=1 --minWorkers=1`，串行避免共享 Vite 依赖预构建相互影响。

`canvas-toolbar-smoke.mjs --references` 同步改用原生 Delete 检查节点正文引用删除，仍需按原脚本要求先启动独占生产预览；本轮未运行该完整画布脚本，脚本语法检查不代表专项通过。行为、协议边界和实际验证见[共用行内标签](../features/chat.md#输入框--与引用素材同步审核显示)。

本轮两个浏览器文件分别运行通过；旧编号断言同步为现有的无空格后缀，候选按原名／完整 title 定位，画布素材夹具提供可引用的 HTTP 地址。类型检查、35 项定向组件测试、`node --check scripts/canvas-toolbar-smoke.mjs` 和 `git diff --check` 通过。

## 模型弹窗外观检查

运行 `node node_modules/vitest/vitest.mjs run scripts/model-menu-appearance.browser.test.ts`。该本地脚本使用 Edge 和独占 Vite 服务，在内存验证页分别挂载首页、AI 会话的 `ChatComposerToolbar` 和节点的 `CanvasNodeModelControls`。验证服务关闭文件监听，避免无关热重载打断操作。脚本拦截业务网络，模拟同源、跨域 SVG 及 403 响应，通过截图像素和计算样式核对节点模型、模式、配置入口仅在各自展开时变紫，关闭后恢复，首页和 AI 会话保留入口原色。脚本检查 `highlights` 在默认、悬停、键盘高亮、选中和禁用状态下的字号，并核对名称与说明的字号、行高和两行顶部间距。另检查列表选中色、图标加载失败及恢复、亮点与空值、悬停位移、键盘高亮、焦点恢复、320px 视口及减少动态效果。

图标取样时临时排除弹层投影，避免阴影压暗入口像素。脚本检查节点展开入口与列表选中图标同为 `#7B5BFF`，首页和 AI 会话的入口图标、文案及箭头不使用节点展开色。另核对三处菜单初选、悬停和切换模型后的选中行背景，以及图片失败时备用 SVG 的描边色。系统临时目录的 `muse-model-menu-expanded.png` 和 `muse-model-menu-appearance.png` 保留实际投影，分别用于查看节点工具栏与弹层、菜单内部。结束后关闭本轮浏览器和服务。样式与字段见[共用模型菜单](../features/models.md#模型列表图标亮点与悬停描述)。

模型数据为隔离夹具，不代表完整首页／画布页面或真实接口验收。该 `*.test.ts` 文件受仓库现有 Git 忽略规则约束；本轮 1 项浏览器测试通过，结果与当前样式见[模型弹窗名称与描述](../features/models.md#模型弹窗名称与描述)。

## 剩余未使用项二次核查（2026-11-27）

以首轮留下的 20 条 TypeScript 诊断和 1 条脚本诊断为本轮基线。逐项核对纯计算、Hook 实现、组件调用方和动态注册：6 个闲置 Hook 仅返回 `useCallback`，其状态写入、上传和提示均在未被调用的回调内；删除 TaskNode 调用及无其他源码／测试／动态注册引用的对应模块。清理占位文案的闲置素材统计和画布订阅、生产元数据、拼图候选计算链、图片／视频未消费样式属性、光标镜像重复测量及私有尺寸函数的无用类型参数。功能入口和浏览器属性变化见[画布二次清理](../features/canvas.md#剩余声明二次清理2026-11-27)与[节点回调清理](../features/node-actions.md#未接入的回调模块清理2026-11-27)。

加强 TypeScript 检查剩余 6 条，脚本仍有 1 条，共 7 条明确保留；未用改名、禁用规则或 `void` 掩盖诊断：

| 文件与声明 | 本轮保留原因 |
| --- | --- |
| `src/api/client.test.ts` 的 `url` | 参数化表列出不同地址，但请求正文硬编码同一地址；属于用例覆盖意图与实现不符。直接删参数会掩盖覆盖缺口，改用参数又会扩大实际测试范围，本轮不改断言或请求行为。 |
| `PromptSection.tsx` 的 `mentionFilter` | 仍是父组件传递的输入状态，并与 `setMentionFilter` 配对；当前组件只用 setter。是否应消费过滤词或缩减对外属性需结合联想交互确认，本轮保留属性契约。 |
| `PromptSection.tsx` 的 `maxRows` | 当前编辑器未应用该上限；无法从未读取判断是废弃能力还是待修的高度约束，保留属性及调用方配置。 |
| `runner/remoteRunner.ts` 的 `set` | 导出执行器由 DAG 以 `(id, get, set)` 调用，涉及调度器调用契约；不在纯清理中修改执行器接口。 |
| `runner/mosaicRunner.ts` 的 `set` | 导出执行入口沿用相同执行器约定；没有证明整个入口可退役，保留签名及模块内仍使用的拼图构建能力。 |
| `stores/canvasStore.ts` 的 `endRunToken(id)` | 远程执行器在终态／清理中调用的公开 action。当前实现是空状态更新，是否缺少令牌收尾属于生命周期问题，不以删除形参代替判断。 |
| `scripts/canvas-toolbar-smoke.mjs` 的 `styles` | `await locator.evaluate` 同时有定位等待、页面求值和失败行为，当前结果又未用于断言；直接删整行会改变测试步骤，补断言属于另一项测试修复，本轮保留。 |

系统提示词缺省回填 Effect、锚点草稿同步 Effect 和拼图异步预览仍保留：前者实际写节点，后两者更新状态／引用，拼图还可能加载资源及剔除失败图片。仅无消费者的读取绑定省略，状态初始化及这些副作用的相对顺序不变。其他跨文件导出候选未证明完整运行可达性与入口契约，不因局部零引用直接删除。

当前模板 GET 再次因代理连接失败返回 HTTP 000，仍依据 `src/api/canvasConfig.ts` 和已有模板样例核对；本轮未修改六类节点协议、结果字段和持久化格式。

本轮普通 TypeScript 检查退出 0；加强未使用检查退出 1，仅报告上表 6 条 TypeScript 保留项，比首轮结束减少 14 条。11 个定向 Vitest 文件、173 项全部通过，文件为 `ImageContent.test.tsx`、`VideoContent.test.tsx`、`mediaToolbar.test.tsx`、`nodePromptReferenceHistory.test.tsx`、`graphDocument.test.ts`、`canvasGenerationState.test.ts`、`nodeCapabilities.test.ts`、`canvasGeneration.test.ts`、`Canvas.insert.test.tsx`、`run.skill.test.ts`、`local-events.test.ts`。覆盖图片缩略图／候选、视频悬停与停止、节点操作区、引用历史、尺寸与图往返、素材计数、生成／Skill 分发及插入。未运行全量单测，首轮 `flows.test.ts` 的存量失败未在本轮修改或重新判为通过。

production 构建退出 0，保留既有大分包提示。独占预览端口 8937 上运行现有 `canvas-toolbar-smoke.mjs --manual-regenerate`，分别设置 `--regenerate-kind=text`、`image`、`video`，三次均通过：文本覆盖编辑后手动单次发送，图片／视频覆盖副本自动保存与刷新、原结果保留且生成／审核／查询请求均为 0。浏览器使用 Edge 和隔离 API；完成后关闭本轮预览服务。未执行真实后端、全量浏览器或动态媒体编辑器专项。

文档 UTF-8、本地链接、删除模块的源码／脚本引用检查及 `git diff --check` 通过。本轮在首轮改动上继续修改 5 个业务文件、删除 6 个无调用模块，更新 2 个既有本地测试及 3 份说明；两个测试仍按仓库原有忽略规则保留在本地，不强制加入 Git。

## 安全清理未使用声明（2026-11-27）

本轮仅清理已核对引用与初始化行为的未使用导入、常量、私有函数、纯派生展示值及局部绑定；保留公开导出、组件业务参数、执行器契约，以及尚未确认的计算链和自定义 Hook。异步反推／拼图状态仅省略未读取的解构值，仍执行原状态 Hook 和 setter，不删除副作用。`scripts/canvas-toolbar-smoke.mjs` 的 `styles` 涉及浏览器调用，`client.test.ts` 的 `url` 涉及参数化用例覆盖意图，均保留等待独立核查。

13 个 TSX 测试仅删除未使用的 React 默认导入，实际使用的 `act` 等命名导入和断言保持原样；`canvasMediaImport.test.ts` 与 `nodeCapabilities.test.ts` 清理闲置导入。测试沿用既有文件，其中被 `.gitignore` 忽略的本地测试不强制加入版本控制。没有新增依赖、修改 tsconfig 检查强度或抑制未使用诊断。

基线使用 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters --pretty false` 得到 89 条未使用诊断，清理后剩余 20 条（减少 69 条），另保留脚本的 1 条。加强检查退出 1 是上述保留项的实际结果；普通 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0，不关闭检查或将保留项标为通过。

定向 Vitest 检查 22 个文件、286 项：285 项通过，`src/api/flows.test.ts:40` 的删除回执用例失败，错误为“画布保存回执身份无效”。通过内存 Vite 插件只读加载 `git show HEAD:src/api/flows.ts` 后，同一文件仍为 2 项通过、1 项失败；该模块修改前后的 TypeScript 转译 JavaScript 也完全相同，确认是存量用例与现行回执校验不符。本轮未改变其业务逻辑、测试夹具或断言。其余覆盖节点操作条、节点端口、插入、打组、生成、素材准备、聊天控制器、首页输入、Entity 及 Skill 列表。首次 Vitest 因 esbuild 子进程被沙箱拒绝启动，按权限流程重跑后得到上述真实结果。

`node node_modules/vite/bin/vite.js build --mode production` 通过，保留既有大于 500 kB 的分包提示。在独占预览 `127.0.0.1:8937` 设置 `WEB_BASE=http://127.0.0.1:8937/muse`，执行 `node scripts/canvas-toolbar-smoke.mjs --manual-regenerate` 通过，核对生产画布加载、副本提示词回填、自动保存和刷新零生成、修改草稿后手动单次发送及结果回写。业务 API 全部使用隔离夹具，验证后关闭本轮预览服务。此次没有运行完整浏览器套件、全部单测或动态媒体编辑器专项。

节点模板 GET 因代理连接失败返回 HTTP 000，未核对当前响应；依据现有类型和模板样例确认本轮不修改节点字段、类型、适配及保存格式，不宣称真实后端联调通过。7 份同步说明的 UTF-8、本地链接及 `git diff --check` 均通过。共修改 16 个业务源码文件及 15 个既有测试文件；其中 14 个测试仍按原规则被 Git 忽略，仅在本地工作区生效。

## 空文本上游操作区验证

操作区可见时的正文双击限制使用同一 `--text-upstream` 入口：自动打开后及从未选中状态连续双击均不能进入编辑，提示词和面板仍保留；生成成功后无需刷新即可再次双击编辑。`--text-try` 的手动打开场景也同步调整为拦截断言，不新增提示文案或其他编辑入口限制。当前运行结果见[文本 Try 与正文编辑互斥](../features/node-actions.md#文本-try-与正文编辑互斥)。

2026-11-25 双击限制验证使用独立产物 `artifacts/text-doubleclick-build` 和独占预览端口 8918；类型检查、19 项定向单测、生产构建、`--text-upstream`、脚本语法与本轮差异检查通过。执行后关闭本轮预览，保留工作区其他任务修改；旧 `--text-try` 仅同步断言，未重复运行已知前置阻断。

直接入线修正版验证（2026-11-25）：使用 `npm run build -- --outDir artifacts/text-incoming-build`，以 `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8917 --strictPort --outDir artifacts/text-incoming-build` 启动独占预览；设置 `WEB_BASE=http://127.0.0.1:8917/muse` 后运行 `--text-upstream` 通过，覆盖五类空来源、上游任务状态与原有断线／编辑／生成流程。类型检查、Try 和富文本 19 项单测通过；保留工作区其他修改，独立产物目录避免覆盖默认 `dist/`。

生产构建并启动独占预览后，设置 `WEB_BASE` 指向该服务，运行 `node scripts/canvas-toolbar-smoke.mjs --text-upstream`。复用已有配置、画布保存与鉴权夹具，逐一检查 text/image/video/audio/entity 无结果时直接入线触发、上游排队／运行／失败、文本上游随后写入正文、清空后保留、选中及正文编辑切换、断线撤销重做、当前挂载期间草稿保留和刷新后空态恢复／文本草稿清空，且这些操作不自动生成；随后显式发送并模拟失败重试、成功回写及刷新正文，验证上游仍在也不会重开已完成的面板。截图为 `artifacts/canvas-action-bar/text-upstream.png`。2026-11-25 首版该专项在独占生产预览通过；直接入线即打开的修正版结果见下方功能说明；原 `--text-try` 被文本流程前的旧 Entity 输入端口可见性断言阻断。所有业务请求隔离，实现边界、模板接口核对限制及完整结果见[空文本操作区](../features/node-actions.md#空文本节点由上游自动打开操作区)。

## 会话 loading 素材操作验证

`node node_modules/vitest/vitest.mjs run scripts/chat-loading-materials.browser.test.ts` 启动独占 `127.0.0.1:8897` Vite 服务和无头 Edge，挂载真实聊天组件／控制器，隔离恢复和上传网络。检查运行中及切换期间隐藏素材移除和清空按钮、运行中保留预览与上传入口、正文只读和停止按钮可用，解锁后再验证移除、清空、取消上传及迟到回执；结束关闭本轮服务与浏览器，锁定悬停和解锁窄屏截图分别保存到 `artifacts/chat-loading-materials/locked-hover.png` 和 `artifacts/chat-loading-materials/loading-390.png`。脚本遵循 `*.test.ts` 命名并被现有规则忽略，不强制加入 Git。当前请求快照隔离由对应发送及审核单测覆盖，命令、结果和真实接口限制见[聊天说明](../features/chat.md#loading-期间素材增删)。

## 会话素材卡浏览器检查

消息素材统一后，`scripts/chat-material-layout.browser.test.ts` 区分气泡上方卡片与正文行内标签：上方图片／视频／音频／文本为 38px 方卡、Entity 为 38px 高横向卡，正文仍为 100px 标签及 24px 缩略图。混合素材覆盖缺失缩略图、视频封面及无封面、审核通过与未审核；1280／390／320px 下检查卡片尺寸、8px 间距、右对齐及窄屏实际换行，并回归只读消息无删除或清空入口、主图预览和正文 E 标记。下方“历史消息 100px 标签”是此前版本的验证记录，当前以上述范围为准。

2026-11-25 本轮脚本 1 项通过，另有素材消息 8 项及类型检查通过。浏览器对齐检查测量实际右边界，不依赖 `flex-end`／`flow-end` 序列化差异；正文检查读取节点文本并排除装饰 E，避免 `innerText` 按 flex 布局生成换行造成误报。首次冷启动超时和两处断言修正后的最终结果、接口限制见[聊天验证说明](../features/chat.md#输入区素材卡与消息标签)。

节点样式对齐回归还测量上游参考卡断线按钮的 8px 图标、60% 背景透明度、无常态边框与阴影，以及审核 SVG 与缩略图右下边界重合。三个视口均检查节点区域没有「清空所有引用」按钮，仍执行原主体详情和单项断线交互。

清空入口回归：脚本复用真实 `ClearChatReferencesButton` 与素材条尾部插槽，在三种视口和展开／紧凑态验证唯一末尾入口、hover 提示、锁定、清空隐藏、仅 Entity 时仍可清空及节点／消息隔离；同时测量单项移除图标为 10px、背景透明度 60%、无边框，以及审核 SVG 贴缩略图右下角。浏览器使用 `reducedMotion: 'reduce'` 后测量图形位置，旋转 SVG 的包围盒不作为静态布局依据。该浏览器测试及 `useHomeChatComposer.test.tsx`、`useChatReferences.test.tsx` 共 36 项通过；两项 Hook 新回归直接验证实际清空回调与迟到结果隔离，页面样例不请求真实业务接口。

横竖图回归使用 120×360 与 360×120 SVG，除容器尺寸外，还测量 Entity 图片本身的宽高及四边位置。修复前竖图实际高度 96px，断言失败；修复后各视口下图片均为 32×32px 且完全处于缩略图容器内，原预览、审核详情及删除检查仍通过。此测试继续使用既有本地文件，不新增测试框架或业务接口请求。

运行 `node node_modules/vitest/vitest.mjs run scripts/chat-material-layout.browser.test.ts`。脚本自行启动本机 8899 端口 Vite 和隔离 Edge，挂载真实素材条、Entity 条、紧凑／展开输入区、消息列表及节点参考卡；以本机 SVG 和展示样例替代业务素材，结束后关闭浏览器与服务。端口须空闲，首次依赖预编译可能导致导航超时；测试文件遵循现有 `*.test.ts` 忽略规则，未强制纳入 Git。

2026-11-25 更新覆盖输入区 38px 方卡、Entity 32px 缩略图及审核标记右下角定位，1280／390／320px 下移除按钮命中、不遮挡审核图标、锁定、预览、主体详情、移除及节点断线；历史消息仍验证 100px 标签与原 E 标记。首次冷启动超时后重跑通过，最终占位图标调整后再次通过。截图输出到 `artifacts/chat-material-layout/`，已查看 390px 与最终 320px 展开态；不证明真实上传、转换、审核或节点模板接口可用。功能范围及协议核对限制见[会话素材卡](../features/chat.md#输入区素材卡与消息标签)。

## 精确落线浏览器检查

生产构建并启动独占预览后，设置 `WEB_BASE` 指向该服务，运行 `node scripts/canvas-toolbar-smoke.mjs --connection-drop`。默认目标为视频，可追加 `--connection-target=text|image|video|audio|entity` 中的一个实际值，分别检查五种节点。脚本使用现有登录、配置、节点模板与保存夹具，所有业务请求均隔离，不调用真实生成。

2026-11-25 在 `http://127.0.0.1:8907/muse` 的生产预览上，五种目标分别通过真实 Edge 鼠标检查：加号／正文命中、输入端反向拖线、撤销、缩放后连接；端口外 2px、卡片外 2px、先进入卡片再移出、连线经过卡片而终点在空白处均不建边，并保留插入菜单。图片与视频额外验证下方 Portal 参数面板不能作为目标。截图保存在 `artifacts/canvas-action-bar/connection-drop-<kind>.png`。

当前 `--connection-drop` 专项在每次松手弹出新建菜单后检查没有“关闭新建节点”按钮，再根据 `document.elementFromPoint` 找到未被覆盖的画布底面，使用鼠标点击并确认菜单消失。画布已解绑 Ctrl+Z，成功连线后脚本选中来源并按 `Alt + ]` 断开下游，确认连线数归零后再执行下一组拖线。`CanvasPaneContextMenu.browser.test.ts` 对空白处双击与右键菜单检查关闭按钮缺失及外部点击收起。

单测命令为 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/Canvas.insert.test.tsx src/page/canvaspage/utils/connectionDropTarget.test.ts src/page/canvaspage/canvasConnections.test.ts`，3 文件 42 项通过。`npm run typecheck`、production 构建、脚本语法和相关差异空白检查通过；构建仍有既有大分包提示，单测仍有 Zustand 弃用提示。首次运行因沙箱阻止 esbuild 子进程而失败，获准启动后执行通过；浏览器步骤曾修正菜单关闭方式与 Portal 定位，生产目录被其他构建刷新时曾加载失败，服务恢复后五类专项全部通过。

本次不执行全量单测，也不把模拟接口回归视为线上联调。当前节点模板接口被本机代理拒绝，字段依据及实现范围见[拖线精确命中](../features/canvas.md#拖线精确命中)。本地 `.test.ts/.test.tsx` 按既有规则被 Git 忽略，未强制跟踪；复跑入口 `canvas-toolbar-smoke.mjs` 为已有受跟踪脚本，本次追加专项并保留其他工作区修改。

## 首页与 AI 会话审核图标浏览器检查

首页 Agent 专项使用 `scripts/home-agent-audit.browser.test.ts`。启动独立生产预览后设置 `HOME_BROWSER=1` 和指向预览 `/design` 的 `WEB_BASE`，执行 `node node_modules/vitest/vitest.mjs run scripts/home-agent-audit.browser.test.ts`。选择已登记的 Entity，核对素材条图标和完整节点快照，模拟 Chat 返回 503 后重试原请求，核对两次请求一致且均未调用审核接口。未启用 `HOME_BROWSER` 时跳过。

使用同一预览执行 `node scripts/canvas-toolbar-smoke.mjs --chat-face-audit`。将已登记图片和仅主图通过的 Entity 加入画布会话，选择要求审核的视频模型。核对整体图标与逐图详情，直接发送，检查 Chat 保留原有登记字段且未创建或查询审核批次。`--face-audit` 继续用于独立的节点检查。

本次两项检查均在无界面 Edge 中通过。浏览器拦截业务接口，未发起真实生成。截图分别位于 `artifacts/home-chat/agent-audit-passed.png` 和 `artifacts/canvas-action-bar/chat-face-audit-passed.png`。单测及模板核对范围见[会话引用保存与验证](../features/chat.md#会话引用保存与验证)。

## 空媒体生成浏览器检查

`scripts/canvas-toolbar-smoke.mjs --video-actions` 验证视频顶部编辑和延长按钮：创建下游、引用原视频、模型继承、目标模式展示、保存及刷新回读，并断言没有生成请求、未定义接口或页面异常。使用现有隔离生产预览、可播放 WebM 及接口夹具；截图为 `artifacts/canvas-action-bar/video_edit.png` 和 `video_extension.png`。模型回退、无候选、固定不避让、组内位置和一次撤销重做由 `src/stores/canvasStore.videoDownstream.test.tsx` 验证，真实服务不在此脚本覆盖范围。行为和实际验证结果见[节点按钮](../features/node-actions.md#视频编辑与延长下游卡片)。

`scripts/canvas-toolbar-smoke.mjs --media-failure` 使用视频真实失败回执字段和图片长错误夹具，验证卡片展示 code/message、Try 与生成蒙层退出、无重试按钮、无可见“提交中…”文案、输入保留、失败及刷新后卡片宽高不变、长错误内部滚动且无横向溢出、刷新回读和终态不续查。接口仍全部隔离；该检查不验证真实生成服务是否能产出有效素材。`GenerationErrorContent.test.tsx` 验证展示、缺失字段、文本转义与固定高度，`canvasJobs.test.ts` 验证图片／视频错误对象回写、持久化与恢复。

2026-11-24 失败卡片验证：上述两份单测共 77 项通过；`npm run typecheck`、`npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 及 `git diff --check` 通过，构建保留已有大分包提示。独占生产预览上的 `--media-failure`、`--media-generation`、`--text-try` 均通过，已查看失败截图 `artifacts/canvas-action-bar/media-failure.png`。没有执行全量单测或真实付费生成；当前模板接口返回 401。测试文件遵循仓库现有 `*.test.ts(x)` 忽略规则，已写入工作区并运行，未纳入 Git 跟踪；浏览器回归脚本为已跟踪文件。

参数过滤回归使用 `canvasModelParameters.test.ts` 覆盖图片／视频的模型切换、模式切换、切回恢复、固定 false、数值 0 和空 params；`canvasGeneration.test.ts` 验证所选模式不会合并根层或其他模式参数、无模式图片根层筛选、缺失目录阻止发送及支持的 null/false 原值。`--media-generation` 夹具在图片、视频节点内预置不受支持的 enableAudio，目录不声明 generate_audio，断言实际请求均不含该字段。配置测试同时校正了已不符合现行创建默认值及 Map 字段映射的旧断言，不改变创建行为。

`scripts/canvas-toolbar-smoke.mjs --media-generation` 使用独立空图片、空视频夹具，拦截两个 generate 接口及 jobs/query，检查提交前禁用、run_node 动作与视频模式分离、受支持 null 原值及未声明 enableAudio 省略、成功原节点回写、面板收起及刷新回读。视频使用浏览器录制的短 WebM，所有业务请求隔离，不触发真实付费生成。执行前先生产构建并启动独占预览，再通过 WEB_BASE 指向该服务；文本共用操作区用既有 --text-try 回归。

`canvasMediaGeneration.test.ts` 检查重复槽位原序、Entity 节点身份、真实上游类型、无预览地址的 @ 定位、UTF-16 代理对、请求字段投影、参数原值及已有结果拒绝。canvasGeneration 测试覆盖媒体无失败重放、当前输入的新操作、切换画布和删除期间的迟到回执；canvasJobs 覆盖媒体查询错误停止、非法成功卡片拒绝及原画布恢复。测试沿用 `*.test.ts`，受现有 Git 忽略规则影响，测试通过不代表已纳入版本控制。

## 测试入口与退役模块核对

测试须引用当前存在的实现并满足组件必填参数，不能为旧测试恢复已删除的生产模块或放宽类型检查。`ChatComposerToolbar.test.tsx` 使用无参数的 `ChatSessionHeader`，验证标题区不出现会话加载文案；`useChatReferences.test.tsx` 只挂载当前上传按钮和会话附件条，移除已退役的 `PendingUploadsBar`，继续验证聊天与其他来源上传均计入离页保护，不再断言全局浮层存在。

已删除针对不存在的 `connectImageEditReferences`／`image-edit-references` 的失效本地测试 `image-edit-references.test.ts`。现行图片编辑保存失败保护由 `image-edit-save.test.tsx` 覆盖，`run_image_edit` 的请求透传、节点身份及完整响应回写由 `api.test.ts` 覆盖；这不表示退役的 URL 转连线能力重新启用。

2026-11-23 后续修复验证：原始项目配置下的 `npm run typecheck` 完整通过，未排除测试或修改 tsconfig。执行 `npx vitest run src/page/canvaspage/chat/ChatComposerToolbar.test.tsx src/page/canvaspage/chat/useChatReferences.test.tsx src/page/canvaspage/nodes/function/image-edit-save.test.tsx src/page/canvaspage/nodes/function/api.test.ts`，4 个文件共 29 项通过。本轮只修正测试和说明，未改生产逻辑、重新构建或进行真实接口联调；测试文件继续遵守既有 Git 忽略规则。

## action 加载期间显隐验证

`canvas-toolbar-smoke.mjs --text-try` 暂停模拟 Job 查询回执，在排队阶段检查操作条为零，再释放成功结果确认操作条恢复；同时检查仅填写生成草稿时无 action。`entity-node.browser.test.ts` 增加真实主体在 `queued/running/success` 和空 `entity_id` 之间切换的操作条断言。两者只运行隔离接口，不执行真实生成。

## action／Try ID 迁移的验证入口

动作 ID 使用下划线后，相关 Vitest 夹具和 `canvas-toolbar-smoke.mjs`、`group-node-toolbar-smoke.mjs`、`supplier-removal-smoke.mjs` 及 Entity 浏览器夹具中的接口动作引用同步更新，文件名与图标标识不改。生产构建后可用独立预览运行 `node scripts/canvas-toolbar-smoke.mjs --text-try`，验证文本 Try 的打开／编辑、生成请求 `capabilityKey: text_generate`、Job 查询及结果回写。旧组冒烟脚本仍含退役的 `ui/ports` 夹具，本次只更新动作 ID，不能把它作为现行节点协议验证依据。

`VITE_CANVAS_CONVERT_MAX_IDS` 是 `/asset/v1/nodes/convert` 单次请求的前端构建配置，示例见 `.env.example`。值须为正整数；未设置或无效时前端使用 `30`。它限制 `assetIds.length + entityIds.length` 的总数，由 `src/api/canvasResources.ts` 集中读取、校验并供操作条展示；修改该 Vite 变量需要重新构建部署。当前仓库没有资产服务的动态上限配置接口，因此前端配置必须与后端实际限制保持一致，后端仍应独立拒绝超限请求。该变量不是 `/imagestudio/imgapi/v1/canvas/config` 的响应字段，也不是浏览器持久化字段。

| 配置字段 | 类型／必填 | 默认值 | 作用与约束 |
| --- | --- | --- | --- |
| `VITE_CANVAS_CONVERT_MAX_IDS` | 构建环境字符串，可选；需解析为正整数 | 前端 `30` | 限制单次转换的 `assetIds` 与 `entityIds` 合计数量；无效值回退 30，改值须与后端限制同步并重新构建 |

生产预览启动后，画布连线仍可按[画布连线字段](../features/canvas-config.md#两端-connections-同步)核对。旧 `canvas-toolbar-smoke.mjs --connections` 依赖已移除的 Ctrl+S 本地保存和 `/api/flows` 夹具，本次不作为自动保存验收入口；当前入口见文末“画布卡片包回归入口”。

画布顶栏分列与底栏拆分后，`scripts/canvas-toolbar-smoke.mjs` 分别定位“画布导航”“创作档案操作”“画布操作”和“画布视图操作”，验证 Skill／Entity 弹窗与各自按钮左边缘对齐、按钮归属、透明背景、无边框、14px 图标、创作档案图文按钮的白色背景、三处文字前景色和对话抽屉右上角 12px 圆角与顶部边线及原有缩放／小地图交互；响应式检查覆盖 768／390／320px 顶部左右分列、320px Entity 完整显示及底部两条操作条的边界与避让；桌面还检查 AI 对话抽屉位于导航下方；本地 `CanvasSkillMenu.skills.test.tsx` 的 2 项行为测试覆盖暂选、应用与会话锁，测试文件受 `.gitignore` 忽略。仍使用隔离生产预览与接口夹具，运行前提和其他覆盖范围沿用下文；布局实现见[画布说明](../features/canvas.md)。

`canvas-toolbar-smoke.mjs --references` 的当前参考区断言覆盖正方形缩略卡、右上角断线按钮、悬停原图加载、紧凑的 Entity／素材／输入区间距、`@` 素材菜单、正文引用标签及删除；上传加号仍检查正方形和多文件选择，悬停截图为 `artifacts/canvas-action-bar/references-hover.png`。`--reference-cycle` 在三张素材方卡回读后将操作区收窄到 120px，检查方卡换行、无横向溢出，再恢复宽度继续断线回归，换行截图保存为 `artifacts/canvas-action-bar/references-wrapped.png`。图片夹具补齐所选结果的 `name/httpUrl`，用于验证真实字段的展示和引用，不从节点外层补造素材值；普通节点与 Entity 的卡片差异由 `mediaToolbar.test.tsx` 检查。脚本通过生产预览的隔离接口运行，结果不能代表真实登录态模板与上传服务。
`canvas-toolbar-smoke.mjs --wheel-zoom` 在画布空白与图片节点上发送真实 Ctrl＋滚轮，检查缩放百分比、放大和缩小、变换矩阵对应的鼠标位置锚点；松开 Ctrl 后检查普通滚轮只平移且缩放值不变。脚本复用隔离生产预览，不模拟浏览器缩放算法，也不校验触控板或其他浏览器的手势细节。本次检查通过，画布业务源码不需新增滚轮处理。
菜单与已选标签分别截图到 `artifacts/canvas-action-bar/references-menu.png` 和 `references-chip.png`，用于核对两种视觉状态。
节点素材悬停卡继续使用 `--references` 检查：白色 `bg-popover` 圆角卡片、原图加载、无底部文件名，截图仍为 `references-hover.png`；展示组件复用会话的 `ChatReferencePreview`。`--video-hover` 用浏览器画布录制短 WebM，在隔离接口返回后先核对视频节点主画面悬停实际播放、静音循环及移开后卸载，再核对上游视频方卡相同行为，参考卡截图为 `references-video-hover.png`。`--text-hover` 给视频节点增加文本入线，检查文本卡在画布缩放后仍为正方形，悬浮正文保留换行和内部滚动、使用与会话预览一致的主题颜色且不显示箭头。`--drag-hotspots` 继续验证视频主画面及其他节点内容区可拖动。上述夹具不验证真实视频服务或编码格式兼容性。
`--entity-reference` 夹具把已有 Entity 主体直连空视频节点，检查操作区参考卡与 `@` 候选都显示主图缩略图、主体名称和「Entity」标识；截图分别为 `references-entity-card.png` 和 `references-entity.png`。两个专项不调用真实业务服务。
文本和音频提示词的烟测定位改为 `节点提示词` 富文本输入区，并按可见正文断言回读；旧 `textarea` 选择器不再适用。
此前 `--references` 和 `--reference-cycle` 均通过；当时 `--text-try` 在文本 Try 按钮禁用处停止。2026-11-22 接通入口后，`--text-try` 已通过：增加 Try 展示期间双击拦截、手写入口进入编辑、退出空编辑恢复 Try，以及打开入口不发送生成或查询请求的检查。配置夹具补齐 `write_content`，后续正文分离改动将断言更新为输入生成提示词不显示在节点、生成成功显示所选结果，并检查刷新及编辑生成正文后的保存回读；查询响应的 `content.results` 同时通过保存回执中的节点检查完整回写。脚本使用生产预览和隔离接口，不代表真实服务联调。此前菜单与标签截图已经人工查看。

当前 Chat 以本文末尾“Chat 单会话与窗口输入简化”及对应功能文档为准；此前各阶段的多标签、草稿持久化及相关测试是历史记录，已按最新需求撤下，不代表当前能力或待办。2026-11-12 已删除 `dev:mock`、`build:mock` 与浏览器内置模拟后端；下文历史记录中的这些命令和示例数据不再是可运行的验证入口。

AI 对话标题栏样式检查由 `scripts/canvas-toolbar-smoke.mjs` 的展开抽屉阶段验证：14px 标题及图标、标题栏不超过 38px，以及标题、图标和关闭按钮的垂直居中。功能说明见[聊天说明](../features/chat.md)。

AI 对话标题区已删除历史加载失败文案及“重试加载历史”按钮；`ChatSessionHeader` 不再接收手动历史重试回调，控制器与恢复器不再提供 `manual` 恢复原因。历史初始加载、自动核对和分页仍运行。`chatErrorPresentation.test.tsx`、`chatMaterialLimitWarning.test.tsx`、`useChatRunRecovery.test.tsx` 的断言已按当前入口更新；`chatErrorPresentation.test.tsx` 与 `chatMaterialLimitWarning.test.tsx` 是被 `.gitignore` 忽略的本地文件，`useChatRunRecovery.test.tsx` 已跟踪。现状见[聊天说明](../features/chat.md)。

测试文件统一命名为 `*.test.ts` 或 `*.test.tsx`，由根目录 `.gitignore` 的对应规则忽略；不得使用其他命名绕过忽略。现存 19 个旧命名测试已按原目录重命名，测试内容与注释保持不变，相关文档路径及命令同步更新。重命名后的文件保留在本地且不强制加入 Git，因此旧的已跟踪路径在工作区差异中显示为删除；其他此前已跟踪的 `.test` 文件不会因忽略规则自动停止跟踪。本地测试通过不等于已随源码归档。资产定向测试、生产浏览器实际结果与旧查询迁移待办见[资产说明](../features/assets.md#新分页接入验证)。文中历史记录的测试路径按当前命名展示，日期、执行结果及验证边界仍属于原记录。

公共媒体上传测试覆盖接口参数、整批预检、组件交互、画布无本地兜底及旧上传代码退役。`scripts/media-upload-smoke.mjs` 自行启动独占本机 Vite 虚拟入口和无界面 Edge，不注册产品路由、不读取真实账号、不请求真实业务或存储服务；默认端口 8896，可用 `MEDIA_UPLOAD_SMOKE_PORT` 覆盖，截图在 `artifacts/media-upload-smoke/`，结束后自行释放进程。检查真实 PNG／PCM WAV 元数据、预览焦点、单项删除与窄屏布局。混选两项时断言单次申请、两次签名 PUT 和单次合并查询，反序返回结果，再单选一项检查独立请求；`canvas-toolbar-smoke.mjs` 使用新申请接口失败夹具验证画布错误节点，`entity-smoke.mjs` 使用新申请／PUT／结果查询夹具验证主体主图及参考图。公共组件和主体脚本分别断言 240×240 和 90×160 的 PNG 申请发送 `1K`，分档规则见[上传分辨率档位](media-upload.md#上传分辨率档位)。两个实际页面脚本的读取夹具均跟随当前 AC 项目目录和扁平画布快照，不依赖已退役的项目／画布读取地址。隔离检查不验证真实视频容器、后端签名和 CORS。组件与场景配置见[公共媒体上传](media-upload.md)。

Entity 生产预览隔离脚本为 `scripts/entity-smoke.mjs`：生产构建和本地预览启动后运行，默认基址 `http://127.0.0.1:8893/design`，其他端口用 `WEB_BASE` 覆盖。使用测试身份与五个管理接口夹具，检查空间固定 `personal`、分类／搜索／翻页、五条主体与 `null` 末页、可空字段和省略 `items` 的空页；业务码失败、HTTP 异常由 toast 提示；翻页失败保留卡片和游标，在列表底部显示错误与重试。空间页主体可本地多选、清空，显示可用的主色“新建画布添加”且无批量删除；脚本只核对入口可用，创建、转换和保存由空间页定向测试覆盖；画布默认个人库、可切换公共库，空选择时不提交主体；覆盖局部更新、无多视角的资料编辑、仅换主图不重传多视角、更新失败保留表单、软删最终态与重试，上传／反推／生成／新建全流程会话请求数必须为零。旧会话及旧列表路径被监测并阻断，不请求真实上传或 AI 服务，详情见 [Entity 说明](../features/entity.md)。

新手引导删除后，canvas-toolbar-smoke.mjs 及两项 design 截图脚本不再跳过／关闭教程或预写教程已读标记。工具栏脚本现在按隐藏的手动保存入口核对可见按钮，并通过浏览器重载等待流程重新读取；关键路由截图脚本通过 tc-pm__grid 等待项目网格，删除当前路由不支持的章节工作台截图步骤，PROJECT_ID / CHAPTER_ID 仍用于后续画布归属 URL。两项设计截图脚本现在只将开发 JWT 写入 `localStorage.access_token`，不预置用户资料或 Cookie；页面用户资料必须由可用的 `me` 接口返回，脚本签发的 Token 也须被对应服务接受。其他业务前提仍需单独核对，清理教程代码不代表这些脚本已完整运行通过。依赖内置演示数据的旧聊天与浮层脚本现已删除。

## 项目技能

`.cursor/skills/code-documentation/SKILL.md` 由 DeerFlow 的 [code-documentation](https://github.com/bytedance/deer-flow/tree/main/skills/public/code-documentation) 适配，负责中文函数注释、文件头和源码职责说明；`.cursor/skills/documentation/SKILL.md` 负责独立的功能、工程、架构和接口说明。前者读取当前仓库、使用当前可用工具，注释写回源码；需要同步说明时按后者处理，不使用其他宿主的固定上传／输出路径或展示工具。只覆盖任务涉及范围，不强制为整个仓库的公共 API 补文档；保留的通用格式示例仅供按需参考，不能据其虚构字段或默认值。

技能的任务入口见 [开发约定](../../.cursor/README.md)，注释与文档的必需范围以 [项目规则](../../AGENTS.md) 和 [文档索引](../README.md) 为准。聊天工作流按 `src/api/chat.ts`、`src/api/museChatProtocol.ts` 和 `src/api/chatStreamProtocol.ts` 核对 Muse v2、真实运行身份及恢复游标；审查工作流按 `src/stores/authStore.ts` 和请求、菜单实现核对 Token、`me` 用户资料与授权边界。

2026-12-04 本轮仅修正已确认的 7 项指引不一致：聊天协议与恢复游标、审查身份描述、文档技能宿主路径与工具、两个文档技能分工、安全规则的失效 admin 匹配项、前端页面目录归属及开发约定的仓库定位。共涉及 7 个技能／规则／导航文件，另同步本节及[核查记录](../../.cursor/docs/project-audit.md)；根 `AGENTS.md`、其他规则、技能索引、业务代码、用户级技能和插件保持不变。此前删除的 13 个第三方重复技能目录保持删除状态。规则、说明与技能格式验证不替代业务测试或新会话自动发现验证。

2026-12-04 后续仅修正 API Mock 指引和 4 个无目标匹配项：`api.mdc` 删除 `src/page/canvaspage/chat/canvasService*.ts`，`canvas-runner.mdc` 删除 `src/page/canvaspage/inspector/**/*.{ts,tsx}` 与 `src/page/canvaspage/chat/museCanvasMedia.ts`，`frontend.mdc` 删除 `src/lib/i18n/index.ts`。其中 inspector 目录为空，其余目标不存在；仅移除规则匹配项，目录和业务源码均未改动，其他匹配范围保留。API 工作流明确测试 Mock 与应用请求分层，网络错误重试及 401 身份恢复仍以[请求说明](requests.md#分层与调用)和 `src/api/client.ts` 为准；没有恢复内置 Mock 或调整重试实现。

### AI 开发补充规范

模型时长数值 `-1` 的处理已登记为 [AI 开发补充规范](../../.cursor/rules/ai-development.mdc) 中的受保护特殊规则：前端隐藏对应时长展示，但提交时仍在对应字段中传递数值 `-1`，不得过滤、清空、替换、补默认值或省略字段。本次补充只记录开发约束，不改动模型相关实现，也不表示所有调用链已完成行为验证。

[AI 开发补充规范](../../.cursor/rules/ai-development.mdc) 是常驻规则（`alwaysApply: true`），与 `global.mdc` 共同规定后续 AI 开发行为：后端返回数据按已确认协议直接消费，未经明确指示不增加字段检查、兼容和兜底；特殊业务规则修改前需确认。Entity 图片展示统一规则及确认范围集中维护于该规则，后续每次涉及 Entity 图片的任务须逐入口核对主视图与衍生图比例、完整展示、已确认的白底及放大预览边界；存量裁剪小图不自动获得例外。新增或修改的手写 TSX 超过 500 行必须按职责拆分，原有约 300 行职责检查仍保留。协议明确的正常业务分支和请求状态处理不受禁止，存量校验不因新增规则而自动获得删除授权。

`.cursor/README.md`、全局/API/前端规则及功能、API、聊天、修复四个技能入口已关联该规范，避免通用校验或行数提示绕过新增要求。`systematic-debugging` 由当前宿主提供，仓库不复制其内容、不写入个人机器路径，也不修改八个项目技能的辅助索引；使用前需核实技能可用性。新功能先核实需求、协议、现有实现与验收场景，遇到异常后执行根因排查，技能建议不能覆盖项目约束。

本次仅更新开发规则、技能指引和说明，不修改业务实现，不代表 Entity 所有展示入口或存量 TSX 已符合新规则。验证范围为差异空白检查、UTF-8、规则与技能配置头、引用路径及新增要求的一致性；不以文档检查替代应用测试或宿主自动加载验证。

### 特殊业务逻辑补充规范

[特殊业务逻辑补充规范](../../.cursor/rules/business-special-cases.mdc) 使用 `alwaysApply: true`，从 `.cursor/README.md`、全局规则和 AI 开发补充规范关联，集中维护经用户审阅的七部分约束：模型与参数、Skill 与 Entity、人脸审核、画布与媒体、聊天／问答／素材列表、异步与数据保护，以及已确认的协议边界与兼容例外。Entity 图片展示统一规则及修改前确认要求继续由 [AI 开发补充规范](../../.cursor/rules/ai-development.mdc) 维护，不在两处复制比例定义。

协议边界已按用户批注定稿：自动时长仅接受数值 `-1`，不接受字符串 `"-1"`；保留人脸审核新旧字段兼容及新字段优先逻辑；Entity 列表数据和画布节点分别遵循所属接口，结构差异不等同于旧协议回退；错误文案允许 `msg`、`message`、默认文案的既有优先级，但不授权其他业务字段兜底或新增响应校验。模型自动补选、参数初始化和已确认业务限制不构成推测接口数据的授权。

本次只写入规则与导航说明，不修改业务代码，不代表全部规则已经通过运行验证。特别是 `src/lib/models/canvasModelCatalog.ts` 的字符串 `"-1"` 识别仍是待后续实施的存量差异，不因规则文件更新而宣称已删除；功能说明仍需描述真实实现。验证范围为 UTF-8、规则配置头、七部分内容及四项批注完整性、本地链接和差异空白，不运行应用测试或生产构建，也不宣称已验证宿主自动加载。

## 配置与源码关系

### 内置 Mock 模式退役

`package.json` 不再提供 `dev:mock` 和 `build:mock`，`vite.config.ts` 的构建白名单只接受 `test`、`production`。`src/api/client.ts` 的普通与流式请求均访问服务端；原 `src/api/mock/`、演示静态媒体、模拟执行器和生成假结果的代码已删除。聊天上传没有模拟请求分流，项目和流程保存统一清理二进制地址，画布配置只加载真实目录。主体音色没有正式接口，当前不显示。节点任务全部进入远程执行器，未接入的类型明确报错。

已删除依赖旧演示数据的 Chat 控件、菜单、会话、多窗口、提交恢复、模型校验、媒体一致性、画布浮层和项目入口脚本，以及两个 Chat 网络夹具。当前项目卡片入口检查使用 `project-card-studio-smoke.mjs` 的独立接口夹具，覆盖首页与项目列表直达、无会话绑定、刷新恢复、URL 补齐后的单次画布读取；`project-creation-smoke.mjs` 已在版本迁移复查中更新为 `version` 创建回执和 `projectData` 快照；`project-default-session-smoke.mjs` 仍保留旧画布接口夹具，不能作为当前入口验收。其他生产预览脚本按各自功能使用；下文历史记录中的旧脚本名、命令和结果只说明当时状态。

2026-11-14 项目卡片直达 Studio 验证：定向 Vitest 4 文件／43 项通过；production 构建与 `project-card-studio-smoke.mjs` 五个隔离场景通过。空会话场景在首次进入时申请、绑定各 1 次，补齐 URL 后图请求保持 1 次；刷新后累计图请求 2 次、申请和绑定次数不增加。全量 Vitest 为 86 文件中 83 通过、3 失败（`chatStreamProtocol.test.ts`、`canvasConfigRuntime.test.ts`、`chatRecoveryStorage.test.ts`），均在本次未改动的路径；`npm run typecheck` 仍被 `useChatConflictRun.test.tsx` 的既有 `ChatApiTarget`／`AbortSignal` 类型错误阻断。`git diff --check`、新脚本 `node --check` 通过。浏览器验证使用隔离接口，不等于真实资产服务的会话绑定联调。

同日入口时序收敛：卡片、首页与项目页新建、首次创建及旧项目中转只在进入 Studio 前确定项目和画布 ID。`project-card-studio-smoke.mjs` 增至七个隔离场景，新增首页创建与旧项目链接请求，确认会话申请发生在 `/muse/studio`，首次申请和绑定各一次，补齐 URL 不额外读取画布，刷新不重复创建。`projectSession.test.ts` 的 7 项通过，生产构建通过。补齐测试夹具的 `resolvedSessionId` 后，`npm run typecheck` 通过；上一段保留首次实施时的验证记录。

画布项目改名检查在 `project-card-studio-smoke.mjs` 增加第八个隔离场景：直接进入画布后以快照版本改名，验证 Enter／失焦、防重复提交、空名称、Escape、输入法确认、连续改名、PUT 失败、回读失败后重新获取版本，且不查询项目列表或项目详情。脚本实际拖动节点，断言改名后位置和视口不变，刷新页面后位置恢复服务端值，证明改名没有隐式保存或重载节点。执行前运行 production 构建，再启动独占预览服务，通过 `WEB_BASE` 指定地址；所有业务网络均在独立 Edge 上下文拦截。版本及未保存状态／图缓存的定向单测为 `src/page/canvaspage/renameCanvasProject.test.ts`，遵循仓库现有 `.gitignore`，属于本地测试文件；跟踪脚本保留浏览器回归入口。具体行为与实际验证结果见[项目说明](../features/projects.md#画布项目改名验证)。

上传组件、Entity 与项目默认会话冒烟中的 `x-menu-path` 断言统一取当前页面 URL 的 pathname，跟随公共请求规则；上传申请还核对固定 `sourceSystem: 'MUSE'`。这些脚本的菜单断言不再使用固定业务菜单地址，生产预览脚本仍需各自的构建、绑定夹具和独占服务前提。

前次复查已删除工作区 `.env.local` 中的旧 `VITE_USE_MOCK_DATA` 设置。Chat 模型选择只按真实目录初始化空值，不保留硬编码模型偏好，不自动替换失效模型、能力或参数；实现约束见[模型说明](../features/models.md#chat-素材与参数约束)。

本轮继续删除 504 后的替代任务提交、旧图片提示词解析与共享包、旧节点类型别名、空本地模型目录、旧供应商缓存清理、按旧字段推导锚点，以及没有服务端实现的语义资产／视觉引用保存函数。图片刷新恢复的空轮询、请求等待期间的虚拟进度和无调用的图像裂变实现也已删除；提示词组装、引用、生产元数据与图片角标中的旧类型判断同步移除。视频结果只读当前 `assets`，不从 raw／HTML／图片猜测输出，模型只读 `videoModel`，进度不再补 5%／10% 的起步值。当前节点类型、模型和提示词均按当前源码及接口配置读取；详见[画布](../features/canvas.md#普通文本提示词)、[执行](../features/runner.md)、[模型](../features/models.md)和[节点按钮](../features/node-actions.md)说明。

画布上传仅以接口返回的托管地址作为成功结果：失败后清空临时地址与结果并显示错误，不按文件名查询并猜测已有资产；图片和视频任务返回 blob/data 地址时直接失败，不在客户端自动转存。字段约束见[资源说明](resources.md#统一媒体上传)。本次涉及的 TSX 修改集中在现有上传处理、结果与提示词读取、参数命名和删除旧角标，没有新增独立界面区域；继续使用现有组件边界。

此前复查记录（本轮语义清理前）：类型检查、节点能力与 Chat 模型选择的 14 项定向测试、production 构建通过；`project-default-session-smoke.mjs` 的唯一绑定、多项绑定、空会话和空画布四个生产预览场景通过。构建保留既有大分包提示；当时没有重跑全量测试或调用真实生成服务。

2026-11-12 本轮语义复查：`npx tsc --noEmit` 与 `npm run build` 退出 0，保留既有大分包提示。完整 `npm test` 为 54 个文件中 53 个通过、1 个失败，315 项通过；唯一失败是未改动的 `canvasConfigRuntime.test.ts` 中 `image_annotate` 未注册，未增加兼容动作绕过。最终 production 预览的 `canvas-toolbar-smoke.mjs`、`supplier-removal-smoke.mjs` 与 `project-default-session-smoke.mjs` 均通过：上传 503 无本地结果或资产猜测，当前模型任务单次提交并保存刷新，唯一／多项／空会话／空画布绑定行为正确，768/390px 布局及页面异常检查通过。浏览器检查使用独立接口夹具，不连接真实后端或付费生成服务。

顶部重命名、复制和删除动作不再由后端 `ui.action` 下发，`scripts/node-shell-smoke.mjs` 使用已注册的下载按钮比较操作容器样式，并确认工具栏不显示重命名和复制。脚本在画布内复制节点、移动鼠标、粘贴并核对副本左上角与鼠标坐标，随后撤销；再按一次 Delete 删除节点，检查一次撤销即可恢复，防止重复写入删除历史。图片、工作流粘贴优先级及 Ctrl／Cmd+Shift+V 不触发节点副本粘贴由 `KeyboardShortcuts.test.tsx` 验证。脚本使用生产预览、独立 Edge 上下文和隔离模拟接口，默认页面基址为 `http://127.0.0.1:8896/design`，可用 `WEB_BASE` 指定完整基址；执行结果见[画布说明](../features/canvas.md#功能与数据流)。


缓存版本修复验证：`npm run typecheck` 退出 0；定向运行 `backend.test.ts`，4 项通过。独立 Edge 在隔离 Mock 服务中预置含旧脚本节点的 v6 数据，`demo-flow-brand-film` 正常渲染 7 个节点，刷新后节点数保持一致，创建菜单仅有图片、视频、文本、音频，v6 内容未改写，无页面异常。`git diff --check` 通过；本次未重新执行生产构建、全量单测或真实后端验收。

脚本节点删除后，Mock 种子图不再生成该节点或关联连线；`backend.test.ts` 的保存往返夹具改用文本连接视频（`out-text` → `in-any`）。`nodeCapabilities.test.ts` 精确核对四种可创建类型，并验证未注册类型的 schema 查询、store 创建和加载会报错且不修改画布；`graphDocument.test.ts` 验证未注册任务节点在图校验及流程投影入口被拒绝。节点注册与删除范围见 [画布说明](../features/canvas.md)，测试不触发真实生成。后续补充回归验证远程入口对未注册类型设置错误且不请求任务，以及聊天创建的无效类型不能按配置回退或复用同名节点。

项目使用 npm、`package-lock.json` 和 Node `>=22 <23`，包入口见 [package.json](../../package.json)。开发、类型检查、测试、构建和组合检查的命令集中在 [开发与验证](../../.cursor/docs/testing-validation.md) 维护。

React 与 React DOM 固定为 19.3.0，对应 `@types/react`、`@types/react-dom` 固定为 19.3.0。项目继续使用 `jsx: react-jsx`。原先为兼容 React 19 而在 46 个页面与组件导入的 `JSX` 类型已移除：67 处函数组件返回类型由 TypeScript 按现有分支推断，函数参数和运行逻辑不变；导航图标表仍以 `Record<string, ReactElement>` 约束任意路径索引。新增组件沿用参数显式标注、返回类型按需推断的写法；需要固定返回契约时可显式使用 React 类型。依赖检查运行 `npm ls react react-dom @types/react @types/react-dom --depth=0`；再运行组合检查和受影响的浏览器冒烟。React 版本、共享 ref 组件或模板变更时，重点核对 TipTap 富文本、React Flow 画布、Hint 子元素 ref，以及[样式说明](../less-styles.md#react-19-与-shadcn-模板同步边界)中的本地扩展。

React 19 的 `RefObject<T>` 已可写；画布操作、编辑器与资源图片的可写引用参数统一使用 `React.RefObject<T>`，不再使用旧 `MutableRefObject`。`InlinePanel`、`PanelCard`、`NodeShell`、`Hint`、`ActionBar`、聊天按钮和懒加载编辑器 Host 用函数组件的 `ref` prop 代替 `forwardRef`，Host 仍通过 `useImperativeHandle` 暴露打开方法。接口和 DOM 挂载时序保持不变，修改时须检查调用方的 ref 清理、聊天自动滚动和编辑器打开入口。

画布快照导出删除后，`package.json` 与 `package-lock.json` 同步移除仅供字体捕获使用的 `html-to-image`，不替换截图依赖。维护时检查快照专用入口、请求和依赖无残留，并执行类型检查与生产构建；浏览器检查关注底部保存、刷新和节点创建操作。

Vite 通过 `vite.config.ts` 装配 React、Tailwind、开发代理和分包。开发服务统一使用 `npm run dev` 启动，默认端口为 `8888`，`VITE_DEV_HOST` 控制绑定地址。`proxy.config.ts` 的 `targets` 直接将 15 个路径前缀映射到原 `local` 的目标地址。`vite.config.ts` 调用无参数的 `createDevProxy()`，开发代理不随 Vite mode 切换。所有代理都启用 `changeOrigin` 并保留原始路径，只有 `/ws/` 启用 WebSocket 代理。浏览器 API 基址见[请求说明](requests.md)。

开发和预览服务的 `vitePageRedirect.ts` 在 Vite 基址检查前拦截未知根路径的 HTML 页面导航，临时重定向至 `/design/404`，因此直接访问 `/543543543` 不显示 Vite 的英文基址提示。它沿用 `createDevProxy()` 的前缀列表排除接口请求，也排除登录、应用基址、资源及非 GET 请求。接口返回 404 不触发页面跳转。应用路由和部署边界见[404 页面](../features/not-found.md)。正式部署构建不执行 Vite 的开发或预览中间件，实际站点根路径规则需单独配置。

| 命令 | Vite mode | 用途 |
| --- | --- | --- |
| `npm run dev` | `development` | 启动开发服务，使用 `proxy.config.ts` 中的固定代理目标 |
| `npm run build:test` | `test` | 生成测试环境静态包 |
| `npm run build:prod`（或 `npm run build`） | `production` | 生成生产环境静态包，保留现有 CI 入口 |

测试和生产构建都输出到 `dist/`，后运行的构建会覆盖先前产物。构建只允许 `test`、`production` mode，且要求 `VITE_API_BASE` 为 `/api` 或未设置。本机 `.env.local` 也会参与读取，检查失败时应修正当前 API 基址。静态构建的实际接口目标由部署站点的 Nginx 决定，`vite preview` 不提供后端转发验收。

历史配置验证（当时）：`npm run typecheck` 退出 0；`npm test` 的 10 个文件共 85 项通过；`npm run build:test` 和 `npm run build:prod` 均退出 0，保留现有大包警告。另用 Vite 配置解析核对 `development`、`test`、`prod` 三种开发模式的 `/api/` 目标与 `/ws/` 选项。当时的 Nginx 模板与开发代理的 12 条目标由定向测试核对；当前仓库不再保留这些模板与定向测试，历史结果不代表本次验证。该次核查未执行 `nginx -t`、部署或真实后端连通性验收。

应用统一部署在 `/design/`：`vite.config.ts` 的 `base` 决定开发、预览及生产资源路径，`src/main.tsx` 用同一 `import.meta.env.BASE_URL` 作为 React Router v7 `BrowserRouter` 的 `basename`。`App.tsx` 集中声明页面，并按[当前菜单入口](../features/menu-routing.md)挂载业务路由；业务路由、`Link` 和 `useNavigate` 只写应用内路径，例如 `/projects`，浏览器地址为 `/design/projects`。画布 URL 构造仍返回应用内 `/studio?...`，由路由器给站内链接加前缀；组件运行时引用 `public/logo.png` 使用 `BASE_URL`。手写 `history`／`popstate` 导航封装已移除，画布与项目页的查询参数改由路由器同步。新增页面需在 `App.tsx` 声明路由，后端菜单使用相同基址的完整站点路径授予入口，前端通过基址通用转换核对；独立接口地址仍按 [请求说明](requests.md) 处理。菜单在所有 mode 中请求真实工作区接口；开发服务走 `/sb-server/` 代理，静态部署需要站点提供同源转发。

仓库内浏览器检查脚本的默认页面地址也指向 `/design`。使用 `WEB_BASE` 覆盖时传完整应用基址（例如 `http://127.0.0.1:8895/design`）；两项 design 截图脚本使用 Playwright 相对路径，会补全基址末尾的 `/`。这些脚本仍有各自业务夹具和环境前提，路径更新不代表其历史业务检查全部通过。

部署时将对应构建的 `dist` 内容放在站点的 `/design/` 目录，静态资源按 `/design/assets/*` 读取；`/design/` 下无法对应静态文件的页面路径回退到 `/design/index.html`，`/design` 规范化到 `/design/`。同一域名根路径的 `/api/*` 等接口须先由 Nginx 独立转发，不落到前端回退，也不改写接口前缀。当前 `deploy/nginx/` 为空，仓库没有测试和生产 Nginx 模板；部署时须在实际站点核对 `/ws/` 升级头及 `/api/` 的 SSE 响应缓冲设置。`public/_headers` 的静态缓存规则使用 `/design/assets/*`；是否生效取决于部署平台是否支持 `_headers`。GitHub 回调如启用，应登记 `/design/oauth/github`。

TypeScript 和 Vite 使用仓库内 `src/shared/aideaon/` 的四项 `@aideaon/*` 别名，运行时与类型入口见 [架构关系](../../.cursor/docs/architecture.md)。共享源码已迁入本项目，开发、测试与构建不再依赖外部仓库路径。更改协议时以这些本地定义为准并核对调用方。静态构建仅允许 `test` 或 `production` mode，并要求同域 `/api` 基址；工作区菜单始终请求后端。

## 生产分包与按需加载

`vite.config.ts` 不再配置 `manualChunks`，由 Vite/Rollup 根据静态依赖与动态导入自动分包。原先按 API、执行器、画布等目录强制分包会把 React 分配进执行包，形成跨包循环并在生产初始化时触发 `useLayoutEffect` 读取错误；移除该配置后四入口恢复渲染，详见 [修复验证](../../.cursor/docs/project-audit.md#2026-10-09-生产分包修复验证)。不要恢复旧目录规则。

`App.tsx` 仅在工作台（含子路径）或 GitHub 回调入口动态导入 `CanvasApp.tsx`，用 `Suspense` 展示中文加载状态，沿用根 `ErrorBoundary` 处理加载失败。原 `CanvasApp` 的组件体、辅助函数和专用动态导入整体迁移，项目选择、图水合、静默保存、刷新、未完成任务恢复以及各面板挂载条件保留；`routeKey` 仍作为普通属性传入，不新增组件 key。共享 store、服务和图转换仍可能进入主包，不等于全部画布依赖都延后下载。

源码中的其他 `React.lazy()` 和 `import()` 保留：`TaskNode.tsx` 的文本内容、图片编辑与视角编辑，`TextContent.tsx` 的富文本编辑器，以及 App 的视频裁剪弹窗仍生成独立动态模块。加载时机由调用方控制，例如选中图片节点可能已挂载编辑器 Host，并非一定要打开弹窗才下载。

2026-10-15 在同一环境、均设置 `VITE_USE_MOCK_DATA=false` 的 production 构建中，迁移前主 JS 为 1,995.86 kB（gzip 635.41 kB）；迁移后主 JS 为 971.67 kB（gzip 316.28 kB），画布工作区为 1,022.65 kB（gzip 320.73 kB），文本内容包为 516.34 kB（gzip 164.57 kB）。主入口 JS 减少约 51.3%，画布相关 CSS 从主 CSS 中独立出约 21.20 kB。大于 500 kB 的警告仍保留，没有提高阈值或恢复强制分包；此次减少首屏提前加载的代码，总体代码体积基本不变，不据此宣称加载耗时同比改善。后续优化需依据实际加载与依赖关系选择边界，并重新验证生产入口和懒加载，不能只凭构建退出 0 判断可用。

Vite 部署构建也会读取 `.env.local`；旧的 `VITE_USE_MOCK_DATA` 不控制请求流向。构建时仍需确认 `VITE_API_BASE` 未被本机或命令环境覆盖为非 `/api` 值；只指定 mode 不足以证明真实后端可用。

本次迁移验证：类型检查、7 个文件共 48 项现有测试、关闭内置 Mock 的生产构建和 `canvas-route-loading-smoke.mjs` 均通过；浏览器覆盖上述入口、文本编辑与保存、刷新和卸载清理，无页面异常或本地资源响应失败。另以构建前版本的 App 做隔离对照，优化前后直接访问 `/workspace?projectId=...` 均将 URL 改为 `/studio` 后停留在“正在进入画布…”；该旧入口问题未在本轮修改，不能将它计为通过。未验收真实后端、任务恢复或聊天 SSE；未测量首屏耗时。

`/muse/` 路由迁移后的本次验证：`npm run typecheck` 通过；`npm test` 的 9 个文件共 82 项通过；在命令进程中设 `VITE_USE_MOCK_DATA=false`、`VITE_API_BASE=/api` 后，`npm run build` 通过，`dist/index.html` 的图标和 JS/CSS 地址均以 `/muse/` 开头。`node scripts/canvas-route-loading-smoke.mjs` 在生产预览与隔离接口下通过：首页、项目页、资产页、真实站内链接及浏览器前进后退、延迟加载、画布文本保存和刷新、项目切换、项目默认入口、工作台子路径、GitHub 回调以及 `/workspace` 重定向均正常；无页面异常或失败的本地资源。构建保留现有大包警告，未验收真实后端或部署平台的回退规则。

旧单目标代理曾用本机模拟接口验证：当时设置 `VITE_API_BASE=/api`、`VITE_DEV_API_TARGET=http://127.0.0.1:8789` 后，请求 `/api/ping` 返回代理目标的 `/ping`。该记录对应修改前会删除 `/api` 前缀的实现，不能作为当前三环境代理的验证结果。

## 每次修改的文档归属

| 代码修改 | 必须同步更新的说明 |
| --- | --- |
| 功能新增、修复、重构 | `docs/features/` 中所属功能；涉及共享行为时同时更新相关说明 |
| 组件、样式与交互 | 对应功能的交互、结构或验证重点；全局样式还更新 [样式说明](../less-styles.md) |
| 接口、类型、持久化字段 | 对应功能的数据格式、字段表、示例和兼容边界；共享请求再更新 [请求说明](requests.md) |
| 资源、上传与公共工具 | [资源说明](resources.md) 或所属工程说明，及受影响功能 |
| 测试新增、修改或删除 | 对应功能或工程说明的验证依据、覆盖范围与仍未覆盖的边界 |
| package、锁文件、Vite、TypeScript、环境配置 | 本文以及 [开发与验证](../../.cursor/docs/testing-validation.md) 中受影响内容 |
| `scripts/` 辅助脚本 | 本文记录用途与前提；功能专用脚本同时更新对应功能的验证说明 |
| 移动或删除源码 | [目录说明](../source-structure.md) 和对应功能或工程说明的源码引用 |

代码与说明必须在同一次任务更新。外部行为不变时仍需说明调整后的实现、入口、约束或验证依据；只改日期、空格或无关内容不算完成。新增文档同时更新 [索引](../README.md)。纯文档修改核对内容和引用即可，不产生额外修改代码的要求。

## 辅助脚本与验证边界

### 模型参数浏览器验收

`scripts/model-options.browser.test.ts` 在当前 production 产物上检查首页、画布聊天、节点的模型参数。先执行 `node node_modules/vite/bin/vite.js build --mode production`，再在 PowerShell 设置模型目录响应文件路径并运行：

```powershell
$env:MODEL_CATALOG_FILE='C:\samples\canvas-models.json'
node --experimental-strip-types scripts/model-options.browser.test.ts
```

响应文件为完整 `{ code, message, data: { models, version, generated_at } }` JSON；本轮使用用户提供的版本 `38f6563c1542`，包含脚本指定的 GPT Image 2.6 Flare、Seedance 2.5 和 Gemini Flash Lite 图片模型，不将私有附件路径写死到脚本。脚本启动随机端口生产预览和独立 Edge 上下文，只放行本机静态资源，业务接口及装饰图标全部隔离；真实 Chat、节点生成、保存请求体记录到 `artifacts/model-options-browser/results.json`，截图也在该目录。

2026-12-02 名称展示追加验证：选项、滑块旁文案和摘要直接读取 name，仅 adaptive 转换为“自适应”。在下述 10 场景上，追加首页／聊天／节点 3 个自定义视频名称场景：时长 `name: "接口时长30", value: 30`、音频 `name: "接口静音", value: false`。检查选项、摘要文字和提示均含接口名称，请求仍为数值／布尔原值；已有固定参数、动态参数、保存刷新、模型切换、390px 与焦点检查继续执行。**最终 13 场景全部通过，退出 0**，捕获 8 次 Chat、5 次生成及 15 次保存，无页面错误或未知业务请求；桌面节点与窄屏截图已检查。首次新增时长断言同时匹配 fieldset 和滑块内部 group，改为定位包含时长 legend 的 fieldset 后整套通过，未修改产品语义。

此前名称展示的 4 个定向测试文件共 41 项通过（`ChatComposerParameters`、`CanvasNodeModelControls`、`useChatModelSelection`、`canvasModelCatalog`）；补充可读名称的 -1 隐藏断言后，组件 14 项再跑通过。类型检查、生产构建、UTF-8、文档链接及 diff 检查通过；构建保留既有大包提示。历史用例覆盖数字／布尔名称、接口音频文字、时长不追加单位及隐藏值不改变提交；2026-12-03 已恢复音频图标并补时长单位，当前规则与本次验证见[选项名称、音频图标与时长单位](../features/models.md#选项名称音频图标与时长单位2026-12-03)。此前只修改共用展示组件及验证脚本，没有修改节点内容或重新取得线上模板；隔离验收和既有 `.test.ts(x)` 忽略边界仍适用，未跑全量单测。

修复前 7 个场景中 6 个通过，GPT Image 节点 quality/complexity 丢失使 1 个场景部分通过，历史记录见[三入口验证](../features/models.md#三入口生产浏览器验证2026-12-02)。此前动态参数修复阶段生产浏览器回归为 **10 个场景全部通过，退出 0**：

- 首页、聊天、节点各自图片／视频 6 项，固定分辨率节点 1 项，三入口新增参数 3 项。
- 新增参数只注入模拟接口目录，使用未被前端预设的 `browser_extra`，选项原值为 `{ enabled: false, count: 0, items: [null, "0", -1] }`；核对三入口名称、选中态及原值提交，节点另核对切换模型清除旧参数、切回采用 null 默认值、再次选择、保存刷新及成功回写。
- 参数单独编辑沿用延迟保存；脚本通过真实鼠标拖动节点触发原有自动保存，等待服务端快照更新后刷新，重新打开弹层检查画质／复杂度及扩展项，再实际发送。没有修改保存策略或通过 Store 注入选择。
- 最终捕获 6 次 Chat、4 次节点生成、12 次节点保存；所有场景 `pageerror` 和未知业务请求均为 0。聊天额外检查 390px 弹层边界、Escape 及焦点恢复，节点与窄屏截图已目视核对。中间因误等草稿自动保存、模型 New 标签影响精确定位的脚本失败已修正，不计作通过。

9 个定向 Vitest 文件共 154 项通过：`canvasConfigRuntime`、`canvasModelParameters`、`canvasMediaGeneration`、`canvasGeneration`、`CanvasNodeModelControls`、`ChatComposerParameters`、`useChatModelSelection`、`canvasModelCatalog`、`nodeCapabilities`；节点参数测试在类型兼容调整后另复跑 18 项通过。覆盖动态默认值／读写、模型与模式过滤、JSON 类型及哨兵值、固定项和原节点不变。TypeScript、production 构建通过，构建仍有既有大包提示；未重跑全量单测，上一轮已记录的 `canvasConfigTransitions` 5 项存量失败不算修复。

字段和限制见[动态参数读写](../features/models.md#画布动态参数完整读写2026-12-02)。当前 node-templates 因本机代理不可达（HTTP 000）未取得，浏览器用现有节点样例及隔离 API，不代表真实后端验收。脚本无论成功或失败均关闭当前上下文、浏览器与预览服务，不关闭其他开发服务。`*.test.ts(x)` 沿用本仓库 `.gitignore`；本轮修改的 `canvasConfigRuntime.test.ts`、`canvasMediaGeneration.test.ts` 与浏览器脚本保留本地，未强制纳入 Git 跟踪。

### 其他辅助脚本

2026-12-02 模型参数选项迁移：`scripts/canvas-toolbar-smoke.mjs` 与 `scripts/supplier-removal-smoke.mjs` 的目录夹具统一补齐参数 `name`，选项使用 `{ name, value }[]`，固定值、默认值和请求断言仍为原始值。同步迁移首页浏览器测试及相关本地单测夹具，不在应用中保留旧数组适配。两份 `.mjs` 本次仅执行 `node --check` 语法检查，未运行浏览器流程；类型与定向单测的实际结果、忽略文件边界和存量失败见[模型参数选项迁移](../features/models.md#参数选项-namevalue-结构2026-12-02)。脚本的原有生产预览与隔离网络前提不变。

浮层层级浏览器检查：先启动独占本机 Vite（例如 `node node_modules/vite/bin/vite.js --mode development --host 127.0.0.1 --port 8917 --strictPort`），再执行 `node --experimental-strip-types scripts/layering.test.ts`；可用 `WEB_BASE` 覆盖默认地址 `http://127.0.0.1:8917/design/`。脚本使用已安装 Edge，拦截页面入口并只放行该本机地址，加载真实 Dialog、AlertDialog、Sheet、Popover、DropdownMenu、Select、Tooltip 与 ToastHost，覆盖 1280px／390px 菜单命中、嵌套弹窗遮挡、通知与弹窗实际重叠以及通知关闭。测试文件按现有 `*.test.ts` 忽略规则保留在本地，普通 Vitest 扫描时明确跳过，需使用上述独立命令；不验证业务接口或完整画布流程。此次检查通过，Edge 阻止 Vite HMR WebSocket，但不影响模块加载和断言。结束后关闭本轮服务。实现规则见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。


`scripts/entity-smoke.mjs` 的空间页检查主体卡多选、管理菜单不改变选择、清空及分类切换清空；翻页场景按当前共用分页底部检查错误提示、保留首屏卡片、原游标“重试”与成功后的“没有更多数据”；首屏请求错误仍检查 toast。该脚本使用隔离接口，不代表真实服务验收。

`node scripts/project-mutations-smoke.mjs` 默认连接 `http://127.0.0.1:8913/design` 的 production 预览，`WEB_BASE` 可覆盖。脚本使用独立 Edge 和接口夹具，检查项目管理没有复选框或批量入口、搜索框常驻、版本 0 改名、503 后再次触发直接重新提交、取消单项删除不发请求、确认删除使用改名后列表返回的服务端版本，以及卡片进入画布的版本传递。写接口夹具只返回成功业务码和 `data: null`，列表返回最新版本；脚本拒绝旧写接口和额外级联删除请求，不操作真实项目。项目管理的空列表、搜索无匹配和窄屏展示需要单独用隔离空列表响应检查：网格只有“开始创作”卡片，可打开原有新建弹窗；现有写操作脚本不覆盖这些场景。

`scripts/project-default-session-smoke.mjs` 额外覆盖首页和全部项目页卡片：点击后首次进入 Studio 的地址必须同时包含 `projectId`、`flowId`、`sessionId`，详情只读一次，画布初始化不再额外分页读取项目；刷新沿用这三个 ID。另检查卡片详情请求失败时返回项目页，空绑定不发起画布或聊天请求。所有接口使用独立夹具，画布配置的非模型请求返回 HTTP 503，避免真实服务鉴权影响入口检查；不代表真实详情服务验收。

项目相关浏览器冒烟脚本使用 `/asset/v1/projects/page` 的 `{ code, message, data: { items, nextCursor } }` 列表夹具；`/api/projects/:projectId` 详情夹具仍独立保留。首页固定 3 项、开发模式 `React.StrictMode` 单次请求、项目页首批 17 项、续页 18 项和名称搜索属于列表专项检查范围，当前写操作与创建脚本不完整覆盖这些行为。`project-agent-tabs-smoke.mjs` 检查无限画布的 `size` 和 Image、Reel 的 `page_size`，首批均为 17，点击“加载更多”均为 18。无限画布夹具按请求条数返回两批不同项目，检查含新建卡片的三列网格从 6 个整行增至 12 个整行。脚本还核对会话搜索续页保留关键词。`project-creation-smoke.mjs` 的首次画布入口对无关的配置请求返回 HTTP 503，以避免真实服务 401 干扰创建回执检查。隔离夹具只证明前端请求路径与页面行为，不能替代真实资产服务与旧详情接口的联调。

组节点按钮专项检查使用 `scripts/group-node-toolbar-smoke.mjs`：先运行 `npm run build`，再启动 `npm run preview -- --host 127.0.0.1 --port 8893 --strictPort`，最后执行 `node scripts/group-node-toolbar-smoke.mjs`。脚本使用已安装 Edge、独立浏览器上下文和隔离接口，模拟组节点 `ui.action` 返回已注册的完整按钮对象，验证后端文案和图标、单排工具栏、固定“解组”“更多”、三个排序项常驻、组名无独立编辑图标、双击前后标题区域位置与尺寸不变、输入框占满标题区域及 Escape 取消，并点击“解组”验证绑定处理文件；清空组节点按钮后再次验证两个固定入口和排序菜单，再选中两个未入组节点检查本地“已选数量”和“打组”。脚本还检查图片编辑弹窗及混合选区隐藏组按钮。未注册 ID 的读取拒绝由定向单测验证。可用 `WEB_BASE` 指向其他本地预览；不请求真实后端，也不验证后端组动作执行或持久化。

无登录流程且共用身份夹具的 `scripts/*-smoke.mjs` 浏览器脚本在首次导航前调用 `scripts/auth-smoke-fixture.mjs`：仅在 `/muse/` 页面向独立页面的 `localStorage.access_token` 注入固定占位 Token，并拦截 `GET /api/v1/func/users/me` 与工作区菜单接口，分别返回虚构用户资料和新菜单示例；菜单交互脚本可覆盖这一份示例。其余接口仍按各脚本的路由拦截或真实服务前提执行；该夹具不证明真实登录、刷新 Token 或后端 `me` 契约正常。两项设计截图脚本继续使用调用方提供的开发 Token 和真实 `me`，不使用此夹具。

`scripts/auth-startup-smoke.mjs` 使用 production 预览（默认 `http://127.0.0.1:8893/muse`，可用 `WEB_BASE` 覆盖）和 Edge 独立上下文，运行 `node scripts/auth-startup-smoke.mjs`。脚本隔离模拟 `me`、刷新、工作区菜单及项目接口，检查无 Token 跳登录并传递完整 `redirect`、`me` 业务错误进入 `/error` 及刷新后返回、HTTP 401 使用当前 Bearer 刷新并重试一次、刷新失败清除 Token 并带 `redirect` 跳登录；只在应用路由下注入测试 Token，避免登录页导航重新写入。脚本不验收真实后端或站点登录页内容。

`scripts/canvas-route-loading-smoke.mjs` 使用关闭内置 Mock 的 production 预览（默认 `http://127.0.0.1:8893/muse`，`WEB_BASE` 可覆盖完整应用基址）、已安装 Edge 和独立浏览器上下文。运行 `node scripts/canvas-route-loading-smoke.mjs`；工作区及空间页默认 Entity 查询由本机隔离夹具响应，工作区菜单使用新接口 Mock，其他外部请求被阻断。空间页夹具只返回新协议的 `items`、`next_cursor: null`、`has_more: false` 和 `total`，不提供会话或旧选择字段；Entity 功能验收由专项 `entity-smoke.mjs` 承担。脚本检查首页、项目页、我的空间和 Skill库不请求 `CanvasApp` JS，我的空间与 Skill库页面标题可见，侧栏品牌链接、侧栏无新建按钮、用户菜单触发器、项目菜单接口图片地址、目录折叠及父子可见性、当前项标记、画布侧栏入口隐藏、资产侧栏入口不存在、旧 `/assets` 进入 404、创作档案图片卡片、无名称媒体卡、音频筛选与 offset 翻页、画布创作档案浮层默认服务端图片卡片、无来源切换、无项目限定请求及添加按钮、桌面侧栏默认展开／收起宽度、文字隐藏及各菜单图标在按钮内的实际居中位置、圆形按钮尺寸／无边框／阴影、收起态品牌／菜单／展开按钮的 Hint、展开态与窄屏无重复提示、内容区偏移、本地保存、刷新和跨页面保持、同页签导航时侧栏与主内容区持续挂载、收起后的导航及用户菜单、390px 窄屏完整菜单及无横向溢出、404 返回工作区入口、项目卡片仍可进入画布的 SPA 导航与延迟模块加载提示、文本编辑与静默保存、刷新、离开时全局保存入口清理、项目切换、项目默认入口、工作台直达及子路径、GitHub 回调，以及旧 `/workspace` 入口进入 404。脚本使用 `POST /asset/v1/page` 的隔离夹具检查创作档案大写类型数组、原样 offset、当前 pathname 菜单头、固定 `size: 18`、无时区字段和无名称展示、画布创作档案浮层的共用图片卡片、音频播放控件及实际添加音频节点，并确认两处图片和视频不可拖拽、创作档案请求不带 `projectId`；不检查真实资产服务、实际拖放手势或 Entity 内容。菜单图片由隔离夹具提供内容，检查不依赖远程图标服务；不验收真实后端、聊天 SSE、远程任务恢复或生成，不替代这些功能的专项检查。 时间筛选验证在浏览器内固定本地日期 2026-11-13，检查四种选项与媒体组合后的日期请求，并检查空间页 1440／1024／768／390／320px 的六／四／三／两／两列、3:4 竖版媒体区及无网格横向溢出，截图到 `artifacts/archive-time/space-<width>.png`；本次实际执行其进入画布前的空间专项，完整脚本仍有此前记录的旧项目详情夹具限制。


空间页响应式网格另截取 `.space-archive` 完整区域，输出 `artifacts/archive-time/space-grid-<width>.png`，避免窄屏导航占据首屏而看不到卡片。逐个宽度检查后等待菜单退出动画完成，再切换下一尺寸，防止截图残留关闭中的菜单。

菜单直接导入 `DropdownMenuGroup / DropdownMenuLabel / DropdownMenuItem`。标题与对应菜单项必须在同一分组内，满足 Base UI 上下文和可访问关联；详见 [聊天说明](../features/chat.md#聊天附件)。


`scripts/default-style-smoke.mjs` 使用已安装 Edge 和独立浏览器上下文，要求先完成生产构建并启动预览服务（默认 `http://127.0.0.1:8893/muse`，可通过 `WEB_BASE` 覆盖）。运行 `node scripts/default-style-smoke.mjs`，脚本隔离模拟项目和空列表接口；创作档案按 `src/api/assets.ts` 的分页协议提供 `{ code: 200, message: '请求成功', data: { items: [], nextOffset: null } }`，已删除的项目资产 GET 查询不再提供夹具。脚本进入“我的空间”的创作档案页签后以可见的 `.archive-gallery` 元素取样；空列表网格没有尺寸，不能用它等待可见。脚本阻止外部网络，检查首页、项目、创作档案与画布的默认样式，以及深色系统偏好不改变颜色。基线读取唯一 shadcn `--card`，先转为浏览器规范颜色后比较，不依赖旧变量名或十六进制写法。检查页面异常，失败以非零退出码结束，结束时关闭浏览器；不验收真实后端及所有动态编辑器，也不关闭外部启动的服务。

`scripts/` 中的浏览器、截图和冒烟脚本各有服务器、项目数据、浏览器和输出目录前提；执行前读具体脚本，不把已安装 Playwright 等同于所有脚本可直接运行。脚本变更时在本文或功能说明记录所需输入、输出与运行范围，敏感环境值只记录键名和用途。


`scripts/canvas-toolbar-smoke.mjs` 先完成 production 构建，再启动独立预览（默认 `http://127.0.0.1:8893/muse`，可用 `WEB_BASE` 覆盖），执行 `node scripts/canvas-toolbar-smoke.mjs`。使用已安装 Edge 与独立上下文，拦截本机 `/api/` 请求、当前画布配置／模型／模板三接口、聊天历史和 Skill 菜单接口，未定义请求明确返回 404 并记为失败，同时阻止外部网络。项目详情提供唯一画布及会话绑定，自建三种节点夹具；创作档案使用新接口的三类非空媒体夹具，检查当前 pathname 菜单头、固定 `size: 18`、无时区字段和名称，并实际筛选、添加音频、保存后核对原始 HTTP 地址与 assetId；其余旧查询单独返回旧分页格式。手动保存按钮当前处于原生 `hidden` 容器，脚本断言它仍存在但不进入可见操作条；自动保存请求由隔离接口接收。覆盖共用按钮外观与分隔线、可见按钮顺序、项目重命名入口、首页／创作档案导航及 Skill／Entity 入口、焦点、缩放、自适应、小地图、添加面板、上传选择器、创作档案浮层开关、刷新请求、768/390px 布局与固定浅色。额外实际选择图片并让上传接口返回 503，验证只上传一次、不查询资产列表猜测结果、移除临时 blob 预览，保存后节点状态为 `failed` 且结果为空。若刷新时仍有未保存修改，额外确认提示；小地图入场动画结束后才断言边界。输出截图到 `artifacts/canvas-action-bar/`，脚本关闭浏览器，预览服务由启动方关闭；不验收真实上传、后端保存、API 整理动作、手动保存失败重试或生成服务。 时间筛选验证在浏览器内固定本地日期 2026-11-13，实际选择全部时间、今天、近三天和更早，检查日期字符串、与媒体组合及空态；768/390px 额外检查时间控件边界、画布网格仍为两列与媒体保持 16:9，截图为 `artifacts/canvas-action-bar/archive-<width>.png`。

同一隔离预览可运行 `node scripts/canvas-toolbar-smoke.mjs --drag-hotspots`：卡片包夹具按当前 `nodeId` 与 `data.nodes` 身份结构返回，为文本、图片、视频、音频及 Entity 提供非空展示内容，用真实鼠标从正文和名称行分别拖动，断言所有节点的展示区均可移动，音频原生播放器仍保持独立操作。追加 `--drag-upload-image` 会将图片夹具改为 `source: "upload"`，对上传来源执行同样的拖拽断言。该模式在热区检查后结束，不运行操作条、保存和响应式全流程；只验证浏览器事件与本地夹具，不核对当前登录态模板或真实后端。


`scripts/node-size-removal-smoke.mjs` 的 SVG／WebM 媒体夹具匹配 `/muse` 应用基址，API 仍匹配站点根路径 `/api`；文本预览双击进入 TipTap，`Ctrl+Enter` 提交。脚本先用指针验证放大，再以调整柄方向键核对最小尺寸，避免画布平移影响第二次拖拽；富文本双击只进入编辑态，检查所有节点前自适应画布。这些夹具与时序对应当前组件入口，不改变节点尺寸或保存协议。

调整分包前的完整检查、四项原始冒烟和文档示例结果见 [初次核查](../../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)；调整后的生产验证见 [修复记录](../../.cursor/docs/project-audit.md#2026-10-09-生产分包修复验证)。原首页及依赖内置演示数据的脚本已删除；画布工具栏脚本已按下述生产预览流程更新，显式等待小地图动画结束后检查定位。按源码写出的功能说明不能替代生产运行验证。

检查应随本次改动选择：文档核对 UTF-8、路径、字段和示例；运行代码使用相关测试、类型检查或构建；UI 根据受影响交互验证。历史结果见 [项目审计](../../.cursor/docs/project-audit.md)，不能代替当次结果。修改配置、脚本或测试后的验证记录必须写实际运行范围，不将未运行的检查宣称通过。


## 样式构建与共用组件测试

业务样式使用 Less，直接开发依赖为 `less: ^4.9.1`，Vite 预处理保留 `javascriptEnabled: false` 与 `math: 'strict'`；Tailwind 插件与原有分包/代理行为保留。`main.tsx` 首先加载 Tailwind 层顺序，详情见 [样式说明](../less-styles.md)。`src/components/ui/core-components.test.tsx` 使用 node 环境静态渲染，覆盖 Card 容器、异步按钮禁用、字段错误状态、关闭选择器的显示标签及默认单滑块；浏览器另验证交互和焦点。迁移不修改 API、持久化格式或节点执行协议。


## 本地恢复快照

本轮从会话修改记录和样式快照重建被还原的源码，保留 shadcn/Tailwind 统一与 11 个业务 Less 文件。完整恢复结果另存为本机 artifacts/code-recovery/recovered-state.json，该文件不属于应用运行时或接口协议。

快照的 files 为必填 Record<string, string>，键是项目相对路径、值是 UTF-8 文件正文；deleted 为必填 string[]，记录目标版本已移除的项目相对路径。恢复前保留当前工作区，核对文件范围再写回；不要将历史删除清单扩展到快照范围外。当前恢复结果还以 16 份 JavaScript/CSS 产物的 SHA-256 和实际类型、测试、页面检查验证。临时重建源码已归档到 artifacts/code-recovery/dist，避免被单测发现为第二套用例。


## 未使用导入维护

项目 tsconfig 使用 react-jsx；只有 JSX 而没有 React 命名空间、Hook 或类型引用时，不需要默认 React 导入。实际使用的 React.*、类型引用、导出引用和动态导入继续保留。维护时使用 TypeScript 的 RemoveUnused 引用分析，仅移除未引用的绑定，不排序全部导入或调整正文。

本次范围为 src、vite.config.ts 与 scripts 中的 TS/JS，排除历史 artifacts、依赖和构建产物。48 个文件删除 96 个未使用绑定，包括 cn、图标、旧功能引用和多余 React 导入；Less/CSS、字体、模块扩展等副作用导入保持原顺序。源码正文与副作用导入列表经过前后核对，类型检查、36 项测试与生产构建通过；16 份生产 JS/CSS 指纹保持一致。清理前正文与导入明细分别保存在 artifacts/unused-imports/before.json 和 removed.json，完整恢复快照同步刷新。

## Aideaon 共享源码

当前仍被使用的共享模块维护在 `src/shared/aideaon/`，统一使用 `@aideaon/*` 别名，保留 [Apache-2.0 许可证](../../src/shared/aideaon/LICENSE)。绑定与生产元数据使用 TypeScript；布局由 `canvas-layout/index.ts` 汇总导出。旧聊天画布计划执行、`canvasPlanProtocol.ts` 与对应别名已随无调用入口的模块删除。

`readCanvasHarnessOrigin` 支持当前的基础来源与 v2 层级来源。旧聊天画布计划的可选字段校验不再属于当前前端入口；旧结构化图片提示词解析器、编译器及整项共享包现已删除。

视角控制使用 `index.mjs` 和同目录 `index.d.ts`，其他三项别名使用 TypeScript。`server.fs.allow` 仅包含项目根目录；删除旧图片提示词包后，不再为它配置 CommonJS 转换、`zod` 路径映射或依赖预构建。CI 仅检出当前仓库，按 `npm ci`、`npm test`、`npm run build` 执行，不需要额外源码检出步骤。

当前仓库没有 `src/shared/aideaon/sharedModules.test.ts`；旧测试记录不能用作本次验收。当前节点创建、提示词编辑和图往返由 `nodeCapabilities.test.ts`、`graphDocument.test.ts` 验证；旧图片提示词转换测试已随转换器删除。浏览器与真实接口仍需另行验证。

当前验证：`npm run typecheck`、`npm test`（10 个文件、49 项）及关闭内置 Mock 的 `npm run build` 均退出 0，构建仍提示部分 JavaScript 包超过 500 kB。独立 Edge 在本机生产预览中确认图片与视频帧两种拖拽载荷均能创建画布节点，无页面异常；项目、流程及保存接口使用隔离模拟并阻止外部网络，未调用真实生成服务。首次临时浏览器夹具未提供流程数据导致节点等待超时，补齐流程夹具并等待加载后验证通过。GitHub CI 未远程执行，本地已验证其测试与构建命令。


`src/shared/aideaon/canvas-layout/index.ts` 不再导出文本内容尺寸估算，`textNodeSize.ts` 保持删除；默认展示尺寸统一在 `src/page/canvaspage/nodeSizes.ts` 维护。文本右下角拖拽已恢复，`TEXT_NODE_LIMITS` 统一维护最小 280×180、最大 1240×680，默认 460×360；通过既有 `GraphNode.size` 保存，不使用旧 inputs 尺寸字段。当前仓库未找到旧说明提及的 `src/shared/aideaon/sharedModules.test.ts`，不能把该历史覆盖描述作为本次已执行检查。尺寸投影、限制、拖拽历史、撤销重做及保存重载由 `src/page/canvaspage/graphDocument.test.ts` 覆盖，既有 Mock 测试使用去除手动宽高的样例。行为和页面验证重点见 [画布说明](../features/canvas.md#节点尺寸与文本拖拽)。


`scripts/node-size-removal-smoke.mjs` 要求 production 构建和独立预览，默认 `http://127.0.0.1:8896/muse`（可用 `WEB_BASE` 指定）；执行 `node scripts/node-size-removal-smoke.mjs`。脚本使用已安装 Edge，仅放行本机源，模拟图读取／保存和图片资源，由隔离 Edge 使用 MediaRecorder 生成横竖两段真实 WebM，返回给视频节点，验证浏览器原生比例排版；覆盖标题与尺寸位置、名称无编辑图标、Enter 或双击重命名、F2 不触发编辑及 Escape 取消、图片／视频节点无采纳或节点内上传按钮、素材横竖比例与父 DOM 紧贴、schema 文字与素材比例分离、缺尺寸素材、结果切换、媒体旧大尺寸无效、仅文本单选显示调整柄、文本编辑隐藏调整柄与内部滚动、真实拖拽放大和最小 280×180、画布缩放后的拖拽、空图片边界、分组包围及保存重载。拖拽沿用画布 16 单位网格吸附；保存时逐个核对所有节点（包括分组、输入／输出）的外框与 DOM 实测一致，并确认文本重载尺寸等于拖拽实际结果。截图输出 `artifacts/node-size-removal/desktop.png`；结束时关闭浏览器，预览由启动方关闭。验证生成的 WebM 可解码、可播放推进时间及原生视频比例，不覆盖任意用户视频文件、真实后端或生成接口。

脚本对浏览器录出的过短视频样本最多重试三次，再检查真实解码；手动保存按钮隐藏后，保存重载步骤调用现有 `window.silentSaveProject()` 并等待其完成。节点按钮断言覆盖主图片与主视频，图片候选图采纳入口还需靠源码检查或专项界面检查。


节点尺寸遗漏复查：`node-size-removal-smoke.mjs` 增加旧变体尺寸 1200×900 的候选展开/收起验证，候选卡片不读取旧变体尺寸，使用自身素材自然高度，并检查保存未重新写入尺寸快照。`scripts/measureGroupFit.mjs` 删除通过 React Fiber 读取 `manualSize / nodeWidth / nodeHeight` 的过时探测，输出继续保留 DOM 组框尺寸、子节点数量及边缘留白，删除 `groupData`。该诊断脚本需显式可用的 `PW_PROFILE`、项目/画布和本机服务，本次只做语法检查，不使用用户浏览器资料运行。

文本拖拽恢复后，尺寸脚本还检查调整柄的键盘聚焦和左右方向键各 16 单位的尺寸变化，确保键盘调整与鼠标拖拽共用限制及保存链路。此次实测和真实接口边界见 [画布说明](../features/canvas.md#节点尺寸与文本拖拽)。


`scripts/node-shell-smoke.mjs` 使用关闭内置 Mock 的 production 构建、已安装 Edge 和独立模拟接口，默认 `http://127.0.0.1:8896/muse`，可用 `WEB_BASE` 指定。执行 `node scripts/node-shell-smoke.mjs`，覆盖文本／图片／视频／音频的默认 2px 边框及 4px 内间距、单选、Control 多选、空内容、排队、生成、失败、成功状态，深色系统偏好下的固定浅色、schema 上下操作容器的计算样式，以及单节点复制后按鼠标位置粘贴与撤销；音频只保留顶部操作，脚本明确断言选中音频时无下方面板，下方面板样式比较仅涵盖图片与视频。截图输出 `artifacts/node-shell/desktop.png`。脚本仅放行本机源并在结束时关闭浏览器，预览由启动方关闭，不调用真实生成服务。`node-size-removal-smoke.mjs` 的媒体几何断言计入新外壳每侧 2px 边框和 4px 内间距，保留原有媒体比例、编辑、候选切换和保存重载覆盖。

## 图片提示词共享协议的当前用途

`canvasPlanProtocol.ts` 已随旧聊天计划执行删除；本轮进一步删除 `@aideaon/image-prompt-spec` 解析器、编译器及画布转换入口，Vite 和 TypeScript 对应别名与 CommonJS 配置同步移除。当前仅使用普通文本提示词，不解析或迁移旧 JSON 数据，见 [画布说明](../features/canvas.md#普通文本提示词)。定向验证使用 `npx vitest run src/api/client.test.ts src/page/canvaspage/nodeCapabilities.test.ts src/page/canvaspage/graphDocument.test.ts src/page/canvaspage/nodes/taskNode/richTextDocument.test.tsx src/lib/models/useModelOptions.test.tsx`，不代表真实生成服务验收。


## 统一聊天网络验证

Chat 的状态与网络协议使用 `src/page/canvaspage/chat/`、`src/api/chatStreamProtocol.test.ts` 等定向单测验证；生产页面入口使用带独立接口夹具的项目与画布冒烟脚本。已删除所有依赖内置演示项目或本地模拟会话的 Chat 浏览器脚本。测试夹具仅在测试中使用，应用请求统一访问真实接口。

### 历史统一聊天验证结果（清理聊天模拟器前）

- `npm run typecheck` 通过；聊天、mock、项目服务、请求与菜单相关 22 个 Vitest 文件共 68 项通过；修正新增测试夹具类型后，相关 3 项再次通过。
- `npm run build` 通过，仍有大于 500 kB 的产物警告。生产预览中单独执行现有路由夹具的画布段，画布懒加载、文本编辑保存、刷新、项目切换与动态入口通过，无页面异常和资源加载失败。
- 完整 `canvas-route-loading-smoke.mjs` 停在侧栏折叠按钮背景透明断言，未报告全脚本通过。聊天专项脚本一次在初始入口等待超时；独立检查入口可访问名称正常，重跑全流程通过。
- `chat-session-smoke.mjs` 的空目录、新建、运行锁、刷新恢复、新建前中断、关闭重开、原运行问答、中断失败／重试及应用内离开通过。真实后端、新接口契约、多浏览器同时使用和浏览器关闭期间的后台持续执行尚未验证。

### 项目创建与会话补充检查

首页、全部项目和 Studio 原有的首建表单共用 [useCreateStudioProject](../../src/lib/projects/useCreateStudioProject.ts)。回归时分别验证同一入口的同步防重、同名重试复用操作 ID、改名后生成新 ID、首页收起面板和项目页清空旧错误。首建表单以 `replace` 方式进入画布，另外两处保留普通导航。首页会话与空间素材新建画布另有准备步骤，仍走各自的流程。

本轮拆分后使用隔离接口对照新旧生产构建。项目目录的卡片、列表、翻页与改名共 10 组截图一致，搜索、续页、改名与删除的 17 次模拟请求顺序一致。单独挂载画布项目面板和 Dreamina 管理弹窗，两组截图一致，账号检查、导入、绑定、解绑、草稿保留和项目切换的 19 次请求顺序一致。画布首次加载失败后可重试，补齐会话 ID 不额外读取画布。保存逻辑用仓库六类模板样例及模拟请求检查了合并等待、快照排队、失败后恢复、切换画布后的归属保护和卸载清理。

定向测试新旧结果一致，263 项中 249 项通过。`cardBundleSave.test.ts` 的 13 项和 `projectService.test.ts` 的 1 项在修改前已失败。生产预览的 `project-creation-smoke.mjs` 通过。旧脚本 `project-default-session-smoke.mjs` 预期打开第一张画布，实测保留 URL 的第二张。`project-card-studio-smoke.mjs` 首次运行在旧版刷新等待处超时，独立复跑空会话场景两版通过。脚本仍查找已移除的首页“新建项目”弹窗，单独运行的改名场景也未取得预期会话 ID。两版均复现这些限制，不能据此认定完整脚本通过。

本次生产预览使用模拟接口，项目创建脚本通过。新旧构建运行 `project-mutations-smoke.mjs` 和 `project-agent-tabs-smoke.mjs` 均停在原有样式断言，项目列表行距实测 0px（脚本预期 4px），新建按钮图标实测 16px（脚本预期 25px）。另用相同模拟接口检查项目、Reel 和 Image 会话的取消、删除与列表刷新，两版均通过。

隔离 Edge 使用原有控件和共用组件分别渲染创作档案筛选栏、排序菜单、时间菜单及四种删除确认框。在 1200px 和 390px 宽度下，关闭动画和过渡后的 14 组静态截图一致。保留过渡时另核对菜单选择、取消、Escape、忙碌时阻止关闭以及焦点。空间页在新旧生产预览中均验证了主体删除取消、失败后重试，档案排序与时间组合筛选、取消、单项及批量移除。列表请求与选中状态另由 `ArchiveGallery.test.tsx` 和 `EntityCatalog.test.tsx` 覆盖。

`node scripts/project-creation-smoke.mjs` 要求 production 构建及预览，默认 `http://127.0.0.1:8898/design`，可用 `WEB_BASE` 覆盖。它使用 Edge 独立上下文、鉴权夹具及隔离项目接口，覆盖首页和项目页无弹窗直接创建「未命名项目」、UUIDv7、仅传 `operationId/name`、请求期间禁用入口且不提前跳转、同一操作重试、回执名称、首项 ID 和刷新后的画布及会话身份。首页首次创建模拟 HTTP 500，等“新建画布创作”按钮恢复后检查最近项目区域没有错误文案或警报。全部项目页首次创建模拟业务失败，检查原有错误提示。

原始回执使用 `version`，画布读取使用 `projectData`。项目标题可能先于会话绑定显示，脚本等待 Studio 补齐 `sessionId` 后核对完整 URL 参数，再展开 AI 对话检查会话恢复。缺少项目／画布 ID 的 `/studio` 检查错误入口。脚本不验收真实后端。


定向 Vitest 可运行 `src/api/projectChat.test.ts`、`src/api/client.test.ts`、`src/page/canvaspage/chat`；当前用例覆盖项目绑定、聊天引用和接口字段。

2026-11-09 补充清理验证：类型检查、20 个定向文件的 58 项测试和 production 构建通过；最后删除旧 AMF Mock 占位后，相关 15 项测试复测通过。`project-creation-smoke.mjs` 的三个入口与 `chat-session-smoke.mjs` 均通过。另用隔离生产夹具检查画布模块加载、动态文本编辑器、保存刷新及空会话入口通过；这属于加载回归，不代表本轮修改了画布逻辑。构建仍有超过 500kB 的分包提示，真实后端未联调。

本轮检查了超过拆分阈值的项目页面及聊天组件：改动集中于现有创建状态、既有会话 Hook 和 Skill 锁，没有新增完整业务区域，继续复用已有拆分，未扩展到画布主体重构。


`VITE_MUSE_CANVAS_CHAT` 已从本地设置删除，源码不读取此开关，不能再启用普通 AMF 分支。问答专项测试覆盖缺失身份、无效答案、原卡片标签回显和过期状态；会话浏览器脚本还检查回答不增加用户气泡，并展开原运行过程查看答案。

2026-11-09 最终聊天清理验证：类型检查、22 个定向文件的 69 项测试通过；补充只读卡片正文后相关 7 项测试复测通过。production 构建通过，仍提示部分包超过 500kB。`chat-session-smoke.mjs`、`chat-composer-smoke.mjs`、`chat-menu-smoke.mjs` 均通过。隔离生产夹具验证模块初始化、动态文本编辑／保存／刷新、导航及空会话入口通过，无未捕获页面异常；夹具未覆盖的部分请求仍返回 404，不能据此宣称完整网络检查通过。功能／工程文档相对链接和 UTF-8 检查通过。真实后端未联调。


## 真实聊天会话联调

应用内置 Mock 模式及模拟会话已退役；Chat 使用创建回执或 Studio URL 中的后端会话身份，旧详情入口仍读取服务端绑定。前端不创建独立聊天会话，实际身份需在后端联调中确认。

聊天与画布资产上传统一访问真实资产接口；浏览器没有假资产、假会话或模拟任务响应。静态部署需提供同源 API 转发和有效 Token。



本轮验证（2026-11-09）：`npm run typecheck` 通过；最终定向 Vitest 共 25 个文件、80 项全部通过，范围为 `src/api/mock/{backend,museCanvas,projectChat}.test.ts`、`src/api/{chatStream,client,assetsUpload}.test.ts` 及聊天目录。首轮旧用例仍期望 Blob 直通和浏览器完全不写任何 Mock 数据，已修正为聊天拒绝 Blob、只禁止模拟聊天缓存；后续全部通过。浏览器发现刷新时内部画布 URL replace 被当作主动离开，聊天守卫已按当前加载画布放行该同步，并增加导航单测与开发／静态 SSE 实测。

历史验证记录（会话 GET 接入前）：`chat-session-smoke.mjs`、`chat-real-backend-smoke.mjs`、`chat-menu-smoke.mjs`、`chat-composer-smoke.mjs` 当时在独立 dev:mock 服务通过；前两项又在 build:mock 预览通过，验证旧固定身份和 SSE 生命周期。Mock 和 production 构建当时通过，仍有大于 500kB 分包提示。该结果不能代表当前会话 GET 改动已通过浏览器验收。

上述测试均使用独立网络夹具，未调用真实生成或上传服务，不能替代后端鉴权和协议验收。画布加载／保存、canvasStore、媒体落图实现及“优化文案”按钮本轮未改动。新增 TSX 仅为小型导航 Hook 测试 Harness，没有新增页面业务区域。当前 dist 为最后一次 production 构建。


### 单会话入口验证

`useProjectChatSessions.test.tsx` 覆盖共享项目详情、有效画布后创建会话、空目录会话、失败重试及过期响应；`mock/projectChat.test.ts` 只验证项目画布归属，不再模拟 Chat 首会话。当前聊天标签与历史回归见下方 2026-11-10 记录。

`node scripts/project-default-session-smoke.mjs` 默认连接生产预览 `http://127.0.0.1:8911/muse`，可用 `WEB_BASE` 覆盖。独立浏览器夹具验证 URL 第二画布回到首画布、会话 GET 返回 ID 用于历史与活动查询、一次项目详情读取、空目录会话可聊天和空画布不进入；不向真实服务生成或创建。生产预览还可运行 `scripts/project-creation-smoke.mjs` 验证直接创建失败后重用 UUIDv7、成功直接导航画布。

本次会话 GET 接入验证（2026-11-09）：最终源码的 `tsc --noEmit`、7 个定向测试文件的 30 项测试、production 构建及七个相关脚本的 `node --check` 均通过。最新源码的 Mock 开发服务运行 `chat-real-backend-smoke.mjs` 和 `chat-session-smoke.mjs` 通过；会话请求时序收窄前的 Mock 构建与其预览下的 `chat-composer-smoke.mjs`、`chat-menu-smoke.mjs` 通过；production 预览的 `project-default-session-smoke.mjs` 三个场景通过。夹具模拟会话 GET 和聊天服务，未验证真实后端返回格式、会话复用策略或真实生成。构建仍提示部分分包超过 500kB。

本次单会话入口验证（2026-11-09）：类型检查与 `git diff --check` 通过；聊天和项目绑定定向测试 20 文件、65 项通过，项目保存 Mock 测试单独运行 1 项通过。保存测试与构建并行时曾触发 5 秒超时，隔离重跑通过，未修改超时配置。production 与 mock 构建均通过，保留现有大分包提示。

生产预览通过首项入口三种场景、三个项目创建入口重试，以及工作区路由／文本保存／刷新／项目切换验证。路由回归发现的旧 blocker 继续执行问题已修复并补单测；一次侧栏样式动画断言提前失败，串行重跑通过。开发 Mock 与静态 Mock 的聊天网络分流、SSE 生命周期检查通过；开发环境另外通过附件和 Skill／模式／模型控件脚本。浏览器验证使用隔离接口夹具，不代表真实后端项目契约、权限或生成服务已验收。

本次对大组件的调整限于移除会话管理传参、共用绑定和项目入口协调；展示继续使用独立的 `ChatSessionHeader`／`ChatCompactEntry`／`ProjectCard`，绑定状态仍放在现有 Hook，没有新业务区域堆入大组件，也未顺带重构节点、附件或布局。

### Chat 新协议夹具迁移

2026-11-10：chat-session-fixture.mjs、chat-smoke-fixture.mjs 改为 sessionId/requestId、历史 activeRun、initial 后 segment，以及无 runs 路径的 events/resume/abort。chat-session-smoke.mjs 的断线请求顺序改为 memory/context → events；权限失败改为拦截历史接口。此次仅检查语法，未执行完整 Chat 浏览器回归，其他旧脚本的历史通过记录不能证明新协议可用。

## 2026-11-10 Chat 新协议分阶段实现

本节是当前实现与验证入口；前面带日期的历史记录不代表本版行为。对应功能说明见[Chat](../features/chat.md)、[项目绑定](../features/projects.md)、[媒体画布](../features/canvas.md#chat-媒体结果节点)。

1. 协议阶段：SSE 白名单与字段校验，requestId 回显、segment 身份、完整 result、done 终态；删除旧 lifecycle、额外模型字段与重复请求路径。
2. 会话阶段：浏览器 v3 目录、草稿、模型与问答草稿；关闭保留历史，后台订阅继续，真实 runId 与原请求取消绑定；统一历史恢复、待确认请求日志及手动幂等重试。
3. 媒体阶段：公共任务结果、同任务单节点全部结果、主结果保持、删除抑制、手动加入与保存补偿；复制／导入解绑；删除子代理树、隐式提示词和无调用方代码。
4. 验证阶段：类型检查、全量单测、生产构建及独立浏览器夹具；不调用真实生成服务。

浏览器脚本：`chat-session-smoke.mjs` 验证刷新、断流、问答、停止失败重试及导航；`chat-tabs-smoke.mjs` 验证输入与 Agent 模式隔离、关闭运行标签、历史重开及刷新恢复；`chat-composer-smoke.mjs` 验证模型参数、Skill 和窄屏；`chat-real-backend-smoke.mjs` 验证开发 Mock 中 Chat 仍走专用网络协议（名称不代表访问真实生成服务）；`project-default-session-smoke.mjs` 在 production 预览验证首画布、空绑定与目录复用。脚本使用独立浏览器身份、拦截业务接口，仅放行本机服务。

本轮已验证：类型检查通过；全量 Vitest 53 个文件、228 项通过；生产构建通过（仍有大分包提示）；chat-session、chat-tabs、chat-composer 和 production 的 project-default-session 浏览器回归通过。所有浏览器夹具只证明本地交互及协议消费，真实 BFF、真实资产生成和跨设备恢复未联调。

最终结果：`tsc --noEmit -p tsconfig.json` 通过；Vitest **54 个文件、231 项通过**；production 构建通过，仅保留既有大分包提示。`chat-session-smoke.mjs`、`chat-tabs-smoke.mjs`、`chat-composer-smoke.mjs`、`chat-real-backend-smoke.mjs`、`project-default-session-smoke.mjs` 均通过。浏览器检查中修复了项目详情／画布身份相互等待和模型目录先于标签到达时未初始化选择的问题。文档 UTF-8、引用和 diff 空白检查已完成；未提交 Git，保留任务开始前的工作区修改。

## Chat 第 1、2 阶段验证入口

以下阶段记录保留当时的实现与验证结果。2026-11-14 已按界面需求删除顶部 `ChatSubmissionNotice` 组件及操作入口，恢复 AI 对话 Sheet 的右上角关闭按钮；普通发送为一次点击提交当前输入，待确认／损坏记录在同一次会话锁内直接替换，不弹确认框、不要求二次点击。发送前的 `memory/context` 自动核对现已移除，运行冲突由 chat 的 409 响应及原恢复链路处理，正常历史加载与恢复保留。历史记录中对提交提示区、确认交互及发送前核对的描述不代表当前行为，现状见[聊天说明](../features/chat.md)。底层提交锁、保存与恢复能力继续复用。

手动确认的遗留实现已一并删除：`useChatSend` 的独立清理、确认状态和旧附件恢复动作，控制器对应导出，以及附件落图的强制恢复参数均不再存在。过期原请求的重试测试只核对重试限制；当前内容的一次点击发送、自动清理与运行保护继续由现有发送及恢复用例验证。

发送前画布保存已整体移除：`useChatSend` 不再调用 `silentSaveProject`，普通消息、文本附件、已上传媒体和已有节点引用均在本地准备及校验后直接请求 chat，不检查画布 dirty，也不由发送流程请求 `/api/flows` 或其他画布保存接口。独立画布／媒体结果保存及其版本保护继续保留。隔离浏览器入口为 `node node_modules/vitest/vitest.mjs run scripts/chat-send.browser.test.ts`，独占本机 8899 端口，在虚拟宿主中使用真实 `ChatCompactEntry`、发送 Hook、API 封装和 SSE 运行器；服务端响应及全局保存宿主由夹具隔离。四种消息均检查网络只有 chat、museRefs 保留原类型和数量，409 后按 chat → history 顺序；错误调用保存入口会被失败夹具捕获，其他未预期业务请求全部隔离，不访问真实生成服务。该本地测试按仓库命名规则被 Git 忽略，执行通过不代表已纳入版本控制；真实后端对未持久化引用的读取未联调。

2026-11-10 后续阶段修复以[聊天说明](../features/chat.md)为当前行为依据。`chatRecoveryStorage.test.ts` 覆盖单记录受理、完整请求和展示校验、持久化失败、损坏隔离与媒体删除标记保护；发送、取消、流处理、历史恢复测试补充 502、过期处理、迟到响应和失败上限等场景。

历史脚本 `chat-submission-recovery-smoke.mjs`（现已删除），在独立 Mock 开发服务运行，使用 `WEB_BASE` 指定页面，默认 `http://127.0.0.1:8937/muse`。它验证 502 后保留原请求、刷新不自动重发、原 payload 重试、新草稿保留、超过 24 小时的确认入口、损坏记录处理及后续正常发送；所有 Chat 响应由浏览器夹具提供，不触发真实生成。该脚本需要 Mock 项目数据，生产预览仍使用 `project-default-session-smoke.mjs` 验证模块初始化和页面加载。

测试与构建继续使用已安装依赖，不升级包。备份源码放在被忽略目录时应使用非 `.test.ts/.test.tsx` 后缀，避免 Vitest 重复发现历史快照。第 3 阶段多窗口协调及后续媒体竞态、历史分页不属于本阶段验收。

本阶段最终验证：`npm run typecheck`、全量 Vitest **55 个文件、259 项测试**、`npm run build` 均通过。独立 Mock 服务下 `chat-submission-recovery-smoke.mjs`、`chat-session-smoke.mjs`、`chat-tabs-smoke.mjs` 通过；其中会话脚本新增“回答已受理但返回 503”场景，验证查询历史恢复而不重复回答。最终 production 构建的 `project-default-session-smoke.mjs` 三种入口场景通过。三个本次新增／修改脚本的 `node --check`、UTF-8 和 diff 空白检查通过；浏览器使用隔离接口夹具，未访问真实生成服务，不能替代真实 BFF 联调。构建仍有既有的超过 500 kB 分包提示。

展示层把待确认／损坏／保存失败的交互抽为 `ChatSubmissionNotice`，大组件只负责传入状态和动作；媒体结果区只增加存储异常提示，不拆改无关的列表布局。相对本任务开始时的工作区快照修改 26 个已有文件、新增 3 个文件，没有删除整份文件；此前已有的新协议修改和文件删除保留。本次删除旧存储分类读写、重复运行身份转换分支、无用发送参数和内联提交提示，未增加旧协议回退或数据迁移。

## Chat 第 3 阶段：同浏览器多窗口协调

实现入口为 `chatWindowSync.ts`、`useProjectChatSessions.ts`、`chatRuntimeStore.ts` 和现有提交／取消／恢复链路；功能与存储分类见[多窗口协调](../features/chat.md#同浏览器多窗口协调)。原生 Web Locks 提供互斥，storage 事件只负责通知；未新增依赖、协议兼容、领导窗口或租约轮询。浏览器机制参考 [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) 与 [storage 事件](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event)。

新增 `chatWindowSync.test.ts` 和仅用于测试的 `chatWindowSync.testUtils.ts`，覆盖命令拒绝排队、短事务串行、异常释放、无锁环境阻止操作、存储事件过滤、草稿字段合并、受理清空保护及存储冲突。恢复测试补充迟到空闲响应不能清除新运行；取消测试补充旧窗口不能停止新运行。测试替身不进入生产回退路径。

历史脚本 `chat-multi-window-smoke.mjs`（现已删除），默认使用独立 Mock 服务 `http://127.0.0.1:8937/muse`，支持 `WEB_BASE` 覆盖。两个同源页面共享一个隔离浏览器上下文和 HTTP/SSE 夹具，验证首次创建只调用一次、并发新建不丢目录、草稿／模式／问答选择同步、并发发送／停止／回答只发一次请求、关闭发起窗口及刷新后由另一窗口继续观察与停止。`chat-session-smoke.mjs` 的未知回答断言改为等待实际历史查询，避免服务端刚接收回答时提前断言客户端已经完成恢复。

本阶段曾为生成结果面板增加外部存储订阅；该面板及专用订阅、revision 状态和手动加入函数已于 2026-11-14 删除，共享多窗口协调与媒体自动处理流程保留。当时没有新增 JSX 业务区域；较大的控制器只接入命令协调，未拆改无关界面。删除单窗口初始创建 Promise Map、目录基于旧内存快照覆盖写入、整份草稿覆盖写入以及控制器中重复创建取消意图的调用；未删除整份文件。画布多窗口保存、媒体竞态及历史分页仍属后续阶段。

验证结果：全量 Vitest **56 个文件、268 项通过**；双窗口脚本、单窗口 `chat-session-smoke.mjs`、`chat-submission-recovery-smoke.mjs`、`chat-tabs-smoke.mjs` 和生产预览的 `project-default-session-smoke.mjs` 三种入口场景通过。所有浏览器验证使用隔离网络夹具，没有调用真实生成服务；真实 BFF 对多路 SSE 的行为仍待联调。既有生产分包大于 500 kB 的提示未在本阶段治理。

最终类型检查、生产构建通过；末尾补充人工清理／保存的作用域检查后，发送 Hook 的 16 项测试再次通过。UTF-8、Markdown 相对链接、两个变更浏览器脚本的语法及 diff 空白检查通过。相对此阶段开始时的快照修改 24 个文件、新增 4 个文件，没有整份文件删除；保留此前所有工作区改动，未提交 Git。

## Chat 第 4 阶段：媒体竞态、删除历史与保存回执

本阶段通过 `updateMediaEntry` 合并最新日志，使用独立 media-intent 记录用户删除／恢复、saveAttemptId 核对保存回执；同任务查询和同画布投影分别互斥。媒体挂载版本由 `useChatRunRecovery` 激活和销毁，离开画布后旧查询不能写入再次挂载的画布。行为和字段见[媒体与画布](../features/chat.md#媒体与画布)，服务端整图版本校验沿用原实现，不提供自动合并或强制覆盖。

新增 `canvasStore.chatMedia.test.ts` 使用真实 store 验证删除、撤销新增、撤销删除、重做和仅移动位置的差异；媒体测试补充旧 running 响应与新成功事件交错、补查、完整资产缓存、主结果 assetId 保持、重复恢复零保存、保存失败重试、旧回执隔离、缺日志删除、旧按钮快照、超时迟到成功及同画布重新挂载保护。存储测试覆盖两个任务同时登记不丢失日志。

历史脚本 `chat-media-consistency-smoke.mjs`（现已删除），默认 `WEB_BASE=http://127.0.0.1:8937/muse`，仅用于 Mock 开发服务。脚本通过页面实际请求的规范模块 URL 访问真实 store 和媒体入口，避免 Vite 的 /src 与 /@fs 别名产生独立实例；不能在生产预览上执行这个源码入口脚本。它验证真实落图与保存、全部结果、主结果保持、重复事件不增加保存或撤销记录、删除后不重建、撤销／重做和界面手动加入。公共任务查询使用本地夹具，图片使用内联测试像素，不调用生成服务。

最终验证：`npm run typecheck`、全量 Vitest **57 个文件、281 项测试**、`npm run build` 通过；媒体一致性浏览器脚本、双窗口回归及生产预览 `project-default-session-smoke.mjs` 的三个入口场景通过。构建仍提示既有分包超过 500 kB。Mock 保存不校验 baseUpdatedAt，真实 BFF 的冲突响应仍需联调，不能把本地夹具通过视为服务端并发协议验收。

本阶段删除旧整项日志覆盖入口 `writeMediaEntry`、手动加入回写旧快照、历史任务伪造当前 emittedAt、重复事件无条件更新节点／保存，以及仅在已有日志时才记录删除的分支。相对本阶段开始的快照修改 15 个文件、新增 2 个文件，无整份文件删除。维护对应中文注释和说明，未新增依赖或兼容协议，未提交 Git。媒体结果组件只调整存储订阅范围，未增加独立 JSX 区域。

## Chat 第 5 阶段：默认历史窗口

2026-11-11 将历史默认值集中在 `src/api/memory.ts`：调用方未指定时显式发送 `recentConversationLimit: 20`，显式传值仍校验 1–200 整数。删除恢复 Hook 与待确认提交核对两处固定 200 条参数，不改变 activeRun 判断、消息合并或浏览器存储格式。用户确认游标分页契约尚未确定，因此本轮范围为默认窗口；字段和后续接入条件见[历史说明](../features/memory.md)。

扩展现有 API 测试覆盖实际请求默认值、显式边界值和非法值；恢复测试覆盖历史为空但 activeRun 存在的情况。`chat-session-fixture.mjs` 校验请求条数并按会话返回最近窗口；`chat-session-smoke.mjs` 注入 24 条历史，验证最近 20 条的显示和服务端顺序，同时继续验证断流恢复、问答响应丢失及中断链路。运行前需启动隔离 Mock 服务并设置 `WEB_BASE`，沿用已安装 Edge 和本机 HTTP/SSE 夹具，不调用真实生成服务。

实际验证：`npm run typecheck` 通过；定向 Vitest 的 `chatStream.test.ts`、`useChatRunRecovery.test.tsx`、`useChatSend.test.tsx`、`chatMessageState.muse.test.ts` 共 **4 个文件、36 项测试通过**。首次 Vitest 因沙箱禁止 esbuild 子进程报 EPERM，经权限流程重跑后通过。隔离 Mock 下 `chat-session-smoke.mjs` 和 `chat-multi-window-smoke.mjs` 均通过；两个修改脚本的语法、UTF-8、Markdown 相对路径与 diff 空白检查通过。本轮未改构建配置或模块组织，按影响范围执行定向验证，未重跑全量单测及生产构建，也未连接真实 BFF。

相对本阶段开始的备份修改 12 个文件，没有新增或删除整份文件；删除的是两处固定 200 条参数及其旧测试预期。中文注释和请求字段说明已同步，没有增加兼容分支或依赖。TSX 改动只涉及恢复／提交测试，没有新增组件或 JSX 业务区域，保留既有界面拆分。

## Chat 后续复查：完整历史响应与超时结果恢复

2026-11-11 继续检查恢复、存储和媒体链路，修复两处已通过失败用例复现的问题：历史消息转换前清理运行／取消记录，以及缺少错误码的同状态历史重放覆盖 timeout 并停止轮询。`memory.ts` 校验历史数组和消息基础字段；`useChatRunRecovery` 先转换消息再提交恢复状态；`museCanvasMedia` 合并同状态已知错误信息和事件时间，不将上一状态的信息带到新状态。具体边界见[聊天说明](../features/chat.md)和[历史说明](../features/memory.md)。

新增用例包括 5 种损坏历史窗口、消息转换失败保留原运行与取消意图、timeout 历史重放后仍查询迟到成功；修复前 7 项均失败，修复后与既有用例一同通过。删除缺失消息数组自动回退为空数组的分支，以及同状态媒体事件无条件覆盖已知细节的行为。未新增协议、兼容层、依赖或 JSX 区域。

实际验证：`npm run typecheck` 通过；`chatStream.test.ts`、`useChatRunRecovery.test.tsx`、`museCanvasMedia.test.ts`、`useChatSend.test.tsx` 共 **4 个文件、58 项测试通过**；隔离 Mock 下 `chat-session-smoke.mjs`、`chat-media-consistency-smoke.mjs` 均通过。UTF-8、文档相对路径与 diff 空白检查通过。按本轮影响范围执行定向验证，未重跑全量单测或生产构建，未调用真实生成服务。相对本轮备份修改 9 个文件，无新增或删除整份文件，保留既有修改；游标分页继续等待已确认缺失的后端契约。

## Chat 需求范围与当前待办

2026-11-11 用户明确不需要整张画布的多人协同合并。该项从后续待办和验收范围中排除，不再作为“尚未实现、需要补齐”的能力。历史阶段记录中的多窗口协调与媒体并发处理，指已实现的 Chat 和结果保存逻辑，不代表整图协同合并计划。

继续保留同浏览器多窗口 Chat、`baseUpdatedAt`／409 保存冲突保护、`silentSaveProject` 串行保存与 dirty 校验、媒体查询／日志／落图互斥以及保存回执保护。需求边界见[聊天说明](../features/chat.md)与[画布说明](../features/canvas.md)。此前范围澄清仅更新文档；后续单会话与输入简化见本文末节。

当前剩余事项：

- 后续 V2 补齐以第一、第二和[第三阶段](#chat-v2-异常恢复与草稿保护第三阶段)记录为准；模型、问答互斥、媒体错误详情和运行错误分层已完成；草稿保存能力现已按最新需求删除。
- [x] 历史游标分页：v2 已明确 size/cursor 与 items/nextCursor/hasMore/total，已接入默认 20 和向前加载；真实整轮边界仍需联调。
- [ ] 损坏媒体记录的人工修复入口：当前保留损坏原文并隔离，尚未提供界面修复操作。
- [ ] 真实后端联调：验证真实生成结果、多路 SSE、断线续接、取消／回答及画布版本冲突。
- [ ] 真实 v2 上线验收：前端隔离检查与真实 BFF 联调分开记录，不能用前者替代后者。
- [ ] Entity 整组卡结构和身份：组节点／主卡引用及复用键待确认。
- [ ] 任务上游自动连线：公共任务结果 DTO 待确认。
- [ ] 按 agent 类型禁用 Skill：目录契约待确认，不从 executionType 推断。

跨设备恢复和 Agent 手动选择模型继续按用户此前约定暂缓，不因本次范围澄清扩大第一版开发内容。
## Chat V2 运行正确性补齐：第一阶段

本节记录 2026-11-11 后续审查确认的第一阶段范围，不将下方此前的 V2 协议接入阶段误认为全部产品能力已经完成。当前只补运行正确性；保留既有多窗口 Chat、画布版本与保存保护，以及工作区原有修改和 `.gitignore` 测试忽略规则。没有新增依赖或旧协议兼容。

| 本次完成范围 | 实现入口和约束 |
| --- | --- |
| 提交阶段与恢复 | chatRunRecovery / useChatSend / chatReferencePreparation：新增 preparing、canvas_saved、posting 及独立 conflictRunId；POST 前必须持久化阶段。重试复用原 UUID、payload 和节点 ID；未发出的缺失附件节点可二次确认恢复，可能已发出的记录不允许借此重建 |
| 引用有效性 | 保存后只校验，不再落图；核对存在性、类型和当前媒体主结果，禁止 blob/data。上传节点内部状态为 success；手动固定引用预览随主结果变化；视频读取不先过滤数组导致索引错位 |
| 首页与分页连续性 | chatMessageState / useChatRunRecovery / useChatHistoryPages / chatRuntimeStore：一次更新消息、游标与 historyRevision；无交集时重建连续窗口，活动流正文优先；旧版本或旧游标分页响应不写入、不落图、不调整滚动 |
| 409 指定运行核对 | 新增 useChatConflictRun：目标与当前 activeRun 分开；通过 V2 events 完整消息在提交提示区独立展示，按 ID 替换，结果也进入既有媒体核对链路。events 没有 initial，不据此猜测 requestId 受理，不自动 POST |
| 终态解锁 | museCanvasRun：续接 done 的清理事务等待原提交锁，核对运行身份后清理指针与取消意图，再解锁输入；不采用普通观察写入的忙锁跳过策略，不清除后来运行 |

本轮删除的是局部逻辑，没有删除整份已有文件：删除 historyInitialized，删除无交集历史直接拼接及首页只初始化一次游标的分支，删除 409 清除原提交并冒充 activeRun 的分支，删除保存后再次落图，删除上传节点错误的 succeeded 状态，删除先过滤视频结果再取主索引的 readCanvasNodeVideoResults 辅助函数。referenceNodes.inserted 保留为明确的“内存插入事实”，不再承担保存阶段判断；V2 到内部 store 的适配器继续保留。

展示区复用 ChatSubmissionNotice 与 ChatBubble；独立冲突核对副作用抽为 Hook。AiChatDialog 和较大控制器只增加明确的数据及回调接线，未增加新的内联业务区域，因此不顺带拆改其他 JSX、Portal、焦点及原有布局。新增文件头、修改函数及异步时序的中文注释与聊天、记忆、画布、状态目录说明同步维护。

验证入口：chatRecoveryStorage、chatReferencePreparation、useChatSend、chatMessageState.muse、useChatHistoryPages、useChatRunRecovery、museCanvasRun 和新增 useChatConflictRun 测试。用例覆盖阶段持久化失败阻止 POST、posting 不降级、旧记录隔离、节点删除及显式恢复、类型改变、主结果索引、首页断档、Store 先于 React 更新时的迟到页、目标运行归属、跨作用域回调和终态锁竞争。

浏览器脚本 `chat-submission-recovery-smoke.mjs` 新增附件恢复与 409 首页外目标；`chat-session-smoke.mjs` 明确等待浏览器消费 initial 后才刷新已受理运行，并在失败时输出隔离夹具状态。服务端收到 POST 不能证明前端已持久化 initial；在此前刷新属于未知提交，应用继续保留人工核对保护，不以放宽业务判断迁就测试。

第一阶段后的事项（第三阶段状态已更新）：

- [x] 模型素材数量及参数合法性统一校验，按唯一 nodeId 的当前主结果计数；见下方第二阶段。
- [x] 追问自定义答案与选项的互斥处理；见下方第二阶段。
- [x] 媒体相同状态但错误详情变化的更新；第三阶段完成。
- [x] 错误来源区分、草稿持久化失败重试、格式失效 Skill 草稿隔离及明确移除；第三阶段完成。
- 已取消：未发送输入不再持久化，不需要草稿损坏修复或跨窗口输入合并入口。
- [ ] TXT/Markdown 首尾内容保留、资源地址拼接及耗时字段边界等剩余明确项。
- [ ] Entity 整组结构、任务上游连线 DTO、按 agent 禁用 Skill：契约未定，继续独立待办。
- [ ] 真实 BFF V2、真实上传、游标稳定性及后端保存版本冲突联调。

跨设备恢复、Agent 手动模型及大文本存储迁移未纳入第一版；整张画布的多人协同合并明确不需要，不作为剩余事项。

本阶段最终验证：

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。
- `node node_modules/vitest/vitest.mjs run`：**58 个文件、312 项通过**，包含终态锁竞争及引用主结果回归。首次启动曾受沙箱 spawn EPERM 限制，按权限流程重试已安装工具后完成，没有安装依赖。
- `node node_modules/vite/bin/vite.js build --mode production` 最终重建通过；仍有既有大于 500 kB 的分包提示。
- 独立 Mock 服务 `127.0.0.1:8951/muse`：扩展后的 chat-submission-recovery-smoke 通过；chat-session-smoke 在修正已受理刷新前提后连续三次通过；chat-multi-window-smoke 在终态修复后通过。早期浏览器失败促成终态清理修复及测试前提明确，没有通过放开未知提交保护绕过失败。
- 最终 production 预览 `127.0.0.1:8952/muse`：project-default-session-smoke 的 multiple、empty-sessions、empty-canvases 均通过，无 pageerror。此项证明生产入口初始化，不代表真实后端全链路。
- 两个变更脚本的 `node --check`、`git diff --check` 通过（Git 仍提示工作区已有 LF/CRLF 转换）。`.gitignore` SHA-256 与任务开始时一致，新增测试仍受原忽略规则约束，未强制加入版本控制。

所有浏览器业务调用均使用隔离接口夹具，没有调用真实媒体生成；未执行真实后端发布或创建 Git 提交。

本轮 5 份说明文档的 UTF-8 与相对文件链接检查通过，修改的源码、测试和脚本 UTF-8 检查通过；独立 Mock 与 production 预览服务均已关闭。

## Chat v2 分阶段实现

本节是 2026-11-11 优化契约的当前实现；上方带日期的 v1 阶段记录仅作历史验证依据。新协议不代表真实 BFF 已上线，应与后端同步发布。

| 阶段 | 代码与行为 | 验证入口 |
| --- | --- | --- |
| A 协议与运行 | museChatProtocol 定义新请求、历史及 SSE；message 全量替换、todo.runId、无 pending 媒体、tasks.taskId、done 取消 | chatStreamProtocol、chatStream、museCanvasRun 测试 |
| B 提交与引用 | canvas 身份必填；先保存待确认提交及 referenceNodes，再落图、保存、POST；新提交新节点，重试复用；TXT/Markdown 不拼正文；多 Skill 全部发送 | chatReferencePreparation、useChatSend、museRefs 测试；composer 冒烟 |
| C 追问与历史投影 | questions/answers 统一；保留原题目 ID；扁平 tool/生成资产/todo/追问投影；useChatAskSubmission 独立管理过期和跨窗口提交 | AskUserTraceRow、askUserPrompt、chatMessageRuntime；session/multi-window 冒烟 |
| D 完整消息接回 | 刷新先历史；未刷新断线直接 events，内存 afterMessageId；正常接回不查历史；失败核对后等待用户重试 | museCanvasRun、useChatRunRecovery；session 冒烟 |
| E 历史分页 | 默认 size=20，游标前插、按 ID 去重、保留阅读位置和实时消息；翻页不解锁；不裁剪整轮页 | useChatHistoryPages；session 冒烟 |

删除旧正文附件拼接与截断、单题 answer 和顶层 question/options 路径、单 Skill 状态、旧 uiSnapshot 历史解码、按 URL 聚合引用、devChatSession（含原测试）、无调用方 Blob 引用上传缓存及其测试。共用内部 store 的 turnId/pending/counts 仍是内部展示结构，由单向适配器计算；不构成旧网络协议支持，也不改变普通任务服务 DTO。

较大的控制器本次拆出追问提交 Hook，分页另有独立 Hook；消息、问答、结果区延用已有组件。AiChatDialog 仅接入组合结果和少量顶部分页入口，没有新增完整业务区域，未顺带重构无关布局。没有新增依赖。已有多窗口 Chat、媒体删除抑制和画布版本／dirty／保存回执保护保留；不实现整图协同合并。

该阶段曾使用已退役的本地 Mock 服务验证 Chat v2；本次移除该运行模式后，需改用生产预览和脚本隔离接口夹具复查。

实际最终结果在本节末尾记录；失败检查修正后需重跑，不把旧阶段通过计入本次验收。
本轮最终验证：

- 类型检查通过；全量 Vitest **57 个文件、297 项通过**（清理无调用方的 2 项 Blob 解析测试，新增节点持久化和完整消息游标边界用例）。
- 最终 production 构建通过，仍有既有超过 500 kB 分包提示。
- 隔离 Mock 浏览器：chat-session-smoke、chat-composer-smoke、chat-multi-window-smoke、chat-submission-recovery-smoke、chat-media-consistency-smoke、chat-tabs-smoke 均通过。composer 额外验证两个 Skill 全量提交、重新打开保持选择，以及 TXT 先创建节点而 prompt 不拼附件正文。
- 最终 production 预览：project-default-session-smoke 的 multiple / empty-sessions / empty-canvases 三种入口通过，无 pageerror。
- 六个变更脚本的 node --check 通过；git diff --check 无空白错误（仍提示工作区已有 LF/CRLF 转换）；新增业务模块的文件说明和具名函数中文注释已检查。

真实上传、真实 BFF v2、整轮分页游标稳定性和后端图版本拒绝未验收；前端隔离夹具不替代联调。BFF Todo 适配和原文后段旧 answer/aborted 示例冲突需后端按 v2 定稿核对。没有安装依赖或创建 Git 提交，保留任务开始时工作区已有修改；本节删除清单仅描述本轮清理，不把此前已有删除重复算成本轮产出。
工作区当前 .gitignore 忽略未跟踪的 *.test.ts/tsx，本轮保留该规则；新增定向测试仍在本地并已执行，git status 默认不会列出这些文件。后续整理提交时需显式处理测试文件归档，不能仅凭 status 列表认为测试已经随提交保存。UTF-8 和 Markdown 相对文件链接检查通过；两个本轮创建的临时服务已关闭。
末尾补齐用户气泡的无 range 引用名称展示后，类型检查、发送／历史投影／完整消息续接 **3 个文件、29 项定向测试** 再次通过；composer 浏览器脚本新增“引用节点”名称断言并通过。生产产物重新构建，生产预览三项入口复核通过。本轮全量 57／297 在该小范围展示补齐前通过，最终改动由上述定向检查覆盖。

## Chat V2 模型与输入校验：第二阶段

2026-11-11 接续运行正确性第一阶段，完成已明确的素材数量、模型／能力可用性、参数合法性和追问输入互斥。仅使用 V2，保留已有修改、多窗口 Chat、画布保存保护及 `.gitignore` 测试忽略规则；没有新增依赖或持久化字段。

| 完成范围 | 实现入口和约束 |
| --- | --- |
| 素材统一计数 | 新增 `chatModelValidation.ts`：按唯一 nodeId 当前主结果计 1 份；同节点多次引用不重复，多结果不展开，不同节点同 URL 分别计数；text 不占媒体数。分项与 total 同时校验，空 materials 不接受媒体，非法目录不退化为无限制 |
| 模型与能力选择 | 新增 `useChatModelSelection.ts`，从大控制器抽出目录初始化、能力禁用、切换及参数回写；模型至少一种能力可用才可选；素材变化保留已有选择并提示错误；模型／能力及默认参数原子写入既有 Store |
| 参数与控件 | `chatGenerationOptions` 保留原始 number／boolean／string；显式无效值不回退，未选择只用合法 default。ModelMenu、Parameters、Toolbar 显示禁用原因，AiChatDialog／ChatCompactEntry 显示当前错误；fixed 只读、失效时长和单选项可修复 |
| 提交与重试 | `useChatSend` 写入提交记录和创建节点前、保存完成 POST 前两次检查实际 payload 与当前目录；幂等重试不更改 payload、模型、参数或 requestId。Agent 新提交仅 auto:true |
| 追问输入 | `AskUserPendingCard` 按题目互斥选项与自定义文本；恢复及跨窗口更新过滤无效选项，清空自定义答案不复活旧选择，answers 格式不变 |

本轮删除的是局部分支，没有删除整份已有文件：移除控制器中分散的模型／能力／参数 setter 和初始化副作用（职责迁入新 Hook），删除失效参数静默回退 default 的发送行为、非法时长伪默认展示、固定参数可编辑路径，以及选项与自定义答案同时保留造成的隐藏答案覆盖。此前工作区已有的文件删除不计入本轮清理。

大控制器中的独立模型状态职责已经拆出 Hook；其余 TSX 只为已有菜单、参数和提示区域接线，没有新增完整内联业务区域。既有参数控件继续与节点共用，固定值展示的影响已同步到节点操作说明；未顺带改动节点生成路径、Portal、布局或焦点时序。新增文件头、修改函数职责及非显然校验／异步顺序使用中文注释。

同步文档：`features/chat.md`、`features/models.md`、`features/node-actions.md`、`engineering/state-stores.md` 及本说明；接口字段继续链接现有定义，派生的素材数量和禁用原因不属于接口或存储格式。

实际验证：

- `node node_modules/typescript/bin/tsc --noEmit` 通过。
- `node node_modules/vitest/vitest.mjs run`：**61 个文件、324 项通过**。新增模型校验 6 项、选择 Hook 3 项、问答互斥 2 项，并为已有发送测试增加保存期间目录失效用例；包含共享节点参数及既有运行、存储回归。
- `node node_modules/vite/bin/vite.js build --mode production` 通过，仍有既有大于 500 kB 分包提示。
- 独立 Mock 服务 `127.0.0.1:8953/muse`：新增 `chat-model-validation-smoke.mjs` 通过，验证同节点重复引用、多结果计一份、不同节点同主结果 URL、模型／能力禁用、参数修复、fixed false、原始类型请求及 Agent；`chat-composer-smoke.mjs`、`chat-session-smoke.mjs`、`chat-multi-window-smoke.mjs` 均通过。
- 新脚本通过开发模块注入独立模型和节点夹具，其余使用真实前端控件和提交链路；需要 Mock 开发服务，不能作为生产脚本使用。所有浏览器脚本只放行本机，Chat 响应使用隔离夹具，没有调用真实生成。
- 最终 production 预览 `127.0.0.1:8954/muse`：`project-default-session-smoke.mjs` 的 multiple、empty-sessions、empty-canvases 通过，无 pageerror；仅证明入口初始化，不替代真实服务联调。
- 新脚本 `node --check`、`git diff --check` 通过，Git 仍提示已有 LF/CRLF 转换。`.gitignore` SHA-256 保持 `975611E4BCF33C865F3E46FDA079B6A2255D7860373E3B688C43F34F7BE68DF8`；新测试留在本地并受原忽略规则约束，未强制加入 Git。

第二阶段结束时的待办：媒体错误详情、错误来源区分、草稿保存重试与失效 Skill 草稿处理已由下方第三阶段补齐；TXT/Markdown 首尾内容、资源地址和耗时边界仍待处理。Entity 整组结构、任务上游连线 DTO、按 agent 禁用 Skill 仍待契约，真实 BFF V2、上传、游标和画布版本冲突仍需联调。整张画布多人协同合并不在需求范围，Agent 手动模型与跨设备恢复继续暂缓。

收尾检查：本阶段涉及的 21 个源码／测试／脚本／文档文件 UTF-8 解码通过，5 份文档的相对文件链接有效；两个临时服务已关闭。没有安装依赖、创建提交或改动 `.gitignore`，用户原有修改保留。

## Chat V2 异常恢复与草稿保护：第三阶段

本节是历史实施记录。草稿存储、恢复和对应测试已被末节的单会话方案删除，相关人工合并需求取消；运行和媒体保护保留。

本阶段完成媒体同状态错误详情刷新、错误来源区分、草稿保存失败恢复及格式失效 Skill 隔离。TXT/Markdown 内容边界、资源地址与耗时边界继续归后续阶段；未增加协议兼容、存储迁移、依赖或整图协同合并。

| 修改内容 | 源码与实际行为 |
| --- | --- |
| 媒体详情更新 | `museCanvasRun` 以任务关联身份保存最近一次 payload 指纹，只跳过完全重复事件；同状态错误码、文案和时间变化继续更新。`liveChatRunStore` 删除向工具顶层复制媒体错误，`AgentTraceTimeline` 按 taskId 展示详情；成功不会残留之前的媒体错误 |
| 错误分层 | `chatRuntimeStore` 提供独立运行态字段，`MuseCanvasRunDeps.onRuntimeError` 明确来源；发送、历史、流、问答和中断各写对应字段。`ChatSessionHeader` 复用已有区域提供历史、连接、操作核对、运行记录和草稿保存按钮；保存失败不会只剩“重试连接” |
| 草稿保存重试 | `failedFields` 与 `pendingFields` 共同保护未保存输入；`retryChatDraft` 复用现有 Web Lock、字段合并及内存副本，成功清除对应错误。锁不可用或容量不足后，恢复环境即可重试；跨窗口冲突保留双方原数据，禁止自动覆盖 |
| Skill 草稿隔离 | 复用导出的 `isCanvasSkillDto`，草稿读取逐项筛选供展示，原失效项仍留在存储。正文正常恢复、编辑不悄悄删除失效项；用户可明确移除或重新应用目录选择。输入区及发送层阻止带失效快照的新提交；原提交重试不改 requiredSkills |

删除的局部逻辑：按 taskId/status/pending 一次性丢弃后续详情的 Set 去重；媒体首条错误覆盖工具错误；所有异常混写 historyLoadError、storageError 被 `||` 隐藏的展示路径；onConnectionError 的无来源回调；保存失败后无条件解除字段保护；Skill 草稿仅验证 key 后强行作为完整 DTO 使用。没有删除整份已有文件，工作区此前的文件删除不计入本阶段。

组件拆分复核：错误区仍由已有 `ChatSessionHeader` 承担，媒体详情仍在 `ToolTraceRow`；AiChatDialog 仅连接数据与回调，没有新增完整内联业务区或改变 Portal／焦点／布局。草稿恢复复用现有 Store，没有新增全局状态源。修改函数、文件职责和关键异步约束维护中文注释，功能与运行态字段说明同步更新 `features/chat.md`、`engineering/state-stores.md` 及本说明。

新增 `chatDraftRecovery.test.ts`：锁失败保留输入、重试保留其他窗口独立字段、容量恢复、窗口冲突不覆盖，以及失效 Skill 的原文保护和明确移除。媒体流新增同状态详情变更、重复事件与成功清错用例；发送及历史测试按来源断言，保证历史恢复不吞掉存储或后台命令错误。

新增 `scripts/chat-draft-recovery-smoke.mjs`，默认 `WEB_BASE=http://127.0.0.1:8955/muse`。需要 Mock 开发服务，通过开发模块注入故障，再用真实控件验证；不能在 production 预览执行该源码入口脚本。它只对 Chat 草稿键模拟容量失败，验证保存按钮、错误消退、失效 Skill 阻止发送及明确移除，不触发真实生成。

实际验证结果：

- 类型检查通过；完整 Vitest **62 个文件、329 项通过**。定向测试初次失败包含旧错误字段断言与媒体测试缺少运行初始化；修正验证前提和断言后重新执行，未放宽业务保护。
- production 构建通过，仍有既有超过 500 kB 分包提示。
- 隔离 Mock `127.0.0.1:8955/muse`：chat-draft-recovery-smoke、chat-session-smoke、chat-multi-window-smoke、chat-composer-smoke、chat-media-consistency-smoke 全部通过；最后补充中断成功清错后已复核 session。
- 最终 production 预览 `127.0.0.1:8956/muse`：project-default-session-smoke 的 multiple、empty-sessions、empty-canvases 均通过，无 pageerror。
- 新浏览器脚本 `node --check`、`git diff --check` 通过；Git 仍提示已有 LF/CRLF 转换。`.gitignore` SHA-256 与本阶段开始时一致，新测试仍受忽略规则约束，未强制加入 Git。

剩余事项：TXT/Markdown 首尾内容保留、资源地址拼接和耗时边界；损坏媒体记录修复入口（草稿修复需求已取消）；Entity 整组结构、任务上游自动连线 DTO 和按 agent 禁用 Skill 的未定契约；真实 BFF V2、上传、分页游标及画布版本冲突联调。Skill 的服务端可见性由 BFF 决定，不以当前分类／搜索页缺项推断失效。所有本轮浏览器验证使用隔离接口，不能代替真实后端验收。

收尾：本轮 20 个相关源码／测试／脚本／文档文件 UTF-8 校验通过，3 份文档相对文件链接有效；旧 onConnectionError 及错误 `||` 合并入口已无调用。两个临时服务已关闭，没有安装依赖或创建 Git 提交，已有修改和忽略规则保留。

## Chat 单会话与窗口输入简化

2026-11-11 按最新确认执行：后端项目返回唯一画布及唯一会话，前端无多标签或草稿产品能力；仅保留 V2，保留原工作区修改和 .gitignore 规则。接口字段及数组约束以[项目](../features/projects.md#单会话入口实现)为准，输入和持久化边界以[聊天](../features/chat.md#窗口输入与错误来源)为准。

- 新增 useCanvasChatSession 读取并校验唯一绑定，项目加载不依赖 flowId，异步结果及首帧均隔离旧身份；三个创建入口经 getCreatedProjectFlow 校验绑定，不任取多项首值。
- 删除 useProjectChatSessions.ts、ChatSessionTabs.tsx、chatTabs.ts 和 createAgentsChatSession；删除目录读写、标题推导、新建／关闭／重开标签及 GET 创建会话请求。
- chatRuntimeStore 改为仅保存当前窗口单会话输入；刷新／离开画布／身份变化清空正文、附件、引用、Skill、模式、模型参数和未提交问答。收起面板与同绑定重查保留内存输入。删除输入持久化、字段合并、写锁、失败重试、失效 Skill 存储快照隔离和相关 UI。
- AskUserQuestionsCard 使用 typed selected/custom 对象，不再做 JSON 草稿序列化；问答回执、命令锁及错误保留。useChatRunRecovery 只恢复当前绑定，窗口间只同步运行事实与命令。
- 删除 pendingSubmission.draftFingerprint；提交日志保留原 payload、requestId、展示和节点计划。新提交受理只清理本窗口仍匹配的输入；重试原提交不清空当前填写。记录持久化失败仍禁止 POST。
- 运行／取消／问答回执／媒体日志／删除意图及画布版本、串行保存与回执保护继续保留。未读写或迁移旧目录／草稿键，不清空 localStorage，不做协议兼容。

验证代码更新：删除旧 chatSession.test.tsx、useProjectChatSessions.test.tsx、chatDraftRecovery.test.ts，以及 chat-tabs-smoke.mjs、chat-draft-recovery-smoke.mjs；新增 useCanvasChatSession.test.tsx，更新绑定、问答、发送、恢复与跨窗口用例。所有 .test.ts/.test.tsx 仍遵循现有忽略规则，不强制加入版本控制。浏览器夹具禁止独立会话创建，Mock 下验证后端绑定格式；project-default-session 覆盖唯一／多项／空会话／空画布，project-creation 覆盖三个创建入口失败重试。

组件复核：删除标签区域，错误展示继续复用 ChatSessionHeader，问答表单继续复用 AskUserPendingCard，未新增可独立命名的内联业务区域。较大 AiChatDialog、CanvasApp 和控制器仅改绑定及状态接线，保留已有子组件和 Portal／焦点／面板挂载结构，不拆改无关布局。所有修改函数和异步边界同步维护中文注释。

本轮验证：TypeScript 检查通过；全量 Vitest 60 个文件／317 项通过；最后补充首帧身份隔离后，绑定、恢复和问答 3 个文件／16 项再次通过。production 构建通过，保留既有超过 500 kB 分包提示。隔离 Mock 的 chat-multi-window、chat-session、chat-submission-recovery、chat-composer、chat-media-consistency 五项脚本通过；生产预览 project-default-session 的四种绑定场景及 project-creation 的三个创建入口通过。最终 production 构建与唯一绑定入口、多窗口脚本已复核；12 个相关脚本通过 node --check，12 份相关文档 UTF-8 和相对路径检查通过，git diff --check 通过。.gitignore SHA256 与任务开始时一致。脚本语法批量检查的 Node 子进程首次受沙箱 EPERM 限制，改用原生 PowerShell 顺序调用后通过；未改运行权限策略或依赖。真实后端项目绑定、V2 历史及生成服务仍需联调；此处不以隔离夹具结果代替真实服务验收。

剩余事项：Entity 整组卡结构、上游自动连线 DTO、按 agent 禁用 Skill 待契约；TXT/Markdown 首尾内容、资源地址和耗时边界、损坏媒体记录修复继续独立待办。没有多标签、草稿恢复、跨窗口输入合并或整图多人协同合并待办。


## 供应商功能退役验证

2026-11-12 移除旧供应商／模型／默认槽位管理及三个旧模型接口，模型选项统一读取公共目录。变更范围和协议见[模型说明](../features/models.md)、[执行说明](../features/runner.md)、[图数据清理](../features/canvas.md#退役供应商字段)及[上传元数据](../features/assets.md#上传供应商元数据退役)。该阶段暂缓清理的任务流已于 2026-11-14 删除，不接替代接口，见[当前说明](#前端任务进度订阅删除)。

`scripts/supplier-removal-smoke.mjs` 使用 production 构建与独立 Edge 上下文；启动示例：`npm run preview -- --host 127.0.0.1 --port 8898 --strictPort`，另执行 `node scripts/supplier-removal-smoke.mjs`。`WEB_BASE` 默认 `http://127.0.0.1:8898/design`。脚本拦截全部业务请求与外部图片，以当前项目详情和 AC 画布快照夹具检查公共模型、单次图片提交、结果查询、保存刷新、切换画布、身份及其他设置保留和 390px 页面；不再预置旧供应商字段或断言旧缓存迁移。三个旧模型接口和任务流均须零请求，不连接真实生成服务。

本轮类型检查通过；10 个定向测试文件共 81 项通过，覆盖任务回退、公共配置、模型选项、图往返、聊天模型及媒体运行。首次测试发现本地聊天媒体夹具仍断言持久化图字段、删除抑制传入了节点 ID，以及模型选择夹具引用不存在的 Store，已按当前源码修正；未修改媒体同步业务逻辑。生产构建通过，仍有大分包提示；上述生产预览脚本通过，无页面异常。没有执行全量测试、真实供应商／任务服务联调或付费生成。

此前供应商退役阶段的测试沙箱曾阻止 esbuild 子进程，允许本地测试子进程后运行成功；该环境错误与业务结果分别记录。当时保留的 504 替代提交、图片刷新恢复空函数及旧缓存清理现已删除，当前实现以上文“内置 Mock 模式退役”和对应功能说明为准。


### 供应商退役复查

2026-11-12 再次核对活动源码、包括被忽略测试在内的引用、Mock、请求、浏览器状态、图转换、上传、规则及说明文档。补删无调用方的图片编辑模型白名单／型号判断函数，以及 Veo、Minimax 专用时长常量；修正安全规则和风险文档中仍引用旧模型目录 DTO 或供应商鉴权区分的描述。对应实现事实同步到模型、节点按钮及请求说明。

此前供应商退役复查对 `src/`、`scripts/`、`public/` 中 493 个活动源码、脚本及资源文件检查旧接口、旧面板／服务、供应商配置与推断标识，生产 JS/CSS/HTML 中也未发现这些入口。该阶段曾保留旧缓存 `removeItem` 与旧图字段 `delete`；本轮已按从零开发的约束一并删除。React Context Provider 和服务端原始错误属于当前框架与接口语义。

实际验证：npm run typecheck 通过；7 个相关 Vitest 文件共 48 项通过；npm run build 通过，保留原有大分包提示。重新启动本轮生产预览后，node scripts/supplier-removal-smoke.mjs 通过，覆盖模型读取、单次图片任务、保存刷新、旧缓存清除、身份保留、390px 页面及三个旧模型接口零请求。当时脚本还确认任务流继续订阅；该历史结果不代表当前要求，2026-11-14 起改为检查零请求，见[当前说明](#前端任务进度订阅删除)。未触发真实生成或修改服务端路由／凭据。

## 前端任务进度订阅删除

2026-11-14 删除 `tasks.ts` 中的任务流函数、URL 解析、订阅选项及两种专用事件类型，并移除 `Canvas.tsx` 的订阅 Effect 和事件处理。保留公共任务提交、结果查询、聊天 SSE、公共鉴权和视频定时恢复；不增加替代接口、依赖或数据迁移。运行行为及进度展示边界见[执行说明](../features/runner.md#任务进度与恢复)。

`supplier-removal-smoke.mjs` 将图片夹具设为先排队，再查询到 35% 进度，最后查询成功，验证只提交一次、查询两次、结果落图与保存；刷新和切换画布后仍不请求已删除的接口。`canvas-toolbar-smoke.mjs` 同样移除该接口的成功响应夹具，并检查进入、刷新及操作期间零请求；入口携带明确的 projectId/flowId/sessionId，Skill 夹具按当前 `/skills/list` 返回 items/nextCursor/hasMore/total。两个脚本均在独立 Edge 上下文拦截业务网络，不能替代真实后端验收。

本地 `src/api/chatStreamProtocol.test.ts` 原先要求取消 done 必须携带 abortedBy，与本轮未改动的 schema 和现有传输测试不符；现按可选字段修正断言，并同步[聊天说明](../features/chat.md)。该测试遵循仓库现有 `*.test.ts` 忽略规则，只在本地参与验证，未变更 Git 跟踪规则。

本轮实际验证（2026-11-14）：

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；按[定向命令](../../.cursor/docs/testing-validation.md#按风险选择)运行 6 个 Vitest 文件，124 项全部通过，覆盖公共任务请求、视频恢复、聊天提交／续接／取消、事件解析和媒体落图。首次运行发现上述过时断言，修正后同组重跑通过。
- `node node_modules/vite/bin/vite.js build --mode production` 退出 0，保留大分包提示。首次测试与构建因沙箱阻止 esbuild 子进程而失败，按权限流程允许本地工具后完成，未调整依赖或构建保护。
- 独占预览 `127.0.0.1:8909`，设置 `WEB_BASE=http://127.0.0.1:8909/muse` 后实际执行两个脚本，均退出 0，未发现页面异常或未覆盖的业务请求；生成脚本还检查动态编辑器加载后的页面、结果保存为图状态 `success`，操作条脚本覆盖上传失败、刷新及 1440／768／390px 布局。过时的入口／Skill 夹具及新增保存状态断言已按现有源码校正并重跑通过；本轮服务已关闭。
- 运行源码及生产产物未发现已删除的任务流路径、函数或专用类型；保留的任务提交／结果查询函数和视频恢复实现与改动前一致。脚本语法、UTF-8、相关文档本地链接及 `git diff --check` 均通过。

没有运行全量单测、真实后端联调或付费生成。视频恢复与聊天链路由定向测试覆盖，浏览器未进行真实视频生成或真实聊天 SSE 验收；服务端路由不在本轮范围。

### 删除后的全面复核

2026-11-14 再次核查活动源码、被忽略的本地测试、类型再导出、公共资源、当前生产产物、脚本、规则和文档。`src/`、`public/`、`dist/` 均无旧任务流路径、订阅函数、处理函数或专用类型残留；TypeScript 实际导出核对确认 `tasks.ts` 的 11 项导出及 `types.ts` 的 80 项汇总导出均不包含已删除符号。`extractTaskProgressPercent` 仍用于公共结果查询的真实进度，不属于已删除的 SSE 订阅。

按改动前 HEAD 核对，保留的任务 DTO、提交／结果查询函数及画布视频恢复逻辑完全一致；公共请求、聊天协议、SSE、聊天业务和执行器共 99 个相关源码文件也未修改。辅助流文档的取消终态描述已统一为 `abortedBy` 可省略，业务契约未改变。

本次类型检查退出 0；[扩展定向命令](../../.cursor/docs/testing-validation.md#按风险选择)运行 11 个文件、188 项测试全部通过。沿用前轮通过的生产构建，在独占 `127.0.0.1:8909` 预览上重新执行两个浏览器脚本，均退出 0；再次确认单次提交、结果轮询、保存刷新、切换画布及任务流零请求，检查后关闭服务。脚本语法、UTF-8、本轮相关文档本地文件链接及 `git diff --check` 通过；本轮没有再改业务代码或重复构建，也未运行全量单测或访问真实生成服务。

全面复核时曾在 `.local-backups/` 的历史 `.baseline`、`temp/build-check/` 的旧打包文件，以及 `artifacts/` 的旧验证脚本和快照中发现旧内容；随后按用户要求完成下节清理。现行验证脚本只在零请求断言中保留接口字符串；现行文档记录删除事实，历史审计记录保留当时实现，不作为当前订阅入口。

### 历史任务流残留清理

2026-11-14 按确认范围清理被忽略目录中的旧任务流副本，不改现行订阅删除实现、文档说明或零请求断言：

- 删除三个历史备份目录中含旧订阅实现、类型或说明的 27 个 `.baseline` 文件，并从各自清单移除对应的 27 条索引；保留其余备份文件和索引。
- 删除 `artifacts/` 下四个仍模拟旧任务流成功响应的旧验证脚本：`archive-hint-canvas-check.mjs`、`archive-local-canvas-check.mjs`、`archive-strict-canvas-check.mjs`、`registered-canvas-check.mjs`。
- 从 `artifacts/imagestudio-prefix/baseline.json` 和 `artifacts/menu-path/baseline.json` 中移除 7 条含旧内容的快照，保留另外 25 条快照的原始字符串内容。
- 删除整套 `temp/build-check/` 旧临时构建，共 22 个文件，避免只删除旧接口分包后留下无法使用的构建。当前 `dist/` 保留。

删除前核对绝对路径归属及链接，操作限定在仓库内上述目录。清理前后对 `src/`、`public/`、`scripts/`、`dist/`、`docs/` 和 `.cursor/` 的 671 个文件进行 SHA-256 对比，内容全部一致；随后仅补充本段工程记录。历史目录的接口路径、订阅函数、专用类型和旧任务流说明扫描均为零，现行文档和两个零请求断言保留。

本次验证使用残留扫描、文件哈希、JSON／备份清单检查、文档编码与链接、脚本语法及 diff 检查；未重新运行构建或业务测试，业务验证沿用上节已通过的 188 项定向测试和两个生产预览脚本。

### 创作档案排序检查（2026-11-14）

`canvas-route-loading-smoke.mjs` 与 `canvas-toolbar-smoke.mjs` 的资产请求白名单增加 sortOrder，两处默认请求显式断言 desc。空间夹具将 createdAt 与 updatedAt 设为不同日期，并在 asc 时反转响应，检查创建日期展示、切换后不携带旧 offset、升序分页、同项重选、键盘操作及 320px 起的控件边界；此夹具不模拟 Mongo 的真实排序。画布脚本检查升序与媒体组合、键盘选择后焦点、Escape 关闭菜单保留浮层、重新打开恢复默认排序和窄屏控件边界。

定向命令为 `node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx`，page／canvas 两种模式共 4 项；文件受现有测试忽略规则约束，未强制纳入 Git。类型检查、生产构建和上述定向测试通过。完整画布脚本通过；完整路由脚本在 Skill库旧夹具返回 503 后等待标题超时，空间档案段经临时抽取原脚本及隔离夹具单独执行通过，临时文件已清理。实际覆盖和未验证范围见[资产排序验证](../features/assets.md#创建时间排序验证2026-11-14)。

## 资产服务业务版本迁移验证

项目／画布新协议回归使用 `src/api/projectVersion.test.ts`、`src/lib/projects/projectService.test.ts`、`src/api/client.test.ts`；第一份通过真实 Axios adapter 边界检查改删只发送 `version`、零版本、接口和项目运行态直接使用同一个 version 字段，以及 `projectData.version` 与画布顶层 `version` 的隔离。`projectVersion.test.ts` 是遵循既有忽略规则的本地测试，不代表已纳入 Git。

`scripts/project-card-studio-smoke.mjs` 和 `scripts/project-mutations-smoke.mjs` 的资产接口夹具、写请求断言已使用 `version`；快照项目字段位于 `projectData`，图文档格式 `version: 1` 与浏览器图 `revision` 保持各自含义。`canvas-toolbar-smoke.mjs`、`entity-smoke.mjs`、`supplier-removal-smoke.mjs` 同步其资产接口夹具，其余旧协议脚本仍按各自历史验证边界使用。生产构建及预览前提沿用本文件既有约定；实际运行结果与未覆盖范围见[项目版本迁移验证](../features/projects.md#业务版本只保留-version)。

版本迁移二次复查补入被忽略的既有 `src/api/acCanvas.test.ts` 和 `src/page/canvaspage/renameCanvasProject.test.ts`，修正其旧快照字段与写请求断言；`projectVersion.test.ts` 增加自动保存创建和跨页选项 version 直传回归。扩大后定向执行 5 个文件／54 项通过，类型检查通过，具体命令及创建脚本实际结果见[二次复查](../features/projects.md#业务版本只保留-version)。创建脚本继续拦截全部业务网络，不访问真实后端。

本次创建脚本同时修正了项目页新建卡片定位：卡片无障碍名称包含“开始创作”和“创建新的项目”，使用现有 `.tc-pm__create-card` 定位完整入口。首页创建、项目页创建、无标识 Studio 错误页三个场景均隔离验证通过；项目卡片／会话／改名 8 个场景和项目单项改删脚本也复测通过。未变更应用运行代码或重复构建；已有首建弹窗函数保留，但当前无标识 Studio 路由不会挂载它，不以旧脚本推断其可达。

项目业务版本全链路统一为 `version` 后，定向测试同时断言列表、详情及 Store 不生成旧业务字段，画布响应直接保留 `projectData`，图版本保持原格式。`project-card-studio-smoke.mjs` 另断言首页／项目卡片进入 Studio 时 Router state 仅传递新版本字段。新旧字段混传样本只用于负向测试，运行代码没有旧字段回退。实现边界见[项目说明](../features/projects.md#业务版本只保留-version)。

## 手动刷新入口删除后的回归

`canvas-toolbar-smoke.mjs` 的可见按钮列表以“上传素材”结束，断言不存在“刷新画布”及确认弹窗，通过 `page.reload()` 检查服务端画布重新读取；原有 1440／768／390px 布局、上传、导航和页面异常检查保留。`canvas-route-loading-smoke.mjs` 删除点击刷新按钮的步骤，检查入口不存在，并沿用文本保存后的浏览器重载与内容恢复断言。运行前完成 production 构建，启动独占预览并用 `WEB_BASE` 指定地址；两项脚本均隔离业务接口，不代表真实后端验收。

### 创作档案操作条脚本调整（2026-11-17）

`canvas-toolbar-smoke.mjs` 的创作档案检查改为勾选、禁用“添加到画布”、节点数量不变、批量隐藏确认及 `assetIdList` 请求；不再通过单项加号创建音频节点，保存／重载检查改用原有节点。接口在独立浏览器上下文拦截，不访问真实资产服务。脚本在 768／390／320px 检查操作条处于浮层范围内且透明定位层不占底栏，滚动到底后加载更多与末页提示位于操作条上方，并实际点击加载更多验证游标请求及保留选择，排序菜单定位按可访问名称限定，避免退场动画导致多元素匹配。`canvas-route-loading-smoke.mjs` 同步移除旧加号断言，改查勾选及禁用入口。功能与本次实际执行结果见[资产说明](../features/assets.md#画布勾选与共用操作条2026-11-17)。

当前画布 Entity 与创作档案的选中操作已改为浮层等宽 footer。`entity-smoke.mjs` 的主体夹具提供聊天标签实际读取的 `main_view.thumbnail_http_url`，并在桌面检查 Entity 单行底栏 57px 高与 10px 底部圆角，并在 390／320px 检查底栏同宽、左右分组对齐及末页提示位于底栏上方；`canvas-toolbar-smoke.mjs` 在 768／390／320px 检查创作档案底栏同宽、左右分组对齐、背景不透明、10px 底部圆角、加载更多与末页提示可见且分页仍可点击，其中 768px 还检查单行底栏 57px 高。上方 2026-11-17 的透明悬浮层断言仅记录当时实现。

画布配置继续实施后，canvas-toolbar-smoke.mjs 的隔离夹具使用 canvas_available、jobId 和六类 nodes-only 模板，覆盖加载新配置后的已有操作条行为；夹具不模拟新生成任务或人脸审核协议。

本轮配置改造的 production 构建及独立 8899 端口生产预览 canvas-toolbar-smoke.mjs 均通过；浏览器使用独立无头 Edge 与模拟业务接口，未调用真实生成。完整类型检查、12 文件 106 项定向测试及最终保存调整的 3 文件 59 项回归通过。

画布素材入图的浏览器测试使用上传接口 resultData.nodes 作为固定响应。会话发送场景区分已在画布的引用、待写入的上传节点及请求受理时机，字段依据见[素材与 Entity 入画布](../features/canvas-resource-flow.md)。

## 当前画布卡片包回归入口（2026-11-19）

画布保存已改为 `GET /asset/v1/flows/{flow_id}`、`PUT .../metadata`、`POST .../nodes/save` 和 `POST .../nodes/delete`。接口字段、版本和组操作见[画布卡片包](../features/flows.md)。本地验证先运行 `npm run typecheck`、`npm test -- --exclude .worktrees/** src/api/flows.test.ts src/lib/flows/cardBundleSave.test.ts src/api/acCanvas.test.ts src/page/spacepage/createSpaceCanvas.test.ts src/page/canvaspage/renameCanvasProject.test.ts`、`npm run build`；浏览器回归先启动生产预览，再运行 `node scripts/project-card-studio-smoke.mjs`（默认 `http://127.0.0.1:8911/muse`，可用 `WEB_BASE` 覆盖）。脚本隔离所有业务网络，检查八种入口与节点位置自动保存后重载恢复。旧的 `canvas-toolbar-smoke.mjs` 等脚本仍含 `/api/flows` 夹具，不能作为本次接口验收依据。

本次实际验证：`npm run typecheck`、`npm run build`、`git diff --check` 通过；`npm test -- --exclude '{.worktrees,scripts,tmp}/**'` 为 80 文件／678 项通过；项目卡片生产预览脚本 8 场景通过。未连真实资产服务，节点模板接口本次无法访问；旧脚本中的 `/api/flows` 夹具没有迁移，仍不能用于这四个接口的回归。


## 2026-11-21 Chat 改造验证入口

`scripts/chat-upgrade.browser.test.ts` 使用 Vite 8898 独占端口、隔离 Edge 与真实卡片／提交 Hook；拦截所有业务请求，验证 QA 卡内输入、错误保留、计划确认、原运行续接和 390px 布局。输出位于忽略目录 artifacts/chat-upgrade。旧 Chat 浏览器脚本中的历史／问答字段没有被保留为生产兼容分支，未迁移的旧夹具不能用作新协议验收。

`node node_modules/vitest/vitest.mjs run scripts/chat-appearance.browser.test.ts` 使用独占 Vite 8897 与隔离 Edge，挂载真实 `ChatMessageList`、`runMuseCanvasTurn` 和 `useChatRunRecovery`。本机 SSE 分阶段发送正文、工具开始／完成、完整 message 和 done；刷新后由真实历史请求、协议校验和恢复 Hook 读取同一份服务端样例。比较 680px／320px 下文本与工具的内容顺序、计算样式、宽高、工具到后续文案的 16px 间距、错误去重及折叠状态；只读问答同时检查始终可见的“使用工具 | ask_user”工具条及下方“已询问”无底色标题、摘要 1px 灰色边框、左右 12px／上下 8px 内边距、短文本自然收宽、问题／答案色阶、16px 缩进、2px 题答间距与 8px 分组间距，以及缺失答案和自定义长回答；验证点击收起后无占位、键盘展开和减少动态效果设置。截图位于 `artifacts/chat-appearance/`。脚本关闭本轮浏览器和服务，阻止未预期业务网络；仅覆盖消息展示链路，不执行生成或节点回写，不代表真实后端联调。测试文件按现有规则被 Git 忽略，首次依赖预编译需要额外加载时间。

本轮定向测试、构建、生产页面检查结果及登录态限制见[实施记录](canvas-chat-upgrade-plan.md#10-本轮实施记录)。新测试遵循 *.test.ts/tsx 命名与现有忽略规则，不自动 force add；测试通过与已纳入版本控制分别核对。


生产检查使用 `scripts/canvas-toolbar-smoke.mjs --chat-upgrade`：先完成生产构建并启动独占 preview，设置 WEB_BASE 指向该本机服务。该分支使用最新 parts 历史与 resume/events 夹具，验证完整页面恢复 QA、主输入锁、提交、服务端终态和输入解锁；富文本主输入另检查空输入 Enter 不换行且不发 Chat、Shift+Enter 换行但不发 Chat、普通 Enter 只发一次。Chat POST 由隔离夹具返回 422，不调用真实生成服务。默认整套脚本此前曾在旧 canvas-graph-v1 本地保存断言失败；不得用 Chat 分支通过替代整套通过。

素材加入的生命周期验证入口为 `src/page/canvaspage/panels/chatResourcePreparation.test.tsx`，覆盖 Entity 正常加入、关闭重开和档案关闭后的迟到响应；本轮 3 项通过。


2026-11-21 聊天错误区删除：`scripts/chat-upload.browser.test.ts` 的现有 Harness 同步精简 `ChatSessionHeader` 参数，仅传加载状态；不再使用已删除的错误／重试 props。本轮没有新增浏览器脚本，业务行为及验证范围见[聊天说明](../features/chat.md#2026-11-21-移除额外错误与重试-dom)。

## 2026-11-21 上传完整结果与校验清理

scripts/chat-upload.browser.test.ts 已移除素材数量计算及失效 props，改为断言选择限制模型和多素材后仍无超限图标；保留上传／预览／布局与失败无重试验证。原 chatMaterialLimitWarning 测试随组件删除，ChatComposerToolbar.test.tsx 覆盖无额外错误与重试控件。

验证及当前接口核对边界见[聊天说明](../features/chat.md#2026-11-21-完整上传结果透传与剩余校验清理)。

## 上游参考上传回归

`canvas-toolbar-smoke.mjs --references` 单独验证正方形上传按钮、多文件选择器、已有入线缩略卡片、旧提示条缺席及刷新回读。通用路径共用新的参考入口断言。`canvasMediaImport.test.ts` 覆盖成功上传后真实节点 ID 连线、两端保存引用、撤销重做、目标删除、配置禁止、失败无边以及文本／音频／多视频空态展示。测试使用隔离接口和节点样例，不能替代真实上传服务验收。

本次 `npm run typecheck`、`npm run build`、上传导入定向测试 15 项及 `--references` 浏览器专项均通过，截图已检查；构建仍提示大分包。`--connections` 通用路径在原有文本 Try 按钮应可用的断言处失败（实际显示功能待接入），未完成通用流程。旧 localStorage 整图保存断言不适用于当前卡片包链路，专项不再使用该断言；两端引用保存与撤销重做由定向测试覆盖。未调用真实上传服务。

### 上传、断线与保存连续回归

`WEB_BASE` 指向生产预览后运行 `node scripts/canvas-toolbar-smoke.mjs --reference-cycle`。此专项使用真实上传组件、公共预检与上传服务、Store 和卡片包保存流程，在网络边界模拟双图同批申请、两次签名 PUT、合并查询两项上传结果、nodes/save 和画布 GET。保存夹具会插入新的节点 ID 并返回递增版本，避免只更新旧节点而漏测新素材。

连续操作为：一次选择两个图片文件 → 两个真实结果节点自动连入目标 → 等待 600ms 防抖自动保存写入双方引用 → 刷新 → 从参考卡片逐条断线 → 自动保存／显式等待保存 → 再刷新。断言包括卡片及边数量、两端 connections、上传节点保留和原有引用不变；截图为 `artifacts/canvas-action-bar/reference-cycle.png`。该专项已通过，无页面异常和未隔离业务请求；上传导入、卡片包保存和回读版本保护三个测试文件共 57 项通过，`git diff --check` 通过。

本轮仅补充验证脚本及说明，未修改上传、连线或保存业务逻辑。网络响应为隔离夹具，不等于真实后端验收；未重新取得当前登录态模板，沿用上一轮接口不可达及已有真实样例的验证边界。

参考区专项共用的 verifyReferenceUpload 另检查断线按钮的实际宽高相等，以及其顶部和右侧伸出卡片边缘，防止通用按钮尺寸覆盖局部宽高。


`canvas-toolbar-smoke.mjs --text-try` 新增生成成功后操作区及 Try 均隐藏的断言，并真实拖动文本右下角调整柄，检查 nodes/save 请求增加、持久化宽高变大以及刷新回读。沿用隔离生产预览和模拟接口，不触发真实付费生成或远程保存。


文本专项的生成结果双击编辑检查已随失焦保存要求更新：`--text-try` 在编辑器仍打开时等待超过原 600ms 防抖窗口，断言不产生 nodes/save 请求，再逐项验证点击外部、焦点移出、鼠标／键盘保存按钮、Ctrl/Cmd+Enter 和 Escape 后的请求正文与刷新回读；请求须携带原 selectedResultId、结果 ID 和修改后的 text，inputs.prompt 不被正文编辑覆盖。当前专项基于重新构建的生产包验证，业务请求由本地夹具隔离；失焦保存的实际结果见本节后续记录。

## 三类节点统一生成回归

统一链路覆盖文本、图片、视频：发送保留节点已有模型、模式与参数，不按目录过滤或补值；显式切换模型／模式清理旧选择；每次提交读取当前输入并生成新幂等键，失败不重放、不重试，浏览器运行态错误不进入持久化服务端状态。`canvas-toolbar-smoke.mjs --media-generation` 的目录夹具故意不声明 `generate_audio`，请求断言仍要求保留节点已有 `enableAudio: true`。异常归一化位于 `runner/generationError.ts`，展示共用 `GenerationErrorContent`，无正式结果时由 `JobNode` 承接。

本次节点模型调整后，9 个定向文件 71 项、类型检查、生产构建与隔离生产预览 `--media-generation` 均通过；生产构建仍有大分包提示。脚本在独立本机预览中拦截业务接口，验证图片／视频原参数发送、Job 回写与刷新回读，不代表登录态模板或真实生成服务联调。

2026-11-24 定向运行 canvasGeneration、canvasJobs、canvasModelParameters、GenerationErrorContent、generationError 五份测试，共 118 项通过。更新了原先要求文本重放／查询重试的过期断言，新增文本参数筛选和切换、字符串／数字错误码、无错误码不补造、同步错误不污染持久化等用例。测试遵循现有 `.test.ts(x)` 忽略规则，保存在工作区，未变更 Git 跟踪规则。

生产构建通过（仍有大分包提示）。隔离生产预览的 `--all-generation-failure`、`--query-failure`、`--submit-failure`、`--text-try` 和 `--media-generation` 均通过。前三个入口新增到既有 `scripts/canvas-toolbar-smoke.mjs`：分别验证三类服务端 failed 的错误展示与尺寸／刷新恢复、HTTP 503 查询错误退出加载并停止轮询、HTTP 422 提交错误展示且不启动轮询。后两项回归正常文本与媒体生成。已查看查询异常截图，错误码和消息可见、卡片尺寸不变、操作区解锁；所有接口隔离，不代表真实后端生成通过。当前 node-templates 匿名请求返回 401，未取得最新登录态响应。

最终类型检查、脚本语法与 `git diff --check` 通过。补充同一 Job 查询失败后重复登记不重启轮询的断言，canvasJobs 77 项复验通过；刷新后的原 Job 恢复与当前页面自动失败重试分开处理。

## 生成链路二次复查验证

2026-11-24 复查修复了：更换模型／模式不继承同名旧参数，文本操作区模式与真实输入一致，文本共用参考素材校验和请求字段投影，非视频请求省略 capability，查询异常后新请求不携带旧 queued/generating 状态，以及查询停止原因跨刷新保存。字段与浏览器日志边界见[生成链路复查](../features/runner.md#生成链路复查参数参考与刷新)。失败文本刷新后仍可编辑再发；已有 TaskNode 只扩展操作区显隐和现有发送回调，没有新增完整 JSX 职责，因此不作额外组件拆分。

canvasGeneration、canvasJobs、canvasMediaGeneration、canvasModelParameters、canvasGenerationState 五份定向测试共 132 项通过，覆盖新请求使用当前输入、原节点状态不被请求初始化污染、文本参考及非视频字段过滤、同名参数不继承、显式文本模式、查询失败清空内存后恢复仍不查询。类型检查、生产构建、脚本语法和 diff 空白检查通过；构建仍有原有大分包提示。

隔离生产预览的 `--query-failure`、`--text-try`、`--media-generation` 通过。query-failure 已扩展三类节点的“失败→刷新→等待无查询→修改提示词→主动新发”：断言刷新不增加生成／查询请求，主动新发使用新幂等键、当前提示词及 idle/null/null 请求状态，文本刷新后可直接发送。真实接口未参与生成；当前模板请求仍为 401。测试文件按既有忽略规则保存在工作区。

首次启动本轮测试曾被自动审批因工作区消费上限拦截，未执行；用户继续后重新审批成功，上述结果来自实际完成的验证。

## 各状态卡片拖动回归

`scripts/canvas-toolbar-smoke.mjs --task-state-drag` 使用隔离画布夹具，逐一检查 text/image/video 的 idle、queued、generating、success、failed、cancelled：内容区与留白可拖动，failed 额外检查消息、错误码和标题，且宽高不变。已有 --submit-failure 用受理闸门检查提交等待期间拖动及提交错误文字起拖，--query-failure 检查查询错误文字起拖，--all-generation-failure 检查长错误的真实滚轮滚动、画布不随之缩放／移动，以及拖动后的尺寸与刷新显示。正常控件交互继续沿用 --text-try 与既有 --drag-hotspots 检查。

GenerationErrorContent.test.tsx 更新为错误展示区不含 nodrag，保留 nowheel、换行、固定高度与内部滚动的断言；测试文件仍按仓库规则保存在工作区。浏览器检查完全隔离业务请求，不触发真实生成。

2026-11-24 拖动修复验证：GenerationErrorContent 5 项测试、类型检查、生产构建（已有大分包提示）、脚本语法和 `git diff --check` 均通过。独占预览的 --task-state-drag、--all-generation-failure、--submit-failure、--query-failure、--text-try 五组浏览器回归均通过。状态矩阵覆盖三类节点各六种状态，并验证拖动位置保存及刷新一致；提交场景在接口受理前用闸门保持等待状态后实际拖动；错误滚动使用真实 mouse.wheel，确认节点坐标与画布 viewport 都不随滚动改变。文本控件回归包含输入、生成入口、正文编辑和尺寸调整。未运行全量单测或真实业务接口；当前模板仍为 401。

画布工具栏脚本的 Try 检查已同步统一隐藏规则：手写入口退出空编辑后仍隐藏；生成入口取消选中再选中时不恢复 Try，操作区可继续使用。刷新后的入口仍根据节点内容判断；`--text-try` 专项也覆盖选区切换。

文本编辑边界回归：`canvas-toolbar-smoke.mjs --text-try` 增加生成入口打开后双击正文、Escape 退出、切换选区、继续编辑提示词及发送的路径；空正文与有正文均覆盖。编辑期间生成操作区隐藏，退出后恢复原打开状态，Try 不恢复；沿用隔离业务接口，不触发真实生成。当前夹具用 `content.results[].text` 的 HTML 标题和粗体核对节点 DOM 与刷新回读；首次手写提交后创建选中的文本结果，保存后及刷新后均显示正文和样式，Try 隐藏；清空并刷新后恢复空态。结果正文保存断言读取实际 Tiptap `getHTML()`，逐字比较 `nodes/save` 中所选结果的 `text`；增加手写输入、只改样式及修改正文停顿 1 秒后均不发保存请求的断言；点击工具栏右侧保存后检查 HTML 请求及刷新 DOM。清空后保存空串，不回退旧正文或提示词。点击外部、焦点移出、鼠标及键盘保存按钮、Ctrl/Cmd+Enter、Escape 均检查 HTML 保存与回读，提示词保持原值；按钮位置截图为 `artifacts/canvas-action-bar/text-save-button.png`。草稿字段和协议边界见[结果正文富文本保存修复](../features/canvas.md#结果正文富文本保存修复2026-11-24)。

2026-11-24 富文本修复验证：production 构建后在独占预览运行该专项通过；全选与退格用于真实清空操作，避免依赖 contenteditable 的空值填充时序。脚本前置 Entity 输入端口检查已按当前 `TaskNodeHandles` 改为可见且 `aria-disabled="true"`，不再期待隐藏，未改端口业务实现。富文本和真实编辑器 2 个定向测试文件共 16 项、完整类型检查及脚本语法检查通过；构建仍有既有大分包提示，未访问真实业务服务。

同日失焦保存与工具栏按钮追加验证：定向测试增至 17 项，类型检查、production 构建、脚本语法和 `git diff --check` 通过；`--text-try` 已按上文“不在编辑中提交”的断言重新通过。按钮几何断言同时检查工具栏右边和上边，避免格式按钮换行时保存按钮被挤到第二行；已查看对应截图。实际执行、接口边界及组件检查见[生成正文保存核查](../features/canvas.md#生成正文双击编辑的保存核查)。


手写正文专项更新：`canvas-toolbar-smoke.mjs --text-try` 删除旧的“手写保存后仍为空白”断言，改为从自己编写入口输入并加粗、停顿不保存、点击保存、立即再次编辑、无修改重复保存不增加请求、刷新恢复加粗、再编辑加斜体并失焦提交、再次刷新、清空后恢复 Try。逐步检查实际 nodes/save 的 text HTML、结果 ID 稳定、结果只有一项及 inputs.prompt 不变。恢复截图为 `artifacts/canvas-action-bar/handwritten-text-restored.png`。使用隔离接口，不能代替真实服务验收；字段边界见[手写正文统一保存](../features/canvas.md#手写正文与生成结果统一保存)。

本次该专项实际通过，并已查看手写正文恢复截图；富文本与真实编辑器 2 个定向文件共 19 项、类型检查、生产构建、脚本语法及 diff 空白检查通过。构建仍提示既有大分包，未执行全量单测或真实后端联调；当前模板网关请求仍被本机代理拒绝连接。

## 素材联动的生产预览核查

`canvas-toolbar-smoke.mjs --media-generation` 在隔离接口中验证节点操作区及实际生成请求。模型目录夹具的图片／文本层 `params: []`，请求因此不含遗留的 `enableAudio/durationSeconds`；视频层仅声明 `duration_seconds`，请求只保留映射后的 `durationSeconds: null`。断言随当前参数投影规则维护，不因节点输入存有旧字段就要求请求携带。执行前完成生产构建并设置 `WEB_BASE` 指向本轮独占预览服务；此检查不验证真实后端。素材匹配规则及本轮结果见[模型说明](../features/models.md#素材驱动的自动选择)。

## 节点 Skill 选择验证

Skill list 共用请求的默认分页大小现为 50；`--node-skill` 对实际请求断言 `size:50`。共用组件现有请求、搜索、分页及重试单测同步使用该值，不改变游标或节点协议。

当前 `--node-skill` 同时验证完整 `inputs.skills` 的持久化与生成：初始节点故意携带旧字段，实际保存请求必须只有新数组；第一次保存后重载页面，检查已选标签、封面和 @ 引用恢复；主动点击生成，核对请求对象与列表条目逐字段相等；清除后再保存、重载和生成，检查数组为 `[]`。两次生成由夹具返回测试 422，仅验证前端请求，不产生真实任务。

本轮定向命令：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/nodeSkill.test.ts src/page/canvaspage/nodes/function/run.skill.test.ts src/page/canvaspage/runner/canvasGeneration.test.ts src/page/canvaspage/runner/canvasMediaGeneration.test.ts src/page/canvaspage/nodes/mediaToolbar.test.tsx src/page/components/skills src/api/skills.test.ts`，11 个文件、200 项通过；类型检查、production 构建、脚本语法与差异检查通过，生产预览专项通过。额外图文档测试 41 项通过、1 项已有 Entity 顺序断言失败，HEAD 加载复测也失败；完整限制见[Skill 验证记录](../features/skills.md#完整-skill-数组验证2026-11-25)。本地测试仍受既有 Git 忽略规则影响，持续浏览器回归保留在受版本控制的脚本中。

完成 `npm run build` 并启动独占生产预览后，设置 `WEB_BASE`，运行 `node scripts/canvas-toolbar-smoke.mjs --node-skill`。该专项复用现有鉴权、画布配置、节点和保存夹具，在独立 Edge 上下文拦截业务请求；Skill 列表提供两个可选项与一个禁用项，并断言请求为 `mode:video/canvas:true/source:node`。

浏览器通过真实鼠标 `pointerdown/mousedown/click` 检查选择成功、菜单关闭和焦点保留；通过 Enter／Tab 检查单选替换、跳过禁用项、保留正文和 @ 引用，以及不误发生成；另检查点击其他节点关闭菜单、回到原节点仍有选择和移除操作。截图输出 `artifacts/canvas-action-bar/node-skill-selection.png`。专项使用已有接口结构样例，不验证真实 Skill 服务或付费生成。功能规则见 [Skill 焦点归属](../features/skills.md#节点操作区-skill-焦点归属)。

操作区标签统一为聊天的 `ChatSkillToken` 后，该专项按“关闭当前能力”定位标签，验证名称没有 `/` 前缀、真实封面可见且计算样式为 24×24px／8px 圆角，再继续执行原鼠标、键盘及清除回归；封面由本机静态图片夹具提供。

样式对齐后实际复验：类型检查、生产构建、`mediaToolbar.test.tsx` 25 项及 `--node-skill` 均通过，截图已核对；脚本语法与差异空白检查通过。本轮沿用独占本机预览和隔离业务接口，未执行全量单测或真实后端联调。

2026-11-25 实际执行：类型检查、生产构建、脚本语法检查及 `git diff --check` 通过；`node node_modules/vitest/vitest.mjs run src/page/components/skills src/page/canvaspage/nodes/mediaToolbar.test.tsx src/page/canvaspage/nodes/taskNode/nodeSkill.test.ts` 共 7 个文件、85 项通过。设置 `WEB_BASE=http://127.0.0.1:8897/muse` 后运行上述浏览器专项通过，未运行完整画布冒烟或全量单测；构建保留现有大分包提示，模板接口当前响应未取得。既有单测受 `.gitignore` 规则忽略，持续回归的浏览器用例保存在受版本控制的既有脚本中。

## 节点人脸审核验证

新增 `src/page/canvaspage/runner/canvasMaterialAudit.test.ts`，使用真实图投影和 Zustand 订阅，仅隔离审核／生成网络和保存，覆盖普通图片、视频、Entity 全视图、跳过项、部分失败重试、重复发送、冻结结果、取消与超时。该文件遵循仓库 `*.test.ts` 命名并受现有 `.gitignore` 忽略，未强制加入 Git。

`node scripts/canvas-toolbar-smoke.mjs --face-audit` 使用生产预览（`WEB_BASE` 可指定独占端口）及独立 Edge 上下文，拦截所有业务请求；审核分两轮返回，第一轮主体侧图失败、第二轮成功。验证按钮／编辑器冻结、收起继续、键盘主体详情、Enter 重试只提交失败 URL、右下角无背景的审核图标、部分成功先保存、成功视图与顶层登记字段回写；两次刷新分别确认部分／全部成功状态，刷新后再次生成不新增审核批次。生成端点明确返回测试 422，仅核对审核放行，不触发真实生成。图片写入 `artifacts/canvas-action-bar/face-audit-processing.png` 和 `face-audit-passed.png`。完整行为和字段边界见[节点审核](../features/runner.md#节点生成前人脸审核)。

审核回写定向测试扩展 `canvasMaterialAudit.test.ts`：真实节点保存投影与回读、同 URL 更换结果 ID／assetId 不误写、切换选中项仅标记历史结果、Entity 重排／新增视图、删除上游取消，以及部分成功保存失败后保留 dirty 并重试。样例和字段以[执行说明](../features/runner.md#审核成功回写与保存)为准，不以隔离通过替代当前服务核对。

## 节点 @ 缩略图专项验证

完成生产构建并启动独占 preview 后，设置 WEB_BASE 为实际预览地址（含 /muse），运行 `node scripts/canvas-toolbar-smoke.mjs --reference-thumbnail`。隔离 Edge 使用三个完整同名、共用 assetId 的来源节点；检查候选和标签图片加载、中文邻接、显式保存刷新、目标编辑器卸载后删除前方同名节点，再保存刷新检查原来源身份和 range。随后通过真实加入会话事件进入 AI 抽屉，验证缺缩略图时的原图回退和 Chat 请求的 museRefs 名称／范围；模拟 Chat 返回 422，不触发真实生成。

保存夹具覆盖已有 nodes/save 和本专项 nodes/delete 回执，按真实 CardReceipt 字段返回。截图输出至 `artifacts/canvas-action-bar/reference-thumbnail.png` 与 `reference-thumbnail-restored.png`。专项提前返回，不把其他画布分支算作通过。

首页补充运行 `HOME_BROWSER=1` 下的 homeChatLayout.browser.test.ts 与 homeChatConcurrentUpload.browser.test.ts，核对无缩略图 Entity、正文定高布局及并发上传。业务请求均隔离。

本轮定向单测 14 文件、216 项通过；类型检查与生产构建通过，构建保留既有大分包提示。部分既有测试按 .gitignore 留在本地，未强制加入版本控制。当前模板 GET HTTP 000，未完成真实后端联调。

浏览器复验通过：节点／AI 抽屉专项一项、首页布局与并发上传两项。节点专项先后补齐模拟 nodes/delete 回执和支持两张参考图的 Chat 模型目录；中间的夹具失败不计为通过，最终完整专项退出 0。页面无未捕获错误或未定义业务请求。此次未运行旧首页综合冒烟（上轮已知菜单文案选择器失效），不将该用例算作通过。

补充审核回归：canvasMaterialAudit.test.ts 的生成夹具补齐现行必填 skills:[] 后，21 项通过；与前述定向测试合计 237 项通过。保存链路 cardBundleSave.test.ts 为 29 通过／13 失败，失败集中于旧错误文案、版本及“不校验回执”的预期；通过 artifacts/reference-baseline.config.mjs 只读加载 HEAD 中已跟踪的修改模块复跑，同样 29／13，确认并非此次引用修复引入。实际替换模块记录在 artifacts/reference-baseline-loaded.json，结果在 reference-baseline.json。未改动 cardBundleSave 生产逻辑或测试断言，也未把这 13 项算作通过。

### 重复引用、撤销重做及残留绑定回归（2026-11-26）

本次新增 `nodes/nodePromptReferenceHistory.test.tsx`，使用真实 Zustand Store 及 Tiptap 历史验证：挂载不产生历史、删除前方同名来源只产生一个历史步骤、自动编号不清空 redo、连续 undo/redo 保留来源身份、正文编辑可跨自动重命名撤销重做。`nodePromptReferences.test.ts` 补充中英文／emoji 紧接重复标签、旧记录缺失位置不猜来源、标签删除和文本本地草稿断线清理。测试仍按仓库 `.gitignore` 保持本地文件，不强制纳入 Git。

正式图保存往返测试改为保存同一来源的两个准确范围；生成测试核对重复位置合并、最终正文名称／范围、旧空槽别名冲突和前缀相同素材不串绑。素材计数测试确保重复 @ 不增加数量、不同业务别名仍分别计数。首页与抽屉的真实控制器测试覆盖完整 name（含扩展名）、重复引用、删除前方同名项、重命名及删除被引用素材；原始回执、模型联动、审核、受理、重试与历史回读继续使用既有测试。

最终定向 Vitest：19 文件、281 项通过。文件为 `canvasMediaGeneration`、`canvasGeneration`、`canvasMaterialAudit`、`nodePromptReferences`、`mediaToolbar`、`nodePromptReferenceHistory`、`canvasConnections`、`canvasGenerationState`、`graphDocument`、`useHomeChatComposer`、`useChatSend.uploadMentions`、`museRefs`、`chatMentionMaterials`、`ChatMenuPlacement`、`useChatSend.acceptance`、`chatUserMaterials`、`homeChatEntryRecovery`、`useAiChatDialogController.materials`、`ChatComposerToolbar`（均使用 *.test.ts/tsx）。抽屉旧用例中的“同名 1”预期更新为当前“同名1”，未修改生产编号规则。

类型检查、脚本语法检查、git diff --check 与生产构建通过，构建保留既有大分包提示。最终产物上的 `--reference-thumbnail` 连续两次通过，新增重复 @ 后保存刷新、全部位置仍指向同一来源、删除前方同名来源后再刷新、节点和抽屉正文 undo/redo、Chat 重复范围逐项匹配断言；快速编辑时不再因标签可选展示属性的 null/undefined 差异触发多余同步。首页布局及并发上传两个浏览器用例通过。共三个浏览器场景，全部隔离业务 API，不计为真实后端联调。

现行类型与既有模板样例仍是本次结构依据；当前 node-templates GET 因代理不可达返回 HTTP 000。当时节点生成仅发首处的规则已由[画布素材二维引用](#画布素材二维引用验证)替代；当前服务实际响应及保存校验未在线核对。未执行全量单测，上一节 13 项保存测试既有失败未在本轮修改或重新归为通过。代码与说明的具体边界见[节点保存](../features/canvas.md#节点提示词改用名称引用)、[生成参数](../features/runner.md#保存身份与最终正文同步2026-11-26)和[Chat 参数](../features/chat-request-payload.md#同名引用编号2026-11-26)。


## 重新生成改为手动提交的验证（2026-11-27）

`scripts/canvas-toolbar-smoke.mjs` 新增 `--manual-regenerate`，复用既有鉴权、配置、保存、文本生成和 Job 查询隔离夹具。先完成生产构建并启动独占预览，PowerShell 设置 `$env:WEB_BASE='http://127.0.0.1:8931/muse'` 后运行 `node scripts/canvas-toolbar-smoke.mjs --manual-regenerate`。本轮实际通过，验证副本提示词初始化、自动保存与刷新零生成、修改提示词后手动提交一次及结果回写，业务 API 均被拦截。场景和源码边界见[节点按钮](../features/node-actions.md#副本手动发送2026-11-27)。

本轮五个定向单测文件合计 101 项、类型检查、生产构建、脚本语法和 diff 检查通过；构建保留既有分包体积提示。未运行全量单测和真实后端，当前模板请求因代理拒绝返回 HTTP 000；已有 `run.skill.test.ts` 按原 Git 忽略规则保留在本地。


### 三类媒体重新生成检查补充（2026-11-27）

`canvas-toolbar-smoke.mjs --manual-regenerate` 新增可选 `--regenerate-kind=text|image|video|audio`（省略为 text，仅影响检查夹具）。每轮只放一个对应类型的有结果节点，实际点击按钮后检查只新增一个空副本，等待自动保存并刷新。媒体分支不点击发送，通过网络 request 监听断言生成、审核与任务查询全为 0，并检查原结果不变及没有提交中或未接入提示；文本仍验证手动单次发送。视频复用现有短 WebM 录制夹具，音频复用 WAV 夹具。

本轮在独占生产预览 8931 分别运行 image、video、audio 三个分支和默认文本分支，四次均退出 0；脚本语法与 diff 检查通过。只更新验证脚本及相关说明，使用上一轮相同业务源码的生产构建，未重复构建或运行单测。各类结果和当前模板未连通限制见[图片检查](../features/node-actions.md#图片重新生成补充检查2026-11-27)、[视频检查](../features/node-actions.md#视频重新生成补充检查2026-11-27)和[音频检查](../features/node-actions.md#音频重新生成补充检查2026-11-27)。验证结束关闭本轮预览服务。


### 图片和视频副本编辑后提交检查（2026-11-27）

在 `--manual-regenerate --regenerate-kind=image|video` 后追加 `--regenerate-submit`，通过实际提示词框和参数弹层修改副本后主动发送。该选项只支持图片与视频；不传时仍运行上一节的零自动提交检查。图片夹具声明比例／分辨率，视频夹具声明时长／分辨率，采用当前目录层级和既有参数字段映射。

两次实际命令分别为 `node scripts/canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=image --regenerate-submit` 和 `node scripts/canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=video --regenerate-submit`，沿用本机独占预览及 WEB_BASE，两次均退出 0。检查最新提示词、参数原值、请求仅含副本、幂等键、受理中按钮禁用及重复点击不提交、成功保存刷新不重发、原节点不变。详情见[图片提交检查](../features/node-actions.md#图片副本修改后手动提交检查2026-11-27)和[视频提交检查](../features/node-actions.md#视频副本修改后手动提交检查2026-11-27)。仅扩展既有脚本，无业务源码改动；脚本语法与 diff 检查通过，本轮未重新构建、运行单测或连接真实生成服务。

### 重新生成引用显示与保存刷新检查（2026-11-27）

`scripts/canvas-toolbar-smoke.mjs` 新增 `--regenerate-references`，必须配合 `--manual-regenerate`，可选择 `--regenerate-kind=text|image|video|audio`，不能与 `--regenerate-submit` 同用。该模式为目标增加两个同名、共用 assetId 的图片上游，保存三处引用，其中第二个来源重复两次；沿用当前绑定数组及 UTF-16 范围，不按名称猜测身份。第一个来源不带缩略图，第二个来源缩略图地址带首尾空白，确保验证原图回退和参考卡／正文标签的 URL 处理一致性。

先构建并启动独占 production preview，PowerShell 设置 `$env:WEB_BASE='http://127.0.0.1:8947/muse'`，再运行 `node scripts/canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=image --regenerate-references`；将 image 分别替换为 text、video、audio 可检查其余类型。本轮最终产物四次均退出 0，检查首次标签、图片加载、自动保存内容、刷新标签和原节点不变；业务请求全部隔离，生成／审核／任务查询为 0。输出截图为 `artifacts/canvas-action-bar/regenerate-references-<类型>.png`。

本轮 66 项定向测试、类型检查、生产构建、脚本语法与 diff 检查通过；保留已有大分包提示。当前模板接口因本机代理连接失败未核对在线响应，不等同真实服务保存验收。实现、显示及刷新验证边界见[重新生成引用绑定修复](../features/node-actions.md#重新生成引用绑定修复2026-11-27)。

随后缩略图补修复验：新增地址空白样例后，原生产产物的图片专项在标签图片加载断言失败；修复候选地址规范化后重新构建，text/image/video/audio 四个专项全部通过。此次相关三个定向文件共 42 项通过，类型检查、构建、脚本语法和 diff 检查通过；结果及用户实际素材未核对的限制见[缩略图补修](../features/node-actions.md#引用标签缩略图地址一致性补修2026-11-27)。

### 对应上传引用专项（2026-11-27）

`node scripts/canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=image --regenerate-upload-reference` 使用已确认的上传来源和生成节点引用结构，检查三种身份、完整文件名、空状态、零尺寸结果、多出线、首次标签图片、切换选区、自动保存和刷新。该选项只用于 image，隐含引用检查，不能与 `--regenerate-submit` 同用。默认仍加载本机图片；若需检查指定真实素材，设置 `REFERENCE_IMAGE_BASE` 为不带扩展名的 HTTPS 图片前缀，仅放行该前缀加 `.png` 和 `_preview.png` 的两个 URL，其他外部请求拦截，业务接口继续使用隔离夹具。不要在脚本或文档中保存真实素材地址或凭据。

输出截图为 `artifacts/canvas-action-bar/regenerate-upload-reference-image.png`。本轮生产预览 8947、开发服务 8948、已有开发服务 8888 的独立上下文检查通过；已断言编辑器 `sourceKey`、每个标签的实际图片地址和加载成功，原同名重复引用检查也通过。只改脚本与说明，脚本语法和 diff 检查通过，未重新构建或运行单测。用户当前页面仍未连接，未复现现场缺图，也未据此猜测并追加业务修改；限制见[对应数据复现](../features/node-actions.md#对应上传引用数据的复现检查2026-11-27)。


## 图片视频等面积验证

[等面积展示](../features/canvas.md#图片和视频等面积展示)使用 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/graphDocument.test.ts src/stores/canvasStore.grouping.test.ts` 验证当前结果比例、长边上限、切换、保存回读及组框。工作区另有 `nodeSizes.test.ts` 和 `import/canvasMediaImport.test.ts` 覆盖占位与布局，按仓库规则忽略。本次相关 11 个测试文件中 315 项通过，裁剪上传交接 3 项、裁剪时播放器释放 1 项仍与改动前一样失败。

`node node_modules/vitest/vitest.mjs run scripts/canvas-media-area.browser.test.ts` 在隔离的无头 Edge 挂载 TaskNode 和 React Flow，实测六组宽高与边框内沿、标题位置，并使用本地录制的竖屏测试视频验证 100% 和 50% 画布缩放、悬停播放、移出及重新生成和失败。单图和多候选场景均核对背景与外壳的计算圆角为 8px，多候选时另核对高光层圆角、外层溢出可见及候选图展开。该浏览器测试在本机通过，按仓库规则仅保留在工作区。未联调真实业务服务。旧的等宽、裁切铺边和多帧展开断言不再适用。

`scripts/canvas-toolbar-smoke.mjs` 的视频缓存检查等待封面自然排版，播放专项核对视频与媒体区边界一致。尺寸专项方形上传占位为 462×490，横竖结果按整数 offsetWidth 核对 615 和 347。本轮只对这份脚本做语法检查，未运行完整旧冒烟流程。

## 图片视频高度保持验证（2026-12-15）

以下为等宽阶段的历史验证。

结果就绪过渡追加验证：`scripts/canvas-media-height.browser.test.ts` 现挂载正式 `TypedEdge / OrthTypedEdge`，测试 Store 保留一条带合法 `role/order` 的业务关系，界面同时渲染该关系的两种路径以核对端点。新断言在交付真实 `decode()` 结果后，使用尺寸观察器记录已完成布局的节点高度与 SVG 源／目标纵向坐标，避免定时器读布局提前推进动画而误判端点延迟；比较曲线与折线端点和真实 Handle 中心，允许小于 1 个画布像素的误差。高度变化须经过多个中间值、单调到达自然高度且节点位置不变；相同高度不要求动画。另覆盖图片／视频动画中途再次生成、切换结果，以及系统减少动态效果；原有加载高度、提示定位和错误恢复检查继续保留。

本轮执行下述完整定向入口共 5 文件、75 项通过，`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。12 组就绪场景累计 204 次布局采样，两种连线端点纵向偏差均为 0；4 组中断均取消旧动画，保留高度最大差异 0.3125 个画布像素；减少动态效果的 2 组直接到达最终高度。8 组“生成中→加载中”累计 160 帧高度差为 0，提示位置差小于 0.001 个画布像素。记录仍为 `artifacts/media-height/measurements.json`。当前模板 GET 返回 HTTP 401，未取得最新响应；使用已有 HTTP 模板与正式投影，不调用真实生成接口，未运行全量测试或生产构建。

定向入口：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodeSizes.test.ts src/page/canvaspage/nodes/taskNode/components/ImageContent.test.tsx src/page/canvaspage/nodes/taskNode/components/VideoContent.test.tsx src/page/canvaspage/graphDocument.test.ts scripts/canvas-media-height.browser.test.ts`。尺寸单测区分 React Flow 实测高度与协议布局 `size`；组件测试覆盖所选缩略图、视频悬停播放、A→B→A 重新等待及旧解码迟到隔离，图文档测试回归保存与回读边界。

浏览器测试自行启动独立随机端口 Vite 与无头 Edge，复用正式 TaskNode、React Flow、Store、图投影和仓库 HTTP 模板，在 React.StrictMode 下隔离所有业务接口；开发缓存为 `node_modules/.vite-media-height/`，不关闭用户已有服务。通过门闩延迟封面响应并逐帧检查首次生成、提交／排队／生成、成功后待加载、生成失败、失败重试、封面 404 和快速结果切换。75% 缩放检查画布坐标高度；接口宽高刻意与部分缩略图比例不同，确保最终显示仍使用缩略图自然比例。原始测量记录与截图写入 `artifacts/media-height/`。

背景追加核对：采样记录增加节点外壳与加载遮罩的计算背景，并保存 `image-loading.png / video-loading.png`。单独重跑上述浏览器文件 1 项通过，两类遮罩均与外壳默认背景一致；该轮未重复类型检查或构建，完整高度变更的验证结果仍见下段。

加载组件复用核对：记录进一步包含状态文案、图标尺寸／颜色／动画、文字字号／颜色、排列方向、间距及状态层数量。运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/components/ImageContent.test.tsx src/page/canvaspage/nodes/taskNode/components/VideoContent.test.tsx scripts/canvas-media-height.browser.test.ts`，3 文件共 10 项通过；类型检查与差异检查通过。实测图片、视频各阶段使用同一套加载样式且均只有一个状态层，截图已复核；未重复完整测试集或生产构建。

连续切换复核：同一浏览器文件改为在连续 20 帧中从生成状态切换到成功待预览，比较节点高度、图标中心及文字边界；图标仍正常旋转，只比较其中心，避免旋转外接矩形造成误报。额外门闩保留真实解码并延迟其 Promise 交付，用于检查“下载结束但预览未就绪”阶段。多结果与四档缩放复用真实 TaskNode，不调用生成接口。修复前捕获视频多结果的图标／文字下移 11 个画布像素，原始记录为 `artifacts/media-height/before-transition-fix.json`；每轮采样在断言前写入 `measurements.json`，失败也保留现场。预期位置差异小于 0.75 个画布像素、阶段间高度差小于 1，兼容浏览器的亚像素与 React Flow 整数测量；结果就绪后允许按自然比例改变高度。

本轮执行命令为 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodeSizes.test.ts src/page/canvaspage/nodes/taskNode/components/ImageContent.test.tsx src/page/canvaspage/nodes/taskNode/components/VideoContent.test.tsx scripts/canvas-media-height.browser.test.ts`，4 文件、23 项通过；类型检查与差异检查通过。最终 8 组转换共 160 帧高度差为 0，位置最大差异小于 0.001 个画布像素；整个专项记录 368 帧，生成／加载及多结果截图已复核。模板请求本轮超时为 HTTP 000，未取得当前响应；未运行生产构建、全量测试或真实生成服务。

本轮修改前，图片／视频尺寸用例均暴露重新生成退回 360px；真实浏览器在成功后等待封面时暴露外框塌缩。初次执行因沙箱禁止 esbuild 子进程而报 `spawn EPERM`，获得沙箱外执行后完成上述复现。最终上述 5 个文件共 75 项通过，`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 均退出 0；10 个涉及文件的 UTF-8 和新增说明中的 7 个本地链接检查通过，图片及视频截图已复核。未运行全量测试或生产构建。当前模板 GET 返回 HTTP 401，未取得在线响应；测试不触发真实生成任务。新增及修改的 `.test.ts/.test.tsx` 按现有 `.gitignore` 规则保留在工作区，未强制加入 Git。

## 图片视频阶段尺寸验证（2026-11-27）

本节为旧版阶段记录，当前检查见[图片视频等面积验证](#图片视频等面积验证)。

2026-12-11 现行断言更新：`scripts/canvas-toolbar-smoke.mjs --media-stage-size` 的完成态、上传替换及刷新宽度统一检查 460；素材比例和服务端原始 `size: { width: 320, height: 208 }` 的保存断言保留，区分展示与持久化。上传单测同步检查各阶段保持 460 宽。脚本通过 `node --check`，本轮未重跑完整脚本；实际 88 项定向测试、类型检查及隔离浏览器结果见[节点尺寸](../features/canvas.md#节点尺寸与文本拖拽)。重跑使用 `/design/` 基址。下面的 460→320 与 160 项结果为当时的历史记录。

完成生产构建，启动独占 preview 并设置 `WEB_BASE`（包含 `/muse`）后运行 `node scripts/canvas-toolbar-smoke.mjs --media-stage-size`。专项复用隔离鉴权、配置、生成与保存接口；检查真实添加图片／视频、提交和生成中为 460×360，完成后 320 宽且按横竖缩略图固有比例显示。Job 和上传结果使用门闩暂停，确保阶段检查发生在回写前；上传使用浏览器真实 PNG／MP4 文件，正式结果故意返回旧 size、零像素宽高，核对替换、原值保存及刷新。回读保留旧结果的 generating 状态用于验证处理中容器，不请求真实生成服务。`--media-failure` 复查错误展示及尺寸保持。旧 `node-size-removal-smoke.mjs` 含早期协议前提，不作为本次默认验收入口。

定向测试入口包含 `nodeSizes.test.ts`、`graphDocument.test.ts`、`canvasMediaImport.test.ts`、`canvasResourceNodes.test.ts`、`canvasStore.grouping.test.ts`、`ImageContent.test.tsx`、`VideoContent.test.tsx`、`canvasPlacement.test.ts`、`canvasConfigRuntime.test.ts`、`canvasGenerationState.test.ts`。新增尺寸测试区分运行态覆盖、旧结果、空态和缺失像素尺寸；上传测试覆盖 460→320、保存回读、撤销重做及协议原值。既有剪辑上传断言按当前连线同步协议校正，业务剪辑逻辑未改。部分本地测试沿用 `.gitignore` 忽略规则。

本轮验证：上述 10 个测试文件共 160 项通过，`npm run typecheck`、`npm run build`、`git diff --check` 通过；构建仍有既有的大 chunk 提示。生产预览 8957 的 `--media-stage-size` 和 `--media-failure` 均通过。阶段专项额外核对了保留旧结果的生成中外框、图片完整等比展示和上传原始 size 保存；独立状态样例前清理隔离浏览器的历史 Job 日志，避免手工切换状态触发旧任务恢复。线上模板接口因本机代理不可达（HTTP 000）未核对，未执行真实后端上传或生成。

## Entity 新结果验证入口（2026-11-30）

`src/page/canvaspage/canvasEntity.test.tsx` 核对新结果原值透传、公共信息优先级、重复添加、保存及审核身份；`scripts/entity-results.browser.test.ts` 自行启动独占开发／生产预览服务和无头 Edge，隔离业务请求，验证画布与首页重复选择及共用双图预览。生产检查前先运行 `npm run build`，之后执行 `node node_modules/vitest/vitest.mjs run scripts/entity-results.browser.test.ts`；两项检查通过。测试沿用现有 Git 忽略规则，未新增依赖或改变构建配置。详细字段、定向回归结果与未核对在线响应的限制见[Entity 结果协议](../features/canvas-entity-results.md#验证依据与范围)。


## done 直接发送验证（2026-11-30）

`scripts/canvas-toolbar-smoke.mjs --chat-done` 使用已有隔离画布和后端夹具，从待回答历史进入，切到 Agent 后实际按 Enter 连发六次：首次 422 保留草稿及旧卡，随后覆盖 awaiting_user／finished／aborted／error 后再次发送，检查受理后旧卡无提交入口、主输入不调用 resume、没有受理确认提示及同步／重试按钮、390px 展示和刷新零自动 POST。旧 `--chat-upgrade` 的输入预期同步调整为解锁，pendingAsk 恢复不再创建空等订阅。

执行：`npm run build` 后启动独占 `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8957 --strictPort`，设置 `$env:WEB_BASE='http://127.0.0.1:8957/muse'`，运行 `node scripts/canvas-toolbar-smoke.mjs --chat-done`。截图保存在 `artifacts/canvas-action-bar/chat-done-390.png`，生产构建日志为 `artifacts/chat-done-build.log`。

定向集成测试 `chatDoneSubmission.test.tsx` 保留真实发送／恢复 Hook、SSE 解析、Store 和卡片，只隔离 HTTP，覆盖四种 done 后下一条真实请求、旧 pending／acceptedRunId 不阻塞发送、拒绝、无 initial 的 done、刷新无自动重发、卡片互斥及迟到历史／窗口通知；`museCanvasRun.test.ts` 验证四种 done 后迟到正文、initial、done 和旧控制柄不能影响新运行。受影响的素材测试删除原请求重试旧预期，保留请求快照、完整节点和零自动重发断言。测试均用 .test.ts(x)；新增及原有忽略文件按仓库规则保留在本地，不强制加入 Git。

扩大回归曾运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat src/api/chat.muse.test.ts src/api/chatStreamProtocol.test.ts`：37 文件、340 项中 335 通过、5 失败。失败集中于本次未修改的 `chatWindowSync.test.ts`（存储内存兜底预期 1 项）、`chatStreamProtocol.test.ts`（严格 Schema 与旧样例预期 3 项）及 `chat.muse.test.ts`（旧传输样例 1 项）；没有为了通过测试修改这些协议或存储模块，也不报告扩大回归全部通过。

功能、字段和未核对在线接口的边界见[聊天](../features/chat.md#done-后直接发送-chat2026-11-30)。测试和浏览器均使用隔离请求，不代表真实后端验收。


最终定向回归通过 10 文件、169 项：`museCanvasRun.test.ts`、`chatDoneSubmission.test.tsx`、`useChatRunRecovery.test.tsx`、`useChatSend.acceptance.test.tsx`、`useChatSend.serverValidation.test.tsx`、`MuseToolPartCard.test.tsx`、`useChatSend.uploadMentions.test.tsx`、`useChatSend.assetRegistration.test.tsx`、`chatMaterialEntrypoints.test.tsx`、`useAiChatDialogController.materials.test.tsx`，均位于 `src/page/canvaspage/chat/`。其中补充验证 done 后后台查询失败不重新锁定、done 先于旧执行态历史响应时不重建订阅。脚本语法、文档本地链接、UTF-8 与 diff 检查通过。


最终产物的 `npm run typecheck`、`npm run build` 均退出 0，构建保留既有大分包提示；`WEB_BASE=http://127.0.0.1:8957/muse` 下的 `--chat-done` 浏览器检查退出 0，390px 截图已核对，确认提示区不存在。验证后关闭本次独占预览。未连接真实后端；在线 node-templates 请求返回 HTTP 000，未核对当前模板。


同日复查先用新增用例复现两组失败：存在旧 pending／acceptedRunId 时接续 done 未解锁，以及旧停止请求失败在 done 后重新锁定或污染新轮。补修后，`chatDoneSubmission.test.tsx` 将卡片接续扩为四种 reason × 三种旧记录矩阵；`useAiChatDialogController.materials.test.tsx` 核对旧停止回执隔离；`museCanvasRun.test.ts` 补充其他窗口已切换 activeRun 后旧订阅隔离；新增本地 `chatCancellation.test.ts` 检查 initial 前停止只绑定新请求、已知接续目标不被旧 pending 改变、迟到成功不复活取消事务。仍遵守测试忽略规则，未强制加入 Git。


复查补修的定向回归为 11 文件、188 项，全部通过（上轮 10 文件之外新增 chatCancellation.test.ts）；类型检查通过。新增真实控制柄用例分别让旧停止请求返回 false 或抛错，均不会 forceAbort 新控制柄；四种 done 与 none／pending／accepted 三种旧记录的接续矩阵通过。源码检索确认画布聊天不含 ChatSubmissionNotice、retrySubmission、persistSubmission、同步状态／重试原请求按钮和受理不明提示。此处统计仅为本次定向集，上述扩大回归的 5 项失败未改动或重新计为通过。


本次复查的最终生产构建退出 0（保留既有分包体积提示），8957 独占预览下 `--chat-done` 再次退出 0，确认实际页面四种 done 连续发送、受理后旧卡不可提交、无确认提示及同步／重试按钮、刷新零自动发送。文档链接、UTF-8 和 diff 检查通过，独占预览已关闭。仍未进行真实后端联调或重新核对在线节点模板。

## 音频节点隔离验证（2026-12-05）

`scripts/canvas-audio.browser.test.ts` 自行启动本机 Vite 与独立无界面 Edge，加载正式 TaskNode、React Flow、节点投影和 Store，拦截业务网络并提供真实 PCM 音频。当前定向命令：`node node_modules/vitest/vitest.mjs run scripts/canvas-audio.browser.test.ts src/page/canvaspage/nodes/mediaToolbar.test.tsx`。验证固定 SVG 首屏加载、没有进度定位／音量控件、没有波形媒体 fetch、播放暂停及时间、音波区域拖动、播放按钮不拖动、Ctrl 多选、切换资源、错误重试和只读试听；2026-12-14 增加只展示的播放进度线，检查范围见下文。边界见[固定音波播放器](../features/canvas.md#音波播放器与公共功能边界2026-12-05)。截图为 `artifacts/canvas-audio/player.png` 和 `node.png`；结束后关闭本轮浏览器及服务器。

`canvas-toolbar-smoke.mjs --drag-hotspots` 的音频正文目标改为静态音波图片，独立控件目标改为播放按钮。旧完整脚本的其他夹具未修改，不将定向测试等同于完整冒烟。真实解码不再需要，已删除 `audioWaveform.test.ts`；新增浏览器测试继续遵循仓库的 `*.test.ts` Git 忽略规则。

本轮最终结果：媒体工具栏 38 项、独立 Edge 1 项，共 39 项通过；类型检查、差异空白检查通过，实际节点截图已复核。浏览器 404 日志来自失败重试用例，不是页面异常。没有执行生产构建、完整旧冒烟或真实业务联调；当前模板 GET 返回 401 的边界记录于功能说明。

音频统一尺寸验证使用 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodeSizes.test.ts src/page/canvaspage/graphDocument.test.ts scripts/canvas-audio.browser.test.ts --reporter=dot`。2026-12-14 更新后覆盖空态及有数据态均为 460×220、状态稳定、原协议尺寸保存回读，并验证圆角底板不缩小原 SVG、竖线播放／暂停／结束及资源切换；公共拖动、多选和只读交互继续由既有隔离浏览器用例检查。竖线展示与进度定位控件分开：没有点击／拖动定位或音量控件，没有额外音波媒体 fetch。实际结果及当前接口核对限制见[音频统一尺寸](../features/canvas.md#音频统一尺寸波形底板与播放进度2026-12-14)。新增截图为 `artifacts/canvas-audio/progress.png` 和 `empty.png`。

本轮高度调整结果：5 项定向测试通过，56 项按筛选跳过；类型检查和 diff 空白检查通过，紧凑节点实际截图已核对。未重跑生产构建、全量测试或真实业务联调；模板接口仍返回 401。

音频底栏三列布局沿用 `scripts/canvas-audio.browser.test.ts`：新增实际边界测量，验证当前时间位于左端、总时长位于右端、播放按钮处于整行中心，并复用播放、多选、拖动、空态高度和只读检查；时间断言改为分别读取左右文本，不再匹配斜杠串。

底栏布局本轮独立 Edge 1 项、类型检查、UTF-8 与差异空白检查通过，实际节点截图已复核；未重跑生产构建或真实后端联调。
