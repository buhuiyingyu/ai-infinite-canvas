# 项目核查记录

## 2026-12-24 首页与画布 AI 对话框的 Skill 悬停预览

首页与画布 AI 对话框共用的[三栏面板](../../docs/features/skills.md#首页与-ai-会话三栏选择面板2026-12-16)通过 `onMouseEnter` 立即预览。精简后 `SkillAvailability.test.tsx` 的 5 项面板定向测试通过，覆盖移入即时切换、移出保留、高亮、禁用和确认写入。

隔离 Edge 用例 `scripts/skill-readonly.browser.test.ts` 通过，使用模拟 Skill 接口核对两个入口的封面、详情、标签、禁用状态、移至右栏保留预览、确认写入与七组视口。未联调真实后端或执行生产构建。

两份测试文件受 Git 忽略规则约束。精简前的扩展检查发现收藏空态旧文案断言及其他模块的类型错误，本轮未重复全量类型检查。

## 2026-12-21 画布独立发送与任务卡上推

[任务卡](../../docs/features/chat.md#画布独立发送与任务卡上推)初始回归复现画布提交期间仍可勾选。调整后 Vitest 定向执行 9 个文件共 151 项通过，含隔离 Edge 的 `scripts/chat-task-dock.browser.test.ts`。已查看 `artifacts/chat-task-dock/solo-partial.png` 和 `solo-inline.png`，核对原位进度、剩余数量和全部发送后的操作区移除。浏览器模拟画布受理和查询状态，未进行真实生成或生产构建。模板接口返回 HTTP 401，使用仓库模板样例核对。

按项目配置检查应用源码与 8 个定向测试文件，641 个入口无诊断。全量类型检查仍有下文记录的 7 条既有测试诊断，涉及 `muse-chat-20261217.json`、`flowConfirmation` 缺失及关联回调类型。

## 2026-12-21 同轮同类生成提示合并计数

[本轮末尾的生成提示](../../docs/features/chat.md#本轮末尾的生成提示)按类型、显示状态合并，独立统计工具调用与非清单媒体任务。实现前 8 项专项测试中有 4 项复现重复提示。实现后 `node node_modules/vitest/vitest.mjs run` 定向执行 14 个文件、220 项全部通过，包含 8 项专项测试，覆盖同轮多段、数量变化、重放、错误原文、取消和换轮。

隔离 Edge 执行 `scripts/chat-message-spacing.browser.test.ts` 和 `scripts/chat-activity-shimmer.browser.test.ts`，2 项通过。启动时出现 WebSocket 端口占用提示，页面和断言正常完成。已查看 720px、360px 截图，确认两次图片、三次视频、一次音频调用只显示三行，单项不显示数量。使用模拟消息，未执行真实生成和生产构建。

按项目配置检查应用源码及 `chatGenerationHints.test.tsx`，631 个入口无诊断。全量 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 仍有 7 条既有测试诊断，涉及缺少 `muse-chat-20261217.json`、`flowConfirmation` 和相关回调类型。

## 2026-12-21 聊天生成清单随画布更新状态和成功数

[清单逐项状态](../../docs/features/chat.md#生成任务逐项进度)修复前，新增断言有 4 项失败、原有 43 项通过。初版验证发现只按 Job 取缓存时，两条错配的受理记录会互相借用终态。现于查询校验后为固定节点保留[原节点身份](../../docs/features/runner.md#生成清单的查询进度)，清单按原尝试核对。只读历史不从画布推断终态，原节点重试不会改写原消息。

定向 Vitest 10 个文件共 301 项通过，覆盖清单展示和查询回写、原节点重试、聊天 Job 入口、媒体归并、任务生成、查询与状态清理。另用隔离 Edge 运行 `scripts/chat-task-dock.browser.test.ts`，1 项通过。三项任务先后经历 100% 进度、一条媒体成功和乱序的整批画布成功，成功数依次为 0、1 和 3。测试拦截业务请求，未发起真实生成。修改的三个测试文件受仓库忽略规则约束。

沿用项目编译配置检查生产源码及两个相关源码测试，632 个入口文件无诊断。全量 TypeScript 检查前后均为 7 条既有测试诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 和关联的类型推断。模板 GET 返回 HTTP 401，依据仓库的图片／视频模板样例核对。未执行生产构建和真实后端联调。

## 2026-12-21 图片、视频与音频生成提示移至本轮末尾

[本轮末尾的生成提示](../../docs/features/chat.md#本轮末尾的生成提示)仅调整聊天列表和气泡布局。最初 4 项专项用例均复现了提示出现在正文之前的顺序。实现后补测实时正文增量与等待行交接，专项 5 项均通过。定向 Vitest 共 13 个文件、192 项通过，包含上述用例、取消、恢复、清单、问询、错误与滚动。隔离 Edge 另通过 `chat-message-spacing.browser.test.ts` 和 `chat-activity-shimmer.browser.test.ts` 两项，核对 720px 和 360px 下提示在思考与下一轮发言之间，以及扫光、取消和减少动态效果。使用本地模拟消息，未触发真实任务，未执行生产构建。

沿用项目 TypeScript 配置检查应用源码及新增单测，630 个入口无诊断。全量 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 最终与修改前相同，仍有 7 条测试诊断，涉及缺少 `muse-chat-20261217.json`、`flowConfirmation` 和相关回调类型。`git diff --check` 通过。

## 2026-12-21 会话图片审核通过后回写画布

[会话审核回写](../../docs/features/chat-asset-audit.md#普通图片通过后回写画布)在正式实现前有 6 项回写断言失败、13 项保护用例通过。实现后扩展到 29 项专项测试。模拟保存测试最初误将两份图片模板的嵌套参数指向同一对象，持久化清理重复引用后造成额外差异。改为按真实 JSON 响应独立构造每份样例，验证仅通过的图片进入 `nodes/save`，版本确认、模拟查询和重新投影均保留登记值。未修改保存协议。

定向 Vitest 最终通过 14 个文件、259 项。覆盖 `chatAssetAuditCanvas`、`chatAssetAudit`、`chatAuditMaterials`、`chatAuditRegistration`、`useChatConflictRun.assetAudit`、`chatUserMaterials`、`museMessageParts`、`useChatRunRecovery`、`chatCancellationFlow`、`useChatSend.assetRegistration`、`homeChatEntryRecovery`、`canvasMaterialAudit`、`canvasHttpProtocol` 和 `graphDocument`。沙箱首次阻止 esbuild 子进程，获准后使用已安装 Vitest 执行。新增 `chatAssetAuditCanvas.test.ts` 按现有规则被 Git 忽略，留在本地。

额外运行 `cardBundleSave.test.ts` 有 29 项通过、13 项失败，与[既有回执身份、版本和错误文案预期](../../docs/features/flows.md)相同。完整 TypeScript 检查在业务改动前后均有 7 条既有测试诊断，涉及缺失的 `fixtures/muse-chat-20261217.json`、`flowConfirmation` 及相应参数推断。沿用项目编译选项单独检查生产源码与本次新增测试，629 个入口文件无诊断。当前模板 GET 返回 HTTP 401，使用已有接口样例核对，未执行生产构建、浏览器端到端或真实服务联调。

## 2026-12-21 取消问询后逐题显示未回答

[取消问询](../../docs/features/chat.md#继续发送或取消后的问询记录)受理后与直接发送新消息一致，每题显示“未回答”。修改前 3 项测试分别复现跳过状态、选择与自填内容、已取消历史中的旧值出现在摘要中。修正后仅缓存已提交的答案，按会话、轮次和动作 ID 隔离，取消失败保留表单草稿。此规则取代下方早期记录中取消后保留答案的行为。

Vitest 执行 `askUserHistory`、`askUserQuestions`、`useChatAskSubmission`、`MuseToolPartCard`、`chatDisclosure` 和隔离 Edge 的 `chat-ask-history`、`chat-message-spacing`、`chat-ask-button`，共 8 个文件、96 项通过。覆盖同一位置替换动作、取消重试、服务端取消终态、提交后重开抽屉。已查看 390px 下选择并自填后取消和 960px 下跳过并自填后直接发送的截图，两条路径均显示两项“未回答”。测试按仓库规则由 Git 忽略，浏览器使用模拟接口，未执行真实后端联调或生产构建。

应用源码及四个相关测试文件的 TypeScript 检查通过。全量 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 仍有 7 条既有诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 和样例回调类型。

## 2026-12-21 未提交就继续发送的问询摘要

[继续发送后的问询记录](../../docs/features/chat.md#继续发送或取消后的问询记录)逐题显示“未回答”。修改前 6 项用例复现选项、自填、跳过和预填值出现在摘要中。补测还发现，发送失败后重新读取相同预填内容会覆盖用户改答。修正后仅合并实际变化的预填值。提交和取消受理后仍可回看相应内容，正式回答以服务端记录为准。

Vitest 运行 `askUserHistory`、`askUserQuestions`、`useChatAskSubmission`、`MuseToolPartCard`、`chatDisclosure` 以及隔离 Edge 的 `chat-message-spacing`、`chat-ask-history`、`chat-ask-button`，8 个文件共 94 项通过。已核对 960px 下跳过一题、自填一题后直接发送和 390px 下主动取消的截图，重开抽屉后两条路径的摘要均符合预期。本地测试按仓库规则由 Git 忽略，浏览器使用模拟接口，未执行真实后端联调或生产构建。

应用源码和四个相关测试文件的 TypeScript 检查通过。全量 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 仍有 7 条既有诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 和样例回调类型。

## 2026-12-21 问询摘要题答字号

[问询摘要](../../docs/features/chat.md#已回答问答卡的询问标题)在列表上统一设置字号。隔离 Edge 的 `scripts/chat-message-spacing.browser.test.ts` 在 720px、360px 下实测，修改前问题为 12px，答案为 14px。修改后两道问题、“已跳过”和“高屏比竖版 9:16”均为 12px。已查看两种宽度的截图。该用例与 `askUserQuestions`、`askUserHistory`、`chatDisclosure` 共 31 项通过。应用源码和本次类型检查包含的三个测试文件无诊断。浏览器用例按仓库规则由 Git 忽略，未执行生产构建或真实后端联调。

## 2026-12-21 问询标题对齐与重复跳过

[问询标题](../../docs/features/chat.md#已回答问答卡的询问标题)和上方活动的图标与文字左沿偏差均为 0px。修改前浏览器测得相邻活动间距为 4px，活动到问询为 12px，另有 3 项表单用例因仍有跳过提示而失败。修改后 720px、360px 下问询开合时，上一行到标题均相隔 4px。返回已跳过题目时[跳过按钮](../../docs/features/chat.md#问询卡逐题跳过)仍可用，末题重复跳过不自动提交，提交中仍锁定。

使用 Vitest 运行 `askUserQuestions`、`askUserHistory`、`chatDisclosure`、`MuseToolPartCard`、`useChatAskSubmission` 和隔离 Edge 的 `chat-message-spacing`、`chat-ask-button`、`chat-ask-history`，共 8 个文件、89 项通过。已查看 `artifacts/chat-ask-history/` 中两种宽度的间距与跳过截图。应用源码和本次三个测试文件的 TypeScript 检查通过。测试按仓库规则由 Git 忽略，未执行生产构建或真实后端联调。

## 2026-12-21 继续发送和取消后的问询记录

[问询记录](../../docs/features/chat.md#继续发送或取消后的问询记录)使用原问询位置和“询问”标题。修改前 8 个新增用例复现旧表单、缺少标题、待答提示残留和迟到动作仍提交。补充检查还发现，改答前的选项会覆盖草稿，同一位置换动作时旧答案可能沿用。修正后用 `node node_modules/vitest/vitest.mjs run` 运行聊天目录的 `askUserHistory`、`askUserQuestions`、`useChatAskSubmission`、`MuseToolPartCard`、`chatDisclosure`、`chatCancellationPresentation`、`chatDoneSubmission`、`useAiChatDialogController.layout`、`useChatMessageAutoScroll` 九个测试文件，150 项通过。

隔离 Edge 的 `scripts/chat-ask-history.browser.test.ts` 首次发现重开抽屉后部分作答丢失。将摘要保留在本次访问的对话框内存后，960px 输入发送和 390px 取消问询均可回看，Enter 和空格开合正常。`chat-message-spacing.browser.test.ts` 原断言要求收起后到正文 16px，Git HEAD 与本次均实测 12px。按 12 月 19 日已确认的间距补测三种记录，连同 `chat-ask-button.browser.test.ts` 最终 3 个浏览器用例均通过。截图位于 `artifacts/chat-ask-history/`。测试文件由 Git 忽略，本次没有请求真实后端或执行生产构建。

应用源码与本次四个测试文件通过 TypeScript 检查。修改前后全量 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 均有 7 条诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 和样例回调类型。额外运行 `useAiChatDialogController.materials.test.tsx`，24 项通过，1 项旧人脸审核图标断言失败。改用内存加载 Git HEAD 聊天源码后在同一行复现，未改动审核逻辑。

## 2026-12-21 问询卡逐题跳过

[问询卡](../../docs/features/chat.md#问询卡逐题跳过)保留整卡取消，在主按钮左侧增加“跳过”。修改前 5 项断言因缺少按钮和缺答提示未更新而失败。修改后 `askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx`、`useChatAskSubmission.test.tsx` 共 71 项通过。`scripts/chat-ask-button.browser.test.ts` 在隔离 Edge 通过 720px、360px 的键盘跳过、返回改答、按钮顺序、末题等待确认与布局检查。测试文件按仓库规则忽略，未连接真实后端。

本次修改的 5 个源码和测试文件及其依赖通过定向 TypeScript 检查。全量类型检查在其他测试中仍有 7 条诊断，涉及缺失的 `muse-chat-20261217.json`、`flowConfirmation` 及样例回调类型。未运行生产构建。

## 2026-12-20 生成确认卡等待操作

[生成清单操作区](../../src/page/canvaspage/chat/GenerationChecklistFooter.tsx) 复用按钮加载态和会话锁。隔离 Edge 延迟本轮 `done`，修改前两个按钮均禁用但加载图标为 0 个。修改后 `scripts/chat-task-dock.browser.test.ts` 通过，覆盖准备提示、两个按钮同时加载、320px 窄屏、解锁、零选中、提交和取消、拒绝重试与受理归位。另运行 `MuseToolPartCard`、`chatTaskDock`、`useChatAskSubmission`、`chatDoneSubmission` 四个测试文件，102 项通过。浏览器测试文件按仓库规则忽略。

定向 TypeScript 检查覆盖操作区和浏览器脚本，均无诊断。模板 GET 返回 401，沿用已有模板样例。未运行全量类型检查、生产构建或真实生成。行为说明见[聊天](../../docs/features/chat.md)。

## 2026-12-19 生成任务占位高度与画布聚焦

[生成占位与结果适配](../../docs/features/canvas-node-placement.md#生成占位与结果适配验证)修复临时加载卡只有 70px 高、聊天操作打断镜头和首次生成结果越界的问题。修改前 6 项新增聚焦用例失败。最终定向 Vitest 14 个文件共 378 项通过，覆盖加载组件、聚焦生命周期、聊天清单聚焦、Job、上传、图投影及图片视频预览。大测试文件沿用原有 Hook 挂载容器，只增加场景与断言，无新界面职责。测试文件按仓库规则在本地忽略。

已有 `scripts/canvas-new-node-focus.browser.test.ts` 通过。隔离 Edge 另外复测 1260×908 窗口的实际外框、初次聚焦、同 ID 结果和换 ID 替换、遮挡恢复及用户接管。接口使用模拟数据，未运行生产构建。模板 GET 返回 401。已有 `chatChecklistCanvas.test.ts` 因缺少 `chat/fixtures/muse-chat-20261217.json` 无法收集，全量类型检查仍有相关的 8 条诊断。仅在内存中排除直接引用缺失样例的 5 个测试后，剩余 776 个文件类型检查通过。

## 2026-12-19 收紧询问标题下方间距

[已回答问答卡](../../docs/features/chat.md#已回答问答卡的询问标题)收起后，`AskUserSummaryCard` 的下边距改为 4px，`ChatBubble` 不再给它的下一行额外指定卡片间距。只改现有根节点样式与相关注释，复用折叠状态和原有组件。

隔离 Edge 用模拟消息渲染真实气泡。修改前 380px 窗口实测收起的询问到思考为 16px，相邻思考为 4px。修改后 320、380、680px 下两处均为 4px，询问后接正文为 12px，展开和已取消卡片到下一条活动仍为 16px。鼠标、Enter、空格、重新展开及减少动态效果模式通过。问答、活动、自动滚动和取消展示 4 个测试文件共 56 项通过。仅调整展示间距，未运行全项目类型检查、生产构建或真实后端联调。

## 2026-12-19 读取文件与加载技能共用折叠详情

[`ChatActivity`](../../docs/features/chat.md#活动摘要展开与收起) 将读取文件的公开名称、推荐标记和说明移到竖线右侧，复用已有的折叠按钮和面板。修改前两项文件读取测试复现只有名称时缺少展开入口。首轮回归遇到消息列表组件引用变动，待工作区更新后重跑 `MuseToolPartCard.test.tsx`、`useChatMessageAutoScroll.test.tsx`、`chatCancellationPresentation.test.tsx` 共 42 项通过。测试文件沿用 Git 忽略规则。

隔离 Edge 使用模拟活动数据，在 320px 宽度验证读取文件、加载技能和思考可分别开合，鼠标、Enter、空格和减少动态效果设置生效。竖线同色同宽（1px），文字缩进 20px、行高 18px，长名称无横向溢出。未连接真实后端。复查全项目类型仍有缺失 `muse-chat-20261217.json` 及相关的 8 条既有诊断，本次修改文件无报错。

## 2026-12-19 加载技能与思考共用折叠详情

[`ChatActivity`](../../docs/features/chat.md#活动摘要展开与收起) 将技能名和推荐标记移入折叠面板，保留原有状态图标和公开说明。修改前，只有名称的推荐和手选技能都没有折叠入口。修改后 `MuseToolPartCard.test.tsx`、`useChatMessageAutoScroll.test.tsx` 和 `chatCancellationPresentation.test.tsx` 共 38 项通过。测试文件沿用 Git 忽略规则。

隔离 Edge 在 320px 宽度下验证鼠标、Enter、空格、独立开合及减少动态效果设置。技能、思考和加载失败的长名称技能均为 1px 同色竖线、20px 文字缩进、18px 行高，无横向溢出。使用内存打包和模拟活动数据，未连接真实后端。全项目类型检查仍有缺失 `muse-chat-20261217.json` 及相关的 8 条既有诊断，本次修改文件无报错。

## 2026-12-19 问询卡显示取消并移除跳过

[待回答问答卡](../../docs/features/chat.md#待回答问答卡的取消按钮)恢复已有的整卡取消入口，移除逐题跳过和相关提示，保留服务端已保存的跳过记录。修改前定向测试复现取消按钮隐藏及缺答提示仍提供跳过。修改后 `askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx`、`useChatAskSubmission.test.tsx` 共 48 项通过。测试文件沿用 Git 忽略规则。

本地开发页导航超时，改用内存打包并单独加载样式后，隔离 Edge 在 320px 宽度下通过首题键盘取消和末题鼠标取消检查，未作答不能前进，无跳过按钮和底部横向溢出。全量类型检查仍报缺少 `muse-chat-20261217.json` 及关联的 8 条既有错误，本次修改文件没有诊断。未连接真实后端。

## 2026-12-19 取消成功暂停加载动画并移除重试按钮

`ChatMessageList` 从原轮取消成功回执派生 `loadingPaused`，`ChatBubble` 只暂停该轮 `.animate-spin`，保留接口片段、图标和状态文案。展示参数继续经过 `MuseToolPartCard` 传入生成清单与 Todo 胶囊／步骤弹层，使 Portal 改变 DOM 父级后仍暂停动画；默认 false，不进入消息、节点或浏览器存储。取消中、失败和其他轮不使用成功暂停。取消提示区移除重试按钮及请求处理，`ChatCancellationNotice` 只接收 record；接口确认任务继续时仍使用正常停止入口。

同步更新[聊天说明](../../docs/features/chat.md)、[取消边界与组件参数](../../docs/features/chat-cancellation.md)和[验证入口](testing-validation.md)。检查六个涉及的 TSX 文件，现有消息、卡片及步骤职责清楚，仅增加展示参数和原元素类名，保留 key、Portal、开合与焦点，未增加独立界面区域；修改函数的中文注释已维护。

验证：6 个定向单测文件共 81 项、2 个隔离 Edge 文件共 3 项通过。浏览器核对工具／媒体、生成清单、Todo 胶囊与步骤 Portal 的实际 animation-play-state 为 paused，同页其他轮仍为 running；接口原文和底部成功提示保留、取消中正常旋转、失败无重试按钮、恢复／发送清空和其他 Job 继续。修改前展示测试复现失败分支仍有重试按钮；新增浏览器夹具最初存在同 Job 原节点身份冲突，已按既有协议对齐，并将步骤断言改为实际无障碍文案后通过。测试文件沿用既有忽略规则。

全量类型检查仍有既有 `muse-chat-20261217.json` 缺失及衍生错误共 8 条，本次修改文件无新增诊断。差异空白、UTF-8 和更新链接已核对。本次仅调整展示，不修改节点字段、生成、保存或请求协议；浏览器使用已有节点模板夹具，不代表当前在线接口验证。未执行生产构建或真实后端联调。

## 2026-12-19 模型亮点各状态字号

[共用模型菜单](../../docs/features/models.md#模型列表图标亮点与悬停描述)的 `highlights` 字号由 11px 调至 10.5px 后，按最新要求统一为 10px。隔离 Edge 对节点、首页和 AI 会话逐一检查默认、悬停、键盘高亮、选中与禁用时的亮点字号。名称和描述分别保持 13px 和 11.5px，选中与悬停时两行顶部仍相距 20px。空说明不占位，模型名称居中。

[模型弹窗外观检查](../../docs/engineering/development.md#模型弹窗外观检查)与相关定向测试共 6 个文件 79 项通过，定向类型检查通过。节点模板 GET 返回 401，未取得当前响应。本次仅调整现有模型选项的排版，不涉及节点数据。未执行全量测试、生产构建或线上联调。

## 2026-12-19 取消期间保留接口已返回内容

`ChatBubble.tsx` 原先按本地取消状态筛掉非 completed／succeeded 的工具、公开活动和媒体片段，导致取消后已返回内容消失。本次只移除该展示过滤，原 parts 及状态保持不变；`ChatMessageList` 继续在本轮最后一条匹配消息之后追加唯一取消提示。卡片动作门禁、悬浮宿主、原轮断流、迟到事件丢弃、其他 Job 及发送即清空输入保持原逻辑。组件已有清楚职责且不足拆分检查阈值，未新增 JSX 区域、全局状态或协议字段。

同步更新[取消说明](../../docs/features/chat-cancellation.md)、[聊天说明](../../docs/features/chat.md)和[验证入口](testing-validation.md)，维护函数中文注释。新增 `chatCancellationPresentation.test.tsx` 覆盖取消中、成功、失败及接口确认继续执行，检查多段回复末尾的唯一提示、原始内容和状态保留、摘要展开与其他轮顺序。修改前 4 项中 3 项复现隐藏，修改后连同取消流、卡片、用户素材及发送生命周期共 5 文件／41 项通过。

两份隔离 Edge 脚本共 3 项通过，验证实际停止按钮、取消中及成功后保留正文／工具／媒体并在下方追加提示、迟到帧拒绝、其他 Job 继续、取消反馈不持久化、发送即清空以及 760／360px 布局。已查看 `artifacts/chat-cancellation/cancelled-360.png`；测试仍受仓库既有 Git 忽略规则管理，未修改忽略配置。

全量 `tsc --noEmit` 仍报告既有 `muse-chat-20261217.json` 夹具缺失及衍生错误，共 8 条，未新增本次修改文件的诊断；未伪造夹具或调整配置。差异空白、UTF-8 与本次文档链接已检查。本次仅修改消息展示，不涉及节点结构和落图，不调用真实生成或取消服务；未执行生产构建和真实后端联调。

## 2026-12-19 节点展开按钮统一为亮紫色

[节点操作区](../../docs/features/models.md#模型列表图标亮点与悬停描述)的模型、模式和配置按钮仅在自身弹层展开时使用 `#7B5BFF`。隔离 Edge 核对按钮文案、SVG、测试图片与备用图标，关闭弹层后恢复原色。首页和 AI 会话入口图标、名称与箭头不使用该展开色，列表选中名称仍为 `#6B45E0`。

[模型弹窗外观检查](../../docs/engineering/development.md#模型弹窗外观检查)与相关定向测试共 6 文件 79 项通过，定向类型检查通过。节点模板 GET 返回 401，未核对当前响应。本轮只调整按钮样式，不涉及节点字段。未执行线上联调、全量测试或生产构建。

## 2026-12-19 AI 对话发送即清空输入

按用户最新交互要求，`useChatSend.ts` 将画布聊天输入清理从受理回调移到消息入列时。发送前固定正文、素材、Skill、模型参数与清单快照，异步保存和请求继续使用原快照；同步门禁拒绝时保留输入。申请提交锁期间的编辑受指纹保护，initial、done、失败和取消不回填旧输入或清空新草稿。只调整本轮引用选中清理时机，节点字段、保存与受理后落图边界未改。发送 Hook 没有新增独立界面职责，复用原编辑器、消息列表和停止入口，不另拆组件或创建全局状态。

同步更新[聊天说明](../../docs/features/chat.md#发送立即入列与取消收尾2026-12-19)、[请求与落图边界](../../docs/features/chat-request-payload.md)、[取消说明](../../docs/features/chat-cancellation.md)、[状态职责](../../docs/engineering/state-stores.md)、[特殊业务规则](../rules/business-special-cases.mdc)及[验证入口](testing-validation.md)。受理后清理的旧规则按本次明确要求修订，首页交接不变；新增和修改函数的中文注释已核对。

验证：先用旧实现复现输入滞留（生命周期测试 3 项失败），调整后发送、混合素材、上传引用、后端校验、控制器、取消恢复、问答及共享 Job 的 13 个文件共 185 项单测通过；2 个隔离 Edge 文件共 3 项通过。浏览器挂载真实 `ChatReferenceEditor`，验证 HTTP pending 时用户消息已入列、正文为空、占位恢复且实际 prompt 保持原值，覆盖本地取消解锁、abort 失败恢复、done 与刷新和 760／360px 布局。已查看 `artifacts/chat-send-lifecycle/pending-sending.png`，没有触发真实生成；测试沿用既有 Git 忽略规则。

全量 `tsc --noEmit` 仍有既有 `muse-chat-20261217.json` 夹具缺失及其衍生类型错误，共 8 条。内存 TypeScript 检查仅排除依赖该缺失夹具的 5 个测试文件、包含两份浏览器脚本，共 776 个根文件、0 错误；未修改 tsconfig 或伪造夹具。`git diff --check` 通过。当前节点模板 GET 返回 401，使用已有模板和素材回归样例，未核对在线响应；未执行生产构建或真实后端联调。

## 2026-12-19 模型列表选中行配色

两张参考图分别取样得到选中背景 `#F2EEFF`、白色图标底框、图标 `#7B5BFF` 与名称 `#6B45E0`。[共用模型菜单](../../docs/features/models.md#模型列表图标亮点与悬停描述)已分开处理选中图标和节点展开入口的颜色。Edge 截图复核了选中背景、图标、底框及相邻默认和高亮行的底色。

[模型弹窗外观检查](../../docs/engineering/development.md#模型弹窗外观检查)和相关定向测试共 6 个文件 79 项通过，定向类型检查通过。浏览器使用测试 SVG，未联调线上图标。节点模板 GET 返回 401，未取得当前响应。本轮不涉及节点数据、生成或保存协议，未执行全量测试或生产构建。

## 2026-12-19 模型列表默认与悬停底色

[共用模型菜单](../../docs/features/models.md#模型列表图标亮点与悬停描述)的普通项图标底框此前始终为 `#F7F9FC`，与高亮行同色。按参考图取样调整后，Edge 实际组件截图中默认底框为 `#F2F3F5`，键盘高亮时为 `#EBEDF2`，行底色分别为白色和 `#F7F9FC`。隔离页面加载编译后的 Less，确认鼠标移入和移出、选中与禁用项悬停、减少动态效果下的配色。

节点、首页和 AI 会话相关的 6 个测试文件共 79 项通过，浏览器检查使用测试 SVG。节点模板 GET 返回 401，未取得当前响应。本轮只调整列表样式，不涉及节点数据或接口。未运行全量单测、生产构建或线上联调。

## 2026-12-19 Chat 主动取消与 abort 失败恢复

按用户确认的分支调整[取消流程](../../docs/features/chat-cancellation.md)：原 chat 在没有 runId 时由连接核对 requestId 并确认主动中止，显示取消成功、释放当前输入，不进入后台取消失败恢复；已有 runId 才调用 abort。后台取消失败后只读核对接口，原任务继续执行时保留“取消失败，任务继续执行中”提示，同时恢复 SSE、Job、清单及卡片操作和正常停止按钮；done 后移除过时提示。接口返回其他运行、pendingAsk 或空闲均走对应原逻辑。提示仅在内存，不新增 API／节点字段或持久化状态。

先用 3 项失败用例复现原 chat 取消被误报失败、输入未解锁及恢复后没有继续执行提示。实现后最终定向 Vitest 9 文件 121 项通过：取消协调／状态／流、发送生命周期／受理、真实控制器、运行恢复、问答提交及 Job 批次。覆盖 HTTP 200／initial 间隙、重复点击、业务失败与网络异常、继续执行反馈不暂停流或媒体、done 清理、其他运行／pendingAsk／空闲，以及旧回执隔离。

隔离 Edge 的 chat-send-lifecycle 两种场景与 chat-cancellation 旧场景共 3 项通过。采用独立 Vite 与受控 HTTP SSE，真实发送、恢复、流解析和消息组件正常运行；验证本地取消成功无额外 abort／context、后台取消失败后的事件续接、接口历史输出、正常停止入口、done 收尾、其他 Job 继续、760／360px 布局及刷新不恢复取消提示。截图在 artifacts/chat-send-lifecycle/ 和 artifacts/chat-cancellation/。未调用真实生成服务。

完整 TypeScript 检查仍为既有 8 项错误：5 份测试缺失 muse-chat-20261217.json，另有 3 项关联回调类型错误。仅在内存配置排除上述 5 份测试并纳入两份浏览器脚本后，776 个根文件检查通过，磁盘 tsconfig 未改。测试沿用现有 Git 忽略规则，未强制加入版本控制。模板 GET 返回 401，Job 回归采用已有真实模板样例；本次不变更节点结构、字段或适配。已检查涉及区域拆分，复用独立取消提示组件，控制器仅改变派生条件，没有新增完整 JSX 区域。最终差异空白、26 个涉及文件 UTF-8 和取消说明链接检查通过，已目视核对两种 360px 结果截图；补验真实控制器恢复停止按钮并再次取消，3 项通过。未执行全量测试、生产构建或真实后端取消联调。

## 2026-12-19 节点入口展开配色

[模型、模式和配置入口](../../docs/features/models.md#模型列表图标亮点与悬停描述)按各自的展开状态着色，取代此前入口图标常驻紫色的规则。隔离 Edge 核对悬停、点击、Esc 关闭后保留焦点、模型切换、同源和跨域测试图片、加载失败图标、首页和 AI 会话入口原色及菜单选中行。图标取样和带投影的截图分开核对，见[模型弹窗外观检查](../../docs/engineering/development.md#模型弹窗外观检查)。

模型菜单浏览器脚本、节点模型控件、会话工具栏、参数面板、首页输入控制器和会话模型选择共 6 个文件 79 项通过。两个修改的 TSX 及本地浏览器脚本定向类型检查通过。当前节点模板 GET 返回 401，依据仓库模板类型和样例核对，本次不涉及节点数据、生成及保存协议。未运行全量单测、生产构建或真实服务联调。

## 2026-12-19 取消反馈仅内存与接口状态恢复

按用户最新要求撤销此前 A 方案中的持久化取消状态和失败门禁。[取消说明](../../docs/features/chat-cancellation.md)对应两个协调模块均改用内存；旧 cancellation／run-cancellations 值不再读取，不重建本地 30 秒期限。恢复 Hook 只在当前取消期间阻止查询；失败触发一次接口核对，按 activeRun 解锁或续接，核对后清除旧反馈及原发送提示。重试中止旧查询，旧结果不能清理新操作；其他任务仍按自身身份执行。没有修改节点／消息协议或新增 JSX 区域，已有提示组件与控制器职责不变。

定向单测 9 文件 113 项通过，覆盖取消反馈、操作时序、发送、恢复、真实控制器、问答及 Job 隔离；随后补充迟到历史响应与再次取消竞争、接口确认后 Job 恢复两项，相关 2 文件 62 项通过，累计 115 项不同用例。隔离 Edge 的 chat-send-lifecycle 与 chat-cancellation 两个浏览器测试均通过，验证真实恢复 Hook 在接口空闲后解锁、旧发送中提示消失、取消状态不落盘及刷新不恢复，保留其他 Job 查询和 760／360px 布局检查。业务接口全部拦截，没有调用真实生成或取消服务。

完整 TypeScript 检查仍受既有 5 份测试缺失 muse-chat-20261217.json 及 3 项关联回调错误阻断，共 8 项。仅在内存检查配置中排除这 5 份测试、加入两份浏览器脚本后，776 个根文件检查通过；未修改 tsconfig，也不将此结果报告为全仓类型通过。本地新增及部分修改测试沿用 Git 忽略规则，未强制纳入版本控制。模板 GET 返回 401，Job 回归使用已有真实模板样例；不修改节点结构或适配。差异空白检查、19 个涉及文件的 UTF-8 及取消说明本地链接检查通过，并查看 360px 取消失败等待核对截图。不执行生产构建、全量测试或真实后端取消联调。

## 2026-12-19 画布重试提交节点 ID

[节点任务重试](../../docs/features/runner.md#节点任务重试接口2026-12-17)的请求体增加必填 `node_id`。更新断言后旧实现有 5 项因缺少该字段失败。修改后，`canvasJobRetry`、`canvasJobs`、`canvasGeneration`、`TaskNode.failure`、`canvasHttpProtocol` 和隔离 Edge 的 `canvas-job-retry.browser` 共 6 个测试文件、238 项通过。连续重试只更新任务 ID，超时或 503 后再次点击保留两个 ID。

使用项目 TypeScript 配置检查生产代码和本次两个测试文件，585 个根文件无诊断。全量 `npm run typecheck` 仍有聊天样例 `muse-chat-20261217.json` 缺失的 5 项错误及 3 项相关回调类型错误。模板 GET 返回 401，使用已有样例核对。未调用真实重试、生成或保存服务。

## 2026-12-19 三入口模型图标选中色

首页与 AI 对话分别挂载输入工具栏，节点挂载模型控件。[共用模型菜单](../../docs/features/models.md#模型列表图标亮点与悬停描述)在 Edge 中使用同源及跨域测试 SVG，选中项和入口实测均为 `#6B45E0`，入口图标背景透明，选中列表图标保留白色底框。检查切换、普通项悬停、403 失败图标及恢复、键盘操作和窄屏。修改前同一测试图标为 `#4A5160`。浏览器用例与首页、会话工具栏、聊天模型选择、节点模型控件共 5 文件 61 项通过，菜单组件与浏览器脚本定向类型检查通过。

用用户提供的图片和视频模型目录复测节点菜单，四个外链 SVG 在本机开发地址仍被拦截，已核对通用图标选中色，未验证部署域名。当前节点模板 GET 返回 401，本次依据已有模板和类型核对，未改节点结构或保存规则。未运行全量单测、完整类型检查或生产构建。

## 2026-12-19 节点操作区随输入框展开

[节点正文展开与收起](../../docs/features/node-actions.md#节点正文展开与收起)在隔离 Edge 复现了面板可用高度 328px、内容高度 330px 造成的外层滚动。修复后启用原生滚动条并挂载画布外壳，四类任务面板与正文均增高 160px，长文可滚动且不占用右侧宽度，390px 窗口下面板宽 342px。截图存于 `artifacts/node-panel-height/`。定向 Vitest 的 `TaskNodeBottomPanel.test.tsx`、`NodePromptReferenceEditor.test.tsx`、`mediaToolbar.test.tsx` 共 45 项通过。排除测试入口的 583 个根文件类型检查通过，完整类型检查仍有 5 项聊天样例缺失与 3 项相关回调类型错误。模板接口返回 401，使用仓库样例，无真实生成或保存请求。

## 2026-12-19 聊天发送立即入列与取消收尾

实现用户确认的 A 方案：[聊天](../../docs/features/chat.md#发送立即入列与取消收尾2026-12-19)在异步准备前入列，保留原受理落图与输入清理边界；[取消](../../docs/features/chat-cancellation.md)立即关闭本轮请求，失败释放本地等待但保留同会话发送限制。提示只使用取消中／取消成功／取消失败，已知运行可按原目标重试。历史不吞本地提交，未知请求不借用其他 activeRun；首条消息滚动等待视口挂载，保留现有折叠定位。新的发送提示独立为组件；AiChatDialog 仅调整状态传递，没有新增可独立拆分的业务区域，其已有素材、Portal 与输入区结构保留。

先运行受理和取消回归，复现 HTTP 等待未入列、initial 前未立即断流及组件外取消期限未收尾。实现后定向运行 14 个文件 193 项通过：发送 lifecycle／acceptance／serverValidation／assetRegistration／uploadMentions、chatCancellationFlow、chatCancellation、useChatRunRecovery、useChatMessageAutoScroll、useChatAskSubmission、useAiChatDialogController.layout、askUserQuestions、canvasJobBatch、首页 useHomeChatComposer。另补真实控制器 useChatStopController 的 2 项重复停止／失败禁发／重试解锁用例并通过；刷新无原气泡的取消失败展示补入 chatCancellationFlow 后，相关 3 文件 50 项重跑通过。累计 15 个单测文件、196 项不同用例通过。

浏览器运行 `scripts/chat-cancellation.browser.test.ts` 与 `scripts/chat-send-lifecycle.browser.test.ts`，2 项通过。隔离 Edge、独立开发服务、业务请求全部拦截；验证取消中、取消成功图标、HTTP 等待立即入列、无 runId 取消失败后禁发、迟到响应不插入、其他 Job 继续、刷新不重启取消项，以及 760／360px 布局。截图在 `artifacts/chat-cancellation/` 和 `artifacts/chat-send-lifecycle/`，已检查发送中和窄屏取消成功截图。未调用真实生成服务。

完整 `tsc --noEmit -p tsconfig.json` 在修改前后均报告相同 8 项既有错误：5 个聊天测试引用缺失的 `fixtures/muse-chat-20261217.json`，并引起 3 项参数化回调类型错误。生产源码单独检查通过（583 个根文件，排除测试入口，未修改 tsconfig）；不将其表述为完整类型检查通过。节点模板 GET 返回 401，以现有模板和上传／转换样例验证边界。新增及部分既有测试受当前 Git 忽略规则影响，保留本地可运行文件，未调整忽略规则或强制加入暂存区。未执行全量单测、生产构建或真实后端取消联调。

最终源码、可用测试及两份浏览器脚本类型检查通过：775 个根文件，只在本次检查的内存配置中排除上述 5 个缺失夹具测试，磁盘 tsconfig 未修改。`git diff --check`、改动文件 UTF-8、TSX 行数及新增文档文件链接检查通过。完整类型检查的既有失败仍保留，不把排除后的结果当作全仓通过。

本记录此前的运行代码核查为 [2026-11-30 Store 冗余复查清理](#2026-11-30-store-冗余复查清理)；[2026-12-04 项目技能与规则指引修正](#2026-12-04-项目技能与规则指引修正) 仅验证开发助手资料，不更新业务运行基线。此前 [代码与说明文档复查](#2026-10-09-代码与说明文档复查) 保留为修复前基线；下列早期诊断与结论是历史快照，不作为当前运行基线。测试路径按当前命名统一展示，历史日期、结果及验证边界不变。

## 2026-12-19 画布按方向断线

[断开上下游连线快捷键](../../docs/features/canvas.md#断开上下游连线快捷键)定向运行 10 个文件共 154 项通过。隔离 Edge 通过 `scripts/canvas-selection-handles.browser.test.ts` 从两个选中来源断开出线，再重新连线并从单选目标断开入线，核对连线数量、节点与选中状态。该脚本按 Git 规则在本地忽略。组内外连线、两端引用、提示词槽位、序号、图回读以及撤销和重做其他编辑由 Store 测试覆盖。macOS 按键仅作事件模拟。

应用源码与改动的两个源码目录测试通过定向类型检查，浏览器脚本单独类型检查通过。全仓 `tsc --noEmit -p tsconfig.json` 前后同为 8 个聊天测试错误，涉及缺少 `muse-chat-20261217.json` 与回调类型。模板 GET 返回 HTTP 401，使用仓库已有响应样例核对。未运行全量测试、生产构建或真实后端联调。

## 2026-12-19 思考摘要左侧竖线

在隔离 Edge 中用模拟消息验证[思考摘要](../../docs/features/chat.md#活动摘要展开与收起)。面板宽 720px 和 320px 时，1px 浅灰竖线均对齐状态图标中心，文字仍缩进 20px。单行和多段样例的竖线高度分别为 18px 和 84px，收起后高度归零。原有 300ms 过渡、贴底联动、18px 行高和 6px 段间距保持不变，技能摘要没有竖线。

活动摘要、问答和自动滚动相关的 44 项测试及定向类型检查通过。未运行生产构建或真实后端联调。

## 2026-12-19 思考摘要行高和段间距

在隔离 Edge 中用本地模拟消息核对[活动摘要](../../docs/features/chat.md#活动摘要展开与收起)。面板宽 720px 和 320px 时，思考摘要均为 12px 字号、18px 行高、6px 段间距。含连续空行和空格的三段样例保留了段内换行和缩进。活动标题与技能摘要仍为 24px 行高，聊天正文仍为 28px 行高。鼠标收起和 Enter 展开均保留 300ms 高度及透明度过渡，贴底时按钮和上方文案位移为 0px。

`MuseToolPartCard.test.tsx`、`askUserQuestions.test.tsx` 和 `useChatMessageAutoScroll.test.tsx` 共 44 项通过，`ChatActivity.tsx` 和自动滚动相关代码的定向类型检查通过。未运行生产构建或真实后端联调。

## 2026-12-19 贴底收起时输入区与任务栏联动

[会话内容的收起与展开动效](../../docs/features/chat.md#会话内容的收起与展开动效)在隔离 Edge 中使用本地模拟消息、实际消息列表、任务栏和输入框外壳逐帧验证。面板宽 720px 和 320px 时，贴底收起摘要和问答卡分别腾出 48px 和 110px，正文下方的任务栏、输入框与面板底边同步上移，展开后回到原位。按钮和上方文案的最大位移均为 0px。上翻后或原本不足一屏时，输入区保持原位。

刚好一屏的消息、无任务栏、鼠标与键盘切换、快速反向切换、减少动态效果、收起后主动上翻、输入区增高、后续消息更新和切换会话均已复测。使用 27 段和 145 段历史消息验证纵向滚动条底端随输入区上移，拖动经过距底部 6px 的位置后仍能继续上翻，不会被自动拉回。

`useChatMessageAutoScroll.test.tsx`、`askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 共 44 项通过。对话面板、自动滚动 Hook 和相关依赖的定向类型检查通过。测试文件按仓库规则在本地忽略，未运行生产构建或真实后端联调。

## 2026-12-19 会话折叠时的阅读位置

[会话内容的收起与展开动效](../../docs/features/chat.md#会话内容的收起与展开动效)在隔离 Edge 复测。原先贴底收起 48px 的摘要时，按钮和上方文案下移 48px。修改后，720px 和 320px 下挂载真实消息视口与悬浮任务栏，贴底和上翻后逐帧测得按钮、上方文案、任务栏位移均为 0，下方正文随摘要移动 48px，随问答卡移动 110px 或 126px。鼠标、键盘、快速反向切换、减少动态效果、短会话、动效中的模拟消息更新、后续跟随、上翻回收留白和输入区变高均通过。

`useChatMessageAutoScroll.test.tsx`、`askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 共 41 项通过。自动滚动 Hook 及其测试的定向类型检查通过。测试文件按仓库规则在本地忽略，未运行生产构建或真实后端联调。

## 2026-12-19 文本节点模型配置区显隐

[文本节点模型配置区](../../docs/features/models.md#文本节点模型配置区显隐)的零模型和单模型用例在修改前均失败。修改后，模型控件、自动补选及连线、操作区、积分、生成状态、文本提交及节点能力共 9 个测试文件 142 项通过。隔离 Edge 挂载实际模型控件与发送按钮，使用模拟目录和积分插槽，按 0 → 1 → 2 → 1 → 0 切换文本模型数。隐藏时模型容器宽高均为 0，无空提示，两个模型时恢复三个入口，发送按钮始终靠右。未调用真实生成服务。

两个组件及其测试的定向类型检查通过。全项目类型检查仍有 8 条既有聊天测试诊断，涉及缺失的 `muse-chat-20261217.json` 及回调类型。模板接口返回 HTTP 401，核对范围见上述模型说明。

## 2026-12-19 会话内容的收起与展开动效

[会话折叠](../../docs/features/chat.md#会话内容的收起与展开动效)在隔离 Edge 中按帧检查。720px 和 320px 视口下，问答与活动摘要的高度、透明度、箭头及后续消息位置连续变化。快速反向点击可中途折返，Enter 和空格能切换。摘要更新和缩窄窗口后，高度从 72px 变为 168px、264px，收起归零。任务浮层向上、向下展开均通过，长列表定位、手动滚动后更新、Escape 关闭和焦点返回正常。系统偏好减少动态效果时，三处都直接切换。

`askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 和 `useChatMessageAutoScroll.test.tsx` 共 36 项及相关组件定向类型检查通过。仅验证本地会话展示，未进行生产构建或真实后端联调。

## 2026-12-19 已回答问答卡的询问标题

[询问标题](../../docs/features/chat.md#已回答问答卡的询问标题)在隔离 Edge 的 720px 和 320px 视口下与“思考完成”左对齐，标题均高 24px，字号 12px，图标间距 6px。已回答的记录默认展开，点击或用 Enter、空格独立切换，收起后只保留标题。验证了选项、自填、跳过、未回答的展示，以及已取消和只读等待状态。问答与活动组件的两组定向测试共 24 项通过，相关组件类型检查通过。未接入真实会话或执行生产构建。

## 2026-12-19 模型图标与悬停说明

[共用模型菜单](../../docs/features/models.md#模型列表图标亮点与悬停描述)的 8 个定向测试文件共 85 项通过，覆盖目录请求、模型可用性、会话选择、节点配置与写入、工具栏及菜单交互。隔离 Edge 使用测试 SVG 验证正常展示、403 后切换恢复、空亮点、键盘操作、悬停上移 8px、固定行高和 320px 视口。浏览器脚本受仓库现有忽略规则约束，运行方式见[模型弹窗外观检查](../../docs/engineering/development.md#模型弹窗外观检查)。

使用用户提供的目录挂载实际节点控件，逐项核对 17 个模型的名称、标签、亮点和描述，验证长列表滚动、末项选择与窄屏宽度。四个原始 SVG 请求受 Referer 限制，Edge 本地页面各项均显示通用图标，未验证部署域名。模型与模板匿名请求返回 401，节点结构核对沿用仓库样例，未调用真实生成或保存服务。

修改的源码与节点测试定向类型检查通过。全项目类型检查前后均为原有的 8 条聊天测试诊断，涉及 `muse-chat-20261217.json` 缺失及回调类型。

## 2026-12-19 问答卡隐藏取消按钮

[待回答问答卡](../../docs/features/chat.md#待回答问答卡的取消按钮)在隔离 Edge 的 720px 和 320px 视口下验证。提供取消动作时，首题和末题的按钮都保留在 DOM 中且不可见，Tab 从自填框直接移到“跳过”。前后翻题、跳过和提交答案通过。两组定向测试 `askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 共 24 项及组件类型检查通过，未调用真实后端。

## 2026-12-19 聊天活动摘要折叠

[活动摘要](../../docs/features/chat.md#活动摘要展开与收起)在隔离 Edge 中通过 `ChatBubble` 验证。720px 和 320px 宽度下，箭头与“思考完成”间隔 6px。点击箭头展开、点击文字收起、键盘聚焦后按 Enter 和空格切换均通过。多条摘要独立展开，无摘要的活动和普通工具没有折叠按钮。

`MuseToolPartCard.test.tsx` 的 11 项测试及 `ChatActivity.tsx` 和依赖的定向类型检查通过。全项目类型检查仍有下节记录的 8 条聊天测试诊断。此次仅调整消息展示，未运行生产构建或真实后端联调。

## 2026-12-19 开发代理简化

[开发代理配置](../../docs/engineering/development.md#配置与源码关系)与改动前的 `local` 输出逐项比对，15 个前缀及选项一致。用 `development`、`test`、`prod`、`production` 加载 Vite 开发配置均得到同一套代理。本机模拟上游验证了全部前缀的路径、查询参数、Host 和接口 404，另验证了 `/ws/` 握手和未知页面跳转。`src/api/modelCredits.test.ts` 的 10 项测试通过。

`test` 和 `production` 分别在独立临时目录构建通过，保留 WASM 运行时解析和分包大小提示。构建模式、接口基址和默认输出目录校验通过。两份产物均通过本地预览与隔离 Edge 的入口跳转、模块初始化及登录回跳地址检查。未访问真实业务服务。

改动文件的定向类型检查通过。全项目类型检查前后均为相同的 8 条诊断，涉及 5 个聊天测试文件中缺失的 `muse-chat-20261217.json` 引用及测试回调类型。未运行全量单测。

## 2026-12-19 空间卡片列间距与全部项目列表失败展示

[我的空间](../../docs/features/space-skill-pages.md#我的空间列表骨架屏2026-12-18)在 1580、1100、900、390px 视口下实测两个页签的首屏骨架、已加载卡片及创作档案的续页骨架。共 20 组测量，列间距均为 20px，Entity 库和档案行距保持 28px 和 16px，首排与筛选控件相距 24px。重新运行下节的两组 Vitest 测试，35 项通过。

[全部项目](../../docs/features/projects.md#项目目录加载骨架屏2026-12-18)在隔离 Edge 中模拟无限画布首屏 HTTP 500 和窄屏搜索失败，均保留新建卡片，无列表错误文案。检查视图切换、正常搜索、空结果、续页失败保留原条目并使用原游标重试，以及搜索失败后新建和跳转，均通过。

TypeScript API 在内存中排除此前缺少聊天夹具的 5 个测试文件后，其余 768 个根文件检查通过。两处浏览器检查均使用本机 Vite 和模拟接口，未运行生产构建或联调真实服务。

## 2026-12-19 我的空间筛选栏与列表间距

[创作档案](../../docs/features/space-skill-pages.md#我的空间列表骨架屏2026-12-18)去掉外层多余的 8px 间距。隔离 Edge 分别在 1580、900、390px 视口下测量 Entity 库与创作档案，从筛选栏最后一行控件底部到首排骨架或已加载卡片顶部共 12 次测量，结果均为 24px。

`node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx src/page/components/entity/EntityCatalog.test.tsx` 退出 0，两个文件共 35 项通过。仅修改空间页布局，未运行生产构建或访问真实后端。

## 2026-12-19 画布加载失败页按钮配色

[画布加载失败页](../../docs/less-styles.md#画布加载失败页按钮)仅调整两个按钮的局部配色。本机 Vite 与无头 Edge 使用隔离接口模拟画布读取 HTTP 500，检查紫色重试按钮、浅灰色返回按钮、悬停和键盘焦点。390px 宽度下点击重试只增加一次读取，返回按钮进入项目列表。缺少画布标识时仍显示返回链接。检查退出 0，未出现页面异常。未运行生产构建或访问真实后端。

## 2026-12-19 首页新建画布失败提示

[首页](../../docs/features/workspace.md)移除最近项目下方的创建错误，保留按钮恢复和同一操作重试。[全部项目页](../../docs/features/projects.md#创建与绑定异常处理)保留错误提示。

[项目创建回归脚本](../../docs/engineering/development.md#项目创建与会话补充检查)在修改前用 HTTP 500 复现原文。修改后生产预览首次检查通过首页失败与重试，随后在会话 ID 尚未补入 URL 时断言失败。改为等待完整参数后重跑 `scripts/project-creation-smoke.mjs`，首页、全部项目页及无标识 Studio 三个隔离场景均通过。生产构建通过，保留 WebAssembly 路径及大分包警告。未联调真实后端。

`tsc --noEmit -p tsconfig.json` 仍有下节记录的 5 个聊天测试的 8 项错误。仅在内存中排除这 5 个测试后，其余 768 个根文件类型检查通过。

## 2026-12-19 首页和 Skill 库加载失败提示

最初在[首页](../../docs/features/workspace.md#首页列表加载骨架)与 [Skill 库](../../docs/features/skills.md)移除无条目时的重试按钮。此后首页调整为加载失败且没有条目时隐藏整个 Skill 区域，Skill 库仍保留错误提示。

`node node_modules/vitest/vitest.mjs run src/page/components/skills/SkillAvailability.test.tsx src/page/components/skills/useSkillCatalog.test.tsx` 首次退出 1，26 项通过，6 项失败。失败项均在斜杠菜单分页用例，`scrollToBottom` 向外层 `.skill-slash-menu` 派发滚动事件，`SkillSlashMenu` 实际在内层滚动区监听。

随后将测试辅助函数的模拟尺寸和滚动事件移至内层滚动区，保留原有断言和菜单实现。重跑同一命令退出 0，两个文件分别通过 22 项和 10 项，共 32 项全部通过。

首页拆出 `HomeSkillSection` 后再次运行上述测试，32 项通过。本机 Vite 和无头 Edge 使用模拟接口，6 个场景通过。首页分类、首屏列表、切换分类请求分别失败时，整个区域移除，创作输入区和最近项目仍可见。另验证查询成功但结果为空、续页失败保留卡片并按原游标重试、Skill 库首屏失败仅显示提示。未连接真实后端或运行生产构建。

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，5 个聊天测试缺少 `muse-chat-20261217.json`，并有 3 项回调参数类型错误。通过 TypeScript API 仅在内存中排除这 5 个测试后，其余 768 个根文件检查通过。

## 2026-12-19 素材下载命名

画布、预览和两处创作档案共用[单个媒体下载](../../docs/engineering/resources.md#单个媒体下载)。[素材下载](../../docs/features/assets.md#素材下载)记录字段、历史视频选择和模板核对范围。

### 创作档案补后缀

空间页和画布浮层的档案卡片单独启用 `useUrlExtension`。修改前两处均将“封面”替换成了链接末段 `原图.v2.PNG`，修改后均得到 `封面.PNG`。空白名称使用完整链接文件名，无法取得必要后缀时不发起请求。画布工具栏与预览继续按结果格式及原链接命名。

下载及关联组件 5 个测试文件 114 项通过，隔离 Edge 使用本地响应检查 12 次下载，包含同名无后缀素材在不同入口的对比。全仓类型检查仍有下述 5 个聊天测试的 8 项错误，内存中排除这 5 个文件并纳入浏览器脚本后 768 个文件通过。未修改画布节点数据或请求协议，未联调真实存储服务。

### 改用素材原名后的复验

节点工具栏、主结果预览及视频历史预览使用素材自身的 `name`，删除预览运行态中的节点标题。修改前 7 项针对性断言复现了节点标题干扰下载的问题。修改后以下 5 个文件共 106 项通过，隔离 Edge 使用本地响应完成 9 次下载，验证投影后重命名节点不改变文件名，并检查缺少有效文件名时阻止下载。创作档案取值保持不变。

本机代理及网关请求模板均返回 401，按仓库真实模板样例核对图片、视频、音频。全仓类型检查仍有下述 5 个聊天测试的 8 项错误，仅在内存中排除这些文件并纳入浏览器测试后，768 个文件类型检查通过。未请求真实存储资源。

### 首次统一下载时的历史验证

- 修改前节点动作测试有一条断言遗漏已有的 `details`，已改为同时检查选中结果、节点名及素材原名。修改后 `download.test.ts`、`previewMedia.test.ts`、`actions.test.ts`、`ArchiveGallery.test.tsx`、`videoDuration.test.tsx` 共 105 项通过。
- `scripts/media-download.browser.test.ts` 使用隔离 Edge 和本地拦截的响应，三入口共 9 次下载及无名阻断通过。首次加载等待超时，改为等待入口就绪后复验通过。并行运行曾提示 WebSocket 端口占用，两个测试进程均退出 0。
- 全仓 `tsc --noEmit -p tsconfig.json` 报错。5 个聊天测试缺少 `muse-chat-20261217.json`，其中两个文件另有 3 项回调参数类型错误。使用 TypeScript API 在内存中排除这 5 个测试并加入本轮浏览器脚本后检查通过，未修改配置或补造聊天样例。
- 本机模板代理返回 401，网关直连超时，采用已保存的真实模板。未运行生产构建或真实存储服务联调。

## 2026-12-18 聊天即时取消与本轮请求隔离

按用户确认实现点击即显示“取消中”、停止原轮 SSE 和 Job 查询、`data.aborted === true` 后立即显示取消图标与“任务已取消”，不等待 done。取消回执按租户／用户／会话／轮次保存在浏览器；失败不自动续流，同批其他 Job 和新轮继续。刷新、409 观察、清单补位及异步历史／首页交接写入均检查取消边界。实现、字段表和保存事务边界见[聊天停止说明](../../docs/features/chat-cancellation.md)；同步更新聊天、执行、请求说明和索引。

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。
- 13 个定向文件共 305 项通过：chatCancellationFlow、chatCancellation、museCanvasRun、useChatRunRecovery、useChatAskSubmission、chatDoneSubmission、chatJobs.focus、chatJobEntrypoints、MuseToolPartCard、canvasJobBatch、canvasJobRetry、canvasJobs、chat.muse。最后补齐异步写入检查后，useChatRunRecovery 与 homeChatEntryRecovery 再验证共 44 项通过，其中首页交接 7 项。
- `scripts/chat-cancellation.browser.test.ts` 隔离 Edge 1 项通过，真实组件和控制器、Mock HTTP；检查 760／360px、取消中、成功图标、按钮恢复、独立 abort、迟到正文、其他 Job 后续请求和刷新。已查看 `artifacts/chat-cancellation/cancelling.png`、`cancelled-360.png`。
- 另执行 `useChatSend.acceptance.test.tsx` 有 8 项失败，均为第 92 行期望 `observedMessages` 为 `[]` 而实际为 `[[]]`。通过临时 Vite 内存插件加载 `git show HEAD:src/page/canvaspage/chat/museCanvasRun.ts` 的修改前实现，重现同样 8 项失败；未覆盖工作区文件，也未修改无关受理断言。
- 差异空白、相关文件 UTF-8、新说明本地链接及 TSX 职责检查通过。取消提示抽成 `ChatCancellationNotice.tsx`；修改的 TSX 均低于 500 行，恢复测试约 470 行，保留同一恢复 Hook 的测试职责。

初次 Vitest 因沙箱阻止 esbuild 子进程报 `spawn EPERM`，经自动审批放行后完成上述测试。新测试遵循 `.test.ts/.test.tsx`，其中被既有 Git 规则忽略的文件仍保留工作区，未强制加入版本控制。模板接口匿名 GET 返回 401，使用已有真实模板样例验证 Job 边界，未核对当前响应；未修改节点协议。未执行全量测试、生产构建或真实服务取消联调。保留用户同时进行的节点面板等其他修改。

## 2026-12-17 我的空间新建项目名称统一

`createSpaceCanvas.ts` 为 Entity 与创作档案两处入口显式提交 `name: "未命名项目"`，同步中文函数说明、[空间说明](../../docs/features/space-skill-pages.md)、[项目字段说明](../../docs/features/projects.md)及[素材流转说明](../../docs/features/canvas-resource-flow.md)。本次只修改项目创建名称，未修改节点内容、转换或保存协议。

现有 `createSpaceCanvas.test.ts` 更新名称断言后，先复现 1 项名称不符、3 项通过；实现修改后，同一命令 `node node_modules/vitest/vitest.mjs run src/page/spacepage/createSpaceCanvas.test.ts` 共 4 项通过，退出 0。首次执行因沙箱阻止 esbuild 子进程而报 `spawn EPERM`，经权限流程在沙箱外完成；最终运行提示 WebSocket 端口占用，未影响上述单测结果。测试文件继续遵循 Git 忽略规则。未运行全量测试、类型检查、构建、浏览器或真实服务联调；保留工作区其他修改。

## 2026-12-17 积分预估输入防抖

正文变化和组合输入结束后等待一秒，中文选词期间暂停计算与请求，首次展示及模型／参数／连线变化保持 400ms；两类变化取较晚截止时间，仍使用一个计时器。操作区只向预估组件传递局部组合状态，失焦、隐藏、切换节点或编辑锁定后清理。实现与浏览器边界见[正文输入专用防抖](../../docs/features/node-credit-estimate.md#正文输入专用防抖2026-12-17)，[节点操作区说明](../../docs/features/node-actions.md#节点操作区组合输入与积分预估)同步更新。

五个定向文件共 47 项通过，TypeScript、`git diff --check` 及文档编码／链接检查通过。实现前时序断言复现 6 项失败；首次回归发现测试探针在禁用计算时把正文错误清空，改为保留草稿后全部通过，未为此调整产品逻辑。独立 Edge 浏览器专项 1 项通过，挂载真实面板、Tiptap、预估组件与 HTTP 封装，以浏览器时钟核对毫秒边界、CDP IME 协议核对组合事件，确认最终正文、即时草稿回写及零生成请求，截图已复核。

本次只增加事件与时序协调，没有新增独立界面区域，沿用父操作区与独立预估组件的职责。当前节点模板 GET 被本机代理拒绝（HTTP 000），未核对最新在线响应；没有节点协议或保存格式变更。测试及产物遵循现有忽略规则。原错误样式／窄屏浏览器用例已同步正文等待但未重跑，未运行全量测试、构建、完整画布、操作系统输入法实机或真实计费联调；保留其他任务修改。

## 2026-12-17 预估请求省略自动时长

`estimateModelCredits` 只在 `values.duration_seconds === -1` 时复制并过滤出站参数，调用方对象、其他字段、节点／保存／生成数据及原有预估生命周期保持不变。字段表、HTTP 示例和验证边界见[自动时长的预估请求例外](../../docs/features/node-credit-estimate.md#自动时长的预估请求例外2026-12-17)，两份开发规则同步注明此限定例外。

API、参数组装、Hook、真实组件四个定向文件共 34 项通过，TypeScript 与 `git diff --check` 通过；相关文件 UTF-8、规则链接、文档锚点和 JSON 示例检查通过。实现前新用例复现 HTTP 正文仍含数值 -1；首次测试受沙箱 esbuild 子进程权限限制，按权限流程重跑后获得断言结果。旧 API 路径断言对齐当前已有 `/sb-server/client/v1/...`，未改产品路径。测试沿用 Git 忽略规则；模板 GET 被本机代理拒绝（HTTP 000），未核对当前响应。未运行全量测试、浏览器、生产构建或真实计费联调；保留工作区其他修改。

## 2026-12-17 连线流光减速

共用 CSS 周期由 0.8 秒延长至 1.6 秒，曲线和折线的流光速度减半，全程用时为 4.8 秒；实现及验证边界见[流光减速验证](../../docs/features/canvas.md#流光减速验证2026-12-17)。现有浏览器用例同步周期、位移和固定相位，旧灰色底线断言对齐当前紫色选中态。

`node node_modules/vitest/vitest.mjs run scripts/canvas-edge-flow.test.ts` 退出 0，1 项通过；两类走线的 17 层在 200ms 内均连续移动 -4 单位，选中、视口移动及减少动态效果回归通过，截图已复核。Less 编译和 `git diff --check` 通过。首次执行受沙箱 esbuild 子进程限制，按权限流程重跑通过；节点模板 GET 被本机代理拒绝（HTTP 000），未核对当前响应。未运行类型检查、全量测试、构建、完整业务画布或性能压力测试；测试文件沿用忽略规则。其他并行改动保持原样。

## 2026-12-16 积分预估累加连线视频秒数

按已确认方案，预估直接遍历入线，不按来源 ID 去重；只累加视频所选结果的 duration_seconds，全部缺失／null 时省略 values.reference，明确的 0 保留，不探测媒体或补算其他字段。实现、字段与样例及完整验证范围见[视频参考秒数](../../docs/features/node-credit-estimate.md#视频参考秒数与直接入线统计2026-12-16)，[配置说明](../../docs/features/canvas-config.md#积分预估字段2026-12-11)同步更新。

计算、真实组件与 Hook 三个定向文件共 24 项通过，TypeScript 检查通过；实现前 3 项新增断言复现未传 reference。首次测试被沙箱阻止启动 esbuild，按权限流程执行后通过。模板 GET 在本机代理失败后直连返回 HTTP 401，仍以已有类型、样例和结果协议核对，未验证当前在线节点响应。测试文件沿用既有忽略规则；本轮未运行全量测试、构建、浏览器或真实计费联调。用户已有模型控件与相关文档改动保持原样。

## 2026-12-16 侧栏菜单与品牌样式同步

按已确认参考站方案调整菜单字号、层级尺寸、默认／hover／选中配色及首页三态渐变；Logo 为 30px、9px 圆角，Design 为 15px／800，产品按钮同步为 30px；侧栏展开／收起为 234／66px，主内容与定位变量同步。说明见[菜单基础样式](../../docs/features/menu-routing.md#侧栏菜单基础样式)、[工作区](../../docs/features/workspace.md)和[产品切换](../../docs/features/product-switcher.md)。

类型检查、差异空白检查通过。Chrome 159 隔离完整工作区核对 17 组状态、七种视口、长菜单滚动、键盘焦点、按下无位移、偏好恢复和产品浮层开关，无页面异常或横向溢出；已检查截图，记录位于 `artifacts/sidebar-reference-sync/`。现有首页拖动 Edge 综合回归 1 项通过，覆盖九种宽度、侧栏变化与拖动生命周期。沿用原组件职责，未增加状态或依赖；测试与产物沿用忽略规则。未运行生产构建、全量单测或真实后端联调。

## 2026-12-16 首页五个装饰模块区域内拖动

左右素材和标题右侧便签分别限制在三个区域，同区允许重叠，当前操作项置顶；位置只保留于首页组件生命周期，刷新或 SPA 离开再返回复位。拖动、键盘、边界计算和响应式实现见[五个装饰模块区域内拖动](../../docs/features/home-chat.md#五个装饰模块区域内拖动)。

类型检查、差异空白检查及 2 个文件共 5 项定向测试通过，其中 1 项为隔离接口的 Edge 回归，覆盖鼠标、浏览器模拟触摸、键盘、取消和丢失捕获、拖动时窗口变化、九种宽度、侧栏切换、重叠置顶及页面生命周期。已检查截图，无脚本异常或非预期业务请求。测试文件仍受 Git 忽略规则管理；未运行生产构建、全量单测、真实后端联调或触屏实机验收。

## 2026-12-16 首页 Skill 自适应网格

首页 Skill 改为按容器宽度自动分列，最小列宽 220px、横／纵间距 18／22px，封面保持 4:3；Skill 库保留原断点布局。实现与完整验证范围见 [Skill 首页入口](../../docs/features/skills.md#首页-skill-标题入口)。类型检查、`git diff --check` 及现有首页浏览器回归 1 项通过；另以隔离 Edge 检查九种宽度、侧栏切换和单条卡片，1598px 内容区为六列、封面约 251×188.5px。

首轮页面加载超时；缓存重跑后修正测试中项目区滚出视口仍直接命中坐标的前提，最终回归通过。测试文件仍受 Git 忽略规则管理，未运行生产构建、全量单测或真实服务联调。

## 2026-12-15 主体表单按钮加载图标

画布顶部和节点入口的浏览器测试均复现“重新上传”在反推期间同时显示两个前置图标。修复后在桌面和窄屏暂停反推、参考图上传、首次生成和重新生成请求，确认[主体表单按钮加载图标](../../docs/features/entity.md#主体表单按钮加载图标)只占一个前置位置，按钮禁用、积分提示和完成后的默认图标均正常。只改已有按钮的图标渲染条件，沿用现有组件和状态。

TypeScript 检查及 4 个文件共 27 项定向测试通过，含 9 项隔离接口的 Edge 用例。测试文件沿用 Git 忽略规则，未执行生产构建或真实后端联调。

## 2026-12-15 新建主体保留画布列表

画布顶部和任务节点入口点击“添加主体”后均保留已有列表，新建与编辑共用父层关闭保护和保存成功后的刷新逻辑。详见[画布主体管理菜单与原位刷新](../../docs/features/entity.md#画布主体管理菜单与原位刷新)。仅调整主体库弹窗交互，画布节点内容和转换协议不变。

修复前 3 项新建用例均复现列表被关闭。修复后 TypeScript 检查、9 个文件共 68 项定向测试通过，其中 10 项在隔离接口的 Edge 中运行。新建用例覆盖取消、重名失败、重试成功、原搜索词和勾选保留。测试文件沿用 Git 忽略规则。`scripts/entity-smoke.mjs` 已更新新建后的列表检查并通过语法检查，未执行完整生产冒烟、生产构建或真实后端联调。

## 2026-12-15 Entity 编辑弹窗加载高度

隔离详情请求复现编辑弹窗从 149px 突然增高。使用[编辑主体加载骨架](../../docs/features/entity.md#编辑主体加载骨架)后，1366×960、902×741、390×620 三种视口的加载态和表单态高度分别保持在 820px、709px、588px，外框位置一致。TypeScript 检查及 4 个文件共 25 项定向测试通过，包含 7 项 Edge 用例。测试文件沿用 Git 忽略规则，未运行生产构建或真实后端联调。

## 2026-12-15 画布 Entity 管理菜单与操作后刷新

隔离 Edge 用例复现列表滚动后菜单仍显示、重命名卸载列表以及删除遮罩点击后 Escape 同时关闭父层。画布导航和节点入口现共用管理弹窗关闭保护，菜单以列表为定位边界。刷新保留当前查询及已加载范围，详见[主体管理菜单](../../docs/features/entity.md#画布主体管理菜单与原位刷新)。

最终 TypeScript 检查通过。9 个文件共 63 项定向测试通过，包含 `entity-menu.browser.test.ts` 的 4 项和 `entity-cards.browser.test.ts` 的 1 项 Edge 检查。首次卡片页面加载超时，复跑及最终合跑通过。聊天素材入口用例已按[已删除节点的素材提示](../../docs/features/chat.md#已删除节点的素材提示2026-12-14)修正原有文案断言，未改聊天实现。`scripts/entity-smoke.mjs` 同步管理步骤并通过语法检查。测试文件沿用 Git 忽略规则，未运行完整生产冒烟、生产构建或真实接口联调。本次调整限于主体库交互与分页，不改画布节点内容或转换协议。

## 2026-12-11 节点操作区重复声明修复

本节记录合并前的检查结果。随后 `main_chat` 合入 `main_phase_two`（`ff64d420b`），画布文档冲突保留双方说明；本地修改恢复时保留两处原注释和修复记录。合并后 TypeScript 检查与 11 个文件／164 项定向测试通过，原 Skill 测试诊断已消失；未重跑构建或浏览器。具体范围见[合并验证](../../docs/engineering/development.md#main_phase_two-合入-main_chat2026-12-11)。

- 删除 `TaskNodeBottomPanel.tsx` 中抽取提交 Hook 后残留的状态与模型计算，复用 `submission`，保留空白草稿禁用发送；实现说明见[节点按钮](../../docs/features/node-actions.md#操作区重复声明修复2026-12-11)。
- Babel 解析修复前复现第 164 行 `isRunning` 重复声明，修复后通过；定向运行 `TaskNodeBottomPanel.test.tsx` 与 `mediaToolbar.test.tsx`，2 个文件共 44 项测试通过。首次执行被沙箱阻止 esbuild 子进程，获准在沙箱外重跑后通过。
- `npm run typecheck` 未通过：`src/api/skills.test.ts`、`src/page/components/skills/SkillAvailability.test.tsx`、`src/page/skillpage/SkillMediaCarousel.test.tsx` 共 7 项旧测试诊断，涉及 `collectSkill`、`collect`、详情组件属性及已不存在的轮播模块；本次修改文件无诊断。
- 当前节点模板 GET 因本机代理连接失败返回 HTTP 000，未核对最新响应；本次不改节点协议，未执行生产构建、浏览器回归或真实生成请求。

## 2026-12-04 API Mock 指引与失效匹配项修正

- 本轮仅修改 `api.mdc`、`canvas-runner.mdc`、`frontend.mdc`、`api-service-development/SKILL.md`，同步[请求说明](../../docs/engineering/requests.md#分层与调用)、[项目技能说明](../../docs/engineering/development.md#项目技能)及本记录，共 7 个文件；此前工作区修改及技能删除保持原样。
- API 规则与工作流明确应用请求封装无内置 Mock 分流，测试 Mock 属于隔离验证环境。对照 `src/api/client.ts` 的 `send` 与 `recoverUnauthorized`：保留 GET/HEAD 无响应网络错误最多尝试三次、其他方法一次，以及独立的 401 身份恢复重试；未修改实现，也未给写请求增加网络错误自动重试。
- 仅删除 4 个无目标的规则匹配项：API 的 `canvasService*.ts`，画布的 `inspector/**/*.{ts,tsx}` 与 `museCanvasMedia.ts`，前端的 `src/lib/i18n/index.ts`。inspector 目录存在但为空；未删除目录、源码或其他匹配项，前端和画布规则正文相对本轮基线完全未变。
- `python -X utf8 -B <skill-creator>/scripts/quick_validate.py .cursor/skills/api-service-development` 退出 0。Python 只读验证通过：8 份规则 YAML 可解析，展开通配符后的匹配项全部有目标，8 项技能索引名称与路径一致，7 个修改文件 UTF-8 合法、本地 Markdown 链接目标存在。`rg` 确认规则中无上述失效项或保留内置 Mock 分流的旧指令；测试 Mock 与真实服务验证的区分仍保留。
- `git diff --check` 通过。前后 SHA-256 核对确认目标之外的项目已跟踪文件内容与既有删除状态未变，268 个用户级技能文件和 Ponytail `5.3.3` 完整插件目录的 247 个文件未变；无新增未跟踪文件或暂存区变化。未修改其他规则、业务源码、依赖或构建配置。
- 本轮为规则与说明修正，未运行应用类型检查、单测、构建、浏览器或真实接口验证，不更新业务运行基线，也不将静态检查视为重试功能的运行测试。

## 2026-12-04 项目技能与规则指引修正

- 按确认的 7 项范围修改 4 个项目 Skill、`frontend.mdc`、`security.mdc` 和 `.cursor/README.md`，另同步[项目技能说明](../../docs/engineering/development.md#项目技能)及本记录。修正聊天 Muse v2 与恢复游标、鉴权描述、文档技能的宿主路径／工具和职责范围、失效 admin 匹配项、页面目录归属及仓库定位；保留文档技能的可选格式示例，不要求全仓库公共 API 覆盖。
- 对 8 个项目技能逐一执行 `python -X utf8 -B <skill-creator>/scripts/quick_validate.py <技能目录>`，全部退出 0。Python 只读检查通过：8 项技能索引名称、路径及公共规则引用一致，8 份规则 YAML 可解析，修改文件 UTF-8 合法，本地 Markdown 链接目标和新增锚点有效；代码块中的占位示例不作为实际链接校验。
- `rg` 检查项目 Skills 和规则中的旧事件类型、默认开放身份、其他宿主固定路径／工具、强制完整 API 覆盖及失效 admin 匹配项，无残留；`afterSeq` 只保留禁止发送的约束。聊天依据 `src/api/chat.ts`、`src/api/museChatProtocol.ts`、`src/api/chatStreamProtocol.ts`，身份依据 `src/stores/authStore.ts`，页面归属依据 `src/app/App.tsx` 和当前目录说明。
- 前后 SHA-256 比较覆盖用户级 `.agents/skills`、`.codex/skills` 及 Ponytail `5.3.3` 插件技能目录的 281 个文件，文件集合与内容均未变化。项目 `.cursor` 文件哈希与 Git 差异检查只出现本轮允许的修改；`AGENTS.md`、`global.mdc`、`manifest.json`、其他规则及业务源码保持不变。
- `git diff --check` 通过；此前删除的 13 个第三方技能目录、178 个文件保持原删除状态，本轮未新增删除。未运行应用类型检查、单测、构建、浏览器或真实接口验证，也未验证新会话自动发现；本次结果仅证明技能格式、静态指引及文件修改范围符合本轮要求。

## 2026-11-30 Store 冗余复查清理

- 资源最终清理：descriptor 仅保留 url/priority，decoded 仅保留展示与释放结果，Hook 快照仅保留 state/renderUrl；删除无效尺寸／缓存参数和回收计划统计输出。重连失败提示改为刷新恢复，删除无调用重试回调，原运行身份与锁保留。
- 本轮类型检查及 12 文件／149 项回归通过，新增资源身份、多 owner、非预算回收上限和刷新式重新挂载恢复验证。未做生产构建、实际浏览器刷新或真实服务联调；实际命令及限制见[资源与恢复验证](../../docs/engineering/state-stores.md#资源副本清理与刷新恢复2026-11-30)。

- 再次复查补充删除消息时间／kind 副本、会话只写错误字段、当前画布更新时间、资源失败详情及解码 Blob 副本；错误保留处理并转为当前会话 Toast，原发送／中断及消息错误继续展示。资源失败、排序时间、下载 Blob 和释放逻辑保留。
- 本轮定向 12 文件／146 项通过，新增错误通知与旧会话隔离、卡片提交失败、资源下载／解码失败及成功释放回归；类型检查在修正旧字段测试夹具后通过。首次 Vitest esbuild spawn EPERM，允许子进程后通过。未运行构建、浏览器或真实服务；命令与范围见[再次复查验证](../../docs/engineering/state-stores.md#再次复查清理与错误提示2026-11-30)。

- 删除无消费者的聊天运行元信息、派生资产数组、资源排队计数与未生效限制，以及旧标签页类型、旧工具状态工具和撤销原因类型。运行身份／终态、消息 parts、资源活动并发与预算继续保留；文档和中文注释同步修正。
- `npm run typecheck` 通过；定向 Vitest 10 个文件／163 项通过，覆盖聊天受理、恢复、取消、旧回调隔离、错误和工具展示，以及资源生命周期及批处理失败后继续执行。首次沙箱 esbuild spawn EPERM，允许本地子进程后同命令通过。
- 本轮未执行生产构建、浏览器或真实接口联调；没有调整节点协议或持久化格式。测试仍受现有忽略规则管理。实际命令、字段边界与覆盖范围见[状态清理验证](../../docs/engineering/state-stores.md#复查补充清理验证2026-11-30)。

## 2026-11-24 按方向隐藏连线加号

- 共用 `TaskNodeHandles` 按输入／输出权限分别隐藏禁用加号，保留 Handle 身份与尺寸用于已有连线定位；隐藏时同时退出可访问树并禁止指针、起线与落线。普通节点及 Entity 共用，无新界面区域或额外拆分，同步中文注释、画布与配置说明。
- 端口组件 7 项与插入菜单 10 项，共 17 项通过；`npm run typecheck` 通过。测试使用真实 React Flow 端口及 jsdom，覆盖单侧规则、只读、配置动态变化、端口不卸载及既有菜单回归；未做真实浏览器、生产构建或后端联调。测试按既有忽略规则管理。
- 当前模板 GET 被本机代理拒绝，未核对最新响应；仅改变浏览器可见性，不改节点结构、连接引用或保存格式。

## 2026-11-24 抽线新建节点

- 同日落点调整：`Canvas.tsx` 在松手时关闭网格吸附并保存画布坐标，菜单 Store 与组合 Hook 传递 `flowPosition`，创建时直接消费、允许重叠，抽线入口取消聚焦；其他入口保留。同步画布、配置与状态目录说明，复用现有菜单组件，无新增界面职责。插入菜单与共用聚焦 Hook 两个文件共 20 项通过，`npm run typecheck` 通过；菜单验证真实回调及 React Flow 坐标转换，正文和测量被隔离。模板 GET 仍被代理拒绝，未核对最新响应，未执行真实浏览器、构建或后端联调。以下为此前阶段验证，不计入本轮测试数。
- 同日后续按需求取消上游提示词复制，业务代码仅删除插入入口的读取和赋值并维护函数注释；自身模板初始输入及已有连线逻辑保留。同步画布和配置说明，组件继续复用已有菜单，无新增界面职责。更新菜单测试核对三类节点的独立提示词、来源不变及保存回读；该文件 8 项、`npm run typecheck` 通过。WebSocket 端口占用和 Zustand 弃用提示未阻止测试完成；模板 GET 仍被代理拒绝，未做真实浏览器或后端验收。下列 23 项为此前修复结果，本次未重复全量专项。
- 插入菜单复用移至 `canvasConnections.ts` 的现有连线初始化及目标编号函数，补齐角色与顺序；Store 原调用复用同一实现。保留节点、边和历史原子提交，将聚焦通知移到成功提交之后。同步[画布说明](../../docs/features/canvas.md#抽线新建节点)与[配置及验证说明](../../docs/features/canvas-config.md#抽线新建入口修复与回归2026-11-24)，维护中文注释；界面继续使用已有 `NodeCreationMenu`，未扩展 JSX 职责。
- 插入菜单与连接同步两个文件 21 项通过，另选 Entity 连接规则和实际卡片包保存／模拟回读两项通过，共 23 项；专项筛选跳过 47 项，不代表全套执行。`npm run typecheck` 最终通过，首次发现的两个测试夹具类型错误已修正。初次 esbuild 因沙箱 EPERM 无法启动，获准后正常执行。
- 模板 GET 被本机代理拒绝，未核对当前响应，沿用已有模板结构与类型。菜单为 jsdom 实际点击，隔离正文、画布测量与视口；保存测试使用模拟服务，不代表真实后端验收。本次未执行生产构建或真实浏览器拖线。测试沿用仓库忽略规则，未强制加入 Git。

## 2026-11-24 服务端动作整图新增聚焦

- 仅在 `nodes/function/api.ts` 的整图响应加载成功后提交新增 ID；比较基准为响应到达时的当前节点，避免请求期间已有新增重复聚焦。公共加载、手动打组、聊天占位、节点替换和撤销重做不改；同步画布与节点动作说明。
- 首轮 11 个定向文件中 193 项通过，1 项失败是测试误将可被投影处理的坐标当作无效图；改用重复 ID 后，`api.test.ts` 7 项复跑通过，合计 194 项最终通过。`npm run typecheck`、`git diff --check` 通过。
- 本轮未重跑生产构建或浏览器验收。当前模板接口被本机代理阻断，按已有类型与文本图样例核对，仅新增运行态 ID 通知；未连接真实动作服务。详细入口与边界见[画布验证](../../docs/features/canvas.md#服务端动作整图新增聚焦补齐2026-11-24)。

## 2026-11-24 新增节点即时聚焦简化

- `canvasJobs.ts` 删除批量聚焦的整批等待、起始节点快照、结束扫描与额外包装函数，每次回写新增 ID 后直接通知既有聚焦模块；批量返回 Promise 仍供调用方观察任务完成，轮询、保存、来源隔离不变。同步画布、执行与聊天说明。
- 定向 Vitest 9 文件／157 项通过，`npm run typecheck`、`npm run build` 通过。生产构建仍有两个超过 500 kB 的分包提示。详细测试入口见[画布验证](../../docs/features/canvas.md#新增即聚焦的简化与验证2026-11-24)。
- 隔离 Edge 生产回归通过：单节点居中、批量可见、左右加号允许／禁止连线、新增与分组删除撤销重做、历史操作不额外聚焦；真实任务链路在慢请求未返回时已聚焦快节点，随后聚焦晚到节点。实际应用生产模块与夹具无脚本异常，报告在 `artifacts/focus-browser/report.json`。
- 当前模板 GET 被本机代理拒绝，未核对当前响应；本轮不变更节点协议。浏览器使用固定正文、鉴权和查询响应夹具，不代表真实服务联调。端口和分组历史修复保留。本地测试／产物仍按既有忽略规则管理。

## 2026-11-14 固定参数选项展示

- 共用参数控件删除固定值的纯文案分支，按接口固定值生成唯一选中选项，继续只读；普通单选项和多选项逻辑保留。比例及布尔值复用现有中文展示，聊天与节点同时生效。同步[模型说明](../../docs/features/models.md#chat-素材与参数约束)，维护函数中文注释，沿用既有控件边界。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatModelSelection.test.tsx src/lib/models/canvasModelCatalog.test.ts` 退出 0，2 文件／8 项通过。本次未新增测试、未进行浏览器视觉或真实后端验收，前一节的页面结果不覆盖此次展示调整。

## 2026-11-14 聊天实际页面验收

- 启动独占本机 Vite 开发服务（8921），通过 Playwright 操作已安装 Edge 的独立上下文，真实进入 Studio 页面；鉴权、目录、画布、上传、保存与聊天 SSE 在浏览器网络层隔离，其他外部请求拒绝，不使用真实用户数据或生成服务。业务源码未修改。
- 实际点击切换 Agent／图片／视频，Agent 的模型和参数入口均不存在；图片／视频可切换第二个模型、选择参考能力、1080p 与 1:1，视频滑杆从 5 秒调整到 6 秒。四次聊天请求逐项核对模式、模型、参数及引用 nodeId；切回 Agent 后请求仅有 `{auto:true}`。
- 上传按钮一次点击触发原生文件选择事件，选取可被浏览器解码的 PNG，检查 JSON 申请、签名 PUT、顶层结果和 `isCanva:false`。缺少素材时拦截发送且不建节点；成功上传后发送创建节点并保存。模拟申请 503 时展示失败、不追加附件，再选择同一文件成功。最终共四次上传申请（三次成功、一次预设失败），页面异常 0、未定义业务请求 0。
- 初次夹具缺少节点预设响应，补齐后使用全新上下文重新完成上述验收；失败分支采用独立拦截路由，最终仅出现预设 503。截图 `agent.png`、`image-parameters.png`、`video-parameters.png` 和完整请求摘要 `report.json` 保存在 `artifacts/chat-browser-check/`。同步[聊天说明](../../docs/features/chat.md)。本次未运行生产构建、未连接真实上传或生成服务，不把隔离验证等同后端联调。

## 2026-11-14 Agent 模型面板删除

- 删除 Agent 模型按钮、自动／手动面板、参数组件与转换函数、运行态字段、Controller setter 与目录转换、首页交接字段、输入指纹字段和 UI 透传，同时删除无调用方的旧模型列表接口与 DTO、两份专用面板测试。Agent 新提交固定 `{auto:true}`；旧手动参数提交拒绝重试，不改写或兼容。图片／视频配置保留，说明同步至[聊天](../../docs/features/chat.md)与[模型](../../docs/features/models.md)。复用既有组件边界，仅删除职责，没有新增区域需要拆分。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/page/canvaspage/chat/useChatSend.test.tsx src/page/canvaspage/chat/useChatModelSelection.test.tsx src/api/chat.muse.test.ts` 退出 0，4 文件／74 项通过。覆盖无目录 Agent 自动请求、跨模式参数隔离、拒绝旧手动 Agent 请求、图片／视频参数及 API 边界。
- 检查已删除组件、函数、状态及旧接口路径在运行源码中无残留；维护中文注释和 UTF-8 文档。未执行浏览器视觉、生产构建或真实后端验收。

## 2026-11-14 先选模式后补素材

- 图片／视频聊天模型和能力选择不再按素材数量禁用，移除菜单禁用原因和可用性字典；空选择按目录首个含能力模型及其首个能力初始化。发送按钮不因素材限制禁用，点击后检查目录、素材及参数，在附件落图前拒绝不合法输入，保留请求复核与运行锁。同步[聊天说明](../../docs/features/chat.md)和[模型说明](../../docs/features/models.md#chat-素材与参数约束)，现有组件只删除限制，没有新增可独立拆分的业务区域。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatModelSelection.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/page/canvaspage/chat/useChatSend.test.tsx` 退出 0，3 文件／68 项通过。更新本地既有测试，不改变仓库测试忽略规则。
- 回归验证无素材可选参考模式、参数原子更新、未知能力拒绝、运行锁、缺少／超量素材点击发送被拦截且无节点新增、补齐后正常发送。未执行生产构建、浏览器视觉或真实后端验收。

## 2026-11-14 聊天输入区提示移除

- 删除紧凑态和展开态输入区的提示行、文案计算、属性及专用 Less 样式，保留原有输入占位文字、模型菜单原因和提交校验。更新组件中文注释及[聊天说明](../../docs/features/chat.md)；沿用既有组件拆分，没有新增界面职责。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatSend.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx` 退出 0，2 文件／59 项通过。仅删除提示展示，未新增测试。
- 未执行生产构建、浏览器视觉验收或真实后端请求；定向测试不代表真实服务验收。

## 2026-11-14 聊天上传入口简化

- 上传图标直接打开现有文件输入，删除附件下拉菜单、固定选中节点操作、批量清空媒体／文档回调、预览条清空按钮与自动引用屏蔽状态，不增加旧数据兼容。自动引用、节点工具栏加入聊天、正文 @ 和发送前节点准备保留；说明见[聊天附件](../../docs/features/chat.md#聊天附件)。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatReferences.test.tsx src/page/canvaspage/chat/useChatSend.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/api/mediaUploadPayload.test.ts` 退出 0，4 文件／66 项通过。首次测试因沙箱 esbuild `spawn EPERM` 未启动，经权限流程重跑通过。
- 新测试覆盖按钮直达文件输入、取消与禁用、同文件重复选择、成功和失败、上传阶段不建节点，以及自动引用／工具栏引用保持；使用 jsdom 和隔离上传服务。测试命名为 `.test.tsx`，`git check-ignore` 确认按现有规则忽略，未强制加入版本控制。
- 检查本次文件的中文注释、文档字段和引用链接；废弃菜单与回调在运行源码中无残留。达到拆分检查阈值的页面仅删除操作并复用既有附件／紧凑输入／工具栏组件，没有新增可独立拆分的区域。未执行全量测试、生产构建、浏览器页面或真实后端上传验收。

## 2026-11-14 测试文件统一命名

- 将 19 个旧命名测试统一重命名为 `.test.ts` 或 `.test.tsx`，逐个核对 SHA-256，测试内容和中文注释均未变化；没有调整业务逻辑、JSX、状态或事件处理。对应功能说明、工程说明和验证命令同步更新，命名与跟踪约束见[开发与维护](../../docs/engineering/development.md)。
- 根目录 `.gitignore` 已包含 `*.test.ts` 与 `*.test.tsx`，本次补充中文说明并保留规则；`git check-ignore` 确认全部 19 个新路径被忽略。文件保留在本地，旧的已跟踪路径显示为删除，未强制添加新路径，也未改变其他已跟踪测试的状态。
- 改名前后均使用 `node node_modules/vitest/vitest.mjs run` 显式传入同一组 19 个测试路径并使用 `--reporter=dot`：两次都是 18 个文件通过、1 个失败，163 项通过、1 项失败，退出码 1。唯一失败为 `canvasConfigRuntime.test.ts` 的“真实标注动作 ID 能按接口槽位显示并绑定”，原因是 `image_annotate` 未注册，已在改名前复现。首次沙箱执行因 esbuild `spawn EPERM` 未启动，按权限流程重跑后取得上述基线。
- 排除依赖、生成产物和历史日志后，旧命名测试文件为 0；旧后缀引用仅剩 `AGENTS.md` 中的禁止命名示例。`git diff --check` 通过。本次仅迁移文件名与文档，未执行全量测试、类型检查、生产构建或真实后端验收。

## 2026-11-12 Entity 五接口与无会话管理

- 按资产服务 OpenAPI 接入分页、新建、更新、详情和软删；保留既有列表与卡片改动，修正可选／可空字段及创建时间、软删收藏态响应。删除 Entity 的 session API、业务封装与 Provider 缓存；BFF 图片反推、生成沿用原路径，省略可选 `session_id`，按在线协议使用秒级 `client_ts`，新建不再传 `source_session_id`。具体数据与实现见 [Entity 说明](../../docs/features/entity.md)。
- `node node_modules/vitest/vitest.mjs run src/api/entity.test.ts src/page/components/entity/entityService.test.ts src/page/components/entity/entityCropGeometry.test.ts` 退出 0，3 个文件、11 项通过。首次沙箱执行被 esbuild `spawn EPERM` 阻止，按权限流程执行同一命令后通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，唯一诊断为未修改的 `src/page/canvaspage/chat/useChatConflictRun.test.tsx:21`，`ChatApiTarget | AbortSignal | undefined` 不能赋给 `AbortSignal | undefined`；与任务开始前 Entity 说明记录的既有错误一致。
- 最终 `node node_modules/vite/bin/vite.js build --mode production` 退出 0，8045 个模块转换，仍有超过 500 kB 的分包提示。使用本轮独立端口 8896 的生产预览、`WEB_BASE=http://127.0.0.1:8896/muse` 运行 `node scripts/entity-smoke.mjs` 退出 0；覆盖两个入口、分页末页／可空字段／省略空数组、局部编辑、无多视角编辑、仅换主图、新参考图生成后整体替换、更新失败保留输入、软删最终态和重试、上传与 AI 全程零 session 请求、390px 布局及无页面异常。所有业务请求由隔离夹具响应，不访问真实上传、生成或增删改服务。
- 同步维护 Entity、画布、我的空间及开发脚本说明；未新增独立 JSX 区域，沿用编辑器、卡片、重命名和裁剪组件分工。未运行全量单测或路由专项脚本，未改动聊天代码以消除既有类型诊断；真实鉴权、代理与后端联调尚未验收。
- `node --check scripts/entity-smoke.mjs`、`git diff --check` 退出 0；五份本次维护文档的 UTF-8 与本地链接检查为零错误。Entity 源码中已无 session API、`createEntitySession`、`ensureSession` 或会话缓存引用；隔离浏览器及本轮预览服务已关闭。

## 2026-10-23 404 页面与根路径导航

- 新增应用内 `/404` 与未知路径替换导航；Vite 开发及预览服务将基址外的未知 HTML 页面导航临时重定向至 `/muse/404`，代理接口、登录与资源请求继续原有处理。功能边界见 [404 页面](../../docs/features/not-found.md)。
- `npm run typecheck` 退出 0。定向运行 `node node_modules/vitest/vitest.mjs run vitePageRedirect.test.ts`，1 个文件、10 项测试通过；首次测试启动因沙箱阻止 esbuild 子进程报 `spawn EPERM`，获准执行后通过。
- `npm run build` 退出 0，7958 个模块转换成功，保留大于 500 kB 的分包提示。Vite 开发服务及生产预览服务使用独立端口、独立 Edge 和模拟 `me` 响应验证：未知根路径返回 302 并进入 `/muse/404`，页面和返回首页链接正常；普通资源请求未被重定向，无页面异常。生产预览中，应用内未知路径进入 404；未登录时先跳站点登录页，`redirect` 保留原地址。
- 本轮未请求真实后端，也未修改实际部署站点配置。正式站点的未知根路径转发及接口 404 响应仍需在部署环境核对；开发服务中 `/user/login` 属于站点登录入口，非本应用提供的页面。

## 2026-10-19 节点按钮封装补漏

- 迁出 `PoseEditor.tsx` 中的画布导出／上传、保存提交及两阶段深度描述生成，补齐候选图、逐项富文本命令和节点参数操作的独立 `.ts` 文件；保留组件绘图、指针交互、状态和浮层。说明已同步更新到 [节点按钮](../../docs/features/node-actions.md#独立业务文件与界面边界)、[画布](../../docs/features/canvas.md) 和 [资产](../../docs/features/assets.md)。
- `npm run typecheck` 退出 0；全量测试 13 个文件、102 项通过。新增图片编辑、参数和真实 Tiptap 命令测试共 24 项；最初对块节点的测试误把 `getText()` 分隔换行当作正文变化，改用实际文档的 `textContent` 验证后通过，没有修改编辑器原有换行行为。
- 关闭内置 Mock 的 production 构建退出 0，7947 个模块转换成功，仍有大于 500 kB 的分包提示。
- 独立 Edge 运行忽略目录中的 `artifacts/node-actions/browser-supplement.mjs` 退出 0，模拟两阶段深度任务、验证节点归属、候选选择／收起、富文本格式与链接校验／应用／提交、采纳和隐藏入口，无页面异常。已查看深度编辑器截图，浏览器和本轮预览服务已关闭。
- 文档 UTF-8、本地链接和差异检查通过。未请求真实上传、付费生成或后端保存；浏览器未执行“保存并生成”，相应载荷、上传和失败处理由模拟服务单测验证。

## 2026-10-19 节点按钮独立业务文件迁移

- 任务节点上传、采纳、编辑结果应用、视频提示词、执行参数、预设、绑定、参考操作和候选选择迁到 `nodes/actions/*.ts`；分组提交复用 `rename.ts`，删除弹窗和图片编辑表单单独保留 `.tsx`。说明同步更新在 [节点按钮](../../docs/features/node-actions.md#独立业务文件与界面边界)、[画布](../../docs/features/canvas.md) 和 [资产](../../docs/features/assets.md)。工作区原有修改保留。
- `npm run typecheck` 退出 0。全量测试 10 个文件、75 项通过；随后新增视频回归及删除确认只读检查后，节点业务处理与动作分发定向测试 2 个文件、25 项通过。专项测试使用模拟资产及任务服务，早期缺失 mock 导出导致的失败已修正。
- 关闭内置 Mock 的最终 `npm run build` 退出 0，7918 个模块转换成功，保留大于 500 kB 的分包提示。
- 独立 Edge 运行 `artifacts/node-actions/browser-smoke.mjs` 与现有 `scripts/node-shell-smoke.mjs`，均退出 0；覆盖采纳、图片编辑器初始化／关闭、保留与隐藏入口、四类节点状态及 schema 操作容器，无页面异常。截图已检查，浏览器和本轮预览服务已关闭。
- 未验收真实上传、付费生成、编辑器保存到真实服务或全部模型能力组合；专项脚本和截图为忽略的本地产物，不属于提交源码。

核查日期：2026-09-29。范围：当前 `apps/web` 工作树、`.cursor` 全部文件、构建直接引用的工作区协议。工作树已有大量业务修改；本轮手工修改范围为 `.cursor`，没有修复业务代码或安装依赖。

## 覆盖范围

- 枚举 src 下 309 个文件，检查模块分布、请求/存储入口，并针对启动、导航、UI 封装、身份、Mock、流、画布执行、模型和资源管理追踪关键实现。不是逐行证明全部业务正确，也不是完整安全审计。
- 通读原有 28 个 `.cursor` 文件，修正文档事实、匹配范围、技能和索引，并新增本核查记录。
- 执行当前能够发现的全部 Vitest 测试、TypeScript 检查和生产构建。
- 使用独立无头 Edge 上下文访问 Mock 的首页、项目列表与工作台；拦截非本次本机服务的网络请求。

## 执行结果

命令均从 `apps/web` 执行，使用已安装工具。

| 检查 | 实际命令或方法 | 结果 |
| --- | --- | --- |
| 单元测试 | `node node_modules/vitest/vitest.mjs run` | 退出 0，3 个文件、9 个用例通过 |
| 类型检查 | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` | 退出 2，316 条诊断，涉及 63 个文件 |
| 生产构建 | `node node_modules/vite/bin/vite.js build --mode production` | 退出 1，8867 个模块转换后因共享协议无法解析 zod 失败 |
| Mock 服务 | `node node_modules/vite/bin/vite.js --mode mock --host 127.0.0.1 --port 8891 --strictPort` | 服务启动成功 |
| 基础页面 | Playwright + 本机 Edge 访问 `/`、`/projects`、`/studio` | 三处 #root 非空，无捕获到的 pageerror、Vite 错误层或 HTTP 失败响应 |

单测组成：mockData 2 个、nodeCapabilities 2 个、richTextDocument 5 个。没有生成覆盖率，也未验证真实后端、OAuth、供应商生成、完整 DAG 操作、保存冲突或聊天恢复的端到端行为。页面检查只证明所访问 Mock 页面在短时观察内能渲染。

## 类型检查诊断分布

| 诊断码 | 数量 | 含义 |
| --- | --- | --- |
| TS7006 | 271 | 参数隐式 any |
| TS2304 | 12 | 找不到名称 |
| TS7031 | 10 | 解构绑定隐式 any |
| TS2580 | 6 | Node 全局名称或类型缺失 |
| TS2305 | 5 | 模块缺少导出 |
| TS2322 | 4 | 类型赋值不兼容 |
| TS2307 | 3 | 模块或声明无法解析 |
| TS7053 | 2 | 索引类型不匹配 |
| TS2345、TS2724、TS2353 | 各 1 | 参数、导出名称或属性不匹配 |

数量是本次运行快照，业务代码变化后需重新检查，不是规则允许的错误阈值。

## 已确认阻塞与排查顺序

1. **共享协议依赖解析**：`../hono-api/src/modules/apiKey/canvasPlanProtocol.ts` 和 `../hono-api/src/modules/flow/flow.public.schemas.ts` 无法解析 zod。生产构建在前者停止。先核查工作区依赖安装与源文件解析路径；不要通过 external、复制协议或放宽类型来掩盖。
2. **前端类型问题**：集中于 UI 调用参数、画布事件和配置。例如 `src/features/canvas/Canvas.tsx` 的拖拽处理类型不匹配，`src/features/chat/canvasStreamSync.ts` 存在 Promise 返回值契约不匹配。`src/components/ui/primitives.tsx` 使用宽泛属性类型，可能影响回调推断，需逐项确认因果。
3. **声明与运行环境类型**：framer-motion 导出缺失需核查 `src/types/compat.d.ts` 的模块声明；Node 名称缺失涉及 `vite.config.ts` 及部分源码。这里只记录错误与排查入口，未实施修复。

本轮只修改文档，因此这些诊断反映当前业务工作树；没有据此断言它们由哪次历史修改引入。

## 修正的文档事实

- App 按 pathname 和 popstate 编排，包含项目列表、项目默认入口、工作台和兼容跳转。
- 默认及 clear 后均为本地开放工作区用户，role 为 admin；getAuthToken 固定返回 null，withAuth 仍可使用 Cookie 令牌。
- Mock 未命中会回退真实请求，不能将 Mock 模式等同于网络隔离。
- toolEvents 使用共享 SSE 解析器，taskProgress 保留独立解析，不能一概描述为已统一。
- UI 封装、聊天标签、模拟数据、资源管理均有独立状态生命周期；规则已补充实际入口。
- 模型请求别名、跨工作区依赖、辅助脚本前提已加入相关文档。

## 复查方式

依赖或业务代码变更后重新运行对应检查并更新本记录。规则与技能只引用此处的结果，避免多处维护错误数量或声称旧结果仍有效。验证方法见 `.cursor/docs/testing-validation.md`。

## 2026-10-09 代码与说明文档复查

本节为调整分包前的检查快照。生产初始化错误的后续修复与验证见 [生产分包修复验证](#2026-10-09-生产分包修复验证)，本节失败记录保留作对照。

### 范围与方法

- 当前 `E:/ai-project/muse/web` 工作树：枚举 `src/` 下 276 个文件，运行覆盖配置 include 范围的 TypeScript 检查、全部现有 Vitest 用例和生产构建。
- 对照当前源码核查 `docs/features/` 的 12 份功能说明、`docs/engineering/` 的 3 份工程说明、已有专题和 `.cursor/docs/` 的相关事实。检查入口、类型、字段、默认值、持久化格式及源码引用；这不是逐行证明 276 个文件所有行为正确。
- 使用独立无头 Edge 上下文运行四项现有冒烟脚本。Mock 开发服务端口为 8897，生产预览端口为 8898；浏览器仅允许本次本机服务，真实后端与外网请求被阻止。
- 未修改业务代码、原冒烟脚本、依赖、锁文件或构建配置。本次修正功能与工程说明、旧事实文档和验证结论；临时检查脚本只用于核查，检查完成后清理。
- 最终文档检查覆盖 35 个文件、188 个链接和锚点、22 个 JSON 示例，编码、链接、代码块、JSON/JSONC 与 `git diff --check` 均通过。临时服务已停止，检查脚本已清理；原脚本覆盖的六张已跟踪截图恢复到本轮前状态，本次截图另存审计输出目录。

### 实际执行结果

| 检查 | 命令或方法 | 结果 |
| --- | --- | --- |
| 完整检查 | `npm run check` | 允许正常子进程后退出 0，类型检查、单测、构建完成 |
| TypeScript | check 内的 `npm run typecheck` | 退出 0，当前无类型诊断 |
| 全部单测 | check 内的 `npm test` | 6 个文件、19 个用例通过 |
| 生产构建 | check 内的 `npm run build` | 退出 0，7871 个模块完成转换；仍有循环分包与超过 500 kB 的包体警告 |
| 项目入口原脚本 | `scripts/project-entry-smoke.mjs` | 退出 0，封面、名称、键盘入口及保存画布加载通过 |
| 侧栏面板原脚本 | `scripts/canvas-panels-smoke.mjs` | 退出 0，悬停、选择、资产/记忆面板、关闭和移动边界通过 |
| 首页原脚本 | `scripts/workspace-home-smoke.mjs` | 退出 1，在空态等待处超时；原脚本仍写 v3，实际 Mock 存储已为 v6 |
| 工具栏原脚本 | `scripts/canvas-toolbar-smoke.mjs` | 退出 1，小地图位置断言在入场动画期间失败 |
| 首页临时适配 | 仅将原脚本副本的 Mock 键改为 `Aideaon.mock-data.v6` | 退出 0，原流程及空态、排序、最多六项、移动溢出断言均通过；仓库原脚本尚未修正 |
| 工具栏临时适配 | 原脚本副本等待浮层 transform 恢复 none | 退出 0，原工具栏顺序、缩放、自适应、小地图、节点面板、上传选择器和移动布局断言通过；仓库原脚本尚未修正 |
| 文档示例运行核对 | 浏览器直接导入当前源码 | 图文档与 JSONC 示例、URL 构造、本地流程保存、富文本、PPT 页面、记忆默认值、会话键均通过 |
| 生产入口 | 生产构建预览访问 `/`、`/projects`、`/assets`、`/studio` | 四处均报模块初始化错误，`#root` 子元素数量为 0；生产可用性未通过 |

首次受限环境中的 check 在类型检查通过后遇到 esbuild `spawn EPERM`，尚未执行单测；这是环境限制。允许子进程后完成上述检查，没有通过改配置或绕过构建模式获得成功。

单测组成：removeRetiredWebpageNodes 1 项、attachedDocs 1 项、nodeCapabilities 2 项、mockData 3 项、richTextDocument 5 项、graphDocument 7 项。没有生成覆盖率报告；全量单测不等于所有功能都有测试。

### 可复现的问题与影响

1. **生产启动阻塞**：四入口报 `Cannot read properties of undefined (reading 'useLayoutEffect')`，堆栈位于本次产物 `app-canvas-DmSgylpx.js:2:2700`。该处读取来自 app-runner 的 React 导出；同时构建报告 `app-api → app-runner → app-api` 与 `app-api → app-canvas → app-api` 循环。`vite.config.ts` 的手动分包是排查入口，结合产物关系推测初始化顺序与循环有关；本次没有修改分包并做对照实验，不能把根因修复视作已完成。错误发生在应用初始化，Mock API 响应未能使页面进入渲染。
2. **首页冒烟夹具过时**：`src/api/mockData.ts` 的存储键为 `Aideaon.mock-data.v6`，原脚本写入 v3 不会改变当前 Mock 数据。用 v6 临时复查空态和排序通过，原脚本仍需维护。
3. **工具栏断言时序不稳定**：小地图 `side=top`，稳定后矩形为 x=686、y=688、宽=200、高=140，工具栏 y=832，满足位于其上方。入场动画期间存在缩放和位移，原脚本立即读取包围盒可失败；等待动画结束后完整流程通过。
4. **Mock 模型与声明不一致**：模拟目录返回 `kind: audio` 的模型，`ModelCatalogModelKind` 仅声明 multimodal/image/video。当前请求泛型不会对响应做运行时枚举校验；类型检查通过不能证明 Mock 和后端契约完全一致。真实后端音频模型契约未验证。

生产错误详情和小地图诊断截图保存在本次生成的 `artifacts/docs-code-audit/` 下，该目录为忽略的检查输出，不属于需手工维护的源码。

### 已修正的说明

- Mock 存储版本、已移除源码引用、本地画布资产入口和当前依赖清单。
- 主入口固定浅色并移除 dark 类，深色样式存在不等于已有主题切换。
- 项目保存保护与通用流程保存的区别，当前仅接受 canvas-graph v1 的加载边界。
- DAG 的具体 text 排除条件和上游辅助判断的差异。
- 资源管理器的实际 kind、优先级、缓存、尺寸与 owner 默认/归一化行为。
- 历史类型诊断、过时测试数量和“页面全部通过”表述；视觉规范明确为设计目标，当前验证事实只引用本记录。

### 结论与验证边界

新说明中的核心数据示例与当前运行函数一致，发现的过时说明已按源码修正。当前仍存在上述生产阻塞、原冒烟脚本问题和 Mock 枚举差异，不能报告项目代码与文档、运行验收“全部一致或全部通过”。

真实后端、OAuth、供应商生成、Dreamina CLI/登录、实际视频裁剪、真实 PPTX 导出、聊天 SSE 端到端恢复和服务端保存冲突未在本次隔离检查中运行；相应文档为源码事实核对，不是这些外部链路的实测验收。

## 2026-10-09 生产分包修复验证

### 修改范围与对照结果

- 唯一运行代码修改为 `vite.config.ts`：删除 `createManualChunks` 及 `rollupOptions.output.manualChunks`，改用 Vite/Rollup 自动分包；未改业务源码、接口、依赖或锁文件。生产构建模式与 API 基址保护保留。
- 同步更新 `docs/engineering/development.md` 的实际分包、懒加载与包体约束，并修正架构、目录、验证、风险、工作区、画布及文档索引中已过时的生产失败表述。
- 调整前四个生产入口均未渲染，React 位于 app-runner，跨 app-api/app-runner/app-canvas 的循环分包中读取 useLayoutEffect 失败；仅移除强制分包后循环警告消失，四入口恢复渲染。此对照支持强制分包导致初始化顺序错误的判断，不据此声称源码所有循环依赖已经消除。

### 实际验证

| 检查 | 方法 | 结果 |
| --- | --- | --- |
| 完整检查 | `npm run check` | 退出 0：类型检查通过，6 个测试文件、19 个用例通过，生产构建通过 |
| 生产构建 | check 中的 production 构建 | 7871 个模块转换；无循环分包警告，仍有超过 500 kB 的体积警告 |
| 生产四入口 | 隔离 Edge 访问 `/`、`/projects`、`/assets`、`/studio` | 四处 `#root` 子元素数量均为 2，未捕获 pageerror |
| 生产画布 | 从项目列表进入已保存的演示画布 | 工具栏渲染、缩放更新、小地图稳定后位于工具栏上方、添加节点面板打开通过 |
| 生产富文本 | 双击文本、进入 Tiptap、输入文本、Escape 取消 | 编辑器实际渲染，取消后退出编辑态，无初始化异常 |
| 生产图片编辑与角度 | 图片节点菜单打开图片编辑，关闭后打开角度弹窗 | 两种弹窗实际渲染并关闭，无 pageerror；角度夹具使用本地 HTTP 图片 |
| 动态模块初始化 | 在生产页面 import 构建出的 RichTextEditor、PoseEditorHost、ImageViewEditorHost 模块 | 均成功返回导出，未捕获 pageerror |

最初 `npm run check` 构建继承了 `.env.local` 的 `VITE_USE_MOCK_DATA=true`。发现后，在 PowerShell 本次进程设 `$env:VITE_USE_MOCK_DATA='false'` 并再次执行 `npm run build`，退出 0；上述最终页面验证针对关闭内置 Mock 的新产物，未修改环境文件。

生产预览使用端口 8898，本地 Mock 开发服务使用 8897。预览浏览器的 API 请求由独立辅助页调用当前 `mockApiFetch` 或项目/流程 Mock 查询函数后回送，未命中的模拟接口返回 503 并记录；其他非预览网络被阻止。这是生产 JS + 浏览器模拟接口验证。未覆盖的 `POST /api/flows` 自动保存已返回 503，本次不验收保存。结果和截图保存在忽略目录 `artifacts/production-fix/`。

临时检查曾因将“图片编辑”定位为按钮而非节点编辑菜单项超时；角度检查也曾因演示图片为 data URL，被源码的 HTTP URL 校验拒绝。最终使用实际菜单项及浏览器拦截供给的本地 HTTP 合成 SVG 后通过；没有修改业务校验。动态模块导入成功与弹窗真实打开分别验证，不将定位器或夹具失败当作新的初始化异常。

本次修改的 9 份文档、77 个本地链接与锚点、UTF-8 编码及代码块检查通过，`git diff --check` 通过。临时浏览器与两个服务器已关闭，临时检查脚本已清理，截图和结果文件保留作核查依据。

### 影响与仍未覆盖的范围

- 最终主包为 `index-Es7THMUg.js`，2,142.46 kB（gzip 673.87 kB）；文本内容包约 515.96 kB。仍生成 RichTextEditor、图片/视角编辑 Host、视频裁剪等动态文件。文件名与哈希变化会影响缓存，未对首屏网络或性能做基准测量。
- 原首页冒烟脚本旧 Mock 存储键、工具栏脚本动画等待及 Mock audio 枚举问题均未在本次修改；此前结果仍按初次复查记录理解。
- 真实后端、付费生成、图片编辑提交、视频处理、OAuth、PPTX 导出及 SSE 恢复未验证。本次结论为生产初始化阻塞已修复，不能扩大为所有业务链路验收通过。

## 2026-10-13 样式清理与同用途样式复用

### 修改范围

清理旧聊天卡片/教程/头部、章节镜头布局、空画布引导、项目名称输入与旧节点操作区等无当前调用方规则，删除专属动画、普通无消费 CSS 变量和被后加载规则替代的声明。动态聊天/首页类名、编辑器 selectedCell、焦点、拖拽及减少动画规则保留。首页和项目列表共用封面/标题/日期样式；资产中心静态卡片样式移入 `src/features/assets/assetCenterPanel.less`，页面和画布浮层保留各自密度。

本轮清理结束时的快照（不含随后出现的并行格式化/图片节点修改）：样式从 14 文件、9,081 行、515 处 `!important` 调整为 15 文件、7,517 行、433 处 `!important`，净减少 1,564 行与 82 处强制声明。主 CSS 构建产物从 284.48 kB（gzip 50.81 kB）降至 257.69 kB（gzip 45.92 kB）；这是同环境产物大小比较，不是首屏性能基准。同步更新 `docs/less-styles.md` 和工作区、项目、资产、聊天、画布五份功能说明。

### 实际验证

- `npm run typecheck`：退出 0。
- `npm test`：退出 0，6 文件、31 项通过。
- `npm run build`：最终退出 0；仍有现有 JavaScript 大于 500 kB 的分包警告。首次沙箱构建因 esbuild 子进程 `spawn EPERM` 失败，允许构建子进程后完成。构建沿用本地环境配置，不据此声称内置 Mock 已关闭。
- 生产预览使用本轮独立端口 8897。`WEB_BASE=http://127.0.0.1:8897 node scripts/default-style-smoke.mjs`：退出 0，首页、项目、资产、画布在深色系统偏好下仍使用默认浅色，无页面异常。
- 临时浏览器核查 `artifacts/style-cleanup/check.mjs`：最终退出 0，1440px/390px 下首页与项目卡片、共用新建弹窗/输入焦点、资产文本与筛选；聊天折叠/展开/聚焦、附件菜单 Esc 焦点返回；资产/记忆面板切换、滚动容器最大高度覆盖及窄屏边界。截图与结果保存在 `artifacts/style-cleanup/`。浏览器限制为本机预览源，不上传、不导出、不触发生成。
- 临时检查最初在菜单关闭动画结束前断言焦点失败，等待菜单隐藏后通过；聊天展开状态下的窄屏面板关闭被会话层遮挡，本次窄屏关闭在聊天收起后验证，未将并排浮层全部状态宣称通过。
- 6 份说明的 UTF-8 和本地链接文件存在性核对通过；已移除专属动画与操作区无源码残留。本轮文件的 `git diff --check` 通过；全仓检查仍报告用户已有 `src/app/App.tsx:1035` 空白，该文件未由本轮修改。完成核对期间又发现 `ImageContent.tsx` 的图片编辑预览删除和 `styles.less` 的格式化修改，均保留；上面的行数和浏览器回归对应本轮清理快照，不把并行改动计为本轮成果。

### 边界

没有验证真实后端、付费生成、完整媒体上传/导出、全部编辑器与所有画布缩放/拖拽组合。页面检查使用 Mock 与隔离模拟接口，不能推断真实业务链路可用。

## 2026-10-13 第二轮样式遗漏清理

本轮只修改五份 Less，净减少 211 行与 11 处 `!important`。删除旧模型配置卡片/状态/输入布局、旧聊天容器和按钮、旧 shots-card、旧基础组件别名与并行图片预览删除后遗留分支；合并顶部栏布局和外观归属及独立相邻规则；资产文字保持组件实际 12px，清理无效字号与共用媒体重复属性。清除覆盖链整理后不再消费的变量，Select/Textarea 通用外观复用 `jh-Input-input`。动态聊天、待确认布局、Markdown 与首页标题类名保留。同步更新样式说明以及模型、工作区、项目、资产、聊天、画布六份功能说明。

实际验证：

- `npm run build` 最终退出 0；主 CSS 为 253.34 kB（gzip 45.27 kB），此前为 257.69 kB（gzip 45.92 kB）。仍有既有 JavaScript 大包警告，未调整依赖或打包配置。
- 本轮临时 `artifacts/style-cleanup/second-check.mjs` 在独立端口 8897 的生产预览上对比清理前后资产文字/媒体与顶部栏展开、折叠、390px 窄屏的 15 个元素状态、24 个采样属性，最终退出 0，属性一致且无页面异常。保存按钮仅在隔离 Mock 页面固定启用态以排除自动保存时序，不点击保存。基线保存在 `second-computed-before.json`。
- 临时 `artifacts/style-cleanup/check.mjs` 最终退出 0，覆盖 1440px/390px 卡片、新建弹窗和输入焦点、资产筛选、聊天模式与附件菜单焦点返回、资产/记忆面板切换及窄屏边界。
- `WEB_BASE=http://127.0.0.1:8897 node scripts/default-style-smoke.mjs` 退出 0，四个入口在深色系统偏好下仍使用默认浅色。
- 首次前后对比发现合并逗号分组末项扩大声明作用范围，已恢复四组分组，仅合并独立选择器，最终对比通过；初始采样脚本包含当前显示模式不存在的聊天标题，修正采样对象后完成基线。
- 本轮未改 TypeScript 或行为代码，没有重复运行类型检查和单测；此前 31 项通过记录仍属于上一轮。页面验证限 Mock 与隔离网络，不覆盖真实接口、生成、上传/导出和所有编辑器。

预览期间 `/public/agents/chat/runs/active` 回退代理出现 `ENOTFOUND api`，本轮没有验证真实聊天运行恢复接口；浏览器没有 pageerror 不等于所有接口请求成功。

用户已有的 App/ImageContent 改动保留。本轮文件的空白检查、文档 UTF-8 与本地引用文件存在性通过；全仓 App 中原有空白不在本轮清理范围。


## 2026-10-13 shadcn 与 Tailwind 统一迁移

以本轮执行前的工作区快照为基线，允许调整圆角、边框、颜色、尺寸与首页装饰。优先复用已有 Base UI base-nova 组件；不新增另一套组件视觉规范，App 与 ImageContent 的既有用户改动保留。

- 51 个原 primitives 调用文件直接导入真实组件或改用原生 HTML 与 Tailwind；删除 primitives.tsx。Card、Field、DialogPanel、ChoiceGroup 与 Hint 只提供实际需要的组合。Checkbox/Switch、Slider、Select、Tabs、Dialog 使用实际回调契约。
- 统一 tailwind.css 主题与语义颜色，必须先于 App 导入建立 CSS 层顺序；删除 visual-refresh 与页面独立主题别名。画布 SVG/端口业务颜色移到 lib/canvas-colors.ts。普通控件、项目卡片与浮层默认外观共用 shadcn；动态几何、媒体与富文本 CSS 保留在 components 层。
- 删除 Less 文件、编译配置和直接 Less 开发依赖，同步锁文件；锁文件仍保留 Vite 可选 peer 的 Less 记录，项目不再直接使用或配置 Less。未升级其他依赖。删除 639 个无 CSS/交互/维护脚本引用的自定义类，涉及 831 个静态使用点；保留动态状态、画布交互和脚本定位类。清理旧节点样式对象、项目独立色值/阴影及业务弹窗层级覆盖。截图复核发现资产页边框重置影响 Card，已移除该重置及基础按钮覆盖；Card 明确使用 border-border，浏览器断言验证默认边框颜色。
- 同一统计口径（UTF-8 文本，去除文件尾空白后计行）：样式文件 15 → 12，代码 7,209 → 2,817 行，!important 422 → 84。主 CSS 253.34 kB（gzip 45.27 kB）→ 180.55 kB（gzip 31.43 kB）；构建快照仍有既有 JavaScript 大包警告，没有据此声称加载性能已测量。

说明同步覆盖 docs/less-styles.md、目录/索引、开发与维护、12 份功能说明以及前端/状态规则和验证入口。规则明确改为 shadcn 默认视觉、Tailwind 优先、复杂 CSS 例外；对应功能说明记录实际组合、交互与 CSS 来源，审计不能替代它们。

实际验证：

- npm run typecheck 退出 0。npm test：7 个文件、36 项通过，包括 Card 渲染、异步按钮、字段错误、选择标签和单滑块行为。
- npm run build 使用 production 模式退出 0，保留现有本地 Mock 配置，不修改环境文件。构建主 JS 为 2,054.47 kB（gzip 652.95 kB），TextContent 为 516.18 kB。
- 独立端口 8897 生产预览、Edge 独立上下文与隔离接口：default-style-smoke 和 chat-menu-smoke 最终退出 0，四入口浅色默认、系统深色偏好、附件分组、文件选择器、Esc/焦点返回及本地标签均通过。
- 临时 artifacts/shadcn-migration/smoke.mjs 最终退出 0，覆盖 1440px/390px 首页与项目卡片、新建弹窗/焦点、资产网格/筛选及 Card 边框颜色、聊天折叠/展开/聚焦、资产/记忆面板切换和窄屏边界。
- 临时 nodes.mjs 最终退出 0，覆盖文本/图片节点创建、实际节点重命名弹窗自动焦点与提交、富文本懒加载编辑、自适应画布和小地图/Esc。未点击生成、上传或真实配置保存。
- 首次回归发现 Card 误引用自身导致渲染递归，已改回原生 div 并补充渲染测试；检查过程中恢复输入与滚动视口 ref、Tooltip 子 ref、选择项标签及默认单滑块。临时脚本已改用实际重命名弹窗和可访问新建入口，不将旧类名定位失败写成业务通过。
- git diff --check、说明文档 UTF-8 替换字符及本地链接目标存在性检查通过；当前源码无 Less、primitives 导入和 --jh 主题变量残留。

边界：Mock 页面和类型检查不代表真实后端、付费生成、上传/导出、全部姿态/视角编辑器或模型服务验收。预览期间未被 Mock 接管的 `/public/agents/chat/runs/active` 回退代理出现 `ENOTFOUND api`，真实运行恢复接口未验收。仍保留业务几何/复杂状态 CSS 和必要 !important；本轮未做网络加载性能或完整可访问性测试。已关闭本轮预览服务，不关闭用户已有服务。


## 2026-10-13 恢复 Less 样式来源

按用户要求恢复业务 Less 组织方式，保留已完成的 shadcn/Tailwind 统一、样式精简与既有用户改动。此前迁移记录中的“移除 Less”属于历史状态，当前约定以本条和 docs/less-styles.md 为准。

- 11 个全局/业务样式恢复为 .less：styles/base、styles/styles、assets/assetCenterPanel、assets/workspaceAssetsPage、canvas/components/canvasToolbar、canvas/panels/canvasPanels、canvas/nodes/taskNode/components/audioContent、richText、chat/aiChatEntry、chat/aiChatPanel、projects/projectManager；源码导入与当前文档路径同步更新。
- 直接开发依赖恢复 less: ^4.9.1，已安装版本为 4.9.1，锁文件恢复对应依赖标记；Vite 恢复 javascriptEnabled: false / math: 'strict'。package.json、package-lock.json 与 vite.config.ts 内容与仓库原配置一致，不升级其他依赖。
- src/styles/tailwind.css 保留为 Tailwind 4 框架/主题入口，仍先于 App 导入；第三方 @xyflow/react/dist/style.css 不改。11 个样式正文与恢复前快照逐字一致，不重新引入已清理的旧样式。
- 更新样式规范、前端规则、UI 模式、目录/索引、工程配置说明，以及资产、项目、画布、聊天和画布设计说明中的现行来源。Less 仍在 components 层编译为 CSS，普通控件继续复用 shadcn 与 Tailwind。

实际验证：

- Less.render 按恢复后的配置编译 11 个文件通过，正文一致断言通过；npm ls less --depth=0 确认直接依赖 4.9.1。
- npm run typecheck、npm test、npm run build 均退出 0；7 个测试文件、36 项通过。生产构建仍有既有 JavaScript 大包警告。
- 生产输出 index-B10aHZLe.css（180.55 kB，gzip 31.43 kB）与 TextContent-rOmaNeiK.css（2.06 kB）都与恢复前快照逐字一致，内容哈希不变。
- 独立端口 8998 生产预览中，scripts/default-style-smoke.mjs 退出 0，四入口及系统深色偏好默认样式通过；临时 artifacts/less-restore/smoke.mjs 退出 0，覆盖 1440/390 页面、卡片边框、新建弹窗/焦点、资产筛选、聊天布局模式、附件焦点返回、资产/记忆面板切换与窄屏边界，无 pageerror。
- 离线 npm 锁文件更新先遇到缓存目录权限限制，获授权工具权限后又因其他可选包缓存缺失而失败；最终依据既有锁文件恢复 Less 依赖树的版本、完整性和安装标记，未下载/升级其他包。未宣称 npm install 或 npm ci 已通过。
- 文档 UTF-8、本地链接和样式导入目标检查及 git diff --check 通过。验证后关闭本轮预览服务。

范围限制：页面检查使用 Mock 与独立浏览器上下文，不代表真实聊天恢复、上传、生成或外部模型服务验收。仅恢复样式来源及构建支持；没有改动组件视觉规范或业务逻辑。


## 2026-10-13 恢复被还原的样式优化代码

用户一键还原后，Git 无本轮提交或 stash，保留 8 个新增文件、修改脚本、会话补丁和 11 个最终样式正文。先保存 current-state.json，再在隔离目录重建，按明确文件范围写回：恢复 shadcn/Tailwind 组件统一、样式精简、文档与业务 Less，不恢复已删除的旧样式层或 primitives；原有本地技能文件保持原样。

- 源码按历史操作重建；最终样式采用已验收的正文快照，保留 8 个现存新增组件/工具文件的最终内容。恢复到 11 个 Less + 一个 Tailwind CSS 框架入口，Less/Vite/依赖配置保留原配置。
- 补齐换行规范化后再次应用最终工具栏属性清理，修正重建阶段检出的三个残留类型属性。临时源码归档到 artifacts/code-recovery/dist 后，实际项目测试不再重复发现临时目录中的用例。
- 最终 npm run typecheck、npm test、npm run build 退出 0：7 个测试文件、36 项通过。构建仍有既有 JavaScript 大包提示。
- 16 份生产 JavaScript/CSS 产物与还原前已验收版本的文件名和 SHA-256 全部相同；主 CSS 180.55 kB（gzip 31.43 kB），主 JS 2,054.47 kB（gzip 652.95 kB）。
- 独立端口 8998 的生产 Mock 预览中，default-style-smoke 和 less-restore/smoke 最终退出 0。覆盖四入口默认样式、深色系统偏好、1440/390 布局、卡片边框、新建弹窗/焦点、资产筛选、聊天模式、附件焦点返回及资产/记忆浮层，无 pageerror。
- 说明文档、本地链接、UTF-8、Less 导入及 git diff --check 核对通过；关闭本轮预览，不关闭用户已有服务。真实接口、上传、生成和外部模型服务未验收。

完整恢复结果保存到 artifacts/code-recovery/recovered-state.json（files 正文映射及 deleted 清单），作为下次恢复的直接来源；当前状态备份和构建指纹也保留在同目录。对应工程说明同步更新，历史审计保留原时间范围。


## 2026-10-13 清理未使用导入

TypeScript LanguageService 的 RemoveUnused 分析 src、vite.config.ts 和 scripts 中的 308 个 TS/JS 文件，移除 48 个文件中的 96 个未引用导入绑定。没有删除变量、函数、文件、导出、动态 import 或副作用导入，未改 Less/主题与业务正文；前后断言确认副作用导入列表及非 import 正文一致。

实际验证：再次引用分析为 0 待清理文件/0 未引用导入；npm run typecheck、npm test（7 文件、36 项）、npm run build 退出 0；16 份生产 JS/CSS 的 SHA-256 和文件名与清理前相同。git diff --check 与文档 UTF-8/链接检查通过。构建仍有原有 JavaScript 大包提示，本轮没有新增浏览器或真实 API 验收。

工程与受影响功能说明同步记录实际导入变化。清理前备份为 artifacts/unused-imports/before.json，明细为 removed.json；artifacts/code-recovery/recovered-state.json 已刷新为当前完整源码。没有新增依赖、修改项目检查配置或清除用户已有代码修改。

## 2026-10-14 完全删除新手引导

删除 FeatureTour、CanvasEmptyGuide、App 中的状态／步骤／存储逻辑与挂载、各页面 data-tour 定位属性及 ActionBarButton 专用属性声明。节点数量派生状态删除，原节点／连线变更 dirty 订阅保留。组件专属 Tailwind 和内联样式随文件删除，无教程专用依赖、兼容层、兜底或旧键迁移。四项脚本删除关闭教程和预写标记；关键路由截图脚本移除已不受当前路由支持的章节截图步骤，保存等待使用无障碍按钮定位。

同步更新工作区、画布、项目、样式、开发维护与两份目录说明。

| 检查 | 实际方法 | 结果 |
| --- | --- | --- |
| 类型 | `npm run typecheck` | 退出 0 |
| 全部单测 | `npm test` | 退出 0，7 个文件、36 项通过 |
| 生产构建 | PowerShell 设置 `$env:VITE_USE_MOCK_DATA='false'` 后 `npm run build` | 退出 0；仍有大于 500 kB 的分包提示 |
| 脚本语法 | `node --check` 分别检查四项修改的 `.mjs` | 全部退出 0 |
| 残留与空白 | rg 扫描源码、脚本和生产 JS/CSS；`git diff --check` | 该轮教程标识检索无命中；后续发现三项脚本的“跳过”逻辑遗漏，见补充复查；空白检查通过 |
| 工具栏生产回归 | 8897 独立预览，`WEB_BASE=http://127.0.0.1:8897` 执行 `node scripts/canvas-toolbar-smoke.mjs` | 退出 0；添加、缩放、小地图、上传选择器、导航、保存失败重试、刷新确认、焦点、768/390px 布局及固定浅色通过，无页面异常 |
| 空画布专项 | 临时 Playwright + Edge 检查，两种独立上下文，仅放行本机预览并隔离模拟 API | 全新存储与旧教程标记下首次进入／刷新均无教程及空画布覆盖层，旧标记不改写、新上下文不生成标记，添加面板正常，无页面异常 |
| 默认样式脚本 | 同一预览执行 `node scripts/default-style-smoke.mjs` | 退出 1，空列表接口夹具下资产页未显示 `.asset-center-panel-grid`，等待超时；整体未通过 |

测试和构建首次因沙箱阻止 esbuild 子进程而报 spawn EPERM，按权限流程在沙箱外重跑通过，不作为代码失败。当前用户固定为本地工作区身份，未验证真实用户切换；两项设计截图脚本和首页脚本未完整运行，旧登录与业务夹具前提仍需核对。未触发真实上传、生成或后端保存，不宣称全页面／所有动态编辑器验收通过。本轮预览与浏览器使用隔离上下文，验证结束后关闭。

## 2026-10-14 新手引导删除补充复查

扩大检索至“跳过”、Skip、教程／引导文案及所有源码、样式、脚本、配置后，发现上一轮遗漏了 chat-menu-smoke.mjs、chat-composer-smoke.mjs 和 canvas-panels-smoke.mjs 中点击“跳过”的逻辑。本轮删除这三段代码，包括等待按钮、异常吞掉、循环重试和点击后的延时；没有替换为兼容或兜底分支。同步更新开发维护说明和工作区验证结论，纠正上一轮“脚本无残留”的范围。

应用源码未发现引导组件、已读标记、定位属性、步骤、重新打开入口或专属样式。Canvas 的 spotlight 是鼠标跟随网格效果，imageEditFocusGuide / PoseEditor / remoteRunner 中的“引导图”属于局部图像编辑约束，均有现存业务调用，不属于新手教程。首次项目创建弹窗继续执行真实项目创建流程，不是分步教程。

三项修改脚本分别执行 node --check 通过；源码、样式、脚本、配置和生产 JS/CSS 的教程标识及“跳过”按钮检索无新手引导代码残留；git diff --check、文档 UTF-8 和新增链接检查通过。此次仅删除脚本的教程跳过段，未重新运行单测、构建或三项脚本的完整业务回归；上一轮应用类型、36 项单测、构建及浏览器验收结果保留原执行边界。

## 2026-10-15 画布工作区按路由加载

- `src/app/App.tsx` 保留原路由和 `popstate` 处理，以 `React.lazy` + `Suspense` 加载新增 `src/app/CanvasApp.tsx`。画布专用导入、辅助函数和组件整体迁移，默认导出外的组件体内容与迁移前逐字一致；保存、刷新、任务恢复、面板挂载条件以及 `routeKey` 属性保留。没有恢复手动分包、提高警告阈值或调整依赖。
- 同步更新工程构建说明、工作区、画布、项目说明和源码／架构／路由入口引用；新增生产路由检查脚本，并更新验证入口。

| 检查 | 实际结果 |
| --- | --- |
| 优化前生产构建 | `VITE_USE_MOCK_DATA=false` 后 `npm run build` 退出 0；主 JS 1,995.86 kB，gzip 635.41 kB |
| 类型检查 | `npm run typecheck` 退出 0 |
| 现有测试 | `npm test` 退出 0，7 个文件共 48 项通过 |
| 优化后生产构建 | 同配置 `npm run build` 退出 0；主 JS 971.67 kB／gzip 316.28 kB，CanvasApp 1,022.65 kB／gzip 320.73 kB，TextContent 516.34 kB／gzip 164.57 kB；无循环分包提示，仍有超过 500 kB 的警告 |
| 生产浏览器检查 | `node scripts/canvas-route-loading-smoke.mjs` 最终退出 0；隔离 Edge 下首页、项目页及资产页不请求 CanvasApp JS，SPA 加载状态、文本编辑与静默保存、刷新及刷新后恢复、卸载清理、项目切换、项目默认入口、工作台直达／子路径和 GitHub 回调通过；无页面异常或本地资源响应失败 |
| 源码迁移核对 | 将 HEAD 中原组件、辅助函数和动态导入与新文件比较，除默认导出外一致 |
| 文档与脚本 | UTF-8、文档本地链接、`node --check scripts/canvas-route-loading-smoke.mjs` 和 `git diff --check` 通过 |

初次沙箱构建被 esbuild 子进程 `spawn EPERM` 阻止，按权限流程允许子进程后完成。浏览器脚本初版资产接口夹具误用数组，已按现有 `{ items, cursor }` 结构修正；导航及聊天的等待条件也按当前源码修正，初版失败不作为最终通过结果。

另外，将 HEAD 的 App 通过临时 Vite transform 注入并隔离输出到 `artifacts/canvas-route-baseline`，不改当前源码或 dist；改动前后生产预览直接访问 `/workspace?projectId=route-check-0` 均将 URL 改为 `/studio` 后保持“正在进入画布…”且无画布。该旧兼容入口问题未修复，最终通过脚本不包含该入口，不据此声称所有旧路由均通过。主入口 JS 减少约 51.3%，总 JS 体积基本不变；未测量真实加载耗时，未验收真实后端、聊天 SSE 或远程任务恢复，不触发真实生成。

## 2026-10-15 画布等待界面样式

`App.tsx` 内增加局部 `CanvasLoading`，供懒加载 fallback 和原 workspace 跳转分支复用。使用统一字体、语义 token、品牌图标、旋转指示器和两级中文提示，保留状态播报与减少动态效果支持；不调整加载或跳转逻辑。同步更新工作区说明。类型检查及关闭内置 Mock 的生产构建通过，原有大包警告仍存在；Edge 隔离检查桌面 1280px／手机 390px、图标加载、无溢出、固定浅色及 reduced-motion，并检查截图；现有生产路由脚本通过。未为本次可逆样式调整新增单测，未重跑全量单测或真实后端验收。截图位于 `artifacts/canvas-loading/`，不作为源码提交。

## 2026-10-15 CanvasLoading 独立组件

将 App 内的等待组件整体迁至 `src/app/CanvasLoading.tsx`，默认导出且无属性；App 静态导入，两处调用不变，保留原 JSX、样式、文案及无障碍属性，不调整路由、共享状态或画布加载时机。同步更新工作区说明及源码目录说明。`npm run typecheck`、关闭内置 Mock 的 `npm run build`、`node scripts/canvas-route-loading-smoke.mjs` 均退出 0，后者检查延迟加载及进入画布、保存刷新和项目切换，无页面异常或本地资源响应失败；既有大包警告保留。文档 UTF-8、本地链接及 `git diff --check` 通过；未新增测试或重跑全量单测，未验收真实后端或 workspace 旧兼容入口。

## 2026-11-13 媒体上传接口增加 imagestudio 前缀

`src/api/mediaUpload.ts` 的申请与结果查询统一使用 `/imagestudio/imgapi/v1/image/` 完整根路径；公共拦截器同步精确匹配，继续固定 `x-menu-path: /generate-media/chat-reel`。同步更新接口／鉴权测试、三个上传相关冒烟脚本，以及公共媒体上传、请求、资源、资产和 Entity 说明；保留工作区原有修改。

| 检查 | 实际结果与限制 |
| --- | --- |
| 定向测试 | `node node_modules/vitest/vitest.mjs run src/api/mediaUpload.test.ts src/api/client.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts`：4 个文件、36 项全部通过，含新路径、菜单覆盖及相邻接口不误匹配 |
| 上传浏览器 | `node scripts/media-upload-smoke.mjs` 退出 0；独立无界面 Edge 在隔离网络下完成 3 次申请、直传及结果查询，并核对 Bearer 与专用菜单头；脚本结束关闭浏览器及本轮服务 |
| 类型检查 | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，仅报告既有 `useChatConflictRun.test.tsx:21` 的 `AbortSignal \| ChatApiTarget` 赋值错误，与任务前的媒体上传说明记录一致 |
| 脚本语法 | `node --check` 分别检查 `media-upload-smoke.mjs`、`canvas-toolbar-smoke.mjs` 和 `entity-smoke.mjs`，均退出 0 |

初次单测和浏览器检查因沙箱禁止 esbuild 子进程而报 `spawn EPERM`，按权限流程重跑后通过。本轮未执行全量单测、生产构建、画布与 Entity 的生产预览冒烟或真实后端联调；隔离测试不证明部署 `/imagestudio/` 转发和存储 CORS 可用。字段、实现及最新验证边界见[公共媒体上传](../../docs/engineering/media-upload.md#imagestudio-路径调整2026-11-13)。

## 2026-11-13 固定上传来源并统一当前页面菜单头

后续按最新要求在 `requestMediaUpload` 固定补入 `sourceSystem: 'MUSE'`，调用方不再传入来源；公共拦截器统一以 `window.location.pathname` 覆盖菜单头。删除上传和 Muse 固定菜单分支、失去用途的菜单常量，以及聊天中断／问答恢复／历史接口自行写入的固定头；保留两个 `/imagestudio/` 上传路径。对应请求、公共上传、聊天、历史、身份和工程说明同步更新。

- `node node_modules/vitest/vitest.mjs run src/api/client.test.ts src/api/mediaUpload.test.ts src/api/chat.muse.test.ts src/api/museCanvas.test.ts src/lib/assets/mediaUpload.test.ts src/lib/assets/mediaUploadFailure.test.ts src/lib/assets/mediaUploadMigration.test.ts`：7 个文件、64 项通过。覆盖固定来源、运行态覆盖且入参不变、当前路径及页面切换、旧头覆盖、查询和锚点排除，以及聊天与上传既有流程。
- `node scripts/media-upload-smoke.mjs` 退出 0：隔离网络完成 3 次申请／直传／结果查询，实际请求的来源为 MUSE、菜单头为当前测试页面 pathname。
- `node --check` 分别检查 `media-upload-smoke.mjs`、`entity-smoke.mjs`、`project-default-session-smoke.mjs`，均退出 0；运行源码及脚本不再引用旧固定菜单常量或写入旧固定业务菜单头。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，仅报告既有 `useChatConflictRun.test.tsx:21` 的 `AbortSignal | ChatApiTarget` 赋值错误。

本轮未执行全量单测、生产构建、Entity 与项目默认会话的生产预览冒烟或真实后端联调；签名传输继续隔离业务鉴权。现行协议与验证边界见[公共媒体上传](../../docs/engineering/media-upload.md#固定来源与当前页面菜单2026-11-13)和[请求说明](../../docs/engineering/requests.md#输入身份和错误字段)。

## 2026-11-13 创作档案开发模式重复请求

开发入口的 `React.StrictMode` 重跑首屏 Effect，旧列表在每轮立即发送请求，版本号只隔离结果。将原有两处入口的完整请求链路回归放入 StrictMode 后，修复前两项均复现两个 `{ size: 18 }` 首屏请求。共用 `ArchiveGallery` 现将请求加入微任务并在发送前校验版本，已清理的首轮不发送；保留筛选、翻页及卸载后重新进入的真实查询。功能说明见[资产时间与查询生命周期](../../docs/features/assets.md#自然日时间筛选)。

- 定向命令 `node node_modules/vitest/vitest.mjs run src/api/assets.test.ts src/page/components/assets/ArchiveGallery.test.tsx src/page/components/assets/archiveTimeRange.test.ts src/api/client.test.ts` 退出 0，4 个文件、57 项通过；两处完整链路均验证 StrictMode 首屏仅一次，筛选、翻页、重进及请求头正确。
- 独占 Vite 开发服务 `127.0.0.1:8915`，在两个现有浏览器脚本基础上生成临时隔离检查，实际运行开发版而非生产预览。空间页首屏、媒体／时间筛选、游标页和切回页签均各一次；画布首屏和两次重新打开也各一次，原有操作条、日期筛选、音频添加保存、请求头及窄屏检查通过，无页面异常。业务请求全部拦截，不访问真实资产或生成服务。
- 本轮未执行类型检查、全量单测或生产构建；此前生产预览不触发 StrictMode 的开发检查，不作为本次去重依据。既有聊天测试类型错误见前文。对应源码中文注释、功能说明和验证说明同步维护。

## 2026-11-13 登记图标实心样式与审核提示

共用卡片采用 Tabler `IconShieldCheckFilled`，以 `text-primary` 显示；仅 `isAssetRegistered === true` 时出现。通过现有 `Hint` 为图标增加“人脸审核通过”的悬停提示，可聚焦容器使用相同可访问名称及焦点轮廓。对应资产与空间说明同步维护。

`node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx` 退出 0，19 项通过；安装包实际 SVG 已核对为 18px、`fill="currentColor"` 的实心版本。文档 UTF-8、本地文件链接及 `git diff --check` 通过。本轮未执行类型检查、全量单测或生产构建。

独占开发服务 `127.0.0.1:8916` 的临时隔离浏览器检查通过：空间页与画布浮层悬停及键盘聚焦均显示“人脸审核通过”，移开鼠标可关闭画布提示且保留档案浮层，无页面异常；未进行真实后端联调。提示元素按现有 `data-slot="tooltip-content"` 定位；画布键盘顺序保留添加按钮在审核图标之前。

## 2026-11-13 创作档案媒体映射与查询快照简化

`ArchiveGallery.tsx` 将逐条 `Object.keys + find` 反向查找替换为模块级固定 Map；继续跳过未知与缺失类型，不改原始资产对象。首屏一次组装 `AssetPageRequest` 并保存到 `querySnapshot`，后续页仅追加原样 `offset`，保留每页 18 条、类型／日期筛选、跨午夜范围、StrictMode 去重和过期响应隔离。没有新增 Service、Hook 或运行时字段校验。资产、空间与验证说明同步维护。

- 定向命令 `node node_modules/vitest/vitest.mjs run src/api/assets.test.ts src/page/components/assets/ArchiveGallery.test.tsx src/page/components/assets/archiveTimeRange.test.ts src/api/client.test.ts` 退出 0，4 个文件、62 项通过。原有未知类型回归扩展为 6 种输入，包含 `toString`、`constructor`、`__proto__` 及缺失值，确保固定映射不会把非媒体值当作媒体；两处入口的真实请求链、筛选、续页、失败重试及媒体添加回归继续通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，仅报告既有 `useChatConflictRun.test.tsx:21` 的 `ChatApiTarget | AbortSignal` 赋值错误，没有新增类型诊断。
- `git diff --check`、本次源码／说明 UTF-8 与相关文档本地文件链接检查通过。未执行全量单测、生产构建、浏览器复测或真实后端联调；本次验证使用现有定向用例中的真实请求封装和隔离传输，不改变页面布局及接口协议。

## 2026-11-13 创作档案按浏览器本地日期筛选

`archiveTimeRange.ts` 改用克隆的本地 `Date`，在本地零点通过 `setDate()` 加减自然日，并以本地年月日和补零拼接 `YYYY-MM-DD`。移除固定北京时间与 UTC 日期转换，不增加时区检查、天数字符串解析或数字校验；保留全部时间、今天、近三天、更早的范围含义、完整查询快照及分页行为。日期测试改用本地时间构造并核对输入 Date 不被修改；两个浏览器脚本在浏览器内构造固定本地日期，避免 Node 时区影响夹具。资产、空间、请求、开发与验证说明同步更新。

- `TZ=UTC` 下定向运行 `assets.test.ts`、`ArchiveGallery.test.tsx`、`archiveTimeRange.test.ts` 和 `client.test.ts`，4 个文件、62 项通过；`TZ=America/Los_Angeles` 下日期用例 9 项另行通过。第二个并行 Vitest 输出过 WebSocket 端口占用提示，实际测试与退出码均正常。
- 独占 Vite 开发服务 `127.0.0.1:8917`，从两个现有脚本派生临时隔离检查，将独立浏览器上下文设为洛杉矶本地时间。空间专项和完整画布操作条检查均退出 0，验证四种时间范围、媒体组合、原样 offset、`size: 18`、动态菜单头、音频添加保存及宽窄屏布局，无页面异常；固定本地 11 月 13 日时按本地日期提交，未继续套用北京时间的 11 月 14 日。业务请求全部拦截，不访问真实后端。
- 两个脚本语法、`git diff --check`、UTF-8 和相关文档本地文件链接检查通过。本次未运行类型检查、全量单测、生产构建或完整路由脚本；既有聊天测试类型错误和完整路由脚本的旧项目夹具限制见前文。当前日期口径以本轮本地日期实现为准，较早北京时间记录保留为历史结果。

## 2026-11-13 Entity 搜索防抖核查

确认 `EntityCatalog` 已有 300 毫秒搜索防抖，保留现有运行逻辑并补充中文时序注释。新增 `EntityCatalog.test.tsx`，使用真实搜索输入验证空间页与画布连续输入重新计时、最终查询去除首尾空白、相同规范化值不重复查询、清空查询，以及卸载清理待执行计时器并取消请求。功能说明在 `docs/features/entity.md` 同步补充行为与验证范围。本次没有新增 JSX 区域或独立界面职责，不拆分现有组件。

- `node node_modules/vitest/vitest.mjs run src/page/components/entity/EntityCatalog.test.tsx` 退出 0，1 个文件、4 项测试通过。首次运行因沙箱阻止 esbuild 子进程报 `spawn EPERM`，按权限流程重跑通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 1，仅报告既有 `src/page/canvaspage/chat/useChatConflictRun.test.tsx:21` 的 `ChatApiTarget | AbortSignal` 赋值错误，没有本次新增类型诊断。
- 本次未运行全量单测、生产构建、浏览器检查或真实后端联调；列表 API、编辑器上下文和卡片在定向用例中隔离。
## 2026-11-13 Entity 搜索防抖调整为 500 毫秒

`EntityCatalog` 的搜索等待从 300 毫秒调整为 500 毫秒，空间页与画布弹层同步生效；连续输入重新计时，清空搜索使用同样间隔。同步修改中文注释、`EntityCatalog.test.tsx` 的 499／500 毫秒边界断言及 `docs/features/entity.md` 的行为与验证说明，没有新增 JSX 区域或组件拆分需求。

- `node node_modules/vitest/vitest.mjs run src/page/components/entity/EntityCatalog.test.tsx` 退出 0，1 个文件、4 项测试通过。
- 本次未重跑类型检查、全量单测、生产构建、浏览器检查或真实后端联调；前次类型检查的既有聊天测试错误见上一条记录。

## 2026-11-14 画布会话历史初始化去重

`useChatRunRecovery` 以当前挂载的用户／租户、项目、画布和会话作用域限制自动初始化，微任务版本检查跳过 StrictMode 作废的首轮请求；空列表正常完成，失败不随聚焦或重渲染自动重试。恢复订阅单独关闭聚焦通知，`state-changed` 保留跨窗口及查询冲突的必要核对，手动重试、命令核对、接回失败和翻页继续可用。中文注释、`docs/features/memory.md` 与 `docs/features/chat.md` 同步更新，没有修改页面 JSX 或新增界面职责。

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/chatWindowSync.test.ts src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/page/canvaspage/chat/museCanvasRun.test.ts`：4 个文件、82 项通过。新增 8 项回归覆盖初始化次数与恢复边界。
- 补充真实控制器的首页／翻页请求次数与游标断言后，单独重跑 `useAiChatDialogController.muse.test.tsx`，23 项通过。将订阅新增用例放入已跟踪的恢复测试后，再运行恢复及窗口订阅测试，2 个文件、22 项通过（17＋5）；原窗口订阅测试为本地已有忽略文件，本轮新增用例均在已跟踪文件中。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。本轮没有新增类型诊断，也未修改之前审计记录中的存量错误文件。
- 未执行全量单测、生产构建、浏览器端到端检查或真实后端联调；上述请求次数验证使用隔离 API，不能代替真实服务验收。

### 后续浏览器核对

使用独占 `127.0.0.1:8923` Vite development 和已安装 Edge，临时脚本 `tmp/memory-context-browser.test.ts`（本地忽略文件）运行四个独立上下文：空历史、有历史、首页失败和活动运行。最终隔离执行退出 0，保留真实页面、Schema、请求层和 SSE 处理，业务网络由夹具拦截。结果见本地 `artifacts/memory-browser/results.json` 及四张同名场景截图。

- 四种场景初始化各 1 次，切换窗口并显式派发 3 次 focus 后各保持 1 次；有历史时下一页增加 1 次且游标原样传递，旧消息在首页消息之前展示。
- 首页失败场景点击“重试加载历史”增加 1 次并清除错误；活动运行场景 events 仅 1 次，result 正常展示，done 不增加首页请求。
- 每个场景通过同源第二页面写 command 键，浏览器真实 storage 通知各增加一次必要核对；最终历史请求数分别为 2／3／3／2，没有页面异常。
- 原生 focus 计数始终为 0。有界面模式、关闭 Playwright 焦点模拟及独立窗口切换的尝试均未产生原生焦点事件，对该项的强断言失败；不能把最终显式事件通过报告为系统窗口聚焦已验收。此项保留人工复核边界；本轮未进行真实后端联调，也未修改业务源码。

### 初始化与切换生命周期复查

完整追踪 `reloadHistory`、手动重试、问答／发送／中断失败及断流回调后，未发现当前必要恢复调用被一次性 `initial-load` 标记拦截；发现原队列在历史记录冲突时直接覆盖恢复原因的并发遗漏。新增三项回归在修复前分别复现：手动重试没有清除命令错误、命令核对没有拆除旧流、重连失败意外自动续接。现统一合并优先级，普通状态通知和冲突重查均保留较强恢复语义，取消失败追加核对也使用相同入口。

- 新增 6 项回归：上述三种队列覆盖、手动／重连失败查询自身遇到冲突，以及同一会话切换画布后的连接、媒体作用域、队列和迟到响应清理。原会话切换、StrictMode 初始化和空数据回归继续保留；仅扩展测试 Harness，无新增界面职责或页面拆分需求。
- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatRunRecovery.test.tsx src/page/canvaspage/chat/useAiChatDialogController.muse.test.tsx src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/useChatSend.test.tsx`：最终 4 个文件、105 项通过。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 均退出 0。对应源码中文注释及记忆／聊天说明同步更新。
- 本次修复后未重新运行浏览器、全量单测或生产构建，未进行真实后端联调；此前浏览器原生焦点验证限制继续保留。

## 2026-11-14 删除 AI 对话顶部提交提示区

`AiChatDialog` 移除 `ChatSubmissionNotice` 的导入、渲染及专用状态／动作解构，删除不再使用的提示组件；为当前聊天 Sheet 设置 `showCloseButton: false`，保留「AI 对话」标题、消息区、输入区及 Escape 收起行为。底层恢复日志和发送保护未改变。聊天、记忆说明及开发文档的历史入口说明同步更新，组件中文职责注释已核对。现有页面虽超过拆分检查阈值，本次只删除已有独立区域及接线，没有新增可拆分职责，因此不重构其他布局。

- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；`useAiChatDialogController.muse.test.tsx` 的 23 项测试通过。Vitest 首次因沙箱阻止 esbuild 子进程报 `spawn EPERM`，按权限流程重跑通过。
- 独占 `127.0.0.1:8925` Vite development 与 Edge 独立上下文使用隔离身份和 API，构造有效 `posting` 待确认记录；确认提示文案、三个按钮及右上角关闭按钮不存在，「AI 对话」及输入区可见，标题距面板顶部 16px，无遗留占位，Escape 可收起，待确认记录仍保留，未出现页面异常。截图见本地忽略产物 `artifacts/chat-notice-removal/panel.png`。
- `git diff --check`、本次文件 UTF-8 与新增文档引用检查通过。未执行全量单测、生产构建或真实后端联调；浏览器验证不触发真实聊天生成。

### 同日调整：恢复关闭按钮

按用户后续要求，移除 `AiChatDialog` 的 `showCloseButton: false`，恢复 Sheet 默认关闭按钮；顶部提示文案及三个操作按钮继续删除。「AI 对话」标题保留，中文组件注释、聊天与开发说明同步修正。本次只恢复现有组件属性默认行为，没有新增可拆分职责。

独立 Vite development 与 Edge 隔离接口检查通过：关闭按钮可见、点击后面板收起，标题存在，提交提示及三个按钮不存在，无页面异常；截图见 `artifacts/chat-close-restored/panel.png`。本次 diff 空白与 UTF-8 检查通过；未重跑类型检查、单测、生产构建或真实后端联调，上一条类型与测试结果仅对应此前删除版本。

### 同日修复：待确认记录导致发送按钮无可用处理入口

删除顶部提示区后，`useChatSend.canSendMessage` 仍因 `pendingSubmission` 禁用发送，原人工处理入口也已移除。现将待确认／损坏记录的确认处理接入发送按钮：点击只展示现有通用确认弹窗，确认后沿用会话锁、点击时的记录指纹和历史空闲核对，成功清理后保留草稿，由用户再次点击发送当前内容；取消、活动运行、记录变化或查询失败不清理、不 POST。普通运行、模型、附件及存储失败约束保留，没有重新加入顶部提示区。本次修改 `useChatSend.ts` 和已有发送测试，同步维护中文注释、聊天说明及工程历史入口说明；没有增加页面 JSX 或新组件职责。

- 修复前发送测试的 5 项新／调整回归均失败，复现禁用与没有确认入口；修复后发送、控制器和恢复测试共 3 个文件、72 项通过，`tsc --noEmit -p tsconfig.json` 退出 0。
- Vite development `127.0.0.1:8925` 与 Edge 独立上下文构造有效 `posting` 记录和视频模型目录：填写当前新正文后发送可点击；取消确认保留草稿，确认查询空闲后清除待确认记录且零 POST；再次点击只产生一次使用当前正文、新 requestId 的 POST，模拟 initial 后输入正常清空。顶部三个按钮仍不存在，无页面异常；截图见 `artifacts/chat-send-recovery/ready.png`。业务请求全部隔离，不访问真实生成服务。
- diff 空白、UTF-8 与新增文档链接检查通过。未执行全量单测、生产构建或真实后端联调。

### 同日调整：一次点击直接发送当前输入

按用户明确要求，移除 `useChatSend` 中的确认弹窗与二次点击流程。普通发送始终按当前正文、附件、Skill、模式和参数生成新请求；旧待确认／损坏记录仅在发送准备内自动核对服务端空闲，记录未变化则清理并继续保存、POST。显式重试才复用原请求。整个流程持有会话提交锁，重复点击不排队；核对期间停止、卸载或切换会话不继续，活动运行、查询失败和记录变化保留旧记录与输入。`chatRunRecovery.ts` 更新清理方法的调用前提注释，既有发送测试及聊天／工程说明同步维护；没有新增页面 JSX 或组件职责。

- 类型检查退出 0；发送、控制器、运行恢复测试共 3 个文件、76 项通过。发送用例覆盖 preparing／canvas_saved／posting／超过 24 小时／损坏记录的一次点击发送、当前附件与新 requestId、全程无弹窗、查询时记录变化、活动运行、查询失败、重复点击及停止准备。
- 独立 Vite development `127.0.0.1:8925` 与 Edge 隔离上下文构造旧 posting 请求和有效视频模型，填写新正文后只点击发送一次：仅 1 次新 POST，使用当前正文、video 模式及当前模型、新 requestId；监听通用弹窗状态全程未打开，initial 后正常清空已提交输入，无页面异常。关闭按钮保留、顶部三个按钮仍不存在，截图见 `artifacts/chat-one-click-send/sent.png`。
- diff 空白、UTF-8 与新增文档引用检查通过。未执行全量单测、生产构建或真实后端联调；浏览器业务接口全部由隔离夹具响应。

### 同日清理：删除手动确认的遗留代码

删除 `useChatSend` 的独立手动清理方法、确认处理中状态与锁，以及手动恢复旧附件的动作；`useAiChatDialogController` 同步删除对应解构与导出。`materializeChatReferenceNodes` 移除强制恢复参数，引用失效提示改为重新选择后发送。`chatRunRecovery` 的清理函数仍仅供一次点击发送中的自动替换使用，注释与损坏记录提示已去除人工处理要求。发送测试删除旧手动清理调用，继续验证原请求过期限制；聊天、工程与状态存储说明同步更新。没有新增页面 JSX 或界面职责。

- 类型检查退出 0；发送、控制器、恢复定向测试共 3 个文件、76 项通过。
- 聊天源码及测试搜索确认独立手动清理方法、确认状态、附件恢复动作和开关、旧确认弹窗文案均无残留；diff 空白、UTF-8 与新增文档引用检查通过。
- 本次未重跑浏览器、全量单测、生产构建或真实后端联调；此前一次点击发送的浏览器结果属于上一轮实现验证。

## 2026-11-14 移除对话消息上方的运行错误提示

`ChatConversation` 删除消息列表上方直接渲染 `activeRun.errorMessage` 的红色提示段，维护组件中文职责注释并同步 `docs/features/chat.md`。运行失败状态仍保留，正常回复、运行过程、问答卡、标题和关闭按钮继续使用原有组件；本次只删除一个展示分支，没有新增可拆分区域。

独立 Vite development 与 Edge 隔离页面构造 `failed` 运行及 `invalid_union`／`ZodError` 原始错误：顶部错误文本和对应 alert 节点均不存在，已有正常消息、标题、关闭按钮和输入区可见，Store 的失败状态及错误原文保留，无页面异常。截图见本地 `artifacts/chat-error-display/panel.png`。diff 空白、UTF-8 与文档引用检查通过；本次未运行类型检查、单测或生产构建，未联调真实后端。

## 2026-11-14 清理聊天其他位置的原始 JSON 错误展示

新增聊天专用 `chatErrorPresentation.ts`，只在错误展示边界隐藏 JSON、Zod 校验诊断及堆栈。接入消息附带提示、会话错误、历史分页、工具及媒体错误、失败工具摘要、生成结果与相关错误弹出提示；正常正文、JSON 回复、成功工具摘要、可读业务说明、恢复按钮和原始状态保留。同步 `docs/features/chat.md` 与相关中文注释。`AiChatDialog`、`ChatBubble` 达到拆分检查阈值，本次仅替换既有展示表达式与空气泡判断，没有新增独立界面职责，继续复用现有组件，不扩展拆分范围。

- 类型检查退出 0。错误展示 15 项、发送 30 项、控制器 23 项及媒体处理 26 项，合计 94 项定向测试通过。新增 `chatErrorPresentation.test.tsx` 按仓库约定被 Git 忽略，仅作为本地验证；最初两项夹具问题（Vitest 断言版本、缺少 Sheet 上下文）修正后通过。
- Edge 独立上下文与模拟接口验证消息／工具／媒体／会话／分页错误：JSON 诊断与纯诊断空气泡消失，正常文字与 JSON 代码块可见，可读错误、关闭按钮、各来源重试入口保留，Store 原始错误不变，无页面异常。浏览器夹具按实际 Store 名称、中文关闭按钮及自动翻页时序修正后通过，截图为本地 `artifacts/chat-errors-audit/panel.png`。
- 本次未运行全量单测、生产构建或真实后端联调；过滤不修改服务端校验和运行恢复行为。

## 2026-11-14 修复出错后再次发送仍需人工恢复的问题

检查发现：发送失败后自动历史查询再次失败时，`useChatRunRecovery` 保留本地运行锁，导致无法直接发送新输入。现在无真实订阅且恢复记录未变化时释放本地锁，保留错误和服务端事务信息；真实订阅继续保持运行锁。`useChatSend` 将遗留运行指针、取消意图、未保存记录与历史／连接失败纳入单次发送的自动核对，确认空闲后在同一次操作中保存并提交当前输入的新请求。后台确有活动运行时只恢复订阅，不重复发送。没有新增确认框、手动清理入口或第二次点击步骤。

同步修复流收尾把错误及 notice 拼入正文的路径，改用已有消息字段，正常回复不被底层 JSON 污染。维护三个源码文件及四个测试文件的中文说明；更新聊天、记忆与状态存储文档。此次不新增页面或组件职责。

- 类型检查退出 0；发送、控制器、恢复、流运行器与错误展示共 5 个文件、135 项定向测试通过。覆盖 HTTP 400／500 后历史失败、流中途错误、存储恢复、遗留运行和取消意图、重复点击及真实订阅保护。测试沿用仓库本地忽略约定，未改 `.gitignore` 或强制添加未跟踪测试。
- Edge 隔离浏览器模拟首次 POST 503、后续历史查询 503；发送按钮恢复可用且保留输入。修改输入后只点击一次，自动核对空闲后发出第二个 POST，prompt 为修改后的当前输入，requestId 与第一次不同，收到正常回复；无原生或应用确认框、无页面异常。截图为本地 `artifacts/chat-send-after-error/panel.png`。
- 未执行全量单测、生产构建或真实服务联调。服务端仍在运行、模型／附件校验失败或存储仍不可用时，不绕过对应约束强行发出请求。


## 2026-11-14 删除会话上方生成结果组件

删除结果组件、挂载入口和专用刷新状态／手动加入函数，保留媒体日志、生成查询、自动落图、恢复及删除抑制。同步聊天、画布和开发说明，维护相关中文注释。本次没有新增 JSX 职责，不拆改其他布局。

类型检查退出 0；媒体处理、画布媒体 Store、历史、运行恢复、控制器与流运行器共 6 个文件、128 项通过（首次沙箱 esbuild EPERM，按权限流程重跑通过）。独立 Vite development 与隔离 Edge 检查结果面板无残留、无占位、输入正常、有效媒体日志保留且可自动恢复节点，无页面异常；临时夹具补齐 Vite 前导脚本与 Router 等上下文后通过，截图为 `artifacts/chat-media-removal/panel.png`。完整命令和边界见 [聊天删除验证](../../docs/features/chat.md#2026-11-14-删除独立生成结果面板验证)。本次未运行全量单测、生产构建或真实后端联调。


## 2026-11-14 chat 成功受理后清空素材与输入

`useChatSend` 仅在身份匹配的 initial 确认受理后清空本轮未修改的 draft、museMentions、manualReferences 与 attachedDocs，取消本轮引用节点的选中，保留历史消息、画布节点及其他选中节点。请求等待、失败、冲突、后改输入、原请求重试和旧作用域回调不清空当前输入。更新发送与控制器单测、现有浏览器用例、聊天和状态目录说明及中文注释，保留上一任务的组件删除改动。

类型检查退出 0；发送、控制器、引用与流运行器 4 个文件／133 项通过。首次控制器测试因旧断言要求附件重复发送而失败，按本次成功清空需求调整后通过。隔离 Edge 浏览器测试 1 项通过，延迟成功返回前正文／素材仍在，initial 后清空，503 失败保留，覆盖上传媒体、已有节点和文本附件。浏览器脚本受现有忽略规则管理，未强制添加；单测文件已跟踪。未运行全量单测、生产构建或真实后端联调，验证不触发真实付费生成。


### 同日复核：成功边界与连续发送素材隔离

沿 API HTTP／SSE 校验、initial 身份检查及 onAccepted 清理分支复核，未发现新的生产逻辑问题。补充网络中断保留全部输入的发送单测，以及现有浏览器用例中三种附件场景同页面连续两次 POST 的检查，第二次 museRefs 均为空。类型检查退出 0；7 个文件、142 项通过（包含隔离 Edge 浏览器 1 项）。聊天功能说明同步记录验证范围。未运行全量测试、生产构建或真实后端联调；浏览器脚本仍遵循现有 Git 忽略规则。

## 2026-12-03 移除回到最新按钮后的浏览器验证

`node node_modules/vitest/vitest.mjs run scripts/chat-autoscroll.browser.test.ts` 退出 0，1 项通过，包含 760px／390px 两种宽度的隔离 Edge 实测。真实消息组件与滚动 Hook 配合鼠标滚轮，验证上翻阅读位置不受新增消息和分段正文影响，手动触底后恢复自动跟随，按钮无残留；无页面异常、控制台错误、失败响应或业务请求。首次运行因 Vitest 不支持 `expect.poll` 失败，仅调整脚本为 Playwright 等待断言后通过。新增脚本受既有 Git 忽略规则管理，未修改生产代码；对应功能说明、像素记录、截图和未覆盖范围见[聊天浏览器滚动验证](../../docs/features/chat.md#按钮移除后的浏览器滚动验证2026-12-03)。本轮服务和浏览器已关闭，未执行生产构建或真实接口联调。
