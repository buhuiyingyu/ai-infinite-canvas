# AI 对话、运行恢复与画布同步

## 清单在同页确认剩余任务

画布中某张旧卡被另一端移除时，本页可以继续保留其编辑。清单中无法确认状态的行退出选择。[确认入口](../../src/page/canvaspage/chat/useChatAskSubmission.ts)等待静默保存完成，重新检查会话、画布、清单版本、选择和任务受理状态，再由[清单校验](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)核对所选项及其引用。仅当仍有已隔离草稿时，允许在全局未保存提醒保留的情况下，对这些节点逐项比较当前持久化内容和已确认快照。任何选中项、清单素材、节点素材或入线来源不可用、版本不一致或内容未保存，都不能继续提交。确认按钮的等待与防重仍由原提交锁负责。

[底部提醒](../../src/page/canvaspage/chat/GenerationChecklistFooter.tsx)说明确认时将核对所选任务和引用素材。无关草稿继续留在本页，不自动删除、不代替用户刷新。首次写入整批被拒且无法确认失效身份时仍显示原保存异常。测试入口为 `useChatAskSubmission.test.tsx` 和[真实回归说明](../engineering/chat-canvas-acceptance.md)。

## 流式正文连续渐显

画布 AI 对话中，当前会话、当前运行的助手正文和已展开的公开思考详情收到新文字后，沿阅读方向连续渐显。首字从渐显的第 52ms 开始，其余字从透明开始，每个字用 110ms 达到原色，曲线为 `3t² − 2t³`。相邻字最多错开 18ms，单批首尾起点最多相隔 100ms。连续来包时只提前尚未开始的字，已显示的字保持原进度。文字原位排版，不引入光标、位移或额外滚动。用户消息、思考标题扫光、卡片和生成提示沿用原展示。

- [片段归并](../../src/page/canvaspage/chat/museMessageParts.ts)按 [Muse 消息协议](../../src/api/museChatProtocol.ts)接收 `output_text.delta` 和 `thinking.delta`，不延迟提交文字。[时间安排](../../src/page/canvaspage/chat/streamTextAnimation.ts)通过浏览器内存中的 `WeakMap` 关联片段对象和源文字范围，时间信息不写入消息、接口或持久化数据。普通文字按字素处理，跨包组合字符延续原字素。超长单批按字素边界合组，新增动画最多 101 组。
- [思考详情](../../src/page/canvaspage/chat/ChatActivityDetails.tsx)与正文共用[渐显与清理逻辑](../../src/page/canvaspage/chat/useStreamTextAnimation.ts)。`thinking` 的公开 `text` 按纯文本分段，保留原始换行与缩进。完成事件沿用末批进度，若状态事件修订了既有文字则直接显示新全文。单独的字符串 `summary`、技能说明和文件说明直接显示。收起时停止渐显，重新展开后只播放后续新增文字。
- [消息列表](../../src/page/canvaspage/chat/ChatMessageList.tsx)和[气泡](../../src/page/canvaspage/chat/ChatBubble.tsx)限定运行和消息范围。[流式正文](../../src/page/canvaspage/chat/ChatStreamingMarkdown.tsx)通过[聊天容器](../../src/page/canvaspage/chat/ChatMarkdownContent.tsx)向[共用 Markdown](../../src/components/MarkdownContent.tsx)传入可选的 [rehype 插件](../../src/page/canvaspage/chat/streamMarkdownPlugin.ts)。仅为能精确对应源位置的文本添加临时标记。标题、列表、强调和链接保持原结构，代码、表格、图片和无法精确对齐的内容直接显示。共用渲染器保持稳定，其他入口不启用该插件。
- 浏览器按照同一个文档时间轴播放透明度动画。正常完成时允许最后一批自然收尾，含增量和完成事件同帧到达的情况。收尾后合并临时标记，组件卸载时清理动画、定时器和监听。取消、失败、断线或系统启用减少动态效果时立即显全，历史和快照直接显示，续接后仅新增量渐显。浏览器缺少字素切分或动画支持时直接显示。

验证入口为 `streamTextAnimation.test.ts`、`ChatStreamingMarkdown.test.tsx` 和 `scripts/chat-stream-text.browser.test.ts`。浏览器测试在隔离 Edge 对正文和思考详情分别使用预览中的 82 字分镜文案，模拟原速和两倍速度到达，对照每个字的起始时间、逐帧透明度、最终文字、换行高度以及临时标记回收。模拟倍速只用于验证，实际回复按收到的事件播放。

## 断网续接与手动重试

画布 AI 对话在原消息下方显示一条[连接提示](../../src/page/canvaspage/chat/ChatConnectionNotice.tsx)。[消息列表](../../src/page/canvaspage/chat/ChatMessageList.tsx)保留正文、工具和任务卡，恢复期间隐藏发送／思考等待行，暂停原轮气泡加载动画。收起面板不取消恢复，切换会话、离开画布或主动停止会清理当前连接的监听和定时器。

| 情况 | 界面与操作 |
| --- | --- |
| 浏览器离线 | 显示“网络连接已断开，恢复后将自动重连”。保留原轮输入锁，暂停订阅请求。 |
| 已知运行断流 | 显示“正在重新连接…”。按原 `runId` 续接，游标只用最后完整消息的 `afterMessageId`。依次立即尝试、等待 2 秒、等待 5 秒。 |
| 连续失败 | 显示“正在同步会话内容…”，查询最近历史。已结束则补齐消息并解锁输入，待回答则恢复卡片。任务仍在进行或查询失败时显示“连接恢复失败，请稍后重试”和“重新连接”。 |
| 点击重新连接或再次联网 | 无控制柄时先查历史，按活动运行身份重新订阅。连续点击和重复联网通知合并。有控制柄时由它独占接回。 |
| 发送后未确认受理 | 自动核对返回空闲时可点“重新查询”。成功只收起会话级查询入口，未绑定运行的本地提交保留独立提示和原请求身份，查询失败仍可重试。 |

[运行控制器](../../src/page/canvaspage/chat/museCanvasRun.ts)和[连接调度](../../src/page/canvaspage/chat/chatConnection.ts)只为事件订阅安排退避。单次续接等待响应头最多 30 秒，流建立后沿用原始活动看门狗。HTTP 403／404 直接核对历史。已知运行确认事件流响应后立即撤掉连接提示，正常答卡不显示重连提示。接通至少 60 秒后再断线，或活动连接明确离线时，重新计算重试次数。刷新与手动查询从历史开始，不带旧游标。

[历史协调器](../../src/page/canvaspage/chat/useChatRunRecovery.ts)不调用新建 Chat、卡片提交或生成重试接口。仅凭历史 `activeRun` 不认领待确认的提交。若事件回放明确返回匹配原请求的 `initial.request_id` 和当前 `run_id`，才归并临时气泡并执行首次受理。已经受理的回执不再添加引用素材。消息按 ID 归并，清单复用版本与正式节点日志，已删除的正式节点不因重放复活。媒体按画布与 Job 身份共用[查询和回写](runner.md)，审核按原轮合并。

[运行事件处理](../../src/page/canvaspage/chat/museCanvasRun.ts)按[首帧类型](../../src/api/museChatProtocol.ts)区分首次受理与已知运行续接。真实断网验证中首次为 `{"run_id":"<本轮>","request_id":"<原请求>"}`，续接为 `{"run_id":"<本轮>","request_id":""}`。示例中的尖括号代指实际身份。只有原会话、画布与连接仍有效的同轮续接才能跳过重复受理。重连预算和消息去重逻辑不变。

| SSE initial 字段 | 类型 | 必填条件及约束 |
| --- | --- | --- |
| run_id | string | 必填，无默认值，去空白后非空，续接须与原运行一致 |
| request_id | string 或 null，可缺省 | 首次认领必须提供匹配的非空原请求 ID。已受理的同轮续接允许空串，兼容缺失与 null，保留已有身份。无默认值。显式冲突拒绝归并。缺失与 null 仅经隔离样例验证 |

运行态字段见[会话连接状态](../engineering/state-stores.md#会话连接状态)，请求重试开关见[续接请求控制](../engineering/requests.md#续接请求控制)，查询规则见[记忆](memory.md)。

验证使用 `chatConnection.test.ts`、`useChatReconnect.test.tsx`、`useChatRunRecovery.test.tsx` 和 `useChatSend.acceptance.test.tsx`，覆盖重复联网、迟到帧、取消、卸载及混合素材／清单重放。隔离 Edge 挂载实际面板，模拟断流与历史回执，核对请求次数、手动重试和恢复输入。未调用真实生成服务。当前模板 GET 返回 HTTP 401，按[模板说明](canvas-config.md#画布节点结构核对依据)、[模板类型](../../src/api/canvasConfig.ts)和[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对六类模板的身份、布局、状态、连线、输入与结果容器，组壳单独读取。样例含旧 `inputs.skills`，本次不据此调整字段，未核对最新在线模板。

## 输入与历史恢复的有效入口

[useAiChatDialogController](../../src/page/canvaspage/chat/useAiChatDialogController.ts) 协调历史恢复、消息区、输入区和发送动作。组件继续使用原有返回字段，以下状态随当前对话框挂载和释放。

| 入口 | 职责 |
| --- | --- |
| [useChatDialogSession](../../src/page/canvaspage/chat/useChatDialogSession.ts) | 读取当前会话草稿和消息，按项目及画布核对活动连接。异步消息优先写入发起操作的会话，已销毁的运行态由 Store 忽略。 |
| [useChatRunControls](../../src/page/canvaspage/chat/useChatRunControls.ts) | 管理运行连接、历史恢复回调和停止操作。工具卡与发送共用同一组连接，保留[取消回执的作用范围](chat-cancellation.md)。 |
| [useChatComposerMaterials](../../src/page/canvaspage/chat/useChatComposerMaterials.ts) | 汇总素材和上传占位，先同步正文引用，再消费首页配置快照，随后运行模型匹配。 |
| [useChatPanelWidth 与 useChatPanelInteractions](../../src/page/canvaspage/chat/useChatPanelInteractions.ts) | 管理项目内的宽度、拖动与回焦。拖动和状态提交复用面板宽度及画布预留宽度的写入逻辑。 |

本轮沿用[节点模板核对依据](canvas-config.md#画布节点结构核对依据)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查素材引用涉及的结果结构。接口返回 401，未取得最新响应。会话内素材与消息使用现有适配结果，节点字段、消息协议与保存格式保持不变。

[AiChatDialog](../../src/page/canvaspage/chat/AiChatDialog.tsx) 负责会话、消息区与输入区协调。展开和紧凑输入复用同一份媒体条、文档条、上传入口及发送与停止按钮状态。清空入口在有文档时放在文档条末尾。按钮会额外检查工具卡是否正在提交，回车仍按会话发送条件判断。停止中的会话标识留在对话框内，旧回执只清除对应会话的等待状态。

[ChatDialogSurface](../../src/page/canvaspage/chat/ChatDialogSurface.tsx) 负责非模态抽屉、折叠外壳、拖宽热区和文件输入。两种模式共用控制器提供的文件输入引用。会话切换时，任务工作区和展开编辑器仍按会话标识重新挂载，消息详情开合记录保留在外层。

[useChatFileDrop](../../src/page/canvaspage/chat/useChatFileDrop.ts) 统一处理文件拖拽和嵌套深度。抽屉拦截文件事件，放下时按素材添加锁决定是否上传，普通文字及节点拖拽继续传播。[首页输入卡片](home-chat.md) 只在传入上传回调时接收文件，禁用时保留禁止拖放反馈。两处共用 [handleChatSubmitKey](../../src/page/canvaspage/chat/ChatComposer.tsx) 处理普通回车、长按、组合输入与修饰键。画布先检查候选菜单是否已消费事件。

本次在隔离的 Edge 中对照 1280px 和 390px 宽度下的折叠入口与展开面板，四组截图一致。另验证了文件拖入、普通拖拽放行、回车处理、消息详情开合、面板拖宽与重新进入项目。验证使用本地样例和模拟请求。

[用户消息素材](../../src/page/canvaspage/chat/chatUserMaterials.ts) 汇总与正文引用标签共用 `findUserMessageMaterial`，仅按节点 ID 匹配，缺少 ID 的条目在当前消息报错。审核图标继续读取[本轮审核回执](chat-asset-audit.md)。消息片段直接使用协议的 `MuseToolPart`，未使用的本地类型别名已移除。

首页、会话和节点提示词的素材与 Skill 标签共用 [inlineToken.ts](../../src/page/components/reference-editor/inlineToken.ts) 的选区保护和删除事务。按下移除按钮时保持编辑器选区，点击时读取最新位置并检查输入锁与编辑器状态。只删除当前标签，操作前后分别切分撤销历史并恢复焦点，不清除素材池或相邻正文。

展开态正文的 `/` 查询由 [useReferenceEditor.ts](../../src/page/components/reference-editor/useReferenceEditor.ts) 识别，Skill 选择和替换由 [chatSkillActions.ts](../../src/page/canvaspage/chat/chatSkillActions.ts) 处理。已移除没有调用方的旧文本框 Hook `useChatSkillSlash`。文本附件仍由 `attachedDocs.ts` 分类并保留原始字节数，移除无调用的大小格式化函数。

历史消息由 `chatJobs.ts` 逐条调用 `readMusePartJobs`，实时事件由 `museCanvasRun.ts` 调用同一函数。本次移除未接入的整页包装函数 `readMuseCanvasHistoryJobs`、未读写的 `reconnectTextParts` 和控制器中的闲置导入。实际恢复仍在 `useChatRunRecovery.ts` 中读取会话状态，事件缓冲、Job 归属和取消时序保持原样。

## 会话素材审核事件

后端通过 `media.asset_audit` 返回人脸审核结果。已发送素材和正文引用按原轮次、节点 ID、结果 ID 和资产 ID 显示审核图标。同一张图的关联 Job 全部明确成功才显示通过，有失败时显示不通过，处理中、未知或缺回执时不显示结论。

普通图片通过后，前端把画布原图结果的 `is_asset_registered` 写为 `true`。原图仍是当前选中结果时，同步更新节点顶层。其他审核状态均不改写任何标记。重连只补接回轮次，浏览历史不批量回写。消息原始素材、前端审核请求和生成任务流程保持不变。详见[会话图片通过后回写画布](chat-asset-audit.md#普通图片通过后回写画布)。

## 发送立即入列与取消收尾（2026-12-19）

通过现有同步检查后，`useChatSend.ts` 在异步保存前生成 requestId、固定正文与素材／Skill／模型／清单选择，立即插入用户气泡并清空已发送输入。此时列表末尾就显示[发送中…](#助手思考提示)。HTTP 200 只清理旧错误并建立不占高度的助手占位。匹配本轮 requestId 的 initial 绑定真实 runId，素材仍在原受理边界落图。此时同一行的文案切换为“正在思考…”。

正文 `draft` 清为 `''`，本次 `museMentions/manualReferences/selectedEntities/attachedDocs/selectedSkills` 清为空数组；模型、模式和参数选择保持原值。请求和用户气泡使用清空前的快照，已有节点仍按原保存规则读取内容。申请提交锁期间输入发生变化时保留新草稿；选区未变化时只取消本次引用节点的选中，不删除节点。initial、done、发送失败和取消均不再清理或回填输入。同步门禁阻止发送时不入列、不清空。首页受理与交接不受此次调整影响。

本次即时清空验证：发送及取消相关 13 文件／185 项单测、2 文件／3 项隔离 Edge 用例通过，真实编辑器在 HTTP pending 时为空，原请求 prompt 与素材快照完整。类型检查及当前节点模板 401 的限制见[核查记录](../../.cursor/docs/project-audit.md#2026-12-19-ai-对话发送即清空输入)。

`onUserMessageQueued` 仅通知一次主动跟随。`useChatMessageAutoScroll.ts` 在已有视口保持即时触底，首条消息视口尚未挂载时等待布局完成；initial 重放不再次强制滚动。原折叠占位、阅读位置、Portal、历史前插与输入区联动保留。

明确拒绝保留用户气泡和“发送失败”。[本地提交提示](../../src/page/canvaspage/chat/ChatUnconfirmedSubmission.tsx) 单独展示发送结果待确认或取消结果未确认，可展开查看原始正文、技能与附件名称。只处理 `message.id === submission.requestId` 且状态为 `uncertain` 或 `cancel-unknown` 的本地用户消息。正式消息保持原样，不能按正文或时间猜测归属。匹配的 initial 仍按原流程归并。已受理但本地同步失败继续显示“消息已发送，本地同步失败”。

[发送按钮](../../src/page/canvaspage/chat/ChatSendButton.tsx) 供展开与收起模式复用。浏览器标记为连续点击的第二击及后续点击（`event.detail > 1`）不再触发动作。键盘激活和独立单击立即响应，不设置固定禁用时长。

取消反馈只存在当前页面内存，不写入浏览器存储，旧 cancellation／run-cancellations 值不再读取。点击先进入“取消中”：准备期间取消只结束本轮等待；已发出但未取得 runId 时提示“取消结果未确认”，关闭本地连接并核对会话。核对前允许编辑但禁止发送，查询失败可重试，不自动取消活动运行。已有 runId 时调用 abort，业务成功显示“取消成功”，失败只读核对接口。activeRun 为空则解锁；原任务继续时显示“取消失败，任务继续执行中”，同时恢复 events、Job、卡片及正常停止按钮，done 后移除该提示。任务状态不由提示文字推导，其他任务不受影响。详细字段与回归入口见[聊天停止与取消回执](chat-cancellation.md)。发送提示仍由 `ChatSubmissionNotice.tsx` 展示，等待封装在 `chatSubmissionState.ts`，无新增全局 Store。

取消期间及取消后，`ChatBubble` 继续展示接口已返回的正文、思考／工具摘要、媒体状态和卡片，不再筛掉进行中、失败或已取消的片段；状态保持接口原值。前端补充的取消文案仅追加在原轮最后一条消息下方，多段回复只显示一次，其他轮的内容和顺序不变。折叠展开、卡片动作门禁及停止后迟到回执隔离保持原规则。

取消成功后，本轮加载图标停止旋转，状态文字停止[扫光](#进行中状态文字扫光)并恢复原色，接口状态文案不改，底部保留“取消成功”。其他任务继续按原状态展示。`loadingPaused` 仅为可选组件展示参数，默认 false，从本轮成功回执派生，不保存、不改写 parts。生成清单、Todo 悬浮胶囊及其步骤 Portal 也应用同一动画暂停范围；取消中、失败或接口确认继续执行的运行不当作取消成功。取消提示区已删除“重试取消”按钮，失败恢复后继续使用正常停止按钮；详细边界见[取消说明](chat-cancellation.md)。

### 本地消息 submission 字段

`ChatMessage.submission` 为可选对象，只存在当前窗口内存，默认省略；不属于 HTTP、服务端历史、parts、持久化 pending.payload 或画布节点。准备记录随会话离开释放。已发送的恢复证据仍使用原有 pendingSubmission／activeRun。已发送但未获得 runId 的请求保留 pendingSubmission。取消意图与回执不持久化，查询只确认会话当前是否可发送。

| 字段 | 类型与必填条件 | 含义、默认值与约束 |
| --- | --- | --- |
| `submission.requestId` | string；对象存在时必填 | 本次发送生成的 UUID，与 Chat 请求身份相同，无额外默认值 |
| `submission.status` | string，对象存在时必填 | `sending/cancelling/cancelled/failed/uncertain/cancel-unknown/sync-failed`。新发送显式设为 sending，受理后清除。已发出但停止时尚无运行身份用 cancel-unknown，断流后受理不明用 uncertain，查询成功不直接移除这两类标记。 |
| `submission.error` | string；可选 | 本次发送错误，缺省省略；准备取消不写错误，后台取消原因属于独立取消记录 |

浏览器运行态示例（省略其他消息字段）：

```json
{"id":"00000000-0000-4000-8000-000000000001","role":"user","content":"生成视频","submission":{"requestId":"00000000-0000-4000-8000-000000000001","status":"sending"}}
```

消息取消回执优先于 submission 提示，取消中或取消成功时不再显示本地“发送中…”或“正在思考…”。问答卡逐题作答或[跳过](#问询卡逐题跳过)后整卡提交，也可以按[卡片动作取消问询](#待回答问答卡的取消按钮)。素材节点结构、原有审核展示与受理后落图规则不变。

## AI 输入框默认与激活配色

展开态 AI 输入框 `ChatComposer.tsx` 按用户截图取色：默认背景 `#F7F9FC`、外圈细线 `#E4E8EE`；可编辑且内部获得焦点时背景 `#FFFFFF`、外圈细线 `#FF4F8E`，失焦恢复默认。沿用 `PanelCard` 的 1px ring，不增加实际边框占位，尺寸、圆角和内边距不变。正文禁用时不添加聚焦色，附件区域、工具栏按钮及拖入提示继续使用原规则。

首页共用组件的内部背景及 ring 仍由 `homeChatComposer.less` 覆盖为透明和无阴影，首页外框原有浅紫焦点样式不变；紧凑入口与节点输入框未调整。本次只修改已有展示类，无新增状态或独立界面职责，无需拆分组件。

验证：类型检查通过；隔离 Edge 挂载真实 `ChatComposer`，验证默认／聚焦／失焦／禁用配色、工具栏焦点、文字输入及聚焦前后尺寸不变，并回归首页透明内层与浅紫外框、系统深色偏好下仍使用浅色。初次检查发现默认 ring 类与模板插值紧邻时未生成颜色规则，补充分隔空格后重新验证四种状态通过；截图位于 `artifacts/ai-composer-color/`。未运行真实会话发送或后端联调。

## 引用区素材背景统一

输入引用区的 `ChatReferenceChip` 普通素材卡改用与 Entity 相同的 `#F7F5FF` 背景；缩略图容器同步底色，避免无缩略图的文本、视频、音频等图标仍覆盖灰底。首页、AI 会话复用此分支，节点上游引用卡同步调整。只改变背景颜色，38px 尺寸、边框、图标、编号、审核与移除行为保持原样；正文内联胶囊和历史叠放 `thumbnailOnly` 方卡不受影响。Entity 的缩略图占位底仍为 `#EEE9FC`，下文“普通素材不调整”为此次同步前的记录。

验证：类型检查与差异空白检查通过。隔离 Edge 验证首页、AI 会话及节点引用组件的 Entity／图片／视频／文本／音频卡片背景、hover 保持同色与 38px 尺寸，确认移除和断线回调及历史叠放 2px 边框、正文标签保留；未联调真实接口，节点模板核对限制见[节点说明](node-actions.md#引用区素材背景统一)。

## 历史消息引用卡片叠放（2026-12-18）

`ChatUserMessageContent` 在用户消息气泡内、正文上方靠左渲染独立 `ChatHistoryReferenceStack`。已发送消息与加载的历史共用此展示；图片、视频、Entity、文本和音频保持原顺序混排，不修改引用读取、发送、保存或审核数据。仅有素材、没有正文的消息也保留气泡及卡片。首页、AI 输入框及节点待发送引用条不接入叠放，正文的 Entity／素材／Skill 胶囊保持原实现。

每张卡片固定 38×38px，圆角、普通状态白色 2px 边框；内部缩略图为 34×34px，Entity 同样填满扣除边框后的空间，不沿用待发送横卡的 36px 图片尺寸。图片／视频使用已有缩略图，Entity 只显示头像，名称仍可由正文原有引用标签展示，不额外创建正文引用。文本／音频或缺封面的素材复用配置类型图标，明确使用正常前景色，避免继承气泡白字后不可辨认。`ChatReferenceChip` 的可选展示参数 `thumbnailOnly`（boolean，默认 false）仅历史叠放传 true。消息素材现在按[审核回执](chat-asset-audit.md)显示通过／不通过角标，未确认不显示结论，审核失败不改变边框；不添加名称、内容预览或悬停展开，不新增点击行为。

第一张完整展示并位于最上层，后续卡片向右错开。默认错开 14px，CSS Grid 按容器空间缩小到最小 6px，卡片本身不缩小、不换行。总宽度下限为 `38 + 6 × (数量 - 1)`；超过可用宽度时，显示“共 N 项”，剩余区域横向滚动并可键盘聚焦。ResizeObserver 仅测量外层宽度以决定计数提示，卸载时断开；缩放窗口、改变数量后自动恢复合适间距。删去 `aiChatPanel.less` 中旧素材条宽度及间距覆盖，避免与新布局冲突。

2px 白边补充验证：隔离 Edge 确认五种类型卡片均为 38×38px、白色 2px 边框，图片／视频／Entity 内图均为 34×34px；默认与收紧间距、超量滚动及待发送卡片原 1px 边框保持不变。差异空白检查通过；本轮仅局部样式调整，未重复单测、类型检查或构建。

该展示有独立的响应式职责，抽为专用组件，父级继续负责正文范围渲染；没有拆动输入区、审核或素材适配。现有模板请求返回 HTTP 000，未取得当前在线响应；仅沿用 `src/api/canvasConfig.ts` 与既有 `fixtures/node-templates.http.json` 的读取边界，本次不变更节点结构或类型。

验证：`chatUserMaterials.test.tsx` 的 9 项测试通过，覆盖原素材读取／顺序／去重、正文 range、审核标记、气泡内放置及仅素材消息；类型检查通过。隔离 Edge 挂载真实 `ChatBubble`，1／5／15／60 张混合卡片均保持 38px，测得默认错开 14px、窄容器约 9.56px、超量最小 6px；横向滚动、数量提示、容器变宽恢复间距、390px 无页面横向溢出及待发送 Entity 原样均通过。截图为 `artifacts/history-reference-stack/desktop.png`、`mobile.png`；未联调真实业务接口或运行完整构建。旧文档中的“气泡上方卡片”与历史 Entity 横卡外观以本节为准。测试文件沿用仓库既有 Git 忽略规则。

## 待发送 Entity 卡片淡紫配色（2026-12-18）

素材条 `ReferenceMediaStrip` 有两条 Entity 渲染路径：传入 `auditByUrl` 时使用 `ChatEntityChip`，未传入时使用 `ChatReferenceChip`（首页当前走此路径）。两者及节点 `UpstreamReferenceCard` 均采用背景 `#F7F5FF`、边框 `#E9E3FA`、缩略图占位底 `#EEE9FC`。当前范围扩展到所有引用区，包括历史消息上方的只读卡片；删除仅区分待发送的 `tintEntityCard` 展示参数，颜色不再取决于移除回调或锁定状态。原失败红框规则保留。

卡片仍高 38px，Entity 缩略图从 32px 调为 36px，去掉左侧 2px 内边距；图片贴合 1px 边框内缘，顶部、底部不再留出额外空白。名称间距、名称颜色、Entity 文案、审核详情与单项移除保持原样。正文内联胶囊及普通素材卡片不调整；复用既有组件职责，没有新增业务区域或节点字段。节点说明见[Entity 引用卡片统一](node-actions.md#entity-引用卡片统一2026-12-18)。

全引用区补充验证：隔离 Edge 挂载真实 `ReferenceMediaStrip` 和 `UpstreamReferenceCard`，首页、AI 会话、历史、锁定、节点五条路径均验证淡紫背景／浅紫边框、38px 卡片高度、36px 缩略图及左／上／下距外框仅 1px；hover 保持同色，移除和断线回调、只读／锁定按钮规则、普通素材底色均通过，无页面异常。类型检查和差异空白检查通过，截图为 `artifacts/entity-chip-color/unified-references.png`。本轮未联调真实审核服务或运行生产构建；下文“历史保持原色”为范围扩展前的验证记录。

验证：独立 Edge 挂载真实卡片，核对背景、边框、hover 保持同色、38px 高度与名称颜色，以及点击审核详情、Escape 关闭和移除回调，均通过；截图为 `artifacts/entity-chip-color/default.png`。差异空白检查通过。本次纯配色未重复类型检查、单元测试或生产构建，未连接真实审核服务。

首页分支补充验证：此前仅验证 `ChatEntityChip`，漏掉首页未传审核数据的路径，导致首页仍灰底。本次补齐通用卡片分支后，28 项引用及历史测试、类型检查通过；浏览器使用与首页一致的 `ReferenceMediaStrip card` 参数验证淡紫背景、38px 高度、正常／锁定状态和移除回调，检查历史只读卡片仍为原色。截图为 `artifacts/entity-chip-color/home-branch.png`，未进行真实审核服务联调或生产构建。

## 当前三卡协议（2026-12-17）

当前事件和卡片动作定义见 [Muse Chat 三卡协议](../../src/api/museChatProtocol.ts)。采用独立 card.ask_user / card.todo_list / card.generation_checklist、snake_case SSE 和六字段 resume；失败只定位画布原节点重试。下文旧 segment/content/tool/message/media_result、嵌套 ask/todo、modelSelection、expiresAt 与工具详情样式的内容是历史记录，已由本次协议和组件替代。素材、输入编辑器及 Skill 入口的未涉及约定继续有效。
问询卡支持行内“其他”、紫色整行选中、进度点与返回箭头。选项标题与推荐标记旁同排显示灰色 value，超宽省略，仍提交完整原值。用户可[逐题跳过并在末题统一提交](#问询卡逐题跳过)，也可[取消整张问询卡](#待回答问答卡的取消按钮)。[继续发送或取消后的问询记录](#继续发送或取消后的问询记录)保留在原消息中。

AI 抽屉输入框已有 Skill 时，下方 Skill 按钮图标使用 `#7B5BFF`，hover 和展开面板后保持紫色，移除后恢复原色；仅由当前会话 `selectedSkills` 控制图标颜色，其他交互不变，见[工具栏 Skill 选中颜色](skills.md#工具栏-skill-选中颜色2026-12-17)。

展开聊天时，[ChatTaskWorkspace](../../src/page/canvaspage/chat/ChatTaskWorkspace.tsx) 在输入区上方从上到下排列[当前步骤条](#会话步骤条与任务卡取消)和[最后一次有效发言之后的最新待确认生成卡](#继续发送后的生成任务卡片)。生成卡在悬浮区和消息正文中都使用 1px 的 `#e1e4ef` 外边框。悬浮时保留圆角、阴影、任务行和操作区的分隔线。

清单可能先于本轮 SSE 的 `done` 到达。会话仍忙且尚未提交动作时，[操作区](../../src/page/canvaspage/chat/GenerationChecklistFooter.tsx) 的“取消”和“确认生成”按钮同时禁用并显示加载图标，已选数量右侧提示“正在准备任务，请稍候…”。画布未保存提醒仍保留，窄屏可换行。会话解锁后提示和加载图标一起消失。仅因未勾选或超过 100 项而禁用确认按钮时，不显示加载状态。

点击确认或取消后，生成卡留在悬浮区并锁定，只有点击的按钮显示加载图标。收到 `accepted:true` 时，操作区在清单回到原消息的同一帧移除两个按钮和分隔线。等待原轮更新时仍显示已选数量和受理提示，无需等待 SSE 的 `done`。拒绝时留在悬浮区，可重新操作。已受理后的本地保存或续接失败不重开动作，最终状态仍以服务端为准。

`scripts/chat-task-dock.browser.test.ts` 在隔离浏览器中延迟发送 `done`，检查两个按钮的加载与解锁、窄屏布局、零选中和点击后的独立加载状态。此次仅调整聊天操作区，沿用[画布模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)构造测试环境，未改节点结构或落图逻辑。模板接口本次返回 HTTP 401，未核对在线响应。

[生成清单](../../src/page/canvaspage/chat/GenerationChecklistCard.tsx) 在移出悬浮区前记录位置。确认或取消已受理、用户直接发送新消息时，释放占位并量取原消息位置。终点在上方时用 200ms 平移归位，不缩放文字。历史加载、切换清单和系统启用减少动态效果时直接定位。长清单内部滚动并保留底部操作，消息末尾按实际悬浮高度留白，主动上翻后新消息不抢回底部。

问询续接后的首次实时生成清单，按后端正式节点身份与参数落位所有项，包括未勾选项；连接恢复不再将新卡一律当成历史。历史快照及已见卡片继续保护用户删除的节点，初始画布或配置晚到时按待落位日志补建，只有本次访问收到的实时项参与[新增节点聚焦](canvas-node-placement.md#新增范围和操作时机)。

生成清单的图片项通过 `media_inputs[].id` 引用画布视频时，[清单落图](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)按来源节点的实际 `kind` 建立[视频到新图片的自动连线](canvas.md#视频抽帧的自动连线)。首次创建、延迟恢复和确认时补齐首次落位适用同一规则。来源缺失、重复引用或成环仍会阻止落图。

删除待确认清单的节点时，[清单状态](../../src/page/canvaspage/chat/chatChecklistState.ts)保留原始选择供核对，立即从有效勾选和提交范围排除该项。已读快照仍含节点时标记“删除待保存”，删除确认后显示“已删除”，禁用勾选和定位，保留原描述。全部删除时确认禁用，仍可取消。冷启动时缺少落位证据的缺项提示核对，历史重放不自动创建。画布加载期间不判定删除。已受理或独立执行的项保持禁用。

首次清单在本地展示后，[观察逻辑](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)不能仅凭历史快照或本地落位记录认定节点已删除。首次整批保存失败后，刷新时若既没有对应节点也没有删除证据，[清单行](../../src/page/canvaspage/chat/GenerationChecklistItem.tsx)提示“无法确认节点保存状态，请核对画布和访问权限”，禁用定位和勾选，不计入已删除总数，不补建旧 ID。当前页收到保存拒绝时，按[画布保存规则](flows.md#并发删除与资源不可用)处理。无法确定具体拒绝节点时提示复制未保存内容，暂不自动恢复。

**已知限制**　全删时可在原卡点取消。若直接发送下一条消息，旧卡按后续发言规则失效，操作区隐藏。真实复测中历史仍返回 `awaiting` 和 `cancel`、`submit`，再请求创建独立商品清单时未获得新卡。见[验收说明](../engineering/chat-canvas-acceptance.md)的 X04-11。当前没有自动取消或重新使用旧动作。

[清单落图](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)只为首次落位的待处理项补齐节点与必要连线，确认时同时检查原任务依赖和实际保存的引用。浏览器 `checklist-nodes` 日志按项目、画布、节点 ID 隔离。新增的 `restored?: boolean` 仅在确认阶段补位后写入 true，缺省不视为补位，示例为 `{"restored":true}`（条目局部）。[指纹](../../src/page/canvaspage/chat/checklistFingerprint.ts)供[保存拒绝核对](flows.md#显式保存与自动保存)保护后续编辑。该字段不进入请求或画布节点。

[确认入口](../../src/page/canvaspage/chat/useChatAskSubmission.ts)在会话锁内核对卡片、版本和完整勾选集合。有未保存编辑时等待[静默保存队列](flows.md#显式保存与自动保存)完成。等待结束后重新读取当前会话、画布、卡片、勾选和独立发送状态。即使重试时本地已有节点，也要用 `assertChecklistSaved` 对照当前画布的已确认快照，检查选中项的正式任务身份、类型、版本、已有 Job 以及素材和入线来源的版本。全部通过才调用原 `resume`，不改变请求字段。切换画布、写入失败、回读缺项或版本不一致时停止本次提交，不登记已受理回执，不自动再次发送。用户核对后可重新确认。

本地回归由 `useChatAskSubmission.test.tsx` 配合真实画布 Store、保存订阅及队列覆盖延迟写入、失败后手动重试、回读缺项、版本变化、已有任务、切换和改选。网络与保存服务使用测试替身。模板依据见[单节点生成与临时占位](runner.md#单节点生成与临时占位)。

生成任务卡待确认时展示勾选、模型参数和提示词，提交期间保留已发送的选择。确认后在任务名称前显示 16px 小图标，名称、模型参数和[逐项进度](#生成任务逐项进度)左对齐，悬停与选中保持紫色。历史卡片自动撑高，悬浮卡片按可用高度限制任务列表并保留底部操作。重试仍在画布原节点操作。

[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 中的 `ChatMediaStatus` 为非清单媒体任务显示 15px 状态图标，图文间距为 6px。`submitted` 和 `in_progress` 在“生成任务处理中”前显示加载图标，系统开启减少动态效果时静止。`succeeded` 显示圆圈对勾和“生成完成”，`failed` 显示警告图标及服务端错误原文，未提供时显示“生成失败”。`cancelled` 显示禁止图标和“已取消”。该行不读取结果地址，也不提供“查看结果”链接。清单媒体仍由清单展示；整轮停止时保留已返回的媒体状态，并在本轮末尾追加统一取消提示。

### 本轮末尾的生成提示

图片、视频、音频的生成提示跟在本轮最后一段助手内容下面，随消息一起滚动。后续正文、思考摘要或卡片到达时，提示仍在下方。同类且显示状态相同的任务合并成一行，各行按首次出现的顺序排列。只有一项时不显示数量，多项时在标题后加全角括号和数量。例如三次视频生成调用显示“正在生成视频…（3）”。其中两次完成后，分别显示“生成视频完成（2）”和“正在生成视频…”。发送下一条消息后，旧提示留在原轮。[整轮取消回执](chat-cancellation.md) 仍追加在这些提示之后。

[ChatMessageList](../../src/page/canvaspage/chat/ChatMessageList.tsx) 在实时回复、重连和查看历史时统一调用 [groupChatGenerationHints](../../src/page/canvaspage/chat/chatGenerationHints.ts)。只在相同 `runId` 的连续助手消息之间归拢，用户发言、轮次切换或缺少轮次标识时不向后传递。同一调用或任务重复出现时只计一次，保留首次位置，读取靠后的片段。[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 使用每组首个片段的 `message_id` 和 `part_index` 作为渲染键。原消息、接口顺序、历史记录和任务查询不变。

- 生成工具按 `generate_image`、`generate_video` 和 `generate_audio` 分别统计不同的 `tool_call_id`。一次调用批量产出多个文件仍计一次。[ChatActivity](../../src/page/canvaspage/chat/ChatActivity.tsx) 按组内首个工具的 `display_name` 和状态显示标题与动效。`generate_audio` 可经[公开工具事件解析](../../src/api/chatStreamProtocol.ts)进入列表，未新增[协议枚举](../../src/api/museChatProtocol.ts)。
- 非清单 `media` 按 `job_id` 去重，按 `kind` 区分 `image`、`video`、`audio`。`submitted` 和 `in_progress` 共用“生成任务处理中”，失败时只合并错误原文相同的提示。工具调用和媒体任务各自计数，互不相加。清单进度仍归清单，文本生成、编辑和其他活动保持原位。

浏览器在每次消息更新时派生提示组。例如 `{ part, count: 3 }` 将显示后缀 `（3）`。以下数据仅用于当前渲染，不写入接口或历史记录。

| 字段 | 类型与约束 | 用途 |
| --- | --- | --- |
| `GenerationHint.part` | 必填，`MuseToolPart` 或 `MuseMediaPart`，无默认值 | 组内首个原始片段，字段见[聊天协议](../../src/api/museChatProtocol.ts) |
| `GenerationHint.count` | 必填，正整数，从 1 开始计数 | 本组不同调用或任务数，状态变化后重新统计 |
| `countLabel` | 可选字符串，单项时为 `undefined` | 多项时由气泡传给工具或媒体标题，随标题一起扫光 |

本地用例 `chatGenerationHints.test.tsx` 覆盖跨消息合并、同一身份去重、部分完成后数量递减、不同错误原文、快照重放和换轮。`scripts/chat-message-spacing.browser.test.ts` 在 720px、360px 下检查两次图片、三次视频和一次音频调用的合并文案、轮末位置与问询间距。`scripts/chat-activity-shimmer.browser.test.ts` 核对轮末媒体提示的扫光和整轮取消后的静止状态。三份测试按仓库规则由 Git 忽略。

### 画布独立发送与任务卡上推

图片或视频清单落到画布后，仅编辑节点不会改变勾选。点击节点发送时，[任务卡](../../src/page/canvaspage/chat/GenerationChecklistCard.tsx)立即取消对应项的勾选并禁用该项，已选数量和确认按钮同步排除发送中的任务。例如原本勾选三项，发送其中一项后立即显示“确认生成 2 项”。底部确认和取消按钮仍暂时锁定。若受理前明确失败，该项恢复发送前的勾选状态，等待期间对其他项的勾选修改保留。

以三项清单为例，第二项先获得 Job ID 后，第二行原位移除勾选框，显示[逐项进度](#生成任务逐项进度)。第一、第三项仍能勾选，标题显示“2 项待确认”，底部只统计这两项。确认按原流程提交剩余勾选项，取消沿用原清单动作和空 `data`，由服务端排除独立发送项。[提交前](../../src/page/canvaspage/chat/useChatAskSubmission.ts)持锁复核，防止迟到操作重复提交。卡片名称、模型、参数等仍随后端消息更新。

最后一项取得 Job ID 时，[悬浮区](../../src/page/canvaspage/chat/ChatTaskWorkspace.tsx)立即释放清单占位，卡片回到原助手消息，移除操作区并继续更新结果。无需等待生成完成或后端刷新卡片，不发送额外的确认、取消或查询请求。手动取消全部勾选不会上推。全部已发送的卡片不显示“未确认”，不再触发抽屉自动展开，也不再用作后续文字修订来源。

[清单状态](../../src/page/canvaspage/chat/chatChecklistState.ts)按正式节点 ID 和媒体类型匹配画布任务。[节点观察](../../src/page/canvaspage/chat/chatChecklistCanvas.ts)在原账号、项目和画布作用域的 `checklist-nodes` 浏览器日志中记录首次受理身份，按清单 ID 和版本读取。示例摘录为 `{"nodes":{"node-1":{"checklistId":"list-1","version":1,"executed":true,"independentJobId":"job-1"}}}`。该字段不进入[聊天接口](../../src/api/museChatProtocol.ts)、画布节点或保存包。

| 浏览器日志字段 | 类型及必填条件 | 含义和约束 |
| --- | --- | --- |
| `nodes[nodeId].independentJobId` | 可选 `string`，无默认值 | 首次观察到对应待确认清单节点已执行时记录真实 Job ID。重试换绑不覆盖，删除节点或确认、取消剩余项后仍可识别原任务。进度和结果不写入此字段。 |

本次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态响应。按[模板说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对图片、视频的任务类型、来源、分组、布局、状态、连接、输入及结果容器。使用现有投影读取任务身份和结果，未修改模板、落图或保存协议。

验证使用 `chatChecklistCanvas.test.ts` 的视频清单及 `scripts/chat-task-dock.browser.test.ts` 的图片清单。隔离 Edge 按第二、第一、第三项顺序模拟受理，检查行顺序、手动清空勾选、最后一项受理后归位、归位后进度更新和未发起额外清单动作。单测同时覆盖提交锁释放、剩余项确认与取消、重开、重试和后续卡片更新。未发起真实生成。

### 继续发送后的生成任务卡片

待确认生成卡悬浮时，输入或编辑草稿不移动卡片。用户直接发送“改成5张图片”后，新气泡一入列，原来的 3 项清单就回到原助手消息，排在新气泡之前。卡片右上角显示灰色“未确认”，保留任务名称、模型参数、提示词和画布定位，移除勾选框、操作区和准备提示。定位历史任务不会重新选择文字修订来源。新回复只含文字时旧卡留在原处，返回新清单时仅最新待确认清单悬浮。

- [发送逻辑](../../src/page/canvaspage/chat/useChatSend.ts)继续在入列前读取清单来源及勾选快照。上推不提交确认或取消，不调用旧清单的 `/resume`，不改写卡片、清单选择或画布节点。已受理的动作、真实任务结果及服务端确认或取消状态沿用原展示。
- [悬浮区](../../src/page/canvaspage/chat/chatTaskDock.ts)、[消息列表](../../src/page/canvaspage/chat/ChatMessageList.tsx)和[抽屉控制器](../../src/page/canvaspage/chat/useAiChatDialogController.ts)复用 [`lastAskBoundary`](../../src/page/canvaspage/chat/askUserPrompt.ts) 判断最后一条有效用户消息。刷新、重新进入会话或加载历史时按同一顺序判断，旧卡不会再次悬浮或触发抽屉展开。步骤条仍可跨消息展示。
- 受理前明确发送失败或取消准备时，仍有效的原卡恢复悬浮及原勾选。受理结果未知、已受理后同步失败或停止运行时不恢复旧卡。[动作提交](../../src/page/canvaspage/chat/useChatAskSubmission.ts)持锁后复核消息顺序，在补回节点和请求前拦截旧清单的确认或取消。

本地验证使用 `chatTaskDock.test.ts`、`GenerationChecklistCard.test.tsx`、`useChatSend.lifecycle.test.tsx`、`useChatAskSubmission.test.tsx` 和 `useAiChatDialogController.layout.test.tsx`，覆盖清单版本、已受理与终态、发送快照、失败恢复、迟到操作和抽屉自动展开。隔离 Edge 的 `scripts/chat-task-dock.browser.test.ts` 在 760px 和 390px 下检查有无步骤条时的归位、只读内容、节点定位、刷新和后续新卡。测试使用模拟请求，未发起真实生成。节点模板 GET 返回 HTTP 401，按[模板说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对图片及视频节点的引用边界，未核对登录态最新响应。本次不调整节点字段、落图或保存。

### 生成确认卡的模型图标

[生成清单](../../src/page/canvaspage/chat/GenerationChecklistCard.tsx)用每项的 `item.model.id` 匹配已加载的[模型目录](models.md#画布模型目录接口)中的 `data.models[].id`。图标和参数共用这次匹配，清单不额外请求目录。[图片和视频候选行](../../src/page/canvaspage/chat/GenerationChecklistItem.tsx)在 `item.model.name` 前显示 14px 的模型图标，视频模式隐藏参数时仍显示图标。候选行将图片及缺图方块的透明轮廓绘为文字的 `currentColor`，使图标与相邻模型名称同色；图标资源仍取目录原地址，模型选择器继续展示原图颜色。任务类型、节点缺失提示和确认后的结果行保持原样。

清单与模型选择器共用 [ModelIcon](../../src/page/canvaspage/chat/ModelIcon.tsx)。目录尚未加载、模型未匹配、图标地址缺失或图片加载失败时显示方块，目录返回新地址后重新加载。图标只用于展示，不写入节点、生成请求或保存数据。

本次匿名 GET `models` 与 `node-templates` 均返回 HTTP 401。核对依据为[目录快照与字段表](models.md#画布模型目录接口)、[模板类型](../../src/api/canvasConfig.ts)和[图片、视频模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)。清单读取的是[聊天任务项](../../src/api/museChatProtocol.ts)的模型 ID，不依赖模板提供图标。

本地 `GenerationChecklistCard.test.tsx` 覆盖同名模型、目录晚到、缺图、加载失败与换地址恢复。`generationChecklistPresentation.test.ts` 使用两项视频任务和仓库模板核对参数与回执。隔离 Edge 使用模拟目录与 SVG，在 720px 和 320px 视口均测得图片、视频图标为 14×14px，无横向溢出。模拟单个资源返回 403 后仅该项显示方块，更换地址后恢复。未验证在线图标资源权限。

### 生成清单确认前后的模式名称

[待确认候选行](../../src/page/canvaspage/chat/GenerationChecklistItem.tsx)在模型图标后展示「模型名称 · 模式名称」，例如「Seedance 2.6 · 全能参考」。参数图标、参数和音频图标仍排在其后。未执行的只读清单复用同一行。

[结果行](../../src/page/canvaspage/chat/GenerationChecklistResultItem.tsx)按「模型名称 · 模式名称 · 参数」展示，例如「Seedance 2.6 · 全能参考 · 1080p · 1:1 · 5s」。[展示计算](../../src/page/canvaspage/chat/generationChecklistPresentation.ts)使用每个[清单项](../../src/api/museChatProtocol.ts)的可选字符串 `capability`，在该项模型的[目录](models.md#画布模型目录接口)中查找 `capabilities[capability]`。仅当 `show_in_chat === true` 时读取其 `name`。模式未返回、目录未匹配或模式不可见时省略名称和对应分隔符。目录加载后自动更新，不使用输入框或画布节点的当前选择补齐历史任务。

两种行共用同一份模式和参数摘要，没有新增请求或修改节点、生成及保存协议。匿名读取模型目录和节点模板均返回 HTTP 401，未核对在线响应。本地 `GenerationChecklistCard.test.tsx` 和 `generationChecklistPresentation.test.ts` 使用模拟目录验证确认前后的名称顺序、目录晚到、模式缺失、未匹配和隐藏情况。

### 生成任务逐项进度

图片和视频共用[清单结果行](../../src/page/canvaspage/chat/GenerationChecklistResultItem.tsx)。[展示计算](../../src/page/canvaspage/chat/generationChecklistPresentation.ts)按正式节点 ID 和媒体类型读取当前画布，独立生成、重新生成、刷新和只读历史卡都遵循同一规则。原始勾选、首次独立受理日志和聊天消息保持不变，展示变化不会重新提交任务。

- 节点成功时，正式图与运行态的任务绑定不能冲突，且 `content.selected_result_id` 必须在双方结果列表中都匹配同类型结果，才显示“已放到画布”。已恢复的有效结果无需聊天回执或内存查询记录。仅有成功回执、尚无可用画布状态时显示“已生成”。
- 排队显示“已受理，等待生成”，运行中显示“生成中”。按当前项目、画布和节点最新 Job 订阅[查询进度](runner.md#生成清单的查询进度)，有百分比时显示进度条，0% 有效。画布仍生成时，100% 或聊天先到的成功消息都不能提前结束进度。重试换绑后不沿用旧进度、旧错误或旧结果。
- [终态订阅](../../src/storeHooks/useChecklistTerminalJobs.ts)用同一 Job 的查询终态补全排队和生成中状态。失败展示当前失败原因，取消显示“已取消”，网络查询异常不计作生成失败。无画布执行状态时，按清单、版本、任务项、节点和尝试匹配聊天回执。已确认清单中没有回执的空白节点按勾选显示“等待受理”或“未选择”。节点被删除时保留“画布中未找到该节点”提示。
- [生成清单](../../src/page/canvaspage/chat/GenerationChecklistCard.tsx)按行汇总标题、加载效果和成功数。结果卡统计确认项和实际执行项，同一行重试只计一次。两项中只勾选首项，首项正在生成、第二项单独生成成功时显示“成功 1 / 2 项”。待确认操作区仍只处理剩余项，历史卡不恢复操作。

以下是浏览器派生值 `ChecklistItemResult` 的示例，字段不进入接口或保存包。当前画布重试成功后可得到 `{ "status": "succeeded", "jobId": "retry-1", "text": "已放到画布", "placed": true }`。

| 字段 | 类型与约束 | 来源与用途 |
| --- | --- | --- |
| `status` | 可选，取[媒体或清单输出状态](../../src/api/museChatProtocol.ts)，无默认值 | 当前节点的排队、生成、成功、失败、取消依次映射到 `submitted`、`in_progress`、`succeeded`、`failed`、`cancelled`。聊天受理未知为 `unknown` |
| `jobId` | 可选 `string`，无默认值 | 有画布状态时取当前绑定，刷新后可从正式图 `status.job_id` 读取。无画布状态时取对应聊天回执或独立发送日志 |
| `placed` | 必填 `boolean` | 仅核对到当前节点成功且结果有效时为 `true`，其余为 `false` |
| `text` | 必填 `string` | 按状态和勾选派生，无提示时为空字符串 |
| `previewUrl` | 可选 `string`，无默认值 | 只取同一成功任务的媒体缩略图，图片可用原图。结果行仍显示类型图标 |

本次节点模板 GET 返回 HTTP 401，未取得当前登录态响应。按[模板说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)与[现有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对图片和视频的任务类型、来源、分组、布局、状态、连接、输入和结果容器。验证使用正式图投影及模拟生成结果，不改节点或保存结构。

- `scripts/chat-task-dock.browser.test.ts` 在 760、390 和 320px 视口检查步骤条位于生成卡上方、悬浮卡的外边框和操作区分隔线，并在展开步骤浮层后核对其外边框。脚本还拦截批量查询，覆盖返回乱序、排队、不同百分比和终态。节点样例与当前模板核对范围见[执行说明](runner.md#生成清单的查询进度)。

`generationChecklistPresentation.test.ts` 和 `chatChecklistCanvas.test.ts` 覆盖图片／视频恢复、单项从 100% 到完成、批量混合结果、节点错配、切换画布及失败后在原节点重试。隔离 Edge 验证首项进度 95%、未勾选的第二项已放到画布时显示“成功 1 / 2 项”，刷新后先加载只读历史再恢复节点，计数与落图文案一致。批量场景中，首项先收到媒体成功时仍保留画布进度，三项回写后显示“成功 3 / 3 项”。

### 会话步骤条与任务卡取消

同一会话只在输入区上方展示一个步骤条。[chatTaskDock.ts](../../src/page/canvaspage/chat/chatTaskDock.ts) 先取消息顺序中最后一份 `card.todo_list`，同一条消息取最大的 `part_index`，再判断是否展示。[ChatTaskWorkspace](../../src/page/canvaspage/chat/ChatTaskWorkspace.tsx) 只为该计划提供悬浮位置。[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 不在历史正文中重复显示步骤条，也不为只有步骤条的消息留下空行。新计划替换旧计划时一并关闭旧浮层，原消息的正文、工具、生成清单和接口片段保持原样。

步骤浮层与聊天摘要共用[实时和历史开合规则](#会话内容的收起与展开动效)。同一轮同一 `plan_id` 的进度换到其他消息时仍保留手动选择。自动展开不会把键盘焦点移到步骤列表，手动展开仍可聚焦后用键盘阅读。

[任务步骤浮层](../../src/page/canvaspage/chat/TodoProgressCard.tsx) 使用与生成卡相同的 1px 浅色外边框，保留白底、圆角和阴影，下方步骤条保留描边。

- 最新计划已取消时立即隐藏整个步骤条。未开始、进行中、部分完成、待用户确认或含已终止步骤的计划保留查看入口。没有步骤时，仅当计划处于 `awaiting`、非只读，且卡片有 `action_id` 和非空 `actions` 时保留入口。缺少 `runId` 不影响该入口。
- [步骤进度](../../src/page/canvaspage/chat/todoProgress.ts)以最新 `card.todo_list` 整卡为准。排除已取消和仍在等待确认的计划（`status` 为 `awaiting` 且非只读）后，只有非空步骤全部为 `completed` 才触发完成退场。卡片的 `confirmed` 只表示批准计划，SSE 的 `done` 只结束连接。两者都不会单独触发隐藏。
- [步骤条可见性](../../src/page/canvaspage/chat/chatTodoVisibility.ts)只对本次已展示的计划播放完成动效。例如最后一步完成后，胶囊显示“已完成 3/3”并停留 800ms。若详情展开，先用 300ms 收起浮层。随后[悬浮区](../../src/page/canvaspage/chat/chatTaskDock.less)用 200ms 将胶囊向下移动 6px、缩至 96% 并淡出，同时释放间距。已收起时跳过浮层动画。系统启用减少动态效果时只保留 800ms 完成反馈。
- 第一次读到已完成的计划直接隐藏，切换会话、刷新和历史分页不重复播放。相同计划的完成快照不会重启计时。换计划、重新执行或取消时清除旧计时。隐藏后不回退到更早的计划，不删除原消息，也不隐藏生成任务清单。
- [MuseToolPartCard](../../src/page/canvaspage/chat/MuseToolPartCard.tsx) 在计划处于 `awaiting`、非只读、未停止，且有 `action_id` 和提交上下文时，按 `actions` 的顺序和 `label` 展示尚未受理的确认、继续或取消按钮。原消息的 `runId` 缺失、为空串或仅有空白字符时，按钮显示为灰色且无法点击。补齐原轮次后重新判断权限。会话忙碌和动作提交中仍禁用。
- 点击 Todo 的「取消」「确认」或「继续」后，[Todo 浮层](../../src/page/canvaspage/chat/TodoProgressCard.tsx) 在按钮加载期间保持展开。本次动作从 `submitting` 变为 `accepted` 或因失败清除时收起浮层，无需等待后续 SSE。拒绝或请求失败后保留步骤条，可手动展开重试。换计划或停点后，旧动作的结果不会收起新浮层。
- 确认或继续受理后仍有步骤时保留查看入口。直接取消受理或空计划动作受理后，浮层和步骤胶囊一起在 160ms 内退场。受理或卡片更新撤下动作时立即禁止操作区交互，按钮在 100ms 内淡出并下移 4px，分隔线、内边距和整行高度从同一帧开始在 160ms 内收起。启用减少动态效果时跳过这些过渡。
- 确认、继续和取消都由[提交逻辑](../../src/page/canvaspage/chat/useChatAskSubmission.ts)将原消息的 `runId` 作为 `/resume` 的 `run_id`，提交前核对原消息、卡片位置和动作权限。点击时不查询历史补轮次，也不借用当前活动轮次。[消息列表](../../src/page/canvaspage/chat/ChatMessageList.tsx)的发送提示和按钮按同一轮次读取动作状态。
- 点击生成清单的取消按钮时，[useChatAskSubmission](../../src/page/canvaspage/chat/useChatAskSubmission.ts) 立即隐藏步骤条及其浮层。清单没有 `plan_id`，只关联点击时同一 `run_id` 的当前计划。直接取消步骤计划还要求 `action_id` 一致。确认生成、问答取消、[整轮停止](chat-cancellation.md) 不触发此隐藏规则。接口请求与步骤内容保持不变，字段见 [Muse 三卡协议](../../src/api/museChatProtocol.ts)。
- [chatTodoVisibility.ts](../../src/page/canvaspage/chat/chatTodoVisibility.ts) 在等待动作锁时记录取消来源。当前页面直接取消 Todo 时等待动作受理，取消生成清单时立即隐藏。两者均在原卡身份核对通过后、发出 `resume` 前写入浏览器隐藏标记。未受理或请求失败时撤回本次标记。已受理时即使后续订阅失败也继续隐藏。同计划换消息位置、切换会话后返回或刷新均读取原标记，新的计划或其他轮次不继承该标记。存储不可写时沿用 [chatStorage.ts](../../src/page/canvaspage/chat/chatStorage.ts) 的内存副本，刷新后只能依靠接口返回的状态。

下表仅描述前端展示状态，不写入服务端历史、动作请求或画布节点。示例中 `chatStorageKey('hidden-todo', 'session-a', 'run-1', 'plan-1')` 对应的存储值为 `true`。

| 位置 | 类型与默认值 | 含义和约束 |
| --- | --- | --- |
| `DockTodo.completed` | 必填 boolean，按步骤摘要计算 | 仅当 `getTodoProgressSummary(card).state === 'completed'` 时为 `true`。例如全部三项已完成且无待确认停点时为 `true` |
| `shown` | 组件内可选对象，初始未设置 | 以会话、轮次和 `plan_id` 识别同一计划。示例为 `{ id: '["session-a","run-1","plan-1"]', stage: 'visible', cancelling: true }`。完成依次经过 `visible`、可跳过的 `closing` 和 `fading`。直接取消受理或空计划受理从 `visible` 进入 `dismissing`。退场后清空 |
| `shown.cancelling` | 可选 boolean，缺省视为未直接取消 | 展示期间记录直接取消的来源。快速续接使持久标记先于组件受理状态生效时，仍可播放同一计划的退场动画 |
| `ChatTaskDockState.todo.closing` | 可选 boolean，未设置时沿用正常开合 | 收起浮层和淡出期间为 `true`，阻止退场时重新打开详情，保留用户手动开合选择 |
| `ChatTaskDockState.todo.dismissing` | 可选 boolean，缺省不启用快速退场 | 直接取消或空计划受理退场期间为 `true`，同步收起浮层、按钮和胶囊 |
| `GenerationChecklistCard.dockTarget` | 可选 `HTMLDivElement \| null`，默认未设置 | 当前清单的悬浮宿主，缺省或为 `null` 时渲染在原消息。只用于浏览器定位 |
| `GenerationChecklistCard.hasLaterUserMessage` | 可选 boolean，默认 `false` | 由消息列表按顺序派生。例如原清单之后已发送新消息时为 `true`。仍为 `awaiting` 且未提交、没有实际结果的旧卡显示“未确认”。仅用于浏览器展示，不写入消息或接口 |
| `museActionKey` | 页面内字符串键，无默认值 | 由会话 ID、所属轮次 ID 和动作 ID 构成，例如 `["session-a","run-1","action-a"]`。动作状态为 `submitting` 或 `accepted`，未提交时无记录 |
| `TodoProgressCard.actionKey` | 可选 string，缺省不跟踪 | 会话、轮次、计划和停点动作组成的界面标识，例如 `["session-a","run-1","plan-1","action-a"]`。仅用于判断加载前后是否为同一浮层动作 |
| `TodoProgressCard.submitting` | 可选 boolean，缺省视为未加载 | 本卡点击且动作状态为 `submitting` 时为 `true`，同一标识下加载结束只收起一次 |
| `DockTask.runId` | 可选 string，缺省未定义 | 来自计划所属消息的 `runId`，用于匹配取消动作。缺失时保留待确认入口，原消息补齐有效轮次前按钮置灰 |
| `pending` | 页面内 `Map<string, 'todo_list' \| 'generation_checklist'>`，初始为空 | 计划键映射到发起取消的卡片类型。例如直接取消为 `todo_list`，清单取消为 `generation_checklist`。动作结束时移除 |
| `chatStorageKey('hidden-todo', sessionId, runId, planId)` | 浏览器本地可选，值为 `true` 或 `null`，缺省未隐藏 | 存储键由租户、用户及三个必填字符串标识隔离，`planId` 取自 `plan_id`。仅 `true` 表示隐藏，撤回时写入 `null` |

`chatTodoVisibility.test.tsx` 验证直接取消等待受理、快速续接、拒绝保留入口、分阶段计时、重复快照、跨消息更新和新计划替换。`MuseToolPartCard.test.tsx` 覆盖三个动作加载结束收起和失败后重新展开。`node node_modules/vitest/vitest.mjs run scripts/chat-task-dock.browser.test.ts -t Todo` 单独检查浮层开合、按钮透明度、操作区高度、直接取消退场和空计划释放留白。综合场景另检查清单归位位置、刷新后隐藏和减少动态效果下的输入焦点。

`MuseToolPartCard.test.tsx`、`chatDisclosure.test.tsx` 和 `chatTaskDock.test.ts` 覆盖新增计划缺少轮次时展开并置灰、历史计划默认收起、补齐轮次后的点击、手动收起、忙碌禁用和空步骤入口。`scripts/chat-task-dock.browser.test.ts` 检查两个按钮的禁用状态和透明度。`useChatAskSubmission.test.tsx` 和 `chatDoneSubmission.test.tsx` 核对禁用时不发请求、原轮次提交、重复点击、会话切换和动作失效。

取消验证入口为 `useChatAskSubmission.test.tsx` 和 `scripts/chat-task-dock.browser.test.ts`。浏览器用例使用独立清单和仓库已有的 `node-templates.http.json`，从“待开始 · 共 4 步”验证点击生成清单的取消后立即移除步骤条和浮层、拒绝后恢复、受理后刷新保持隐藏及新计划重新展示。动作测试另核对网络中断时撤销隐藏标记和发起状态核对。在线模板请求返回 HTTP 401，未核对最新模板。

#### Todo 的「继续」按钮

依据《Muse Canvas Chat 后端技术开发文档》“12.21 Todo 与生成清单接入增量”中的 12.23 规则及 §3.2，稳定计划首次或实质修订待确认时使用 `submit`，阶段审核或图片、视频生成失败暂停时可下发 `continue`。前端只读取当前卡片顶层的 `actions`，不根据 `point`、步骤状态或失败信息补按钮。旧计划仍按服务端给出的动作展示。

「继续」与「确认」共用主按钮样式和加载效果，点击直接提交一次，无额外提示。失败暂停时继续表示接受缺项，保留失败记录，不自动重试。提交中同一会话、原轮次和 `action_id` 的按钮一起禁用，仅点击的按钮显示加载图标。下一停点更换 `action_id` 后独立判断受理状态。

[卡片协议](../../src/api/museChatProtocol.ts)中，SSE、快照和历史的 `card.todo_list` 操作字段示例为 `{"status":"awaiting","action_id":"review-02","actions":[{"action":"cancel","label":"取消"},{"action":"continue","label":"继续"}]}`。`actions` 是可选的有序对象数组，每项必填字符串 `action` 和 `label`，分别用于提交和展示，无默认值。

[提交接口](../../src/api/chat.ts) `POST /agent-api/v1/agent/canvas/public/agents/chat/resume` 的 Todo 请求如下。六个键均必填且无默认值。

```json
{"session_id":"session-demo","run_id":"run-02","action_id":"review-02","card_type":"todo_list","action":"continue","data":{}}
```

| 字段 | 类型 | 来源与约束 |
| --- | --- | --- |
| `session_id` | 非空 string | 卡片所属会话 |
| `run_id` | 非空 string | 当前版本原消息的 `runId`，跨轮审核也沿用该值 |
| `action_id` | 非空 string | 当前停点顶层动作标识，两个按钮共用 |
| `card_type` | string | 固定为 `todo_list` |
| `action` | string | 取所点按钮的 `action`，允许 `submit`、`continue`、`cancel`。问询与生成清单不接受 `continue` |
| `data` | object | Todo 动作只传空对象 `{}` |

收到 `data.accepted === true` 后，按原轮次接回 `/events` 更新进度。动作失效或受理不明时恢复会话状态，不自动重发。沿用既有浏览器受理回执，不新增存储字段。`chat.muse.test.ts`、`MuseToolPartCard.test.tsx` 和 `useChatAskSubmission.test.tsx` 分别核对请求边界、样式及加载状态、原轮次防重与续接。

## 会话斜杠打开三栏 Skill 面板（2026-12-17）

已有 Skill 胶囊后直接输入 `/` 也会打开面板，无需空格；查询识别与按钮重开都以真实胶囊范围作为边界，避免英文结尾名称被当作普通标识的一部分。确认删除触发查询，取消保留原文，参数与验证见[紧贴胶囊的斜杠查询](skills.md#紧贴-skill-胶囊的斜杠查询2026-12-17)。

触发斜杠替换修复：此前大面板确认依赖编辑器的当前选区；取消后回到正文再用工具栏打开时，选区可能已折叠到 `/` 后，造成只插入 Skill、保留触发符。现在 `HomeSkillPicker` 和 `CanvasSkillMenu` 打开时调用 `captureChatSkillPickerRange`，独立记录本次替换范围；工具栏重新打开时，对折叠光标处的有效 `/查询` 重新计算范围。确认由 `pickChatSkill` 显式传给原 `replaceEditorSkill`，删除查询与插入仍为一次撤销事务。取消、关闭、锁定或切换会话只清理记录，正文不变。

范围记录位于 `chatSkillActions.ts` 的模块内 `WeakMap`，以当前 `Editor` 实例为键，仅在面板可编辑打开时建立：`doc` 是当时 ProseMirror 文档对象，`range.from`／`range.to` 是必填 number 编辑器位置，不是 UTF-16 请求范围。确认时仅在文档对象仍一致时使用记录，单纯焦点或选区变化不会使它失效；正文已编辑则丢弃旧范围，沿用当前选区。关闭清理只删除属于该次打开的记录，卸载编辑器也会清理；这些字段不写入 Store、接口或持久化。重开查询复用 `parseSkillSlash` 的 URL／路径排除规则，并排除与现有 Skill、素材原子标签重叠的查询，避免将已有标签的序列化 `/名称` 误删。无面板记录、无编辑器的紧凑入口及节点小菜单沿用原路径。

本次复用已有面板生命周期、编辑器注册及原子替换事务，没有新增独立界面区域或修改画布节点字段。当前节点模板 GET 仍因本机代理不可达返回 HTTP 000，未核对在线响应；范围处理只使用既有编辑器正文协议。

撤销焦点保护：显式范围替换后，撤销可能恢复查询末尾的折叠光标。`useChatSkillPickerTrigger` 订阅当前编辑器事务，以 ProseMirror 的 `isHistoryTransaction` 标记撤销／重做恢复的文档，不将其当作新键入查询打开面板，避免随后重做落到搜索框；编辑器变化或卸载时解除订阅。真正再次输入 `/` 仍按原规则唤起，节点未接入此 Hook。

本轮验证：类型检查通过；`inlineSkill.test.tsx` 10 项、`CanvasSkillMenu.skills.test.tsx` 8 项、`ReferenceEditor.skill-menu.test.tsx` 5 项及 `scripts/skill-readonly.browser.test.ts` 1 项共 4 文件、24 项通过。两处真实面板及编辑器覆盖直接选择、打开后选区变化、取消保留正文、返回正文后从按钮重开并确认、前后文保留、单次撤销重做及 URL 不误删；同时回归七组视口、搜索分页、只读门禁、会话身份及节点小菜单。单测另覆盖旧文档范围失效及已有 Skill 的序列化斜杠不被误识别。首轮新增撤销回归复现面板抢焦点，修复事务识别后通过；过期范围用例按真实用户操作拆开初始化、编辑和确认的 React 更新时序后通过。使用隔离接口，不等同完整首页／画布或真实后端联调；本轮未运行生产构建，测试沿用现有 Git 忽略规则。

首页会话框与 AI 抽屉输入有效 `/` 查询时，打开工具栏现有的三栏 `SkillPickerPanel`，不再挂载跟随字符的小型 `SkillSlashMenu`。面板继续锚定工具栏 Skill 按钮，首页优先向下、AI 抽屉优先向上，并沿用原有碰撞避让、搜索、分类、预览与“使用技能”操作。鼠标移入、点击或键盘聚焦技能行时立即切换右侧图文，移到右侧时保留当前预览。仅浏览不会替换正文查询或已有 Skill。`@` 素材菜单保持原样；画布节点提示词、节点富文本及普通文本域的斜杠菜单不变。

`ChatReferenceEditor` 通过可选组件回调 `onOpenSkillPicker?: () => void` 通知所属入口打开面板；该回调不进入接口或持久化数据。`useChatSkillPickerTrigger` 只响应可编辑正文的新文档中的有效 Skill 查询，排除 URL／路径、现有原子标签及组合输入；记录本次文档并选中查询范围，沿用既有 `pickChatSkill` 和单次事务替换。点击“使用技能”才替换本次查询并回焦正文；取消保留原文字和引用，仅恢复焦点或移动光标不反复打开。初始草稿不主动打开面板。混合 `/` 与 `@` 时仍由最新触发符优先，选中素材后若保留有效 `/` 查询则交给三栏面板，接管前的 Enter 不流入发送。

首页将 `open: boolean`、`onOpenChange: (open: boolean) => void` 作为 `HomeSkillPicker` 必填组件参数，状态保留在 `HomeChatComposer`，初始为 false；AI 抽屉复用已有 `skillOpen`。两处通过按钮或正文打开时都重置本轮确认标记，AI 面板继续收起画布侧栏。原有单选、模式联动、输入锁、会话身份检查、撤销重做及发送协议不变。节点仍独立渲染小菜单、处理候选键盘操作，不调用此 Hook。

`AiChatDialog` 维护 Skill 面板开关，查询与选区协调仍由独立 Hook 处理。两处面板的尺寸、接口和交互规则见[Skill 三栏面板](skills.md#首页与-ai-会话三栏选择面板2026-12-16)。

验证：`ReferenceEditor.test.tsx`、`ReferenceEditor.skill-menu.test.tsx`、`inlineSkill.test.tsx`、`CanvasSkillMenu.skills.test.tsx`、`chatUserMaterials.test.tsx` 共 5 文件、32 项单测通过。混合查询用例同步区分两处会话的面板回调与节点的有候选／空态／加载状态，保留鼠标和键盘选中素材、正文及引用未改、节点 Enter 不误生成的检查；原 6 项会话小菜单断言随入口变化更新，不再要求旧弹窗存在。

`scripts/skill-readonly.browser.test.ts` 隔离 Edge 检查 1 项通过：继续覆盖首页和 AI 面板的七组视口、搜索分页、分类、只读及禁用项、预览确认和回焦，并补充两处正文中间输入 `/`、无小菜单、使用时替换查询且保留前后文、撤销重做、取消保留正文、恢复焦点不重复打开、重新输入 `/` 再次唤起、URL 不误触，以及实际节点小菜单选择。已查看 `artifacts/skill-picker/chat-slash.png`；首页截图为同目录 `home-slash.png`。与下方历史标签回归合计 7 文件、34 项通过。类型检查通过；测试沿用 Git 忽略规则，使用隔离接口与真实组件，未执行生产构建、完整首页／画布页面或真实后端联调。三份旧浏览器夹具仅同步 `HomeSkillPicker` 的受控参数，未将其旧小菜单／样式断言计为本轮通过。

## 历史正文标签与输入框统一（2026-12-17）

正文标签占位修正：此前单个标签外层 `ReferenceMediaStrip` 按完整名称计算固有宽度，而可见胶囊被限制为 200px，导致截断后仍留下透明空白。`chatReferenceEditor.less` 现在仅对直接包含单个 `.chat-reference-token--message` 的素材条限制外层最大宽度为 206px，Entity 为 236px，均受父容器宽度限制；这与内部胶囊的 200px／230px 加原有 6px 右间距一致。短名称仍按内容收缩。上方附件卡、编辑器、Skill 胶囊、多项素材条及原文空格不受影响，引用身份、range 和交互不变；仅调整现有样式，无新增组件或状态。

占位验证：隔离 Edge 加载当前 Less，在 580／342／272／125px 容器中分别检查图片、视频、Entity 的短名、UUID 与超长中文名，共 36 组外层宽度均等于胶囊实际宽度加 6px，且不超出容器。原 UUID 复现从外层约 274px／胶囊 200px 修正为 206px／200px。`scripts/reference-preview.browser.test.ts` 1 项通过，真实组件的正文样式、历史上方卡片、无悬停预览、审核、删除撤销及输入锁回归保持通过。仅修改 Less 与本文，未重复类型检查、生产构建或真实后端联调；当前模板 GET 仍因本机代理不可达返回 HTTP 000，本次没有节点字段改动。

`ChatReferenceChip` 的 `inline` 展示复用输入框 `chatReferenceEditor.less` 中的 `.chat-reference-token` 样式，适用于首次发送及历史消息正文中的素材、Entity 标签。普通素材为 21px 高、白底、6px 圆角、13px 字号，缩略图 15px；Entity 为 21px 高的浅橙胶囊、12px 中等字重、17px 圆头像，名称显示 `@名称`。颜色、hover 配色、内边距及图文间距与输入框一致，审核状态继续使用原数据和提示，图标在胶囊中独立占位。Entity 圆头像按“与输入框一致”的明确要求应用于历史正文标签，不改其他主图入口。

历史标签没有 Tiptap 的外层占位，因此 `.chat-reference-token--message` 直接限制素材／Entity 最大宽度为 200px／230px，并受父容器可用宽度约束；长名称整体省略。历史消息不增加删除按钮，不借用输入框关闭按钮的空间或动画。`ChatSkillToken` 取消依据 `onClear` 选择外观的分支，历史正文和无 range 的已有 Skill 同样使用浅紫胶囊、单行 21px 高、12px 中等字重及共用 `SkillIcon`；Skill 名称完整展示，空间不足时换行并撑开胶囊，详见[Skill 胶囊](skills.md#输入框-skill-胶囊2026-12-17)。`onClear` 仍只控制编辑入口的删除行为。

按用户对上方附件样式的恢复要求，`ChatUserMessageContent` 的 `ReferenceMediaStrip` 重新使用原 `card` 参数与类名：图片、视频等恢复 38px 方卡，视频保留播放标识；Entity 恢复高 38px、32px 缩略图及名称和 Entity 副标题的横向卡片。原顺序、右对齐、8px 间距、4px 外围内边距和自动换行恢复原样。仅恢复上方附件，气泡正文中的同款标签、Skill 完整名称及不显示内容／名称浮层的规则保留。引用 ID／range、历史快照、素材读取、审核和发送逻辑不变。直接复用既有卡片分支，无新增状态或独立业务区域，相关中文注释已同步。

节点边界：已复核 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)及现有节点样例，本次不改变任何节点字段或结果适配。当前模板 GET 仍因本机代理不可达返回 HTTP 000，未核对在线响应；本次仅使用已有展示数据。

正文阶段验证（上方附件尚未改为胶囊）：类型检查、UTF-8 和 `git diff --check` 通过。`chatUserMaterials.test.tsx`、`ReferenceEditor.test.tsx`、`inlineSkill.test.tsx` 与 `scripts/reference-preview.browser.test.ts` 共 4 文件、20 项通过；同步历史 Entity 可见 `@` 和名称截断元素的断言，原消息内容与引用范围不变。隔离 Edge 在 1280／390／320px 比较真实输入标签与历史标签的计算高度、背景、字体、圆角、内边距、图文间距、头像及 hover 颜色，结果一致；Skill 使用同一 SVG，无删除按钮、无预览或名称浮层，长名称省略且页面无横向溢出。回归审核、断线、删除撤销及输入锁通过，原媒体请求为 0；已查看桌面与 390px 截图，产物位于 `artifacts/reference-preview/history-labels-*.png`。测试沿用仓库忽略规则，未运行生产构建或真实后端联调。

上方附件改为胶囊时的历史验证：曾扩展 `scripts/reference-preview.browser.test.ts` 比较消息上方及正文与输入标签并通过；本次恢复卡片后撤去上方胶囊的样式相等断言，仍比较气泡正文与输入标签，继续覆盖上方附件无删除、无内容和名称浮层。历史胶囊结果不作为恢复后卡片外观的依据。

恢复卡片验证：`chatUserMaterials.test.tsx` 8 项与 `scripts/reference-preview.browser.test.ts` 1 项通过，结合 Skill 候选回归共 3 文件、31 项。真实组件在 1280／390／320px 回归正文同款标签、无预览或名称浮层、审核、删除撤销和输入锁；已查看最终 `history-labels-390.png`，上方媒体恢复方卡及视频播放标识，Entity 恢复缩略图、名称和类型副标题。当前模板 GET 仍为 HTTP 000，本次仅恢复已有展示分支，未改节点数据；未运行生产构建或真实服务联调。

## 引用区域关闭悬停展示（2026-12-17）

首页素材条、AI 对话展开／紧凑输入区、节点上游参考卡、三处输入框中的 `@` 标签，以及历史消息上方附件卡和正文内引用均关闭悬停内容预览与名称提示。图片、视频、音频、文本和 Entity 不再挂载大图、播放器、正文浮层或名称 Tooltip，也不设置浏览器原生名称 `title`；普通文档附件同步去掉名称提示。卡片原有缩略图、文字、类型标识、序号、悬停底色及移除按钮保持原样。

`ChatAttachments.tsx` 的 `ReferenceMediaStrip` 直接渲染素材条，移除预览根组件、打开状态、浮层和仅供预览使用的 Escape 监听；所有入口遵循同一规则，没有新增展示开关或接口字段。`ChatReferenceChip` 使用静态 `span`，移除预览／名称触发器和原生 `title`；`ChatEntityChip`、`ReferenceToken`、`UpstreamReferenceCard` 移除外层名称／预览 Hint，保留原内容 DOM 和样式。`AttachedDocsStrip` 移除文件名与摘要 Tooltip，名称继续静态展示并保留无障碍描述。

`ChatUserMessageContent` 的历史附件和正文引用通过共享组件同步关闭悬停展示，不修改历史消息数据。`ChatReferencePreview` 已无引用展示入口挂载；素材池地址、审核视图、缩略图、正文身份和历史快照仍保留。上传失败／审核状态提示、点击 Entity 名称查看逐视图审核、清空按钮操作提示仍可用；`@` 菜单、引用绑定、删除撤销、上传、断线、清空、锁定和发送流程不变。Skill 标签原本不显示名称浮层，本次不改变其样式和行为。

本次修改复用既有素材条、标签和上游卡职责，没有新增业务区域或状态，各组件无需另行拆分；相关函数中文注释已同步。节点数据边界已对照 `src/api/canvasConfig.ts`、[模板核对依据](canvas-config.md#画布节点结构核对依据)及已有 `fixtures/node-templates.http.json`；本轮当前模板 GET 被本机代理拒绝（HTTP 000），未核对在线响应。本次未改变节点字段、结果读取或适配。

下文早期预览实现和验收记录仅说明当时行为，当前编辑区与历史展示均以本节为准。首页入口见[首页输入区素材卡](home-chat.md#输入区素材卡)，节点入口见[节点引用区关闭悬停展示](node-actions.md#引用区关闭悬停展示2026-12-17)。

验证：`ReferenceEditor.test.tsx`、`chatUserMaterials.test.tsx`、`useChatReferences.test.tsx`、`mediaToolbar.test.tsx` 和 `scripts/reference-preview.browser.test.ts` 共 5 文件、66 项通过。历史消息断言同步改为无原生 `title`、保留 `aria-label`。隔离 Edge 在 390px 下覆盖图片／视频／音频／文本／Entity 的编辑素材条、上游卡、历史附件及行内引用，并覆盖首页／AI 对话／节点三种共用编辑器配置；停留超过原触发延时后无预览或名称浮层，原图／音视频请求为 0。正文和历史内容未被悬停改写，名称点击审核、通过／失败提示、单项删除、断线、撤销及输入锁通过；已查看 `artifacts/reference-preview/history-no-hover.png`、`references-no-hover.png`。

完整类型检查与 `git diff --check` 通过。首轮浏览器在断线按钮尚未显露时点击被缩略图拦截，测试改为先悬停卡片再点击；并行 Vite 和源码热更新期间出现页面加载超时，停止源码改动、只启动一个隔离页面后上述回归通过。旧 `chat-material-reception.browser.test.ts` 在已变更的 Entity 选择流程中找不到「加入会话」，未到达悬停断言，不报告该旧专项通过；本轮未改动其选择流程，只更新悬停期望。测试沿用仓库忽略规则，未强制加入 Git；未运行生产构建或真实上传、审核、生成服务联调。

真实首页 `scripts/home-chat-delete-lock.browser.test.ts` 独占复测另通过 1 项，验证提交／受理不明期间无内容和名称浮层、删除入口隐藏，恢复编辑后删除及清空可用且保留正文，详见[首页输入区素材卡](home-chat.md#输入区素材卡)。本次最终通过共 6 文件、67 项。

## @ 素材菜单紧凑间距（2026-12-17）

首页、AI 对话和节点提示词共用 `mention/ChatMaterialMenu.tsx`。参考[原型页面](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)及用户截图，当前 Entity 缩略图为 20×20px 圆形，图片和视频为 24×24px、`rounded-md` 圆角（当前主题为 8px）；音频与文档继续使用 20×20px 圆角外框。无图时的类型图标保持 16px，候选内边距与缩略图到名称的间距均为 6px；Entity、音频与文档普通单行候选高 32px，图片和视频高 36px。不增加独立搜索框，右侧类型标识和高亮使用下述补充样式。

缩略图形状与名称留白补充（2026-12-17）：按用户明确要求，仅修改 `@` 菜单缩略图外框，Entity 通过圆形外框裁切现有缩略头像，图片和视频沿用圆角及 `object-cover`；不更改图片地址、完整预览或其他 Entity 主图入口。图片和视频右侧类型图标额外增加 6px 左边距，与既有 6px 行内 gap 合计为名称区域到图标的 12px 留白。长名称提前省略，图标不压缩；Entity 标签及音频／文档的原间距保持不变。图片与视频合并分类、原有混排、hover 配色及点选、键盘和引用写回逻辑均保持不变。

缩略图与留白验证：隔离 Edge 挂载真实 `ChatMaterialMenu` 和项目完整样式，首页／AI 对话／节点在 1100px 与 390px 视口共 6 组通过。实测 Entity 外框为 20px 正圆，图片与视频为 24px、8px 圆角、36px 单行候选，名称区与 16px 类型图标间距为 12px；音频／文档仍为 20px 外框和原有 6px 间距。长名称保持单行省略，菜单不越过左右视口，页面运行异常为 0，已查看桌面及窄屏截图（`artifacts/mention-thumbnails/`）。UTF-8 与 `git diff --check` 通过。仅修改展示类名及中文注释，未重跑类型检查、单元测试、生产构建或真实后端联调；本轮模板 GET 仍为 HTTP 000，未核对最新响应，节点数据结构未改。

顶部标题的上／下内边距调整为 8px／4px，列表左右及底部内边距为 6px，分组标题左右内边距为 6px、下内边距为 2px，后续分组的上间距及上内边距为 2px／4px。保留名称、分组和禁用原因，较长禁用原因仍自然换行。标题、原有字号、菜单边框与圆角、投影、宽度及定位保持原样；不影响行内引用胶囊、悬停预览、附件条或 Entity 其他展示入口。

右侧标识与 hover 补充：Entity 候选右侧展示 `Entity` 标签，字号 10.5px、行高 14px、上下内边距 1px、左右内边距 6px、沿用 `rounded-md` 圆角（当前主题为 8px），背景 `#E9EDF3`、文字 `#9AA3B2`。其他类型右侧复用 `CanvasNodeKindIcon`，按已有 `/canvas/config` 类型图标配置展示 16px 灰蓝图标，不新增硬编码映射或兜底图标。标识不收缩，名称在剩余空间内单行省略；标识为 `aria-hidden`，分组继续提供类型描述，不改变候选的无障碍名称。可用行的 hover 与 `aria-selected=true` 高亮统一为 `#E9EDF3` 底、`#1A1D23` 名称，替换此前浅紫配色；禁用原因仍保持原有弱化文字，禁用项不应用高亮。

标识与高亮阶段验证（缩略图形状调整前）：`ChatMaterialGroups.test.tsx`、`ChatMenuPlacement.test.tsx` 共 6 项通过，分组测试同步新增标签文案并改为直接点击 Entity 标识，三处真实编辑器仍选择同一素材并关闭菜单。隔离 Edge 挂载真实菜单及项目样式，在 1100px／390px 视口核对 Entity 标签、图片／视频／音频／文本图标、长名称省略、32px 行高、20px 缩略图、hover 与选中颜色、移出恢复及禁用项不高亮；截图位于 `artifacts/mention-badges/`。另外按实际鼠标按下／抬起验证三入口点击右侧标签和图标各选中一次并关闭，深色系统偏好仍保持白底，无页面运行异常。最初的常驻夹具未模拟选中后关闭，节点会同时触发捕获与 click；补齐关闭时序后，自动化定位器又因菜单在 pointerdown 卸载而重试，最终使用鼠标事件完成检查，未修改生产事件逻辑。类型检查、UTF-8 和差异空白检查通过；未运行生产构建或真实后端联调。

上述紧凑间距与标识调整没有改变候选数据、筛选、排序、键盘索引、点选、滚动、引用身份或提交逻辑；后续图片与视频的分组合并及候选排序见[素材候选分类](#素材候选分类)。菜单仍按内容测量高度，沿用现有小型候选组件，无新增状态或可独立拆分的区域。

节点字段核对边界：已检查 `src/api/canvasConfig.ts`、[节点结构说明](canvas-config.md#画布节点结构核对依据)与已有 `fixtures/node-templates.http.json`；当前模板 GET 被本机代理拒绝（HTTP 000），未取得当前响应。本次仅修改展示尺寸及间距，不改变 text/image/video/audio/entity/group 的节点结构或结果适配。

紧凑间距阶段验证：`ChatMaterialGroups.test.tsx`、`ChatMenuPlacement.test.tsx` 与 `scripts/material-menu-position.browser.test.ts` 共 3 个文件、7 项通过；覆盖三入口分组、过滤、键盘／鼠标选择、原子标签后的触发符定位、内容高度、画布缩放及 390px 窄屏避让，并回归普通文本域入口。隔离浏览器额外测得普通候选行高 32px、缩略图 20px、内边距和间距均为 6px，AI 对话菜单仍宽 340px，深色系统偏好下仍为白底；已查看桌面与窄屏截图。该阶段仍为浅紫高亮，后续改为上文灰蓝配色。类型检查和 `git diff --check` 通过。使用隔离素材，未进行真实后端联调或生产构建。

## 输入框引用胶囊样式（2026-12-17）

胶囊 hover 补充：内容与名称浮层均已按上文关闭；普通素材在白底与 `#e9edf3` 间做 150ms 背景过渡，按钮背景与文字颜色以 150ms 过渡。支持悬停的设备上，未带审核标记的普通素材名称默认借用隐藏 × 的 14px 及相邻 4px 间距。按用户要求，名称不做逐字变化，× 保留滑入与滑出：悬停或关闭按钮键盘 `:focus-visible` 时名称立即收回这 18px 并重新省略，× 在 120ms 内从右侧滑入并淡入；移出时 × 用 120ms 向右滑出并淡出，名称保持截断，等退出结束后一次性恢复更多可见文字。名称使用 `width 0s 120ms` 仅延迟退出后的恢复，进入时延迟为 0；快速重新悬停会取消尚未完成的恢复等待。`chatReferenceEditor.less` 将此类标签内容设置为固定缩略图轨道与可收缩名称轨道的 Grid，仅对固定 14px 按钮内部的 SVG 做 `translateX(14px)` 与 `translateX(0)` 切换，沿用按钮裁切；按钮命中区、焦点、胶囊外框及相邻正文位置不动。图标完全滑出且不可见后才恢复名称，避免二者重叠。有审核标记时保留其独立位置及原有淡入淡出；输入锁隐藏按钮后不借用空间，触屏继续常显 ×。Entity 与 Skill 的 × 仍常显，减少动态效果偏好下同时关闭 × 位移、透明度过渡和名称恢复等待。鼠标移出后仅按现有胶囊 hover 和按钮焦点规则收起 ×。

滑入滑出与名称直接切换验证：复用下文真实共用编辑器的隔离挂载，逐帧同时记录名称右边界、按钮左边界、透明度和 SVG 水平位移。初版同时收缩名称与淡入 ×，普通进出和快速反转的 312 帧中有 93 帧重叠。当前按最终要求保留 × 双向滑动，名称进入时直接截断、退出结束后一次性恢复；图片及视频分别在 35／65／110／145／200ms 停留后快速反转，共采样 620 帧，包含 276 帧可见的图标位移中间态：名称只存在展开／收回两种宽度，无逐字变化的中间宽度，重叠为 0。首页／AI 对话／节点在 700／530／240／125px 下另完成 12 组回归，每组移入／移出各采样 48 帧，两个方向均检测到实际滑动，且没有名称宽度中间态及可见按钮重叠，外框位置和宽度不变；名称终态、短名称、审核入口、键盘删除及撤销、输入锁、触屏检查通过。减少动态效果下额外确认名称恢复延迟、按钮及 SVG 的过渡时长均为 0s。无页面运行错误，当前结果写入 `artifacts/reference-hover-name/slide-name-regression.json`、`timing-slide-0.json` 与 `timing-slide-2.json`；`timing-before.json` 为修复前复现。仅改共用 Less 的名称切换和关闭图标过渡规则及中文注释，并同步本文；UTF-8 与 `git diff --check` 通过，未运行类型检查、单元测试、生产构建、完整页面或真实后端联调，不修改节点协议或引用数据。

此前名称让位验证：独立 Edge 挂载真实 `useReferenceEditor`、`ReferenceEditor` 与 React NodeView，首页／AI 对话／节点三种配置在 700／530／240／125px 容器宽度共 12 组通过；名称从 170px 收至 152px，125px 容器中从 89px 收至 71px，胶囊外框及相邻标签位置不变，每组连续 18 帧外框稳定，正文 JSON 不变。另验证短名称、审核图标不被覆盖、键盘聚焦与 Enter 删除／撤销、触屏常显、输入锁，以及减少动态效果时名称过渡为 0s。该轮仅检查外框稳定与动画终态，未检查名称和按钮在中间帧重叠，不能作为悬停时序正确的依据。已查看默认与悬停截图，结果位于忽略目录 `artifacts/reference-hover-name/`。Vite 隔离页面首次加载超时，最终改用现有 esbuild 独立打包（沿用项目图标路径修正），复用基础样式并移除旧构建中的引用规则，再加载当前 Less；初次挂载遗漏必需的 `candidates`，补齐后继续验证，并等待宽度动画结束后比较终态。最终无页面运行错误，`git diff --check` 通过。本次仅修改共用 Less 及说明，未运行类型检查、单元测试、生产构建、完整页面或真实后端联调，不涉及画布节点字段及数据适配。

此前 hover 补充验证：独立 Edge 分别新挂载首页、AI 对话和节点三种配置的真实共用编辑器，确认浅灰高亮、× 淡入、点击后移出隐藏、键盘聚焦显示、尺寸不变、图片预览可打开及减少动态效果时过渡为 0s。首次连续切换入口与宽度的检查没有定位到预览图片；改为各入口独立挂载后上述检查全部通过，未改动预览实现。此次仅改 Less，未重复运行类型检查、单元测试或生产构建，未做真实后端联调。

长名称整体省略：首页、AI 对话及节点输入框的 `ReferenceToken` 直接展示完整名称，由 `.chat-reference-token__name` 统一使用 `text-overflow: ellipsis`。不再调用保留末尾数字的 `ChatReferenceName`，避免视频文件名 `.mp4` 被截断后仍单独显示 `4`。仅改变输入框可见名称的截断方式，完整名称、引用身份、预览、删除及发送数据不变；消息与素材条继续使用各自既有名称展示。沿用现有小型胶囊组件，无新增独立界面职责。

引用胶囊的缩略图、名称及审核标记继承普通箭头 `cursor: default`，不再显示编辑区的文本光标；关闭按钮继续显示手型，输入锁仍显示禁用光标。Skill 胶囊已有普通箭头样式，保持原样。

整体截断与光标的首次验证：类型检查及共用引用编辑器、节点输入编辑器共 7 项测试通过，首次测试被沙箱阻止 esbuild 子进程，使用允许的执行环境重跑通过。此前独立 Edge 使用最小胶囊 DOM 检查省略与鼠标样式，但遗漏真实 Tiptap `NodeViewWrapper` 的内联 `white-space: normal`，未发现名称在实际输入框换行溢出；该最小 DOM 验证不能作为真实胶囊单行显示的依据。

换行溢出补修：在名称元素自身明确设置 `white-space: nowrap`，不依赖外层继承，避免被 `NodeViewWrapper` 的内联样式覆盖。保留整体省略、固定关闭按钮占位和普通箭头，不改正文、素材池或预览逻辑。

补修实测：独立 Edge 加载项目完整基础样式，挂载真实 `useReferenceEditor`、`ReferenceEditor` 和 React NodeView；修复前复现图片名 38px、视频名 57px 高，125px 容器下分别达到 76px／95px。修复后首页、AI 对话、节点三种入口配置在 840／530／240／125px 宽度共 12 组检查中，普通素材名称均为单行 19px、Entity 名称为 16px，长名称实际溢出并使用省略号；鼠标保持普通箭头。此次补修仅改 Less，未重复运行类型检查、单元测试或生产构建；未做完整页面及真实后端联调。

长名称占位与悬停稳定性：Tiptap 的 `.node-chatReference` 外层统一限制最大宽度为 206px（Entity 为 236px），包含胶囊后的 6px 间距；内层胶囊最大宽度为外层减 6px。短名称仍自适应，窄输入框下外层不超过容器。原来只限制内层时，长文件名的外层仍占约 425px，而可见标签只有 200px，产生约 225px 的假空隙。原关闭按钮在 hover 时增宽 18px（含间距），会在行尾触发换行和 hover 反复切换；现在固定预留 14px 按钮区，按上文让名称在隐藏按钮时借用空间，外框及相邻内容排版不变。此次只调整共用 Less，正文空格、素材身份、预览与删除事务不变。

首页、AI 对话和节点输入框复用 `ReferenceToken.tsx`、`chatReferenceEditor.less` 与 `ChatSkillToken.tsx`，按[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/) 的 composer 行内引用规则统一外观：

| 类型 | 默认／悬停背景 | 文字 | 外形与缩略图 |
| --- | --- | --- | --- |
| 普通素材 | 白色／`#e9edf3` | `#1a1d23`，13px，400 | 21px 高、6px 圆角、`#e4e8ee` 1px 描边，15px 缩略图，最大宽 200px |
| Entity | `#fff0eb`／`#ffe4da` | `#a04b36`／`#913f2c`，12px，500 | 21px 高、全圆角、无描边，17px 圆头像，最大宽 230px，名称显示 @ 前缀 |
| Skill | `#f1eeff`／`#e7e1ff` | `#6549b5`，12px，500 | 单行 21px 高、全圆角、无描边，共用 Skill 图标；完整名称按容器宽度换行，无 230px 截断 |

胶囊宽度随名称自适应，并受输入区域限制；超长名称省略。Skill 和 Entity 的移除按钮常显为 14px 圆形区域、10px ×，默认透明度 0.65，悬停提升至 1 并增加 6% 黑色背景。普通素材的关闭按钮始终预留 14px 布局宽度，默认透明且不响应鼠标，未带审核标记时名称可按上文借用隐藏按钮空间；悬停胶囊或键盘聚焦关闭按钮时，名称立即让位，× 用 120ms 滑入及淡入；移出则先让 × 滑出及淡出，再一次性恢复名称。名称没有逐字收缩或展开效果。按钮尺寸和间距不变，按钮悬停使用蓝字及浅蓝底；触屏常显，减少动态效果偏好下取消 × 及胶囊过渡和名称恢复等待。输入锁隐藏全部移除按钮。审核标记保留，图标区域收为 16px。正文行高和原子节点占位仍为 24px，Skill 边界光标机制、预览和提交格式不变；@ 前缀只影响 Entity 的可见名称。

素材和 Entity 的关闭操作使用当前 NodeView 位置删除单个原子节点，按共用编辑器既有 `onChange` 同步正文及引用范围；同一素材的其他引用、上方素材池与画布节点不删除，不调用后端删除接口。操作独立记录撤销历史，完成后回焦正文。胶囊按钮上的 Enter／空格交给按钮原生激活，不触发首页、AI 对话或节点生成快捷键；禁用或编辑器已不可编辑时拒绝删除。

关闭按钮补充验证：类型检查及共用引用、输入锁、节点回读和 Skill 撤销共 18 项测试通过，覆盖重复引用中仅删除当前项、正文空格保留、撤销恢复及禁用时隐藏按钮。此前隔离 Edge 验证了旧版素材从 0px 展开至 14px（现已改为固定占位）、Entity 常显 14px／0.65 透明度，两者按钮 hover 配色、Enter／空格删除不触发发送、撤销完整恢复和锁定隐藏；首次读取遇到过渡中间值及相邻胶囊位移，等待布局稳定后复核通过。未执行真实后端联调；新增删除仅修改浏览器正文，不调整素材或节点协议。

空隙与闪动修复验证：隔离 Edge 挂载实际共用编辑器，分别使用首页、AI 对话和节点入口配置，在 840／660／530／240／125px 五种宽度下检查，共 15 组通过。每个引用外层与可见胶囊的右侧差值均为 6px；视频胶囊 hover 连续 24 帧的位置及宽度不变，窄容器无横向溢出，悬停前后正文 JSON 一致。键盘删除视频引用及撤销恢复通过。本次仅修改共用 Less，未重复运行类型检查、单元测试或生产构建；验证未覆盖完整页面及真实后端联调。

本次范围仅为输入框：消息中的 `ChatSkillToken`（无 `onClear`）、`ChatReferenceChip`、上方素材条及完整 Entity 预览保持原样。修改沿用既有小型组件，没有新增状态或可独立拆分的业务区域；下文旧固定 100px 素材标签、Skill 悬停展开移除按钮的描述以本节为准。

验证：类型检查通过；`ReferenceEditor.test.tsx`、`ReferenceEditor.skill-menu.test.tsx`、`inlineSkill.test.tsx`、`editorLoading.test.tsx` 共 23 项通过，覆盖三处输入的引用插入、范围、Skill 与输入锁。隔离 Edge 挂载真实共用编辑器，核对三类标签的 21px 高度、背景、字体、圆角、hover，Skill 删除后撤销恢复原始文档、锁定隐藏删除按钮、240px 外层容器无横向溢出，消息 Skill 仍保留原圆角。首次浏览器检查定位到 Skill 的外层透明容器，修正选择器后上述检查通过；`git diff --check` 通过。未运行生产构建或真实后端联调，本次未修改节点协议或数据适配。

## 创作档案移除加入会话入口（2026-12-17）

`CanvasArchivePanel.tsx` 与 `ArchiveGallery.tsx` 不再提供加入会话按钮、回调或会话转换回写。仅删除该入口，Entity 加入、节点引用、上传和已有历史档案引用的发送与恢复继续保留；下文创作档案直接加入会话的记录属于历史实现。共用操作条及验证见[资产说明](assets.md#档案共用选择操作条与移除会话入口2026-12-17)。

共用 `ReferenceEditor` 的节点入口占位文字已同步参考站 13px 字号及灰蓝色 `#9AA3B2`，并根据视觉反馈使用 300 细字重；首页／AI 对话占位样式和正文样式不变，见[节点输入占位文字颜色](node-actions.md#节点输入占位文字颜色2026-12-16)。

## 会话工具栏文字样式

首页与画布 AI 对话采用[原型](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)的工具栏字体。[chatComposerToolbar.less](../../src/page/canvaspage/chat/chatComposerToolbar.less) 只为工具栏内的文字设置样式，模式和参数沿用项目加载的 Geist 与 Noto Sans SC 可变字体。

| 文字 | 字体 | 字号 | 颜色 | 字重 |
| --- | --- | --- | --- | --- |
| 模式名称 | Geist、Noto Sans SC | 12.5px | `#1A1D23` | 600 |
| 模型名称 | `system-ui, sans-serif` | 12px | `#4A4560` | 600 |
| 参数摘要及分隔点 | Geist、Noto Sans SC | 12px | `#1F2230` | 600 |

模式文字与下拉箭头共用类名，规则仅匹配文字所在的 `span`。参数区排除含 SVG 的容器，避免改变音频图标和箭头的继承色。参数内容、顺序、按钮间距、占位文字和弹层样式保持原样，按钮宽度仍随文字自然计算。

## 工具栏等距与模型选项高亮（2026-12-16）

`ChatComposerToolbar.tsx` 的左侧按钮容器统一使用 8px gap，覆盖上传、模式、引用入口、模型、参数之间的相邻间距；删除 `chatComposerToolbar.less` 中参数按钮额外的 8px 左边距，发送区域仍独立靠右。首页和 AI 对话同步生效，不增加入口、不改变顺序、禁用条件或自动收起规则。

聊天模型菜单与首页、节点复用同一套系统字体和配色。普通项名称为 `#1A1D23`，悬停或键盘高亮背景为 `#F7F9FC`。选中行使用 `rgba(128, 90, 253, 0.1)` 背景、`#7B5BFF` 图标与 `#6B45E0` 名称，聚焦时保持选中配色。模型行样式限定在 `chat-composer-toolbar-popup` 内的 `model-option`，不影响参数面板。下方为调整前的验证记录，当前配色与排版见[共用模型菜单](models.md#模型列表图标亮点与悬停描述)。

验证：类型检查与 `git diff --check` 通过。隔离浏览器比较两个实际菜单，普通项鼠标移动触发高亮及键盘焦点底色均为 #F7F9FC，选中背景均为 #F5F2FF，圆角和标题／说明文字色一致；挂载实际工具栏，桌面与 320px 视口相邻按钮边界间距均为 8px、无横向溢出，窄屏仍触发既有图标收起。引用插槽使用同尺寸展示按钮，不测试 Skill／Entity 业务；未跑完整页面联调、业务单测或生产构建。

## 模型与参数弹层投影（2026-12-16）

首页和 AI 对话的模型选择、生成参数弹层通过 `chat-composer-toolbar-popup` 共用无描边外框与模式菜单相同的两层投影：`0 -10px 32px rgba(20,24,40,.12), 0 2px 8px rgba(20,24,40,.06)`。规则位于 `chatComposerToolbar.less`，显式覆盖公共弹层组合进 `box-shadow` 的 1px ring；`ChatComposerModelMenu.tsx` 的聊天和节点入口均添加此样式类；`ChatComposerParameters.tsx` 在聊天入口使用该类，节点入口使用仅包含外框规则的 `canvas-controls-popup`，节点模式和参数弹层也已同步无描边投影，内部控件不变，见[节点模式与参数弹层外框](models.md#节点模式与参数弹层外框2026-12-16)。

此阶段仅修改 Portal 外壳的边框和投影（后续模型选项高亮调整见上节）；原宽度、圆角、字体、选项描边、选中和 hover 配色、滚动、定位与业务回调保持不变。参数组件本次只增加外观类，没有新增独立界面职责、状态或逻辑，不额外拆分其已有参数渲染区域。

验证：类型检查与 `git diff --check` 通过。隔离浏览器挂载实际模型菜单及参数组件，核对聊天弹层无外框 ring 且仅有两层目标投影，宽度仍为 256px／352px，内部参数按钮仍有描边；当时节点入口不带新类并保留原 ring 与阴影（后续节点模型、生成模式与参数弹层均已同步无描边投影）；四个弹层均可打开并通过 Escape 关闭。未连接真实业务接口、未另跑单测或生产构建。

## 模式菜单外观（2026-12-16）

首页与 AI 对话共用 `ChatComposerModeMenu.tsx` 和 `chatComposerModeMenu.less`。弹层最小宽 260px、按最长说明文案自然撑宽、圆角 14px、内边距 6px，白底、无外框和描边光环，使用参考站的两层投影。标题为 13px／700／#1A1D23，说明为 11px／#9AA3B2；原有模式图标增加 28px 浅灰底容器。选项圆角 10px，普通项 hover／键盘高亮为 #F7F9FC；选中项始终为 #F5F2FF，图标底色 #EFE9FF。按用户补充要求隐藏勾选图标，选项间保持 4px 间距，Agent 前保留分隔线与额外留白。说明使用 `white-space: nowrap` 完整显示一行，不省略文案；取消旧勾选区域额外预留的 20px，各项右侧统一为 10px，切换选中项不改变宽度。Agent 使用 16px Tabler `IconSparkles` 星芒图标，菜单项与当前模式按钮一致，图片和视频图标不变。

样式只作用于此菜单 Portal，模型、参数菜单和模式触发按钮不受影响。模式顺序、说明文案、可用性判断、选择回调、自动关闭、键盘操作与原有禁用语义保持不变；无新增状态或独立业务区域，沿用现有小组件。参考色值、字号、投影来自参考站实际 CSS；无边框和隐藏对号以用户要求为准。

验证：类型检查及现有工具栏 8 项测试通过。隔离浏览器挂载实际模式菜单，核对外框、投影、字号、文字颜色、鼠标移动触发的选项高亮、键盘聚焦、选中背景、Enter／点击切换后关闭，以及目录加载时仅 Agent 可选。浏览器鼠标采样的 `:hover` 匹配不稳定，但 Base UI 的 `data-highlighted` 已触发且计算底色正确。隐藏勾选阶段曾实测选中项右侧留白 30px；当前单行说明调整已将其统一为 10px。普通选项间距 4px、Agent 前间距 9px 保持不变。不调用真实模型或生成接口，未做完整首页／画布联调或生产构建。

单行说明与星芒图标补充验证：类型检查通过；隔离浏览器挂载实际组件，在桌面及 320px 视口实测菜单宽 268px，三条说明均为 16px 高、`scrollWidth` 与可见宽度一致，无横向溢出，Agent 菜单项和触发按钮均输出 `tabler-icon-sparkles`。未另跑业务单测或生产构建。

## AI 对话工具栏与首页外观同步（2026-12-16）

AI 对话展开态采用“上传 → 模式 → Skill → 模型 → 参数 → 发送”的顺序，Agent 模式仍隐藏模型与参数。按用户确认，本次不新增 @ 入口；正文已有 @ 引用能力不变。`AiChatDialog.tsx` 通过既有图标插槽传入 16px 回形针与 18px 向上箭头，通过 `afterModeActions` 将原 `CanvasSkillMenu` 放到模式之后。Skill 只显示 16px 分段括号斜线图标，32px 按钮保留 aria-label、title、展开和已选语义；仍使用原目录、选择暂存、确认应用、取消、会话锁和回焦逻辑，只读期间仍允许打开浏览。首页与 AI 对话共同使用 `src/page/components/skills/SkillIcon.tsx`，不复制 SVG 路径。

按钮规则从首页 Less 移入 `chatComposerToolbar.less`，由两处已有 `.chat-composer-toolbar` 共用：附件／Skill 为透明圆形底、可用时 hover 为 #E9EDF3；模式／模型／参数为白色胶囊、hover 为 #EEF0F4，输入区聚焦时分别为 #F3F4F7／#EBEDF2；左侧各按钮间距现统一为 8px。发送按钮保持原渐变，尺寸 34px，可用时 hover 上移 1px。发送、停止及加载图标的状态分支和禁用条件保持原样，运行中仍按原规则允许上传草稿素材。聚焦规则同时限定在首页和 AI 对话输入框，输入锁定时不启用聚焦底色。节点参数控件、Portal 菜单选项、弹窗方向、输入框尺寸和输入框分割线未同步或改变。

仍由既有 `ChatComposerToolbar` 负责布局、`CanvasSkillMenu` 负责自身浮层，无新增业务区域或状态，不拆分 AiChatDialog 的会话协调代码；仅提取跨入口重复的装饰图标。验证：类型检查通过；现有 `ChatComposerToolbar.test.tsx` 8 项与 `useChatReferences.test.tsx` 20 项测试全部通过。隔离浏览器装配实际输入框、工具栏和 CanvasSkillMenu，核对 AI 对话顺序、与首页相同的默认尺寸／圆角／背景、聚焦底色、上传／发送／停止回调各触发一次、停止处理中禁用并显示旋转图标、Skill 浮层可打开及 390px 下无横向溢出。hover 外观由同一组共享 CSS 提供；本轮鼠标 hover 的自动化采样未稳定进入伪状态，不将该采样列为通过项。目录采用隔离错误态、模型采用空目录；未真实上传或发送、未跑生产构建或完整画布页面联调。


首页参数弹层通过 `ChatComposerToolbar.parametersSide` 传递 `bottom` 给 `ChatComposerParameters.side`；共享参数组件默认仍为 `top`，画布和节点不传该选项时行为不变。方向只表示优先位置，继续保留 Base UI 的空间避让。实现与验证见[首页工具栏弹窗优先向下](home-chat.md#首页工具栏弹窗优先向下)。

工具栏为首页提供可选 `afterModeActions` 展示插槽，位于模式按钮后、模型参数前；既有 `extraActions` 位置及其他调用方保持原样。模型参数 fieldset 的 `data-composer-options` 仅供首页局部背景样式定位，沿用原禁用和事件逻辑。排列、样式及验证见[首页引用入口位置与模型参数背景](home-chat.md#首页引用入口位置与模型参数背景)。

共享正文的首页留白由 `ReferenceEditor.tsx` 中仅首页启用的 `home-chat-reference-field` 容器统一承载，占位提示以 `data-reference-placeholder` 定位到同一首行起点，避免只给编辑器添加外边距时光标与提示错行。画布聊天、节点的样式类和事件不变；实现与验证见[首页光标与占位文案对齐](home-chat.md#首页光标与占位文案对齐)。

首页专用图标配置：`ChatUploadButton` 接受可选 `icon`，`ChatComposerToolbar` 将可选 `sendIcon` 透传给 `ChatSendButton` 的空闲发送态；默认仍为 `IconUpload`／`IconSend2`，加载及停止分支保持原样。首页及 AI 对话展开态分别传入回形针与向上箭头，其他调用方保留默认；对应外观和隔离验证见[首页输入框颜色与两个图标](home-chat.md#首页输入框颜色与两个图标2026-12-16)。

## 共用正文编辑器

首页和 AI 对话由 `ChatReferenceEditor.tsx` 接入，节点操作区由 `NodePromptReferenceEditor.tsx` 接入。三处使用 `src/page/components/reference-editor/` 中同一套编辑逻辑，每个挂载的输入框独立持有编辑器实例、选区、撤销记录和候选状态。

| 入口 | 职责 |
| --- | --- |
| `useReferenceEditor.ts` | 创建 Tiptap 实例，处理纯文本粘贴、输入锁、输入法与选区。按光标位置识别最近的 `@` 或 `/`，一次更新交付正文、逐处素材引用和 Skill。 |
| `useReferenceMenu.ts` | 过滤和排序候选，按触发符测量位置，管理键盘高亮和标签插入。候选先处理按键，余下按键交给对应入口。 |
| `ReferenceEditor.tsx`、`ReferenceToken.tsx` | 渲染原有占位、正文、素材标签和 `ChatMaterialMenu`；仅节点渲染 `SkillSlashMenu`，保留节点定位及键盘行为。样式继续使用 `chatReferenceEditor.less` 和实时素材上下文。 |
| `canvaspage/chat/useChatSkillPickerTrigger.ts` | 首页及 AI 对话的新正文触发 `/` 时保留查询选区，通知所属入口打开现有三栏面板；节点不使用此 Hook。 |
| `canvaspage/chat/mention/chatEditorDocument.ts` | 在正文 UTF-16 偏移与编辑器位置间转换。外部回读通过 `syncDocumentWithCaret` 恢复光标，沿用不新增撤销步骤的差量更新。 |

首页和 AI 对话仍按会话身份恢复草稿、注册工具栏 Skill 操作和处理聚焦。文本附件和不可用素材不进入候选。插入标签时独立记录撤销步骤并追加空格。首页保留[独立提交与交接](home-chat.md)，画布会话沿用会话控制器发送。[节点操作区](node-actions.md#节点提示词与共用正文编辑器)单独维护入线、审核、建议和生成操作。

`ChatReferenceEditor.autoFocus` 是可选布尔属性，默认 `true`，仅控制编辑器创建时的自动聚焦，禁用状态下不聚焦；解锁或普通重渲染不触发此行为。首页显式传入 `false`，进入或返回首页时等待用户主动聚焦；画布 AI 对话保留默认值。点击、Tab 导航、工具栏应用 Skill 以及面板展开调用 `focusRef` 的主动聚焦行为不受此开关影响。

多次引用同一来源时，编辑器仍逐处返回 `start`、`end`。会话与节点分别在原有业务边界按身份合并二维 `range`。本次封装不修改请求、持久化结构或生成结果回写。

素材确认后仅关闭 `@` 查询。若插入事务已经识别出仍有效的 `/` 查询，`closeMaterialMenu` 使用最新状态保留查询：首页和 AI 对话交给上文三栏面板，节点继续由小菜单消费后续 Enter。节点输入 `/描述 @` 并选中素材后，有可用 Skill 时 Enter 确认候选，无结果或加载中时 Enter 仍不进入生成。没有 Skill 查询的普通素材插入、普通 Enter 发送、Shift+Enter 换行以及失焦和锁定时关闭查询，均沿用原规则，键盘和鼠标选择一致。

## Chat HTTP 字段命名（2026-12-14）

首次 Chat POST 由 `agentsChatStream` 将顶层字段统一映射为下划线命名，并将引用的单个 `id` 包装为 `ids: [id]`（非空 string[]），不双传引用 id/ids。当前每条引用仍对应一个节点，保持引用顺序、数量、素材对象、生成参数和 range；首页、画布及原请求恢复发送共用该入口。浏览器 `MuseChatRequest`、本地持久化及历史／SSE 字段保留原名，本文其余实现说明中的驼峰字段表示内部数据。完整字段表和 HTTP 示例见 [Chat 入参核查](chat-request-payload.md#chat-http-字段命名2026-12-14)。

## 素材标签禁用鼠标（2026-12-14）

首页、画布会话和节点提示词的内联素材标签共用 `chatReferenceEditor.less`。实际编辑区为 `contenteditable=false` 时，`.chat-reference-token` 及缩略图、名称、审核图标等内部元素统一使用 `cursor: not-allowed`；解锁后选择器不再匹配，恢复各自原来的鼠标样式。仅调整输入框内标签的鼠标展示，沿用现有输入锁、悬停提示、审核状态和引用范围，未修改消息中的引用标签或附件卡行为。

验证：`scripts/material-menu-position.browser.test.ts` 1 项通过，三个主入口均检查标签与全部内部元素的计算样式、标签中心实际命中元素的禁用鼠标，以及解锁后恢复锁定前的样式；继续回归素材菜单定位与点选。差异空白检查通过。本次仅修改 Less，未重跑类型检查或生产构建；浏览器使用隔离素材，未执行真实后端联调。当前模板 GET 返回 HTTP 000，节点字段未变。

## @ 素材菜单跟随触发符（2026-12-14）

按用户最终确认，本次仅调整定位，不新增骨架屏、不设置固定高度，也不人为延迟已有素材。首页、画布会话和节点的 `ChatMaterialMenu` 都由查询起点 `query.at` 映射到编辑器坐标；搜索词增长时仍锚定起始 `@`，前方存在素材／Skill 原子标签时也按正文映射准确定位。首页保留 240px 宽、优先下方；画布会话及节点保留 340px 宽、优先上方，视口边缘保留 8px，空间不足时翻转或收缩。

定位 Hook 从 Skill 目录移到 `src/page/components/useInlineMenuPosition.ts`，由 `@` 与 `/` 共用：素材菜单提供实际内容高度，Skill 继续固定 320px。菜单打开时监听输入区尺寸、滚动与视口变化，并在画布 transform 改变时更新坐标。节点素材菜单改为 Portal，保留节点归属标记、窗口捕获阶段点选与阻止失焦行为；候选分组、名称省略、禁选、键盘选择、引用身份和范围不变。素材来自当前已加入会话／节点的数据，无独立列表请求；加载、上传及缩略图展示沿用现有规则。

普通节点文本域的既有候选展示独立到 `PromptMentionMenu.tsx`，测量 `mentionMetaRef.current.at`，保留原有条目样式、内容高度、220px 最大高度及下方优先，移除父组件重复的定位状态和监听。该独立菜单保留在定位验证脚本中。任务节点的查询与键盘事件现由[共用正文编辑器](#共用正文编辑器)处理，`PromptSection` 负责转交正文与绑定。

本次仅涉及浮层布局，不更改节点结构或接口字段。已核对 `src/api/canvasConfig.ts` 与已有节点模板说明；当前模板 GET 返回 HTTP 000，未取得当前在线响应。

验证：`ChatMenuPlacement.test.tsx`、`inlineSkill.test.tsx`、`SkillAvailability.test.tsx` 共 33 项通过；`scripts/material-menu-position.browser.test.ts` 1 项通过，覆盖首页、画布会话、节点提示词及普通文本域的触发符位置、查询不漂移、原子标签后的坐标、点选与焦点、内容高度、平移缩放、窄屏避让及关闭。`scripts/skill-slash-position.browser.test.ts` 1 项通过，确认共用 Hook 迁移后 Skill 骨架、固定高度、滚动和五入口定位正常；已检查素材菜单桌面与窄屏截图。类型检查、差异空白及文档本地链接检查通过。

浏览器使用隔离页面和本地素材样例，不调用真实生成接口；未进行生产构建或完整登录态画布联调。`scripts/skill-caret.browser.test.ts` 与 `scripts/layering.test.ts` 仅同步新定位参数，未重复执行其完整检查。所有测试沿用 `.test.ts/.test.tsx` 命名及 Git 忽略规则。


## 会话 Skill 内联单选（2026-12-14）

画布会话的 `/` 候选菜单跟随本次触发字符，保留 340px 宽和优先上方展开，可越过会话面板边缘并在窗口内避让；工具栏 Skill 面板仍跟随按钮。实现与验证见 [斜杠菜单跟随触发符](skills.md#斜杠菜单跟随触发符2026-12-14)。 加载采用骨架屏，弹窗固定 320px 高（受 45vh 与可用空间限制），切换加载、少量结果或空结果时不改变高度。

Skill 与行内素材统一为 24px 标签、主题边框及浅灰默认背景，悬停为 `#F5F2FF` 背景／`#C9BFFF` 边框。编辑器原子标签的外层统一行盒高度与基线；Skill 边界的可视光标另用视图装饰对齐普通文字的 18px，输入法组合时恢复原生光标，范围与编辑行为保持不变。颜色和光标验证见 [Skill 内联说明](skills.md#skill-内联单选与范围2026-12-14)。

引用素材候选菜单中的名称使用缩略图后的全部剩余宽度，单行超出后显示末尾省略号；不再复用正文素材标签的 96px 名称上限。候选完整名称仍保留在 title，正文标签尺寸及显示规则不变。

消息气泡的 Skill 标签与输入框共用 `ChatSkillToken`，包括字体、边框、斜杠色块及悬停底色；消息中不传 `onClear`，因此悬停、键盘或触屏均无删除按钮，也无按钮占位。有范围和无范围旧消息保持原定位与回显逻辑。

输入框已取消正文上方的独立 Skill 展示，选择后在正文插入标签；新选择删除旧标签并插入当前光标。`chatSendRequest.ts` 与 `useChatSend.ts` 发送 `skillRefs`，本地消息、待提交快照和历史适配均保留范围。`ChatUserMessageContent` 将 Skill 与 @ 按同一正文坐标渲染，不重复显示历史兼容字段。

字段定义、交互、迁移边界及本轮验证统一见 [Skill 内联单选与范围](skills.md#skill-内联单选与范围2026-12-14)。

## 已删除节点的素材提示（2026-12-14）

`chatMaterialEntrypoints.test.tsx` 核对来源节点删除后展示“节点已删除”、保留引用身份并清除双图预览。该测试和 `chatResourcePreparation.test.tsx` 保留真实的 `EntityEditorProvider`，让[画布主体面板](entity.md#画布主体管理菜单与原位刷新)读取当前编辑状态。主体库的删除操作与画布来源节点删除分别处理。

`ChatReferenceChip` 对没有可用预览的素材使用项目 `Tooltip`／`TooltipTrigger`／`TooltipContent`，替代该分支的浏览器原生 `title`。节点删除后，`useChatReferences` 将派生展示名称直接设为“节点已删除”，提示不再带原文件名或括号；原引用身份及存储的名称保持不变。悬停 200ms 或键盘聚焦显示 shadcn 提示，Escape 可关闭；提示通过 Portal 展示，避免被输入区裁切。原 span 触发元素增加键盘焦点，素材卡尺寸及独立移除按钮不变。

此分支由既有 `canPreview` 判断决定，适用于图片、视频、音频等无可用媒体预览的卡片，不解析名称来判断节点删除，也不新增节点字段或改变删除状态派生逻辑。有预览素材继续使用原媒体浮层；上传失败与审核图标的错误提示仍独立保留。改动集中在现有单卡展示职责，无需拆分组件。

文案简化验证：`useChatReferences.test.tsx` 20 项及差异检查通过，浏览器夹具已同步期望文案，未重新执行浏览器、类型检查或构建。此次只改节点缺失分支的浏览器派生 `label`；对照 `src/api/canvasConfig.ts` 和已有模板样例，节点字段及适配不变。当前模板 GET 返回 HTTP 000，未取得最新响应，不声称已核对当前接口。

验证：TypeScript 检查及 `git diff --check` 通过。`scripts/reference-preview.browser.test.ts` 与 `chatUserMaterials.test.tsx` 共 2 个文件、9 项通过；隔离 Edge 核对无原生 title、悬停显示 shadcn Tooltip、键盘聚焦、Escape 关闭及素材移除，并回归素材条、消息和上游卡片的富文本预览。已查看已删除节点提示截图；浏览器测试使用现有展示数据夹具，未执行真实节点删除／后端联调或生产构建，测试文件仍遵循仓库忽略规则。

## Skill 面板与输入框共用编辑锁（2026-12-14）

`AiChatDialog` 将同一个 `composerLocked = !effectiveChatSessionKey || isSessionSending || transitioning` 同时用于正文输入区、模式选择和 `CanvasSkillMenu`。输入框不可编辑时，Skill 面板仍可搜索、筛选、分页和预览，“使用技能”禁用，关闭始终可用；恢复编辑后可确认当前预览项。写回前仍核对实时会话锁和身份。当前组件边界与验证见[三栏 Skill 面板](skills.md#首页与-ai-会话三栏选择面板2026-12-16)，不改变发送生命周期、素材上传或节点数据。

## 运行状态未确认时保留事务（2026-12-07）

`useChatRunRecovery.ts` 在更新历史、同步首页交接及清理本地事务之前区分运行与明确空闲：只有 `activeRun === null` 才表示空闲；非 null 时必须能识别真实 `runId`，不能使用 `m_ai_` 本地占位身份。字段缺失、非运行值或无法识别身份时，通过现有错误通知提示“运行状态未确认，请重新查询对话记录”，保留原运行指针、取消意图和输入锁，等待后续查询。此分支不发布历史、不触发新的续接或清理现有订阅，也不将本地运行改成结束。

这项判断属于恢复状态转换的前提，不恢复消息、展示字段或整个响应的强校验。接口协议仍定义于 `src/api/museChatProtocol.ts`；`getMemoryContext` 继续直接返回接口数据。合法运行按原逻辑恢复，后续响应明确为 null 时正常清理与解锁。首页重试的时间保护见[重试时间依据](home-chat.md#重试时间依据2026-12-07)，测试范围见[验证记录](../engineering/development.md#恢复状态与重试期限保护2026-12-07)。

## 移除字段校验，直接消费协议数据（2026-12-07）

`museChatProtocol.ts` 仅保留显式 TypeScript 类型，聊天请求、历史、问答与 SSE 不再通过逐字段 Schema 或替代判断函数。已知事件返回原数据，未知事件忽略；不检查字段类型、必填、枚举、数量、格式或范围。类型声明服务于开发，不在运行时验证接口响应，也不裁剪扩展字段。

HTTP/SSE 传输与 JSON 错误保持原链路；消息快照内外身份、历史用户消息 id/runId、resume 的身份及决定／答案二选一继续作为事务保护。事件处理器仍检查所属会话／运行，UI 的问题选择和提交逻辑不变。本地恢复不检查正文、展示字段或引用节点，只保留去重身份、受理证据、提交阶段和锁。取消、落图及保存保护继续执行。

实现与验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。下文历史 Schema、issues 及字段检查描述由本节替代；字段表及示例描述接口协议，不代表前端逐字段校验。Entity 预览约定仍见[主体展示约束](entity.md#entity-不提供媒体预览按钮)。

## 切换模型保留模式（2026-12-03）

`useChatModelSelection.selectModel` 与首页及节点共用手动选择函数，按协议模式键保留目标模型可点的当前模式；缺失、隐藏或置灰时按菜单顺序回退。`choose` 在一次运行态更新内替换模型、模式及目标层参数，同一组合保留编辑值，避免模型已更新而发送仍携带旧参数。运行锁、首页回填保护及素材自动补选生命周期沿用现有实现。完整规则和验证见[模型切换说明](models.md#手动切换模型保留模式2026-12-03)。

## 下划线协议迁移（2026-12-03）

会话素材、@ 候选、历史、首页上传交接及预览读取画布节点下划线字段；UploadedMedia、ChatReferenceMedia 等浏览器展示类型维持自身命名。museAssets 携带原始新节点／上传回执，Chat/SSE 外层契约保持原样。音频目录参数和节点均直接使用 enable_audio，不再做字段映射。审核标记兼容双命名并按当前素材身份回写。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 旧菜单与错误通知包装清理（2026-12-03）

删除没有消费者的旧引用菜单组件，将仍被聊天和节点编辑器共用的 `readChatMentionQuery`／`ChatMentionQuery` 原样迁入 `src/page/canvaspage/chat/mention/chatMentionQuery.ts`。两个编辑器继续使用 `ChatMaterialMenu` 展示候选，本次仅更新查询导入路径，未修改 JSX、焦点、Portal、键盘交互及引用身份／范围规则。

删除仅做空值归一化的错误文本包装，`toastChatError` 直接将非空消息交给公共 toast，保留错误原文、空白及换行，空字符串不弹出。`chatErrorPresentation.test.tsx` 改为调用真实通知入口并断言通知参数，仍保留 ChatBubble 的 HTML 转义和最新 parts 断言。

本次不修改公共上传能力，`MediaUploader` 及其服务、示例和测试继续保留。验证范围与结果见[本轮执行与模型入口清理](runner.md#执行入口收敛2026-12-03)。

## 业务调用链冗余清理（2026-12-03）

`chatRequestPayload.ts` 仅保留输入区模式类型；所选 Skill 的请求构造统一由 `chatSendRequest.ts` 处理。删除只在测试中使用的旧纯文本引用插入函数，界面插入继续使用 共用 `useReferenceMenu` 的 Tiptap 事务。编号、来源身份、UTF-16 范围、文本不生成行内引用以及无范围附件的发送规则保持不变。

`useCanvasChatSession` 不再返回无人读取且固定为 null 的 projectDetail；会话绑定、快照归属、用户作用域和过期响应隔离保持原实现。`useChatSend` 的请求和展示正文都来自原始草稿，引用范围以 offset=0 构造一次，发送侧用独立深拷贝；删除固定 leading、正文查找及不可达的查找失败分支，不修改输入正文或错误处理。结构与验证范围见[Chat 入参说明](chat-request-payload.md#业务调用链清理与验证2026-12-03)。

测试数据准备使用明确的草稿与引用夹具；真实编辑器脚本验证候选、插入、撤销和文本不可选，发送测试覆盖前后空格、Emoji、重复引用、空正文纯附件、完整节点、失败保留输入与请求重试。

## 类型别名清理（2026-12-03）

`museCanvasTypes.ts` 仅保留有消费者的 `MuseCanvasRef`、`MuseCanvasHistoryPage`、`MuseCanvasStreamEvent`、`MuseCanvasTodoItem` 和 `MuseCanvasActiveRun`。已删除无调用的 Question、AskCard、GeneratedAsset、HistoryItem、HistoryRequest、ChatRequest 的 `MuseCanvas` 前缀别名；原始协议类型和对应 Schema 仍由 `museChatProtocol.ts` 提供，历史、SSE 解析和运行恢复行为不变。验证范围见 [类型导出收敛](../engineering/requests.md#类型导出收敛2026-12-03)。

## 事件类型与中文错误提示（2026-12-03）

运行 Store 与流错误展示直接使用 `MuseStreamEvent`，不再引用旧 `AgentsChatStreamEvent`。历史、SSE 与消息快照类型继续从 `museChatProtocol.ts` 推导；旧 DTO 及无人使用的别名已删除，现行校验不放宽。

事件 JSON 损坏、已知事件字段无效、未收到完成事件就断流、会话回执无效，以及确认／回答参数错误均返回中文提示。JSON 错误保留原始异常 `cause`，Schema 错误保留 `details`，原错误回调、连接释放和恢复流程不变；服务端错误正文继续展示，附加标签改为“错误码：”。未知事件仍忽略，不吞掉已知事件错误。验证见 [API 清理验证](../engineering/requests.md#验证范围)。

## 请求入口收敛（2026-12-03）

发送、续接与取消统一由 `src/api/chat.ts` 调用公共 `apiFetch/readApiEnvelope`，各函数直接声明完整同源 URL 和 `X-Agent-Name: muse_canvas`，只使用现行 Muse 协议；删除默认旧后端、`sessionKey/afterSeq` 请求兼容及 `src/api/museCanvas.ts` 转发文件。内部运行态的 `sessionKey` 仍保留，在调用处明确传为接口 `sessionId`，不迁移浏览器恢复数据。`museCanvasRun.ts` 的断线重连和历史接管均直接调用 `agentsChatRunEventsStream` 并传递运行控制器的取消信号。

HTTP 200、SSE 类型、已知事件 Schema、未知事件忽略、60 秒无活动监测、reader 回收及仅 done 正常结束均保留；BFF 失败仍保留业务错误码和运行身份。函数签名、错误分层及本次验证见[请求分支收敛](../engineering/requests.md#请求分支收敛2026-12-03)。本次只收敛请求调用，不改节点、素材、结果或保存格式；已核对现有 `canvasConfig.ts` 和模板说明，当前模板请求返回 HTTP 401，未取得最新在线响应。

## 会话兼容分支与引用辅助清理（2026-12-02）

`chatSessionKey.ts` 仅按当前 `session/projectId/flowId` 校验归属并返回服务端会话 ID，缺少归属或项目／画布不匹配时仍返回空字符串。已删除无人传入的 `tab/lane` 兼容分支、前端会话键拼接及专用类型；两个实际调用入口的参数和身份校验不变。

删除无业务入口的 `museCanvasReferences.ts` 及仅测试其节点类型辅助函数的用例；同名测试文件继续验证 URL 附件不能伪造节点、已有节点复用身份这两项真实引用准备行为。`canvasInsertion.ts` 保留发送时捕获位置与输入落图后的输出锚点更新，删除无调用的 `resolveChatCanvasInsertionScope`。当前审核范围见[人脸审核图标](#人脸审核图标)。验证见[第二轮函数级清理](../engineering/development.md#第二轮函数级冗余清理2026-12-02)。

## 无调用辅助代码清理（2026-12-02）

发送请求仍由首页和画布共用 `buildChatSendRequestPayload`；删除无调用的 `buildMuseCanvasSendRequestPayload` 及其专用类型导入。`attachedDocs.ts` 只保留附件类型、文件分类和大小展示，移除无调用的 `parseAttachedDoc / readFileAsText`。该轮删除没有消费者的候选收集、过滤函数及其辅助声明；后续旧菜单也已删除，查询解析现位于 `chatMentionQuery.ts`，实际菜单由 `ChatMaterialMenu` 提供。

`chatMessageRuntime.ts` 移除无调用的 `patchChatMessageById / readAiChatErrorMessage`；`museRefs.ts` 移除无调用的 `readHistoryMuseRefs` 及专用 schema 导入，保留现有范围生成和正文分片。`chatUserMaterials.ts` 仅删除未消费的 `content` 局部读取；`chatDoneSubmission.test.tsx` 仅删除未使用的 `oldRequestId` 常量，断言及测试时序未改。上述改动不调整历史消息解析、素材审核、发送协议或引用数据结构；代码注释按保留职责维护。验证见[函数级冗余清理](../engineering/development.md#函数级冗余清理2026-12-02)。

## 运行 Store 展示副本清理（2026-11-30）

助手正文、工具、待办仍由消息 `parts` 展示；`liveChatRunStore` 不再维护 `assistantPreview/todoItems/agentTraceItems/toolCallsByTurn` 及其内部 turn 索引，不保留无调用方的完成快照 action。复查后删除无人读取的 `projectId/flowId/assistantMessageId/startedAt/updatedAt/finishedAt/errorMessage`。运行记录仅保留身份和终态，发送锁、中断及迟到事件核对继续使用原身份。`chatRuntimeStore` 的会话身份只由字典键和 `currentSessionId` 提供，不再重复保存 `runtime.sessionKey`。Job 展示只保存关联、状态及错误，结果节点由画布持有；恢复事务、消息历史和分页均保留。

以下是 `runsBySessionKey` 内每条记录的全部字段，均为必填浏览器内存状态，不是接口字段或持久化格式；初始字典为空。

| 字段 | 类型 | 含义、初始值与约束 |
| --- | --- | --- |
| `runId` | `string` | startRun 必传，去空；受理前允许 `''`，initial 绑定真实运行 ID |
| `status` | `'running' \| 'failed' \| 'cancelled' \| 'ended'` | startRun 为 running；failRun 标记 failed，endRun 仅改变 running；无写入方的 succeeded 已删除 |
| `sessionKey` | `string` | startRun 可选输入去空，缺省 `''`；字典键优先使用它，否则使用 runId，无有效键不登记 |
| `requestId` | `string` | 初始 `''`，initial 写入服务端请求 ID，参与迟到事件身份校验 |
| `userMessageId` | `string` | startRun 可选输入去空，缺省 `''`；区分未受理提交，initial 后绑定事件 runId |

`recordEvent` 仅接收 initial；segment 的助手消息身份仍由连接上下文和恢复指针维护，thinking 不再触发仅更新时间的 Store 通知。`failRun(sessionKey)` 只更新阶段，消息错误继续保留，连接、历史和恢复失败通过现有提示组件通知。项目／画布身份仍随发送和恢复上下文传递。旧工具记录类型及无调用方的 `mediaToolStatus.ts` 已删除；其状态判断不再参与展示。消息的 `generatedAssets` 派生数组也已删除，工具资产保留在 `parts[].assets`；正文 `content` 仍有消费者，继续派生。未使用的旧标签页类型及初始化函数一并删除，现行会话初始化不变。

再次复查后，`ChatMessage` 不再声明或保存 `createdAt/kind/turnVerdict/diagnosticFlags`。接口历史的 `createdAt: string` 仍按 [Muse 协议](../../src/api/museChatProtocol.ts) 校验并转换为消息必填 `ts: string`（本地时分文本，空值或无效日期沿用当前时间）；消息不再复制原时间。`index?: number` 仍用于冲突运行消息排序，`phase?: 'thinking' | 'final'` 和 `waiting?: boolean` 仍参与展示；无默认值的可选字段由消息创建或事件更新。工具片段自身的 `kind` 和 API 的同名协议字段均不受此次浏览器状态清理影响。

聊天面板移除无效的 `clearCreationSession` 参数及依赖，展开焦点时序不变；上传移除无人读取的反馈来源，错误与结果继续由逐项回执提供。具体范围与验证见[状态目录](../engineering/state-stores.md#无消费者状态清理2026-11-30)。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

## 素材类型图标与节点一致

Entity 图片展示中的人脸审核通过图标为 16px，具体边界见 [Entity 图片展示](canvas-entity-results.md)。引用区、输入框及历史消息现已关闭内容与名称浮层，不再挂载 `ChatReferencePreview`。

首页和 AI 对话共用的 `ChatReferenceChip`、正文引用标签 `ReferenceToken` 与 `ChatMaterialMenu` 在无缩略图时使用 `CanvasNodeKindIcon`，按类型读取与节点相同的 `node_types[].icon`。视频按当前配置显示胶片图标，文本、图片、音频和 Entity 也由配置决定；缺失或未知配置不另补图标。素材图片、预览、审核、删除、引用身份及提交数据保持原逻辑。图标通过 `src/components/TablerIcon.tsx` 按官方名称解析，不维护业务映射或白名单；规则与样例依据见[节点类型图标来源](canvas-config.md#节点类型图标来源)。本次只替换既有展示叶子，复用已有组件职责，未拆分编辑器状态或菜单事件。

验证：`mediaToolbar.test.tsx`、`chatUserMaterials.test.tsx`、`ChatReferencePreview.test.tsx`、`editorLoading.test.tsx` 与 `nodePromptReferenceHistory.test.tsx` 五文件共 47 项通过，覆盖既有素材展示、预览、输入锁与引用编辑行为；`npm run typecheck`、`git diff --check` 通过。源码核对四处引用入口已删除独立类型图标映射，统一读取与节点相同的配置和解析函数；未进行浏览器视觉检查、生产构建或在线配置联调，不将既有行为测试等同于页面视觉验收。

## 发送按钮统一外观

首页与画布展开态通过 `ChatComposerToolbar`、折叠态通过 `ChatCompactEntry` 共用 `src/page/canvaspage/chat/ChatSendButton.tsx`。该组件负责发送／停止按钮的图标、提示、禁用和按状态切换的配色；会话状态及发送／停止回调仍由原调用方管理。此次将两处具有独立操作职责的按钮区域抽出，不新增状态源。发送按钮使用 `rounded-full` 全圆外形和 `IconSend2` 纸飞机图标；节点操作区的 `ControlChips` 保留相同发送外形和图标，节点运行逻辑不在本次范围。图标作为装饰隐藏于无障碍树，按钮保留操作名称与键盘焦点反馈。

发送态背景为左上粉红 `#ff4f87` 到右下珊瑚红 `#ff876e` 的线性渐变，图标为白色；可用时 hover 亮度为 95%。聊天按钮运行中改为 `#eef0f4` 灰底与黑色图标，并将基础按钮已有的 1px 透明边框改为相近的 `#dfe3e9` 灰色；按钮外部尺寸不变，键盘聚焦仍使用既有焦点边框。hover 背景为 `#e9edf3`，禁用时 hover 保持原灰底；展开态与折叠态共用此配色。可点击停止时保持正常不透明度，仅禁用时降低透明度。此配色不改变全局主题色。

展开态与折叠态在 `sending=true` 且未处理停止请求时显示黑色实心方形 `IconPlayerStopFilled`，提示和无障碍名称均为“停止生成”，点击沿用 `onStop` 中断本轮生成，不提供暂停后继续。`sending && stopping` 时保留灰底黑色配色，显示单个 16×16px 加载圆环、提示“正在停止”、禁用按钮并设置 `aria-busy=true`；运行结束后恢复发送图标，是否可发送仍由 `canSend` 决定。首页继续通过 `sendLoading=true` 表示发送准备／等待受理，显示圆环并禁用，不新增停止入口。

共用按钮保持 32px 圆形、Grid 居中及零内边距，加载 SVG 以自身盒中心旋转并保留 25% 不透明度的完整底圈；减少动态效果偏好下停止旋转。不使用 `AppButton.loading` 额外插入图标，停止事务、取消接口、输入锁和会话终态判定均沿用原逻辑。

灰底黑色停止按钮验证：`ChatComposerToolbar.test.tsx` 现有 8 项通过。隔离 Edge 挂载真实 `ChatSendButton`、主题及工具栏样式，核对展开态 34px／折叠态 32px 下的灰底黑色方形图标、悬停灰色、鼠标／键盘停止回调、停止请求中禁用及单个黑色加载图标、结束后发送渐变与首页发送加载态，全部通过；系统深色偏好下仍为浅色，页面异常为 0。已查看 `artifacts/chat-stop-style/gray-stop.png`，临时验证脚本的括号错误修正后重跑通过。源码差异空白、UTF-8 和本地文档链接检查通过。本次仅调整现有按钮的状态配色及中文注释，无新增状态或拆分职责；未执行生产构建或真实后端联调。

细边框补充验证：复用上述隔离 Edge 检查，展开与折叠按钮的非聚焦边框均为 1px、`rgb(223, 227, 233)`，外部尺寸仍为 34px／32px；灰底黑图标、悬停、点击、停止加载和发送态恢复均通过，页面异常为 0。已查看 `artifacts/chat-stop-style/border-stop.png`。本次只增加停止态边框颜色及维护中文注释，未新增组件职责或重跑单元测试、生产构建、真实后端联调。

2026-12-11 方形停止图标验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过；使用已安装 esbuild 打包实际 `ChatSendButton` 后，经 React 静态渲染检查可发送、生成中、停止请求中、结束后不可发送及首页发送加载共 5 种状态，图标、无障碍名称、禁用、忙碌标记和单图标数量均通过。未新增测试文件。隔离 Edge 页面导航超时，未完成浏览器视觉／点击验收；未运行生产构建或真实生成接口联调。

居中修正验证：`ChatComposerToolbar.test.tsx` 共 8 项通过，覆盖单个加载图标、忙碌／禁用状态以及发送、停止切换；TypeScript 检查通过。隔离 Edge 使用按钮 JSX 和编译后的真实主题样式，检查三种加载状态在 0／125／250／500／750ms 的旋转中心，水平和垂直偏移均小于 0.01px。未做完整页面或真实生成接口联调，未运行生产构建。

此前全圆与图标调整验证：`ChatComposerToolbar.test.tsx` 与 `nodes/mediaToolbar.test.tsx` 两文件共 37 项通过，`git diff --check` 通过；核查首页样式已无发送按钮圆角覆盖。未执行浏览器页面验证、生产构建或真实发送联调。后续渐变色调整单独检查样式与文档一致性及差异格式，不将此前测试作为渐变样式的浏览器验证。

## 输入框加载时的统一锁定

展开态对话输入框在可编辑且内部获得焦点时，由 `ChatComposer.tsx` 的 `focus-within` 样式显示 1px `#FF4F8E` 粉红线框，色值取自参考图；替换原 2px 浅紫光圈，失焦后恢复普通卡片线框。禁用时不挂载焦点类，工具栏获得焦点也不会突出输入框。仅修改既有输入卡片的样式与注释，无新增状态或独立界面职责，保留当前组件拆分；首页继续使用 `homeChatComposer.less` 的独立外框覆盖，不修改节点提示词或全局主题。

焦点线框验证：运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/ChatComposer.test.tsx scripts/chat-input-disabled.browser.test.ts`，输入卡片 2 项测试通过，隔离浏览器用例在 60 秒超时，整体命令退出 1，未完成浏览器验收。使用已安装的 `@tailwindcss/node` 编译真实主题入口和焦点类，确认生成 1px、`#FF4F8E` 规则；`git diff --check` 通过。未运行全量类型检查或生产构建。

首页、AI 对话展开态与节点提示词共用 `.chat-reference-editor[aria-disabled='true']` 样式，加载锁定时正文与行内引用名称使用 `--muted-foreground`，保留已有内容。共用 `useReferenceEditor` 在布局副作用中关闭 Tiptap 编辑、设置 `aria-disabled` 和 `tabindex=-1`、撤销已有焦点并关闭候选菜单；锁定期间拦截重新聚焦和编辑快捷键，节点提示词建议也不可点击或通过 Tab 应用。解除锁定恢复编辑与正常文字颜色，不主动抢回焦点。AI 对话紧凑态沿用原生 textarea 的 `disabled` 与 `disabled:text-muted-foreground`。

只统一输入框的展示与交互，各入口继续使用原有业务锁：首页为准备提交／审核／等待受理及受理不明，AI 对话为无有效会话／运行中／会话切换，节点为审核／提交／排队／运行或只读画布。单独上传仍按既有规则处理，AI 对话停止按钮与素材条保持各自状态。禁用标记只在浏览器 DOM 中使用，不进入节点、会话请求或持久化数据。

本次复用现有编辑器职责与样式，无需新增组件或状态源。定向验证入口为 `src/page/canvaspage/chat/editorLoading.test.tsx`，覆盖三个入口的真实编辑器加载切换、原文与引用保留、删除及粘贴拦截、快捷键与恢复编辑；它不代表真实后端生成验收。

`ReferenceToken` 从现有 `MaterialContext` 读取素材，响应名称、预览与审核状态更新；标签已取消独立删除按钮，加载锁定由编辑器自身的 editable、DOM 属性和按键拦截继续保证。Context 仍保留已有浏览器结构：`materials: ChatMaterial[]` 必填，默认为空数组；`disabled: boolean` 必填，默认 `false`，由首页／会话的 `disabled` 或节点的 `readOnly` 传入，没有独立状态源，不新增持久化字段。

2026-11-27 验证：`editorLoading.test.tsx`、`ChatComposerToolbar.test.tsx`、`nodes/mediaToolbar.test.tsx`、`nodes/nodePromptReferenceHistory.test.tsx` 与 `mainpage/useHomeChatComposer.test.tsx` 共 5 文件 59 项通过，`npm run typecheck` 通过。新增测试受仓库 `*.test.tsx` 忽略规则管理，仅为本地验证文件。隔离 Edge 在 1100px 验证三个真实编辑器加载后的正文与引用文字均为 `rgb(113, 113, 122)`（当前 `--muted-foreground`）、禁止输入和引用删除、候选隐藏、恢复原色与编辑、草稿保留；390px 补查三入口禁用标记，无页面异常。临时入口首次因 Vite 基址不匹配超时，修正验证入口后通过并清理。本轮未执行生产构建或真实后端生成，不将组件隔离检查视为完整页面联调。

## 未使用声明清理（2026-11-27）

聊天控制器删除未使用的画布 Store 与模型目录 Store 导入，素材落图准备删除未使用的 `Node` 类型导入，流处理删除闲置的 `ABORTED_TEXT` 常量。会话恢复、订阅、取消提示、素材落图和请求正文仍由原有调用链负责；没有删除 Store 实现或跨文件导出。相关测试仅清理未使用的 React 默认导入，保留 `act` 等实际引用和原有断言，验证范围见[安全清理验证](../engineering/development.md#安全清理未使用声明2026-11-27)。

## 与节点提示词共用的引用预览

正文引用标签复用 `ReferenceToken` 与 `ChatReferencePreview`，按实时素材池的 `previewUrl` 展示图片、Entity 主图或视频；统一取消标签外层原生 `title`，避免悬停预览与浏览器文件名提示重叠。缺少地址仍由现有 `Hint` 显示名称。画布提示词现在也传入已有原素材地址，交互与会话正文一致，详见[提示词引用标签的悬停预览](node-actions.md#提示词引用标签的悬停预览)。本次不改变发送、删除或持久化协议。

## 素材候选分类

分类横线移除（2026-12-17）：`ChatMaterialMenu.tsx` 将后续分组标题的顶部边框颜色改为透明，保留原有 1px 占位、上边距和内边距。首页、AI 对话和节点同步不显示分类横线，标题、候选内容、菜单外框、尺寸及交互均不变。

横线验证：隔离 Edge 挂载真实共用菜单和项目样式，检查各后续分组顶部边框透明且仍占 1px；临时切换边框颜色前后，分组位置和尺寸完全一致。原 20px／24px 缩略图、32px／36px 行高及 12px 图标留白保持不变，页面运行异常为 0；已查看 `artifacts/mention-no-divider/chat-1100.png`。UTF-8 与 `git diff --check` 通过；仅修改样式，未重复运行单元测试、类型检查、生产构建或完整页面联调。

标题文案更新（2026-12-17）：共用菜单将图片／视频分组标题改为“添加参考”，Entity 分组标题改为“Entity 主体”。仅修改显示文字，右侧 `Entity` 小标签、分类内容与顺序、样式及引用行为均不变；无需新增组件或改变数据协议。

标题验证：同步既有 `ChatMaterialGroups.test.tsx` 的标题及无障碍描述断言，首页、AI 对话和节点 3 项测试通过，保留右侧 `Entity` 标签、搜索、混排及选择身份检查。UTF-8 与 `git diff --check` 通过；本次仅替换文案，未重跑浏览器、类型检查或生产构建。

首页、AI 对话及 Node 节点提示词共用 `mention/ChatMaterialMenu.tsx`，候选标题按 **Entity 主体 → 添加参考 → 音频** 排列（“添加参考”包含图片和视频）；允许文本候选的入口继续在末尾显示“文档”。图片与视频合为一个分类，只显示一次标题，不再按真实媒体类型分段；组内保留候选原有的图片／视频混排顺序。仅有候选的分组显示标题，组间不绘制分隔线，保留原有间距；名称搜索后仍按同一顺序展示，空组隐藏，无匹配时沿用原空态。当前缩略图、右侧类型标识、名称省略及灰蓝高亮见[素材菜单紧凑间距](#-素材菜单紧凑间距2026-12-17)，各入口定位保持原规则。

`chatMentionMaterials.ts` 的 `getChatMaterialGroup` 将 `image`／`video` 映射为仅供菜单使用的 `media` 分组键，其他类型保持自己的分组键；`sortChatMaterialCandidates` 仅对过滤后的候选副本按分组稳定排序，同组保留原始顺序。标题判断、DOM 分组 ID 与 `aria-describedby` 使用同一分组键，即使搜索后只剩图片或只剩视频，也显示“添加参考”且描述指向有效标题。`media` 不写入素材对象、节点或持久化数据；右侧类型图标、引用标签及提交仍读取原 `image`／`video`，完整素材池、同名编号及引用身份不重排。共用编辑器以同一排序数组驱动菜单、鼠标和键盘索引，标题不参与上下键选择；Enter／Tab 确认、Escape 关闭。三入口均不截取前 12 项，超过可见高度后滚动展示。节点候选仍只取直接入线的有效素材，并纳入已有音频结果，详见[节点候选分类](node-actions.md#节点候选分类)。

图片与视频合并（2026-12-17）：仅修改候选分组、显示顺序与分组描述关联，保留紧凑尺寸、右侧标识、灰蓝高亮、搜索匹配规则和选中后的引用写入。沿用独立菜单与已有素材工具文件，无需新增组件或状态。已核对 `src/api/canvasConfig.ts`、既有模板样例和[节点结构说明](canvas-config.md#画布节点结构核对依据)；当前模板 GET 仍被本机代理拒绝（HTTP 000），未核对当前在线响应，不改变节点字段及结果适配。

合并阶段验证（标题改名前）：`ChatMaterialGroups.test.tsx`、`ChatMenuPlacement.test.tsx`、`chatMentionMaterials.test.ts` 共 3 个文件、16 项通过。三入口挂载真实编辑器，验证视频／图片／视频按原序混排且只有一个“图片与视频”标题、16 个候选不截断、键盘分别选中真实视频和图片类型、音频跨组选择、Entity 标识点选、搜索后仅剩单类媒体时的标题及有效分组描述、空结果、Escape 和原素材池不变。类型检查、UTF-8 与 `git diff --check` 通过。此次未重跑浏览器视觉检查、生产构建或真实后端联调；此前独立分类的浏览器记录不作为本轮混排视觉验收结果。

本次检查了共用菜单与编辑器的职责边界：分组展示留在已有独立菜单，纯排序放入已有素材工具；节点编辑器仅接入排序并取消截断，没有新增独立业务区域，因此不拆分其原有编辑器生命周期。当前模板 GET 被本机代理拒绝（HTTP 000），未核对最新响应；依据 `src/api/canvasConfig.ts` 与[现有节点结构说明](canvas-config.md#画布节点结构核对依据)检查边界。本次不改变节点结构、结果字段或持久化格式。

早期独立分类验证：`node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；定向执行 `ChatMaterialGroups.test.tsx`、`ChatMenuPlacement.test.tsx`、`chatMentionMaterials.test.ts`、`mediaToolbar.test.tsx`、`nodePromptReferenceHistory.test.tsx` 和 `canvasMediaGeneration.test.ts`，去重计 6 个文件、82 项通过。新增分组测试挂载三入口真实编辑器，检查分组顺序、组内稳定顺序、搜索隐藏空组、16 项不截断、跨组 Enter／Tab、鼠标选择、Escape、音频绑定和原素材池不变；该新增测试遵循现有 `.gitignore`，仅保留本地，未强制加入版本控制。

隔离 Edge 使用真实共用菜单与样式，在首页／AI 对话／节点三种定位及 1000px／390px 视口下检查标题顺序、浮层边界和滚动后音频选择，6 种组合通过，无页面异常；截图位于 `artifacts/mention-groups-*.png`。浏览器检查使用临时菜单夹具，未覆盖完整业务页面或真实后端，临时夹具和服务已清理；本次未执行生产构建。

## 引用素材候选高亮

以下为此前浅紫色高亮的实现与验证记录。当前候选已经按参考页改为灰蓝底、深色名称，并增加右侧标识，具体规则见[素材菜单紧凑间距](#-素材菜单紧凑间距2026-12-17)；标题的字号、字重及浅灰蓝颜色仍保留。

共用菜单顶部“引用素材”标题为 12px、`#9AA3B2` 浅灰蓝色，色值取自参考截图；保留原 `strong` 字重和 20px 行高，标题区域的内边距、位置及其他内容不变。节点、AI 对话和首页同步使用。此次只更新标题样式与中文职责注释，静态核对选择器及 `git diff --check` 通过，未重跑单测或浏览器检查。

`mention/ChatMaterialMenu.tsx` 的可用候选在鼠标悬停或键盘选中（`aria-selected=true`）时，背景使用 `#EFE9FF`，名称及下方类型文字使用 `#7B5BFF`，色值取自本次参考截图。未高亮时保留原文字颜色；禁用项不应用可用项的高亮样式，原禁用透明度和原因文案保留。节点、AI 对话和首页共用此候选组件，保持同样的高亮反馈。

仅调整既有行样式，保留字号、字重、布局、定位、缩略图、点击捕获、键盘选择和滚动行为；不新增组件或状态，不改素材数据及节点协议。

本轮验证：`mediaToolbar.test.tsx` 与 `textReferences.test.tsx` 共 35 项及 `git diff --check` 通过。内存验证页在独立 Edge 中挂载真实候选组件和项目样式，实测 Entity／图片候选的背景、名称和类型文字计算颜色，覆盖移出后恢复、仍选中时保持高亮、禁用项不高亮；无页面异常。业务请求全部拦截，验证结束关闭本轮浏览器和 Vite 服务；不等同完整页面或真实素材接口联调，未执行生产构建或类型检查。

## 模式、模型和参数入口配色

AI 会话和首页共用模型入口。入口图标在收起和展开时均保留图片原色，背景透明，名称、箭头和按钮悬停反馈沿用原样。列表选中行的紫色图标保留白色底框，悬停、键盘高亮或选中时显示说明，见[模型列表图标、亮点与悬停描述](models.md#模型列表图标亮点与悬停描述)。

AI 对话与首页的模式、模型和参数入口恢复原有按钮配色和字重：`ChatComposerToolbar` 不再为这些入口覆盖灰蓝颜色或 `font-normal`，沿用各按钮及基础组件样式。节点入口仍保留独立的灰蓝配色和正常字重。此前参数弹层间距、底部素材限制及其他交互不变；本次仅移除工具条样式覆盖，无新增组件或状态。

恢复验证：核对 `ChatComposerToolbar.tsx` 已与本轮配色调整前的 Git 基线一致，节点专用样式仍保留，`git diff --check` 通过。本次未重跑单测、类型检查、构建或浏览器视觉验收；不涉及节点结构和接口数据。

## 生成参数线框按钮

生成参数弹层的时长滑杆使用选项的紫色 `#805AFD`。已选轨道和滑块描边为实色，悬停、按下及键盘聚焦时的外圈沿用 50% 透明度。未选轨道、白色滑块中心、秒数文字和其他滑杆保持原样。

节点、AI 对话和首页的参数标题到选项／时长滑块统一使用 8px 间距：共用 `CatalogParameterControl` 的两种 `fieldset` 均为 `pt-2`，取消原 `space-y-*` 与顶部内边距叠加。仅收紧组内标题间距，参数组之间、选项之间和底部素材限制分割线的间距保持原值。复用现有独立参数控件，无新增状态或拆分职责。

标题间距调整验证：`ChatComposerParameters.test.tsx`、`CanvasNodeModelControls.test.tsx` 共 22 项及 `git diff --check` 通过；核对首页 `HomeChatComposer` → `ChatComposerToolbar` → `ChatComposerParameters` 共用链路。本轮仅修改样式类和注释，未重跑类型检查、生产构建或浏览器视觉验收，不涉及节点字段及模板协议。

参数弹层中的“素材限制”已移到全部控件和空参数提示下方，并增加顶部分割线；无素材限制时不留分割线。首页、AI 对话与节点共用该调整，有模式的视频节点也显示当前模式限制，接口文案不变，详见[参数弹层底部素材限制](models.md#参数弹层底部素材限制)。

首页、AI 对话与画布节点共用 [ChatComposerParameters.tsx](../../src/page/canvaspage/chat/ChatComposerParameters.tsx)。分组标题为 11.5px、字重 600，底部素材限制为 11px、字重 400，两者均用 `#9AA3B2`。模式、分辨率、音频等单选项为 12px，画面比例为 11px，选项字重均为 600。

[chatComposerToolbar.less](../../src/page/canvaspage/chat/chatComposerToolbar.less) 仅对 `.generation-parameter-choices` 内的按钮应用以下颜色。比例线框和自适应图标跟随文字色。保留 1px 描边和 10px 圆角，鼠标移到已选项时仍显示选中色。全局主题与其他 `ChoiceGroup` 保持原样。

| 状态 | 文字及图标 | 边框 | 背景 |
| --- | --- | --- | --- |
| 默认 | `#4A5160` | `#E4E8EE` | 白色 |
| 可用且未选中时悬停 | `#1A1D23` | `#805AFD` 42% | 白色 |
| 选中 | `#6B45E0` | `#805AFD` 55% | `#805AFD` 12% |

首页和 AI 对话参数弹窗顶部的模式按钮与分辨率、音频等单行选项共用 `singleLineChoiceClasses`，选中、未选中及禁用时均高 32px。画布节点通过 `separateCapability` 单独展示模式菜单，参数弹窗不重复显示模式行。

高度回归使用本地 `scripts/model-menu-appearance.browser.test.ts` 的视频模型样例。隔离 Edge 复现了修改前模式按钮高 28px 的差异，修改后核对三种模式状态、分辨率和音频按钮均为 32px，节点参数弹窗没有内嵌模式行。两项浏览器用例和 43 项组件测试通过。

画面比例每行五列，按钮高 54px，间距 6px，线框图标在上、文案在下，自适应显示四角图标。连续时长仍使用滑块。保留接口选项原值、固定值禁用及三个入口展示自适应比例的规则。

参数弹窗字体与配色验证使用 `scripts/model-menu-appearance.browser.test.ts` 的“三处生成参数弹窗”用例。隔离 Edge 加载真实工具栏和本地模型样例，分别核对首页、AI 对话与节点的计算样式、选中项悬停、比例图标和按钮尺寸，并在 390px 视口检查弹窗边界及横向溢出。该用例、61 项定向单测及排除测试文件的源码类型检查通过。当时完整类型检查有其他测试文件报错。后续模型菜单用例及两处弹窗的回归结果见[共用模型菜单](models.md#模型列表图标亮点与悬停描述)。

已核对 `src/api/canvasConfig.ts` 和[节点模板依据](canvas-config.md#画布节点结构核对依据)。本轮请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得当前模板内容。样式仅消费现有选中状态，未修改节点结构、生成载荷或持久化。

此前线框布局验证（2026-11-27）：`npm run typecheck`、参数组件与节点模型控件定向测试共 21 项、`git diff --check` 通过；独立 Edge 加载真实共用组件，检查 1px 描边、54px 比例按钮、10px 圆角、选中切换及悬停保持、固定值禁用和 390px 窄屏边界通过。使用隔离模型数据，未做三个完整页面的真实后端联调或生产构建。当时模板 GET 因本机代理连接失败返回 HTTP 000。

## 会话内容的收起与展开动效

“询问”和“思考完成”等活动摘要共用 [`aiChatPanel.less`](../../src/page/canvaspage/chat/aiChatPanel.less) 中的 300ms 缓出过渡。鼠标点击或按 Enter、空格切换时，标题和上方文案保持原位，内容高度和透明度同步变化，箭头旋转，下方消息随内容高度移动。问答卡的间距、边框和内边距一起收起。面板使用 Base UI 测得的 `--collapsible-panel-height`，展开结束后恢复自然高度，适应文字更新和窗口宽度变化。

收起只隐藏当前标题下的详情。无论消息不足一屏、刚好满屏、已贴底还是正在上翻，抽屉高度、输入框和悬浮任务栏的位置都不随详情开合改变。下方消息自然补位，空出的空间留在消息区。

[`useChatMessageAutoScroll.ts`](../../src/page/canvaspage/chat/useChatMessageAutoScroll.ts) 捕获折叠标题的点击后，在 [`ChatMessageList.tsx`](../../src/page/canvaspage/chat/ChatMessageList.tsx) 的消息外层设置临时最小高度 `scrollTop + clientHeight`，同时暂停浏览器滚动锚定和自动贴底，包括点击前已排队的滚动帧。这样内容变短时浏览器仍能保留原滚动位置。`ResizeObserver` 观察内层 `.tc-ai-chat__messages` 的自然高度，包含为悬浮任务预留的内边距。

[chatScroll.ts](../../src/page/canvaspage/chat/chatScroll.ts) 负责计算消息变化标识、判断触底和监听主动上翻。每次绑定返回对应的解绑函数，视口更换或卸载时一并移除视口及相邻滚动条的监听。滚动帧、折叠占位和历史前插位置仍由 Hook 维护。

[`ChatTaskWorkspace.tsx`](../../src/page/canvaspage/chat/ChatTaskWorkspace.tsx) 将任务栏固定在输入框上方。[`chatTaskDock.less`](../../src/page/canvaspage/chat/chatTaskDock.less) 仅按任务栏占用的空间设置消息区底部内边距和键盘聚焦时的滚动留白。向上拖动滚动条时逐步释放消息区临时占位，距底部仍在 8px 内也不会中途拉回。动效结束后新消息按原跟随偏好滚动，手动回到底部或主动发送可恢复跟随。切换会话或卸载时清理占位。

[useChatDisclosures.ts](../../src/page/canvaspage/chat/useChatDisclosures.ts) 按消息首次进入列表的来源决定思考、技能、工具详情、问答记录和当前步骤浮层的初始状态。**历史消息默认收起，新增消息默认展开，之后只由用户手动切换。** 发送下一条消息、追加文字、回复结束或恢复订阅都不改变已有详情的开合。待回答表单、生成清单和助手正式正文不参与折叠。

首次加载和加载更早消息时，[历史转换](../../src/page/canvaspage/chat/museCanvasAdapter.ts)标记助手消息的来源。[后台同步](../../src/page/canvaspage/chat/chatMessageState.ts)按消息 ID 保留已有来源。汇总到轮末的工具提示仍按原片段的 `message_id` 判断。[待确认计划](#会话步骤条与任务卡取消)的按钮权限变化不触发开合，缺少原消息的 `runId` 时展开后可看到置灰的按钮。

[抽屉组件](../../src/page/canvaspage/chat/AiChatDialog.tsx) 在消息列表外保存本次访问的选择。手动收起后追加文字、切换状态、恢复同一轮、关闭再打开抽屉都不会自动展开。用户可随时再次展开。刷新或离开项目卸载后重新按默认规则展示。状态仅在浏览器内存中使用，不写入请求、历史消息或本地存储。

| 浏览器状态 | 类型和初始值 | 使用方式 |
| --- | --- | --- |
| [`ChatMessage.fromHistory`](../../src/stores/chatRuntimeStore.ts) | 可选 `boolean`，缺省按 `false` 处理 | 历史载入的助手消息为 `true`，例如 `{ id: "message-a", role: "assistant", content: "", ts: "10:30", fromHistory: true }`。本次新增的消息省略此字段。仅在浏览器运行态使用，不修改接口或公开片段。 |
| `choices` | `Record<string, boolean>`，初始 `{}` | 仅记录手动选择，`true` 展开，`false` 收起，缺项按默认规则处理。键为会话、轮次、片段类型和位置组成的 JSON 数组字符串。活动与问答用消息 ID 和片段序号定位，步骤用计划 ID 定位。 |
| `askRecords` | 可选 `Record<string, MuseAnswers>`，初始未设置 | 仅在“提交回答”受理后保存已提交答案，键为会话、轮次、动作 ID 组成的 JSON 数组字符串。仅供本次访问中等待服务端终态时回看，重开抽屉仍可用。取消和直接发送均不缓存草稿。状态不参与请求或持久化。 |

例如手动收起思考详情时，以 `JSON.stringify(["session-a", "run-1", "thinking", ["message-a", 0]])` 为键保存 `false`。同一轮计划示例键为 `JSON.stringify(["session-a", "run-1", "card.todo_list", "plan-a"])`。

提交受理后的记录示例为 `askRecords[JSON.stringify(["session-a", "run-1", "action-a"])] = { site: "shop", style: null }`。值沿用 [`MuseAnswers`](../../src/api/museChatProtocol.ts)，题号缺失、字符串及 `null` 的含义见[逐题跳过](#问询卡逐题跳过)。刷新页面或卸载对话框后，根据服务端返回的卡片和消息顺序重新判断[问询记录](#继续发送或取消后的问询记录)。

本地回归入口为 `chatDisclosure.test.tsx`、`useChatMessageAutoScroll.test.tsx` 和 `scripts/chat-disclosure.browser.test.ts`。前两者覆盖历史前插、运行续接、手动开合、同计划换消息、待确认权限和上翻阅读。隔离 Edge 用例在 678px 常规动效和 390px 减少动态效果下，逐帧对比贴底收起时的抽屉、输入区、任务栏和标题位置，并检查键盘焦点、增量更新、重开抽屉和刷新。浏览器用例注入会话数据，不访问真实业务服务。这些本地测试按仓库规则由 Git 忽略。

[`TodoProgressCard.tsx`](../../src/page/canvaspage/chat/TodoProgressCard.tsx) 的任务步骤浮层按相同节奏从任务按钮一侧展开，向下弹出时反向显示。浮层只改变可见范围和透明度，保留完整尺寸用于定位和列表滚动。系统偏好减少动态效果时，以上内容和箭头直接切换。会话窗口本身和输入框菜单的开关方式保持原样。

## 继续发送或取消后的问询记录

点击“取消”且请求已受理，或未提交回答就直接发送新消息时，旧问询在原位置展开为可折叠的“询问”记录。保留全部题目和顺序，**每题都显示“未回答”**。即使已经全部选好、填写了自定义内容或点过“跳过”，收起再展开、重开抽屉或加载已取消的历史记录后仍显示“未回答”。选项、输入框、翻页和操作按钮一起移除。主动取消沿用[问询取消请求](#待回答问答卡的取消按钮)。新消息独立发送，不填入答案，也不触发旧问询的 `/resume` 或整轮停止。

[`lastAskBoundary`](../../src/page/canvaspage/chat/askUserPrompt.ts) 按当前会话的消息顺序找出最后一条有效用户消息。[消息列表](../../src/page/canvaspage/chat/ChatMessageList.tsx)和[输入区控制器](../../src/page/canvaspage/chat/useAiChatDialogController.ts)共用该判断，实时入列和历史加载都适用。新消息入列后立即结束此前问询的交互和待答提示。若在受理前明确失败或取消，原问询仍待答且允许操作时可继续填写。单独追加助手内容或切换运行指针不会结束问询。[提交处理](../../src/page/canvaspage/chat/useChatAskSubmission.ts)在取得会话锁后再次核对位置，防止旧问询的提交或取消迟到。[生成清单](#继续发送后的生成任务卡片)共用该消息顺序判断，计划权限保持不变。

[`MuseToolPartCard`](../../src/page/canvaspage/chat/MuseToolPartCard.tsx) 根据原卡状态、动作受理情况和后续发言决定如何展示。[表单](../../src/page/canvaspage/chat/AskUserPendingCard.tsx)保留草稿，发送失败恢复同一问询时[逐题合并](../../src/page/canvaspage/chat/askUserQuestions.ts)发生变化的预填值，重复返回的旧值不会覆盖用户改答。从表单切换到[摘要](../../src/page/canvaspage/chat/AskUserSummaryCard.tsx)时沿用原消息的[开合规则](#会话内容的收起与展开动效)。下表中的 `history` 仅为组件可选属性，未设置时按待答卡的权限展示表单或“等待回答”。不改写消息 `parts` 或接口数据。

| `history` 取值 | 适用场景 | 摘要内容 |
| --- | --- | --- |
| `unanswered` | 主动取消已受理、服务端返回 `cancelled`，或未提交就继续发送 | 每题显示“未回答”。即使已取消的卡片带有 `answers`，也不回显答案或“已跳过”。 |
| `submitted` | 原卡仍为 `awaiting`，“提交回答”已受理 | 显示已提交的选项标签、自填内容和“已跳过”。之后再发消息也保留记录。重开抽屉时只读取同一动作已提交的答案。 |
| `record` | 服务端返回 `answered` | 只展示服务端答案，缺少题号时显示“未回答”。 |

### 已回答问答卡的询问标题

问询摘要的题答列表统一使用 `text-xs`（12px）。问题、选项名称、自填答案、“已跳过”和“未回答”继承同一字号。问题保留次要文字色，答案保留正文色。待答表单和聊天正文的字号不变。`scripts/chat-message-spacing.browser.test.ts` 在 720px、360px 下展开摘要，检查问题、“已跳过”和“高屏比竖版 9:16”的实际字号。

已回答、已取消和继续发送后留下的记录都使用相同的“询问”标题。标题与“思考完成”共用 [`ChatDisclosureTrigger.tsx`](../../src/page/canvaspage/chat/ChatDisclosureTrigger.tsx)。点击标题或聚焦后按 Enter、空格可切换当前条目，展开时箭头向上，收起时向下。各条记录独立开合，收起时隐藏题答和外框。首次读取历史及手动开合沿用[详情开合规则](#会话内容的收起与展开动效)。

“询问”与上方“思考完成”等活动行的图标和文字分别左对齐。标题行高 24px，展开或收起时与同一气泡中的上一条活动均相隔 4px。[`AskUserSummaryCard`](../../src/page/canvaspage/chat/AskUserSummaryCard.tsx) 收起时下边距也为 4px，[`ChatBubble.tsx`](../../src/page/canvaspage/chat/ChatBubble.tsx) 让下一行沿用自身的上边距，因此下接活动留 4px，下接正文留 12px。展开的问答卡与下一条活动相隔 16px。

本地测试 `askUserHistory.test.tsx`、`useChatAskSubmission.test.tsx` 覆盖部分作答、全部填完未提交、跳过、带预填值的历史、取消失败后重试、带旧答案的取消终态、提交后回看、发送失败恢复、后续问询和迟到操作。`scripts/chat-ask-history.browser.test.ts` 使用隔离 Edge 和模拟接口，分别验证跳过并自填后直接发送、选择并自填后主动取消，两种操作在键盘开合和重开抽屉后均逐题显示“未回答”。`scripts/chat-message-spacing.browser.test.ts` 在 720px、360px 下核对问询与上方活动的图标和文字左沿、开合前后的行距，以及三种记录收起后到正文的 12px 间距。以上测试文件按仓库规则由 Git 忽略。

## 待回答问答卡的取消按钮

[`MuseToolPartCard.tsx`](../../src/page/canvaspage/chat/MuseToolPartCard.tsx) 在问询卡处于 `awaiting`、可操作且顶层 `actions` 包含 `cancel` 时传入 `onCancel`。[`AskUserPendingCard.tsx`](../../src/page/canvaspage/chat/AskUserPendingCard.tsx) 在每题底部显示“取消”，未作答也可取消整张问询卡。取消沿用原卡的 `/resume` 动作，发送 `action: "cancel"`、`data: {}`，不提交答案草稿。请求期间锁定输入和按钮。Todo、生成清单及[整轮停止](chat-cancellation.md)入口不变。

取消受理后即切换到[询问记录](#继续发送或取消后的问询记录)，所有题目显示“未回答”，无需等待原轮事件回写终态。取消未受理时释放操作锁，仍有效的表单保留选项、自填内容和跳过状态，允许修改或重试。

## 问询卡逐题跳过

待回答的普通问询卡允许 `submit` 时，[`AskUserForm`](../../src/page/canvaspage/chat/AskUserPendingCard.tsx) 在“下一题”或“提交回答”左侧显示“跳过”。未作答时主按钮禁用，仍可跳过。点击后清除当前题的选中项和自填内容，保留其他题的草稿。表单不显示跳过提示，“跳过”保持可点，仅在整卡锁定、提交或取消请求中禁用。

非末题跳过后自动翻到下一题。用“上一题”返回时，可以重复跳过，也可以改选或自填。末题（含单题卡）跳过后留在当前页，“提交回答”可用，重复跳过不会自动提交。此时直接从输入框发送新消息，跳过的题目也显示“未回答”。

跳过只更新本地草稿。点击“提交回答”时，[`validateAskAnswers`](../../src/page/canvaspage/chat/askUserQuestions.ts) 检查整卡，再用原卡的 `submit` 动作发送 `data.answers`。例如第一题选择 `social`、第二题跳过时，提交 `{"answers":{"use":"social","style":null}}`。字段沿用 [`MuseAnswers` 和 `MuseResumeRequest`](../../src/api/museChatProtocol.ts)。

| 原题号对应的值 | 草稿与整卡提交规则 |
| --- | --- |
| 非空字符串 | 选项原值或自填答案，多项用 `, ` 连接。每题最多 16000 个字符。 |
| `null` | 用户主动跳过或服务端已保存的跳过记录，按原题号提交。提交成功后显示“已跳过”，取消或未提交就继续发送时显示“未回答”。 |
| 缺少题号 | 尚未决定，没有默认值。整卡提交前须回答或跳过，不自动补 `null`。 |

“下一题”和末题的“提交回答”共用同一个主按钮。可用时显示粉橙渐变，键盘焦点沿用渐变起点的粉色 `#ff4f87`。按钮常态和悬停时的底色均为浅灰 `#f7f8fa`，切到未作答题目或提交锁定时移除渐变，直接露出浅灰底色，避免短暂显示默认按钮的蓝色。样式只作用于问答卡主按钮，上一题、取消和其他卡片不受影响。

定向测试 `askUserQuestions.test.tsx` 覆盖按钮顺序、跳过后翻页、末题等待确认、返回改答、草稿清理、取消、操作锁定和历史答案恢复。`MuseToolPartCard.test.tsx` 与 `useChatAskSubmission.test.tsx` 核对原题号下的 `null`、原轮取消请求及提交行为。

本地用例 `scripts/chat-ask-button.browser.test.ts` 在 720px、360px 宽的隔离 Edge 中验证键盘跳过、返回后无提示且按钮不淡化、重复跳过、改答、末题提交锁定和底部布局。键盘焦点从“取消”依次移动到“跳过”和主按钮。切题与末题提交锁定后的首帧至过渡结束均为浅灰底色，主按钮的键盘焦点保留粉色描边和焦点环。用例按仓库规则由 Git 忽略。

## 活动摘要展开与收起

[`ChatActivity.tsx`](../../src/page/canvaspage/chat/ChatActivity.tsx) 将“思考完成”“加载技能完成”“读取文件完成”等活动状态行作为展开入口。实时详情默认展开，历史详情默认收起。收起时状态后显示向下箭头。点击状态文字或箭头，或聚焦后按 Enter、空格，可切换当前条目的详情。展开时箭头朝上。

获取节点（`get_nodes`）成功时，标题左侧显示叠层图标（`IconStack2`）。加载技能（`skill_load`）完成时显示卷轴图标（`IconScript`）。两者均为 15px，进行中显示旋转图标，失败时显示警告图标。

加载技能和读取文件（`file_read`）在进行中、完成和失败时均把名称放在详情里，标题旁不再显示紫色标签。即使只有名称也能展开。第一行用普通文字展示服务端公开的 `name`，长名称可换行。`source` 为 `recommended` 时附加“ · 推荐”，例如“narrative-tvc-ad · 推荐”。若有公开说明，接在名称下方，只有说明时直接显示说明。

思考、加载技能和读取文件的详情左侧均显示 1px 浅灰竖线，对齐状态图标的中心。竖线随面板一起[收起与展开](#会话内容的收起与展开动效)。文字向右缩进 20px，使用 12px 字号和 18px 行高。一个或多个空白行分隔的段落之间留 6px，段内保留单次换行和缩进。分段只影响显示，不改写消息原文。

实时消息与历史消息共用 `ChatBubble` 中的这一展示。每条活动由独立的 `Collapsible` 展示，开合遵循[会话内的手动选择](#会话内容的收起与展开动效)，公开说明沿用 `text` 或字符串 `summary`。如果当前活动既无公开名称也无摘要，只显示状态。普通工具的调用标识不作为详情入口。列表末尾的等待提示独立展示。`MuseToolPartCard.test.tsx` 覆盖技能和文件仅有名称时的开合、展开时追加说明、状态更新及无详情时的展示。

## 进行中状态文字扫光

扫光只作用于进行中的标题文字。展开或收起不改变标题的扫光状态。正文、公开摘要、文件名、技能名、步骤明细、清单统计和任务行均不参与扫光，图标和箭头保持各自的交互效果。

- [ChatActivity](../../src/page/canvaspage/chat/ChatActivity.tsx) 为“发送中…”、“正在思考…”及思考、读取文件、加载技能和工具的进行中标题添加 `tc-chat-activity-running`。活动按 `in_progress`、工具按 `running` 判断。[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 中非清单媒体的 `submitted` 和 `in_progress` 提示，以及 [ChatSubmissionNotice](../../src/page/canvaspage/chat/ChatSubmissionNotice.tsx) 的“取消中”沿用同一效果。
- [TodoProgressCard](../../src/page/canvaspage/chat/TodoProgressCard.tsx) 仅在步骤条处于 `running` 时为胶囊标题扫光。待开始、待确认、完成和终止时静止。
- [GenerationChecklistCard](../../src/page/canvaspage/chat/GenerationChecklistCard.tsx) 的“生成任务”标题在结果布局中有已选或独立发送任务处于 `submitted`、`in_progress` 或 `unknown` 时扫光。待确认布局、只读历史、失败、完成和取消标题保持静止。步骤条与清单即使移入悬浮区，整轮取消成功后也会按 `loadingPaused` 停止扫光。

[aiChatPanel.less](../../src/page/canvaspage/chat/aiChatPanel.less) 在文字上移动柔边渐变遮罩，按标题宽度调整光带，每 3 秒循环一次。前 1 秒从左向右扫过，余下 2 秒保持原色。遮罩在文字外复位，不移动文字或改变行高。系统启用减少动态效果或强制颜色时不应用遮罩。整轮取消成功后，即使原片段仍是进行中状态，也移除该轮遮罩并保留原文，见[取消展示](chat-cancellation.md)。

本地浏览器用例 `scripts/chat-activity-shimmer.browser.test.ts` 在隔离 Edge 中对实际气泡逐帧采样，检查扫光起点、中点、终点和静止段。发送转思考时等待文字复用同一动画。展开思考、文件、技能和任务步骤时核对标题仍扫光、详情保持静态，并检查清单标题、完成、失败、取消成功、减少动态效果和强制颜色。该用例按仓库测试文件规则由 Git 忽略。

## 助手思考提示

[ChatMessageList](../../src/page/canvaspage/chat/ChatMessageList.tsx) 在列表末尾用一个 [ChatSubmissionNotice](../../src/page/canvaspage/chat/ChatSubmissionNotice.tsx) 管理本地等待提示。发送准备、请求发出、收到 HTTP 200 响应头和 SSE 注释时均在“发送中…”前显示纸飞机图标 `IconSend2`。本轮请求收到匹配的 `initial` 事件并绑定真实 `runId` 后，在原行切换为脑形图标 `IconBrain` 和“正在思考…”。卡片提交与受理沿用这两种图标。提交错误和取消回执仍归属原消息。

[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 保留助手消息身份，未收到片段、空数组、空文本和只有空白的正文均不占据行高或列表间距。收到真实思考片段、正文、工具活动或新卡片时，回复和等待提示在同一次渲染中交接。已完成的回复仍算本轮输出，片段完成到 done 之间不会再次出现等待行。正文按原文传给 Markdown，仅判断是否可见时忽略首尾空白。错误、通知与悬浮卡片的展示规则不变。消息仍按原机制贴底，主动上翻时暂停跟随。

末尾顺序调整验证（2026-12-08）：核对 JSX 中错误提示先于思考提示，后者为消息内容层最后一项；`chatErrorPresentation.test.tsx`、`chatDoneSubmission.test.tsx`、`useChatMessageAutoScroll.test.tsx`、`MuseToolPartCard.test.tsx` 共 4 文件／116 项通过，覆盖错误原文、运行结束清理、提交及会话隔离、自动跟随状态。类型检查与差异空白检查通过。本次不涉及画布节点数据、接口或持久化格式，未执行生产构建或真实后端联调。

本轮 `scripts/chat-autoscroll.browser.test.ts` 未通过：首次导航等待 `domcontentloaded` 超时，单独重跑时等待消息滚动视口显示超时，启动还报告 WebSocket 端口占用。两次均未进入滚动行为断言，不能据此认定浏览器滚动验收通过；上述自动跟随验证仅指 Hook 单测。

等待状态和服务端的“思考完成”共用 [ChatActivity](../../src/page/canvaspage/chat/ChatActivity.tsx) 与 `ChatAssistantContent`。两种图标均为 15px，与文字相距 6px，标题沿用 12px 字号、24px 行高和 `text-muted-foreground` 颜色。等待行和用户消息后的首条回复保留相同的顶部内边距，后续回复按[连续消息间距](#消息气泡与工具调用展示)排列。等待行的 `role="status"` 使用不含省略号的无障碍名称，不显示动态句点或操作按钮。真实思考片段沿用 `display_name` 和状态，进行中与完成使用同一脑形图标，失败保留错误图标。存在公开摘要时保留原折叠交互。

本地等待只看最后一条用户消息的 `submission.status === 'sending'`，若同一请求在 initial 前已结束则不显示。当前会话卡片动作处于 `submitting` 时显示“发送中…”，受理并恢复运行后显示“正在思考…”。检查新回复时从最新片段向前查找，遇到同轮已受理的原动作卡时停止，避免把卡片之前的正文当作续接结果。只保留 accepted 回执不会单独触发提示。取消、拒绝、失败和结束沿用原有收尾。

历史受理后思考提示验证（2026-11-30，卡片提示现已移除）：类型检查、`MuseToolPartCard.test.tsx` 共 45 项和相关文件 `git diff --check` 通过，覆盖问答／计划受理后显示三个动态句点、按钮仍禁用，以及提交中、提交状态清除、非活动运行、过期、已回答／取消和新 actionId 不残留提示。本次复用原有动画组件，未重跑浏览器截图、生产构建或真实后端联调。

以下参数仅用于组件展示，不改变[本地提交记录](#本地消息-submission-字段)、事件协议、画布节点或持久化数据。等待受理时，`<ChatSubmissionNotice status="sending" />` 渲染 `<ChatActivity waitingLabel="发送中" waitingIcon={IconSend2} />`。受理后使用 `<ChatSubmissionNotice status="thinking" />`。

| 参数 | 类型与必填条件 | 含义和约束 |
| --- | --- | --- |
| `ChatSubmissionNotice.status` | string，必填，无默认值 | 使用 `ChatSubmissionState.status` 的六个取值。`thinking` 仅表示已受理后等待首段回复。另有仅用于取消失败展示的 `cancel-failed` 和 `cancel-resumed`，分别表示取消失败与接口确认原任务继续执行 |
| `ChatSubmissionNotice.error` | string，可选，默认省略 | 仅在原提交结果下显示已有错误原文，不额外拼接说明 |
| `ChatActivity.waitingLabel` | string，本地等待时必填，无默认值 | “发送中”或“正在思考”，不含省略号，与接口片段 `part` 互斥 |
| `ChatActivity.waitingIcon` | `TablerIcon`，本地等待时必填，无默认值 | 由提交状态选择 `IconSend2` 或 `IconBrain`，与 `waitingLabel` 一起传入，与 `part` 互斥 |
| `ChatActivity.animateText` | boolean，活动片段可选，省略时不播放 | [气泡](../../src/page/canvaspage/chat/ChatBubble.tsx)按当前会话、运行和中断状态传入，仅已展开的 `thinking` 详情启用[连续渐显](#流式正文连续渐显)，本地等待行不传 |

验证入口为 `useChatSend.lifecycle.test.tsx`、`chatDoneSubmission.test.tsx` 和 `scripts/chat-send-lifecycle.browser.test.ts`。隔离浏览器逐帧核对发送与思考图标和文案是否匹配，检查切换时的图标尺寸、文字起点、行高、用户气泡位置和滚动范围，以及首段正文到达和停止后的展示。

resume 等待空档修复验证：修改前，真实 `useChatAskSubmission`、Store、延迟 HTTP 和可控 SSE 的组合用例复现提交后提示数量为 0；修改后验证提交等待、accepted 尚无 segment、events 连接及新段到达始终保留同一个提示 DOM，done 后归零。`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/chatDoneSubmission.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx scripts/chat-todo.browser.test.ts` 共 85 项通过，覆盖提交失败清理、QA／计划原段与新段去重、旧会话／运行隔离及隔离 Edge 中提交到受理的提示连续性。消息错误展示另运行 5 项通过，TypeScript 全量检查及 `git diff --check` 通过。修改复用列表已有协调职责，两处组件均未达到拆分检查阈值。未执行生产构建或真实接口联调；测试文件受现有 `.gitignore` 忽略规则约束。

历史 resume 重复提示修复验证（本轮改为列表统一展示）：在修改前通过真实 `ChatBubble` 与 `MuseToolPartCard` 组合复现 4 项失败，覆盖 QA／计划、原消息重新打开／下一段消息新建，均实际渲染了 2 处提示。删除卡片分支后，`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/chatDoneSubmission.test.tsx` 共 81 项通过，四种组合均仅保留 1 处消息提示；按钮受理后仍禁用，resume 接续结束及原有提交流程回归通过。本轮未执行真实后端联调、浏览器重测或生产构建；本地任务卡浏览器测试已同步移除卡片提示断言，测试文件继续遵循现有忽略规则。

历史浅灰色调整仅修改当时的独立提示组件的颜色与注释，无需进一步拆分。使用 `@tailwindcss/node` 编译真实主题入口及组件类，确认生成 `--color-gray-400` 文字色规则；`git diff --check` 通过。未运行浏览器视觉验收、全量类型检查或生产构建，动画与挂载逻辑保持原样。

2026-11-27 验证：`npm run typecheck`、`git diff --check` 通过；使用已安装的 Less 编译器编译组件样式，并核对关键帧、错峰延迟及减少动态效果规则通过。浏览器工具因已有配置实例占用而未能连接，未完成浏览器视觉验收。

## 对话空状态

展开的 AI 对话没有可见消息且没有待回答问题时，`ChatConversation.tsx` 在标题和输入区之间居中展示 28px 灰色品牌图标及“请输入你的创作想法”。图标复用 `public/logo.png`，通过灰度和透明度处理，并作为装饰从无障碍读取中隐藏；不展示参考截图的绿色标注框。消息出现后恢复原消息列表，输入区和发送逻辑不变。

`AiChatDialog.tsx` 将 `sessionsLoading || transitioning || historyLoading` 传给消息区的可选 `loading` 属性（浏览器展示状态，默认 `false`），加载或切换会话期间隐藏空状态，避免短暂出现新会话提示。沿用现有 `isEmptyConversation` 判断，不改变历史恢复、追问或运行协议。空状态仅含图标与文案，保留在已有消息区组件内；父组件仅传入加载状态，不新增独立业务区域。

2026-11-27 验证：`npm run typecheck` 与 `git diff --check` 通过；已核对现有品牌图片和消息区显示条件，未进行浏览器视觉验收。

聊天无蒙版 Sheet Portal 使用面板层 30，素材引用菜单为 60，附件悬浮预览为 70；菜单保留原 Portal／内联挂载方式。模态弹窗隔离其子菜单，通知挂到 body 的 80 层。统一规则与验证入口见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。

当前 Entity 请求统一发送完整节点，字段、来源、历史回显和验证边界见[Entity 完整节点链路](chat-request-payload.md#entity-完整节点链路2026-11-26)。

实时会话发送时冻结无入线清单使用的备用锚点。正式清单逐项按 `media_inputs` 对应的直接上游定位。只有无入线项才使用仍被引用的“从节点加入会话”来源，没有明确来源时用发送时的可见中心。独立 Job 尚无逐项连线时，以本轮有效引用和受理后新增的输入节点为上游范围。关联输出从上游最右边界加 80、最上方的纵坐标开始，每行两个，右侧遇阻向下避让，横纵间距均为 80。刷新后上游 ID 集合相同的卡片根据保存位置续排，无入线清单按本清单的正式节点 ID 找回落点。残留选区不参与，结果替换保留占位最新位置。详见[新增节点放置](canvas-node-placement.md#批次与避让)。

AI 会话新增节点落图即按 Toast“查看全部”居中缩放。单个视频任务收到回执并建立占位后即可定位，消息仍在输出时也生效，无需等待 `message.completed`、`done` 或生成完成。同一帧落图的节点与上传和其他新增合并展示一次。若同轮随后新增节点，视口重新适配本轮仍在画布上且可见的全部新增节点，已有引用不计入范围。

`runMuseCanvasTurn` 和 `syncGenerationChecklists` 通过 `resolveCanvasFocusBatch` 统一选取本轮聚焦对象，素材、正式清单、跨分段 Job 和自动重连沿用同一身份。每次同步落图完成即通知，重复回执、占位一对一替换、同一任务单张正式卡换 ID 和流结束不重复触发。等待画布恢复时若本轮新追加的节点都已移除，不会拉回先前展示过的节点。确认时补齐首次落位只聚焦新项，已删除项不补回。用户可打断排队或动画，选区规则不变。实现和倍率边界见[新增节点镜头规则](canvas-node-placement.md#异步与镜头)。

`chatChecklistCanvas.ts` 在初始视图、节点模板、画布配置或模型目录未就绪时，按账号、画布、清单版本和正式节点 ID 在内存保留实时项的原批次。恢复流程成功补建后，仅将匹配的新增项交给 `requestCanvasNodeFocus`，沿用原布局和选区规则。记录不进持久化日志，换画布、进入只读、清单失效或刷新后不会凭旧 `pending` 记录触发聚焦。

历史快照、已见 Job 重放、409 核对、首页交接和历史对账不触发新增聚焦，跨画布回执仅记录所属画布。续接流中首次实时到达的清单，以及首次收到 `media.submitted` 且无历史记录的独立媒体新占位，参与本轮统一定位。新旧任务仍按原批次查询，见[任务视口通知](runner.md#批量新增的视口通知)和[画布聚焦事件](canvas.md#新增节点视口聚焦)。

## 首页受理后的单次交接

首页发送冻结的输入类型、模型、能力模式及原始参数通过内存 `entry.composer` 交接。`useChatComposerMaterials` 在目标运行态激活后一次回填并展开，随即删除配置快照；历史与素材保存仍使用留下的身份标识。回填不走用户选择函数，避免运行锁拦截及默认参数重建；`useChatModelSelection` 按素材基线保护当前选择，并跳过同轮 effect 中已经过时的选择对象。目录加载、运行结束、恢复重试或重新渲染不覆盖；素材计数变化或主动切换选择后恢复联动。完整字段、消费时点与验证见[一次性配置回填](home-chat.md#模型配置的一次性回填)。

首页新草稿默认 Agent，不更改画布会话默认值。首页为共用模型／参数按钮提供 `chat-drawer` 容器，680px 以上展开文字；模式按钮新增样式标记，仅由首页窄屏样式收起文案。输入框下方不渲染提交进度行，锁定和失败反馈继续保留，见[首页页面交互](home-chat.md#页面与交互)。

共享 `ChatComposerToolbar` 提供可选 `sendLoading: boolean`（默认 `false`），首页在提交准备、审核及等待受理时设为 `true`，交给 `ChatSendButton` 展示单个加载圆环、禁用按钮，并通过原有 `disabled` 输入锁禁止修改正文。该属性是组件展示状态，不是 Chat 协议字段；画布仍通过 `sending/stopping` 控制生成期间的停止按钮。

首页复用输入组件与审核图标，在进入画布前完成 Chat 受理。画布通过 `homeChatEntryStore.entry` 自动展开抽屉，`useChatRunRecovery` 在既有串行恢复链路中调用 `homeChatEntryRecovery`，按真实 runId 轮询 context。确认用户消息的引用后复用节点落图并等待静默保存；历史同步后消费标识。轮询失败提供“重试同步”，不再次 POST Chat。该标识不持久化，刷新清空；旧 `homeSendScope` 与路由草稿自动发送分支已删除。完整接口、重试与节点边界见[首页会话创作](home-chat.md)。

首页与画布发送均只读取素材已有的审核标记。`convertChatResources` 与 `planChatReferenceNodes` 的可选布局节点参数：首页传空数组，画布默认使用当前节点，不改变服务端节点字段。

[会话上传](../../src/page/canvaspage/chat/useChatUploads.ts) 和 `convertChatResources` 只校验节点、准备引用并保留加入顺序。[发送准备](../../src/page/canvaspage/chat/chatReferencePreparation.ts) 的 `planChatReferenceNodes` 将待新增素材按最终顺序整批居中排版一次，使用发送锚点或可见中心，按双列和 80 个画布单位的横纵间距排列。已有 `nodeId` 引用不重新落图。运行态坐标随待提交快照冻结，受理、保存重试和已有审核标记的读取时序保持不变。

## 统一 Chat Job 回执

图片、视频 Job 与节点发送共用 `canvasJobs.ts`：已明确媒体类型的查询异常后停止本轮查询并记录同步错误，不自动重试；刷新只恢复停止原因，不查询旧任务。回写前核对任务身份和成功所选结果，迟到回执只登记所属画布，原节点的最新 Job 优先恢复。字段及验证边界见[空媒体生成链路](runner.md#空图片空视频下方发送)。所有类型的查询异常均停止，不再自动重试。

`chat/chatJobs.ts` 把实时 `media_result`、工具完成输出、运行续接、历史首页与分页中的明确 `jobId` 交给 `runner/canvasJobs.ts`。同一 Job 去重；收到 ID 就登记并展示加载卡，不等待 Chat `done`、首次查询或保存。工具输出可直接是 Job 对象，也可在 `tasks[]` 中提供多个 Job；不从工具名或 `taskId` 推断类型。工具卡不再展示独立的 Job 状态文案（如“video：已完成”“video：生成中”及查询错误行）；`useToolCanvasJobs.ts` 继续订阅对应 Job，供工具标题的执行状态和旧摘要隐藏判断使用，查询与结果回写流程不变。旧 `CanvasJobResults.tsx` 展示组件、`chatTextJobs.ts` 和 `museCanvasMedia.ts` 已删除。

状态文案移除验证（2026-12-04）：`MuseToolPartCard.test.tsx` 64 项通过，覆盖媒体 Job 继续驱动工具标题执行状态且不展示独立生成状态行；全量 TypeScript 检查通过。首次测试因沙箱阻止 esbuild 子进程而未启动，获准在沙箱外重跑通过；未执行浏览器或真实接口联调。本次仅删除既有展示区域并将订阅 Hook 移至 `useToolCanvasJobs.ts`，无新增界面职责，无需进一步拆分组件。

`applyChatJob` 接受单个回执或回执数组，并交给 `trackCanvasJob` 逐项登记；返回的 Promise 仅供调用方观察这些查询全部结束，不控制加载、结果更新或保存。实时工具输出、完整消息、冲突运行续接及历史分页共用此入口；`readMuseToolJobs` 统一读取单个输出、`tasks[]` 和 `assets[]`，保留 `toolCallId`。SSE `media_result` 仍按当前协议每条携带一个 `jobId`，连续事件逐条受理；不新增未确认的 `jobIds/jobs` 响应字段。

同画布的多个 Job 共用批量查询调度：每项立即加载，首批固定收集 50ms，后续每轮完成后等待 3 秒再查询未结束项；节点手动生成、Chat 和恢复任务可以合并。每项仍独立结束、记录错误和响应删除，重复回执保留状态、类型及工具归属。一项终态、缺失或卡片错误不结束其他项；整次网络失败停止该次请求实际携带的有效 Job，不影响请求发出后加入的项。切换画布中止旧查询，返回后重新恢复，已记录查询错误的项不会隐式重试。结果按 Job 匹配，同批有效节点及连接一次回写并共用原保存队列；详细字段、时序和验证见[同画布 Job 合并查询](runner.md#同画布-job-合并查询2026-12-17)。

回执中的 `jobId: string` 是查询身份；可选 `nodeId: string` 指定已有节点，可选 `kind: string` 用于加载卡展示，工具入口还可带 `toolCallId: string`。这些是 Chat 事件／工具输出字段，不是持久化卡片。浏览器恢复日志按当前用户、项目、画布保存在 `canvas-jobs`；每项记录上述回执及画布作用域。最终节点由 `jobs/query` 的 `resultGraph.nodes` 提供，浏览器只安排位置、显示状态及独立保存，不从回执补造业务内容。删除意图单独按 Job ID 保存；刷新后加载当前画布再恢复未完成查询。查询和保存边界见[执行](runner.md#统一-canvas-job-链路本次实现范围)。

| 数据边界与字段 | 类型和条件 | 用途、默认值与约束 |
| --- | --- | --- |
| SSE `media_result.jobId` | 必填非空 `string` | 唯一查询身份；不读取旧 `taskId`，无默认值 |
| SSE `media_result.nodeId` | 可省略或非空 `string`／`null` | 已有节点身份；缺省时加载卡先独立显示，查询卡片再给出真实节点 |
| SSE `media_result.kind` | 可省略或 `string`／`null` | 加载卡类型提示；业务节点类型取查询结果，不推断默认值 |
| SSE `media_result.toolCallId` | 可省略或非空 `string`／`null` | 关联工具片段；没有工具身份时仍按 Job 查询 |
| 历史工具 `assets[].jobId` | 每项必填非空 `string` | 历史恢复身份；`kind` 可省略或为 `string`，不限制为图片／视频；其他字段原样保留，不参与落图 |
| 工具 `output.jobId` 或 `output.tasks[].jobId` | 当前读取器只消费明确的非空 `string` | 单个或批量 Job 入口；可选 `nodeId/kind` 直接沿用，缺少时不猜 |
| 浏览器 `canvas-jobs[]` | 每项含 `jobId` 和画布作用域，回执的 `nodeId/kind/toolCallId` 可选 | 本地恢复日志，不是服务端保存格式；按当前用户、项目、画布隔离 |
| 持久化节点 `status.jobId` | `string`／`null`，由完整节点提供 | 卡片包中的正式 Job 身份；不把加载卡写入卡片包 |

以下旧“Chat 文本 Job 落图”和“媒体完整节点”段落记录前一阶段协议与验证，当前 Job 链路以上述实现为准。当前节点模板接口与真实 Job 服务未完成联调；不能把 Mock 或单测当作线上通过。

单个／批量链路的定向验证位于 `runner/canvasJobs.test.ts`、`chat/museCanvasAdapter.test.ts`、`chat/chatJobEntrypoints.test.tsx`：覆盖全部立即加载、重复与乱序回执、各自终态、网络错误停止与慢保存、删除单项和首次查询完成前的日志恢复。本次沿用已有节点样例及 `src/api/canvasConfig.ts`，不改变节点字段；当前模板响应尚未核对，真实加载、保存及刷新联调按约定待登录后进行。

本轮上述用例与 `museCanvasRun.test.ts`、`useChatRunRecovery.test.tsx` 合计 105 项通过。`npm run typecheck` 仍有 3 处既有测试错误：`ChatComposerToolbar.test.tsx` 缺少 `loading` 属性，`useChatReferences.test.tsx` 与 `image-edit-references.test.ts` 引用已删除模块；本次不修改这些无关文件。

本文记录 2026-11-21 已实施的最新 Chat 前端行为。协议依据为用户提供的《Muse Canvas Chat 后端技术开发文档 (3).md》2026-11-20 修订；传输类型与响应 Schema 定义在 `src/api/museChatProtocol.ts`。任务、删除清单及未确认协议单独维护在[实施方案](../engineering/canvas-chat-upgrade-plan.md)，不兼容旧字段、不迁移旧历史和浏览器缓存。以下实现不代表真实后端联调已经完成。

## 功能与流程

AI 对话的图片／视频模型菜单展示所属类型完整目录；模式只显示 `show_in_chat === true` 的条目。首页与画布聊天共用 `useChatModelSelection`，根据实际素材类型、数量进行[自动补选](models.md#素材驱动的自动选择)：素材数量或类型变化时优先当前模型可用的全能参考，再按 list 查其他模型的全能参考，最后按模型／模式顺序兜底；有效手选保持到下次素材变化，普通重渲染及参数修改不重排。不适用项只置灰，不附加禁用原因；既有素材限制文案保留。切换组合一次替换目标层原始参数；Chat 仅在展示层隐藏 `-1` 时长，`adaptive` 比例正常展示，请求按当前层参数键投影。目录未就绪、无效组合或数量不符均阻止普通发送；冻结请求的重试不改写。

输入区模式按钮与菜单项共用图片、视频、Agent 各自的图标；切换模式时按钮图标随当前模式变化，文字与原有单选行为保持一致。首页与画布对话框共用 `ChatComposerModeMenu`：图片说明为“只用图片模型，生成单图 / 组图”，视频为“只用视频模型，一句话或参考图出片”，Agent 为“拆解需求、规划分镜，自动跑完整条流程”。图片和视频仅在共用目录 `status=ready` 且对应类型至少有一个适用的模型组合时可选；该状态要求 `/canvas/config/models`、`/canvas/config` 与 `/canvas/config/node-templates` 均成功，加载中或任一失败时媒体选项禁用，Agent 保持可选。模式菜单采用浅紫选中背景、深色标题和灰色说明，隐藏对号并保留留白，详见[模式菜单外观](#模式菜单外观2026-12-16)。聊天模型菜单现与模式菜单共用浅紫选中背景及深色标题，节点模型菜单也已同步相同配色；均不显示对号，选择值及请求不变，详见[工具栏等距与模型选项高亮](#工具栏等距与模型选项高亮2026-12-16)。

本次会话菜单配色调整通过 `npm run typecheck` 和 `npm run build`；没有更改模式或模型选择逻辑，未做浏览器视觉验收。

1. `useCanvasChatSession` 从项目画布快照及 Studio URL 激活会话；会话绑定与申请规则见[项目](projects.md#单会话入口实现)。没有会话标签和旧本地会话目录恢复。
2. 素材加入会话时准备服务端节点。上传用 `isCanva:true` 的 `resultData.nodes`；档案／Entity 用真实业务 ID 调用 convert；已有画布引用复用节点。此时只暂存，不落图。
3. 发送按会话区当前数据组装请求，业务数据交由 Chat 接口校验。持久化本次 UUID requestId、完整请求和待落图节点后发出 Chat；HTTP 200 且事件流就绪后才把用户消息与助手占位加入列表，不提前保存或插入附件节点。
4. 收到匹配 `initial.requestId` 后记录服务端 runId，再按准备好的原节点 ID 落图。重复 initial／原请求重试不重复插入。已有画布节点不重新创建；本地落图及受理记录完成、且原输入未改变时才清理此次已提交输入。落图失败保留草稿、素材和 @ 引用，继续消费原运行，不重新 POST Chat。
5. 助手按 `parts[].partIndex` 交错渲染文本与工具。QA 和计划操作直接放在所属工具片段里；主输入框只用于新消息。
6. 所有 `done` 都释放输入锁；`done:awaiting_user` 保留 activeRun 和卡片，允许主输入直接发送新 Chat。卡片提交使用原 runId 的 resume，受理后直接订阅原 run 的 events。

展开和紧凑输入区共用 `ChatSendButton`：当前会话运行时显示“停止生成”，当前取消操作期间禁用重复点击。`AiChatDialog` 调用控制器的停止入口，按原 requestId／runId 立即中止本轮消费；已知真实 runId 才调用 abort，`data.aborted === true` 显示“取消成功”并释放原轮输入。当前文案、失败后的接口核对和不持久化边界以[聊天停止与取消回执](chat-cancellation.md)为准。其他轮次、独立任务和共享查询中的其他 Job 不受影响；收起面板或离开项目不自动调用服务端 abort。

展开富文本输入区和紧凑文本域都支持无修饰键的 Enter 发送，与点击发送按钮共用 `onPrimaryAction`。只有当前 `canSendMessage` 为 true 且不是长按重复事件时才提交；空输入、上传受阻或会话执行中不发送；done 后问答卡等待回答不阻止新 Chat。普通 Enter 会阻止编辑器插入换行；候选菜单关闭时 Shift+Enter 沿用输入框换行，Ctrl／Meta／Alt+Enter 不触发发送。输入法组合键及 `keyCode=229` 不触发发送；富文本内 @ 素材和 Skill 候选先消费 Enter，引用标签内按钮也不转发给发送快捷键。

上一轮单按钮合并验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、生产构建通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/ChatComposerToolbar.test.tsx src/api/chat.muse.test.ts src/page/canvaspage/chat/museCanvasRun.test.ts src/page/canvaspage/chat/useChatRunRecovery.test.tsx` 当时共 4 文件、41 项通过，覆盖两个输入区只显示一个操作按钮、发送／停止点击切换、停止加载态、请求路径与请求体、流终态和恢复处理。`ChatComposerToolbar.test.tsx` 是被 `.gitignore` 忽略的本地测试文件，未纳入版本跟踪；真实后端中断结果仍待联调。

本次 Enter 快捷键验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与生产构建通过（保留既有大分包提示）；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/ChatComposerToolbar.test.tsx src/page/canvaspage/chat/useChatSend.serverValidation.test.tsx src/page/canvaspage/chat/useChatRunRecovery.test.tsx` 共 3 文件、33 项通过，其中两个输入区的真实 DOM 键盘事件均到达会话快捷键处理入口。隔离生产预览运行 `node scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 通过，核对富文本空输入 Enter 不发且不换行、Shift+Enter 换行不发、普通 Enter 只发一次 Chat 请求；该请求由夹具返回 422，未调用真实后端。`*.test.tsx` 文件受 `.gitignore` 忽略，浏览器夹具已纳入源码。

### 消息气泡与工具调用展示

连续可见的 AI 消息之间固定留 **12px**，从上一条末个片段的底边量到下一条首个片段的顶边。[ChatMessageList](../../src/page/canvaspage/chat/ChatMessageList.tsx) 按显示顺序标记相邻的助手消息，跳过空白占位和仅含悬浮任务等不占行的消息。用户消息、独立提交回执和取消回执会分隔连续回复。标记仅用于当前渲染，不合并消息或修改历史记录。

[ChatBubble](../../src/page/canvaspage/chat/ChatBubble.tsx) 只清除交界处的气泡内边距和首尾片段外边距，并在后一条消息处将列表默认的 20px 间距收窄 8px。首条上方、末条下方、同一条消息内部的正文、思考行和卡片间距均沿用原样。列表末尾的本地等待提示不参与连续消息计算。

本地回归用例 `scripts/chat-message-spacing.browser.test.ts` 使用模拟消息和实际组件，在 720px 和 360px 宽的隔离 Edge 中测量片段边界。正文到下一条思考行由 60px 收至 12px，独立问答卡与相邻助手正文之间由 68px 收至 12px。两种宽度下，用户消息、取消回执及同一条消息内的片段间距均与调整前一致。该用例按仓库测试文件规则由 Git 忽略。

摘要整行宽度（2026-12-04）：`AskUserSummaryCard.tsx` 将 `w-fit` 改为 `w-full`，使已回答卡片撑满“已询问”下方消息列，左对齐、字号及题答间距不变。只修改现有展示类和职责注释，无需组件拆分。`scripts/chat-appearance.browser.test.ts` 将短问答断言改为与父容器等宽后 1 项通过，覆盖 680px／320px、实时与刷新历史、折叠及键盘操作；相关文件 `git diff --check` 通过。本次未运行类型检查、生产构建或真实后端联调，不涉及节点结构。

问题字号调整（2026-12-04）：`AskUserSummaryCard.tsx` 的问题标签 `dt` 从继承的 14px 改为 12px，显式保留 20px 行高；答案、内边距和题答间距不变。仅修改既有摘要样式与组件职责注释，无新增 JSX 区域或拆分需要。现有 `scripts/chat-appearance.browser.test.ts` 补充实际计算字号断言后 1 项通过，确认问题 12px、答案 14px，并覆盖宽窄屏、实时与历史展示、折叠和键盘操作。未运行类型检查、生产构建或真实后端联调，本次不涉及画布节点结构。

左对齐调整（2026-12-04）：`ToolCallDisclosure.tsx` 移除已回答摘要外层的 `pl-4`，卡片外框与工具条和“已询问”标题左边缘对齐；顶部 8px 间距、卡片内边距及折叠挂载行为保持不变。仅调整现有容器样式，没有新增状态、事件或独立界面职责，无需拆分组件。现有 `scripts/chat-appearance.browser.test.ts` 已同步原 16px 缩进断言，隔离 Edge 回归 1 项通过，覆盖 680px／320px、实时消息与刷新历史一致性、折叠和键盘操作；窄屏截图已核对。未执行类型检查、生产构建或真实后端联调，本次不涉及画布节点结构。

已回答的询问按 `ask.status === "answered"` 显示轻量“已询问”标题，左侧为问答图标，右侧为展开箭头；直接依据问答状态选择展示，不从 `toolName` 推断或映射工具种类。复用 `ToolCallDisclosure` 和项目 Base UI `Collapsible`；所有工具（包括已回答的问答）始终显示“使用工具 | 服务端 toolName”及对应状态样式，不映射工具名。已回答问答在工具条下方另加间距 4px 的“已询问”无底色折叠标题；收起摘要只隐藏题答内容，工具条和折叠标题都保留。标题支持点击及 Enter／空格切换，箭头随展开状态旋转；面板利用 Base UI 测量高度做 200ms 展开／收起动画，减少动态效果时禁用动画，收起后不占位。

问答工具条恢复验证（2026-11-30）：类型检查通过；`MuseToolPartCard.test.tsx` 与 `scripts/chat-appearance.browser.test.ts` 共 46 项通过，确认已回答问答同时展示原始 toolName 工具条及“已询问”标题，摘要收起后工具条仍可见，实时与刷新历史样式一致。更新后的窄屏截图已查看，相关文档 `git diff --check` 通过；未进行生产构建或真实后端联调。

只读摘要继续使用 `AskUserSummaryCard.tsx`，展开内容取消左侧缩进，摘要外框与工具条、“已询问”标题及消息内容左边缘对齐，展开内容顶部留白 2px；摘要使用项目 `border-border` 的 1px 灰色线框与 12px 圆角，宽度使用 `w-full` 撑满消息列可用区域，短问答也保持整行宽度；左右内边距 12px、上下 8px，行高 20px。问题使用 12px 字号和次要色，答案使用 14px 字号、正文色和中等字重。所有宽度统一为问题在上、答案在下的单列布局，题答左边缘对齐、间距 2px，不再按容器宽度切换左右排列。各项之间留白 8px，项内不额外添加上下内边距；移除内部的分隔线，保留卡片外框。使用 `dl/dt/dd` 保留题答对应关系，长文本自然换行。已回答但答案缺失或仅为空白时显示“（未回答）”，不修改 answers。选项标签展示、非活动运行状态、待回答表单和提交逻辑沿用原行为；取消 QA 由工具入口隐藏，不进入只读摘要。历史已回答摘要默认折叠，当前问答从待回答变为已回答时保留用户的展开状态；折叠保留挂载，实时和历史共用展示。

#### 已询问标题下方再次收紧（2026-12-04）

`ToolCallDisclosure.tsx` 将已回答展开内容顶部内边距由 4px 收紧为 2px（`pt-0.5`），同步中文职责注释；摘要卡片自身的字号、内边距、题答和各项间距不变，无新增独立职责，不需拆分组件。`scripts/chat-appearance.browser.test.ts` 更新顶部内边距断言后 1 项通过，覆盖 680px／320px、卡片内部原有尺寸、折叠及键盘操作、实时与刷新历史一致。差异空白检查通过；未运行类型检查、生产构建或真实后端联调。

#### 已询问标题与摘要间距验证（2026-12-04，首次收紧记录）

`ToolCallDisclosure.tsx` 将已回答展开内容子层的顶部内边距从 8px 改为 4px（`pt-2` → `pt-1`），收紧“已询问”标题与摘要外框之间的留白。卡片内部仍为上下布局、题答间距 2px、各项间距 8px；保留折叠挂载和高度动画。已更新中文组件注释，没有新增状态或独立展示职责，无需拆分组件。现有 `scripts/chat-appearance.browser.test.ts` 增加顶部内边距断言后 1 项通过，覆盖 680px／320px、原有卡片内部间距、实时与刷新历史一致、折叠零占位及键盘展开；窄屏截图已核对，差异空白检查通过。未运行类型检查、生产构建或真实后端联调，不涉及节点结构。

#### 摘要去分隔线与紧凑间距验证（2026-12-04）

`AskUserSummaryCard.tsx` 移除内部 `divide-y` 和每项上下内边距，改为题答间距 2px、各项间距 8px，卡片内边距上下 8px／左右 12px。保留上下布局、全宽、12px 问题／14px 答案字号及外框，并同步中文职责注释。仅调整已有只读摘要样式，无新增界面职责，不需拆分组件。现有 `scripts/chat-appearance.browser.test.ts` 1 项通过，实测无内部分隔线、题答和分组间距、内边距及宽屏左对齐；覆盖 680px／320px、长文本换行、短摘要全宽、实时与历史一致及折叠键盘操作。宽屏截图已核对，相关差异空白检查通过；未运行类型检查、生产构建或真实后端联调，不涉及节点结构。

#### 摘要统一上下布局验证（2026-12-04，收紧前记录）

`AskUserSummaryCard.tsx` 移除容器查询和宽卡双列规则，所有宽度均问题在上、答案在下，保留全宽、字号、内边距及分隔线。同步中文职责注释；本次仅调整已有摘要展示，不新增独立职责，无需拆分组件。`scripts/chat-appearance.browser.test.ts` 更新宽屏断言后 1 项通过：680px 与 320px 下题答上下间距均为 4px，宽屏左边缘对齐；短摘要全宽、长文本换行、实时与刷新历史一致、折叠及键盘操作通过，宽屏截图已核对。相关差异空白检查通过；未重跑类型检查、生产构建或真实后端联调，不涉及节点结构。

#### 已回答摘要可读性验证（2026-12-04，左右布局的历史记录）

`AskUserSummaryCard.tsx` 改为按容器宽度切换的题答行，使用细分隔线与 12px／14px 字号层级；保留全宽、左对齐、原始内容和答案还原规则。更新组件中文职责注释，仍是独立的只读摘要展示，无需继续拆分。`scripts/chat-appearance.browser.test.ts` 独立 Edge 验证通过（1 项）：680px 视口下题答左右对齐、列间距 16px、分隔线 1px、内边距 12px／16px；320px 下题答上下排列、间距 4px，长文本无横向溢出。短摘要仍撑满父容器，实时增量、完整快照、刷新历史及折叠键盘操作通过，宽窄截图已核对。

以下为旧版布局验证记录，当前规格以上文为准。

摘要紧凑布局验证（2026-11-30）：`scripts/chat-appearance.browser.test.ts` 通过，实测题答间距 2px、分组间距 8px、上下／左右内边距 8px／12px，并用相同摘要 DOM 的两组短题答确认线框自然收宽；长回答在 320px 内换行，实时与历史样式一致。窄屏截图已核对，相关文档 `git diff --check` 通过；本次仅修改展示类，未重跑类型检查、生产构建或真实后端联调。

受理提示与摘要边框验证（2026-11-30）：确认“已提交，等待服务端更新”来自 `MuseToolPartCard` 的前端 accepted 分支，问答及计划确认两处均已移除，接口返回的正文不做字符串过滤。类型检查通过；`MuseToolPartCard.test.tsx` 与 `scripts/chat-appearance.browser.test.ts` 共 39 项通过，验证受理后按钮仍禁用、问答状态不被前端改写，以及灰色边框为 1px、颜色取 `border-border`、内边距为 12px，实时／历史布局一致。效果截图 `artifacts/chat-appearance/answered-disclosure-narrow.png` 已核对，相关文件 `git diff --check` 通过；未执行生产构建或真实后端联调。

轻量询问折叠验证（2026-11-30）：类型检查与 `MuseToolPartCard.test.tsx` 的 36 项回归通过；`scripts/chat-appearance.browser.test.ts` 最终 1 项通过，覆盖透明标题、16px 缩进、4px 题答间距、16px 分组间距、点击收起后零占位、键盘展开、减少动态效果设置及 680px／320px 下实时与刷新历史一致。截图 `artifacts/chat-appearance/answered-disclosure-narrow.png` 已核对；比较样式时移开鼠标以排除 hover 差异。相关文件 `git diff --check` 通过。测试仍受 Git 忽略规则管理，未进行生产构建或真实后端联调。

此前问答卡片外框验证（2026-11-30，现由轻量折叠布局取代）：类型检查通过；`MuseToolPartCard.test.tsx` 共 36 项通过，覆盖答案展示、缺失答案、原数据不变及已有提交行为。`scripts/chat-appearance.browser.test.ts` 首轮依赖预编译期间导航超时，单独重跑后 1 项通过，核对项目白底卡片、题答色阶、16px 内边距、4px 题答间距、16px 分组间距，以及 680px／320px 下实时增量、完整快照和刷新历史的一致性；窄屏摘要截图 `artifacts/chat-appearance/answer-summary-narrow.png` 已查看。相关文件 `git diff --check` 通过。本地测试文件受 `.gitignore` 忽略，未进行生产构建或真实后端联调。

`ChatBubble` 负责消息容器及 parts 顺序，`MuseToolPartCard` 负责单个工具的状态、输出预览、错误、Todo、计划、QA 与媒体；`ToolCallDisclosure` 负责紧凑提示条与详情折叠。每个工具只渲染一次；旧 `AgentTraceTimeline`、`AskUserTraceRow` 与 Muse 转旧通用事件适配器已删除。用户气泡保留引用、Skill 和附件；`ChatUserMessageContent` 将 Skill 显示为白底标签，名称前带 `/`，仅影响展示，不改消息中的 Skill 数据。

助手正文的每个非空 `parts[].type: "text"` 片段在 `ChatBubble.tsx` 中独立显示为浅灰气泡：背景 `#f1f5f9`，圆角按左上、右上、右下、左下依次为 `4px 22px 22px 22px`，左右内边距 16px、上下 10px。工具区域与紧随其后的文案气泡间距为 16px，由消息容器的直接相邻元素规则统一控制，实时和历史消息共用；其他片段保持原间距。短文案宽度随内容，长文案不超过消息列宽度；保留原 Markdown 段落、列表、链接和表格展示。空白片段不产生空气泡；实时增量和历史消息共用此展示，文本与工具保持原 parts 顺序，工具条、问答、任务计划及工具错误不包进正文气泡。此处只增加文本分支的展示容器，复用 `ChatMarkdownContent`，没有独立状态或事件处理，不额外拆出包装组件。

助手文本气泡验证（2026-11-30）：类型检查与 `git diff --check` 通过；`chatErrorPresentation.test.tsx`、`chatUserMaterials.test.tsx`、`MuseToolPartCard.test.tsx` 共 3 个文件、48 项回归通过。隔离 Edge 加载真实 `ChatBubble` 和项目样式，检查浅灰背景、圆角、内边距、空白片段、Markdown 列表、工具混排顺序、320px 长文本及长链接换行，并确认模拟流式更新保持气泡 DOM 身份；宽／窄截图已查看，无页面运行错误。未执行生产构建或真实后端联调，本地测试文件仍受 `.gitignore` 忽略。

工具后方间距调整验证（2026-11-30）：仅将工具区域到后续正文气泡的间距从 8px 增至 16px；既有 `scripts/chat-appearance.browser.test.ts` 浏览器检查通过，实际测得 16px，宽窄屏及实时／刷新历史保持一致，窄屏截图已核对。`git diff --check` 通过；本次未重跑类型检查、生产构建或真实后端联调。

实时／刷新一致性复查（2026-11-30）：实时 `content/tool` 经 `runMuseCanvasTurn → applyMusePartEvent` 形成 parts；完整 `message` 与历史 `mapMemoryConversationItemToChatMessage` 共用 `mapMuseCanvasHistoryItem`，最终统一由 `ChatMessageList → ChatBubble → MuseToolPartCard/ToolCallDisclosure` 展示。新增 `scripts/chat-appearance.browser.test.ts` 使用真实 SSE 解析及运行器、真实历史 API 校验和 `useChatRunRecovery`；先检查增量消息，再发送完整快照，最后刷新浏览器从历史重建。680px／320px 下三阶段的文本和工具计算样式、宽高、内容顺序及默认折叠状态完全一致，覆盖短正文、Markdown 列表、长文案、空白片段、后端自定义长工具名、成功／失败／取消及错误去重；运行中转圈与刷新后详情展开也通过，截图位于 `artifacts/chat-appearance/`。首轮导航等待超时，改为等待 DOM 加载并预留依赖加载时间后，浏览器测试 1 项通过；既有 `museCanvasRun`、`useChatRunRecovery`、`museCanvasAdapter`、`MuseToolPartCard` 共 4 文件／76 项通过，`git diff --check` 通过。本次没有发现需修复的展示差异，仅补充本地回归测试和说明；测试文件被 Git 忽略，未执行生产构建、真实后端或真实生成任务联调。运行前提见[开发与维护](../engineering/development.md#辅助脚本与验证边界)。

用户正文气泡由 `ChatUserMessageContent.tsx` 的 Tailwind 类设置外观：按参考图使用从左上粉红 `#FF4D8D` 到右下橙色 `#FF9B6B` 的 135° 渐变，圆角按左上、右上、右下、左下依次为 `22px 4px 22px 22px`，保留白色正文和原内边距。实时及历史用户消息共用此样式；素材仍位于气泡上方，Skill 标签、行内引用、助手消息和全局主题保持原样。现有用户消息组件职责独立，本次只修改外观，无需继续拆分；不涉及节点结构、聊天协议或持久化。

渐变气泡验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/chatUserMaterials.test.tsx` 共 8 项通过；使用已安装的 `@tailwindcss/node` 编译真实主题入口及组件类，确认生成预期渐变与四角圆角规则；`git diff --check` 通过。浏览器工具被已有实例占用，未完成完整页面视觉验收；未运行全量类型检查或生产构建。

工具状态保留后端 `status`，不从 `output.isError` 或文案改写；展示层在关联 Job 未终结时沿用执行中提示。工具、计划、问答、媒体各自独立：例如工具 succeeded 不意味着问答 answered。消息级错误和 notice 按后端文字展示并由 React 转义；工具结果按下述规则提取提示，不改写原始业务结果。

此前 Badge 状态标签的验证记录：类型检查及 2 个本地文件共 23 项测试通过，覆盖四种状态颜色和 390px 截图；该外观现由下面的紧凑提示条取代，此处不作为当前样式验收依据。

工具调用使用随内容宽度的紧凑提示条，移除原整块外框与内边距：最小高度 28px、12px 字号、3px 圆角和左侧 3px 竖线。执行中与成功使用浅绿背景（`#e7f6ec`）、绿色文字（`#287d46`）及竖线（`#35b96c`），直接显示“使用工具 | muse_generate_video”这类服务端工具名；成功不单列徽标，执行中显示转圈，失败使用红色并追加“失败”，取消使用灰色并追加“已取消”。图标复用 Tabler；减少动态效果时停止转圈。工具状态仍读服务端 status，关联 Job 未终结时沿用执行中展示；Job 进度及查询错误在提示条下独立可见，调用成功不表示生成完成。`toolName` 是服务端提供的非空字符串，不是前端固定工具枚举；可见标题与无障碍名称均原样使用该字段，不翻译、映射或猜测名称。后端新增工具名无需修改前端映射表，长名称允许换行。

普通工具详情、问答记录和 Todo 遵循[消息来源与手动开合规则](#会话内容的收起与展开动效)。有详情时提示条可通过点击、Enter 或空格展开，使用项目 `Collapsible` 的展开状态语义和焦点样式。无详情时是非交互状态条。提交、禁用、过期和跨 run 限制沿用原逻辑。失败说明始终显示在折叠区外。

实现入口：[工具内容及交互协调](../../src/page/canvaspage/chat/MuseToolPartCard.tsx)、旧紧凑提示条及折叠（已由 [公开活动](../../src/page/canvaspage/chat/ChatActivity.tsx) 替代）。本次拆出明确的标题及详情展开职责，复用现有 Todo 和问答组件，不修改 SSE、节点结构或持久化协议。

工具名直显调整验证（2026-11-30）：移除前端工具名映射后，类型检查与 `MuseToolPartCard.test.tsx` 的 35 项测试通过，包含已知工具名、后端新工具名、中文工具名及 `constructor` 的可见标题和无障碍名称原样展示。本次未重跑浏览器截图或生产构建；下方截图验证属于此前紧凑布局验证。

紧凑提示条验证（2026-11-30）：类型检查通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/chatErrorPresentation.test.tsx` 共 2 个文件、36 项通过，覆盖四态、错误包装提取及去重、原始数据不变、流式确认卡自动展开、问答折叠后保留选项和提交载荷。隔离 Edge 加载真实组件及项目样式，实测提示条高 28px、字号 12px、左边框 3px，确认 Enter／空格展开、计划确认、问答提交、320px 无横向溢出及减少动态效果设置；已查看宽／窄截图，无页面运行错误。本地测试受 `.gitignore` 忽略，未纳入版本控制；未进行生产构建或真实后端联调。

结果包含 `output.error.message` 或 `output.message`（string）时，正文只展示 message 提示，不展示整段 JSON、code 或重复的 errorMessage。完整 output 没有 message 时，依次读取可解析为完整 JSON 对象的 outputPreview、errorMessage 中相同层级；解析前仅剥离已知 `Error processing tool:` 前缀。无法解析的这类包装不直接展示，失败时使用简短通用提示；没有 message 的普通文本摘要保留在可展开详情中，不用正则截取不完整 JSON。`plainToolPreview` 隐藏可解析为 JSON 对象或数组的原始摘要，例如 `muse_get_nodes` 的 `items/missingNodeIds`；只改变展示，不删除完整工具结果。已回答 QA 不显示“已回答”标签；所有 QA 状态的 JSON 摘要均按上述规则隐藏，包括带额外字段的 answers 对象，工具标题继续保留；待答和已答 QA 展示对应问题及答案，取消 QA 不再展示卡片内的状态标签、问题或答案。逐题答案若完整匹配当前题 `options[].value`，显示对应的 `options[].label`；多选按提交分隔符 `", "` 拆开，全部匹配时用顿号连接标签，无法完整匹配则保留原答案（包括自定义回答）。例如 `surreal_3d` 在逐题答案区显示为该题选项的“超现实3D艺术风（奇幻解构）”。此为展示转换，不修改原 output、outputPreview、ask.answers 或 status，也不改 resume 提交值；即使错误提示与 succeeded 同时出现，也不由前端改写状态。Todo、QA 保留在详情区域，Job 状态独立显示在折叠区外。实时事件与历史消息共用 MuseToolPartCard。

`muse_generate_text` 的任务结果若没有 `message`，且完整 `output` 或 JSON 格式的 `outputPreview` 含 `tasks` 数组或 `guide` 文案，工具卡片把每项 `tasks[].label` 与 `tasks[].status` 转成“保温杯产品介绍：已完成。”这类中文说明，再显示 `guide`；不展示 `task_id`、`node_id`、`wait_for_result` 或整段 JSON。已识别状态的展示文案为 succeeded／已完成、failed／失败、running／进行中、pending／待处理、cancelled／已取消；其他状态只显示“状态已更新”。这些是工具输出的展示字段，不改变 `museChatProtocol.ts` 定义的传输结构或结果数据。已有 `message` 优先，普通文本摘要仍照常展示。

2026-11-23 原始 JSON 隐藏验证：完整 `npm run typecheck` 通过；`MuseToolPartCard.test.tsx` 与 `museCanvasAdapter.test.ts` 共 35 项通过，覆盖节点查询 JSON 对象／数组不渲染、输入数据不变、message 和普通文本保留，以及 QA、计划和 Job 展示回归。`git diff --check` 通过。本次只修改工具卡片展示，未变更接口或节点结构；未执行生产构建和真实后端联调。

本轮文本任务展示验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx` 的 18 项测试通过，覆盖 `output`／`outputPreview` 两种任务结果来源、原始 ID 与 JSON 不显示、原有 message 优先和普通文案保留；`git diff --check` 通过。该本地测试文件受 `.gitignore` 忽略；本轮未执行生产构建或真实后端联调。

本次红框文案清理验证：`MuseToolPartCard.test.tsx` 12 项通过，核对已回答 QA 的裸 answers 摘要和“已回答”标签均不显示，带其他字段的输出、普通提示、取消标签及逐题中文答案仍保留；TypeScript 检查、生产构建、脚本语法和 `git diff --check` 通过。生产预览 `canvas-toolbar-smoke.mjs --chat-upgrade` 确认提交仍发送原 value，回答后只展示工具标题、题目和中文答案；390px 截图已核对，预览服务已关闭。构建仍有既有大分包提示，未做真实后端联调。

本次更正恢复 message 结果的工具名称和状态标题；MuseToolPartCard.test.tsx 与 museCanvasAdapter.test.ts 共 2 文件／15 项通过，分别核对 succeeded／failed 与失败提示同时展示，保持后端状态不变。类型检查、生产构建和 git diff --check 通过，构建仍有既有分包体积告警。隔离生产页面确认“muse_get_entity／成功／下游服务拒绝了网关身份”同时显示，无整段 JSON 或错误码；未调用真实后端，验证服务已关闭。

## 请求格式与核心字段

Chat 发往 `/agent-api/v1/agent/canvas/public/agents/chat`。下表是 Chat HTTP 字段，不是浏览器 MuseChatRequest、React Flow 节点或画布保存包。

当前实际发送字段、完整示例与素材链路核查见[Chat 入参核查](chat-request-payload.md)。当前会话中每份完整 `uploadResult` 已通过 `muse_assets` 发送；Entity 同时发送完整节点；创作档案 convert 返回的完整节点也逐项加入该数组。这些素材的登记状态只用于展示，发送时不执行审核。

| 字段 | 类型、条件及约束 |
| --- | --- |
| `session_id` / `request_id` | 必填 string；request_id 为 UUID，同次重试不变 |
| `project_id` / `flow_id` | 必填非空 string，固定发起时画布身份 |
| `prompt` | string；原样保留会话正文（含前后空格），仅有素材或 Skill 时发送空字符串，不补写提示词；是否允许空正文由后端判断 |
| `muse_mode` | 必填 `agent` / `image` / `video` |
| `muse_refs` | 可选数组；每项 `{ids,type,name,range?}`；ids 是必填非空 string[]，当前固定为单个节点 ID 的数组（含 Entity），无默认值，不双传 id/ids，type 为 image/video/audio/text/entity，name 非空。相同节点一项 |
| `muse_refs[].range` | 可选 `[number,number][]`；最终 prompt 的 UTF-16 半开范围，覆盖含 @ 的文本，不拆开代理对；未 @ 的素材省略 |
| `muse_assets` | object[]；上传项为完整 uploadResult（上传响应 items 单项），Entity 项为完整节点（含 content.results）；档案项为 convert 返回的完整 data.nodes[] 单项；已有图片、视频、音频为当前完整节点。没有这些素材时为 []，文本仍只发送 muse_refs。不裁剪扩展字段，保留 Entity 节点外层，不另加类型标记 |
| `skill_refs` | SkillRef 数组；包含 key/name 与正文 UTF-16 范围，无选择为 []；不双传 requiredSkills |
| `generation_options` | image/video 当前模式对应 `{model,params}`；Agent 不发送生成面板。没有面板顶层 capability |
| `params` | 对象；只传当前模型或模式 `params[]` 声明且已选的键，视频附带当前模型确有的所选 `capability`。值保持接口 JSON 原类型；不补缺字段，不检查选项或类型。素材数量仅按当前层 `materials` 控制发送 |

2026-11-21 用户确认后端已将 `generation_options.video.params.generate_audio` 改为可选字段，此确认覆盖原 MD 的视频必填要求。未选择时省略该字段，不补默认布尔值，也不因此阻止发送；已选择时直接提交接口原始 JSON 值（包括 `false`），由后端校验传入值。未确认省略后的后端默认行为，不推断为开启或关闭。

引用示例（字段片段）：`{"muse_refs":[{"ids":["node-a"],"type":"image","name":"图 A","range":[[0,4],[7,11]]}]}` 对应 prompt `@图 A 和 @图 A`。`@` 不会把每个节点全量塞进请求；完整节点保存在浏览器提交记录，供受理后落图。上传节点同时包含在完整 `muse_assets[].resultData` 中；AS 的读取关联与 convert 新节点可读性仍需 B02/B03 联调确认。

### Chat 发送校验职责（2026-11-21 调整）

`agentsChatStream` 映射 HTTP 字段名并将引用 ID 包装为单元素数组后 JSON 序列化请求，不运行请求 Schema。`useChatSend` 不再执行模型目录复核、视频能力白名单、参数枚举与必填检查、素材数量／种类检查、Skill 数量／适用性检查，也不在 POST 前复核已有画布引用是否存在。模型选择仍沿用现有可用性规则；画布已删除显式重试入口，每次主动发送读取当前输入构造新请求。

本地恢复记录不再解析完整业务请求 Schema，仅检查 sessionId/requestId/projectId/flowId 的事务身份，原 payload 完整保存；本地展示快照仅检查引用容器为数组，不按引用名称、类型和 range 再次校验。会话锁、画布身份、幂等记录与持久化故障保护继续生效。已有上传／转换准备流程、真实节点结构处理以及收到匹配 initial 后落图继续保留；这些步骤失败仍按原逻辑提示。已删除素材数量提示组件、计数与超限判断；Chat 模型菜单不显示目录请求错误，Skill 不再限制模式切换，参数回调不按目录枚举拒绝当前值。全空输入按钮保持不可发送。

本次仅调整首次 `/chat` 及其原请求重试；QA／计划的 `/resume` 交互和 SSE／历史响应解析不变。遵循当前新字段构造请求，不新增旧字段兼容；上传完整结果已按用户要求接入 `museAssets`；B01 保留后端关联／历史回显联调，Entity 载荷已明确为完整节点，档案载荷已明确为完整 convert 节点，B02/B03 的后端读取关联仍待联调。接口明确拒绝时展示原 `msg`／SSE 错误文字，保留当前草稿和素材，不提前落图。

### 人脸审核图标

首页和画布 AI 会话的 Agent、图片、视频模式均不创建或轮询人脸审核批次。发送、原请求重试和恢复都不等待审核，也不生成新的审核状态。只有[节点生成](runner.md#节点生成前人脸审核)按所选模型执行审核。

`useHomeChatComposer` 和 `useChatComposerMaterials` 通过 [displayChatAttachment](../../src/page/canvaspage/chat/chatComposerMaterials.ts) 复用 `readChatAuditDisplay` 读取已有标记。普通图片和视频取当前结果，Entity 取 `content.results` 中的 `main` 和 `triple` 图片。优先读取 `is_asset_registered`，新字段为 `undefined` 时才读取 `isAssetRegistered`。只有明确的 `true` 表示已登记，缺失、`null` 或 `false` 均不能推断为通过。Entity 至少有一张图片且全部当前图片已登记才显示整体通过，音频不参与。

素材条、正文 `@` 标签、消息附件与历史图标保留原样。画布会话继续给 `ReferenceMediaStrip` 传入空的 `auditByUrl`，保留 `ChatEntityChip` 名称点击和 `EntityAuditPopover` 逐图详情。首页沿用 `ChatReferenceChip`。两处均不订阅节点的临时审核缓存。

### 模型切换后的审核失败展示

节点输入框和上游参考卡仍由 `useNodeAuditDisplay` 依据目标模型筛选临时失败状态。切换至免审核模型时隐藏失败图标、提示和红框，切回后恢复。成功和处理中状态照常显示，上传错误独立保留。

消息列表还会读取 `ChatMessage.assets[].auditStatus` 的浏览器快照，因此控制器在返回 `visibleMessages` 时额外派生展示副本：免审核时只将用户消息附件中的 FAILED 置为 `undefined`，供 `ChatUserMessageContent` 的缩略图和正文引用共同读取；SUCCESS／PROCESSING 与服务端已登记标记保留。原消息数组、`museAssets`、正文与引用范围不变；切回审核模型使用原消息，失败提示恢复。该处理没有新增接口或持久化字段，不向消息快照回写。

以下为旧版会话主动审核时的历史验证记录，当前入口以[会话引用保存与验证](#会话引用保存与验证)为准。

2026-12-08 消息列表补充修复：原消息直接返回导致免审核模型仍展示 FAILED 快照，先以真实控制器和 `ChatUserMessageContent` 渲染用例复现，再验证修改通过。定向执行 `useAiChatDialogController.materials.test.tsx`、`useChatSend.assetRegistration.test.tsx`、`chatAuditMaterials.test.ts`、`useHomeChatComposer.test.tsx`、`nodeAuditDisplay.test.tsx` 共 77 项通过，覆盖消息中图片／视频／Entity 的失败缩略图、正文引用、成功与审核中保留、切回恢复、Agent 隐藏及原消息不变，并回归三个入口与发送流程。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。本次仅补控制器展示派生，不新增组件或改节点适配；未做真实浏览器及后端联调。回归用例追加在既有被 Git 忽略的 `.test.tsx` 中，未强制纳入版本控制。

## 事件、恢复与中断

### 消息列表滚动跟随

任务卡变化期间，[useChatMessageAutoScroll](../../src/page/canvaspage/chat/useChatMessageAutoScroll.ts) 根据消息内容是否超出视口判断用户的上翻操作。Edge 执行被动滚轮回调时可能已经到达顶部，此时 `scrollTop` 为 0，仍须暂停跟随，避免卡片更新把阅读位置拉回底部。内容不足一屏时上滚不暂停跟随。验证覆盖 `useChatMessageAutoScroll.test.tsx` 与 `scripts/chat-task-dock.browser.test.ts` 的会话切换场景。

消息区域的左右 16px、顶部 16px 留白由 `ChatMessageList.tsx` 内部的消息内容层提供；`ChatConversation.tsx` 本身不再设置这些 padding，让 `ScrollArea` 视口铺满消息区。空会话／加载占位单独保留相同留白。此前留白在视口外，鼠标落在左右或顶部空白时命中外层容器，滚轮无法向内传给子级视口；现在边缘与正文共用浏览器原生滚动，不新增滚轮转发、阻止默认行为或全局监听。顶部留白随历史内容滚动，左右正文边距保持 16px；QA、任务卡、历史摘要和自动跟随逻辑不变。

本次只调整既有消息容器的留白归属，没有新增独立界面职责或状态，不拆分组件；维护两个组件的中文职责注释。新增本地 `scripts/chat-scroll-regions.browser.test.ts`，用真实 `ChatConversation`、`ChatMessageList` 与自动跟随 Hook 逐点发送鼠标滚轮，区分卡片问题与边缘命中问题。

边缘滚动验证（2026-12-04）：修复前真实滚轮检查复现左右及顶部三处留白、上下两方向共 6 个阻塞组合，视口位移均为 0；正文、用户消息、QA 标题／选项／禁用选项、任务行／工具按钮、历史摘要和代码块均能滚动。修复后运行 `scripts/chat-scroll-regions.browser.test.ts` 与 `useChatMessageAutoScroll.test.tsx`，2 文件共 5 项通过；760／390px 各 26 组滚轮检查（含底部边缘），共 52 组全部通过。随后独立运行 `scripts/chat-autoscroll.browser.test.ts` 1 项通过，验证宽窄屏初始触底、流式增长、小幅上翻暂停、阅读位置保持、手动触底恢复及发送受理触底回调。检查使用隔离消息宿主，不代表用户当前会话已逐条复现；未修改全局滚轮、跟随 Hook、接口、QA 提交或画布节点结构。代码／文档差异检查通过；本轮生产代码仅改布局类和注释，未重复类型检查、生产构建或真实后端联调。新增测试依照现有 `.gitignore` 保留在本地。


展开态消息视口由 `ChatMessageList.tsx` 的 `ScrollArea` 承载，`useChatMessageAutoScroll.ts` 统一管理跟随状态。打开或切换会话时定位最新消息；用户未主动上翻时，新增消息、流式正文及 Todo／QA 等卡片高度变化继续触底。暂停跟随由向上的滚轮／触控板、单指向下拖动超过 2px、向上阅读按键或滚动条操作触发，不再单凭 `scrollTop` 减小判断用户意图；问答切题聚焦、卡片转为摘要和浏览器布局修正不会误关跟随。输入框编辑、按钮空格和 Ctrl + 滚轮缩放不作为上翻。`chatScroll.ts` 仍以距底部不超过 8px 判断触底并恢复跟随。暂停期间消息与卡片正常更新，新问答不强拉阅读位置；消息区不提供“回到最新”按钮。主动发送仅在本轮首次 `initial` 已受理时恢复跟随，重复 `initial` 不再次触底；发送拒绝或未受理的网络失败不改阅读位置。

历史前插沿用 `useChatHistoryPages.ts` 的首个可见气泡锚点；程序恢复锚点产生的滚动事件不重新开启跟随。消息正文变化、程序位移与 `ResizeObserver` 通知共用一次 `requestAnimationFrame` 触底调度，执行时再次检查跟随状态，避免已排队的触底覆盖随后发生的主动上翻。观察器同时监听内容和消息视口，覆盖问答异步展开、选项换行、输入区变高及窗口缩放；不依靠固定 40ms 延时猜测布局结束。空会话出现首条消息或错误提示后重新绑定监听；切换会话或卸载取消旧帧并清理监听，同一会话的流式更新和历史翻页不强制重置。Hook 保留 `scrollToLatest` 供发送受理回调使用；不修改问答提交、SSE 或画布节点协议。

连续问答自动触底修复验证（2026-12-04）：先在原 Hook 上模拟无用户输入的位置上移，新增回归复现跟随被误关（1 项失败、原有 4 项通过）；修复后 `useChatMessageAutoScroll.test.tsx` 10 项通过，覆盖程序位移、键盘／触摸／滚动条意图、视口尺寸变化、上翻打断排队触底、历史锚点及空会话监听。`scripts/chat-autoscroll.browser.test.ts` 1 项通过，在 760／390px 下使用真实消息与问答组件验证长问答选择、切题聚焦、确认后转摘要、新问答出现、选项增多、视口从 500px 缩至 340px、长 Todo 和主动上翻后新问答不抢位置；每个跟随场景的距底部误差均不超过 2px。已查看 `artifacts/chat-autoscroll/qa-390.png`；TypeScript 全量检查与差异空白检查通过。测试文件按现有 Git 规则留在本地；使用隔离数据和模拟受理，不代表真实 SSE／后端联调，未执行生产构建。本轮只修改既有滚动 Hook 的职责，不新增界面区域或拆分组件。

按钮移除验证（2026-12-03）：`npm run typecheck` 退出 0；定向 Vitest 命令包含 `useChatMessageAutoScroll.test.tsx` 与 `useChatSend.test.tsx`，实际仅发现前者，共 3 项通过，覆盖上翻暂停、调用触底后恢复、历史锚点与切换会话、空会话首条消息监听。测试已删除按钮显示状态断言，保留跟随状态和滚动位置断言；文件受现有 Git 忽略规则管理。首次运行因沙箱阻止 esbuild 子进程而失败，获准重试后通过。此次仅移除既有消息区域的按钮及传参，无独立新增职责，不进一步拆分组件；该阶段未执行浏览器检查，后续结果见下节；未执行生产构建或真实接口联调，不将 Hook 测试等同完整发送链路验证。

#### 按钮移除后的浏览器滚动验证（2026-12-03）

执行 `node node_modules/vitest/vitest.mjs run scripts/chat-autoscroll.browser.test.ts`，1 个浏览器测试通过，内部覆盖 760px 与 390px 两种宽度。隔离 Edge 挂载真实 `ChatConversation`、`ChatMessageList` 和 `useChatMessageAutoScroll`，使用真实 `mouse.wheel` 上下滚动；业务消息由宿主注入，不访问业务接口。检查打开后触底、底部新增消息与分段正文持续跟随、小幅上翻暂停、上翻阅读期间新增消息与分段正文不抢位置、手动滚回底部恢复跟随、保留的发送受理触底回调，以及各状态均无“回到最新”按钮。

宽屏阅读期间内容高度从 2757px 增至 2990px，`scrollTop` 保持 1501px；窄屏从 2925px 增至 3242px，`scrollTop` 保持 1585px；恢复跟随后两种宽度距底部均为 0px。无页面异常、控制台错误、失败响应或意外业务请求。截图保存在 `artifacts/chat-autoscroll/history-760.png`、`history-390.png`、`latest-760.png`、`latest-390.png`，已查看宽屏历史和窄屏底部截图。首次脚本使用当前 Vitest 不支持的 `expect.poll`，改为已安装 Playwright 的等待断言后通过，未改生产代码；浏览器和本轮服务均已关闭。脚本按现有测试命名规则被 Git 忽略。本次不覆盖完整业务页面、真实 SSE、后端历史分页／前插锚点或生产构建。

| 事件 | 消费规则 |
| --- | --- |
| initial | requestId 必须匹配；绑定真实 runId，先持久化受理身份，再落图和清理原输入 |
| segment | 按 messageId/index 打开本轮气泡，不作为已完成游标 |
| content | selectedResultId/results；Entity 按 results[].type 读取 main、triple、audio，各图片结果独立保留审核标记 |
| tool | started 建立工具；completed 按 toolCallId 归位；重放 started 不抹掉已完成状态 |
| ask_user | sourceToolCallId 挂在所属工具；普通卡读 questions，cardType=modelSelection 时读 modelQuestion／paramsQaByModel，详见下方模型 QA |
| todo_list | 挂到所属工具；confirm 为计划确认，不把 Todo 清单状态当确认状态 |
| media_result | 图片／视频按真实 taskId/toolCallId 更新；文本按 jobId/nodeId 进入完整卡片查询，见下方文本 Job 落图说明 |
| message | message.item 完整替换对应气泡 parts，包括空数组；清理该工具的旧缓冲事件 |
| result | 无完整快照时校正唯一文本片段；多文本分配规则待 B06，不覆盖全部混合片段 |
| done | 所有 reason 解锁；awaiting_user 保留运行供卡片回答，其他 reason 清除对应活动指针；error 不再通过额外历史查询延迟解锁 |

`museMessageParts.ts` 是纯片段更新逻辑；`museCanvasRun.ts` 负责连接、归位缓冲、受理及收尾。卡片／完成／媒体事件先于来源工具时暂存，来源到达后重新归位；不能因为 partIndex:null 追加到最后一个气泡。不同 run 的消息不串写。

刷新先读取历史与 activeRun，再接 events。同页已知运行的自动续接带最后完整消息游标，重试次数和手动恢复见[断网续接与手动重试](#断网续接与手动重试)。

QA 卡片每次只展示一题，顶部用 12px 次要文字显示等待状态，右侧胶囊标出“第 n / N 题”。题目 `header` 作为 12px 品牌色分类，问题正文为 16px、600 字重、24px 行高，不再添加 `Q：`；描述为 12px、20px 行高。选项为 14px 的单列卡片，所有屏宽均一行一个、占满可用宽度，单行高度为 32px、行间距 6px；长选项自然换行并增高，避免裁切文字。`A1`、`A2` 以低强调编号展示，无障碍名称继续使用 `A1：选项名称`，提交仍使用原选项 value。选中项采用 `primary/5` 浅底与品牌色描边，不显示右侧空心圆、方框或勾选图标，保留 `aria-pressed` 和禁用状态。普通 QA 与模型 QA 均不展示自定义输入框，普通题选择后端候选，`duration_seconds` 使用接口 `range` 范围内的整秒滑杆；卡片内边距 12px、圆角 12px，主区域间距 12px、题目区内间距 8px，其中问题标题与说明文字之间单独收紧为 4px，底部导航用细线与回答区分隔并留 8px 顶部间距。

普通单选题选择有效候选后自动进入下一题，不显示“下一题”按钮；多选题允许继续增删候选，时长题允许继续调整滑杆，两者在非末题点击“选好了”前进。第二题起可用“上一题”返回修改，返回后点击原单选答案也会前进，不取消该选择。单题或最后一题仍显示“确认”，选择本身不触发提交。导航按钮高 32px、最小宽度 80px、字号 14px：“上一题”为 outline，“选好了／确认”为 default，文字居中。切题后焦点移到新题标题；当前题为空或答案超长时，在题目旁提示原因。确认时复核全部题目，若有缺失则跳到首道待回答题；未发送前和提交失败后保留草稿。卡片失效、过期、提交中或已受理等待服务端更新时，选项及“上一题／选好了／确认”统一禁用，停留在当前题；提交失败且共享锁解除后恢复操作，保留当前题号和草稿。

待回答卡片阅读层级优化（2026-12-04，以下为收紧前验证记录，当前布局以上文单列规格为准）：仅调整 `AskUserPendingCard.tsx` 现有题目、选项、输入框和导航的展示层，保留当前 QA 分支解析、原始答案、校验、提交锁及焦点时序；先前已回答摘要的 12px 问题／14px 答案样式不变。检查连续 JSX 的职责后，仍是一道题及其导航，没有新增独立业务区域或状态源，因此不额外拆分组件。已维护组件职责及选中态、导航布局的中文注释。 本轮 `askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 和 `scripts/chat-qa.browser.test.ts` 共 3 文件、71 项通过；浏览器再加载完整 Tailwind、基础样式和聊天 Less 单独复验通过，实测 760／390／320px 的 16／14／12px 字号层级、至少 44px 选项高度、宽屏分列／窄屏单列、选中勾选及无横向溢出。三种宽度均通过分支切换、真实提交 Hook、隔离 resume/events 和刷新历史验证，无页面错误或未配置业务请求；宽窄截图 `artifacts/chat-qa/selection-760.png` 与 `selection-320.png` 已目视核对。类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、本次文件 `git diff --check` 通过。没有执行生产构建或真实后端联调，未改画布节点结构。浏览器脚本沿用已有 Git 忽略规则。

紧凑单列调整（2026-12-04）：按用户反馈将选项固定为一行一个，收紧卡片内边距、区域间距、选项及输入／导航高度，16／14／12px 字号层级与选中标记保持不变。只改现有样式和职责注释，不新增组件区域或修改交互。`scripts/chat-qa.browser.test.ts` 同步单列及 36px 选项高度断言后 1 项通过，覆盖 760／390／320px、无横向溢出、分支切换、提交及刷新历史；宽屏截图已目视核对。相关文件 `git diff --check` 通过；本次未重跑类型检查、单元测试组、生产构建或真实后端联调。

选项装饰简化（2026-12-04）：移除 `AskUserPendingCard.tsx` 右侧勾选及未选中标记，删除可见的“自定义回答”标签，以输入框 `aria-label` 保留可访问名称；选中高亮、占位提示、输入及提交行为不变。删除闲置图标导入并同步中文职责注释，仍属现有组件展示职责，无需拆分。`scripts/chat-qa.browser.test.ts` 更新为无图标、无可见标签并保留输入可访问性断言后 1 项通过，覆盖 760／390／320px、分支切换、提交和刷新历史；宽屏截图已核对。本次未运行类型检查、生产构建或真实后端联调。

标题说明间距调整（2026-12-04）：`AskUserPendingCard.tsx` 仅在说明段落增加 `-mt-1`，将标题与说明间距从 8px 减至 4px，说明到选项的间距仍为 8px；没有说明的题目不受影响。同步组件及局部中文注释，无新增界面职责。`scripts/chat-qa.browser.test.ts` 增加实际几何间距断言后 1 项通过，覆盖 760／390／320px、分支切换、提交及刷新历史；相关文件差异检查通过。本次未运行类型检查、生产构建或真实后端联调。

#### 选项与输入框等高验证（2026-12-04）

`AskUserPendingCard.tsx` 将选项最小高度从 36px 改为 32px、上下内边距从 6px 改为 4px，与现有 32px 输入框统一；继续保持单列、无勾选图标及自定义输入无障碍名称。长文本允许换行增高。只调整现有展示类与中文职责注释；检查现有题目、选项和导航后，没有新增独立业务区域，不另拆组件。

`scripts/chat-qa.browser.test.ts` 独立 Edge 验证通过（1 项）：760／390／320px 下单行选项与输入框实测均为 32px，原 16／14／12px 字号、标题说明 4px 间距、单列及无横向溢出断言通过；分支切换、提交与刷新历史恢复通过，无页面异常或未配置业务请求，截图已核对。`askUserQuestions.test.tsx`、`MuseToolPartCard.test.tsx` 共 70 项通过。两项浏览器检查首次并行启动发生页面加载超时，分别重跑后均通过。本次相关差异空白检查通过；未运行类型检查、生产构建或真实后端联调，不涉及画布节点结构。浏览器脚本仍按现有 Git 规则忽略。

QA 提交中状态由 `MuseToolPartCard` 通过可选布尔属性 `submitting`（默认 false，仅用于 React 展示，不进入接口或持久化）传入 `AskUserQuestionsCard`。最终确认按钮复用 `AppButton.loading` 显示转圈及“正在提交”，并设置忙碌、禁用状态；按钮最小宽度为 80px，加载时按内容扩宽，避免文字和图标挤出。卡片下方不再单独显示“正在提交”，受理后按钮继续禁用直至服务端更新，提交与接续期间的等待提示由 `ChatMessageList` 统一展示，卡片不另加提示；失败后共享提交状态清除，按钮恢复“确认”，草稿不丢失。可操作时保留原有翻题校验和请求流程；`AskUserQuestionsCard` 统一使用 `disabled || expired || submitting` 锁定填写、导航和确认，复用现有问答子组件，无新增状态或拆分职责。

#### 问答导航禁用一致性验证（2026-12-04）

原因是旧实现仅给填写控件和最终确认传入锁定状态，“上一题／下一题”没有 `disabled`，且下一题逻辑允许锁定时翻阅。`AskUserPendingCard.tsx` 现以 `disabled || expired || submitting` 统一锁定填写、导航和确认；下一题处理同时检查锁定状态。复用项目 Button 原生禁用及灰色样式，不新增锁定状态源；解锁后保留当前题号和草稿。同步组件和导航函数的中文注释，原有单题表单及导航职责完整，无需再拆组件。

`askUserQuestions.test.tsx` 新增禁用、过期和单独 submitting 三种状态的多题回归：修复前均复现导航未禁用，修复后与 `MuseToolPartCard.test.tsx` 合计 73 项通过，覆盖中间题上一题／下一题、末题上一题／确认、锁定点击无效及解锁继续提交。`scripts/chat-qa.browser.test.ts` 1 项通过，在 760／390／320px 下用真实提交 Hook 分别暂停 resume 回执与后续 events，确认提交中和已受理阶段“上一题”与确认同时禁用，并检查选项、输入框禁用、最终答案及刷新历史恢复；无页面异常或未配置业务请求，已查看受理后截图。差异空白检查通过；未运行类型检查、生产构建或真实后端联调。本次不涉及节点结构，测试文件沿用现有 Git 忽略规则。

按钮提交态验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx` 共 26 项通过；TypeScript 全量检查与 `git diff --check` 通过。临时编译并静态渲染真实 `AskUserQuestionsCard`，确认提交中按钮包含转圈、“正在提交”和 `aria-busy=true`，普通状态恢复“确认”。未做浏览器视觉验收、真实 resume 接口联调或生产构建。

### QA 仅使用候选作答（2026-12-04）

本轮移除普通与模型 QA 的自定义输入框及整条草稿逻辑，取代此前输入框样式和自定义交互说明；下方旧验证记录保留为历史。本轮只改 QA，不涉及 models 接口、后端题目 Schema 或历史持久化格式。

- `AskUserPendingCard.tsx` 保留当前逐题、单列选项、选择高亮和统一锁定；删除 Input 及文字事件，未选提示统一为“请选择选项”。没有选项时显示不可回答提示，不增加输入能力；问题说明关联到整个问题区域。
- `askUserQuestions.ts` 的草稿仅含 `selected`；清理时保留当前可见题的合法选项，`readAskAnswers` 只序列化选择，删除原文保留参数和自定义优先逻辑。`validateAskAnswers` 增加无候选题拦截，仍沿用原题号与长度约束。
- `MuseToolPartCard.tsx` 初始化和 actionId 变化时只重置选中项；提交、失败恢复、原轮次续接不变。`AskUserSummaryCard.tsx` 不改，旧历史自定义答案仍可查看。
- 未新增接口字段或前端配置，`options` 仍为可选数组，`multiSelect` 仍仅在 true 时多选；提交保持 `{sessionId, runId, actionId, answers}`，不携带草稿结构。

检查现有组件职责后，本轮仅删减输入区并增加同区域的空状态，没有新增可独立拆分的业务区域；维护本次改动函数的中文注释，不增加组件、Hook 或 Store。

本轮验证：`askUserQuestions.test.tsx` 24 项、`useChatAskSubmission.test.tsx` 7 项、`MuseToolPartCard.test.tsx` 55 项、`chatStreamProtocol.test.ts` 3 项，共 89 项通过；覆盖普通及模型候选选择、无选项／空数组拦截、遗留 custom 不进入草稿与答案、分支清理、锁定恢复、原平面字符串提交及两类旧自定义历史原文。`scripts/chat-qa.browser.test.ts` 首次页面加载超时，单独重跑 1 项通过；760／390／320px 均验证无输入框、32px 单列选项、焦点、模式切换清理、提交中／受理锁定和刷新历史，单次 resume／events、两次历史查询，models 请求为零，无页面错误或意外业务请求。已查看 `artifacts/chat-qa/selection-320.png` 和 `history-760.png`。全量类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、UTF-8 与本次文件差异检查通过。测试文件按现有 `.gitignore` 留在本地；未执行生产构建或真实后端联调。


### QA 选择后自动前进（2026-12-04）

普通与模型 QA 共用 `AskUserPendingCard.tsx`：单选点击有效候选立即前进；多选增删保持当前题，非末题以“选好了”继续。最后一题统一保留“确认”，只有点击确认才提交完整答案；无选项、空白或超长答案不自动跳题。返回后再次点击原单选答案仍能继续，避免移除“下一题”后无法沿用答案。

选择时先清理并写入草稿，再用本次答案调用 `resolveAskQuestions` 获取新分支题数，模型／模式题不依赖上一帧的可见题数。分支切换继续清除隐藏题及失效候选，合法同题答案保留；切题沿用标题焦点，提交中、过期或禁用时均不能选择或翻题。接口字段、平面 answers 格式和历史回显不变，不涉及 models 接口。

本轮检查组件职责：修改仍限于现有单题选择和导航，没有独立的新界面区域，不额外拆组件；已维护组件、草稿更新、前进和选择函数的中文说明。定向测试与隔离浏览器脚本同步改为实际点击选项。

验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/askUserQuestions.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/useChatAskSubmission.test.tsx src/api/chatStreamProtocol.test.ts` 首轮 95 项通过；补充模型切换、无效答案和多选锁定边界后单独重跑 `askUserQuestions.test.tsx` 31 项全部通过，连同其余 60／7／3 项共 101 项通过。补充测试运行时出现已有端口占用提示，但测试正常结束、退出 0。`node node_modules/vitest/vitest.mjs run scripts/chat-qa.browser.test.ts` 1 项通过：760／390／320px 下自动翻题、焦点、模式变更、末题不自动提交、提交中与受理锁定、刷新历史回显均通过；每种宽度各一次 resume、一次 events、两次 context，models 请求为零，无页面错误或意外业务请求。全量类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 和 `git diff --check` 通过。测试脚本仍按既有规则留在本地；未运行生产构建或真实后端联调。

### 已取消 QA 的展示（2026-12-04）

> 本节记录已退役的嵌套问答。当前独立 `card.ask_user` 取消后保留[可展开的问询记录](#继续发送或取消后的问询记录)。

`memory/context` 返回的 `parts[].ask.status === "cancelled"` 不再展示问答卡片，包括“已取消”标签、题目、候选及答案。`MuseToolPartCard.tsx` 在派生展示卡片时过滤取消 QA，并同步排除其详情判定；没有其他正文或任务卡时，不保留空的展开入口或详情占位。普通与模型 QA 使用同一规则，实时 SSE、完整 message 和刷新历史一致。QA 主动取消与 Todo 同走 resume，收到服务端取消终态才隐藏，详见下方取消入口。

工具条仍按工具片段自身 `status` 展示，保留截图中的“使用工具 | ask_user · 已取消”；不根据工具取消状态推断 QA 状态，也不删除助手说明、其他工具结果、错误或任务卡。不改写 context 原始数据、`parts`、`ask`、历史答案和提交协议，不涉及 models 接口。待答、已答与旧自定义历史回显保持原行为。本次仅调整既有卡片展示判定，没有新增组件职责或拆分需求，已维护入口和分支中文注释。

验证：`MuseToolPartCard.test.tsx` 60 项、`askUserQuestions.test.tsx` 24 项通过。新增用例经真实 context Schema 和历史适配渲染消息列表，覆盖普通／模型取消卡、工具成功／取消状态独立、正文保留、无空详情入口、输入对象不被改写；同一组件从待答变为取消后立即移除旧卡，仍能展示其他工具说明。额外运行 `museCanvasAdapter.test.ts` 8 项通过、1 项未通过：第 42 行旧用例要求省略 options 且携带 optionItems 时解析失败，但当前 Schema 的 options 已可选且会剔除未知字段；该断言不经过本次展示组件，本轮未修改协议或此旧用例。全量类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与本次文件 `git diff --check` 通过。测试文件继续按现有规则留在本地，不强制加入 Git；未做真实后端联调或生产构建。

### QA 时长滑杆（2026-12-04）

普通和模型 QA 中，只有 `id === "duration_seconds"` 的题目使用单值滑杆；其他题目保留原候选按钮、多选和自动前进规则。仅消费本次 AI 对话卡片，不访问 models 接口或模型配置 Store，也不把主输入区的模型参数控件接入 QA。

按本次用户提供的后端新结构截图，时长题直接携带 `range`，`options` 可以为空：

```json
{
  "id": "duration_seconds",
  "header": "时长",
  "question": "请输入时长（秒）",
  "description": "支持 3–15 秒，默认 10 秒。各镜头时长不同时，可分别填写。",
  "multiSelect": false,
  "options": [],
  "range": { "min": 3, "max": 15, "default": 10 }
}
```

`isMuseQuestion` 保留 `range`，普通题、模型基础题和模式分支题在 SSE、完整消息及 memory/context 中共用同一结构。`getAskDurationRange` 仅读取 `range.min`、`range.max`、`range.default`；不再从 `options[].value`、label 或描述推导范围和默认值，也不兼容旧选项格式。`__muse_unset__` 不参与时长展示、范围和提交。题干描述原样展示，不据“各镜头”等文字生成额外字段或自由输入框。

三个 range 子字段为必填数字；前端沿用整秒选择，要求均为安全整数，min ≤ max 且 min ≤ default ≤ max。缺少 range、倒置范围、越界默认值或不支持的精度均不补造范围／默认值；缺少子字段或子字段类型错误由协议校验拒绝。范围数值不可用时展示“暂无可用时长范围”，禁止继续／确认，保留取消。时长题不要求存在 options；其他题仍要求有候选。

示例滑杆范围为 3～15 秒、步长 1，初始预览 10 秒，无自由输入框。首次预览不写入草稿；拖动、点击轨道或键盘方向键更新草稿但不翻题，非末题点击“选好了”才进入下一题。未调整时点击“选好了”确认接口默认值；末题直接点击“确认”同样接纳默认值并校验整卡，滑杆调整本身不会发送请求。已有合法草稿优先于默认值，返回上一题不重置答案。

`AskUserDurationInput.tsx` 复用已有 Slider，接收接口范围、草稿和锁定状态；父级继续负责题号、清理、确认和取消。此次只调整现有职责中的范围读取和默认值，没有新增需要拆分的业务区域或状态源。上下限相等且默认值相同时显示固定秒数和静态轨道，避免底层零跨度计算，仍可确认继续。过期、禁用、提交中或取消中不能调整；取消失败后保留草稿。

本地草稿仍为 `{selected: Record<string,string[]>}`，时长只保存一个数字字符串。`cleanAskInput` 校验当前 range 内的安全整数；切换模型／模式保留仍合法的时长，越界则清空，重新预览新分支的 default，不自动把答案夹到边界或写入默认值。切回已隐藏分支不恢复已删除的旧值。无 duration_seconds 的分支不补题、不提交此字段。提交 Hook 中 `validateAskAnswers` 再次校验范围，拒绝非数字、小数、越界及“不指定”，允许空 options 的合法时长题。

提交仍为原 `{sessionId,runId,actionId,answers}`，例如 `answers.duration_seconds = "10"`，不发送数字类型、range 或滑杆状态。历史数字时长显示实际“10 秒”，不按当前范围裁剪或覆盖历史 answers；旧历史不要求补 range。普通题提交、回显及 abort 取消流程不变。

本次新格式验证：

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/askUserQuestions.test.tsx src/page/canvaspage/chat/useChatAskSubmission.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx`：3 文件、140 项通过（54／22／64）。覆盖普通／模型卡的 range 经 SSE、完整消息和 context 解析保留，空 options 作答，接口默认值确认，固定／无效范围、不兼容旧候选、分支切换清理、返回重选、普通单／多选、字符串提交、取消与历史回显。
- `node node_modules/vitest/vitest.mjs run scripts/chat-qa.browser.test.ts`：隔离 Edge 1 项通过，760／390／320px 均验证 3～15 秒初始预览 10 秒，键盘改为 7 秒不自动翻题；切换到 8～10 秒模式后清空越界值并预览新默认值 10 秒，拖动到 9 秒、继续／返回保留、单次字符串提交和刷新后“9 秒”回显。每个宽度各 1 次 resume、1 次 events、2 次 context。该轮曾验证旧 abort 取消策略；当前已改为下节 resume 方案，其验证结果以下节为准。无页面错误或意外业务请求，models 请求为零。截图位于 `artifacts/chat-qa/parameters-760.png`、`parameters-320.png`，已核对宽窄屏滑杆和导航布局；隔离浏览器及服务已关闭。
- 全量类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；本次文件 UTF-8、尾部空格和 Git 差异检查通过。测试仍按现有 `.gitignore` 忽略，未强制纳入 Git。此次没有新增界面职责，保留独立时长组件和父级导航，不另做组件拆分。

本节替代原从数字候选推导范围的说明。接口依据为用户提供的新结构截图；未执行生产构建或真实后端联调，隔离验证不代表线上服务验收。

### QA 取消与 Todo 统一使用 resume（2026-12-04）

> 下方请求和隐藏规则属于旧协议。当前问询按[独立卡片取消动作](#待回答问答卡的取消按钮)提交，取消后仍可查看题答。

普通 QA 和模型 QA 的取消都提交 `POST /agent-api/v1/agent/canvas/public/agents/chat/resume`，与 Todo 取消共用提交、受理、续流和失败恢复流程。依据为本次用户确认的接口调整；旧后端技术文档 §1.3.8.2 中“decision 仅用于计划”的限制不再作为本次前端规则。未据此前端变更宣称线上后端已支持。

```json
{"sessionId":"原卡会话","runId":"原卡轮次","actionId":"原卡操作标识","decision":"cancel"}
```

| 字段／结果 | 类型、条件及含义 |
| --- | --- |
| sessionId、runId、actionId | 必填非空字符串，取原卡所属身份，无默认值；旧轮、旧 action 或卡片已失效时不发送 |
| decision | QA 取消必填字符串 `"cancel"`；Todo 仍允许 `"confirm"`／`"cancel"`，QA 不发送 confirm |
| answers | 取消时不传，也不校验是否已回答；正常 QA 回答仍传原字符串对象，与 decision 互斥 |
| data.accepted | boolean，仅 true 表示命令受理；不等于卡片已取消 |
| ask.status | 服务端 awaiting／answered／cancelled，只有 cancelled 隐藏 QA；SSE、完整消息和 context 使用同一规则 |

`MuseAction` 新增必填的前端内部 `target: 'ask' | 'todo'`，没有默认值；用于选择原工具片段的 ask 或 todo.confirm 做身份校验，避免仅因 reply 带 decision 而把 QA 当成 Todo。target 不进入请求或持久化记录。`reply` 仅保留 `{answers}` 或 `{decision}`；删除 `{cancel:true}` 内部分支。QA 不再调用 abort、写停止事务或读写 qa-cancelled 回执；聊天主输入区的整轮停止仍沿用 abort。

`useChatAskSubmission` 共用同步防重、submit-lock、control-lock 和 answered 受理回执；核对当前作用域、会话、活动轮次、messageId、sourceToolCallId、actionId 以及 awaiting 状态。过期 QA 与 Todo 一样禁止提交或取消；无候选、未完成回答不妨碍未过期卡片取消。提交失败不清除题号或答案；已发出请求则按 state-changed 恢复核对，未受理时可显式重试，不自动重发，不回退到 abort。409／410 沿用现有错误和状态核对处理。

操作态统一为 `submitting | accepted`。卡片只在所点击动作上显示加载，QA 取消显示“取消中…”，回答显示“正在提交”；全部选项、滑杆、上一题、选好了、确认及取消在请求中锁定。取消失败后改为回答会清除上次取消的加载标识。`AskUserPendingCard` 的 cancelling 仍是父级从当前动作推导的展示 boolean（默认 false），不是独立提交状态；cancelDisabled 默认考虑 disabled、expired、submitting。

收到 accepted 后保持卡片可见并禁用操作，以原 sessionId/runId 新开 events。收到 ask.status=cancelled 时才隐藏该 QA 和无内容的详情入口；工具条、其他正文及已答历史保留，不伪造卡片或工具终态。刷新拿到 awaiting 就按真实状态展示；旧 qa-cancelled 本地值不再遮蔽卡片。answered 通用受理回执仍防止重复提交，不承担隐藏逻辑。会话／轮次变化后的迟到响应不更新新会话，不接续错误轮次；返回原会话由现有恢复流程核对。

只调整现有卡片导航和共享提交 Hook，没有新增独立界面职责或状态源；继续使用现有时长子组件，无额外拆分。普通单选自动前进、多选“选好了”、时长 range 滑杆、上一题、最终整卡确认、答案字符串格式和历史回显保持原样，不涉及 models 接口。

本次验证：

- 定向回归共 5 文件、183 项通过：`askUserQuestions.test.tsx` 54 项、`useChatAskSubmission.test.tsx` 29 项、`MuseToolPartCard.test.tsx` 67 项、`chatDoneSubmission.test.tsx` 29 项、`chatCancellation.test.ts` 4 项（均位于 `src/page/canvaspage/chat/`，使用 `node node_modules/vitest/vitest.mjs run` 执行）。覆盖普通／模型／Todo 取消精确 body、无答案取消、原轮续接、受理不改终态、回答与取消互斥、跨窗口锁、失败后回答／显式重试、过期及错误卡片来源拦截、跨会话迟到响应、旧回执不再遮蔽、按钮加载归属、现有单／多选、时长滑杆以及全局停止。首次运行两处旧断言缺少新增内部 target 字段，更新后工具卡单独复测通过。
- `node node_modules/vitest/vitest.mjs run scripts/chat-qa.browser.test.ts`：隔离 Edge 1 项通过。760／390／320px 原答题流程各 1 次 resume、1 次 events、2 次 context，验证 range、模式切换、返回重选、字符串答案及刷新回显。普通／模型取消各先模拟 accepted:false，再显式重试 accepted:true；受理后继续展示并锁定原题和 7 秒草稿，释放服务端 ask.cancelled 事件后隐藏，刷新 context.cancelled 仍隐藏。每类各 2 次 resume、1 次 events、3 次 context、0 次 abort；models 请求为零，无页面错误和意外业务请求。窄屏取消中截图位于 `artifacts/chat-qa/cancelling-普通.png`／`cancelling-模型.png`，已核对布局。首轮浏览器在首张截图前达到 180 秒超时；加入启动／加载阶段日志后重跑全部场景通过，未放宽断言或超时限制。
- 全量类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；首轮发现当前动作可能为空的类型问题，补齐可选访问后复验退出 0。对应文件 UTF-8、注释、链接与 Git 差异检查通过。测试按既有 `.gitignore` 忽略，未强制纳入 Git；未执行生产构建或真实后端联调，隔离浏览器与服务已关闭。


### 模型 QA：仅使用 AI 对话卡片数据

协议依据为用户提供的《Muse Canvas Chat 后端技术开发文档 (4).md》1.3.7.2–1.3.7.3、1.3.8.2 与 1.3.9。QA 只消费 Chat／events 的 `ask_user`、完整消息的 `parts[].ask` 和 memory/context 的同形历史卡片；不调用 models 接口、不订阅模型目录 Store，也不从画布模型配置补齐问题、候选、推荐项或默认答案。本文描述前端实现和文档样例核查，不代表当前线上后端验收。

入口：协议位于 `src/api/museChatProtocol.ts`；`askUserQuestions.ts` 是可见题计算、草稿清理和提交校验的纯函数；`AskUserPendingCard.tsx` 保留逐题表单；`MuseToolPartCard.tsx` 传入完整卡片；`useChatAskSubmission.ts` 在已有提交锁内校验可见题；`AskUserSummaryCard.tsx` 用同一分支规则回显历史。`useChatMessageAutoScroll.ts` 的待回答变化标识包含完整卡片，保留既有滚动时序。已检查连续 JSX 的拆分机会：现有表单仍只负责单题填写及翻题导航，业务分支计算已抽到普通函数，不另建只转发卡片和草稿的包装组件。

#### 卡片字段与接口边界

以下属于接口数据，前端不将本地草稿或可见题数组写回卡片。普通卡的 `cardType` 未提供，继续读取顶层非空、题号唯一的 `questions`；模型卡使用 `cardType: "modelSelection"`，没有顶层 `questions`。

| 字段 | 类型、条件及约束 | 作用与默认值 |
| --- | --- | --- |
| `cardType` | 模型卡固定 `modelSelection`；普通卡省略 | 决定题目结构，不新增普通卡枚举，无默认值 |
| `kind` | 模型卡必填 `image` 或 `video` | 限定卡片类型；图片组禁止 `byCapability`，不查询外部目录 |
| `modelQuestion` | 模型卡必填，题目对象或 `null` | 非空时先选模型；为 null 时直接使用唯一模型组，提交省去 model，不伪造模型题 |
| `paramsQaByModel` | 模型卡必填，对象，至少一组；键为非空模型 ID | 模型选项 value 对应分组键；modelQuestion=null 时必须恰好一组 |
| `paramsQaByModel[模型ID].questions` | 必填题目数组，协议允许为空 | 所选模型的基础题；视频可能含 id=capability 的模式题 |
| `paramsQaByModel[模型ID].byCapability` | 视频组可选对象，出现时至少两组 | 多模式的分支表，键为模式选项 value；缺失表示只使用基础题，不补模式题 |
| `byCapability[模式值].questions` | 必填题目数组，协议允许为空 | 追加到当前模型基础题之后 |
| `sourceToolCallId` | 必填非空字符串 | 关联所属工具 toolCallId，终态 actionId=null 时仍可归位 |
| `actionId` | 待答必须非空；answered／cancelled 可为 null | 整卡共用的提交身份，不由前端生成 |
| `status` | 必填 awaiting／answered／cancelled | awaiting 展示待答或不可操作摘要，answered 展示答案，cancelled 隐藏整张 QA 卡；终态由服务端更新 |
| `partIndex` | SSE 外层必填整数；历史取工具片段的 partIndex | 保留现有从 1 起的校验。外部文档 Schema 允许 0、正文要求从 1 起，此冲突未擅自扩展到其他事件 |
| `expiresAt` | 文档要求 awaiting 时提供整数毫秒时间戳；前端保留既有缺失／非法值回退 | 展示过期优先取此值；否则用 createdAt+24 小时，再回退本次构造时间+24 小时 |
| `createdAt` | 可选；前端只使用可解析的时间字符串参与展示回退 | 新模型挂起 Schema 未列此字段，不要求后端补造，也不当作前端默认值 |
| `answers` | answered 时提供，字符串值对象 | 按题号存答案；历史据此恢复模型与模式，仅展示所选分支 |
| `decidedAt` | 可选字符串或 null；文档规定已答取真实工具结束时间、取消为 null | 保留服务端数据，不用前端点击时间替代 |

每个题目均可用于模型选择、模型基础题及模式分支题：

| 字段 | 类型与约束 | 展示与提交 |
| --- | --- | --- |
| `id` | 必填非空字符串 | answers 的键，当前可见题号不得重复；不固定参数清单 |
| `question` | 必填字符串 | 完整题干 |
| `header` | 可选字符串 | 非空时显示短标题；未提供时不补协议默认值 |
| `description` | 可选字符串 | 题干下显示说明，选项所属问题区域通过 aria-describedby 关联；不据描述推断输入能力 |
| `options` | 可选数组 | 普通题的候选来源；`duration_seconds` 不读取此字段，允许为空或省略，改用 range；其他题缺失或为空时阻止作答，不补输入框 |
| `options[].label` | 必填字符串 | 展示原文及推荐／默认标注，不据标注自动选择或提交 |
| `options[].value` | 必填字符串 | 普通单选提交原值，模型和模式用于分组定位；时长不读取候选值，实际提交 range 内所选整秒数字字符串 |
| `multiSelect` | 可选 boolean，协议未声明默认值 | 普通题仅 true 开启多选；duration_seconds 固定为单值滑杆，不改写接口字段 |
| `range` | 可选对象；待答 duration_seconds 必须提供才能作答 | 时长范围及初始预览来源，无前端默认对象；其他题忽略 |
| `range.min` | range 存在时必填 number，作答要求安全整数 | 最小时长（秒），不可大于 max，无补造默认值 |
| `range.max` | range 存在时必填 number，作答要求安全整数 | 最大时长（秒），可等于 min，无补造默认值 |
| `range.default` | range 存在时必填 number，作答要求安全整数且在闭区间内 | 未作答时预览的秒数，确认后写入字符串答案；不覆盖合法草稿 |

#### 联动、草稿与确认

1. 普通 QA 和模型 QA 的普通题选择 `options` 中的候选，`duration_seconds` 按接口 `range` 范围选择整秒，未作答预览 `range.default`；普通单选自动前进，多选及时长非末题以“选好了”前进；保留上一题、最终整卡确认和失败保留选择的交互。普通单选提交原 value，多选按 `, ` 连接 value，时长提交所选整数的字符串，不生成自由文本答案。
2. 模型卡的可见题依次为模型题（若有）、选中模型的基础题、选中模式的追加题。仅依赖本卡候选及分组键；未选模型时只展示模型题，未选模式时不提前展开模式参数。
3. 切换模型／模式时立即从本地草稿中删除隐藏题；同题号仍可见时，普通题保留合法候选，时长保留新范围内的整数；清除失效候选和越界时长。切回旧分支不会恢复已删除答案。
4. 旧版草稿只在 React 运行态维护选中值，当前已移除该闲置类型。现行普通问询由 [AskUserQuestionsCard](../../src/page/canvaspage/chat/AskUserPendingCard.tsx) 使用 `MuseAnswers` 管理答案。自填文本与选中标志保存在组件内，整卡提交只传整理好的答案。
5. 不展示自定义输入框，不保留 `custom` 草稿、文字优先及文字／选项互斥逻辑，也不新增允许输入的前端开关。除使用有效 `range` 的时长题外，`options` 为空或省略时，保留题目并提示“当前问题暂无可选项，暂时无法回答”，不自动前进，当前题若显示“选好了”或“确认”则禁用；上一题仍可在未锁定时使用。提交层同样拦截无候选题，不能跳题、补答案或改成自由输入。模型／模式必须匹配本卡候选及分组键，否则阻止继续，不猜分支。
6. 题数缩减时校正当前位置；切题按题号移动标题焦点。模型组数组为空是合法结构；整卡没有可答题时显示刷新提示并禁用确认，不能提交空 answers。损坏分组由协议解析或提交校验阻止，不请求目录补全。

提交仍为 `POST /agent-api/v1/agent/canvas/public/agents/chat/resume`：sessionId、runId、actionId 为原身份非空字符串，answers 为当前全部可见题的非空字符串值对象；每题 1–16000 字符且不能全为空白。非时长的无候选题、无有效 range 的时长题、缺答、隐藏题号、重复可见题号或未确定分支均不发送。QA 回答不带 decision、kind、cardType 或分组结构；取消按上述独立决定提交；参数数值和开关保持字符串，“不指定”原样使用本次选项 value。

下面是视频卡可见题恰好为 model、capability、duration_seconds、enable_audio 时的完整提交示例，不表示所有模型都有这些题：

```json
{
  "sessionId": "session-example",
  "runId": "run-example",
  "actionId": "action-example",
  "answers": {
    "model": "byteplus-seedance-2.0",
    "capability": "multi_reference_to_video",
    "duration_seconds": "10",
    "enable_audio": "false"
  }
}
```

`data.accepted=true` 后沿用已有原轮次 events 续接和本地提交回执，不提前改写 answered。服务端终态及历史共用卡片解析和可见题计算，答案按当前题候选还原 label，无法匹配的历史自由文本保留。历史摘要不调用待答提交校验，旧自定义文字及无候选题的旧答案仍原样回显，不改写历史 `answers`。已有失败提示、状态恢复入口、过期禁用与停止机制不变。

#### QA 专项验证

2026-12-04 实际验证：

- **类型检查**：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。
- **QA 定向回归**：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/askUserQuestions.test.tsx src/page/canvaspage/chat/useChatAskSubmission.test.tsx src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/api/chatStreamProtocol.test.ts scripts/chat-qa.browser.test.ts`，5 个文件、80 项通过。其中新 QA 协议／交互 15 项、提交 Hook 6 项、已有工具卡 55 项、已有 SSE 解析 3 项、浏览器 1 项。
- **外部文档样例**：直接读取上述后端文档的两个完整模型 `ask_user.data` JSON，用当前真实 Schema 做内存校验，图片和视频均通过；未生成或改写文档夹具。
- **隔离浏览器**：无头 Edge 在 760px／390px 两种宽度挂载真实工具卡、提交 Hook、请求客户端和 SSE 运行器。每种宽度验证模式切换清除失效时长、说明文字、标题焦点、单次 resume、原 sessionId/runId 接续和刷新历史回显。每种宽度实际各 1 次 resume、1 次 events、2 次历史请求；models 请求为零，无意外业务请求、页面异常或控制台错误。无横向溢出，历史展开高度覆盖最后一条答案。
- **截图与执行边界**：`artifacts/chat-qa/parameters-760.png`、`parameters-390.png`、`history-760.png`、`history-390.png`；已查看窄屏参数和两种宽度的历史截图。首次浏览器依赖预编译导致导航超时，缓存就绪后重跑；随后统一可见文本断言口径并等待展开高度稳定，最终通过。测试服务器与浏览器均已关闭。业务请求全部隔离，不代表真实 SSE、真实后端或完整画布页面联调通过；未执行生产构建。
- **文件检查**：代码注释与文档均按 UTF-8 维护，`git diff --check` 通过。新增测试按仓库规则使用 `.test.ts/.test.tsx`，被现有 `.gitignore` 忽略，未修改忽略规则或强制加入版本控制。

普通题展示后端提供的选项，多选按 `", "` 合并 value；时长题使用本卡 `range` 范围内的单个整秒值；只有最后确认才按题目 ID 一次提交全部 answers，所有题非空且每题最多 16000 字符。选择留在卡片局部内存，刷新不恢复。没有主输入框答案桥接、全局 answerInputs 或 askUserPrompt 协议；QA 请求结构与原运行 resume 时序不变。

本次逐题 QA 验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`node node_modules/vitest/vitest.mjs run scripts/chat-upgrade.browser.test.ts` 在隔离 Edge 中 1 项通过，覆盖两题切换、返回修改、焦点移动、空题拦截、失败保留和同一 run 的完整 answers 重试；该已有 `*.test.ts` 文件受 `.gitignore` 忽略，属于本地验证文件。`npm run build` 通过，仍有现有的大分包提示；生产预览下 `node scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 通过，覆盖单题直接确认、历史恢复、原运行接回及主输入解锁。预览服务已关闭；这些夹具不代表真实后端联调。

上一轮视觉修正复测：同一隔离 Edge 测试 1 项通过，额外核对题头独立成行且为 14px、`Q：` 和 `A1：/A2：` 展示；查看 390px 首题与末题截图。TypeScript 检查、生产构建及单题生产预览冒烟通过，构建保留既有大分包提示；未请求真实 Chat 后端。本轮选项纵排和按钮居中验证见下文最新记录。

上一轮选项与按钮修正：隔离 Edge 测试 1 项通过，在 390px 下核对选项同一左边界、行间距至少 9px、长选项换行且页面无横向溢出；选中后等待背景过渡完成，确认没有对号、背景变为当时的 accent，文字与描边颜色不变；“上一题／下一题／确认”的文字中心与按钮中心在水平和垂直方向相差均小于 2px。已查看首题和选中态截图。TypeScript 检查、生产构建及单题生产预览 `canvas-toolbar-smoke.mjs --chat-upgrade` 通过；构建仍有既有大分包提示，预览服务已关闭，未做真实后端联调。

本轮选中背景增强：复用 `SkillElements` 的主色透明度，显式覆盖 `AppButton` 内置的 `aria-pressed:bg-accent`。隔离 Edge 测试 1 项通过，读取按钮计算样式，核对选中背景为 `bg-primary/15`、文字与描边不变，并查看 390px 选中态截图；TypeScript 检查与生产构建通过，构建仍有既有大分包提示。本轮未重复生产预览或真实后端联调。

### Todo 任务卡

背景统一验证：现有组件和隔离 Edge 用例共 54 项通过，实际计算样式为 `rgb(241, 245, 249)`、外边框宽度 0px，覆盖 760／390／320px；已查看更新后的宽屏截图。仅修改背景和外边框类名，注释与现有组件职责一致，未新增状态或拆分职责；本轮未重复类型检查、生产构建或真实接口联调。

任务数量徽标与“待处理”标签使用 `bg-slate-200` 蓝灰底、`text-slate-600` 深色文字，与卡片浅灰底拉开区别。所有状态文字前显示 13px Tabler 图标，图文间距 4px：待处理为时钟、进行中为旋转加载环、已完成为圆圈勾选、已放弃为圆圈叉号；进行中图标遵循减少动态效果设置。图标设置 `aria-hidden`，读屏继续读取状态文字，避免重复播报。其他状态配色和接口状态映射保持不变，仅调整现有行内展示，不新增组件、状态或协议字段。

配色与图标验证：TypeScript 全量检查通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx scripts/chat-todo.browser.test.ts` 共 54 项通过，包含此前 resume 提示去重回归和隔离 Edge 卡片交互。已查看 `artifacts/chat-todo/plan-760.png` 与 `plan-320.png`，确认数量与待处理背景清晰、图文并排、窄屏正文换行且无横向溢出；390px 也由浏览器用例覆盖。未执行生产构建或真实接口联调，本次只涉及展示样式。

计划仅发送 `{sessionId,runId,actionId,decision:"confirm"|"cancel"}`；QA 仅发送 `{sessionId,runId,actionId,answers}`，互斥正文继续由 Schema 校验。Todo 使用与 AI 助手正文气泡一致的 `#f1f5f9` 背景、无外边框、16px 圆角的独立任务卡；保留任务行和底部操作区的分隔线，顶部左侧为“任务”和条目总数，右侧为第一条 `in_progress` 的完整 `content`（过长换行）；没有进行中条目时显示“已完成 N/M”，不把第一条 pending 或工具 running 推断为进行中。列表保留接口顺序，逐行显示正文和右侧状态标签，不再添加“第几步”前缀或删除线。列表不限制最大高度，所有任务随正文换行自然撑高卡片，不产生卡内滚动条；底部操作区跟随完整清单排列。标题可点击、Enter／空格折叠，使用 `aria-expanded`、`aria-controls` 表达状态；清单保留键盘聚焦入口，滚动由外层消息区域承接。

任务清单不设置 `max-height`、`overflow-y-auto` 或 `overscroll-contain`，短清单和长清单均由外层消息列表统一滚动，不添加滚轮转发事件。标题折叠、状态标签和确认操作保持原有职责；此次仅调整现有独立组件的列表布局，无新增区域，不需要进一步拆分。

自适应高度验证（2026-12-03）：运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx scripts/chat-todo.browser.test.ts`，2 文件共 56 项通过。隔离 Edge 检查 760／390／320px 布局、清单完整撑高且无内部溢出、窄屏按钮位于最后一项之后、键盘折叠、确认状态与长短清单的外层滚轮操作。首次浏览器运行在本地测试页导航阶段超时，重试通过；测试文件仍按现有规则被 Git 忽略。此次未执行类型检查、生产构建或真实后端联调。

历史滚动接续修复验证（2026-12-02，260px 限高已由当前自适应高度方案替代）：扩展 `scripts/chat-todo.browser.test.ts`，在真实 `ChatMessageList` 的固定高度视口中使用 Edge `mouse.wheel` 验证短清单上下滚动、长清单内部滚动及上下边界接续、标题按钮和正文悬停共 7 个场景，同时断言应保持静止的另一层位置不变。修复前在短清单向下接续场景超时失败；修复后运行 `node node_modules/vitest/vitest.mjs run scripts/chat-todo.browser.test.ts src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/chatJobEntrypoints.test.tsx`，3 文件共 60 项通过，保留原有宽窄屏、键盘折叠、确认状态及历史分页 Job 恢复入口回归。TypeScript 全量检查和 `git diff --check` 通过。测试文件仍被现有 Git 规则忽略；只调整任务清单既有滚动职责，无新增业务区域，不需拆分组件。未执行生产构建、真实后端联调，隔离宿主未覆盖完整业务页的自动跟随与历史前插锚点；对应实现未修改。

字段来源为 [museChatProtocol.ts](../../src/api/museChatProtocol.ts) 的 `todo`／`todo_list` Schema，`TodoStepList` 直接使用同一协议的 `MuseTodoItem`，不新增接口字段或持久化字段：

| 接口字段 | 类型与条件 | 展示与约束 |
| --- | --- | --- |
| `todo.sourceToolCallId` | 非空 string，必填 | 归属工具；`museMessageParts.ts` 按该 ID 接收 `todo_list` |
| `todo.items` | 数组，必填，可为空 | 数组长度作为总数；保留服务端顺序，不补造步骤 |
| `todo.items[].content` | string，必填 | 任务正文；无默认值，不从工具输出解析替代 |
| `todo.items[].status` | `pending`／`in_progress`／`completed`／`abandoned`，必填 | 分别显示“待处理／进行中／已完成／已放弃”；状态文字配合中性／紫色／绿色标签，不只靠颜色区分 |
| `todo.confirm` | 对象或 null，历史 parts 中必填；`todo_list` 事件可省略 | 事件省略时由既有适配映射为 null；普通进度卡不显示确认操作 |
| `todo.confirm.status` | `awaiting`／`confirmed`／`cancelled`，对象内必填 | 仅 awaiting 显示操作区，与条目 status 独立 |
| `todo.confirm.actionId` | 非空 string 或 null，对象内必填 | awaiting 必须非 null；沿用原提交身份、过期和重复提交锁 |
| `todo.confirm.actions` | `{id: "cancel"\|"confirm", label: string}[]`，awaiting 必须提供，其他状态可省略 | 按接口顺序和 label 原样渲染，不固定改写为示意图文案、不补按钮；数组可为空 |

[TodoProgressCard.tsx](../../src/page/canvaspage/chat/TodoProgressCard.tsx) 负责折叠、任务摘要与列表，通过可选 `footer: ReactNode` 接收操作区，`defaultOpen?: boolean` 默认 true；这些是组件属性，不进入接口或保存。移除无其他调用方的 `chatTodoTypes.ts` 及其旧 waiting／blocked 扩展，直接复用当前协议类型。`MuseToolPartCard` 保留运行身份、提交状态、过期判断和动作回调，把原确认操作放入 footer；没有扩大父组件的业务职责，也没有新增 Hook 或全局状态。空清单若仍带待确认 footer，保留任务 0 与操作入口；空清单且无 footer 不渲染任务卡。

底部按钮右对齐，取消为白底描边，确认复用聊天发送按钮的粉橙渐变；按钮使用 `sm`、32px 高度和独立行高，文字继续下移 1px 做光学校准。按钮文字与顺序完全来自 `confirm.actions`，因此只有接口 label 为“确认执行计划”时才显示该文案。按钮保持加载、禁用及过期逻辑：提交时仅本次点击按钮转圈，两个按钮禁用；失败清除共享提交态后恢复；accepted 保持禁用，等待提示统一由会话消息列表展示，卡片外不重复渲染，不改 confirmed／answered，不新增用户消息。确认或取消终态不再追加底部标签。操作仅对当前活动 run 开放，缺失 activeRun 不从卡片反推；历史待确认卡仍提示“本轮不可操作”。

`write_todos` 成功且附带清单时继续隐藏“todo 已更新，共 N 项。”固定重复摘要；其他输出和失败提示保留，工具提示条仍独立于任务卡。这里只调整聊天展示，不改 SSE 解析、画布节点内容或保存协议。

本次字段核对覆盖仓库 Schema、`todo_list` 到消息 parts 的实际适配及现有协议样例；浏览器调试连接被已运行的配置占用，未取得当前真实接口响应，不能据此宣称完成实时接口联调。隔离浏览器夹具通过正式 Schema 校验，检查卡片输出的动作对象，不请求真实 resume 或付费生成接口。

本轮验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx src/page/canvaspage/chat/museCanvasAdapter.test.ts` 共 2 文件、58 项通过；覆盖四种条目状态、工具与条目状态独立、空清单确认入口、提交加载、受理禁用及原有工具／QA 行为。修改前更新任务卡断言，在旧组件上复现 2 项失败、43 项通过，确认差异位于展示层。`node node_modules/vitest/vitest.mjs run scripts/chat-todo.browser.test.ts` 隔离 Edge 1 项通过，验证 760／390／320px 布局、列表滚动、无横向溢出、键盘折叠、确认／取消动作对象、提交与受理状态、全 pending 不伪造进行中、长文本及深色系统偏好下保持浅色；已查看宽屏和 320px 截图，产物位于 `artifacts/chat-todo/`。首次浏览器运行等待完整 load 超时，改为 DOM 就绪后等待实际按钮出现再验证，通过后正常关闭本轮服务和浏览器。TypeScript 全量检查与 `git diff --check` 通过；本轮未执行生产构建或真实接口联调。两个涉及的 `*.test.ts(x)` 文件按现有 `.gitignore` 规则留在本地，不进入 Git 变更列表。

历史任务计划左侧对齐验证（旧版展示）：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx scripts/chat-upgrade.browser.test.ts` 共 2 个文件、23 项测试通过。隔离 Edge 在 390px 视口量取工具名称、标题图标和首个步骤的左边界，偏差不超过按钮透明边框的 1px，并查看对应截图。两个本地 `*.test.ts(x)` 文件受 `.gitignore` 忽略；本轮未执行生产构建或真实后端联调。

历史任务计划展示验证（旧版展示）：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/MuseToolPartCard.test.tsx scripts/chat-upgrade.browser.test.ts` 共 2 个文件、16 项测试通过，覆盖固定摘要在 `outputPreview` 与 `output.message` 中的隐藏、其他结果及失败提示保留、工具外框保留和清单内框移除。隔离 Edge 读取了实际边框计算样式并查看计划截图；这两个本地 `*.test.ts(x)` 文件受 `.gitignore` 忽略，测试夹具不代表真实后端联调。本轮未执行生产构建。

展示期限按 MD：有效 expiresAt，其次卡片自身可解析字符串 createdAt + 24 小时，再次首次构造时间 + 24 小时。该期限只禁用交互，不改后端卡片状态。createdAt 的正式来源与类型仍列 B07；不会拿气泡时间／工具开始时间代填卡片字段。后端仍是提交有效期的最终判定方。

停止行为以[取消回执](chat-cancellation.md)的最新要求为准：点击即显示“取消中”并关闭本轮请求，abort 业务成功后显示“取消成功”；失败显示“取消失败”并只读核对接口，按真实 activeRun 恢复运行与输入。反馈只存在当前页面，不读取旧持久化状态，也不改写后端消息／节点字段。普通断连和历史查询失败仍不伪造任务终态。

## 媒体与画布

生成结果由画布节点展示；旧 `chatMediaJournal` 已删除，媒体事件、历史工具 assets 和明确的工具 Job 输出统一登记到 `canvasJobs.ts`。

无节点时不手造 loading 媒体节点。获得真实资产 ID 后调用 convert，使用返回节点身份、尺寸和 content 落图；已有节点按任务关联更新真实结果。任务查询／转换失败单独记录，不把 succeeded 改成 failed；后端后续状态可覆盖先前状态。迟到结果不写新画布，已删除节点不被重放复活。用户原消息不参与工具派生更新。

`initial` 已受理而本地落图失败时保留活动指针、待插入节点及当前草稿／素材／@ 引用，报告恢复错误；后续 segment 不清空该错误。待提交记录保留 `acceptedRunId`，服务端 done 或历史空闲清除 activeRun 后不自动重发原请求；允许用户主动发送新 Chat。不会为落图失败自动换 UUID 创建运行；本次没有新增独立的手动落图修复入口。节点上传、转换和 React Flow 适配规则见[素材流转](canvas-resource-flow.md)。

## 浏览器存储

仅使用 `muse.chat.v4:` 前缀；按租户、用户、项目／画布／会话隔离相应记录。同前缀的 storage 通知与 Web Locks 一起工作。旧版本数据不读取、不迁移，也不主动删除用户磁盘上的旧记录。

持久记录只服务已发起事务：pending 保存原 payload、展示快照、referenceNodes、requestId 及可选 acceptedRunId；activeRun 保存服务端身份；媒体日志保存任务及补偿；answered 保存 run/action 的受理回执（包括 QA 与 Todo 取消决定）。未发送草稿、QA 填写和模型选择只在窗口内存。持久化失败保留内存副本并显示恢复错误，不宣称可刷新恢复。

### QA 取消的受理与显示边界

QA 取消复用 `chatStorageKey('answered', sessionId, runId, actionId)`。仅 resume 明确受理后写入 `{accepted:true}`，无默认受理值，用于阻止重复提交，不存答案或取消终态。受理后的[问询记录](#继续发送或取消后的问询记录)在原位置保留，取消终态也可展开。旧 `qa-cancelled` 布尔回执不再读写或迁移，残留值不影响展示和操作；不主动删除其他历史记录。整轮停止意图只存在内存，不用于卡片取消决定，旧 cancellation 存储不再读取。

### 受理与本地落图的状态边界

| 状态／字段 | 类型与来源 | 行为及清理条件 |
| --- | --- | --- |
| HTTP 开流 `onOpen` | 浏览器回调；HTTP 200、SSE 响应头与正文检查完成后调用 | 插入本轮用户消息及助手占位；请求等待、非 200 或无有效事件流时不插入。此时尚不清空输入、不落图 |
| `pendingSubmission.acceptedRunId` | 可选非空 string；实际 `initial.runId`，不设默认值 | 仅浏览器恢复记录字段，不进入 Chat body；与本次 requestId 匹配时，在本地落图前和活动指针一起保存 |
| `onAccepted` 输入清理回调 | `persistPointer(true)` 明确返回成功后调用 | 落图或记录转换失败不调用；成功且输入指纹未变化时，一起清空正文、@ 引用、会话素材／Entity／文档和所选 Skill（包括 Agent 模式）；后来编辑的输入整体保留 |
| 已受理但落图失败 | `acceptedRunId` 存在且 pending 仍保留 | 持续记录本地恢复错误（不新增界面错误区），保留草稿和素材。服务端流正常继续；即使 done 后 activeRun 被清除，不自动重发；done 后允许用户主动发送新的 Chat |
| 落图与受理记录完成 | pending 被清除，活动指针保留 | 同一请求重放 initial 不重复插入；后续终态按原运行规则处理 |

本次 Skill 与素材清理只修改会话运行态，不读取或改写节点字段。已对照[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和现有上传／档案／Entity 测试样例；尝试读取当前 `node-templates` 接口时网络请求失败，未核对到当前登录态响应。定向验收测试覆盖 Agent 模式的 Skill 请求字段、HTTP 拒绝与落图失败保留，以及 HTTP 200 后仍等待匹配 initial、成功落图后与素材一同清空；不据此声称当前节点模板字段已在线验证。

未发送草稿仍仅在当前窗口内存中；“失败保留输入”不等于新增草稿刷新持久化。保存原始事务便于恢复核对，不把后端已受理标为发送失败。

### 窗口输入与错误来源

ChatMessage.parts 是展示源；content 是派生正文，不是旧字段兼容入口，generatedAssets 副本已删除，工具资产直接读取 parts。工具增量允许尚未收到 output 的运行态，完整历史则严格校验。用户 museAssets 保留原对象；展示层按已确认的上传、档案和 Entity 结构读取，所有素材位于气泡上方，正文 @ 保留原 range。

`ChatSessionRuntimeState` 已删除无人读取的 `historyLoadError/connectionError/commandError/recoveryError: string`，不再初始化或清空错误副本。这四个名称仅作为 `chatErrorPresentation.ts` 定义的通知来源分类保留，属于浏览器回调参数，不是 Store、接口或持久化字段。

`onRuntimeError(tabId, source, message)` 将当前会话的非空错误原文交给统一消息列表提示；同文案去重、新错误替换旧错误，空正文及非当前会话忽略。历史加载、连接中断、落图／恢复记录写入失败仍保留 catch、身份校验、运行锁和后续核对。问答／计划提交失败保留答案与卡片；发送拒绝、中断异常也复用同一错误原文展示入口。消息内 `error/notice`、工具错误、分页 Hook 本地错误和恢复事务中的错误仍有消费者，继续保留。统一错误使用下述单一会话展示状态；下一次发送或答卡成功受理后清除，不增加重试按钮。

正常重渲染、聚焦、收起／展开面板不重查首页；分页和必要跨窗口状态核对仍保留，详见[记忆](memory.md)。本轮定向验证覆盖失败提示、旧回执隔离及原恢复时序，见[状态清理验证](../engineering/state-stores.md#再次复查清理与错误提示2026-11-30)。

连接提示和普通错误分开维护。重连耗尽且历史确认服务端仍有活动运行时，保留原运行指针和输入锁，可在当前面板[重新连接](#断网续接与手动重试)。

### 统一消息列表错误提示

除独立连接状态外，聊天错误通过 `chatErrorPresentation.ts` 的 `showChatError(sessionId, message)` 进入当前会话消息列表，在聊天消息之后、等待提示之前展示。`ChatErrorNotice.tsx` 只展示传入的错误原文，不按错误码写固定标题、解释、建议或操作按钮。接口错误使用现有 API 解析得到的 `Error.message`（例如后端 `msg` 为“本轮还没结束”时直接展示该句），本地校验错误沿用错误来源提供的信息，展示组件不新增兜底文案。不额外拼接错误码或 runId，不过滤原文中的诊断内容；HTML 字符按文本转义，保留空白和换行，长字符串可换行。

接入范围：`useChatSend` 的发送拒绝及协调失败、`useChatAskSubmission` 的问答／计划提交失败、控制器的历史／连接／恢复错误及中断请求异常、`useChatUploads` 原先没有失败条目承接的批次前置错误。上述提示不再重复弹 Toast；上传失败条目、工具片段已有错误和其他页面通知仍由各自展示入口负责。`TURN_IN_PROGRESS` 仅决定原有冲突运行恢复流程，不决定展示文案。

提示沿用浅橙背景、淡橙 1px 边框、10px 圆角，无阴影，与消息列左对齐并撑满。内边距上下 10px／左右 12px；图标 16px，与正文间距 8px；正文 14px、20px 行高。没有标题、说明分层或按钮。使用 `role="status"`、`aria-live="polite"`、`aria-atomic="true"` 温和播报，图标对辅助技术隐藏。

| 浏览器字段／展示参数 | 类型、默认值及约束 | 生命周期 |
| --- | --- | --- |
| `ChatSessionRuntimeState.errorNotice` | 可选 `string`；初始省略／`undefined`，表示无错误；`showChatError` 忽略空字符串，其他文本原样保存 | 每会话最多一条，相同文本不重复更新，新错误替换旧错误；同页历史加载及面板开关保留；当前新消息开流受理或问答／计划被接受后清除；切换会话、离开画布或整页刷新随内存清理 |
| `ChatConversation.errorNotice`、`ChatMessageList.errorNotice` | 可选 `string`，来源为同一会话字段，不另建状态副本 | 为空时不渲染提示，非空时空历史也挂载消息区 |
| `useChatMessageAutoScroll.hasErrorNotice` | 可选 `boolean`，默认 false，仅表示提示占位 | 保证只有错误提示时也绑定既有尺寸和滚动监听，不作为运行锁 |

运行态示例：`{ errorNotice: '本轮还没结束' }`，示例字符串来自接口，不是前端枚举。原 `sendNotice?: 'turn-in-progress'` 和 `ChatSendNotice.tsx` 已删除，以通用字段和组件替代。错误字段仅在当前窗口内存，不进入 Chat 请求、服务端历史、`ChatMessage.parts` 或持久化事务。`showChatError`、`clearChatError` 均核对当前会话身份，旧会话回执不能覆盖或清除新会话提示。失败继续保留正文、附件、引用、Skill 和答卡草稿；再次点击发送不清提示，成功受理才清除，原有 initial 后清输入与历史恢复流程不变。

`useAiChatDialogController → AiChatDialog → ChatConversation → ChatMessageList` 传递同一会话值，外观由独立小组件 `ChatErrorNotice` 负责；较大控制器与面板只增加／调整原有错误协调及状态传递，无新增完整业务区域，不做无关拆分。尺寸变化沿用自动跟随：在底部时跟随，手动上翻时保持位置，不抢焦点。涉及文件和函数的中文职责注释同步维护。

#### 通用错误原文展示验证（2026-12-04）

类型检查 `node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。`chatErrorPresentation.test.tsx`、`useChatSend.acceptance.test.tsx`、`useChatSend.serverValidation.test.tsx`、`useChatAskSubmission.test.tsx`、`chatDoneSubmission.test.tsx`、`useAiChatDialogController.materials.test.tsx`、`useChatReferences.test.tsx`、`useChatMessageAutoScroll.test.tsx` 共 8 文件／106 项通过；答卡用例随后补充受理清除和错误原文断言，单独复验 6 项通过。覆盖 409／422／服务异常原文、发送及答卡失败保留草稿、成功受理清除、四类运行错误进入当前会话、旧会话隔离、重复原文去重、HTML 转义及空提示处理。

`scripts/chat-send-notice.browser.test.ts` 保留原文件名，改用真实 `showChatError/clearChatError` 和通用组件，独立 Edge 1 项通过：900／390／320px 下原文完整显示、无固定标题或按钮、14px 正文、10px／12px 内边距、HTML 按纯文本呈现、多行和长字符串换行、提示全宽、空历史展示、同页历史更新保留、手动上翻不被打断、会话切换清除且无横向溢出。390px 截图已查看。功能和状态文档、中文注释以及差异空白检查已同步；未运行生产构建或真实后端联调，未改节点或素材协议。测试沿用既有 Git 忽略规则。

## 同浏览器多窗口协调

保留原生 Web Locks、storage 通知、同请求幂等记录及 run/action 回执。未发送输入各窗口独立；缺少跨窗口锁能力不能降级为单窗口 Map。提交锁内再次核对当前用户、画布、会话、activeRun 和卡片 actionId；迟到响应不能更新新作用域。无需整张画布的多人合并，不扩大本次范围。

## 聊天附件

本地媒体附件复用 `CHAT_MEDIA_UPLOAD_POLICY`，与首页、画布等入口统一为每个图片 30M、视频 50M、音频 30M。恰好上限允许，超过则整批拒绝且不发上传请求；单位、提示和验证范围见[公共媒体上传](../engineering/media-upload.md#全入口大小统一2026-12-08)。

上传媒体仍沿公共预检和上传入口，上传中／失败项不能进入可发送引用候选。`UploadedMedia.uploadResult` 保存原始结果条目，`canvasGraph` 保存 resultData；两者不混用。Entity／档案在点击加入时先 convert，成功后才写会话，失败保留选择；转换中操作按钮禁用。取消选择或切换作用域后的回执不提交到另一会话。

待发送素材条中的上传失败项保持 100px 固定宽度和红色边框；名称后的感叹号图标在悬停或键盘聚焦时展示原始失败原因，图标也提供可访问名称。卡片不再显示“上传失败”文字及多行错误正文，失败项不能打开媒体预览；删除按钮仍可移除。首页移除了“重试上传”按钮与复用原条目身份的重传分支，失败项只能移除后重新选择文件，画布会话本来没有该重传入口。首页会话条按加入顺序混排已选 Entity、成功素材和上传占位，失败或完成不移动位置；原顺序也用于同名编号及提交引用。

文件选择器使用 `getMediaUploadAccept(CHAT_MEDIA_UPLOAD_POLICY)`，仅列出 JPG／JPEG／PNG／WebP／MP4／MP3／WAV 及对应 MIME，不再使用媒体通配符或列出 TXT／Markdown。文本附件的合法节点来源待 B09；拖入或绕过选择器过滤传入文本文件时，仍明确提示暂不支持并建议粘贴正文，发送准备也拒绝手造 text 节点。已有合法画布文本节点仍可引用。不要把文本附件上传成功解释为已具备合法节点。

聊天落图定位由 `canvasInsertion.ts` 捕获发送时的可见区域；只有明确从节点加入会话、且仍属于本轮引用的来源才参与相邻定位，普通选区不参与。没有有效来源时取画布中心；输入真正落图后再确定输出起点。普通引用不按 URL 反查身份，Entity 直接使用返回节点 ID 和响应顺序，不按主体业务 ID 匹配。发送后只插入本次尚未落图的真实节点。详见[素材流转](canvas-resource-flow.md)、[公共上传](../engineering/media-upload.md)。

发送 `museAssets` 时遵守 Chat 专属载荷：上传传完整 uploadResult，创作档案传完整 convert 节点，Entity 传完整节点；三类待落图快照仍保留完整节点。素材缺少应发送的完整节点、上传回执或主体对象时，本次发送直接失败并保留草稿，不再用空数组静默省略该素材。已有图片、视频、音频同时发送完整当前节点与 `museRefs`，不伪造首次上传或转换回执；文本仍只发引用。节点在画布与会话间投影时不与空白模板逐字段比较。

待落图 `referenceNodes[].type` 和 `position` 为当前浏览器快照的必填字段；准备、恢复与引用检查直接消费它们，不再补 taskNode 或零坐标。缺失快照不能落图；不为历史格式增加适配。此处类型、位置属于浏览器运行态，节点协议数据仍保存在完整 `data.graphNode` 中。

本轮 `useChatSend.uploadMentions.test.tsx` 验证新增上传素材缺少完整回执时停止发送并保留草稿，`useChatSend.acceptance.test.tsx` 回归受理时序；两文件共 8 项通过。真实 Chat 接口是否接受当前三类载荷仍需联调。

## 源码、删除项与验证

新增 `museMessageParts.ts`、`MuseToolPartCard.tsx`、`chatAuditMaterials.ts`；复用现有 QA 表单、Todo、审核服务和素材投影。移除 Muse 旧事件适配、旧轨迹组件、消息级工具/Todo/QA 快照、旧回答正文、顶层 capability、发送时 Entity 二次转换和手造媒体占位节点。生成任务和错误由新 parts 读取。

`useAiChatDialogController` 保留跨区域协调，消息片段由普通函数处理，工具卡交互由原组件管理。输入区的素材、会话和运行连接职责见[控制器分工](#输入与历史恢复的有效入口)。

验证命令、实际结果与未覆盖项见[实施方案验证记录](../engineering/canvas-chat-upgrade-plan.md#10-本轮实施记录)。测试的隔离数据不证明真实服务兼容；本轮 node-templates 请求返回 401，未取得当前响应，沿用仓库现有真实样例继续检查。真实上传／转换／Chat／审核／保存联调须在登录态完成。

## 2026-11-14 删除独立生成结果面板验证

此前删除独立结果面板的记录保留在[项目审计](../../.cursor/docs/project-audit.md)。当前结果在所属工具片段内展示，媒体恢复日志继续使用；旧脚本与旧协议夹具不能作为最新协议验收依据。

## 样式维护边界

聊天保留左下角 48px 折叠入口、左侧非模态 Sheet、无背景遮罩和右上角原生关闭按钮；`ChatDialogSurface` 使用 Sheet 默认关闭按钮，顶部提交提示文案及操作按钮仍不展示。本次项目访问期间的面板宽度默认 720px、最小 360px，仍由 `chatPanelLayout` 限制最大宽度。点击画布不关闭面板，关闭按钮及 Sheet 的 Escape 只收起面板，原运行继续。模型与菜单弹层优先处理自身 Escape。品牌图片继续使用 Vite `BASE_URL` 下的 `logo.png`。

[ChatDialogSurface](../../src/page/canvaspage/chat/ChatDialogSurface.tsx) 直接保留固定的 `tc-ai-chat--dock-left` 样式类。[会话控制器](../../src/page/canvaspage/chat/useAiChatDialogController.ts) 管理展开状态，`useChatPanelInteractions` 负责拖宽和展开后的输入焦点。使用[面板宽度浏览器测试](../../scripts/chat-panel-width.browser.test.ts)在隔离业务请求的 Edge 中检查开关、拖宽、项目重进、刷新和窄屏布局。默认 720px、拖宽后 600px、390px 视口下 358px 三个场景的面板左边距均为 16px，前后截图一致。

顶部标签栏已删除，标题区只保留“AI 对话”标题，不展示“正在加载会话…”、项目绑定／运行恢复的错误详情和重试入口。`ChatSessionHeader` 不再接收加载参数；`AiChatDialog` 仍将会话加载状态传给消息区，在空消息时展示“数据加载中”。SheetHeader/SheetFooter 保留原生间距，参数和模式采用 shadcn 组件。所有样式仍只使用浅色语义变量；没有引入第二套页面或路由开关。

展开消息区尚无消息时，会话加载、切换或 `/agent-api/v1/agent/canvas/memory/context` 首页查询期间，在原创作提示位置显示转圈图标和“数据加载中”；加载结束后恢复“请输入你的创作想法”或展示已加载消息。已有消息不会因后台核对而隐藏，分页加载继续使用顶部提示。状态来源及生命周期见[聊天历史加载说明](memory.md)。此次沿用 `ChatConversation` 的消息区职责，`AiChatDialog` 与控制器只传递状态，无需新增组件或拆分无关区域。


### 画布 Skill 能力选择

画布 AI 对话输入框底部工具栏通过 `ChatComposerToolbar.afterModeActions` 挂载 `CanvasSkillMenu.tsx`，位于模式按钮之后、模型参数之前，点击后优先向上打开与首页共用的 `SkillPickerPanel`。`GET /tags` 与 `POST /list` 带当前 `mode`，省略 `canvas`，列表不传 `source`，默认每页 50 条；分类完全使用接口名称、顺序和值，搜索不带分类。预览读取完整条目的 `covers`、`description` 和 `projectDisplay.displayTags`。聊天 `/` 菜单继续传 `source:chat`、`canvas:false`，节点 `/` 继续传 `source:node`、`canvas:true`。面板点击／键盘浏览不写入，点击右侧“使用技能”才调用 `pickChatSkill`，替换原 Skill 并关闭回焦正文；可用 Skill 与当前媒体模式不兼容时沿用共享规则切至 Agent。关闭丢弃局部预览，会话变化以 `sessionId` 重建面板；确认前检查 `composerLocked`、实时锁、会话身份及 `disabled`，不改变发送结构。布局、字段及验证见[三栏选择面板](skills.md#首页与-ai-会话三栏选择面板2026-12-16)。

已应用到输入框的 Skill 由 `ChatSkillToken.tsx` 统一显示为 `/ Skill 名称`，不渲染封面；首页、画布聊天及节点提示词复用同一组件。斜杠与空格仅为展示前缀，不修改 Skill 原始名称、选择对象或提交字段。长名称单行省略，标签使用白底细描边并保留 12px 移除图标；标签不再提供悬停或聚焦提示，静态名称不进入 Tab 顺序，正文点击不清除，仅右侧 × 按钮触发清除回调，运行／只读时禁用该按钮。此调整复用现有标签职责，无需拆分组件。

此前封面标签展示调整执行 `npm run typecheck`、`npm run build` 和 `git diff --check`；类型检查和生产构建退出 0，构建仍有现存大于 500 kB 的分包提示。未在真实登录态浏览器中核对封面渲染，也未请求真实 Skill 服务。

当前画布面板的条目由 `SkillPickerResults` 负责局部预览、键盘浏览与分页，点击“加载更多”或接近列表底部均通过目录 Hook 的请求锁加载下一页；首屏显示标题／摘要骨架，续页失败保留当前结果并提供重试。首页卡片与 Skill 库继续使用 `SkillList`。

原 `canvasSkills.ts` 的 tags/query 封装与 `canvasSkillData.ts` 映射器没有业务调用，对应测试已删除。冒烟脚本中的旧 tags/query 网络夹具不会触发请求，后续维护脚本时可清理这些夹具。此前的展示整理未改动 `SkillPickerPanel`、当时的目录接口或聊天请求字段；现行目录请求条件见上文。


## 会话素材的行内引用标签

已发送消息的 `ChatReferenceChip inline` 与输入框 `ReferenceToken` 使用相同的标签外观：固定 100×24px、4px 圆角、1px 内留白、20px 缩略图、1px 图文间距和左右各 4px 外间距；名称为 12px 常规字重，长名称省略。仅显示缩略图、名称和可选审核状态，不额外显示 `@` 或阴影。消息中以 `--background` 合成输入框的半透明浅灰底，避免粉橙气泡透色；悬停同样使用 `#F5F2FF` 背景和 `#C9BFFF` 描边。审核状态及预览沿用原逻辑，上方附件卡不变，原消息文字、引用身份和 range 不改写。

此次仅调整既有 `ChatReferenceChip` 的行内展示分支，没有新增独立界面职责，不再拆分组件。已对照 `src/api/canvasConfig.ts` 与[节点模板核对依据](canvas-config.md#画布节点结构核对依据)，不修改节点字段或适配；当前模板 GET 返回 HTTP 000，未取得最新响应，沿用已有素材样例验证展示。

验证：类型检查、`chatUserMaterials.test.tsx` 的 8 项测试和 `git diff --check` 通过；本地既有测试同步调整名称展示断言，仍按 `.gitignore` 忽略。隔离浏览器挂载实际 `ReferenceNode` 与 `ReferenceMediaStrip`，计算样式确认两处均为 100×24px、4px 圆角、20px 缩略图和常规字重，长名称无容器溢出，保留审核图标。使用临时素材夹具，未覆盖完整业务页面或真实后端；截图调用未完成，未进行截图目视验收。

#### 画布选区批量引用

[画布多选操作条](canvas.md#建组和批量复制)与单组工具栏共用 `add_group_to_chat` 动作。点击后，[useChatReferences.ts](../../src/page/canvaspage/chat/useChatReferences.ts) 按画布顺序一次筛选引用目标。单独选中一个组时取其直属成员。仅框选一个完整组时沿用单击选组的 `nodeId` 事件和组定位。选中至少两个组时，合并所有选中组的直属成员和直接选中的普通节点。成员同时随组和单独选中也只加入一次，已在会话区的 `nodeId` 不重复追加。其余同组、跨组及组内外混选最多包含一个组壳时，只取直接选中的普通节点。文本编辑统一保存后再读取最新结果，等待期间切换会话或禁止添加时停止追加。无可用内容的节点跳过并提示，已添加的引用保留原顺序。选区没有唯一来源，后续生成按实际引用集合定位。仅框选不会加入引用。

[add-to-chat.ts](../../src/page/canvaspage/nodes/function/add-to-chat.ts) 派发的浏览器事件 `aideaon:add-node-to-chat` 使用以下两种互斥的 `detail`，不写入画布保存包或 Chat 接口。定向用例 `useChatReferences.test.tsx` 覆盖未入组、同组、跨组、组内外混选和多组（含组与成员同时选中、重复点击）的引用范围、跳过空结果、去重和顺序。

| 入口 | 字段及类型 | 必填和约束 | 示例 |
| --- | --- | --- | --- |
| 单节点或组 | `nodeId: string` | 必填，当前节点或组的 ID，无默认值 | `{ "nodeId": "node-1" }` |
| 多选 | `selection: true` | 必填，只接受布尔值 `true`，无默认值，接收时同步读取选区 | `{ "selection": true }` |
| 多选中的组 | `groupIds?: readonly string[]` | 仅与 `selection: true` 同用。选中多个组时传全部选中组 ID，普通多选传空数组，省略时按空数组处理 | `{ "selection": true, "groupIds": ["group-1", "group-2"] }` |

#### 会话素材与正文引用

引用范围包括本地上传的图片、视频、音频及文本／Markdown 文档，以及通过节点“添加到会话框”按钮主动加入的画布节点。组节点顶部的“添加到会话框”按当前 `parentId` 收集直属子节点，统一保存其中的文本编辑后批量加入；无可引用内容的成员跳过并提示，已在会话区的子节点不移动顺序。加入的是各子节点 `nodeId`，不会生成组引用，也不改变 `museRefs` 的类型与字段。`@` 候选从当前输入区的素材和文档派生，不扫描整张画布，单纯选中节点不会加入。Entity 主体库的 selectedEntities 在发送时一次批量转换；只有服务端节点明确给出主体 ID 与组节点的对应关系时才形成引用。画布已有且来源身份匹配时复用真实节点 ID。

展开态的 `ChatReferenceEditor.tsx` 将会话草稿接入[共用正文编辑器](#共用正文编辑器)，由共享层负责光标、原子引用节点、菜单、键盘和剪贴板；页面继续协调会话与工具栏，`ChatComposer` 通过 editor 插槽挂载。紧凑态聚焦后展开，面板焦点接口仅暴露 focus。旧 textarea 菜单控制已从会话控制器移除。首页、AI 对话、节点提示词的正文与占位提示统一使用 24px 行高；行内素材框含边框高 24px，无上下外边距，左右各保留 4px，按同一行垂直居中。正文标签为缩略图／类型图标、名称及删除按钮，与上方素材条共用 `ChatReferenceName` 的长名称截断规则：整体最多 96px，并随父容器剩余宽度收缩；短尾号优先保留，纯数字名称或过长数字尾号也以省略号截断，不得挤入审核或删除区域。标签不可逐字编辑；删除按钮只删除当前正文引用，退格使用编辑器原子节点行为。删除按钮独立形成撤销步骤。复制、粘贴采用可读普通文本，不从外来 HTML 还原素材身份。该原子节点和素材菜单也供画布节点提示词复用；节点标签可额外携带显示名，但聊天正文及会话请求仍按原有名称和引用范围序列化。

共用 `ChatMaterialMenu` 在聊天中继续使用 Portal；画布节点操作区以同一组件的行内模式把菜单留在节点 DOM 内。候选在 `pointerdown` 时确认，避免 React Flow 先卸载工具栏而吞掉后续点击；程序或辅助技术触发的 click 仍可确认，单次指针操作不会重复插入。两处保持键盘选择，聊天自己的候选范围、草稿结构和发送请求不因此改变。

候选展示上传成功的媒体、已读取完成的文档及已加入会话的可用画布节点；上传中和失败项不出现在 `@` 弹窗，成功后自动进入候选。完整素材池仍用于统一编号，展示过滤不改变名称或上方上传状态条；节点媒体缺少地址或仅有 blob/data 本地地址时不进入候选；文本节点作为无范围附件保留，不出现在 @ 候选中。没有可用素材时提示“暂无可引用素材，请上传或从画布添加到会话框”。候选按 Entity、图片与视频、音频分组，图片和视频同组混排并保留原素材顺序，支持名称筛选、上下键、Enter／Tab 选中和 Escape 关闭，不限制前 12 项。中文输入法组合期间不处理确认键。Skill 继续通过 `/` 菜单选择，使用原 Skill 控制器及模式／数量限制。

`mention/ChatMaterialMenu.tsx` 独立负责素材候选展示和定位：采用 Skill 弹窗相近的圆角、边框、阴影、画布入口 340px 最大宽度（首页提供有效光标位置时收窄为 240px，视口两侧各留至少 8px）；首页、聊天和节点共用入口均不展示顶部快捷键提示文案，实际键盘操作保留，通过 Portal 挂在 body，避免被聊天侧栏的裁切容器遮挡。浮层按本次 `@` 字符左侧对齐，画布和节点优先上方、首页优先下方，间隔 6px；空间不足时选择更宽裕的一侧并在视口内避让。保持内容高度，上限 320px／窗口高度的 45%，长列表内部滚动。监听输入区域尺寸、窗口缩放及滚动，候选高亮自动滚入可见范围。`@` 与 `/` 查询同时命中时仅展示离光标最近的触发符对应菜单；中文输入法期间关闭查询。标题为“引用素材”；首页通过 `compactEmpty` 保留简短空态时，空态仅显示“暂无可引用素材”，画布入口保留原有上传／从画布添加提示，各入口搜索无结果仍显示“无匹配素材”。各项显示缩略图或媒体类型图标及原名，类型由组标题统一展示；名称下不再重复显示类型，禁用原因仍保留。
本轮 Entity 类型文案调整后，`ChatComposerToolbar.test.tsx` 与 `chatUserMaterials.test.tsx` 共 14 项通过；节点模式另由隔离浏览器 `canvas-toolbar-smoke.mjs --entity-reference` 检查候选主图、名称及「Entity」标识。

`mention/chatMentionMaterials.ts` 计数时按完整 name 精确比较，扩展名、大小写和首尾空格都参与判重，展示和请求保留完整原名，同组按当前素材池顺序用 index + 1 编号，唯一名称不编号。同一个素材在正文引用多次仍使用相同编号。原名“小猫1”与生成名冲突时，生成名追加中文括号序号，例如“小猫1（2）”，保留业务原名。搜索过滤不重编号；增删素材时更新当前草稿引用名称和范围，已发送消息不改名。删除上方素材后，其正文标签降级为普通名称文字并解除绑定。

上方素材标签与候选保留原名；仅正文标签和已 @ 的 museRefs.name 使用编号名，数字紧接名称（图片1、图片2）。未 @ 的 museRefs 保留原名。素材、上传回执、museAssets 与节点名称不改。发送时以素材条为准，按最终 nodeId 去重；同一素材被多次 `@` 只合并范围，不增加 museRefs 项。示例：输入区按顺序加入“图 A”“图 B”，正文 `@图 A 和 @图 A`，Chat 请求字段片段为 `"museRefs":[{"type":"image","id":"node-a","name":"图 A","range":[[0,4],[7,11]]},{"type":"image","id":"node-b","name":"图 B"}]`，所以 museRefs.length 为 2。此处 id 为示例占位符；range 按最终 prompt 的 UTF-16 位置计算，覆盖含 @ 的完整名称，不含尾随空格。同名但不同 nodeId 的素材仍各占一项。共用请求 DTO 与浏览器提交记录使用新字段结构；历史引用由 `museChatProtocol.museRefSchema` 解析，提交记录不再做引用范围业务校验。旧单区间格式不再解析，旧记录不迁移。

`chatReferencePreparation.planChatReferenceNodes` 为一次提交生成 sourceNodeIds 映射，正文引用与无范围附件共用同一个预留节点；`useChatSend` 只将解析后的真实 nodeId 写入 museRefs.id。上传预览地址和 sourceKey 不上送；相同 URL 的两份独立上传仍是两个节点。首次提交受理后按原输入指纹清理，失败保留草稿，重试复用原 payload 及编号快照。

组件拆分检查：新增编辑器具有独立输入交互职责，已从超过检查阈值的页面／控制器中独立封装；素材命名和文档序列化为普通纯函数，未新增全局 store 或依赖。

### 本次发送职责调整的验证

2026-11-21 执行 Chat 目录、`chat.muse.test.ts`、`chatStreamProtocol.test.ts` 和 `CanvasNodeModelControls.test.tsx`，共 22 文件／139 项。首次回归有 1 项将 JSON 键顺序误作载荷差异；改为比较字段和值后，该文件 3 项定向复测全部通过，其余 136 项已通过。类型检查 `tsc --noEmit -p tsconfig.json` 与生产构建 `npm run build` 通过；构建仍提示大体积 chunk。`git diff --check` 通过。

新增 `useChatSend.serverValidation.test.tsx` 使用真实发送 Hook、提交记录及 API 序列化，隔离网络和流运行器：覆盖多参考缺字段、目录不可用、多个／失效 Skill、引用已删除、空正文带素材、后端错误保留输入，以及 503 后按原 requestId 和原字段重试。另有既存审核失败／成功／取消及受理后落图回归通过。未连接真实后端验证本次实际模型参数；本轮未改变画布节点字段或投影，节点行为测试沿用已有样例，未重新取得当前节点模板响应。新增本地 `*.test.tsx` 遵循仓库忽略规则，未强制加入 Git。

### 2026-11-21 修复落图失败清空与消息入列时机

修改 `useChatSend.ts`、`museCanvasRun.ts`、`chatRunRecovery.ts`：复用 API 已有的 HTTP 200 `onOpen`，不提前入列；以本地受理处理结果控制清空，并用浏览器 `acceptedRunId` 保留已受理事实，阻止误重发。该次修复尚未补齐 `museAssets`，现已按本文末节接入完整上传结果；人脸审核的触发条件、批次、Entity 全视图和 icon 逻辑未改变。

新增本地 `useChatSend.acceptance.test.tsx`，联合真实发送 Hook、HTTP 接口、SSE 解析和运行器，仅隔离网络及指定的落图异常。验证等待中无消息、HTTP 422 不提前展示、HTTP 200 后展示但 initial 前不落图、落图成功清空、失败保留正文／@／素材、后续 segment 保留错误、done 后原请求重试不再 POST、重复 initial 不重复落图。本次执行 Chat 目录、`src/api/chat.muse.test.ts`、`src/api/chatStreamProtocol.test.ts` 共 22 文件／139 项，全部通过；`tsc --noEmit -p tsconfig.json`、生产构建和 `git diff --check` 通过。生产构建仅保留大体积 chunk 提示。文档本地链接及 UTF-8 检查通过，未完成真实后端联调。新增本地测试遵循 `*.test.tsx` 忽略规则，未强制加入 Git。

尝试当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401；本轮仅调整控制时序和本地事务字段，不修改节点字段或投影，节点测试沿用已有样例，未核对当前模板响应。无新增 TSX 页面区域；测试 Harness 只用于验证真实链路，不新增 UI 职责。

### 消息入列与历史清单重放的回归测试

`museCanvasRun.ts` 在开流前通过 `setMessages` 读取已展示的生成清单，记录清单身份后原样返回消息数组。这样，重放旧清单时不会把它当作首次收到的清单。`useChatSend.acceptance.test.tsx` 对每次回调返回的消息列表保留独立快照，在等待响应和 HTTP 422／409 拒绝时逐次与发送前的消息比对。允许只读访问，同时能发现消息短暂插入后又被撤销、历史被删除或改写等问题。

- 原有 8 项覆盖 HTTP 200 落图成功、落图失败、HTTP 422 和 409 四种结果，每种分别验证等待期间是否编辑草稿素材。HTTP 200 且事件流就绪后才追加用户消息和助手占位。匹配的 `initial` 完成本地受理和落图后只清理未改动的输入，重复回执不重复落图。
- 新增 3 项使用已有用户消息及生成清单，分别覆盖 HTTP 200、422、409。成功场景还重放同一清单，确认按 `restore` 处理，画布节点 ID 列表保持不变。

执行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatSend.acceptance.test.tsx` 可运行全部 11 项，追加 `-t "已有历史 false"` 可单独复核原有 8 项。两次检查均通过，含发送、恢复、取消和素材引用的 10 个文件共 125 项通过。测试按仓库规则保留在本地，网络响应由测试模拟。

本次只调整测试和本文。节点模板接口返回 HTTP 401，未取得当前响应。依据 `src/api/canvasConfig.ts`、[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[三接口对照](canvas-image-node-interface-comparison.md)与 `src/page/canvaspage/fixtures/node-templates.http.json` 核对图片、视频和 Entity 的节点与结果结构，沿用原有素材样例。历史清单按 `src/api/museChatProtocol.ts` 的 `MuseGenerationChecklist` 构造。

### 2026-11-21 移除额外错误与重试 DOM

按用户要求，删除 `AiChatDialog` 中聚合历史／连接／命令错误的红框及“核对会话状态”按钮；`ChatSessionHeader` 删除会话错误、无会话重载提示、运行记录错误及对应重试按钮，只保留标题和加载状态。历史分页入口仅显示“加载更早消息”，加载时显示“正在加载更早消息…”并禁用按钮。两种状态下悬停均保持背景透明，按钮中不拼接错误详情或“点击重试”。控制器不再向界面传递这些专用错误展示数据与操作。

本次只删除附加展示和对应组件参数，不替换成新的提示面板。既有发送失败 toast、后端消息／工具内容、HTTP 200 后入列、落图失败保留输入、不重发 Chat、人脸审核及自动状态恢复保持原逻辑。AiChatDialog 虽超过组件检查阈值，本轮只删除已有区域，没有新增可拆分的界面职责，未顺带拆分其他区域。现有静态渲染测试与上传浏览器夹具同步采用精简后的标题组件参数。

本轮验证：现有标题静态渲染及发送／审核相关 4 文件／19 项测试通过，TypeScript 类型检查和 `git diff --check` 通过；未执行真实浏览器视觉验收或生产构建。

## 2026-11-25 已有媒体节点的 museAssets 补齐

后续按用户要求补做了全部入口复查：上传／档案三类媒体、Entity 目录、单节点、混合组、首页混合素材和冻结重试均已覆盖，没有发现第二处静默漏传。新增入口到 HTTP body 的集成测试，并补首页载荷断言；相关 13 文件／104 项通过。入口清单、文本例外、测试替身及在线核对限制见 [全部素材路径复查](chat-request-payload.md#2026-11-25-全部素材进入会话路径复查)。

`useChatSend.ts` 原先对带 `nodeId` 的非 Entity 素材返回空数组，导致“加入会话”的图片、视频、音频只有 museRefs，气泡仍能从 display.assets 展示附件。现在已有媒体复用 `fromReactFlowGraph` 的保存适配器，仅发送其当前完整节点；保留当前主结果、编辑参数、身份、版本、分组、连接与扩展字段，不发送 React Flow 外壳，不重新上传、转换或落图。文本仍先保存再仅传引用，上传回执、档案节点、Entity 完整节点各自的载荷边界见当前请求说明。完整字段与示例见 [Chat 入参核查](chat-request-payload.md#21-新消息当前实际包含的全部顶层字段)。

缺少已有节点或完整结构时保留输入并报错；原请求重试继续读取冻结的 payload。本轮调整了 `useChatSend.serverValidation.test.tsx` 的素材夹具：参数错误仍交后端处理，但素材必须有可发送的完整节点；节点删除的失败分支在 `useChatSend.uploadMentions.test.tsx` 独立覆盖。

验证：上传引用、审核发送、服务端参数透传、文本引用、受理时序共 5 文件／40 项通过，包含三类已有媒体未 @、当前结果与旧基线不同、扩展 null/false/0、连接与分组保留、重试快照、删除节点停止提交及不重复落图。`tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过。另运行 `src/api/chat.muse.test.ts` 得到 8 项通过、1 项失败：旧 `media_result` 事件夹具缺少当前 Schema 必填的 jobId，未触发期望的两个事件；本次未改动该测试及 API/SSE 实现。测试文件沿用仓库 `*.test.tsx` 忽略规则。

节点核对依据：读取 `src/api/canvasConfig.ts`、[模板结构说明](canvas-config.md#画布节点结构核对依据) 与[三接口对照](canvas-image-node-interface-comparison.md)，检查 image/video/audio 的完整节点容器与普通结果 camelCase 字段，Entity 当前完整节点分支见下文最新说明。本次 GET 当前 node-templates 被本机代理阻断（curl 状态 000），浏览器工具因配置目录已被占用无法连接，未获得当前登录态响应；回归使用已有结构样例，未完成真实 Chat 后端联调，不声称与当前接口逐字段一致。

## 2026-11-21 完整上传结果透传与剩余校验清理

- 新请求按会话素材顺序收集 `uploadResult`，不受是否 @ 影响；同一上传多次 @ 不重复收集。完整结果随 payload 持久化，原请求重试不重建数据，不加入本地审核结果。
- 该轮仅接入上传结果；现已按完整节点协议将 Entity 接入 museAssets。普通档案的完整节点发送见本文最新补充，museRefs/range 构造未修改。
- 删除素材超限提示及计数、Skill 模式禁用、参数枚举回调拦截、Chat 菜单目录错误展示；移除发送准备阶段的素材 URL 拦截。保留上传就绪、真实画布节点结构、会话身份、运行锁和持久化保护，这些不替后端校验模型业务参数。
- `acceptedRunId` 保留本轮受理证据，不再作为下一次主动发送的门禁；画布显式重试入口已删除；不新增错误区、重试或手动落图按钮。HTTP 200 后入列表、initial 后落图成功才清输入的时序不变。
- 本次 TSX 只删除已有操作区的提示及参数，不引入新界面职责；沿用现有拆分。

节点依据沿用[三接口字段对照](canvas-image-node-interface-comparison.md)及已有样例。当前 node-templates 请求返回 HTTP 401，未取得登录态最新模板；本次不改节点结构或上传／convert 适配协议。验证记录见本节末尾。

### 本次实际验证

- `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat src/page/canvaspage/panels/chatResourcePreparation.test.tsx src/api/chat.muse.test.ts`：22 文件、132 项通过。覆盖完整上传对象（含未知嵌套字段、null/false/0）、首次 HTTP body、持久化与原请求重试；当时验证上传／已有引用／Entity 混合时 convert 不混入 museAssets（此规则现由下节 Entity 主体对象确认覆盖）；多次 @ 与 range；业务参数结构直接交后端；审核成功／失败／取消与通过 icon；HTTP 200 前不入列、落图失败保留输入、done 后普通发送及重试均不重发。
- TypeScript 无输出且退出 0；`npm run build` 通过，仍有现有大 chunk 提示。
- `node scripts/canvas-toolbar-smoke.mjs --chat-upgrade`：生产预览通过，覆盖 Chat 页面初始化、历史 QA、卡内提交、原运行接回、终态与主输入解锁。
- `scripts/chat-upload.browser.test.ts`：脚本未全部通过。上传与超限提示删除断言已执行通过，后续在视频悬停预览等待 `readyState >= 2 && !paused` 时超时（readyState 为 0）。不将其报告为浏览器全流程通过；未为此修改视频预览逻辑。
- 未完成真实上传 → Chat → AS → 历史联调；当前模板接口 401，使用已有节点样例。新增／修改的本地 `.test.ts(x)` 文件继续遵循现有 Git 忽略规则，未强制纳入版本控制。

## 2026-11-21 Entity 主体对象发送与空状态修复

> 历史说明：2026-11-21 曾仅发送 entityObjects；2026-11-26 已由完整节点协议替代，当前字段与验证见[Entity 完整节点链路](chat-request-payload.md#entity-完整节点链路2026-11-26)。空状态修复仍保留：status.state 为 null 时投影、保存均不补 idle。

### Entity 历史验证结果（2026-11-21）

- 25 文件／191 项定向回归通过：Chat 全目录、Chat API、Entity 加入会话、画布转换及 graphDocument 保存往返；补充 Entity @ range 断言后，4 文件／20 项定向复测通过。
- 三份用户 convert 样例覆盖完整原节点与保存结果对照（仅布局坐标按前端实际位置写入）、Entity status.state:null 保留、快照落图、重复处理不重复插入。新增样例测试按 `.test.ts` 命名，沿用现有 Git 忽略规则，未强制加入版本控制。
- 历史测试曾验证裸主体发送；当前 HTTP body 为上传完整回执与 Entity 完整节点混合，Entity 结果使用 content.results，节点随请求持久化与原请求重试保持不变。
- 审核回归覆盖上传、新转换 Entity、已有画布 Entity 的成功／失败／无待审素材／取消；200 前不入列、受理后完整快照落图、失败保留输入且 done 后不重发均通过。
- TypeScript 检查、生产构建、生产预览 `canvas-toolbar-smoke.mjs --chat-upgrade` 通过；构建仍有现有大 chunk 提示。相关文档 UTF-8、相对链接及 diff 空白检查通过。
- 当前模板接口返回 401；本次依据用户提供的真实转换样例验证，未完成真实后端 Chat 接收及 AS／历史链路联调。


## 2026-11-21 创作档案完整节点发送

按用户最新确认，创作档案添加到会话时，convert 返回的完整 `data.nodes[]` 单项也通过 `museAssets[]` 发送。`useChatSend.ts` 直接读取本轮待落图节点的 `data.graphNode`，不从预览或 `content.results` 重建，不包装成上传回执，不发送 React Flow 的外层对象。上传仍发送完整 uploadResult，Entity 仍发送完整节点。

档案项保持原节点的 id、nodeType、kind、source、name、version、groupId、position、size、status、connections、inputs、content，包括内部结果和扩展数据；实际存在的 null、false、0 和空对象均保留。无额外默认值、旧字段兼容或业务参数校验。当前加入会话的档案引用没有 nodeId，其 canvasGraph 保存 convert 节点，发送器从本轮计划中取 source 为 archives 的原节点；已有普通媒体节点改为发送当前完整节点，见下方修复说明。

示意结构为 `museAssets: [uploadResult, archiveNode, entityNode]`，按会话素材顺序收集，Entity 选择项随后追加。未 @ 的档案同样发送；多次 @ 不增加素材副本，museRefs 的节点 ID、名称、类型和 range 保持原逻辑。三类完整载荷随原 payload 持久化，未受理请求的显式重试复用原值。

人脸审核图标只读已有标记。HTTP 200 后才入消息列表，匹配 initial 后仍用 pendingSubmission.referenceNodes 的完整快照落图。落图失败保留草稿、引用和素材，acceptedRunId 仅保留本轮受理证据，不阻止 done 后的新 Chat；不从 museAssets 或 entityObjects 拼节点，也不增加错误／重试 UI。

结构依据：用户提供的 convert.txt 图片／视频节点与 entity.txt 主体节点、三接口字段对照及 canvasConfig.ts。当前节点模板请求返回 401，未获得在线模板响应；原节点与运行态投影边界不变。真实后端接收、AS 关联及历史回显仍需联调，不以本地测试代替。

验证：25 个测试文件、197 项通过，覆盖上传／档案／Entity 混合 HTTP body 的完整对象（含 null、false、0 和嵌套扩展）、无 @ 与多次 @ 的 range、原请求重试、档案审核通过／失败／取消、200 后入列、完整快照落图及失败不清空、不重发。命令：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat src/page/canvaspage/panels/chatResourcePreparation.test.tsx src/api/chat.muse.test.ts src/page/canvaspage/import/canvasResourceNodes.test.ts src/page/canvaspage/import/canvasMediaImport.test.ts src/page/canvaspage/graphDocument.test.ts`。新增覆盖沿用已有 *.test.tsx 文件；被 .gitignore 忽略的本地测试未强制纳入 Git。

类型检查 `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`npm run build` 通过（保留分包体积告警）。生产预览下 `node scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 通过，覆盖历史 QA、卡内提交、运行接回及主输入解锁；此冒烟使用隔离接口，素材完整载荷由上述定向测试验证。本轮预览已关闭。


## 2026-11-21 用户消息素材与历史预览

首次发送在 HTTP 200 入列时将本次 payload.museAssets 保留到用户消息；memory/context 映射继续保留返回的 museAssets。两条路径共用 chatUserMaterials.ts 的只读展示映射，不修改请求、原节点或后端审核字段。

| 来源／字段 | 类型与读取规则 | 展示 |
| --- | --- | --- |
| 上传 museAssets[].result_data.nodes[] | 完整节点数组，按每个节点的必填非空白字符串 id 读取 | 每个节点一个素材项，不从上传回执外层地址回填 |
| 档案 museAssets[] | 完整 convert 节点；读取 id、name、kind、content | 指定主结果的素材项 |
| 普通节点 content | selectedResultId 对应 results 中同 kind 的结果 | HTTP 地址取 httpUrl，缩略图取 thumbnailUrl，审核取 isAssetRegistered；无地址时只展示名称／类型 |
| Entity museAssets[] | 完整 Entity 节点；读取 id/name 及 content.results 的主体和视图 | 主图读取 http_url／thumbnail_http_url，主图及全部衍生图均通过才显示通过 icon |
| museRefs[].range | 可选二维范围，沿用原正文索引 | 有 range 的 @ 在气泡正文原位置展示；无 range 的引用不再放进正文 |
| 本轮 assets[].nodeId | 正式消息的浏览器展示快照必填非空白 string，无默认值 | 关联本轮节点及审核显示，不新增 Chat 接口字段 |
| 本轮 assets[].mediaType | 浏览器可选 image/video/audio/text/entity | 保留真实素材类型，音频不转成图片，文本不要求媒体地址 |
| 本轮 assets[].auditStatus | 可选 PROCESSING/SUCCESS/FAILED | 沿用审核结果显示，不写回 museAssets；刷新后依赖后端实际审核字段 |

ChatUserMessageContent 在气泡内展示素材、正文和 Skill。所有素材包括 Entity 均按节点 ID 对齐，同名或同地址的不同节点独立显示。只有 museRefs 且 ID 有效时可展示名称，不额外发请求或从当前画布借用可能已改变的结果。

素材继续复用现有 ChatReferenceChip／ChatReferencePreview；图片、视频、音频沿用预览，Entity 主图支持缩略图及图片悬浮预览。审核 icon 仍由已有组件显示。HTTP 200 后入消息列表、initial 后完整节点快照落图、落图失败保留输入、不自动重发仍保持；acceptedRunId 不再阻止用户主动发起下一条 Chat。

本次仅新增一个普通数据映射文件，用户布局留在已有专用组件，未把转换逻辑堆入 ChatBubble；涉及组件均不需要进一步拆分。结构依据为用户上传／convert／Entity 样例、canvasContent.ts、canvasConfig.ts 与三接口字段对照；本次当前节点模板请求为 401，未声称在线核对通过。

验证：26 个测试文件、202 项通过，新增覆盖三种素材结构、指定主结果、原对象不改写、同地址不同节点、多次 @、气泡内外 DOM、审核 icon、音频／文本及仅身份引用；发送验收新增 HTTP 200 后消息 museAssets 与实际请求相等断言。本地新增测试遵守 *.test.tsx 命名，未强制纳入 Git。

最终验证：类型检查通过，production 构建通过（既有分包体积告警）；最终审核展示调整后定向 2 文件／8 项再次通过。隔离生产页面验证上传图片、档案视频、音频、Entity、文本五类素材位于气泡外上方，两个 @ 按 range 留在正文，两个审核通过 icon 正常；图片及 Entity 主图悬浮预览、Escape 保持聊天面板、1440px／390px 换行与内容边界通过。窄屏面板原有拖拽把手超出边框不作为素材溢出，未修改该把手。`node scripts/canvas-toolbar-smoke.mjs --chat-upgrade` 再次通过。页面使用隔离接口样例，未完成登录态真实后端联调；本轮预览已关闭。


### 气泡内 @ 素材预览

用户消息正文按 museRefs.range 定位 @，按节点 ID 查找同一展示素材。ChatUserMessageContent 使用 ReferenceMediaStrip 的 inline 展示模式，直接复用 ChatReferenceChip、ChatReferenceName、ChatReferencePreview。行内用 span 保持正文结构。上方仍展示全部素材，正文只展示有 range 的引用，未找到详情时不补查网络。

消息正文行内缩略图为 20px，装饰性空 alt、禁止拖拽；上方素材卡仍沿用独立尺寸。图片／Entity 优先缩略图，无缩略图时使用实际主图；视频只使用缩略图，不把视频文件当图片；其他素材复用类型 icon。正文引用保留 @ 前缀，名称整体受 max-w-24（96px）及父容器剩余宽度约束，短末尾编号优先保留、过长数字串同样省略，title 和可访问名称仍为完整名称。

`ChatReferenceName` 统一限制首页／AI 对话／节点提示词的正文 @ 标签、素材候选、普通素材条及已发送消息中的名称宽度。纯数字和长数字尾号不再因 `shrink-0` 穿出名称容器；保留完整 name、引用身份和 UTF-16 范围，只改变显示省略。会话与节点上游 Entity 名称通过 `EntityAuditPopover` 的 `truncate` 展示，沿用父容器 `min-w-0` 约束。仅修复既有名称组件的尺寸职责，无新增组件或状态。

名称宽度验证：隔离 Edge 挂载实际 `ChatReferenceEditor`、`ReferenceMediaStrip`、`ChatEntityChip` 与 `UpstreamReferenceCard`，使用当前 Tailwind 与编辑器 Less，在 1000／390／320px 下核对纯数字、长数字尾号、长中文、短编号及括号编号。每种宽度检查 18 个共用名称容器，均无子项越界、审核／删除覆盖及页面横向溢出，长名称显示省略；已检查 320px 截图。节点正文复用同一 `ReferenceNode`，候选复用同一 `ChatReferenceName`，两处另经调用链核对，未挂载完整业务页面。`chatMentionMaterials.test.ts` 与 `chatUserMaterials.test.tsx` 共 18 项通过；不改变实际名称、编号规则及引用范围。节点模板 GET 被本机代理拒绝（HTTP 000），未核对当前响应；本次仅调整文字显示宽度，未改节点字段或数据适配。

### 输入区素材卡与消息标签

消息素材卡统一（2026-11-25）：`ChatUserMessageContent` 在气泡上方启用现有 `ReferenceMediaStrip.card`，复用输入区的尺寸、边框、底色、视频播放标识及缩略图右下角审核状态；保持右对齐、8px 间距和自动换行，不传单项移除回调或清空入口。首次发送和历史共用此展示，正文 `@` 的 inline 调用、range、名称和缩略图保持原状；内容与名称浮层现已关闭。只启用已有组件参数，没有新增界面职责或状态源，无需拆分组件。下方较早验证记录中的“消息上方 100px 标签”描述当时版本，当前以本段为准。

本次验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`chatUserMaterials.test.tsx` 8 项通过；`scripts/chat-material-layout.browser.test.ts` 1 项通过。隔离 Edge 使用真实消息列表和输入区组件，在 1280／390／320px 下检查五类素材、视频有／无封面、缺失缩略图、审核状态、尺寸、右对齐、8px 间距、自动换行、只读消息无移除／清空、正文标签及主图悬停，已查看 `artifacts/chat-material-layout/messages-320.png`。首次沙箱运行因 `spawn EPERM` 未启动，沙箱外首次冷启动导航超时；随后修正测试对 innerText 布局换行和 Edge 对齐值序列化的假设，改为读取正文节点及测量右边界，最终通过。`git diff --check`、修改文件 UTF-8 及相关文档链接／锚点检查通过。浏览器脚本沿用已有 `*.test.ts` 文件及 Git 忽略规则，未强制纳入版本控制；服务和浏览器已关闭。未运行生产构建或真实后端联调。

本次节点结构依据 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)及现有消息素材样例；当前模板 GET 因本机代理 `127.0.0.1` 连接失败返回 HTTP `000`，未核对当前响应。本次不修改节点字段、素材解析、审核来源或发送及持久化适配。

输入框可编辑时，右上角单项移除按钮使用 60% 不透明度的黑色背景和白色删除图标，按钮悬停时黑色背景为 80%，图标仍为白色，无常态边框或描边；`×` 显式设为 10px，避免被公共 Button 的 SVG 默认尺寸覆盖。桌面端默认隐藏单项移除按钮且不响应鼠标命中，仅悬停对应素材卡或焦点位于该卡内时显示；键盘仍可 Tab 到按钮，触屏等不支持悬停的设备常显。普通媒体和 Entity 共用此规则，首页与 AI 对话框（含折叠输入区）均生效，清空所有引用与 Skill 的删除入口保持原样；正文行内标签已取消独立 X，见下方共用行内标签说明。保留键盘焦点环及禁用语义；显隐仅改变透明度和鼠标命中，不改变布局或删除回调。审核标记的 24px 聚焦容器位置不变，内部 16px 图形改为右下对齐，比原居中位置向右、向下各移动 4px；图形仍在缩略图内。历史消息和正文标签不应用这组按钮样式。

首页及 AI 会话输入区的素材末尾提供一个 `×` 按钮，悬停提示和可访问名称均为「清空所有引用」，点击直接清空，不加确认弹窗。`ClearChatReferencesButton` 仅调用入口传入的回调；`ReferenceMediaStrip`、`AttachedDocsStrip` 的可选 `trailing?: ReactNode` 展示插槽默认不传，空列表不渲染。AI 展开和紧凑态共用按加入顺序混排的素材条；有文档时清空按钮位于文档末尾，否则位于混排条末尾。首页继续在混排素材条末尾显示。输入框锁定时不渲染单项移除及清空按钮，清空后整条隐藏；节点参考卡及历史消息没有清空入口。

黑底白图标样式核查：已对照共享 Button 的 ghost 悬停规则，同时覆盖按钮悬停文字颜色及深色悬停底色；`git diff --check` 通过。本次隔离 Edge 页面导航超时，未取得更新配色后的浏览器验证结果；以下显隐检查为本轮配色调整前的结果。

本次悬停显隐通过隔离 Edge 组件页面验证：首页普通素材、首页 Entity、AI 对话 Entity、节点上游卡片四种展示的默认隐藏、逐卡悬停、移出隐藏、键盘聚焦与 Enter 回调、布局稳定，以及 390px 触屏常显均通过，页面异常为 0。仅调整现有卡片的样式类名，沿用各组件已有展示职责，不新增状态或拆分组件；不覆盖真实上传、审核及后端连线联调。

`useChatReferences.clearReferences` 复用单项上传取消与预览释放，再一次清空当前会话 `manualReferences`、`selectedEntities`、`attachedDocs` 和 `museMentions`。正文文字保留，原 `@` 标签解除绑定变为普通文字；Skill、模型设置的既有联动、其他会话、画布节点及连线不改写。不删除服务器资源。上传的迟到结果按已有条目身份校验丢弃；首页还会作废清空前发起的主体转换，见[首页素材清空](home-chat.md#输入区素材卡)。

本次验证：类型检查通过，首页控制器 15 项、会话引用 20 项共 35 项测试通过，覆盖混合素材、锁定、正文和 Skill 保留、上传预览释放及迟到上传／首页 Entity 转换隔离。隔离浏览器检查在 1280／390／320px 的展开、紧凑态验证按钮 10px 图标、半透明背景、无边框、审核图形贴角、唯一末尾按钮、悬停提示、禁用、清空隐藏及仅 Entity 时的入口；清空后节点参考卡仍存在，消息仍无清空按钮。测量审核图形时启用减少动画，避免旋转 SVG 包围盒影响断言；已查看最终 390px 截图。现有三份测试文件按仓库规则被 Git 忽略，未强制纳入版本控制。当前模板 GET 返回 401，沿用已有协议样例，未修改节点字段或上传／转换适配；未执行生产构建与真实后端联调。清空按钮独立封装为现有附件模块的小组件，较大的页面和控制器只增加回调及插槽传递，没有新堆叠的业务区域。

Entity 缩略图防溢出修复：输入区 `ChatReferenceChip` 与 `ChatEntityChip` 均明确限制图片本身为 32×32px，并在缩略图容器裁切溢出；使用 `object-cover` 居中裁切横图、竖图，不拉伸原图。避免仅给容器方形尺寸、图片使用百分比高度时，网格内竖图按固有比例撑高。审核标记仍在缩略图右下角，原图悬浮预览不受裁切影响，消息标签不变。

本轮先用 120×360 的竖图复现图片高 96px、容器高 32px 的问题，再加入 360×120 横图复测：实际图片及容器均为 32×32px，图片边界不超过容器；1280／390／320px 的展开及紧凑态、审核详情、预览、禁用和移除回归通过，类型检查通过。已核对最终 320px 截图。未更改节点字段、上传或转换适配，未重新请求节点模板或执行真实后端联调及生产构建。此次仅补充现有缩略图约束，无新增独立组件职责。

首页与 AI 会话输入区（展开及紧凑态）、消息气泡上方的 `ReferenceMediaStrip` 显式传入 `card`：图片、视频、文本、音频使用 38×38 CSS px 方卡，不并排显示名称，完整名称保留在 title 与可访问名称中。视频有封面时叠加不接收指针事件的播放标识，缺封面使用视频图标，不抽帧或以视频地址充当图片。Entity 使用高 38px、最大宽 176px 的横向卡，左侧 32×32px 缩略图，右侧名称与 `Entity`；来自 `ChatReferenceChip` 的名称沿用短编号优先保留、长数字串省略的统一宽度约束。会话区的主体由 `ReferenceMediaStrip` 内的 `ChatEntityChip` 使用同一布局，名称继续打开逐视图审核详情。卡片间距 8px、边框、圆角和底色与节点参考卡一致，空间不足自动换行。

首页及 AI 对话框的 Entity 卡片名称与节点 `UpstreamReferenceCard` 一致：12px、600 字重、`#1A1D23`；下方 `Entity` 标识为 10px、400 字重、`#9AA3B2`。同步 `ChatEntityChip` 的审核入口及 `ChatReferenceChip` 的 Entity 卡片分支，后者也覆盖消息上方附件卡。仅调整文字样式，不改卡片尺寸、间距、截断、预览和审核交互；正文行内引用和候选菜单不受影响。沿用两个既有卡片职责，不引入额外组件。

Entity 文字样式同步验证：`npm run typecheck`、`chatUserMaterials.test.tsx` 的 8 项现有测试及 `git diff --check` 通过。核对两种卡片与节点参考卡的字号、字重和颜色类一致；本轮未执行浏览器视觉检查，不涉及节点字段或接口适配。

输入区卡片不显示左上角 `E`；已有的审核中、通过与失败图标统一锚定缩略图内右下角，Entity 也不再占用名称区域，状态来源和提示不变。上传中仍在缩略图上显示加载遮罩，上传失败保留可聚焦的原因提示。右上角独立 `×` 按钮只调用原移除回调，锁定时仍禁用；素材条 `p-1` 留白容纳外移按钮。预览、审核、发送、删除素材与正文引用联动保持原行为。

气泡配色与行内卡片样式验证：`chatUserMaterials.test.tsx` 8 项通过，`npm run typecheck` 与 `git diff --check` 通过。首次测试受沙箱 `spawn EPERM` 阻止，获准重试后通过；浏览器工具因已有实例占用未能连接，未完成真实页面截图验收或后端联调。

用户消息使用 `Bubble` 的 `default` 变体，并在 `ChatUserMessageContent` 内将气泡背景固定为 `#7B5BFF`、正文设为白色，浅色和深色主题保持一致；局部覆盖默认气泡配色，不修改全局主题色。正文行内 @ 引用使用主题实色背景、细边框和轻阴影，与气泡形成清晰层次；宽度随内容变化、最小 96px，外框含边框高 24px，触发区填满内部高度，左右留白 4px，外侧左右间隔各 4px、无垂直外边距。正文统一 24px 行高，行内素材与文字垂直居中；依次排列 20px 缩略图、@、可截断名称和可选的 20px 审核容器，审核图形仍为 16px，状态容器在右侧垂直居中、距右边 2px。未审核时名称占用图标空位；消息只读素材不显示删除按钮，行内引用保留 @ 与 span 结构。输入区和气泡上方素材卡的外观不变。本次仅调整展示类名，不涉及节点字段、引用解析或上传／转换适配；沿用现有小组件职责，无新增状态或独立业务区域。

2026-11-25 卡片样式验证：`npm run typecheck`、首页控制器／会话引用／引用预览／节点操作条 4 文件共 63 项测试通过；`scripts/chat-material-layout.browser.test.ts` 首次冷启动导航超时，重新运行及最终图标调整后的复测均通过。隔离 Edge 在 1280／390／320px、展开及紧凑输入区检查 38px 方卡、32px Entity 缩略图、审核定位、删除按钮命中与无重叠；验证文本及 Entity 预览、逐视图详情、禁用、素材移除、节点断线和历史 100px 标签保持。已查看窄屏截图。浏览器样例仅验证展示，不等同真实接口联调；当前 `node-templates` 请求因本机代理连接及直连 TLS 凭据错误未取得响应，依照 `src/api/canvasConfig.ts`、既有样例及原读取函数核对，不修改节点结构、结果或适配。未执行生产构建。涉及较长 JSX 的组件仍为单卡展示职责；`AiChatDialog` 仅启用已有素材条的卡片参数，未新增可独立拆分的区域。

`E` 标记相对缩略图左上角向左、向上各偏移 4px，四角均为 3px 圆角，背景为 60% 不透明度的主题色；缩略图单独保留圆角。非行内 `ReferenceMediaStrip` 使用 `p-1` 预留四周 4px，使角标位于素材条自身边界内，避免首条消息在 `ChatMessageList` 的横向裁切容器和 ScrollArea 中被截掉。正文行内引用仍沿用气泡内留白；不移除消息列表的防横向溢出约束。

正文内的 Entity 通过 `ChatReferenceChip` 展示缩略图与名称，不再显示 E 角标；首次发送和历史消息均生效，与各输入框统一。消息上方 Entity 继续使用带 `Entity` 文案的横向卡片；首次发送和历史共用静态展示，现均不弹出内容或名称浮层，不改变素材解析、审核或节点数据。

消息 Entity 角标移除验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/chatUserMaterials.test.tsx` 8 项通过，覆盖三种媒体行内引用、缩略图、素材列表与历史审核状态；源码搜索确认不再存在 `>E</` 角标 JSX，`git diff --check` 通过。本次只删除共享卡片的装饰标记，沿用原组件职责，不额外拆分组件；未执行浏览器视觉检查。

历史记录（E 角标现已移除）：2026-11-23 角标裁切修复验证：完整 `npm run typecheck` 与 8 项素材消息单测通过。浏览器夹具改用真实 `ChatMessageList` 和 ScrollArea，首次启动超时，重试后 1 项通过；在 1280／390／320px 下检查首行及行内 E 角标外移区域可命中、标签宽度与操作区不重叠、主图悬浮预览正常。已查看 `artifacts/chat-material-layout/messages-320.png`。本次仅调整共用素材条留白，首页及画布待发送素材条同时受益；未修改节点或接口数据，未执行生产构建和真实后端联调。

历史消息素材统一验证（E 角标断言对应移除前版本）：`node node_modules/vitest/vitest.mjs run scripts/chat-material-layout.browser.test.ts src/page/canvaspage/chat/chatUserMaterials.test.tsx` 共 2 文件、9 项通过。Edge 中使用真实 `ChatUserMessageContent` 检查桌面、390px 和 320px 下消息上方与正文内的 100px 胶囊、长名称与审核图标不重叠、E 标记未裁切且为 3px 圆角，以及只读素材没有删除按钮；两处 Entity 悬停均读取主图而非缩略图。已检查 `artifacts/chat-material-layout/messages-320.png` 与 `messages-1280.png` 截图。测试数据和图片为隔离样例，未连接真实后端；两份本地测试仍受 Git 忽略规则约束。

历史浏览器检查（E 角标断言对应移除前版本）：`node node_modules/vitest/vitest.mjs run scripts/chat-material-layout.browser.test.ts` 通过（1 项）。独立 Edge 使用真实 `ChatComposer`、`ChatCompactEntry`、`ChatEntityStrip` 和 `ReferenceMediaStrip`，在 1280／390／320px 下测量未审核、处理中、成功和失败的素材：宽度均为 100px，名称边界不越过审核或删除区，X 固定末尾，未审核时名称更宽；E 标记四角计算圆角均为 3px，外移部分可命中且未裁切。另检查主图 HTTP 地址、隐藏箭头、审核详情和删除操作，页面无异常。截图位于 `artifacts/chat-material-layout/`。首次启动超时后重跑通过；本测试使用隔离图片和数据，不连接真实登录态后端。测试文件按现有规则被 Git 忽略，浏览器与本轮服务已关闭。

待发送和消息上方的 Entity 卡片右侧显示 `Entity` 文案；已发送消息及可编辑输入框的正文行内标签统一不展示 `E` 角标。悬停 200ms 后沿用节点参考卡的 `ChatReferencePreview` 浅色浮层展示主图，并复用其隐藏提示箭头的样式。预览只读取已转换画布节点 `content.results[type=main].httpUrl`，缺失时只提示名称，不将 `thumbnail_http_url` 或存储 URL 作为主图。节点结构依据现有转换校验、`canvasEntitySchema` 与[模板字段说明](canvas-config.md#画布节点结构核对依据)；本次直连 `node-templates` 被本机代理拒绝，未核对登录态当前响应。

鼠标悬停 200ms 打开现有预览：图片／Entity 显示主图，视频静音循环自动播放，音频沿用手动播放。移出后关闭，切换或卸载时停止播放器并释放来源；Escape 只关闭预览，不收起会话。点击及聚焦不触发预览。审核状态和 icon 复用同一素材与 ChatReferenceChip：普通素材依据已有审核字段／本轮审核状态，Entity 仍要求主图与全部衍生图通过；展示不发起新审核、不修改原载荷。不新增错误或重试区域。

`inline` 与 `card` 均为可选 boolean 展示参数，默认 false，只属于组件渲染，不属于请求、节点或持久化字段；输入区与消息上方素材传入 `card`，正文引用仅传入 `inline`。range、发送协议、人脸审核、200 后入列与完整节点快照落图保持原逻辑。涉及组件职责仍集中在现有素材标签／预览组件，无新增业务区域或节点适配。模板接口此前返回 401，节点数据沿用现有真实样例依据，本次不修改字段读取。

本次悬停预览验证：chatUserMaterials.test.tsx、museRefs.test.ts、chatAuditMaterials.test.ts 共 3 文件／15 项通过；useChatSend.acceptance.test.tsx、useChatSend.assetRegistration.test.tsx、useChatSend.serverValidation.test.tsx、useChatSend.uploadMentions.test.tsx 共 4 文件／27 项通过，覆盖审核、素材引用、200 入列和落图失败保护。类型检查与 production 构建通过，构建仍有既有分包体积告警；git diff --check 无内容错误。

复用 canvas-toolbar-smoke 的隔离页面夹具，在临时脚本中用 MediaRecorder 生成可实际播放的 WebM，验证气泡内及上方图片／Entity 主图预览、视频静音循环播放、移出后停止并清除来源、Escape 保持会话面板、长名称实际溢出省略、两处共四个审核 icon。1440px／390px 均无素材内容越界。首次媒体等待超时，补充错误定位后重跑全部场景通过；页面未出现异常或未定义请求。本次仅使用隔离样例，当前模板请求仍为 401，未声称真实后端联调通过；本轮预览服务已关闭。

### 输入框 @ 与引用素材同步审核显示

输入标签的外框、缩略图和图片统一使用 4px 圆角；外框内部 padding 与图片右侧图文间距均为 1px。保留含边框 100×24px 外框和 20px 图片，左右外边距仍为 4px；审核图标同样留在内部 20px 高度内，长名称按剩余宽度省略。该布局用于首页、AI 对话和节点共用的输入标签，不改变上方素材卡或已发送消息。

节点输入框审核显示与上方参考卡统一：目标节点 ID 经 `TaskNodeBottomPanel`、`PromptSection` 传入 `NodePromptReferenceEditor`，按项目／画布／目标节点订阅 `useCanvasMaterialAuditStore`，并按素材 `sourceKey` 读取当前来源节点。复用 `readCanvasAuditMaterial` 和 `readChatAuditDisplay`，普通素材读取所选结果的 `isAssetRegistered`／存储地址，Entity 汇总主图及全部衍生图；既有通过、审核中和失败状态同步显示，换图不继承旧图结果，不跨目标节点读取缓存。审核信息只加入供 `ReferenceToken` 使用的 `displayMaterials`，不改变用于正文同步的 `materials`，不触发请求、正文回写或历史事务。现有组件仅补充展示数据与目标身份传递，无新增独立界面职责；保留组件结构。

本轮模板 GET 因本机代理失败返回 HTTP 000，未核对当前响应；沿用现有审核读取函数和节点类型，本次不改变节点字段、接口或持久化格式。

圆角、留白与节点审核同步验证：类型检查通过；`mediaToolbar.test.tsx` 31 项、`nodePromptReferenceHistory.test.tsx` 2 项和独立 Edge `chat-reference-audit.browser.test.ts` 1 项共 34 项通过。覆盖已注册图片、Entity 逐视图状态变化、换图清除旧状态、目标节点缓存隔离、审核更新不回写正文，以及引用历史；浏览器实测 900／390／320px 圆角、四向间距和审核图标不重叠，并核对预览及删除撤销。已查看 320px 截图，`git diff --check` 通过；未运行完整业务画布或真实审核接口。

首页、AI 对话及节点输入框的 @ 素材／Entity 标签悬停时，背景为 `#F5F2FF`，边框为 `#C9BFFF`，色值取自本次参考图；缩略图与名称之间固定留 1px，与内部上下左侧留白一致。样式集中在 `chatReferenceEditor.less` 的 `.chat-reference-token`，保持原有 100×24px 外框、默认颜色、文字、审核状态和悬停预览；缩略图右外边距占用标签内空间，长名称继续省略，不改变引用数据或节点协议。

悬停配色与间距调整验证：现有 `scripts/chat-reference-audit.browser.test.ts` 1 项通过，在隔离 Edge 中检查 900／390／320px 标签尺寸、名称与审核图标不重叠、审核状态、Entity 主图预览和删除撤销；已查看 320px 截图。颜色依据参考图像素与源码核对，现有脚本不包含悬停颜色断言；`git diff --check` 通过。本轮仅修改共用 Less，未运行完整业务页面、类型检查或真实接口联调。

全局取消输入框 @ 素材标签的 X：修改共用 `ReferenceToken`，移除按钮、专用点击回调及 Less 按钮样式，覆盖首页、AI 对话和节点提示词，所有素材类型一致。编辑器仍将引用视为原子节点，支持 Backspace、Delete、选区删除及撤销／重做；上方素材条单项移除、清空、节点断线和 Skill 关闭按钮不在此次范围。改动留在既有标签组件，无新增职责、状态或拆分。当前模板 GET 因本机代理连接失败返回 HTTP 000，沿用既有类型与样例；本次不改变节点字段、引用身份、UTF-16 range 或保存协议。

取消 X 验证：`npm run typecheck` 通过；`mediaToolbar.test.tsx`、`editorLoading.test.tsx`、`nodePromptReferenceHistory.test.tsx` 共 35 项通过，覆盖三处标签无删除按钮、加载锁定和引用历史。独立 Edge 的 `chat-reference-audit.browser.test.ts` 与 `chat-reference-editor.browser.test.ts` 各 1 项通过，验证 Delete／Backspace 删除、撤销恢复、素材条保留、编号与发送引用，以及 900／390／320px 审核显示；已查看 320px 截图。使用隔离夹具，未运行完整业务页面或真实接口联调。浏览器用例沿用现有 Git 忽略规则。

输入框原子标签固定为 100px，只排列缩略图、可截断名称和可选审核图标，不再渲染末尾 X 或删除按钮；释放的空间交给名称，审核图标出现时仍缩短名称。首页、AI 对话框（展开及紧凑态）与节点提示词输入框共用的 `ReferenceToken` 不再显示 Entity 的 `E` 角标；缩略图、名称和审核状态保留，外框含边框高 24px，缩略图与审核容器为 20px，内部 20px 行高垂直居中；去掉顶部偏移，只保留左右各 4px 间距。引用身份、正文序列化和撤销行为不变，复用现有标签职责，不额外拆分组件。图片、视频及 Entity 悬停 200ms 后复用 `ChatReferencePreview` 与无箭头浅色浮层，键盘 Backspace／Delete 或选区删除仍只移除正文引用，可撤销恢复，素材条及画布连线不变。

候选运行态 `ChatMaterial.previewUrl?: string` 为可选原媒体／Entity 主图 HTTP 地址，无默认值；字段仍保留在素材池中，当前标签不据此打开任何浮层。普通媒体读取 `ChatReferenceMedia.url`；已转换 Entity 读取 `canvasGraph.nodes[0].content.results[type=main].httpUrl`，直接画布 Entity 引用由 `readChatNodeReference` 将该主图地址投影到 `url`。缩略图继续读取 `thumbnail_http_url`，不替代主图。该字段只在素材候选上下文使用，不写入 Tiptap 节点属性、正文、引用 range 或请求字段。此次模板接口被本机代理拒绝，字段依据现有 `canvasEntitySchema` 和转换样例，未核对当前在线响应。

行内素材对齐验证：独立 Edge 挂载实际首页／AI 共用 `ChatReferenceEditor`、节点 `NodePromptReferenceEditor` 和已发送消息 `ChatUserMessageContent`，使用当前 Tailwind 与 Less。在 1000／390／320px 下检查文字混排、连续引用、显式换行、自动折行及有／无审核状态；四处均实测外框 24px、缩略图 20px、顶部外边距 0，审核容器在框内居中，文字与素材中心差约 1.22px，无页面横向溢出。已检查 390px 截图，草稿及引用范围未变化，删除后撤销可恢复。`chatUserMaterials.test.tsx`、`nodePromptReferenceHistory.test.tsx`、`nodePromptReferences.test.ts` 共 21 项通过，`git diff --check` 通过。仅调整已有标签、正文与占位样式，无新增界面职责，因此不拆分现有组件；未做完整业务页面及真实接口联调。当前模板 GET 仍被本机代理拒绝（HTTP 000），未核对最新响应，本次不改变节点字段或数据适配。

Entity 输入角标移除验证：已核对首页、AI 对话及节点提示词到共享 `ReferenceToken` 的调用链，TSX 转译、Less 编译及 `git diff --check` 通过；本次未执行浏览器检查。节点模板 GET 被本机代理拒绝（HTTP 000），未取得最新响应；本次不修改节点字段或引用数据。

历史输入标签验证（其中 E 角标断言对应移除前版本）：引用候选、审核批次、上传引用发送及 Entity 审核发送共 4 文件／35 项通过；`scripts/chat-reference-audit.browser.test.ts` 独立 Edge 检查通过（1 项），覆盖 900／390／320px 下 100px 标签、名称与图标不重叠、E 圆角和外移部分未裁切、主图预览地址与隐藏箭头、审核状态同步，以及删除单个引用后撤销恢复完整正文和 range。已查看 `artifacts/chat-reference-audit/320.png`；使用隔离素材，未连接真实审核服务，本轮浏览器与服务已关闭。测试文件按仓库规则忽略。类型检查仍只报告既有 `useChatReferences.test.tsx` 的 `PendingUploadsBar` TS2307 错误。

输入框的 ChatReferenceEditor 原子标签通过 sourceKey 读取实时素材池。`useChatComposerMaterials` 将包含 Entity 的展示列表交给 `listChatMaterials`；上方素材条与编辑器使用同一份已有标记。重复 @ 同一素材的每个标签都会更新，不等待重新输入或删除重插。

ChatReferenceAuditIcon 从现有 ChatReferenceChip 中提取并在两处复用：PROCESSING 转圈、SUCCESS 使用 FaceAuditIcon、FAILED 使用失败图标并显示已有原因提示。isAssetRegistered 为 true 的素材仍显示通过；Entity 仍沿用 readChatAuditDisplay 的主图与全部衍生图汇总规则。未审核不显示审核 icon，不新发审核请求。

ChatMaterial 新增的 auditStatus（可选 PROCESSING/SUCCESS/FAILED）和 auditError（可选 string）仅是浏览器派生展示字段，无默认状态；不写入编辑器节点属性、draft、museMentions、museRefs、range 或 museAssets。审核更新通过 React Context 驱动标签，不重建正文、不移动光标；正文引用删除沿用编辑器键盘和选区操作。现有已发送消息继续复用相同图标，200 后入列及快照落图流程未修改。

本次复用现有标签职责，仅抽取多处使用的审核图标；较大的控制器只增加审核展示映射，未增加独立业务区域。当前节点模板核对请求返回 401；本次不修改节点结构，仍依照已有上传／convert 样例和原审核读取逻辑。

验证：`chatMentionMaterials.test.ts`、`chatUserMaterials.test.tsx`、`chatAuditMaterials.test.ts`、`useChatSend.acceptance.test.tsx`、`useChatSend.assetRegistration.test.tsx` 共 5 文件／36 项通过；类型检查、production 构建及 git diff --check 通过，构建保留既有分包体积告警。

`node node_modules/vitest/vitest.mjs run scripts/chat-reference-audit.browser.test.ts` 单独运行通过：真实 Tiptap 标签在 PROCESSING／SUCCESS／FAILED 间切换，同一上传素材的两处 @、画布引用和 Entity 共四个正文标签与三个素材标签同步；审核期间输入锁定、正文／range 保持不变，390px 标签不越界，删除单个 @ 不删除素材。首次并行运行浏览器测试启动超时，单独运行完成；未连接真实审核服务。测试脚本按仓库 *.test.ts 规则忽略，未强制纳入 Git；隔离浏览器和服务已关闭。

## 媒体完整节点与严格恢复读取

媒体日志只负责记录真实任务状态和重试；无结果时不将外层状态写入 node。首次落图要求转换接口返回一个包含本次全部资产的完整节点，多个资产节点不在前端合并。已有任务增量到达时也必须返回完整原任务 node，不合并旧 results；重复事件已有全部资产时复用已落完整节点，保留用户选择。后端样例的资产节点与原任务 ID 不同时，保留任务结果日志并显示协议错误，不能伪造目标节点。详见[完整任务节点要求](runner.md#完整任务节点写回与接口缺口)。

恢复读取只接受当前双槽记录，历史单条 pending 不迁移为待发送请求。损坏原文仍可供用户替换本地记录，不从缺少的字段补类型、坐标或业务参数。当前上传结果／档案 node／Entity 完整节点的 Chat 载荷边界按当前接口约定，完整 node 继续由 referenceNodes 携带并用于落图。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](canvas-resource-flow.md#本次严格节点复核验证)。

## Chat 文本 Job 落图

文本与图片、视频、音频及其他画布节点现在共用[统一 Chat Job 回执](#统一-chat-job-回执)和[统一查询](runner.md#统一-canvas-job-链路本次实现范围)。

## 文本节点加入会话与预览

文本节点沿用工具栏的添加事件和 `useChatReferences` 的去重、移除及会话锁定规则；运行期间允许添加草稿素材，移除按钮仅在正文可编辑时显示。接收事件后调用 `saveTextNodeChanges` 收齐正在编辑的草稿，并等待现有 `nodes/save` 卡片包链路完成；保存失败、节点删除、画布切换、会话切换或组件卸载时不追加。发送包含文本节点的首次 Chat 请求前再次等待保存，原请求重试保持已冻结载荷。

### loading 期间素材增删

2026-12-14 更新。首页与画布会话共用 `ChatAttachments.tsx`。锁定时 `ReferenceMediaStrip` 不向素材卡传递移除回调，`AttachedDocsStrip` 不渲染移除按钮，`ClearChatReferencesButton` 返回空。素材预览和审核标记继续显示。解锁后恢复原有悬停、键盘和触屏操作，无需重新添加素材。仅改变按钮显示条件，不读写节点数据。已核对 `src/api/canvasConfig.ts` 和[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)，当前模板 GET 返回 HTTP 401，未取得登录态响应。

本轮隔离 Edge 验证通过，见[运行与截图入口](../engineering/development.md#会话-loading-素材操作验证)。运行中悬停图片可打开预览，移除和清空按钮均未挂载，上传及停止入口可用。解锁后可移除图片、主体和上传占位，也能清空全部引用。切换会话时再次隐藏，恢复编辑后在 390px 宽度下重新显示。已检查两张截图。脚本沿用现有图片引用样例的 `selected_result_id`、`media_type` 和 `http_url`，只更新测试数据。类型检查与差异空白检查通过。[首页浏览器专项验证](home-chat.md#输入区素材卡)也已通过，未进行真实接口联调。

画布聊天在 `isSessionSending` 为 true 时允许按钮上传、拖放上传、节点工具栏“添加到会话框”（含组内批量引用及文本保存后的追加）、Entity 加入会话（创作档案浮层已移除此入口）；输入框不可编辑时，素材条隐藏单项移除（含 Entity、上传占位和文档）以及末尾的“清空所有引用”，悬停和键盘聚焦也不会显示删除入口。`AiChatDialog.tsx` 用 `composerLocked = !effectiveChatSessionKey || isSessionSending || transitioning` 控制正文和删除入口，上传和拖放仍由 `materialsLocked = !effectiveChatSessionKey || transitioning` 控制，展开与紧凑布局采用相同规则；`useAiChatDialogController.ts` 向 `useChatReferences`／`useChatUploads` 传入的 `locked` 和 `addLocked` 均由 `transitioning || !currentSessionId` 派生。无有效会话、会话切换期间仍阻止增删，异步保存、转换后的会话／画布身份、关闭和卸载检查继续保留。

`locked`、`addLocked` 是两个 Hook 输入中必填的 `boolean`，无默认值，仅属于浏览器调用参数，不进入 API、节点或持久化记录。删除只影响当前草稿，不删除画布节点或素材库对象；取消上传只中止对应上传并释放预览，迟到回执不重新加入条目。控制器沿用 `reconcileChatMentions` 同步正文引用绑定。正文、Skill、重复发送、模型选择及停止操作沿用原规则；运行结束后模型再按最新草稿素材匹配。格式、数量及模型能力校验仍保留，不增加排队或自动发送。

本轮请求沿用 `useChatSend` 的发送时输入、引用素材、`pendingSubmission.payload` 与 `referenceNodes` 快照，不从后改草稿重建。受理时仍比较 `inputFingerprint`，草稿已变化则不清空；后续重复 initial 或 done 不覆盖下一轮素材。解锁后移除草稿素材不影响已提交请求、历史展示或受理后的落图。仅增删素材不会中止审核或生成，停止仍由独立停止入口处理。

本次仅调整现有组件和 Hook 的锁定条件，无新增界面职责；检查较大的 `AiChatDialog` 和控制器后未拆分，继续复用已有素材条和引用 Hook。节点结构依据 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)及[三接口字段对照](canvas-image-node-interface-comparison.md)中的已有样例；没有改动节点字段、类型或适配。text/image/video/audio/entity 的共享字段、普通结果 camelCase 和 Entity 的旧读取已于 2026-11-30 替换为 camelCase results，见 [Entity 结果协议](canvas-entity-results.md)；组入口只沿用已有成员引用。2026-11-25 再次 GET 当前模板接口时本机代理 `127.0.0.1` 连接失败（HTTP `000`），未核对当前在线响应。

2026-11-25 增删解锁验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useChatReferences.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/useChatSend.assetRegistration.test.tsx src/page/canvaspage/chat/textReferences.test.tsx src/page/canvaspage/panels/chatResourcePreparation.test.tsx` 共 6 文件／68 项通过。覆盖运行中删除成功／失败上传、清空、取消及迟到回执、画布引用增删、Entity／档案加入、转换中切换会话，以及审核期间删除、HTTP 等待期增删、生成期间清空再添加后原载荷／消息／落图不变。首次因沙箱 `spawn EPERM` 未启动，获准在沙箱外运行；新增测试的旧会话生命周期断言与 Skill 夹具已按真实类型修正。测试使用隔离网络，未触发真实生成；测试文件遵循 `*.test.ts(x)` 并受仓库忽略规则约束，未强制纳入 Git。

2026-11-25 补充验证（以下为当时的删除行为）：`node node_modules/vitest/vitest.mjs run scripts/chat-loading-materials.browser.test.ts` 的 1 项隔离 Edge 检查通过，挂载真实 `AiChatDialog` 与控制器，覆盖运行中上传入口、删除 Entity／素材、加入画布引用、取消上传后迟到结果不回添、清空、切换期间禁用、正文只读和停止按钮可用；已目视检查 `artifacts/chat-loading-materials/loading-390.png`。浏览器脚本仅替换恢复和上传网络，不触发真实生成；首次隔离入口未渲染，补齐上传替身导出，并修正测试断言 API 后通过。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过。未执行生产构建或真实后端联调。

文本素材条使用配置中的文本类型图标和节点名称，编辑区与历史消息均不显示悬停浮层。文本内容统一由 `resolveTextNodePlainText` 读取所选生成结果正文原串（可能包含 HTML）；无结果时读取手写 inputs.prompt（运行态投影为 data.prompt），不读取旧 text 字段。草稿引用跟随画布正文更新；节点已删除时清除旧预览并显示失效名称。已发送消息使用发送时的展示快照，历史缺少正文时显示“文本内容暂不可用”，不借当前画布的后来编辑冒充历史正文。

| 字段边界 | 字段、类型与约束 |
| --- | --- |
| 浏览器素材展示 | `ChatReferenceMedia.textContent?: string`，可选，无默认值；空字符串表示空正文，缺失表示内容不可用 |
| 消息与待发送恢复快照 | `assets[].textContent?: string`，发送时复制正文，恢复 schema 原样保留；属于本地展示快照 |
| Chat 请求 | `museRefs[]` 保留 `{id,type:"text",name}`，不携带 range；textContent 不进入 museRefs、museAssets 或 prompt |
| 后端节点数据 | 正文和富文档继续使用现有文本节点持久化字段，通过 nodes/save 更新；本次不新增节点协议字段 |

文本仍参与素材名称编号，但 `ChatReferenceEditor` 在提供候选时排除 text，`buildMuseRefs` 也不为 text 建立 range。草稿恢复和撤销带回的旧文本引用由 `reconcileChatMentions` 转成普通名称，附件保留。手工输入的 @文字及纯文本粘贴不建立节点绑定；既有历史消息不改写。本约束仅针对 Chat，节点提示词编辑器的上游引用沿用自己的规则。

本次更新均在既有编辑器、素材条和预览职责内；长组件只增加事件协调与类型分支，没有新增完整业务区域。文本保存职责复用 `nodes/function/text-edit.ts`，没有向页面新增独立定时器或全局状态源。

2026-11-22 验证：文本引用、媒体引用、发送及 RichTextEditor 6 个测试文件共 31 项通过。隔离 Edge 实际组件检查聚焦阴影为 none、左侧内边距为 0、仅聚焦修改回调次数为 0，输入后为 1；文本 hover 预览高度 272px、scrollHeight 2024px，可滚至 150px，无页面异常。新增 textReferences.test.tsx 受项目测试忽略规则影响，属于本地验证文件。全项目类型检查仍被既有 useChatReferences.test.tsx 的 PendingUploadsBar 失效导入阻塞；当前模板 GET 返回 401，未核对登录态当前响应，未进行真实保存接口联调或生产构建。

### 引用正文的富文本预览

以下为原预览实现记录：`ChatReferencePreview.tsx` 现已没有引用入口挂载，编辑区、上游卡及历史消息均关闭内容与名称浮层。含 HTML 元素标记的正文复用 `richTextDocument.tsx` 的 `resolveTextDocument`、`renderTextDocument` 和 `richText.less` 的 `tc-rich-text` 样式，与画布文本节点采用相同的解析扩展和静态渲染规则，显示编号／圆点列表、引用线、标题、行内格式及只读任务项；不挂载编辑器或直接注入原始 HTML。该组件显式导入样式，浮层通过 Portal 挂载时也不依赖画布文本节点先出现。

无 HTML 元素标记的纯文字原样显示，保留换行、空格与比较符号；Markdown 标记不另行转换。空串及解析后的空段落显示“暂无文本内容”，缺失正文仍显示“文本内容暂不可用”；解析失败则经 React 转义显示原串。预览宽度沿用 `w-72`、最高 272px 并按视口约束，内容可滚动，长数字或 URL 使用 `overflow-wrap:anywhere` 换行。仅转换展示，不修改 `textContent`、历史快照、发送引用或节点持久化字段，也不扩展聊天正文的 text 类型 @ 引用能力。

2026-11-25 节点结构依据：已对照 `src/api/canvasConfig.ts`、[模板核对依据](canvas-config.md#画布节点结构核对依据)和仓库已有 text HTML 结果样例；当前模板 GET 返回 HTTP 401（Token 无效），未核对在线响应。本次只消费浏览器展示字符串，不改变节点共享字段、结果身份或数据适配。现有共用预览组件仍负责单个素材展示，没有新增独立界面区域，无需拆分页面或引入状态源。

本次验证：`ChatReferencePreview.test.tsx`、`textReferences.test.tsx`、`richTextDocument.test.tsx` 共 3 文件、22 项通过，覆盖格式与节点渲染一致、纯文本、空内容、解析失败回退、脚本／危险链接过滤及既有保存边界；`scripts/reference-preview.browser.test.ts` 1 项通过，在隔离 Edge 中检查素材条、消息引用、上游卡片的实际列表样式和引用线，核对纯文本换行、历史快照保持、390px 下长数字换行和最高 272px 的滚动区域。已查看 `artifacts/reference-preview/rich-text-390.png` 与 `long-text-390.png`。新增的两个 `*.test.ts(x)` 文件受既有 `.gitignore` 忽略，未强制纳入 Git。

完整类型检查与 production 构建通过，构建保留既有大分包提示。独占生产预览已初始化画布；`canvas-toolbar-smoke.mjs --text-try` 在既有 Entity `in-entity` 输入端口可见性断言失败（实际隐藏，断言要求可见），未执行到文本编辑检查，不报告生产冒烟通过。未修改该无关断言或端口逻辑；浏览器专项使用隔离业务网络，不代表真实后端验收，未运行全量单测。

## 共享 Job 查询异常展示

Chat 与节点操作区共用 `canvasJobs`，查询异常立即停止。聊天工具下方不再单独展示 Job 状态或“已停止查询”错误行，工具自身的失败提示仍由 `MuseToolPartCard.tsx` 展示。普通查询错误会让 `JobNode` 退出生成中提示并展示原因，恢复规则见[统一生成链路](runner.md#三类节点统一生成链路)。

共享 Job 的网络错误或普通响应缺项将 `queryError` 写入浏览器日志，刷新仅恢复错误卡。若 `jobs/query` 的 `not_found` 明确命中本画布和任务，前端移除对应的日志、内存记录和临时占位。后续刷新、聊天历史分页和重复媒体回执都会跳过该 Job，正式节点、历史消息和其他任务保留。旧版“Job 查询未找到目标任务”占位记录先查询确认，不重发生成。拦截标记、作用域及验证见[任务不存在时的清理](runner.md#任务不存在时的清理)。

## 模型与素材联动复查（2026-11-25）

`useAiChatDialogController.materials.test.tsx` 挂载真实画布聊天控制器，覆盖素材增删、混合媒体、不可用模型／模式拒选、参数保留、Agent 往返、运行锁和上传状态。上传中与失败条目参与数量匹配，但继续阻止发送；成功替换占位不重复计数，移除失败项后重新匹配。历史恢复和上传网络隔离，模型选择及引用管理不使用替身。`useChatReferences.test.tsx` 的旧失败文案断言改为当前可聚焦错误图标的 `aria-label`，同时断言失败条目的 error 和阻止发送状态；没有改动错误 UI。结果见[三处联动复查](models.md#三处联动复查2026-11-25)。

## 全能参考优先验证（2026-11-25）

`useChatModelSelection` 与首页共用计数变化记录和全能参考选择；Agent 往返不清除已处理的计数，运行锁期间不消费新的计数，解锁后再匹配。真实控制器回归覆盖添加图片跨模型优先全能参考、手选后添加文本不重排、增加图片重新匹配、混合素材、无匹配、移除全部，以及上传成功／失败。共享 Hook 另覆盖同模型全能参考、手选目标模型优先级及目录重渲染保留手选参数。规则与验证边界见[模型选择](models.md#素材驱动的自动选择)。

## 会话引用保存与验证

`useChatSend` 在发送时固定素材身份。消息展示快照从现有标记派生，`payload.museAssets` 和 `payload.museRefs` 仍按原协议构造，`planChatReferenceNodes` 返回的待落图节点原样写入恢复记录。会话不合并审核成功标记、不因审核将画布置为未保存，也不影响后续节点生成的审核判断。

`chatReferencePreparation.ts` 的 `saveExistingChatReferences` 保留原流程对未保存编辑的保护。仅原先要求审核的图片／视频模型，引用已在画布中的节点且画布已有未保存修改时，继续等待 `silentSaveProject`。该模型条件只限定保存范围。Agent、其他模型、纯待落图素材和首页不增加保存。取消、只读、项目或画布切换、保存期间引用被删除、保存失败或仍有未保存内容时，停止本次提交。文本保存、受理后落图和原请求重试不变。

`useChatSend.assetRegistration.test.tsx` 和 `useHomeChatComposer.audit.test.tsx` 使用隔离的批次创建与查询接口，覆盖三种模式、上传、档案、Entity、已有节点、快照与交接。`useAiChatDialogController.materials.test.tsx` 检查已有标记、正文、历史和 Entity 整体图标。`chatAuditRegistration.test.ts` 检查保存范围、失败重试和取消。隔离浏览器验证覆盖首页重试、画布视频模式发送及 Entity 逐图详情，见[浏览器检查](../engineering/development.md#首页与-ai-会话审核图标浏览器检查)。

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对在线响应。对照 `src/api/canvasConfig.ts`、[模板结构说明](canvas-config.md#画布节点结构核对依据)、[三接口字段对照](canvas-image-node-interface-comparison.md)及 `src/page/canvaspage/fixtures/node-templates.http.json` 的图片、视频、音频和 Entity 样例，核对结果数组、选中结果、视图类型、地址与布尔登记标记。节点、上传回执、Chat 请求及持久化字段均未调整。

## 抽屉开关的页面生命周期

`useAiChatDialogController` 每次挂载默认 `compact`。`useChatPanelWidth` 将展开宽度以 `chatPanelLayout.ts` 的 `PANEL_WIDTH_DEFAULT = 720` 初始化，按现有视口约束限制。同一项目内拖拽结束后将最终宽度写入局部 React 状态；反复收起／展开、切换聊天会话及更新项目名称均保留调整值。项目 ID 改变时重置宽度；离开项目页面会卸载控制器，重新进入或刷新均恢复默认宽度。首页创作交接及运行中的待确认任务仍可主动展开抽屉。

宽度仅属于浏览器运行态：`expandedWidthPx: number` 表示展开面板的像素宽度，不进入接口、节点、项目保存或浏览器持久化存储。原 `canvas.aiChat.layoutPreference.v1` 不再读取和写入，旧记录中的 `dockRight`、`mode`、`expandedWidthPx` 均不影响布局，也不迁移为新的缓存。宽度仍受最小 360px、最大 1100px 和视口预留 200px 约束；面板外框再以 `100vw - 32px` 限宽，窄屏左右至少留 16px。`AiChatDialog.tsx` 的内联 CSS 回退与 React 初始化共用 720px 常量，`src/styles/styles.less` 的两处展开态回退也同步为 720px。

布局回归用例位于 `useAiChatDialogController.layout.test.tsx`，与素材用例复用 `chatControllerTestSetup.ts` 的真实控制器宿主；网络恢复与上传隔离，拖宽和状态使用生产实现。覆盖旧缓存不生效、拖宽后反复开关、同项目切会话／改名、跨项目重置、卸载再挂载、StrictMode、视口缩小与操作区预留宽度。原素材测试拆出共用初始化及布局职责后低于 500 行。`AiChatDialog.tsx` 只将既有外框宽度回退接入共用常量，无新增 JSX 区域或状态职责，保留现有组件边界。

2026-12-14 宽度生命周期验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useAiChatDialogController.layout.test.tsx src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx` 共 29 项通过；`node node_modules/vitest/vitest.mjs run scripts/chat-panel-width.browser.test.ts` 1 项通过。浏览器用例启动独立 Vite 与无头 Edge，挂载真实 `AiChatDialog`、样式及控制器，隔离业务网络；实测 1280px 视口默认 720px、鼠标拖至 600px、连续关闭重开、宿主卸载再进入恢复默认、再次拖至 640px 后刷新恢复默认，以及 390px 视口实际宽 358px、左右各 16px。入场位移结束后再取拖拽坐标，避免动画中热区移动影响测试。操作区避让通过实际 CSS 预留变量验证，未挂载完整画布工具条或正式项目路由。

完整 TypeScript 检查与 `git diff --check` 通过。首次沙箱禁止 esbuild 子进程，按权限流程重跑；浏览器首次依赖预构建导致页面加载超时，缓存完成并修正测试断言库与入场等待后通过。新测试仍受既有 `*.test.ts(x)` 忽略规则约束，未强制纳入 Git；测试共用初始化文件只用于本地测试。未运行生产构建、全量单测或真实后端联调。本次仅修改布局运行态，不涉及画布节点结构或接口适配。


## Entity 的素材名额（2026-11-25）

画布聊天与首页共用 `countMediaKinds`：一个 Entity 占一张图片和一个素材总数名额，多个视图不增加名额；主体按完整节点发送。Entity 增删触发全能参考优先匹配及限制校验，与普通图片一致；同数量的 Entity／图片替换不重置有效手选。真实控制器联动回归与结果见[Entity 按图片计数](models.md#entity-按图片计数2026-11-25)。


## 新增入口复核补充（2026-11-25）

Chat 的 Job 使用共享协调器的新历史规则：实时占位本身可撤销，查询结果同步包含本 Job 的历史快照，重做在途 Job 后续接；不会把完成结果重新当作一次新增。快照保留用户可撤销输入，历史恢复不添加新历史或自动聚焦。详见[入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。

## 会话接收处统一混排与模式校验

`useChatComposerMaterials` 汇总 `useChatReferences` 提供的节点引用、档案、上传成功项与上传占位，以及 `selectedEntities[].reference`，使用 `chatMaterialOrder.collectChatMaterials` 按节点 ID／附件 key 去重并按加入序号排序。此处是会话区统一接收边界，排序后的同一份列表用于素材条、同名编号、`@` 候选和 `countMediaKinds`；计数交给已有 `useChatModelSelection` 校验并补选模型能力。各来源入口只准备引用，不自行选择模式。Entity 主图和多视图仍只占一个图片名额；上传中和失败项参与数量匹配，但仍阻止发送。

首页与画布共用 [reconcileComposerMentions](../../src/page/canvaspage/chat/chatComposerMaterials.ts)。对话框在当前会话、正文、引用或素材列表变化时核对编号，并在正文变化时同步 Skill 范围。正文和引用均未变化时返回原运行态对象。审核标记只应用到展示副本。

`AiChatDialog` 展开和紧凑布局复用同一个 `ReferenceMediaStrip`。其 `card` 模式在提供 `auditByUrl` 时以 `ChatEntityChip` 渲染 Entity，替代已删除的整行 `ChatEntityStrip`；图片、视频、音频、文本与 Entity 按加入顺序从左到右换行，清空入口只显示一次。主体保留名称、Entity 标识、缩略图、逐视图审核和单项移除；输入区主图悬停预览已关闭。`useChatReferences.removeReference` 统一按 key 删除普通引用和直接选择的主体，不删除主体库或画布节点；待上传项继续取消上传和释放预览。

### 排序运行态与发送边界

| 字段 | 类型 | 含义、条件与约束 |
| --- | --- | --- |
| `ChatReferenceMedia.addedOrder`（`ChatAttachmentItem` 继承） | `number?` | 浏览器会话引用的可选非负整数，无协议默认值、不可空。正常画布加入入口在异步操作前从模块内递增序号预留；上传占位、成功引用和节点结果刷新沿用原值。未带序号的既有引用按输入顺序排在有序号的新条目前。它不是节点字段，不写入 `museRefs`、`museAssets`、待落图节点或持久化卡片包。 |
| `ReferenceMediaStrip.auditByUrl` | `Record<string, ChatAuditResult>?` | 可选的浏览器审核展示输入，无默认审核状态；仅输入区传入时启用 Entity 逐视图详情，定义复用 `chatAssetRegistration.ts`。 |

例如图片 A、Entity B、图片 C 依次发起加入，B 最后完成时仍展示 A → B → C。转换请求先预留整批顺序，再以 `matchConvertedResources` 的真实业务 ID 匹配结果，不使用后端回执数组顺序猜测身份；画布组引用在文本保存前预留成员次序。移除再加入获得新序号，失败或取消允许留下序号间隙；跨会话的编号无需连续，不新增持久化排序状态。

发送前 `prepareChatResources` 复用相同的去重与排序函数，避免 Entity 再次拼接重复，并保持未绑定 `@` 的引用与素材顺序；正文 `@` 的 range 仍遵循原协议。原始 `canvasGraph`、完整上传回执、档案节点和 Entity 完整节点均不添加排序字段。运行中加入素材只更新草稿；既有模型选择锁与发送快照保持，运行结束后按最新计数匹配。Agent／图片／视频大类不因加入 Entity 自动改变。

结构核对依据：`src/api/canvasConfig.ts`、[模板核对说明](canvas-config.md#画布节点结构核对依据)及[三接口真实样例](canvas-image-node-interface-comparison.md)。本次 GET 当前模板受本机代理连接失败阻断（HTTP 000），未核对当前在线模板、上传或转换响应；验证使用已有真实转换样例与隔离上传夹具。text/image/video/audio/entity 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 及普通结果字段按当时样例保留；Entity 当前使用 camelCase results，见 [Entity 结果协议](canvas-entity-results.md)，group 仅沿用直属成员引用，不修改组壳或节点协议。

### 混排与统一接收验证（2026-11-25）

最终定向运行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/useAiChatDialogController.materials.test.tsx src/page/canvaspage/chat/useChatReferences.test.tsx src/page/canvaspage/panels/chatResourcePreparation.test.tsx src/page/canvaspage/import/canvasResourceNodes.test.ts src/page/components/assets/ArchiveGallery.test.tsx src/page/canvaspage/chat/useChatSend.acceptance.test.tsx src/page/canvaspage/chat/useChatSend.assetRegistration.test.tsx src/page/canvaspage/chat/useChatSend.uploadMentions.test.tsx src/page/canvaspage/chat/mention/chatMentionMaterials.test.ts src/page/mainpage/useHomeChatComposer.test.tsx`：10 文件、135 项通过。覆盖直接 `selectedEntities` 加入、一个多视图主体只计一次、混合超限和删除恢复、运行结束再匹配、Agent 不自动切大类、手选参数保持、同名编号、转换乱序和迟到回执、上传占位替换不跳位、档案取消重选顺序、引用身份去重、发送快照／审核及首页回归。首次 Vitest 被沙箱 `spawn EPERM` 阻断，经执行权限流程运行后通过。

`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过。新增测试先后暴露异步 resolve 夹具类型和合并列表的上传状态类型推导问题，已按真实类型修正；接收列表显式使用 `ChatAttachmentItem`，保留上传状态供展示消费。

`node node_modules/vitest/vitest.mjs run scripts/chat-material-reception.browser.test.ts`：1 项通过。独占 Vite 与 Edge 挂载真实 `AiChatDialog`、`CanvasEntityMenu` 和 Entity 列表，点击勾选及“加入会话”，验证模式自动变为全能参考、移除主体恢复文生视频、转换延迟仍为图片 A → Entity B → 图片 C、审核详情与主图预览、单项删除、唯一清空按钮、收起再展开保留素材，以及 900／390／320px 布局无横向溢出。已检查 `artifacts/chat-material-reception/320.png`；业务 API 和图片全部隔离，历史网络恢复仅在测试入口替换，本轮未触发真实生成，浏览器与测试服务已关闭。首轮浏览器测试使用当前 Vitest 不支持的 `expect.poll`，改用已安装 Playwright 的轮询断言后通过。

检查大文件职责后，将原 Entity 整行组件改成独立的 `ChatEntityChip`，并在 `AiChatDialog` 复用已有素材条；控制器继续负责会话协调，纯排序独立为普通工具函数，没有增加 Hook 或全局 Store。测试文件遵循 `*.test.ts(x)` 并受既有 `.gitignore` 忽略，未强制纳入版本控制。本轮未执行生产构建、全量测试或真实后端联调；模板默认代理连接失败，禁用代理的补查也因本机 TLS 凭据不可用失败，均未取得当前响应。

### 折叠品牌入口与画布操作条对齐

圆角内缩验证（2026-12-14）：红点已从外框角点向左、向下各移动 3px。复用真实开发画布页面与隔离接口，在 Edge 的 1280／390／320px 视口、静止／悬停及正常／减少动态效果下共 12 组检查通过，相对 Logo 右上角的坐标偏移均为（-3px，+3px），测量误差小于 0.01px。已查看窄屏静止截图；截图和坐标记录位于忽略目录 artifacts/logo-corner-inset/。本次仅修改 ChatCompactEntry 的定位类和注释，沿用现有组件边界及悬停规则；未执行生产构建或真实后端联调。

此前红点外框角点对齐验证（2026-12-14，后续已改为向左下各内缩 3px）：复用现有隔离接口夹具加载真实开发画布页面，在 Edge 的 1280／390／320px 视口检查静止、悬停以及正常／减少动态效果共 12 组场景，红点圆心与 Logo 右上角的水平、垂直偏差均小于 0.01px，页面运行错误为空。检查发现并修复悬停时红点滞留原位造成的 2px 偏差；红点通过 margin-top 跟随图片，避免与原有 transform 脉冲缩放动画冲突。已查看窄屏悬停截图，坐标记录与截图位于忽略目录 artifacts/logo-alignment/。本次验证通过浏览器运行态启用发送状态，不发送真实聊天请求，不涉及节点数据协议；未运行生产构建或真实后端联调。

品牌 Logo 在支持精细指针悬停的设备上向上浮动 2px，并增加蓝紫色阴影；运行状态红点同步上浮 2px，圆心保持相对 Logo 右上角向左、向下各内缩 3px。图片与红点的移入／移出均使用 160ms 过渡，入口占位和右侧操作条保持固定。`prefers-reduced-motion: reduce` 下同时关闭图片与红点的悬停位移和过渡，保留红点原有的半尺寸定位偏移及图片阴影反馈；触屏不启用悬停位移。键盘聚焦继续显示原有焦点描边，点击与 Enter／空格展开对话的逻辑不变。悬停规则维护于 `aiChatEntry.less`。

`ChatDialogSurface.tsx` 的卡片容器仅在 `showDockedBubble` 时使用 `overflow-visible`，避免上浮的 Logo、阴影和键盘焦点描边被原有 `overflow-hidden` 裁剪；紧凑输入区和展开抽屉继续裁切内容。

裁剪修复验证：类型检查、生产构建及差异空白检查通过，构建仍有既有大分包提示。独立 Edge 使用生产预览和隔离接口，在 1280／390／320px 的真实画布页面检查父容器允许溢出、Logo 上浮 2px、上方溢出区域仍命中图标，以及原操作条和新增菜单交互，均通过；已查看窄屏悬停截图，产物位于忽略目录 `artifacts/toolbar-hover/`。未验证真实后端。

悬停验证：直接编译该 Less，并在独立 Edge 样式夹具中检查悬停上移 2px、阴影、移出复位，以及减少动态效果时无位移和过渡，均通过；差异空白检查通过。本次仅修改样式，未重复完整应用构建或真实后端验证。

`ChatCompactEntry.tsx` 与 `aiChatEntry.less` 将折叠入口内的品牌图片设为 40×40px、8px 圆角，比右侧 32px 高的“添加”按钮稍大，保持中心对齐，并保留轻阴影；入口容器宽 48px、高 46px，与右侧操作条同高，防止图片缩小后随内容变矮而下沉；容器左距 19px，图片居中后的可见左缘为 23px，底距至少 16px 并避让安全区。运行状态点以卡片顶部内缩 6px、右侧内缩 7px 为定位基准，再向右、向上各平移自身尺寸的一半，使 10px 圆点的中心相对 Logo 外框右上角向左、向下各内缩 3px，压在 8px 圆角上；圆点保持不拦截鼠标操作。480px 以下随上传／添加操作条一起上移至底距至少 96px。规则仅作用于含品牌图片的紧凑入口，展开抽屉与紧凑输入区不受影响；点击及键盘展开逻辑保持原样。本次只调整既有入口尺寸和状态点定位，没有新增独立界面职责，保留现有组件边界。

此前 32px 尺寸及容器对齐调整验证：TypeScript 检查与差异空白检查通过，实际 Tailwind 和两份入口／操作条 Less 编译通过。独立 Edge 布局检查在浏览器启动时因 `spawn EPERM` 被环境阻止，未完成桌面／窄屏实际几何与交互验收；未执行完整生产构建。本次只改入口展示，不涉及节点数据或接口适配。

40px 微调仅更新图片尺寸和红点偏移，沿用现有组件职责；已检查对应 Tailwind 工具类编译与差异空白，未重复浏览器验证或全量类型检查。

## 抽屉覆盖画布与操作区让位

标题与关闭按钮下移（2026-12-14）：根据视觉反馈，将最初的下移 12px 收窄为下移 4px。`ChatSessionHeader.tsx` 的顶部内边距从原始 8px 增至 12px，底部仍为 8px；`aiChatPanel.less` 仅将展开抽屉关闭按钮的 `top` 从原始 4px 增至 8px。20px 标题行与 28px 关闭按钮仍垂直居中。抽屉外框位置、横向间距、关闭交互和紧凑态不变；标题区按正常文档流增加高度，由消息区域让出空间。仅调整既有标题组件与局部样式，无新增界面职责，无需拆分组件。

本次验证：使用已安装 Less 编译器成功编译 `aiChatPanel.less`，核对输出的关闭按钮偏移及标题内边距类，`git diff --check` 通过。仅修改样式与注释，未运行单测、类型检查、生产构建或浏览器截图验收。

展开态 `ChatDialogSurface.tsx` 以悬浮面板显示，左侧留 16px，顶部保留 48px 以避让画布导航，最大宽度为 `calc(100vw - 32px)`，因此窄屏右侧仍至少留 16px。高度为 `calc(100dvh - 64px)`，[贴底收起消息](#会话内容的收起与展开动效)时底部仍留 16px。外框使用 20px 四角圆角、无描边和 `0 8px 32px rgba(15,23,42,0.12)` 投影。内容卡片继承圆角裁切，拖宽热区仍位于外侧，`ChatSessionHeader.tsx` 不显示标题底部分隔线。保留原有非模态 Sheet、Portal、关闭按钮和焦点处理。

`chatPanelLayout.ts` 的 `reservedWidthForExpanded` 在实际面板宽度上加上左侧 16px 留白，供画布操作条、空状态和新增菜单同步避让；拖宽继续按指针位移更新，无需更改保存的面板宽度值。此处只涉及浏览器布局，不改变节点或会话数据。

悬浮外观验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 和 `git diff --check` 通过。隔离 Edge 使用源码中的 Sheet／面板类、实际 `cn` 合并、内联定位、编译后的 Tailwind／Less 及预留宽度表达式，在 1280／390／320px 视口验证左 16px、顶 48px、底 16px、右至少 16px，四边描边均为 0、圆角 20px、投影生效；桌面工具条与面板间距为 10px。夹具首次未复用类合并、第二次受过渡中间位置影响，纠正后检查静态终态通过。未挂载完整应用，未实测拖宽、开关动画、业务接口或生产构建。

展开 AI 对话时，抽屉覆盖全宽画布，顶部透明导航下方仍为真实画布；不再通过主容器内边距把整张画布推开。底部上传／添加操作条、空画布快捷入口和新增菜单按现有 CSS 预留宽度独立避让，收起时恢复。拖宽实时跟随，减少动态效果偏好关闭布局过渡。实现及本轮独立浏览器布局检查结果见[画布布局说明](canvas.md#画布外观维护)。本次不修改节点数据或会话状态，父组件仅更新布局注释，无需拆分新的业务组件。

此前推动画布版本的验证：TypeScript 全量检查与 git diff --check 通过，全局 Less 编译通过，Edge 启动被环境权限阻止。当前覆盖布局已通过两份 Less 编译及独立 Edge 几何检查；未重新执行类型检查或完整应用交互验收，不涉及节点结构或接口适配。

### 同名引用的展示与发送边界（2026-11-26）

首页和 AI 抽屉在发送前通过[素材计划](../../src/page/canvaspage/chat/chatReferencePreparation.ts)将草稿的 `sourceKey` 解析为节点 ID。已指定的来源找不到映射、正式 ID 缺失、引用不在素材计划中或类型冲突时终止发送。清单落图前先验证整批生效项的 `media_inputs[].id`，避免只写入部分节点。

[用户消息](../../src/page/canvaspage/chat/chatUserMaterials.ts)通过节点快照的 `id`、本地附件的 `nodeId` 和引用的 `id` 关联。三者均要求非空白字符串，无默认值。相同名称、URL 或资产 ID 不会合并不同节点。只有引用且 ID 有效时可仅显示名称。缺 ID 时该条消息保留正文并提示错误，不影响其他消息。

首页、AI 抽屉和节点共用 `nameChatMaterials`。按完整 `name` 精确判重，不截取、不去扩展名、不 trim、不转换大小写；按完整候选列表的同名组顺序从 1 编号。示例 `图片.png、图片、图片.png` 对应 `图片.png1、图片、图片.png2`。搜索过滤、先选择第二项、同一素材重复 @ 均不改变序号；唯一名称不编号。与业务原名冲突时沿用中文括号消歧，避免生成相同引用名。

`ChatMaterial.originalName?: string` 为浏览器候选的原名，`name: string` 为正文引用名。引用区及 @ 列表保留原名，编号只用于输入标签和请求中已绑定的名称。`buildMuseRefs` 按最终 prompt 的 UTF-16 范围校验，包含 @、不含插入空格；同一 ID 的多处引用合并为二维 range。未 @ 的引用保留原名且无 range。museAssets、上传回执、节点 name、素材 ID 与结果数据不改；发送快照和重试沿用冻结载荷。

`listChatMaterials` 与素材条统一图片来源：图片、Entity 优先 thumbnailUrl，缺省时使用已有原图 url；视频只使用封面，音频保持图标。候选菜单与输入标签共用这份派生数据，预览地址不进入引用身份或请求正文。

首页及抽屉未发送草稿仍按既有运行态生命周期处理。已发送消息按 `museRefs.id` 关联附件，按 `name` 与 `range` 核对正文，待处理请求按既有 pending payload 恢复。

## 节点提示词改用名称引用

首页、会话和节点编辑器共用 `buildMuseRefs`。节点先把 `sourceKey` 转为真实节点 ID，按最终 `@完整名称及同名编号` 计算全部 UTF-16 区间。同一节点多次 @ 时只写一条 `inputs.media_inputs`，`range` 与会话一样为二维数组，复制和生成保留所有位置。文本生成草稿不覆盖手写正文。

保存绑定支持 `@图片1生成视频`，不要求标签后有空格；重复引用保持同一来源。删除节点或断线在同一次 Store 更新中解除该来源所有正文引用并清理槽位；其他绑定的范围随文字变化同步。协议、旧草稿边界及验证依据见[节点持久化引用](canvas.md#节点提示词改用名称引用)和[发送同步](runner.md#显式引用发送同步)。

自动编号与重命名复用 `chatEditorDocument.ts` 的 `syncChatEditorDocument`：原位更新引用属性，仅替换必要正文差异，事务不写历史、不触发用户编辑回调，避免撤销只撤回一次编号或重做记录丢失。首页／抽屉仍使用 runtime 的身份与全部范围，发送的 `museRefs.range` 保持二维数组；画布保留 `media_inputs[].id`，会话 HTTP 使用 `muse_refs[].ids`。删除来源后的引用降为普通文字，旧的无身份文本不按名称猜测恢复。

本次复用现有编辑器、菜单和回调链。大组件只传递既有引用数据，没有新增可独立命名的 JSX 区域；纯转换保留在 `nodePromptReferences.ts`，未创建包装组件。验证结果见[专项验证](../engineering/development.md#节点--缩略图专项验证)。


### 画布本地只读开关

画布只读时，`useChatSend` 禁用发送按钮，并在发送入口及素材准备与保存完成后重新检查 `viewOnly`，阻止新发送和显式重试；已发出的会话继续接收结果。草稿及聊天历史保留。

Skill 标签右侧 × 在支持悬停的设备上默认收起，悬停标签时用 150ms 展开淡入，移开后收起；键盘聚焦时展开，无悬停设备常显，减少动态效果时直接切换。名称提示浮层仍不启用，移除与禁用逻辑不变，具体约束见 [Skill 标签说明](skills.md)。

## 输入区长 Skill 的宽度约束

`ChatComposer` 的 Skill 与正文容器使用 `grid min-w-0 grid-cols-1`，其中单列为 `minmax(0, 1fr)`，避免默认自动列被长 Skill 名称撑宽。标签自身的 `max-w-full` 以该内容列为边界，使名称单行省略并保留两侧图标；详情与验证见 [Skill 标签宽度约束](skills.md)。首页与画布展开态共用此组件，仅调整已有内容区布局，不新增状态或独立界面职责，保留组件边界、编辑器挂载与交互时序。

## 输入禁用态

正文沿用现有 composerLocked 判定，不改变锁定时机。ChatReferenceEditor 禁用时保留正文和引用，将 contenteditable 设为 false、tabindex 设为 -1，并声明 aria-disabled；撤销已有焦点、关闭 @ 和 Skill 候选，拦截鼠标和程序聚焦及输入快捷键。外部 focusRef 在禁用时不触发聚焦。文字使用 muted-foreground，ChatComposer 不挂载 focus-within 光圈；紧凑态和备用 textarea 使用原生 disabled 并置灰。解锁后恢复编辑与 Tab 顺序，不主动抢焦点。工具栏停止生成仍按自身条件工作。

验证：TypeScript 检查通过；ChatComposer 与 ChatComposerToolbar 的 10 项定向测试通过；scripts/chat-input-disabled.browser.test.ts 在隔离 Edge 中通过，实际覆盖已有焦点撤销、鼠标／Tab／直接 focus 和 focusRef 禁止聚焦、灰色文字、工具栏聚焦不增加输入光圈、正文保留及解锁继续输入。浏览器首次冷启动超时，修正测试断言后单独重跑通过；测试文件按仓库规则被 Git 忽略，未强制纳入版本控制。未做真实后端联调。本次仅修改已有输入职责及样式，无新增业务区域，保留现有组件边界。

## 无调用工具清理

首轮清理删除无导入方的 `ChatMessageParts.tsx`（消息 ID 匹配工具）、`toolCallReaders.ts` 和 `chatCanvasReferences.ts`。现有消息展示继续由 `ChatBubble.tsx`、`MuseToolPartCard.tsx` 负责，素材引用继续使用现有引用准备链路。旧轨迹与问答子项样式移除范围见[样式说明](../less-styles.md#首轮无引用样式清理)，当前问答卡及助手气泡保留。

## 自动时长展示（2026-11-27）

首页、AI 对话与节点输入框共用参数组件：有效时长为数字 `-1` 或字符串 `"-1"` 时，整个时长区域及摘要、title、aria-label 中的时长均隐藏，接口提交仍保留原值，不触发参数变更。fixed 优先级、参数路径与验证边界见[模型参数统一规则](models.md#自动时长统一展示2026-11-27)。

2026-11-30 Entity 展示复核：双图预览恢复加载／失败提示；素材条、消息历史、@ 标签和上游卡统一传递按主图→衍生图→音频读取的公共分类，仅用于浏览器排版，不写入节点或请求。画布来源删除时同步撤下双图数据，保留失效引用身份。修复范围与验证见[Entity 迁移行为复核](canvas-entity-results.md#迁移行为复核2026-11-30)。


## done 后直接发送 Chat（2026-11-30）

正常事件流收到 `done` 时释放会话区，下一次主动发送直接调用 Chat；不校验上一条消息是否需要确认，不查询其受理结果作为发送前提，也不先调用 abort。`finished`、`awaiting_user`、`aborted`、`error` 四种 reason 使用统一解锁路径。没有 initial 的 done 同样释放当前发送锁；普通连接关闭或网络错误不伪造 done。2026-12-18 显式停止另按[取消回执](chat-cancellation.md)执行：abort 业务成功立即解锁，不等待 done；点击后的关闭也不进入普通断线恢复。

本节覆盖历史记录中“awaiting_user 仍锁输入”“acceptedRunId 阻止普通发送”“画布原请求重试”的旧约束。页面不显示“上一条消息是否受理尚不明确”等确认提示，不提供“同步状态”“重试原请求”按钮；画布 Hook 的 retrySubmission、persistSubmission 及专用重试分支已移除。首页独立提交链路不在本次调整范围。

| 场景 | 当前行为 |
| --- | --- |
| 收到任意 done | 结束 live 连接状态，解除输入和发送运行锁；非空、只读、上传、模型及当前操作互斥仍按现有规则 |
| awaiting_user | 可在卡内回答或从主输入框发新 Chat，两种操作共用提交锁 |
| 发出新 Chat、HTTP 200 尚未 initial | 新消息入列时原问询即切换到[只读摘要](#继续发送或取消后的问询记录)，保留旧 activeRun，暂禁重复发送 |
| 匹配 requestId 的 initial | 替换为新 runId，原问询继续只读，不伪造业务终态 |
| 受理前明确拒绝 | 保留本次失败气泡，不回填输入框。旧问询仍待答且有权限时恢复交互 |
| 旧 pending、acceptedRunId 或损坏记录存在 | 不作为新消息发送门禁；用户主动发送时持锁替换提交快照，不自动重放旧请求 |
| 刷新 | 查询历史恢复当前 activeRun；pendingAsk 恢复卡片并开放输入，不自动 POST，也不增加受理确认按钮 |

恢复记录结构不新增字段：`activeRun` 与 `pendingSubmission` 可在等待新 initial 时共存。`acceptedRunId?: string` 仍是非空字符串、无默认值的浏览器字段，用于本轮受理落图记录，不进入接口。`writePendingChatSubmission` 新增内部参数 `replacePrevious: boolean = false`，只有画布主动新 Chat 在持有 submit-lock 时传 true，替换旧 pending、保留有效旧 activeRun；首页调用保持默认规则。原 payload／referenceNodes 仍仅服务当前请求，显式发新 Chat 时读取当前输入并使用新 UUID，不再重用上一条冻结载荷。

迟到隔离：SSE 检查当前作用域和请求身份，settled 后不消费任何旧事件；detach 幂等，注销控制柄时核对对象身份，旧连接不能解锁新运行。历史响应应用前核对记录指纹并取得提交锁，竞争失败时等当前操作结束后重新查询；跨窗口无运行身份的通知只核对状态，不直接拆流。卡片 resume 与 Chat 共用提交锁，旧卡点击未发请求时不能触发恢复并拆掉新连接。

修改入口：`museCanvasRun.ts`、`useChatSend.ts`、`chatRunRecovery.ts`、`useChatRunRecovery.ts`、`useChatAskSubmission.ts`、`useAiChatDialogController.ts`、`AiChatDialog.tsx`、`MuseToolPartCard.tsx`。已检查大型组件的拆分机会：仅调整现有发送条件和卡片上下文，没有新增可独立命名的界面区域，保留原组件边界与 DOM。

验证包含四种 done 后真实发起下一条 Chat、无 initial 的 done、失败与刷新不形成旧提交门禁、受理前后旧卡状态、resume／Chat 互斥、迟到 SSE／detach／历史／窗口通知，以及现有素材发送与落图。实际命令、结果和浏览器范围见[开发与维护](../engineering/development.md#done-直接发送验证2026-11-30)。本次不改变节点字段或素材适配；当前 node-templates GET 返回 HTTP 000，使用既有样例，未核对在线模板或真实后端。


### done 与迟到回执复查补修（2026-11-30）

复查新增覆盖后发现：卡片 resume/events 没有新 requestId，之前的 SSE 身份判断会把已有 pending 当作另一条新请求，导致接续 done 被丢弃。现改为捕获订阅开始时的提交身份；原有 pending 或 acceptedRunId 不阻止接续收尾，订阅之后出现的新提交才使旧流失效。跨窗口 activeRun 已替换时，旧接续流也不能写消息或解锁新轮。发送入口仍不校验上一条消息是否需要确认。

停止回执绑定点击时的控制柄和原轮身份。新连接建立后，旧 abort 的成功／失败不能拆新连接、修改新轮输入锁或写入旧错误。新 Chat 等 initial 时，即使仍保留旧卡 activeRun，取消意图只记录当前 pending.requestId 并立即断开原请求，没有真实 runId 时由原连接确认本地请求取消成功，不借用旧运行；已知接续连接优先使用其真实 runId。`requestChatCancellation` 的可选内部参数 `observedRunId?: string` 无默认值，只用于选择目标；本次新增的浏览器取消回执及 Job 归属字段独立定义在[取消说明](chat-cancellation.md)，不进入后端请求或节点协议。

补修入口为 `museCanvasRun.ts`、`useAiChatDialogController.ts`、`chatCancellation.ts`；新增停止事务用例及接续 done 的 reason × 旧记录矩阵。验证结果见[开发与维护](../engineering/development.md#done-直接发送验证2026-11-30)。没有新增界面、确认门禁或同步／重试按钮。


## 输入工具栏发送按钮布局（2026-12-14）

`ChatComposerToolbar.tsx` 的外层和左侧控件区均不换行，右侧发送／停止区域保持 `shrink-0`；左侧使用 `min-w-0 flex-1` 消费剩余宽度，控件间距为 8px。`useChatToolbarOverflow.ts` 独立负责布局观察：ResizeObserver 监听剩余宽度，MutationObserver 监听按钮文字和子节点变化，字体加载完成后也重新测量。每轮先还原完整按钮，再依次将参数、模型、其他仍放不下的按钮收为 32px 图标态，直到没有溢出；其他按钮之间继续按自然宽度从大到小收起。变宽时先恢复模型名称，再恢复参数摘要，不以按钮占宽决定这两项的优先级。不隐藏按钮本身，不使用第二行或横向滚动条。

`chatComposerToolbar.less` 仅隐藏图标态按钮的直属文字容器和附属箭头，首个图标、title、aria-label、焦点及原有事件继续保留。按钮仅对颜色做过渡，避免宽度动画干扰即时测量。`data-toolbar-compact` 是临时 DOM 展示属性，不进入 React 业务状态、接口或持久化数据；观察器不监听自身写入的属性，并在卸载时清理。聊天入口的模型和参数按钮已移除共用的 680px 容器断点，分别以 `data-toolbar-collapse="model"`／`"parameters"` 标识收起顺序；这也是仅用于 DOM 的展示属性。节点入口不输出该属性，保留原有尺寸及文字。首页模式按钮原有容器断点保留，其余文字由实际宽度检测处理。首页 Skill／Entity 触发器补充独立文字容器和可访问名称，不改动菜单或主体图片展示。

复用现有工具栏及菜单职责，仅将关联的布局观察副作用抽成 Hook，不新增全局状态。

此前允许左侧换行的验证（当前已改为按需图标态）：隔离浏览器使用实际工具栏和模拟模型，在 688px 宽聊天容器、左右各 28px 留白下复现修复前发送按钮比首行低 40px；修复后全部按钮纵向中心一致。在 864／390／320px 视口下发送区域均保留在右侧、页面无横向溢出，额外加入一个模拟入口时也只在左侧换行；已检查桌面截图。`ChatComposerToolbar.test.tsx` 8 项通过，差异空白检查通过。该检查不是完整首页／画布页面或真实后端联调；未运行类型检查和生产构建，不涉及节点数据。

当前定向验证入口：`node node_modules/vitest/vitest.mjs run scripts/chat-toolbar-overflow.browser.test.ts src/page/canvaspage/chat/ChatComposerToolbar.test.tsx src/page/canvaspage/panels/CanvasSkillMenu.skills.test.tsx`。浏览器用例自行启动随机端口 Vite 与独立 Edge，挂载实际画布／首页工具栏，模拟模型目录并隔离外部网络；覆盖缩窄时参数先收起、模型后收起，变宽时模型先恢复、参数后恢复，以及同排、边界和间距、图标态名称与提示、超长模型名称变化和恢复。截图输出到 `artifacts/chat-toolbar-overflow/`，不调用真实生成或打开 Entity 内容列表。测试文件遵循仓库规则被 Git 忽略。

本次单行适配验证：类型检查通过；现有工具栏和 Skill 菜单 11 项测试通过；独立 Edge 布局用例 1 项通过，覆盖画布／首页各自从 1000px 缩窄到 320px 后再恢复、文字变化触发布局重算、超长模型名图标化、无横向溢出与按钮重叠。已检查两处 320px 截图。首次浏览器用例因误用 Vitest 的断言 API 而超时，改用 Playwright 断言并隔离 Vite 缓存后通过；jsdom 单测提供布局观察器桩，真实布局不由桩推断。未运行生产构建或完整页面／真实接口联调，不修改节点结构。

分阶段收起验证：类型检查通过；`ChatComposerToolbar.test.tsx`、`ChatComposerParameters.test.tsx` 和浏览器用例共 27 项通过。真实 Edge 在画布及首页两处，从 1000px 连续分档缩至 320px，再逐档恢复；600px 验证参数为图标、模型名称可见，480px 及以下验证两者均为图标，恢复时经过相同中间状态。已检查参数先收起截图，超长模型名和既有参数行为回归通过。仅调整已有菜单展示和布局优先级，无新增独立界面职责或状态，不拆分组件；未运行生产构建或真实接口联调，不修改节点数据。
