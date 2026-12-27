# 节点按钮注册与独立实现

## 角度与灯光滑块

[ImageViewEditor](../../src/page/canvaspage/nodes/taskNode/ImageViewEditor.tsx) 中的 `ViewParameterSlider` 统一显示参数名、当前值和单值滑块。角度以整数度显示，摄像机环绕和灯光水平环绕均为 0 至 360 度，摄像机垂直范围为 −45 至 45 度，灯光高度为 −45 至 60 度。距离为 0.7 至 3.8，步长 0.05，显示两位小数。强度为 0 至 100%，除距离外步长均为 1。

调整数值会启用对应控制，灯光只更新当前主光或辅光。预设、预览拖动、应用目标与提交仍由原编辑器管理。节点结构核对范围见[画布说明](canvas.md#曲线与折线的共用显示)。

## 姿势绘制和提示词候选

[PoseEditor.tsx](../../src/page/canvaspage/nodes/taskNode/PoseEditor.tsx) 负责打开弹窗、同步输入和分发保存操作。左侧 `PoseSourcePreview` 复用原图预览，只有深度模式挂载蒙版。两个绘制 Hook 随编辑器宿主挂载，按原画布边界取鼠标坐标，松开和移出都结束本次操作。

[usePoseCanvas 和 useDepthMask](../../src/page/canvaspage/nodes/taskNode/usePoseCanvases.ts) 分开管理关节点和蒙版。姿势模式在打开、切回或关节点变化后调度绘制，画布尚未挂载时最多等待 60 帧。深度模式单独等待蒙版挂载，连续笔迹使用同步标记。切换模式或关闭弹窗时各自取消等待中的帧。绘制和清除只更新本地预览，上传、生成和尺寸导出仍走原有入口。

打开时在首次显示前同步提示词、尺寸和蒙版状态，节点参数更新时复用同一重置函数。切回深度模式保留已有草稿，空草稿沿用节点提示词。自定义宽高共用 `ResizeDimensionInput`，仍向零取整并限制在 64 到 4096 像素，清空时回到 64。绘制调度和尺寸回显由 `PoseEditor.test.tsx` 验证。

[PromptSection.tsx](../../src/page/canvaspage/nodes/taskNode/components/PromptSection.tsx) 当前由共用编辑器处理光标与素材候选，不再为旧文本域维护选区和候选索引。详见[节点提示词与共用正文编辑器](#节点提示词与共用正文编辑器)。

## 图片原地编辑的参考图

[图片编辑保存](../../src/page/canvaspage/nodes/function/image-edit.ts) 在选定模型后读取画布，按同一份节点和连线收集一次上游素材。原地编辑将底图放在前面，去重后最多保留 8 张。局部编辑有引导图时，前 7 个位置留给其他图片，引导图放在最后。

与[远程图片任务](runner.md#带编辑引用的图片和视频任务)共用素材匹配和参考板标签规则。没有生成参考板时直接复用原有绑定及别名映射。上传成功后只提交参考板地址，`referenceSheet.entries` 沿用源图顺序，将标签写入 `id`，按原条件保留 `assetId` 和 `note`。上传失败仍提示错误、结束编辑，保留原节点。尺寸调整使用已有完整节点，仅新建生成任务时才记录新增前的节点 ID 集合。

## 空节点 Try 的显示条件

`CanvasTryActions.tsx` 不再按 React Flow 运行态 `data.source` 隐藏 Try。手动创建或 AI 对话落图的 `generate` 空节点与 `upload`、`archives` 来源一样，先检查当前结果，再按服务端 `node_types[].slots.try` 的上游规则匹配动作；只有命中且动作存在节点级定义时，才显示“试试：”和按钮。未登记本地执行模块的动作仍显示为禁用状态。生成来源不改节点身份、来源字段或持久化格式。

空态以当前所选结果为准：文本读取 `selectedCanvasResult(data).text` 的非空正文；图片、视频、音频沿用 `hasCanvasNodeResult` 判断当前所选结果的非空 `http_url`。生成提示词、模型参数和上游素材不代表本节点已有结果；其他历史结果不替代当前选择。已有结果、只读、配置未就绪、规则无匹配、生成失败时，继续按现有条件隐藏 Try；文本编辑／生成面板打开及点击可执行按钮后的本次挂载隐藏也保持原样。`EmptyNodeContent` 根据实际 Try DOM 切换图标布局，选中空节点仍可使用下方操作区。

用户提供的 `/imagestudio/imgapi/v1/canvas/config` 响应 `version: f1f716387703` 中，`text` 和 `video` 有 `upstream: none` 的 Try 槽位，`image` 和 `entity` 的 `slots.try` 为空；仅删除来源判断不会使后两类显示 Try。配置里的 `actions[]` 定义不能代替节点类型槽位。此次只改浏览器显隐，按 `src/api/canvasConfig.ts` 与[节点结构核对依据](canvas-config.md#画布节点结构核对依据)核对 `source` 的职责，已有 `src/page/canvaspage/fixtures/node-templates.http.json` 样例中四类 task 节点均为 `source: generate`，不调整 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 或结果适配。2026-12-21 请求当前节点模板接口时，本机代理连接被拒绝，未取得最新响应，不能据此声称已核对在线模板。

验证：`CanvasTryActions.test.tsx` 与 `VideoGenerationMode.test.tsx` 两文件共 19 项通过，分别覆盖 `source: generate` 的空文本 Try、所选结果显隐、空视频 Try 点击后的模型与模式写入。两份测试文件受仓库 `.gitignore` 的 `*.test.tsx` 规则忽略。`git diff --check` 通过；完整 TypeScript 检查在未修改的聊天和 `flowConfirmation` 测试文件上出现缺失模块与回调类型错误，本次修改文件无诊断。未执行真实服务或浏览器页面验收。

## 节点正文展开与收起

文本、图片、视频和音频节点共用 [TaskNodeBottomPanel](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeBottomPanel.tsx)。右上角的 28×28px 按钮由 [ExpandableNodePanel](../../src/page/canvaspage/nodes/taskNode/components/ExpandableNodePanel.tsx) 管理。点击展开时，组件读取提示词输入框的实际高度，增加 160px 并只应用到输入框。收起后恢复随正文自适应的高度，默认上限为 192px。

操作区由参考区、输入框和底部控件自然撑高，外层隐藏溢出，不显示滚动条。展开时顶部、宽度和参考区位置保持不变，参数与发送按钮随输入框下移。平移画布或调整窗口高度不会重新计算展开高度。靠近视口底部时，可平移画布查看下方控件。

[节点局部样式](../../src/page/canvaspage/nodes/taskNode/components/expandableNodePanel.less)隐藏提示词滚动条，长正文仍可在输入框内滚动。打开 `@` 候选或显示提示词建议时允许浮层越过面板边界。首页与聊天编辑器不受影响。鼠标点击展开按钮保留正文焦点，键盘可用 Enter 或空格切换。切换不重建编辑器、不提交或清空草稿。关闭操作区或切换节点后恢复默认高度。

本次模板 GET 返回 HTTP 401，未取得当前登录态响应。已按[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 与仓库样例 `src/page/canvaspage/fixtures/node-templates.http.json` 核对四类任务的类型、来源、分组、位置、尺寸、状态、连接、输入和结果。展开高度只存在于当前组件，不写入节点 `size`、生成请求或保存数据。

隔离 Vite／Edge 验证四类节点的输入框和面板等量增高 160px，收起后复原。覆盖窗口高度变化、画布平移、长文滚动、鼠标与键盘切换、草稿及焦点保留、390px 窄屏与 `@` 菜单。操作区、节点提示词编辑器和媒体工具条的 3 个定向测试文件共 45 项通过。未调用真实生成或保存服务。

六类节点的顶部操作条与多选时的“打组”操作条统一使用深色无边框外框、双层投影、白字和白色图标。悬停／展开时叠加 10% 白色，按下时为 16%。底部输入区、Portal 弹层和待建组预览框保持原样，尺寸与作用范围见[节点顶部操作条外观](node-toolbar-schema.md#节点顶部操作条外观)。

## 提示词弹窗外观（2026-12-18）

当前操作条、提示词面板及复制按钮默认背景统一为用户指定的 `#1F2230`，已通过隔离浏览器色值和交互检查，见[当前配色核对](node-toolbar-schema.md#运行态绑定)。媒体预览弹窗同步收窄并去除外框描边，见[媒体预览布局](assets.md#媒体预览布局)。

标题与正文字体依据[参考原型](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)的 `PromptInfoPop` 样式：浏览器读取 `.sel-ent-head` 为 `font-size:11.5px; color:rgba(255,255,255,0.62)`，`.sel-ent-body` 为 `font-size:12.5px`、继承纯白色。本项目仅同步这两处字号及颜色，标题原有 16px 行高、字重、正文行高、背景、尺寸、间距、投影、复制图标及交互不变。当前标题颜色以此处为准，下方整体黑底白字记录为此前验证。

字体同步验证：隔离 Edge 测得标题 11.5px、正文 12.5px；标题计算色经浏览器 Canvas 转换为 RGBA `[255,255,255,158]`（62% 白色），正文为纯白。显式保留标题 16px、正文 20px 行高，避免字号调整连带缩小行距。6px 外框间距、三个按钮无悬停名称、复制原文、Escape／焦点恢复、长文滚动和 390px 窄屏检查通过，无页面异常。截图为 `artifacts/node-prompt-typography/default.png`；本轮仅字体样式调整，未重复单测或完整构建。

顶部 `preview`（放大／预览）、`download` 和 `prompt_info` 三个按钮在纯图标模式下不再显示悬停名称 Tooltip，仍保留 `aria-label`、悬停底色和原点击功能。预览／下载的业务禁用原因仍可查看，其他按钮及带文案模式不变。实现位于 `GraphActionToolbar.tsx` 和 `nodes/function/prompt-info.tsx`，没有新增独立界面职责。

名称提示验证：隔离 Edge 逐个悬停三个真实图标按钮，确认无名称 Tooltip、无原生 `title`，深灰悬停底色保留；预览／下载回调、提示词打开和复制、Escape 返回焦点及窄屏显示通过。现有 `mediaToolbar.test.tsx` 34 项全部通过；没有发起真实预览资源请求或下载业务素材。

`nodes/function/prompt-info.tsx` 的 `NodePromptInfo` 共用于节点提示词和 Entity 主体描述。弹窗以 `.canvas-node-top-toolbar` 外框为锚点，`sideOffset=6`，底部优先、靠右对齐；空间不足时沿用原有自动避让。独立使用时以触发按钮为锚点。整个面板使用 `#1F2230` 黑底，标题为 62% 透明度白色，正文和复制图标为纯白色；移除边框和 ring，投影为 `0 12px 28px rgba(34,39,60,0.16)`，原宽度、圆角与正文滚动上限不变。复制按钮移至正文下方右侧，使用 `#1F2230` 黑底、白色图标，hover 为 `#333` 深灰底。

复制仍写入未经修剪的原文，保留空内容提示、成功／失败反馈、禁用态、Escape 关闭和画布事件隔离。本次仅调整既有弹窗定位与布局，没有新增独立业务区域或节点数据字段，无需拆分组件或更改节点协议。

整体黑底白字补充验证：隔离 Edge 实测面板背景为 `rgb(23,23,23)`，标题、正文及复制按钮为白色，6px 间距、复制、Escape 与焦点恢复、长文滚动及 390px 窄屏检查通过；最新截图为 `artifacts/node-prompt-popup-dark/default.png`。此轮仅颜色调整，未重复运行上一轮已通过的 34 项单测或完整构建。

验证：隔离 Edge 挂载真实操作条和弹窗，实测常规及 390px 窄屏下外框间距为 6px，确认无边框、有投影、右下角复制按钮黑底白色图标、复制保留首尾空白（Windows 剪贴板换行为 CRLF）、Escape 关闭及焦点返回、主体描述标题和长文内部滚动正常，无页面异常。截图见 `artifacts/node-prompt-popup/default.png`。现有 `mediaToolbar.test.tsx` 34 项全部通过，覆盖空内容、复制失败反馈及画布事件隔离；本次未运行完整构建或真实业务接口。

节点 Skill 小弹窗超出内容按外层圆角隐藏，列表在内层滚动，骨架屏和滚动条不会突破圆角；尺寸、投影及分页／选择行为保持原样，见[小弹窗外观](skills.md#节点-skill-小弹窗外观2026-12-17)。

节点提示词中的 Skill 胶囊后可紧接 `/` 打开原小菜单，不再受名称末尾英文或数字影响；取消保留正文，选中沿用唯一 Skill 与范围替换，见[胶囊边界查询](skills.md#紧贴-skill-胶囊的斜杠查询2026-12-17)。

节点 Skill 小弹窗统一为 288px 宽、目标 260px 高、12px 圆角，去掉边框和描边，使用参考原型的柔和投影；空间不足时仍按原规则避让。适用提示词、普通文本域及富文本节点，详情见[节点 Skill 小弹窗外观](skills.md#节点-skill-小弹窗外观2026-12-17)。菜单内容、紫色高亮和选择／取消行为不变。

节点三种输入框选中 Skill 均只替换本次 `/关键词`，取消保留正文。本轮修复普通文本域在原位置再次输入相同查询时被旧选区记录拦截的问题，保留跟随式小菜单、节点提示词及富文本实现；源码职责、验证与接口核对限制见[节点斜杠确认与取消](skills.md#节点斜杠确认与取消2026-12-17)。

节点 Skill 小菜单的 hover、按下和键盘选中统一为截图中的浅紫背景与紫色名称，禁用项和描述保持原配色；具体色值和验证见[Skill 候选说明](skills.md#skill-候选简化提示2026-12-17)。

节点 `/` 候选不再在描述下方逐条显示“当前模式或画布不可用”，分组标题、灰项禁用、键盘导航及选择逻辑保留。节点输入框复用的 Skill 胶囊完整展示名称，空间不足时换行并撑开原子行盒；共享实现与本轮验证见[Skill 候选简化提示](skills.md#skill-候选简化提示2026-12-17)和[Skill 胶囊](skills.md#输入框-skill-胶囊2026-12-17)。素材标签、节点协议及生成流程不变。

## 引用区素材背景统一

`UpstreamReferenceCard.tsx` 的普通图片、视频、文本及音频参考卡背景统一为 Entity 卡片的 `#F7F5FF`；仅修改现有背景类，不改变尺寸、边框、序号、缩略图、审核或断线行为，无新增界面职责，不拆分组件。会话输入引用区通过 `ChatReferenceChip` 同步，见[引用区素材背景统一](chat.md#引用区素材背景统一)。下文“普通素材不调整”为此前记录。

节点数据读取与保存未改；已对照 `src/api/canvasConfig.ts` 及现有 `fixtures/node-templates.http.json`，本轮本机模板接口请求返回 HTTP 000，未取得当前响应，不能声称已与最新节点协议核对。

## Entity 引用卡片统一（2026-12-18）

`taskNode/components/UpstreamReferenceCard.tsx` 的 Entity 分支与首页、AI 会话及历史消息引用区统一：背景 `#F7F5FF`，边框 `#E9E3FA`，缩略图占位底 `#EEE9FC`。卡片仍高 38px，缩略图改为 36px，并去掉左侧 2px 内边距，使图片贴合 1px 边框内缘，不留上下空白。编号、审核标记及名称详情、断线按钮、禁用规则不变；审核失败仍优先显示红框。普通图片、视频、音频和文本参考卡不调整。

本轮仅修改既有组件展示类及注释，无新增 JSX 职责或状态，无需拆分组件；节点读取、字段、接口和保存逻辑未变。核对依据沿用 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 与[配置接口说明](canvas-config.md)，当前模板请求返回 HTTP 000，未取得在线响应，不声称已核对最新接口。隔离浏览器已验证配色、38px 卡片和 36px 缩略图贴边、序号、断线回调及禁用状态；全引用区验证见[Entity 卡片说明](chat.md#待发送-entity-卡片淡紫配色2026-12-18)。下文旧记录中的 32px 缩略图以本节为准。

## 引用区关闭悬停展示（2026-12-17）

`UpstreamReferenceCard` 的所有类型卡片，以及共用 `ReferenceToken` 渲染的节点提示词 `@` 标签，均不再挂载 `ChatReferencePreview`、名称 Tooltip 或浏览器原生名称 `title`。图片、视频、音频、文本和 Entity 的内容及名称浮层均关闭；缩略图、视频播放标识、序号、底色、审核状态提示、点击 Entity 名称查看审核详情和右上角断线按钮保持原样。标签删除及撤销只影响正文，卡片断线仍使用原 edge ID；不改变素材地址、入线、上传、节点数据或生成流程。

历史消息上方素材及正文引用也关闭内容与名称浮层。共用组件实现、当前模板不可达的限制和实际验证记录见[引用区域关闭悬停展示](chat.md#引用区域关闭悬停展示2026-12-17)。本次只简化已有卡片／标签的展示内容，没有新增独立界面职责，无需额外拆分组件。下文此前预览实现及验收记录保留为历史依据，当前展示以本节为准。

节点模式弹窗已同步参考图的字号、间距、圆角高亮及语义图标，模式顺序和禁用逻辑不变，见[节点生成模式菜单排版与图标](models.md#节点生成模式菜单排版与图标2026-12-16)。

## 参考入口与缩略图行间距（2026-12-16）

`taskNode/components/UpstreamReferenceStrip.tsx` 外层纵向间距由 `gap-1.5`（6px）调整为 `gap-3`（12px），增大“参考／Entity”入口行与下方素材缩略图行之间的留白。按钮之间、缩略图之间的间距及卡片内部布局均保持原样；无素材时不渲染缩略图行，不产生额外行间距。仅修改该共用组件的展示类和职责注释，没有新增职责、状态或节点数据变更，无需拆分组件。

验证：核对源码差异仅涉及外层 gap 与注释，`git diff --check` 通过；未运行浏览器视觉验收或业务测试。

## 节点工具栏圆角与发送图标（2026-12-16）

`CanvasNodeModelControls.tsx` 为直接子按钮统一设置 `rounded-full`，模型、生成模式和参数入口的悬停背景均呈胶囊圆角；原背景颜色、字号、间距和弹层样式不变。该规则仅作用于节点工具栏按钮，不影响 Portal 内的菜单项。

`taskNode/components/ControlChips.tsx` 的空闲发送图标改为 AI 会话 `AiChatDialog.tsx` 同款 `IconArrowUp`，显式设置 18px 尺寸。原按钮尺寸、渐变、禁用提示、审核状态、提交及运行中加载图标、点击回调均保留。本次仅修改既有展示类和图标，不涉及节点数据、接口或新增界面职责，两个组件无需拆分。

验证：核对三个入口实际由按钮渲染，圆角规则限定直接子按钮；核对发送图标与 AI 会话一致，原状态条件和事件保持不变。`node node_modules/typescript/bin/tsc --noEmit` 与 `git diff --check` 均通过；未执行浏览器视觉验收或真实生成请求。

## 节点输入占位文字颜色（2026-12-16）

节点提示词输入区的占位文案统一为 13px、300 细字重（`font-light`）、`#9AA3B2`。字号和颜色分别对应参考站 `.composer-placeholder-text` 与 `--text-3`；根据常规字重仍显偏厚的反馈，将节点占位字重由 400 调为 300。`src/page/components/reference-editor/ReferenceEditor.tsx` 仅在 `surface="node"` 分支设置这些样式；已输入正文的样式、原 24px 行高、布局、空值判断和交互保持原样，首页与 AI 对话继续使用原占位样式。

此次只替换共用编辑器内已有节点分支的占位字号、字重与颜色类，没有新增状态或独立界面职责，不额外拆分组件，不涉及节点数据或接口字段。验证：在隔离浏览器挂载实际 `ReferenceEditor` 与 `useReferenceEditor`，修改前计算字重确为 400，没有文字描边或阴影；修改后为 300、13px、`rgb(154, 163, 178)`，输入正文后占位消失、清空后恢复。`git diff --check` 通过；未验证用户当前打开页面的渲染，未另跑类型检查或完整业务测试。

## 节点提示词与共用正文编辑器

`PromptSection` 挂载 `NodePromptReferenceEditor`，由 `useNodePromptDraft` 同步正文和绑定。编辑器将入线候选和含审核状态的展示池分别交给[共用正文编辑器](chat.md#共用正文编辑器)。候选支持名称和节点 ID 搜索。节点标签的 `sourceKey` 和 `id` 均使用原始节点 ID，选中时确认来源仍有素材地址。图片编辑运行态的 `assetRefId` 使用同一节点 ID，`assetId` 仍记录实际资产。

普通编辑按原子标签保存所有有效位置。提示词样例、整段建议、图片反推和姿态编辑只提交纯文本时，清除原有正文位置和内联 Skill，保留素材槽位和独立 Skill。即使替换后的文字完全相同，也不会从旧编辑器复原标签。断线只解除对应节点的绑定，其他槽位保留原名并平移位置。

素材确认只关闭 `@` 查询，保留插入事务新识别的 Skill 查询。输入 `/描述 @` 并选择素材后，后续 Enter 继续由 Skill 菜单消费，有候选时选择 Skill，无候选或加载中时保留正文，不进入节点生成。普通正文的 Enter 生成、Shift+Enter 换行及建议选择规则保持原行为。

节点继续按 `media_inputs` 恢复同一来源的全部引用，重命名时用同一份原文重算素材与 Skill 位置。组件提交后在可取消的微任务里同步外部数据，审核展示变化不回写正文。仅正文滚轮交给节点滚动处理，提示词建议保留独立滚动。菜单确认和输入法优先处理按键，节点自身继续处理普通 Enter 生成、提示词补全与建议选择。操作区与候选的职责见[节点提示词输入框](prompts.md#节点提示词输入框)。

本次核对了 `src/api/canvasConfig.ts`、[节点模板说明](canvas-config.md#画布节点结构核对依据)与 `src/page/canvaspage/fixtures/node-templates.http.json` 中的任务节点输入。当前模板 GET 返回 HTTP 401，未取得在线响应。此次只调整浏览器编辑器和同步路径，节点字段、素材转换与接口均沿用原实现。

## 下方操作区重复声明修复（2026-12-11）

`TaskNodeBottomPanel` 从父节点的 `useTaskNodeSubmission` 结果读取运行状态、提交锁、审核状态、错误及模型／素材禁用原因，删除迁移后残留的重复声明与失效图变量引用。面板只补充当前草稿的 `trim()` 非空门禁，按钮与 Enter 使用同一禁用原因；空文案积分预估及执行期间持续展示保持原逻辑。

本次检查了组件超过 200 行及连续 JSX 的拆分机会：只收敛既有状态消费，继续复用参考条、提示词、参数及积分子组件，没有新增独立界面职责。现有 `TaskNodeBottomPanel.test.tsx` 夹具同步使用 `submission`，验证空白草稿、共享门禁和执行期间积分组件的挂载生命周期。

验证：修复前 Babel 可复现第 164 行 `isRunning` 重复声明，修复后解析、TypeScript 检查及生产构建通过；`TaskNodeBottomPanel.test.tsx` 与 `TaskNode.failure.test.tsx` 共 13 项通过。构建仍提示大分包，测试仍有 Zustand 弃用提示。测试初次启动受沙箱子进程限制，允许本地执行后通过；现有测试文件继续受 `.gitignore` 忽略。未执行全量单测、浏览器操作或真实生成联调。

节点依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 与[模板说明](canvas-config.md#画布节点结构核对依据)。本次不改变 text/image/video/audio 的节点字段、结果或持久化适配；当前模板 GET 因本机代理连接失败返回 HTTP 000，未核对最新响应。

## 操作区重复声明修复（2026-12-11）

以下保留本次 `main_chat` 合并前的本地修复记录；合并 `main_phase_two` 后实现一致、仅注释措辞不同，全量类型检查和 164 项定向测试已通过，见[合并验证](../engineering/development.md#main_phase_two-合入-main_chat2026-12-11)。

`TaskNodeBottomPanel` 从父级传入的 `submission` 读取 `isRunning`、提交回调与禁用原因，运行状态、模型和素材门禁统一由 `useTaskNodeSubmission` 维护。面板仅追加空白草稿的按钮与 Enter 限制，积分展示不受该限制影响。删除抽取 Hook 后残留的重复声明和已失效的图、模型变量引用，修复 Vite 的 `Identifier 'isRunning' has already been declared` 编译错误。

本次检查了组件超过 200 行及连续 JSX 的拆分机会：修复范围仅为现有提交状态接入，继续复用提示词、参考条、生成控件与积分子组件，没有新增独立界面职责。节点结构、接口和持久化格式不变；核对依据为 `src/api/canvasConfig.ts` 及 `fixtures/node-templates.http.json` 的已有样例。当前模板 GET 因本机代理连接失败返回 HTTP 000，未核对最新响应。

验证：修复前 Babel 解析复现第 164 行重复声明，修复后解析通过；`TaskNodeBottomPanel.test.tsx` 与 `mediaToolbar.test.tsx` 共 44 项测试通过，覆盖空白草稿、共享发送门禁、运行期间积分持续挂载及工具栏交互。全量类型检查仍有 Skill 旧测试的导出、属性和模块缺失错误，本次修改文件无类型诊断；未执行浏览器回归或真实生成请求。

## 发送前预估积分（2026-12-11）

文本、图片、视频节点操作区在发送按钮前挂载独立 `NodeCreditEstimate`，只传节点 ID 和当前输入框草稿。仅按直接上游入线去重统计图片／Entity／视频，连线文本所选正文合并到预估 prompt，不读取 @ 或 media_inputs，也不修改生成请求。审核、提交、排队和运行中持续展示积分，状态切换不重挂载；隐藏、只读及音频节点不挂载；预估失败显示系统红色文案和末尾信息图标，整块悬停展示接口 message，没有按钮样式、点击或键盘重试；输入变化后重新预估，不新增发送门禁。操作区底栏允许窄屏换行，积分与发送按钮保持相邻。预估仅监听文案、模型配置及直接上游连线／参考内容，拖动和缩放不重算、不清除报价；空文案也可按模型与素材预估，实际发送校验不变。字段、时序及验证见[节点预估积分](node-credit-estimate.md)。

本次检查了操作区现有组件超过 200 行的拆分机会：新增请求状态与积分 UI 已独立到 Hook 和组件，父级仅保留现有跨区域协调与插槽；没有搬动无关提示词或参考交互。

Entity 不提供 preview 按钮，EntityNode 在绑定工具栏动作前排除此项，图片区域也不触发媒体弹窗；普通图片／视频／音频的 preview 动作保持有效。详见[主体展示约定](entity.md#entity-不提供媒体预览按钮)。

## 下方操作区固定显示尺寸（2026-12-08）

`taskNode/components/TaskNodeBottomPanel.tsx` 与顶部 action 按钮条共用 React Flow 的 `NodeToolbar` 定位机制。操作区在节点下方居中，沿用默认 10px 屏幕间距，位置随节点和画布视口变化。文字、按钮、参考缩略图及留白不随画布缩放。宽度为 `min(650px, calc(100vw - 48px))`，高度由内容撑开，详见[节点正文展开与收起](#节点正文展开与收起)。

本次只调整既有面板容器，保留选中、拖动期间隐藏、生成状态、输入焦点、引用和提交的生命周期。缩小画布后操作区可以比节点更宽；靠近画布边缘时仍沿用 `NodeToolbar` 定位，没有新增自动避让。组件虽达到职责拆分检查阈值，本次仅删除缩放计算，没有新增独立界面职责，继续复用已有子组件。

节点结构依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 及[模板说明](canvas-config.md#画布节点结构核对依据)。text/image/video/audio 的节点、输入、结果与持久化尺寸均未改动；本次 GET 当前模板因本机代理连接失败返回 HTTP 000，未核对最新响应，展示验证不代表真实后端联调。

验证：TypeScript 检查、生产构建及 `mediaToolbar.test.tsx` 的 38 项测试通过，构建保留现有大分包提示。独占生产预览复用 `canvas-toolbar-smoke.mjs` 的隔离路由，在本次进程内将旧夹具节点字段对齐当前下划线协议后，使用 React Flow 视口入口设置 25%、50%、100%、200%：同一内容的面板均为 650×254px，节点下方间距均为 10px，并保持水平居中。实际鼠标拖动节点、视口平移、390px 窗口下宽度 342px，以及输入 `@` 后选择引用均通过；截图位于 `artifacts/canvas-action-bar/panel-zoom-*.png` 与 `panel-narrow.png`。原冒烟脚本未经临时适配会因旧卡片包字段而加载失败，本次未修改该脚本、未运行完整冒烟或真实生成请求。


## 切换模型保留模式（2026-12-03）

`CanvasNodeModelControls` 与首页、聊天共用 `findModelSwitchSelection`：目标模型当前模式仍可点则保留，否则按模式下拉的接口顺序选择首个可点项。切换同时替换目标层 fixed/default 参数，重复选择保留编辑值。保存仍经过 `CanvasNodeGenerationControls` 和原有输入补丁，不新增状态或保存字段；本次只改事件处理，没有新增可拆分的 JSX 区域。完整规则、模板核对限制及验证见[模型切换说明](models.md#手动切换模型保留模式2026-12-03)。

## 下划线协议迁移（2026-12-03）

预览、选择主结果、图片编辑与视频帧入口读取当前结果的 http_url、asset_id、media_type、thumbnail_url；选择主结果写 selected_result_id。独立任务接口与浏览器动作参数保留自身协议，不把整个业务 DTO 递归改成下划线。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 静态节点查询精简（2026-12-03）

节点注册测试不再调用专供测试的可创建列表，改为直接核对五类已注册节点的能力查询、空白规范化、核心类型及非法类型拒绝。菜单显隐和真实模板创建仍由 `canvasConfigRuntime.test.ts`、`canvasStore.contextMenu.test.ts` 覆盖；现有远程执行入口的错误断言保留。验证结果及当前模板不可达的限制见[本轮清理说明](../engineering/development.md#全局五项冗余清理2026-12-03)。

## Try 组件测试对齐（2026-12-03）

`CanvasTryActions.test.tsx` 在 jsdom 中挂载真实 `CanvasTryActions`，仅将状态源和动作执行替换为测试桩。使用真实 `buildTextNodeRichTextPatch` 提交正文，在同一组件实例中核对：仅有生成提示词时显示 Try；保存非空所选正文后隐藏；清空正文但保留结果 ID 后重新显示；其他历史正文、无效或空选择不替代当前结果；选中非空历史结果时隐藏，切回空结果时恢复。显示状态变化不触发动作执行，也不覆盖提示词。

原有四类普通节点的禁用按钮、点击一次执行并隐藏、重渲染不恢复及其他节点不受影响的断言保留。完整组件测试还发现 Entity 的旧点击用例不符合现状：Entity 本身作为已有素材，不显示空节点 Try，故改为断言即使配置动作且没有预览结果也保持隐藏。此处只纠正测试预期，没有修改生产组件或结果判断。

测试中的 JSX 只用于挂载已有组件，没有新增生产界面职责，无需组件拆分。测试不覆盖真实浏览器布局或后端生成；执行结果见 [测试修复验证](../engineering/requests.md#过时测试修复验证2026-12-03)。

## 节点 Schema 与素材辅助清理（2026-12-02）

`taskNodeSchema.ts` 直接从静态 `TASK_NODE_SCHEMAS` 查询前端能力，不再通过 Kernel 类、定义数组和 Map 重建索引。`getTaskNodeSchema` 保留去首尾空白及未知类型报错；`getTaskNodeCoreType` 对 Entity 和未知类型仍返回 `undefined`。未被业务消费的可创建列表及 `creatable` 标记已删除；新增菜单继续由 `/canvas/config` 的 `node_types[].canvas_available` 决定，节点 features、handles 和创建权限未变。

`taskNode/utils.ts` 移除无调用的 `normalizeClipRange`，保留远程地址判断与草稿同步；`upstreamReferences.ts` 移除无调用的 `pickPrimaryImageFromNode`，保留实际入线素材、Entity 引用、选中结果与视频封面读取。布局处理器及配置草稿仍保留。字段、适配及验证边界见[第二轮函数级清理](../engineering/development.md#第二轮函数级冗余清理2026-12-02)。

## 无调用辅助与图动作清理（2026-12-02）

`taskNodeHelpers.ts` 删除无调用的 `applyMentionFallback` 及专用的正则转义、引用插入留白函数。现有正文编辑、引用范围和素材条逻辑保持原实现。此前移除锚点写入函数后，`utils/semanticBindings.ts` 剩余的读取和主锚点评分函数也已无调用，现已删除该文件。[运行器](../../src/page/canvaspage/runner/nodeReferenceInputs.ts) 继续调用[共享锚点实现](../../src/shared/aideaon/flow.anchor-bindings.ts)的 `collectPublicFlowAnchorBindingImageUrls` 收集参考图。

本次仅清理未接入的辅助代码及[编辑器无效样式](../less-styles.md#聊天和节点编辑器样式清理)。节点模板 GET 返回 HTTP 401，未取得当前响应。按[结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和仓库 [HTTP 样例](../../src/page/canvaspage/fixtures/node-templates.http.json) 检查了四类任务、Entity 和组壳的结构边界，无节点字段、引用顺序、结果回写或保存格式变更。

`src/api/canvasGraphActions.ts` 删除无调用的整图动作请求 `executeCanvasGraphAction`；当前节点动作继续使用原 `executeGraphNodeAction`，请求路径、参数和返回类型均未修改。本轮不改按钮注册、展示、节点结构或保存格式；验证与当前模板不可达的限制见[函数级冗余清理](../engineering/development.md#函数级冗余清理2026-12-02)。

## 闲置处理模块清理（2026-12-02）

删除 `nodes/function/` 中未被当前入口、动作注册或测试引用的 `image-resolution-select.ts`、`image-size-select.ts`、`sample-count-select.ts`、`model-select.ts`、`video-resolution-select.ts`，以及仅由最后一个模块引用的 `src/lib/videoSpec.ts`。当前模型与参数入口继续使用 `CanvasNodeModelControls.tsx`、`CanvasNodeGenerationControls.tsx` 和 `inputs.model / inputs.parameters`；删除闲置模块不改变现行参数读写、生成请求或保存格式。

同时删除 `nodes/function/rich-text/` 中未调用的 `code-block.ts`、`inline-code.ts`、`link.ts`、`redo.ts`、`undo.ts`。正文仍由 `taskNode/components/RichTextEditor.tsx` 和 `taskNode/richTextDocument.ts` 编辑，现有工具栏处理器、TipTap 扩展及快捷键保持原实现。`layout-column.ts`、`layout-flow.ts`、`layout-grid.ts` 和配置草稿 `action/Untitled-1.jsonc` 保留。

节点结构核对依据为 `src/api/canvasConfig.ts` 和[已有模板说明](canvas-config.md#画布节点结构核对依据)。本次模板 GET 因本机代理连接失败返回 HTTP 000，未取得当前响应；仅删除不可达模块，不修改 text/image/video/audio/entity/group 的字段、结果或适配逻辑，不宣称已与当前接口核对一致。验证结果见[闲置源码清理](../engineering/development.md#闲置源码文件清理2026-12-02)。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

## 描述生成视频配置

按用户提供的动作定义，在 `action/Untitled-1.jsonc` 的 `actions` 数组中加入以下配置；字段沿用 [画布配置接口](canvas-config.md#配置字段与显示) 的 `CanvasAction` 协议：

```json
{
  "icon": "copy",
  "id": "text_to_video",
  "label": "描述生成视频",
  "placement": "try",
  "scope": "node",
  "type": "action"
}
```

`action/action.ts` 将节点动作 `text_to_video` 绑定到现有 `videoGenerationModeAction`：点击后切换到 `text_to_video` 模式、加载该模式的接口默认参数，并单选视频节点以显示生成操作区；保留提示词、素材及模型版本，不自动提交生成。优先沿用支持该模式的当前视频模型，否则只采用配置为该能力明确指定的默认模型；没有可用模型时提示错误且保留原输入，只读和排队／生成中不切换。

JSONC 文件是配置草稿，不参与运行时加载；实际展示仍由服务端 `actions` 和节点 `slots.try` 下发，图标 `copy` 按 Tabler 官方名称直接渲染。本次只复用执行绑定，不新增槽位或修改节点结构：视频 `inputs.model.id`、`inputs.capability` 沿用字符串，`inputs.parameters` 沿用接口参数类型，其余 `nodeType/kind/source/groupId/position/size/status/connections/content` 与结果不变。核对依据为 `src/api/canvasConfig.ts` 和[已有模板说明](canvas-config.md#画布节点结构核对依据)；2026-11-30 模板 GET 因本机代理连接失败返回 HTTP 000，未取得当前响应。

验证：`npm run typecheck` 通过；`VideoGenerationMode.test.tsx`、`CanvasTryActions.test.tsx` 与 `function/actions.test.ts` 三文件共 51 项通过。视频用例覆盖三种 Try 点击、未选中节点转为选中、配置默认模型／模式／参数写回、提示词与版本保留、Try 隐藏及操作区控件挂载后保持模式。修正了旧用例在点击前挂载操作区导致自动补选模型的过时前提。该测试文件仍受仓库忽略规则约束；未执行完整画布浏览器验证、生产构建或真实生成请求。

## 参考素材类型图标

`UpstreamReferenceCard` 的无缩略图占位改用 `CanvasNodeKindIcon`，从 `node_types[].icon` 读取与节点空态相同的图标，视频不再写死为摄像机图标。首页、AI 对话及节点正文引用、@ 候选同步复用此解析；图片存在时仍显示缩略图，审核和断线按钮独立保留。图标尺寸沿用各入口布局，缺失或未知配置不补默认图标。来源和样例边界见[节点类型图标来源](canvas-config.md#节点类型图标来源)。本次仅替换参考卡既有展示分支，无新增独立界面职责，不涉及上传、节点结构或保存协议。

## 发送按钮外观

### 空输入发送限制（2026-12-11）

`TaskNodeBottomPanel` 对文本、图片、视频节点的当前输入框草稿执行 `prompt.trim()` 检查。空字符串、纯空格、换行和制表符均禁用发送，悬停或键盘聚焦显示“请先填写生成描述”；填写非空内容后，仍按原有模型、素材与运行状态判断是否允许发送，清空后再次禁用。只读和音频协议未接入提示保持原优先级。已有参考素材不能替代必填描述；不修改输入内容或生成请求。

按钮、编辑器 `onSubmit` 和 `handleRun` 共用 `runDisabledReason`，空输入不会调用生成入口或触发节点失败状态。沿用 `prepareCanvasRequestNode` 已有的同文案空白校验作为提交保护；积分组件仍可对空文案预估，不使用预估结果控制发送。此次仅增加现有面板的门禁条件，复核组件职责后没有新增可独立拆分的界面区域。

结构依据：本轮当前节点模板 GET 返回 HTTP 401（Token 无效），未取得在线响应；对照 `src/api/canvasConfig.ts`、`fixtures/node-templates.http.json` 和生成请求代码，沿用 `inputs.prompt` 字符串及现有草稿传递，不修改节点、结果或持久化结构。

本轮验证：TypeScript 检查、`TaskNodeBottomPanel.test.tsx` 的 3 项和 `mediaToolbar.test.tsx` 的 38 项全部通过，`git diff --check` 通过。新增用例在客户端挂载真实面板和发送按钮，隔离富文本、模型选择及积分子组件，覆盖三类节点的空字符串、纯空白、填写与再次清空、按钮禁用及编辑器提交入口同步；修改前已复现空输入按钮仍可用。新测试按仓库 `.gitignore` 被忽略。未进行本轮完整浏览器交互、生产构建或真实后端联调；之前的 Tooltip 浏览器结果不计作本轮验证。

发送按钮的禁用原因使用现有 Tooltip，在按钮区域悬停或键盘聚焦时展示，不常驻占用底栏。`ControlChips` 使用外层 span 接收悬停，禁用时允许该容器聚焦；内层按钮保持原生 disabled，点击不会发送。提示优先级为人脸审核中、提交中、执行中、业务禁用原因；可发送时提示原操作名称。移除按钮原生 title，避免与 Tooltip 重复显示。此处只调整展示，不修改素材校验、发送门禁、积分失败提示或节点数据协议；组件职责单一，无需拆分。

本轮验证（2026-12-11）：TypeScript 检查、`mediaToolbar.test.tsx` 的 38 项及隔离 Edge 浏览器 `scripts/node-send-tooltip.test.ts` 的 1 项通过。浏览器覆盖悬停显示业务原因、禁用点击不发送、键盘聚焦与 Escape 关闭、审核／提交／运行提示和恢复后发送。首次浏览器检查因点击后的 Tab 起点导致聚焦断言超时，修正测试导航后通过，未为此改变组件逻辑。重跑时使用独立开发服务的 origin 设置 `CREDIT_PREVIEW_URL`，执行 `node node_modules/vitest/vitest.mjs run scripts/node-send-tooltip.test.ts`；未设置变量时跳过。该本地测试按现有 `.gitignore` 被忽略。本轮仅验证展示组件，不读取或修改节点数据，未核对当前节点模板接口，也未执行生产构建或真实后端联调。

`taskNode/components/ControlChips.tsx` 的发送按钮使用 `rounded-full` 全圆外形，待发送时采用与首页、画布聊天一致的白色 `IconSend2` 纸飞机图标及 `opacity-90`。背景采用粉红到珊瑚红渐变，具体色值及 hover 规则见[发送按钮统一外观](chat.md#发送按钮统一外观)。沿用共用按钮的尺寸、键盘焦点，以及原有审核、提交、运行中的加载和禁用行为；没有修改节点或请求数据。按钮仍由既有小组件负责，无新增状态或拆分职责。

节点参数弹窗的“素材限制”位于底部，并以上方分割线与参数控件隔开；有模式的视频节点显示当前模式限制，切换模式同步更新，空限制不显示分割线。展示条件、数据来源及本轮验证见[参数弹层底部素材限制](models.md#参数弹层底部素材限制)。

节点底部的模型、模式和配置（生成参数）入口仅在各自弹层展开时将图标和文字变为 `#7B5BFF`。收起后模型图片恢复原色，文字和 SVG 控件恢复原有灰蓝配色。入口图标本身背景透明。此规则仅作用于节点，首页和 AI 会话入口不使用展开紫色，见[模型入口与列表配色](models.md#模型列表图标亮点与悬停描述)。

节点模型菜单直接展示目录图标、名称、标签和亮点，选中、悬停或键盘高亮时显示说明。按钮图标随选中模型更新，展示字段不随模型切换写入节点，见[共用模型菜单](models.md#模型列表图标亮点与悬停描述)。

## 参考素材上传按钮

节点提示词的“引用素材”候选在悬停／键盘选中时使用浅紫底、紫色文字，标题使用 12px 浅灰蓝文字并保留原行高，复用共用候选菜单；详见[引用素材候选高亮](chat.md#引用素材候选高亮)，卡片、Entity 胶囊和上传按钮样式不受影响。

节点参考条中的 Entity 卡片由 `UpstreamReferenceCard.tsx` 设置名称和标识样式：名称保留 12px，改为 600 半粗体和 `#1A1D23` 深色；下方「Entity」保持 10px，使用 400 正常字重和 `#9AA3B2` 浅灰蓝色，颜色取自参考截图。仅改这两行文字，不改缩略图、卡片背景／边框、尺寸、间距、审核图标及名称点击查看审核的行为；不改顶部 Entity 胶囊或其他页面的 Entity 样式。沿用已有单卡组件，无新增职责或拆分。

本次当前模板 GET 因本机代理连接失败返回 HTTP 000，沿用 `src/api/canvasConfig.ts` 与既有 Entity 展示类型；本次只改文字样式，不调整节点字段、视图、上传转换或持久化数据。

Entity 文字样式验证：`mediaToolbar.test.tsx` 30 项及 `git diff --check` 通过，静态核对名称通过 `className` 仅作用于本卡片的审核触发文字，标识颜色不再使用 `text-primary`。未执行本轮浏览器视觉验收、类型检查或生产构建。

`taskNode/components/UpstreamReferenceStrip.tsx` 统一展示顶部“＋ 参考”和 Entity 胶囊，顺序固定，两者沿用原 Entity 按钮的 26px 高度和全圆角。“参考”保持描边样式；Entity 数量为 0 时保持描边，大于 0 时使用 `#7B5BFF` 紫色实底、同色边框和白色图标／文字，hover 和浮层展开时仍保持紫底白字，禁用透明度与焦点提示沿用共用按钮。“参考”打开原文件选择框；Entity 继续打开原主体选择器，是否展示仍由 `TaskNodeBottomPanel.tsx` 按 `connection_rules` 判断。胶囊不用于切换或筛选卡片，Entity 实底仅表达已有引用，不新增选择状态。

数量直接从现有 `UpstreamReferenceDisplayItem[]` 展示列表派生：`sourceKind === 'entity'` 计入 Entity，其余项计入参考；每张卡片计一次，主体视图不展开，两个分类不重复计数。非零数量放在胶囊内部文字后面，例如“参考 2”“Entity 1”；为零时省略数字。此数量属于浏览器展示，不替代生成请求的素材槽位计数，不新增节点或持久化字段。

| 现有引用列表 | 顶部胶囊（Entity 具备连接权限时） | 下方卡片行 |
| --- | --- | --- |
| 空 | 参考、Entity | 整行不渲染，不保留空位 |
| 两项普通参考 | 参考 2、Entity | 原参考卡片 + 方形上传按钮 |
| 一个 Entity | 参考、Entity 1 | 原 Entity 卡片 + 方形上传按钮 |
| 两项普通参考及一个 Entity | 参考 2、Entity 1 | 保留原卡片顺序，末尾追加方形上传按钮 |

删除最后一项后自动收起卡片行，顶部胶囊保留。方形入口仍为 38 × 38px，与参考缩略图同排，和 `UpstreamReferenceCard.tsx` 统一使用 `rounded-md`。默认浅灰底、灰色虚线边框及细灰色加号；可用时悬停切换为淡主题色背景、半透明主题色边框和主题色加号。参考图的绿色框仅为标注。

两个上传入口调用同一 `onUpload`，沿用原上传类型限制、只读／运行中禁用和点击阻止冒泡规则。Entity 选择器继续沿用原禁用、确认锁定和连接流程；上传、素材转换、引用移除、审核及生成逻辑不变。原有提示、键盘焦点和卡片预览仍保留。

职责检查：下方面板已有超过 200 行的组件，本次将胶囊与分类计数合并到已有独立参考条，父组件只传入连接权限和原回调，不新增状态、Hook 或包装组件；提示词、上传异步时序和生成区域不拆改。三个修改组件均维护中文职责注释。

2026-11-30 模板核对：当前 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 因本机代理连接失败返回 HTTP 000，未取得最新响应。沿用 `src/api/canvasConfig.ts`、[既有模板说明](canvas-config.md#画布节点结构核对依据)及现有引用列表类型；本次只消费 text/image/video/audio/entity 的展示分类，不改 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 和结果结构，group 不在范围内。不宣称已核对当前接口响应。

本轮验证：`npm run typecheck`、`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/mediaToolbar.test.tsx`（30 项）及 `git diff --check` 通过。补充同一组件增删引用的交互用例，覆盖空态、仅普通素材、仅 Entity、混合引用、清空后的数量与方形入口、两个上传入口共用回调及不冒泡、禁用和 Entity 连接权限。测试首次被沙箱阻止启动 esbuild，获准后使用本机依赖完成；冒泡断言改为 React 父元素监听，以对应真实画布事件委托。未执行本轮浏览器视觉／键盘验收、生产构建或真实上传／生成联调，单测结果不代表这些验证通过。

初次外观调整验证：现有 `mediaToolbar.test.tsx` 的 29 项通过；独立 Edge 读取本机 Vite 编译的真实样式，在隔离按钮上检查默认、hover 和禁用配色，三态均为 38 × 38px，虚线边框及悬停变色生效。完整组件浏览器挂载检查未返回结果，已终止；上述样式检查不等同完整画布交互、键盘焦点或真实上传验收。未执行生产构建。后续圆角统一调整核对了两组件使用相同 `rounded-md` 及差异格式，未重跑浏览器验证。

## 非生成节点加载与异常时的操作区

`TaskNode.tsx` 与 `EntityNode.tsx` 共用 `canvasGenerationState.ts` 的 `shouldHideNonGenerationNodeActions`。仅对明确的非生成来源 `source: upload / archives / entity` 以及浏览器上传占位生效：提交中、排队、运行、上传处理中或节点异常时，同时隐藏下方提示词／模型操作区、卡片内 Try 和顶部 action 操作条。已有结果不豁免该条件。状态恢复后继续按原有选中、内容、正文编辑和 Try 点击隐藏规则决定展示，不强制打开操作区。

生成节点 `source: generate` 不受新增隐藏条件影响。生成失败后原有下方操作区继续按原规则展示，保留提示词、模型和参数供用户调整；生成节点的 Try 和顶部 action 仍使用各自现有规则，不因本次改动强制显示或隐藏。特别是失败空节点仍可编辑输入；原本有内容的媒体节点不会被新增规则强行打开面板。

| 已有数据边界／字段 | 本次判定用途 |
| --- | --- |
| 接口节点 `source`，运行态 `data.source` | 沿用可选字符串来源，明确的三个非生成来源才纳入；`generate` 直接保留原行为，缺失／未知来源不猜测 |
| 持久化 `status.state` → 运行态 `data.status` | 复用 `graphNodeToRuntimeData`：`generating` → `running`、`failed` → `error`；运行态 `submitting / queued / running / error` 隐藏非生成节点操作区 |
| `data.generationError` | 已有浏览器异常对象非空时隐藏；`lastError` 可能是历史残留，不单独触发隐藏 |
| `CANVAS_UPLOAD_PLACEHOLDER` | 已有浏览器上传占位标记，即使缺少 `source` 也纳入；生成任务查询占位 `CANVAS_JOB_PLACEHOLDER` 不纳入 |
| 组件提交状态／待完成上传句柄 | 复用 `showGenerationOverlay` 和 `nodePendingUploadCount > 0`；只影响展示，不新增节点字段 |

隐藏通过既有 `visible`／`hidden` 属性实现，操作区 DOM 和其浮层入口退出渲染，不采用透明度或禁用代替隐藏；下方面板组件保持挂载，保留提示词状态与异步任务生命周期。加载蒙层、错误正文、节点尺寸与保存格式不变。浏览器媒体解码或图片地址加载失败不属于本次节点异常判定。TaskNode 达到拆分检查阈值，但本次仅组合既有操作区的显隐条件，未新增独立界面职责；共用纯判断放在已有状态工具模块，不额外抽组件或 Hook。

2026-11-27 核对依据为 `src/api/canvasConfig.ts`、`graphDocument.ts` 与[已有节点模板说明](canvas-config.md#画布节点结构核对依据)。当前模板 GET 经本机代理连接失败，直连也因本机 TLS 凭据失败返回 HTTP 000，未取得当前响应。此次读取 text/image/video/audio/entity 的已有来源和状态，不修改 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 或结果结构，group 不在本次范围内。

本轮 `npm run typecheck`、`canvasGenerationState.test.ts`／`CanvasTryActions.test.tsx`／`mediaToolbar.test.tsx` 三文件 48 项和 `git diff --check` 通过。新增 `scripts/node-action-visibility.browser.test.ts` 在独立 Vite 与无头 Edge 中通过：实际挂载 TaskNode／EntityNode 和 React Flow Portal，覆盖四类普通节点的上传／档案来源加载、失败、已有结果异常与恢复，上传占位、Entity 顶部操作条及 Try，以及三类生成节点服务端失败／浏览器异常后仍可编辑下方输入。有旧结果的生成失败仍显示原顶部操作条；媒体下方面板仍按旧内容条件隐藏，文本沿用原规则展示。浏览器无页面异常，未触发真实上传或生成。测试首次因沙箱 `spawn EPERM` 未启动，获准在沙箱外运行本地已安装工具后通过；测试文件沿用仓库 Git 忽略规则，未纳入版本跟踪。未执行生产构建或真实后端联调。

## Try 按钮图标与样式

`CanvasTryActions.tsx` 按槽位动作 ID 查找 `actions[]`，直接读取可选的 `icon?: string`；字段定义见[画布配置](canvas-config.md#接口图标统一使用-tabler-名称)。Try 与顶部操作条共用 `src/components/TablerIcon.tsx`，按 Tabler 官方名称加载单个图标模块；已删除手写图标映射和工具栏的额外白名单，`writing`、`notes`、`copy` 等无需单独登记，也可用于工具栏。缺省、空字符串、未知名称、加载中或失败时只显示文字，不预留图标空位，也不按动作 ID 补图标。图标为装饰元素，使用 `aria-hidden`，按钮名称仍来自 `label`；纯图标工具栏在图标不可用时保留文字，图标就绪后保留按钮及键盘焦点。

2026-11-27 修复接口有图标但 Try 未显示：用户提供的配置 `version: 3b9d47aefa9e` 下发了 `writing`、`notes`、`copy`，此前共用映射遗漏这三个键，触发未知键隐藏分支。现补齐对应 Tabler 组件，配置字段、按钮布局和点击处理不变；来源见[Try 动作图标来源](canvas-config.md#try-动作图标来源)。`CanvasTryActions.test.tsx` 使用这三个真实图标键检查按钮 SVG 与 `aria-hidden`，并覆盖缺省、空字符串和未知键仍显示纯文字。

本轮映射补齐验证：`npm run typecheck` 通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/CanvasTryActions.test.tsx src/page/canvaspage/nodes/mediaToolbar.test.tsx` 两文件共 42 项通过（首次因沙箱禁止 esbuild 子进程而失败，获准重跑后通过），`git diff --check` 通过。现有测试文件仍受仓库 `*.test.tsx` 忽略规则约束。未执行生产构建或浏览器页面验证，不将组件测试等同于真实服务联调。

Try 按钮默认透明底，可用按钮悬停时显示白色背景及 `#7B5BFF` 文字／图标；禁用按钮不显示白色悬停底。按钮文字由 14px 缩小为 12px，保持正常字重、16px 灰色图标、12px 图文间距、28px 按钮高度和 2px 纵向间距。按钮左右内边距为 8px，让白底包住图文；提示同样左缩进 8px，与按钮内容对齐。

操作区取消固定 `top:52%` 和位移，以底部 20px、左右 16px 定位（相较此前底距 12px 上移 8px），高度随内容自适应：按钮少时靠下，新增按钮时保持底边不动、向上扩展。普通节点最大高度为 `calc(72% - 76px)`，为上方 28% 位置的空态图标留出 48px 图标、8px 间隔与 20px 底距；Entity 没有中心空态图标，最大高度为 `calc(100% - 56px)`，避让类型标签。超过可用高度后在操作区内滚动，不压缩按钮；滚轮到边界继续交给画布。键盘焦点、禁用与点击后隐藏逻辑不变。现有组件仍负责完整 Try 展示，无新增界面职责，不另拆组件。

2026-11-27 当前节点模板接口返回 HTTP 401「Token 无效」，未核对当前响应；本次只调整展示，沿用 [节点模板依据](canvas-config.md#画布节点结构核对依据) 与 `src/api/canvasConfig.ts`，不改变节点字段、运行态或持久化格式。

本次 `npm run typecheck`、`CanvasTryActions.test.tsx`／`mediaToolbar.test.tsx` 两文件 36 项和生产构建（`artifacts/try-icons-build`）通过，构建仍有既有大分包提示。独占预览 `127.0.0.1:8927` 复用 `canvas-toolbar-smoke.mjs` 的隔离启动夹具，在内存注入图标并执行 Try 专项，通过 `sparkles`／`stack-2`、缺省／未知图标、透明底、字号／间距、键盘焦点、点击隐藏及正文编辑检查，截图已核对。原 `--text-try` 流程在本次断言前被现有 Entity 输入端口可见性断言阻断，不报告完整脚本通过；专项使用模拟配置，不代表已核对真实接口当前下发的图标键。

此前白底配色版本的生产构建与浏览器计算颜色检查通过，覆盖悬停白底、文字和 SVG 同为 `#7B5BFF`、移开后恢复原色、深色系统偏好下仍为浅色；实际范围与限制见[节点卡片默认背景](canvas.md#节点卡片默认背景)。随后按用户要求将悬停底色改为透明，仅保留紫色图文；本轮检查样式覆盖、中文注释及 `git diff --check`，未重跑构建、行为单测或浏览器检查，前述白底验证不代表当前透明悬停已实测。

此前左下位移及纵向间距调整仅做差异检查；当前底部定位替代旧固定顶部与位移样式，以本节当前布局规则为准。

本轮靠底布局验证：生产构建（`artifacts/try-bottom-build`）、现有 `CanvasTryActions.test.tsx` 7 项及 `git diff --check` 通过，构建保留既有大分包提示。独占生产预览用隔离夹具检查五类 Try 底距、与上方图标不重叠、白底紫色图文悬停及移开恢复；文本从 1 项增加到 3 项时顶部上移而底边不动，视频 12 项溢出时可滚动到最后一项且按钮仍为 28px。点击后整块隐藏及文本编辑继续通过，悬停截图已核对。当前节点模板接口仍返回 401，本次只改展示，不改变节点结构；未运行完整画布冒烟或真实服务联调。

后续微调将底距从 12px 增至 20px、按钮字号从 14px 减至 12px，并同步减少最大高度以维持上方图标避让边界；颜色、按钮高度与内部间距不变。本轮已核对样式、注释与文档，并通过 `git diff --check`，未重跑构建或浏览器位置／字号验证。

## 节点提示词加载锁定

`TaskNodeBottomPanel` 继续以审核、提交、排队、运行或只读画布状态传入 `readOnly`。`NodePromptReferenceEditor` 通过共用 `useReferenceEditor` 在布局副作用中同步 `setEditable(false)`、`aria-disabled=true` 与 `tabindex=-1`，撤销焦点并关闭 @／Skill 候选，隐藏提示词建议；锁定期间不接受编辑、粘贴、引用删除或候选快捷键。正文与行内引用名称复用首页、AI 对话的灰色文字规则，结束后恢复编辑并保留原文。共用规则与测试入口见[输入框加载时的统一锁定](chat.md#输入框加载时的统一锁定)。

本次只补现有编辑器内的锁定行为，连续 JSX 超过约 60 行已检查职责，仍为同一正文编辑与候选处理职责，未新增独立业务区域，不再拆组件。2026-11-27 请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 因本机代理连接失败返回 HTTP 000，未取得当前响应；核对依据为 [模板说明](canvas-config.md#画布节点结构核对依据) 与 `src/api/canvasConfig.ts`。本次不改变 text／image／video／audio 的节点字段、结果或持久化适配，Entity 引用沿用已有绑定；未验证当前接口结构与真实任务生成。

## 节点素材卡片序号

节点上方素材条的卡片左上角显示顺序数字，与本节正文 @ 标签分开：`UpstreamReferenceStrip` 按现有 `items` 顺序传入从 1 开始的 `ordinal`，Entity 和普通素材共用序列；新增或移除卡片后重新连续编号，上传加号不计数。`UpstreamReferenceCard` 以紫底 `#7B5BFF`、白字、无描边圆角标显示，固定高度 14px，双位数自然扩宽；角标不接收指针事件、不占布局空间，不遮挡右下审核或右上断线按钮。序号仅展示，不写入节点、连线或提示词，也不改变排序、分类数量和预览行为。沿用已有卡片与列表职责，不新增组件。

本轮模板 GET 因本机代理连接失败返回 HTTP 000，未核对当前响应；沿用现有类型和样例，本次不改变节点字段或数据适配。

序号验证：`npm run typecheck`、`mediaToolbar.test.tsx` 的 30 项和 `reference-preview.browser.test.ts` 的 1 项通过；独立 Edge 实测角标紫色背景、白字、0px 描边、14px 高及左上位置，原有三入口文本预览仍通过。已检查 390px 截图，`git diff --check` 通过。使用隔离夹具，未运行完整画布或真实后端联调；`chat-material-layout.browser.test.ts` 仅同步单卡夹具参数，本轮未运行。

## 提示词引用标签的悬停预览

节点正文 @ 标签现同步上方卡片的审核状态：`TaskNodeBottomPanel` 经 `PromptSection` 传入 `targetNodeId`，编辑器按同一审核作用域和来源节点派生 `displayMaterials`，只更新标签显示，不触发正文同步或撤销事务。图片与外框统一 4px 圆角、内部四向留白按 1px 设置；状态来源、Entity 多视图规则及验证见[输入标签审核显示](chat.md#输入框--与引用素材同步审核显示)。

节点正文 @ 标签与首页、AI 对话共用 `chatReferenceEditor.less`：悬停背景 `#F5F2FF`、边框 `#C9BFFF`，缩略图与名称相隔 1px，与内部上下左侧留白一致。仅调整现有标签样式，不修改预览时序、引用数据和节点结构，验证见[共用行内标签](chat.md#输入框--与引用素材同步审核显示)。

节点提示词与 AI 对话框共用 `src/page/components/reference-editor/ReferenceToken.tsx` 的原子标签，现不弹出名称提示，也不再挂载 `ChatReferencePreview`。`nodePromptMaterials` 将已有入线候选的 `assetUrl` 映射为浏览器素材池的 `previewUrl?: string`，缺失时为 `undefined`；缩略图仍独立使用 `thumbnailUrl`。图片／视频读取所选结果的 `httpUrl`，Entity 读取 `content.results[type=main].httpUrl`，由已有 `collectConnectedUpstreamAssetMentionRefs` 提供，不从缩略图补造原素材地址。

悬停不显示内容或名称提示，也不附加浏览器原生 `title`。预览地址不写入提示词、`mediaInputs` 或卡片包，删除及引用绑定不变。

2026-11-27 字段核对沿用 [模板依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 与已有样例。本轮模板 GET 连接失败（HTTP 000），未核对当前响应；本次只补浏览器预览映射，不改变 image／video／entity 的节点结构。仅修改已有标签属性和素材映射，已检查组件职责，无需再拆组件。

本轮 `npm run typecheck`、`nodePromptReferences.test.ts` 11 项、生产构建（独立输出至 `artifacts/reference-hover-build`）、脚本语法和差异格式检查通过。定向测试覆盖三类素材映射、缺地址及保存绑定，测试文件沿用仓库 Git 忽略规则。生产预览 `canvas-toolbar-smoke.mjs --prompt-preview` 通过图片与 Entity 正文标签的原图加载、移出关闭和删除，并已检查截图；使用隔离接口，未验证真实视频服务。完整 `--references` 在到达本次检查前被现有 Entity 输入端口可见性断言阻断，不能报告整段回归通过。构建仍有既有大分包提示。

重新生成、视频编辑／延长、图片编辑、视频剪辑转换及节点 API 动作新增时，优先根据新卡的实际入线计算落点。重新生成使用继承的上游，缺少入线才使用被复制节点。整图动作按返回图的有效入线定位，无入线时沿用操作来源。首格距来源右边界 80 个画布单位，每行两个，遇阻在原列向下避让。组内派生保留父组，参考上传／Entity 新建仍在左侧，已有节点结果更新保持当前位置。实现、间距及异步限制见[新增节点放置](canvas-node-placement.md)。

## 下方模型栏的当前展示规则

Node 的 `CanvasNodeModelControls` 复用 `ChatComposerParameters` 的线框参数按钮，与首页、AI 对话一致；比例五列排列，自适应显示四角图标，参数标题到选项／时长滑块的间距统一为 8px。只改变参数弹层外观，独立的节点模式下拉菜单保留现状；共用样式、协议核对及验证范围见[生成参数线框按钮](chat.md#生成参数线框按钮)。

节点下方的 Entity 选择入口由 `TaskNodeEntityPicker.tsx` 独立承担，使用四格图标和 26px 高的胶囊圆角按钮。数量为 0 时白底、浅灰蓝描边与灰蓝文字，hover 和浮层展开时使用主题色图标／文字、淡色描边及背景；数量大于 0 时常态、hover 和展开态统一使用 `#7B5BFF` 紫色实底和白色图标／文字。保留键盘焦点和禁用反馈，数量归零后恢复描边；详见[参考素材上传按钮](#参考素材上传按钮)。此处仅调整现有小组件的条件样式，无新增独立区域或状态，不修改主体转换、连接、节点数据或保存协议。

数量实底样式补修验证：`npm run typecheck`、`mediaToolbar.test.tsx` 的 30 项及 `git diff --check` 通过；静态核对常态、hover 和 `aria-expanded` 均使用同一紫底白字分支。未执行浏览器视觉检查或生产构建。当前模板 GET 仍因本机代理连接失败返回 HTTP 000，沿用前述已有类型与样例，本次只按已有 `count` 展示样式。

视频顶部动作创建下游时直接指定编辑／延长模式，创建事务中的视频引用不触发全能参考重选，见[视频编辑与延长](#视频编辑与延长下游卡片)。

文本、图片、视频空节点的模型栏只读取模型目录。有 `capabilities` 才显示模式，无模式读取根层 `params/materials`；参数缺省、null 或空数组不显示参数按钮。按请求槽位统计素材后，模型和模式不适用项只置灰；各类节点模式菜单统一采用对应类型标题和无图标的单行文字选项，不展示底部素材提示，宽度为 200px，优先向上展开，模式按钮文字前显示固定图标；选项使用 12px 字号，选中为浅紫背景与主题色文字，不再逐项显示素材限制，见[菜单展示](models.md#节点模型层级与提交原值)。连线或素材变化后，当前模型／模式可用时保留选择及参数；当前模式不适用时先按同模型模式顺序补选，只有整个模型不支持时才跨模型按全能参考及目录顺序补选。组合变化一次写入目标层 `fixed/default`，同一组合不写回，手选有效模式在素材变化后仍可用时继续保留。自动补选保留素材操作的撤销重做；只读、运行中不改写。按钮和 Enter 共用身份及数量门禁，直接提交前重读最新 Store。见[模型配置](models.md#素材驱动的自动选择)。

## 四类任务节点的统一错误展示

文本、图片、视频、音频卡片共用 `GenerationErrorContent` 展示服务端失败和浏览器提交／查询异常，保留原始错误数据，卡片仅展示错误消息，不展示字符串或数字错误码。文本错误使用原文本内容区的剩余高度；媒体错误沿用 mediaHeight，长文本只在内部滚动，不改变卡片尺寸。可编辑的文本、图片、视频生成来源节点提供重试；音频只展示原因，发送协议接入前不提供重试。提交前置错误在独立操作区仍显示 code/message。

`TaskNodeBottomPanel` 的提交错误提示左侧缩进为模型按钮的 `px-2.5` 加 1px 透明边框，使错误码（无错误码时为消息）及换行文本与上方模型图标左边缘对齐。仅调整既有提示样式，沿用当前组件职责，不额外拆分组件。此次没有修改节点结构或数据适配；核对依据为 `src/api/canvasConfig.ts` 与[节点模板说明](canvas-config.md#画布节点结构核对依据)，当前模板 GET 因本机代理连接失败（HTTP 000）未取得响应，未核对最新接口。

`TaskNode` 根据运行态 generationError 或服务端 error 状态决定失败展示，隐藏内容和 Try，停止加载蒙层并把有效状态传给操作区。原输入保持可编辑；本地异常不改写持久化 status。新增错误展示继续由独立组件承接，超过拆分检查阈值的 TaskNode 仅保留状态选择与组合，不添加另一块完整业务区域。字段、恢复和无自动重试规则以[统一生成链路](runner.md#三类节点统一生成链路)为准；以下媒体说明中的布局约束仍适用。

## 空媒体节点发送反馈

节点提示词操作区的已选 Skill 标签与 AI 对话框共用 `ChatSkillToken`，展示封面、名称和关闭图标，不再显示名称前的 `/`；浅灰背景、字号、间距和圆角直接沿用聊天组件。清除回调及只读／运行中禁用继续由节点负责；`PromptSection` 仅替换现有标签组件，不新增可独立拆分的区域。样式与验证见 [Skill 焦点归属](skills.md#节点操作区-skill-焦点归属)。

节点组件的 Skill 类型统一为 API `SkillItem`；选择回调只写 `inputs.skills: [完整对象]`，清除写 `[]`，标签回读同一数组。`TaskNode` 不再写入顶层 Skill 镜像或 requiredSkills；单数 skill 仅作为组件当前展示值的 prop 名，不是持久化字段。数据约束及旧字段丢弃规则见[节点 Skill 协议](skills.md#节点输入与持久化协议)。本次没有增加独立 JSX 职责，沿用已拆分的操作区和标签组件。

节点操作区与其 Skill 浮层使用 DOM 属性 `data-node-ui-owner` 标记所属节点。`TaskNode` 捕获指针按下时保留当前节点 Portal 内的输入焦点，避免 Skill 条目尚未触发 click 就因失焦而卸载；点击其他节点仍正常失焦。鼠标与 Enter／Tab 选择共用原回调，保留正文和引用，替换单个 Skill，确认时不发送。实现、字段边界和验证入口见 [Skill 焦点归属](skills.md#节点操作区-skill-焦点归属)。本次只调整已有组件的 DOM 标记与焦点判断，没有新增可独立拆分的界面区域；TaskNode 与操作区达到行数检查阈值，但无需为此拆分无关职责。

图片、视频沿用选中空节点后出现的下方操作区，发送按钮的无障碍名称分别为“生成图片”“生成视频”。发送时只保留按钮加载图标和禁用反馈，删除操作区下方可见的“提交中…”文案；禁用提示词、Skill、模型参数、Entity 添加、上传与参考断线，受理后继续按节点 queued/running 状态锁定。成功后沿用已有非空节点规则隐藏操作区；失败只显示错误和保留输入，不自动重试或重放旧请求。用户再次主动发送是使用当前输入的新操作。保存或受理错误显示在发送区域，不伪装为服务端生成终态；媒体查询异常后停止查询，刷新只恢复停止原因，不查询旧 Job 或重发生成。

提交状态与提交错误是 `TaskNodeBottomPanel` 局部状态，不加入模板或持久化字段。TaskNode 只传递受理 Promise，ControlChips 渲染反馈，UpstreamReferenceStrip 冻结参考交互。媒体失败展示已独立为 `taskNode/components/GenerationErrorContent.tsx`；TaskNode 只判断状态并传入错误与现有媒体高度，下方操作区删除一行状态文案，不拆分无关节点功能。请求字段、动作 ID 依据与当前模板核对限制见[空媒体发送](runner.md#空图片空视频下方发送)。

文本、图片、视频下方操作区的提示词编辑器按普通 Enter 调用与发送按钮相同的 `TaskNodeBottomPanel.handleRun`；Shift+Enter 保留换行。`@` 引用和 `/` Skill 菜单打开时，Enter 先确认当前候选，菜单尚未挂载完成也不会误发；提示词建议仍由 Tab 采纳。输入法组合及其 229 按键、长按重复 Enter 不触发额外提交。只读、排队、生成中和音频禁用状态不提供键盘发送入口；提示词正文编辑器的保存快捷键不受此操作区规则影响。此变更只处理浏览器键盘事件，不新增节点或请求字段。当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，按已有节点样例及 `src/api/canvasConfig.ts` 核对边界；`npm run typecheck` 与 `mediaToolbar.test.tsx` 24 项通过，覆盖普通发送、换行、输入法、重复键和两个菜单的 Enter 确认，未执行真实生成或浏览器验收。

### 图片与视频失败卡片

服务端节点 `status.state: "failed"` 沿用现有映射变为浏览器运行态 `status: "error"`，完整 `status.error` 映射为 `data.lastError`。卡片显示“图片生成失败”或“视频生成失败”，主文展示 `error.message`，不再单独展示 `error.code`；不直接输出错误对象。失败替换空态图标与 Try，未选中及刷新后仍显示。生成来源节点增加下述重试入口；原提示词、模型和参数保留，排队／生成蒙层继续沿用原交互。

失败区与原媒体区共用 `getNodeRenderMetrics` 的 `mediaHeight`，卡片宽高、坐标和持久化 size 不因错误展示改变。短错误居中，长错误在卡片内换行、纵向滚动，文字和留白均可起拖；滚动不会缩放画布。不为失败新增节点字段。

| 现有字段 | 展示约束 |
| --- | --- |
| 接口及持久化 `status.state` | 字符串；本展示分支只响应 `failed`，运行态对应 `error` |
| 接口及持久化 `status.error` | Job 回执为完整错误对象或 null；运行态通过 `lastError` 读取。错误对象定义见 `src/api/canvasGeneration.ts` 的 `CanvasJobError`，画布沿用 `graphDocument.ts` 的对象／字符串错误类型，不把空白模板的字符串类型用作 Job 回执约束 |
| `error.code` | 原始数据继续保留，节点内容区不展示此字段 |
| `error.message` | 非空白字符串原文展示；缺失时显示“未返回失败原因”，已有字符串错误直接展示 |
| `error.retryable/keys` | 保留原对象数据，不作为按钮或正文展示 |

真实视频回执示例：`status: { state: "failed", jobId: "job-38c6e14e4aff49c794a7a57f5db36679", error: { code: "INVALID_VIDEO_ASSET", message: "生成视频地址、大小或内容无效", retryable: false, keys: null } }`；空结果仍为 `content: { selectedResultId: null, results: [] }`。字段依据为用户 2026-11-24 提供的失败回执和现有类型；当日实际网关 `node-templates` 再次返回 401「Token 无效」，未核对登录态最新模板。单测及浏览器验证入口见[空媒体生成浏览器检查](../engineering/development.md#空媒体生成浏览器检查)。

### 失败重试与音频错误展示（2026-12-10）

本节于 2026-12-17 更新为专用任务重试接口。

`TaskNode` 为四类失败任务统一选择错误内容，读取 `generationError ?? lastError`。正文只显示原因，不单独显示错误码；上传占位使用上传失败标题。新增浏览器错误阶段 `retry`，标题为「任务重试失败」，和生成提交失败、任务查询失败区分；该阶段不进入节点保存协议。

可编辑的 `source: generate` 文本／图片／视频失败节点显示「重试」。上传、档案来源、音频和只读节点不提供此入口。按钮继续使用现有紫色 `AppButton`，保留加载、焦点、悬停和点击事件隔离；错误正文可起拖、滚动。禁用原因只通过按钮 `title` 展示，不另占正文。

`nodes/taskNode/useTaskNodeSubmission.ts` 向错误卡片提供独立 `handleRetry/retryDisabledReason`，向操作区提供原 `handleRun/runDisabledReason`，共用提交互斥状态。点击「重试」时，`retryCanvasJob` 读取该节点当前绑定的任务 ID，调用 `POST /imagestudio/imgapi/v1/canvas/jobs/retry`，只发送任务 ID `job_id` 和当前节点 ID `node_id`。服务端使用原任务保存的输入，重试不读取当前草稿、模型参数或素材数量。模型目录不可用时仍可重试已有任务。没有任务 ID 时禁用并提示「当前节点没有任务 ID，请通过下方发送重新提交」。发送和 Enter 继续执行当前输入的模型／素材校验、审核及保存。

删除原「重试将重新发起生成，原任务可能仍在执行」提示。重试返回同一 ID 的 queued/generating 时恢复该 Job 查询；返回新 ID 时绑定新任务，后续失败再次点击使用最新 ID。直接成功复用完整结果回写，失败补查一次原因，取消不自动重启。请求失败保留原绑定并展示真实错误，404/409 只刷新目标任务。协议、状态表、保存字段、恢复日志及验证记录统一见[节点任务重试接口](runner.md#节点任务重试接口2026-12-17)。

本次新增交互职责继续放在既有提交 Hook、错误组件及独立 `runner/canvasJobRetry.ts`；没有修改超过 500 行的 `TaskNode.tsx`，没有向大组件追加业务区域。修改的错误组件与测试组件均未达到拆分阈值。中文注释说明新生成与原任务重试的区别；现有节点内容、布局和成功结果仍由既有 Job 投影处理。

节点依据：当前模板 GET 返回 HTTP 401，未核对在线响应；对照已有模板、API DTO 与重试文档样例，具体字段与边界见上述执行说明。新增与修改测试继续使用 `*.test.ts/*.test.tsx`，遵循现有 Git 忽略规则。

## 节点 action 操作条的内容与加载条件

普通文本、图片、视频、音频节点的顶部 action 仅在单选、未拖动、有内容且未处于 loading 时展示。loading 复用 GenerationOverlay 的运行态条件：`submitting`、`queued` 或 `running`；即使已有上一次结果，重新生成期间也隐藏整条 action。文本内容沿用所选结果正文判空，媒体沿用结果条目判空。生成结束后再次按内容条件展示；失败且无内容时仍隐藏。非生成节点还须通过[加载与异常门禁](#非生成节点加载与异常时的操作区)，异常时即使已有内容也隐藏。

Entity 单选且未拖动、有可预览图片结果并通过非生成节点加载／异常门禁时显示配置操作条；不再要求主体业务 ID。加载或异常时仍隐藏操作条与 Try，其他动作沿用既有配置。

节点字段与类型继续参照 `src/api/canvasConfig.ts` 和已有任务／Entity 样例；持久化 `status.state: generating` 投影为运行态 `status: running`。当前模板接口仍返回 401，未核对最新模板响应。

本次 `npm run build` 通过（仍有大分包提示）；`mediaToolbar.test.tsx` 21 项通过，生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过新增的空内容／排队隐藏和成功后恢复 action 断言。验证使用隔离接口，不代表真实后端联调。Entity 浏览器新增的 queued／running／success 与空主体显隐断言均已执行通过，随后在原用例的 img 选择器匹配两张图处失败，整份 Entity 用例未通过。

## 下划线动作 ID 迁移

接口 action、Try 和组选区动作统一使用下划线 ID。`action.ts` 直接绑定 `add_to_chat`、`edit_text`、`text_generate`、`write_content`、`run_node` 等；任务节点的编辑激活和 `video_prompt` 过滤、Entity 的缺少主体 ID 提示，以及组工具栏 `run_selected_group` 的执行中状态均使用相同 ID。未注册的顶部动作跳过，Try 仍按原有接入状态控制禁用，`cancel` 不因配置动作字典存在而恢复注册。

`function/api.ts` 将 `run_node` 分流到 `submitCanvasJob`，`run_image_edit` 等原有节点 API 动作原值透传；接口封装无需转换。解组现由 `ungroup_node` 绑定，排序模块和事件名沿用原值。任务节点虽超过拆分检查阈值，本次仅替换已有判断中的 ID，没有新增 JSX 区域、状态或独立交互职责，继续使用现有组件边界。

### 旧动作 ID 补充核查

按用户提供的 37 个动作定义扫描源码、脚本（含本地忽略的测试）、文档及规则目录，运行代码未发现连字符动作 ID；补齐了 `docs/mocks/canvas-node-toolbar.mock.jsonc`、`docs/mocks/canvas-node-toolbar-response.mock.json` 和工程说明中的遗漏。历史 Mock 的 `ui` 外壳已标明退役，不能作为现行节点协议使用。

35 个本地绑定与响应动作 ID 一致，其中 9 个 Try 定义全部有绑定（待接入动作仍为空模块）；响应内所有节点工具栏、Try 和组选区槽位都能匹配本地注册。`cancel` 保持注销，`video_prompt` 保持过滤，不补造执行功能。模块文件路径、图标名、页面路由和前端固定组动作中的连字符不属于接口 action ID。

### 本次验证结果

核心 6 个文件（`canvasConfigRuntime.test.ts`、`CanvasTryActions.test.tsx`、`mediaToolbar.test.tsx`、`function/actions.test.ts`、`function/api.test.ts`、`runner/canvasGeneration.test.ts`）共 74 项通过，覆盖配置解析、绑定／执行、下划线 `run_node` 分流、`run_image_edit` 透传和文本生成请求。扩大到 10 个文件时总计 89 项通过、11 项失败，另 1 个文件无法加载：失败集中于旧 Skill 执行夹具、文本上游参考预期和旧生成控件流程；聊天引用测试仍引用已删除的 PendingUploadsBar。未为本次 ID 迁移改动这些无关业务行为。

`npm run typecheck` 未通过，报告 7 处现有测试类型／失效导入错误；`npm run build` 通过，仍有大分包提示。独立生产预览上的 `canvas-toolbar-smoke.mjs --text-try` 通过，覆盖 Try、手写正文、请求 `text_generate`、Job 查询及结果回写，无页面异常；所有业务接口均为隔离夹具，不代表真实后端联调。节点模板接口 401 的限制见[画布配置](canvas-config.md#action-与-try-的下划线-id)。部分本地测试受既有忽略规则影响，执行通过不表示已被 Git 跟踪。

## 当前节点生成与停止入口

普通顶部 `run` 与 `run_node` 已与下方发送共用 Job 提交；顶部提示词作为此次生成快照传入，Skill 由当前 inputs 携带。依赖调度等待服务端终态。带旧姿势／遮罩参考的图片编辑及 `run_image_edit` 尚需完成 URL 引用到规范节点引用的迁移，不能视为已删除全部旧接口。

文本、图片、视频节点下方发送统一调用 `runner/canvasGeneration.ts` 的 `submitCanvasJob`；收到 `jobId` 立即显示加载，后续由[统一 Job 查询](runner.md#统一-canvas-job-链路本次实现范围)更新。音频下方发送仍禁用。节点上的停止按钮、`cancel` 动作注册和 `function/cancel.ts` 已删除；服务端查询返回取消终态时仍展示取消状态。Chat 输入区停止按钮只控制 Chat 轮次。旧顶部 `run`、DAG 和图片编辑动作仍在旧公共任务链路，不能据此认为所有节点动作已经迁移。

节点提示词复用聊天 `ReferenceNode` 的原子素材标签：宽度为 100px，外框含边框高 24px，与正文和占位提示的 24px 行高一致；缩略图、审核及删除容器为 20px，左右各留 4px、无顶部偏移，和同行文字垂直居中。Entity 不再显示 E 角标，与首页和 AI 对话输入框一致；保留原有行内间距、缩略图及审核状态；名称复用 `ChatReferenceName`，短尾号优先保留，纯数字名称与长数字尾号超出剩余宽度时显示省略号，不覆盖审核或删除区域。正文保存 `@名称`，引用按[节点 ID 和范围](canvas.md#节点提示词改用名称引用)恢复。节点候选当前仅提供缩略图，未提供 `ChatMaterial.previewUrl` 时悬停显示名称；聊天输入框的主图预览来源见[输入框引用展示](chat.md#输入框--与引用素材同步审核显示)。

节点提示词正文和提示词建议列表分别处理滚轮：正文以 Tiptap 的 `editor.view.dom` 判断滚动边界，建议列表以自身容器判断；还能滚动时保留内部滚动，无溢出或沿该方向已到边界时交给画布平移，Ctrl/Meta 滚轮放行至画布缩放入口。两处在捕获阶段复用 `nodes/nodeWheel.ts`，不使用 nowheel 整区屏蔽，也不在整个底部面板拦截。`TaskNodeBottomPanel` 的正文与建议均由 `NodePromptReferenceEditor` 承接，`PromptSection` 保留原媒体布局的 DOM 和输入法事件容器。引用标签、建议点击与键盘选择、Enter 发送和 Shift+Enter 换行沿用原回调，详见[节点内部滚轮与画布视口](canvas.md#节点内部滚轮与画布视口)。

当前文本节点下方发送已接入 Canvas 单任务生成；下文早期验证段落中“文本发送禁用”仅记录当时版本，现行入口与协议见[文本单任务生成](runner.md#文本单任务生成)。

空任务节点下方操作区不展示“执行错误”文案或诊断详情；`TaskNodeBottomPanel` 不再引用 `StatusBanner`。失败仍记录在节点运行态，执行与结果处理见[节点执行](runner.md)。

语义锚点绑定只读写 `inputs.anchorBindings` 及其运行态同名字段，结构以[共享锚点协议](../../src/shared/aideaon/flow.anchor-bindings.ts)为准。场景和道具按钮不再写旧的重复引用字段，也不从历史字段、素材备注或名称猜测锚点；没有真实接口的“语义资产持久化”和“场景引用回填”占位调用已经删除。

锚点切换入口只对当前 `image` 节点开放，不识别旧图片节点别名；生产审批读取 `approvalStatus`，与节点任务执行的 `status` 分开。已有生产层或审批标记不能给其他节点类型增加锚点切换入口。

本文说明画布普通节点、组节点的顶部操作条按钮及其执行文件。当前显示顺序优先取自 `/canvas/config` 的 `node_types[].slots.toolbar` 与 `selection_slots` 各选区槽位；节点 `ui.action` 已从后端协议删除，不再读写。前端 [action.ts](../../src/page/canvaspage/nodes/action/action.ts) 继续以动作 ID 绑定 `handlerFile`。重命名、复制、粘贴及删除沿用画布本地入口；普通多选和组共用 `add_group_to_chat`，打组和解组优先按各自槽位配置显示；“更多”入口暂时隐藏。槽位、动作字段见[画布配置接口](canvas-config.md#配置字段与显示)。

普通任务、输入和输出节点使用 [SchemaNodeControls.tsx](../../src/page/canvaspage/nodes/SchemaNodeControls.tsx) 展示按钮；组节点由 [GroupNodeActionToolbar.tsx](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx) 按当前选区展示一排配置按钮或默认按钮。两者共用 [GraphActionToolbar.tsx](../../src/page/canvaspage/nodes/GraphActionToolbar.tsx)。`useCanvasSelection.ts` 计算框选范围，单卡或单组松手后使用各自的操作条，`CanvasGroupPreview.tsx` 只为多选定位选区操作条，`GroupNodeActionToolbar.tsx` 统一解析并渲染组和框选按钮。Try 入口由 [CanvasTryActions.tsx](../../src/page/canvaspage/nodes/CanvasTryActions.tsx) 按已出结果的上游类型合并全部匹配槽位并去重，位于空节点“试试：”提示下方，每行一个按钮；按钮较多时在节点内纵向滚动。接口当前没有禁用字段；前端按执行模块是否存在决定可点击状态。`text_generate` 通过 [text-generate.ts](../../src/page/canvaspage/nodes/function/text-generate.ts) 打开已有文本操作区，`write_content` 通过 [write-content.ts](../../src/page/canvaspage/nodes/function/write-content.ts) 直接打开正文编辑器，其余没有执行模块的动作禁用并提示待接入。节点下方本地控件、候选选择、富文本格式不属于顶部按钮列表，不从节点 `ui.editor` 读取。

单个普通节点仍按接口配置展示。组和多选在当前槽位没有可用动作时才展示[默认按钮](canvas-config.md#组与多选顶部操作条)。已有可用动作时不补按钮、图标或菜单箭头。

任务节点单选且未拖动时，[useTaskNodeVisibility](../../src/page/canvaspage/nodes/taskNode/useTaskNodeVisibility.ts) 按节点是否有资源切换顶部 action 条与下方操作区：媒体的 `content.results` 有条目即为非空；文本节点只按所选结果正文是否非空判断，不把生成提示词当正文。空节点不显示顶部 action 条；排队和生成期间也隐藏整条 action。[顶部工具栏](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeToolbar.tsx)原本可见且配置槽位下发 `regenerate` 时，只有节点 `source === 'generate'` 才保留该按钮；其他来源及缺失 `source` 时均隐藏，不额外检查 `status` 等字段。其他顶部动作不受来源过滤影响，但仍受内容与 loading 显隐条件约束。资源判空不检查 `selectedResultId`、结果类型、素材地址、任务状态或结果能否预览；异常素材只要仍在结果数组中就按非空节点展示。空 image/video/audio 节点沿用单选即显示下方操作区的行为；空 text 节点无直接入线时单选即显示下方操作区，同时保留节点内 Try，无需先点击生成入口；存在直接入线时仍自动打开生成交互并隐藏 Try，不检查上游内容或状态；点击 `text_generate` 仍会先单选目标节点，再打开操作区；离开单选状态仅隐藏操作区，再次选中恢复操作区，Try 不恢复。有内容后显示顶部 action 条；空文本操作区及手动或上游自动打开的生成面板在输入期间保持可见，任务成功回写后关闭；失败保留操作区供重试。`TaskNodeBottomPanel.tsx` 承接下方操作区的 React Flow 工具栏、缩放、上游参考、提示词联想与引用菜单，并组合模型参数及执行控件；`TaskNode.tsx` 保留判空、共享提示词值、节点写入和执行回调。面板隐藏时组件仍挂载，以保留已有输入联想状态。四类任务节点均使用媒体聚焦布局，旧的默认布局和视频上游预览分支不再参与渲染。文本和音频的节点内展示仍沿用原有组件，Entity 使用专用主体组件。此展示判断不修改节点数据，也不改变按钮点击时原有的业务检查。

本次只用 React Flow 运行态的 `data.source` 过滤 `regenerate`，该值由持久化节点的同名字段投影；顶部 action 条仍按资源判空，不新增保存字段。按 `src/api/canvasConfig.ts`、本页已有空白模板及 `canvas-toolbar-smoke.mjs` 样例核对了 task 节点的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 层级与类型。当前节点模板接口的本机入口未连通，未取得最新登录态响应。定向执行 `CanvasTryActions.test.tsx` 2 项与 `mediaToolbar.test.tsx` 21 项均通过；类型检查被工作区现有的 3 处测试文件错误阻断，未将其记为通过。此次未运行真实后端或浏览器场景。

字段位置和数组形态依据 `src/api/canvasConfig.ts` 的节点模板类型、[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)及现有图示例。文本正文读取方式沿用 `taskNode/textNodeContent.ts`。当前 `node-templates` 接口在本地未连通，隔离夹具不作为实时接口响应。用户提供的 `/canvas/config/models` 响应含 text 1 个、image 6 个、video 5 个、audio 0 个模型；节点模型菜单按每项 `node_type` 筛选，不用 `node_types[].model_list` 再过滤。浏览器验证使用隔离生产预览，不代表真实后端联调。

本次文本 Try 交互未更改节点数据结构。使用 `canvas-toolbar-smoke.mjs` 的空文本节点夹具核对 `nodeType: task`、`kind: text`、`source: generate`、`groupId: null`、数值坐标与尺寸、`status` 对象、`connections` 双数组、`inputs` 对象及 `content.results` 空数组；`text_generate` 只改变组件本地显示状态，不写节点和持久化卡片包。2026-11-21 通过本地代理请求当前 `node-templates` 返回 401，未取得登录态响应，因此这些结构只按既有样例与 `src/api/canvasConfig.ts` 类型核对，不能声称已与当前接口一致。定向类型检查、动作与 Try 的 31 项单测、生产构建及隔离浏览器 `--text-try` 场景通过。完整 `canvas-toolbar-smoke.mjs` 在原有 `Control+S` 本地存储断言处失败，发生于本次文本交互断言通过之后；未据此声称完整画布冒烟通过。

本次验证：`node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`npm run build` 和隔离生产预览的 `node scripts/canvas-toolbar-smoke.mjs` 均通过；浏览器覆盖四类节点的操作区互斥、文本与音频提示词输入后仍显示操作区及保存重载回读、空文本与空音频的禁用发送、音频无模型状态、连线回读及原有画布操作。`CanvasNodeModelControls.test.tsx` 与 `CanvasNodeGenerationControls.test.tsx` 定向运行通过；Vitest 同时发现了未跟踪 `.worktrees/` 中的同名测试，共运行 3 个文件、5 项测试。首次默认内存的 `npm run typecheck` 因 Node 内存耗尽中断，随后用上述内存上限命令完成类型检查。实时节点模板与真实生成服务未参与验证。

删除视频提示词专属按钮后，再次通过上述内存上限类型检查、`npm run build` 和隔离生产预览的 `node scripts/canvas-toolbar-smoke.mjs`；浏览器断言空视频节点的执行区只剩发送按钮，且没有原脑形按钮。隔离配置补入旧 `video_prompt` 顶部槽位后再次通过浏览器检查，画布加载无异常。节点动作与媒体工具栏定向测试排除未跟踪 `.worktrees/**` 后为 2 个文件、46 项通过。首次未排除时，仓库内两文件的 46 项通过，但未跟踪工作树的旧测试仍引用已删除文件，导致整条命令退出失败；未修改该工作树。实时 `node-templates` 请求在本地被代理拒绝，未核对当前响应。

下方操作区抽成 `TaskNodeBottomPanel.tsx` 后，内存上限类型检查和 `npm run build` 通过；隔离生产预览的 `node scripts/canvas-toolbar-smoke.mjs` 通过四类节点显示、文本与音频输入回读、视频旧动作过滤，以及上游参考选择开关。原 `PromptSection` 的锚点编辑属性改为按需传入，仅完整提供回调时显示锚点区；当前四类空节点的锚点区仍隐藏。新组件复用原有参考、提示词、模型和执行子组件，未更改接口数据或图保存结构。实时节点模板仍未连通，本次仅验证现有源码与隔离夹具。

## 派生图片与剪辑上传

`function/image-edit-canvas.ts` 及共享 `runner/referenceSheet.ts` 将导出文件交给 `uploadMediaFile`，图片编辑保存／生成只使用其最终远程结果。视频剪辑弹窗用选中结果的 `httpUrl` 打开原片，用 `name` 构造导出名。剪辑结果用 `isCanva:false` 上传，回调仅交付 `assetId`，由 `/asset/v1/nodes/convert` 返回真实视频节点。插入前复核画布和来源，成功后安排落点并连接原片。`function/reverse.ts` 只读取已托管图片，不自动重传本地资源。`function/image-edit-save.ts` 在主图为 Blob/data 等本地地址时直接阻止保存，避免旧警告后继续将本地主图写入参考列表；派生图上传异常也不回写节点或调用成功回调，保留编辑弹窗供用户处理。HTTP(S) 和同源根地址主图均支持。接口字段和场景规则见[公共媒体上传](../engineering/media-upload.md)。

## 下方模型目录选择

四类空任务节点的下方操作区展示上游参考、提示词输入框、按条件显示的模型配置区和发送入口，复用 `PromptSection` 的输入与引用交互。文本模型为 0 或 1 个时，隐藏模型、模式、参数及无模型提示，积分预估和发送入口仍按原有条件展示。详见[文本节点模型配置区显隐](models.md#文本节点模型配置区显隐)。文本操作区输入只更新本地生成草稿，节点正文展示所选生成结果或无结果的手写 prompt；显式打开的生成操作区保持可见，不因正文变为非空而关闭。音频与图片、视频沿用当前提示词输入回写。文本发送按钮现在可点击：先保存画布，再提交 `text_generate` 单任务，按返回的 `jobId` 查询结果；排队和生成期间锁定输入，文本不显示旧执行器的停止按钮。接口与字段见[文本单任务生成](runner.md#文本单任务生成)。音频发送仍禁用，且无模型时显示“暂无可用模型”，不补造候选或默认值。视频节点原有的脑形“智能生成当前视频提示词”按钮及其专属 `video_prompt` 执行链已删除；旧配置即使仍在顶部槽位下发该 ID，前端也会过滤，不重新显示。图片、视频下方发送现与文本共用 Canvas Job 受理和查询；顶部动作仍在旧执行器。`CanvasNodeGenerationControls` 负责规范输入与连线素材展示，文本模式及参数不再由图更新事务改写，`CanvasNodeModelControls` 负责目录选项与控件。两者读取共享目录，不自行请求接口。

操作区草稿写入：文本生成提示词仅保留组件本地状态，发送时进入请求快照，刷新丢弃未发送编辑；空结果文本重新从已有 inputs.prompt 初始化，有结果文本从空草稿开始。其他节点提示词输入、素材绑定、`/` Skill 选择及模型／模式／参数变更更新当前节点并标记 dirty，但不单独启动 `nodes/save` 自动保存；显式保存与后续普通图编辑仍会提交草稿。上游连线、参考节点上传及移除属于图结构编辑，继续自动保存。文本发送前现有显式保存不变；图片和视频沿用原执行链，不额外新增保存请求。此处只调整浏览器自动保存触发时机，不改变节点字段、请求结构或版本规则。

节点操作区 @ 候选从直接入线读取。Entity 按 node ID 引用，名称取节点，主图读取 results[type=main]，不要求主体业务 ID 或为缺失图片补地址。节点提示词、会话和生成请求共用编号名称与范围映射；旧主体 ID 别名不再解析。

本轮验证：`mediaToolbar.test.tsx` 定向运行 1 个文件、20 项通过，其中新增用例覆盖直接图片／视频／Entity 入线、Entity 主视图身份、无结果、无关节点、反向出线及断线后候选更新。`node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 因现有 `useChatReferences.test.tsx` 引用已删除的 `PendingUploadsBar` 报 TS2307；本次修改文件没有报告其他类型错误。测试使用隔离节点数据，未验证登录态真实接口或浏览器中的实际菜单操作。

当前操作区的提示词输入与 AI 对话保持同款格式；普通上游节点在输入框上方以正方形缩略图或类型图标展示，文本也是方形文字图标，悬停展示当前正文。Entity 单独展示主图缩略图、主体名称和「Entity」标识。图片缺缩略图时可使用所选结果的 `httpUrl`，Entity 只使用 main 结果的 thumbnailUrl，视频方卡只使用已有缩略图。悬停时，图片和 Entity 从各自原图 HTTP 地址显示完整预览，视频从所选结果的 `httpUrl` 静音循环播放；缺少有效视频原片地址时不播放。文本预览复用 AI 会话的 `ChatReferencePreview`、浅色卡片样式和内部滚动；预览不显示底部文件名和箭头，没有图片地址的音频只显示名称提示。提示词和模型／发送控件位于同一个无边框区域内；`TaskNodeBottomPanel.tsx` 移除该区域的圆角边框、整圈聚焦光环和左右内边距，仅保留顶部 12px 的内部间距，取消底部重复留白；面板顶端胶囊与底端控件到外壳的间距统一由 `NodeBottomPanel` 的 `p-3.5` 提供（未缩放时均为 14px）。提示词文字与上方参考胶囊、素材卡片左边缘对齐，底部控件容器同步左移，按钮自身内边距保留；外层操作面板的边框、阴影和控件自身键盘焦点不变。`@` 弹窗复用会话的“引用素材”菜单，按“Entity 主体”“添加参考”“音频”显示分组标题，组间不显示横线且保留原有间距，图片和视频同组混排，行内显示缩略图、名称和右侧 Entity 标签／类型图标，键盘操作保留但不展示快捷键提示；候选仍只来自当前节点的直接入线。选中后复用会话编辑器的原子标签，显示图片与名称，不提供独立 X，保留键盘和选区删除；节点提示词保存 `@名称` 纯文本，`media_inputs` 记录来源节点 ID 和正文位置。不同节点可以同名，回读时按 ID 查找连线来源并逐处核对 `@名称`，未绑定的文字不会自动变成标签。节点入口为 `NodePromptReferenceEditor.tsx`，通用显示节点仍来自 `ChatReferenceEditor.tsx`；`/` Skill 和提示词建议仍作用于当前节点草稿。
删除行内标签只删除提示词中的该次 `@`，不会断开上方的素材连线；断线仍通过素材方卡右上角按钮执行。该图标在桌面端默认隐藏且不响应鼠标命中，仅悬停对应素材卡或卡内键盘聚焦时显示；触屏等不支持悬停的设备常显。规则覆盖普通媒体、文本和 Entity 上游卡片，使用 CSS 控制透明度和鼠标命中，卡片布局、禁用语义、事件传播及断线回调保持不变。

本次图标显隐调整核对了 `src/api/canvasConfig.ts` 与[已有模板说明](canvas-config.md#画布节点结构核对依据)，不改变节点字段、结果读取或连接数据。当前模板 GET 被本机代理拒绝（HTTP 000），未核对最新响应；展示验证使用既有组件的隔离样例，不代表真实接口联调；显隐、键盘回调及触屏检查结果见[会话素材卡验证](chat.md#输入区素材卡与消息标签)。

上一轮行内引用改造验证：`mediaToolbar.test.tsx`、`ChatComposerToolbar.test.tsx`、`chatUserMaterials.test.tsx` 共 3 文件 35 项通过；`npm run build` 通过，保留既有大分包提示。当时隔离生产预览的 `canvas-toolbar-smoke.mjs --references` 验证了横向名称标签、`@` 菜单鼠标选中、仅插入一个图片名称标签、删除、截图及刷新；`--reference-cycle` 验证双文件上传、自动连线、保存刷新及逐条断线，均通过。`--text-try` 在既有的“写下描述生成文本”按钮禁用处停止，未到达本次输入断言。全量 TypeScript 检查仍被 `useChatReferences.test.tsx` 对已删除 `PendingUploadsBar` 的 TS2307 引用阻断，本次文件没有其他报告错误。当前节点模板接口匿名请求返回 401「Token 无效」；这些隔离检查不代表真实服务联调。

模型候选按 `/canvas/config/models` 中 `models[].node_type` 筛选，沿用响应数组顺序。模式下拉只列当前模型自身 `capabilities` 的键与名称；无 `capabilities` 时不显示模式，也不由 `/canvas/config` 或素材数量补出。参数直接读取所选模式内的 `params`，无模式时读取模型根层 `params`；参数为空时不渲染入口。切换模型时，保留新模型内可点的当前模式，否则按模式菜单顺序选首个可点项；以新模型所选层的 fixed/default 替换旧参数。切换模式同样采用该模式默认参数，普通参数编辑保留其他已有值。

节点只存以下规范输入（节选，示例值需符合实际目录）：

```json
{
  "inputs": {
    "model": { "id": "byteplus-seedance-2.5", "version": "后端原值" },
    "capability": "text_to_video",
    "parameters": { "resolution": "720p", "durationSeconds": 5 }
  }
}
```

| 字段 | 类型／条件 | 约束 |
| --- | --- | --- |
| inputs.model.id | string；用户选择时取目录 ID | 发送按节点当前原值，不查目录或补默认模型 |
| inputs.model.version | 服务端原值 | 前端不创建、校验或比较 |
| inputs.capability | 可选 string；仅模板包含且用户选择模式时写入 | 无模式时不补字段，视频发送只带已有非空值 |
| inputs.parameters | JSON 对象 | 写当前模式参数；无模式时写模型根层参数，字段映射见[配置说明](canvas-config.md#当前执行与保存边界) |

节点控件展示目录给出的 duration_seconds=-1 与 aspect_ratio=adaptive 选项，明确选择后按原值发送；不触发自动改选。fixed 值只读展示。生成提交不复核模型目录或参数选项；素材引用仍按自身协议处理。

不再创建或读写 canvasModelSelection、imageModel/videoModel、modelParameters 节点镜像。图保存保留规范输入及其他仍在使用的编辑器业务字段，已退役模型输入直接拒绝，不迁移。图往返测试覆盖最新选择、隐藏值、版本透传与有效编辑字段；控件测试覆盖目录缺失和不补造能力入口。完整执行及未迁移的素材路径见[画布配置接口](canvas-config.md#当前执行与保存边界)。

### 操作区外层描边、投影与默认提示

`TaskNodeBottomPanel.tsx` 在现有 `NodeBottomPanel` 上局部覆盖外观：保留 1px 边框并使用 `border-slate-200` 浅灰蓝线框，投影为 `0 16px 32px -8px rgba(15,23,42,0.18)`，形成截图中的柔和下投影。只作用于该操作区，不修改共用外壳、圆角、间距、按钮、字体或其他面板。

可编辑提示词为空时，优先使用原有接口配置 `capabilities[].placeholder`；未配置或为空字符串时按节点类型显示下表默认文案。文案仅用于浏览器占位提示，不写入 `inputs.prompt`、持久化节点或生成请求；已有只读提示保持原行为。

| 节点类型 | 默认占位文案 |
| --- | --- |
| video | 描述你想要生成的画面内容，@引用素材 |
| image | 可直接文字生图，或上传图片输入文字指令对图片进行编辑；输入 @ 引用素材、/ 调用 Skill |
| audio | 输入你的音频创作需求 |
| text | 输入文字生成内容，如：写一条 15 秒短片脚本 |

本次在原容器和现有文案参数上调整，无新增独立界面职责，检查大组件后不另作拆分。当前模板 GET 因本机代理连接失败返回 HTTP 000，未取得最新响应；沿用 `src/api/canvasConfig.ts` 与既有模板说明，不修改 text/image/video/audio 的节点结构，Entity/group 不在此次调整范围内。

本轮验证：`npm run typecheck`、`mediaToolbar.test.tsx` 的 30 项既有交互回归及 `git diff --check` 通过。静态核对四类文案及配置优先顺序，组件回归不等同于截图外观验收；未执行浏览器视觉检查、生产构建或真实接口联调。

### 提示词区域去框与左对齐验证

上下留白补修：内层 `py-3` 改为 `pt-3`，去除底部叠加的 12px，使顶部与底部统一使用外壳的 14px 留白；只调整原容器样式，无新增组件或状态。静态核对 `NodeBottomPanel` 的 `p-3.5`、内层间距及 `git diff --check`；本轮未重跑类型检查、单测或浏览器验收。模板 GET 仍因本机代理失败返回 HTTP 000，本次不涉及节点结构变化。

本次仅修改 `TaskNodeBottomPanel.tsx` 已有容器的样式与职责注释，不新增界面职责，因此不拆分已有大组件；保留 DOM、引用编辑器、事件和状态生命周期。`npm run typecheck`、`mediaToolbar.test.tsx` 的 30 项及 `git diff --check` 通过，静态核对编辑器原有 `padding: 0`，移除外层横向内边距后正文与参考区共用左边界。未执行浏览器视觉检查或生产构建。当前模板 GET 仍因本机代理连接失败返回 HTTP 000，沿用已有类型和样例；不修改节点字段或上传、生成、保存逻辑。

## 独立业务文件与界面边界

节点按钮及节点内控件的执行文件集中在 [function 目录](../../src/page/canvaspage/nodes/function/)。`action.ts` 导入接口控制按钮的业务模块并绑定到各自的 `handlerFile`。预览注册 `preview`，绑定 `previewAction`。新增接口控制按钮需提供 `execute` 或专用 `Toolbar`，在 `action.ts` 配置绑定，并由 `/canvas/config` 的 `node_types[].slots.toolbar` 或对应的 `selection_slots` 槽位引用该动作 ID 才会显示。[prompt-info.tsx](../../src/page/canvaspage/nodes/function/prompt-info.tsx) 同时提供 `prompt_info` 的专用 `Toolbar` 和全部交互事件：打开／关闭、空提示词提示、复制原始文本及系统剪贴板失败提示、阻止弹窗事件传给画布；它由工具栏直接渲染，不调用节点执行函数，也不再使用独立的 `NodePromptInfo.tsx` 文件。

`scope`、`placement` 属于服务端动作定义，本地注册表仅保存 `id/scope/handlerFile`。普通节点绑定 `NodeActionModule`；组和多选按钮（含打组、解组）统一绑定 `GroupSelectionActionModule`，使用同一个组执行上下文，不再按旧工具栏位置分流。组节点按钮经 [GroupActionExecutorContext.ts](../../src/page/canvaspage/nodes/GroupActionExecutorContext.ts) 取得画布状态，点击时执行对应 `handlerFile`；加入会话读取单组或当前普通多选，“解组”复查唯一组目标和只读状态。“更多”菜单及排序子项暂不渲染，原有排序处理模块保留。普通节点不注册顶部 `rename` 动作。

服务端 `actions` 提供动作定义，`slots.toolbar[].action` 和 `slots.try[].actions[]` 引用动作 ID。`slots.toolbar[].label` 为空字符串时以图标形式显示，动作名称仍用于无障碍标签。仅 `divider_before:true` 的非首项渲染分隔线。

例如 `{"action":"preview","label":"","divider_before":true}` 引用 `{"id":"preview","scope":"node","type":"action","placement":"action","label":"预览","icon":"arrows-diagonal"}`。如服务端未提供可选展示字段，前端省略该项展示属性。Entity 同样按 `node_types[id=entity]` 解析工具栏与 Try，实际接口字段和有向连线规则见[Entity 配置绑定](canvas-config.md#entity-在画布上的配置绑定)。

配置的解组图标来自 `actions[id=ungroup_node].icon`，顺序取自 `selection_slots.single_group`。[GroupNodeActionToolbar.tsx](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx) 暂不向共用工具栏传入“更多”菜单；`layout-grid`、`layout-flow`、`layout-column` 的排序处理文件未删除，但顶部没有对应入口。

任务节点与组名的无边框名称及编辑输入框由 [EditableNodeName.tsx](../../src/page/canvaspage/nodes/EditableNodeName.tsx) 共用渲染，不需要后端下发 ID；名称不显示编辑图标。[rename.ts](../../src/page/canvaspage/nodes/function/rename.ts) 处理名称双击／Enter 入口和任务名称输入框的 Enter／Escape；`useTaskNameEditor` 管理任务名称草稿、焦点、名称草稿提交（清空时保存空值），`useGroupNameEditor` 管理组名草稿、提交、取消和失焦保存。任务节点与组节点只连接当前数据和回调；组名在关闭编辑后忽略紧随的失焦提交。只读模式不能打开编辑且禁用输入框，组名 Hook 在编辑中切入只读时取消草稿。`rename-group` 不在操作条动作注册中；接口下发该 ID 时跳过，开发环境提示未注册。

| 业务范围 | 执行文件与职责 |
| --- | --- |
| 预览、下载 | `context.ts` 读取当前节点，`media.ts` 按 `selected_result_id` 和类型取结果，历史预览使用所点视频。`download.ts` 和预览按钮共用[下载流程](../engineering/resources.md#单个媒体下载)。下载使用该素材的 `name`，缺少后缀时补同一结果的 `file_format`，仍无法命名时取 `http_url` 中的文件名。 |
| 执行与后端动作 | `run.ts`、`run-node.ts`、`run-image-edit.ts`；顶部旧动作仍复用 `api.ts` 和既有节点动作接口，节点 `cancel` 已注销。 |
| 图片与视频处理 | `reverse.ts`、`upscale.ts`、`layer-split.ts`、`regenerate.ts`、`video-edit.ts`、`video-extend.ts`、`video-clip.ts`、`video-frames.ts`；待接入动作仍只给出原有提示，不伪造结果。 |
| 编辑与参数 | `image-edit.ts`、`camera-angle.ts`、`lighting-edit.ts`、`rename.ts`、`text-edit.ts`、模型选择与目录参数写入；名称编辑的草稿与焦点由 `rename.ts` 管理，其他组件保留各自弹窗和局部状态。 |
| 画布本地选区操作 | `copy.ts`、`paste.ts`、`delete.ts` 分别处理复制、粘贴和删除事件；调用画布 store 的现有图操作，不注册为顶部按钮。 |
| 参考、样例与资产 | `reference-*.ts`、`prompt-samples.ts` 和绑定文件继续复用现有资源、引用及节点 store。旧版 Veo 参考图弹窗没有打开入口，已移除该弹窗及其专用首尾帧和参考图 Hook。当前生成操作区的素材引用、视频抽帧和预览保持原有行为，见[任务卡片与连线端口](canvas.md#任务卡片与连线端口)。 |
| 富文本命令 | `rich-text/*.ts`；工具栏保留段落样式、加粗、斜体、下划线、删除线、无序列表、有序列表和引用，调用同一编辑器实例；右侧“保存”提交正文。行内代码、代码块、链接、撤销和重做不再提供按钮入口。 |

`function/actions.test.ts` 覆盖节点重命名、选中结果格式、原链接回退、历史视频及无法命名时停止。剪辑和下载均使用结果 `name`，下载不读取节点标题或存储 `url`。模板和验证范围见[素材下载](assets.md#素材下载)。

素材下载通过现有 `toastController` 显示任务通知，标题使用最终下载文件名，长名称省略且悬停可查看全文，正文为“文件下载中…”。获取期间持续显示加载图标；同一任务按通知 ID 原位更新，多个节点各自提示，并沿用 `dispatchNodeAction` 的同节点同动作防重。通知不阻塞画布操作。

- Blob 获取并触发浏览器保存后，正文更新为“已发起保存，请查看浏览器下载列表”，3 秒后消失。
- 获取失败转为直接链接时，显示“已尝试通过浏览器下载 {name}，请查看下载列表或新页面”，5 秒后消失，不误报保存成功。
- 连直接链接都无法发起时，更新为“下载失败，请重试”，保留到用户关闭；动作内部处理错误，避免调度器再弹一条错误通知。

返回方式见[单个媒体下载](../engineering/resources.md#单个媒体下载)。通知状态只在浏览器中维护，不新增任务接口、进度百分比、节点字段或持久化数据。`src/lib/download.test.ts` 覆盖慢速下载、并行、防重、网络／HTTP／响应体读取失败后的回退、发起失败与重试、缺少媒体字段及对象 URL 释放；不证明真实跨域资源可下载或文件已落盘。

本次 `download.test.ts` 与 `function/actions.test.ts` 共 42 项定向测试通过，`npm run typecheck` 通过。首次测试被沙箱阻止 esbuild 子进程，获准重试后通过。隔离 Edge 页面挂载真实通知组件和下载动作，以模拟文件验证加载、原位更新、3／5 秒自动关闭、失败手动关闭、重复点击和 390px 长文件名省略；桌面与窄屏通知顶边均为 64px，页面无运行异常。该检查不覆盖完整画布、真实存储服务或最终落盘，本轮未执行生产构建；新增 `src/lib/download.test.ts` 受现有 `.gitignore` 管理，仅属于本地验证文件。

需要 React 状态的业务文件仍导出对应 `use...` 处理器；组件向其传当前节点数据、状态回调和资源引用。`NodeActionContext`、`Use...Options`、Editor 引用及 Blob URL 均为浏览器运行态，不进入接口或图持久化。接口按钮的本地配置在 `action.ts`，组固定按钮及菜单在 `GroupNodeActionToolbar.tsx`；节点数据不保存按钮对象，显示信息每次从配置读取。

节点模型与参数只写规范 `inputs.model/parameters`；用户选择模式且模板有能力输入时才写 `inputs.capability`；生成器从此输入转换现有任务请求，不维护 `canvasModelSelection`、`imageModel/videoModel`、`modelParameters` 节点镜像。模式不再按素材自动补选，节点参数完整展示规则、保存及未迁移素材路径详见[画布配置接口](canvas-config.md#当前执行与保存边界)。

旧 `asset-picker` 依赖的项目资产列表已删除；`SchemaNodeControls.tsx` 对仍由配置下发的同名字段不渲染控件，保留已有数组输入，避免通用文本控件改写其结构。`function/schema-input.ts` 继续负责其他节点输入字段更新。智能建议通过鼠标或 Tab 被采用时，`function/prompt-edit.ts` 同步更新输入框状态与节点 `prompt`，清除候选并记录使用情况，避免仅在本地显示新提示词。节点挂载及模型配置变化时的 `useEffect` 数据对齐仍由 `TaskNode.tsx` 协调，不属于用户触发的节点事件。

本次去掉迁移时重复保留的旧输入兜底：普通文本域插入函数只接收已经由任务节点规范化的非空用户名，不再接受带 `@` 的第二种入参格式；任务节点编辑字段允许尚未建立的嵌套路径，但已有中间字段若不是对象则报错，不再覆盖为 `{}`；模型参数只写 `inputs.parameters` 的模板字段，未定义参数拒绝写入，已有中间值必须是对象。节点运行态 `inputs` 可缺省，写入函数直接处理其可选类型；这些约束不改变接口图中 `GraphNode.inputs` 必填的定义。

## 已有按钮与实现范围

[动作注册表](../../src/page/canvaspage/nodes/action/action.ts) 每一项由以下字段组成。固定组操作由[组工具栏](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx)绑定。

| 本地字段 | 类型与约束 |
| --- | --- |
| `id` | 必填字符串，匹配服务器动作 ID。 |
| `scope` | 必填，`node` 或 `group`，对应普通节点／Entity 或组动作。 |
| `handlerFile` | 必填业务模块，注册的占位动作可为空对象。 |

### 空节点 Try 的待接入动作

下表记录已有 Try 绑定及示例文案。实际内容、顺序和上游条件取 `/canvas/config`，未接入执行模块的按钮禁用。

| 节点 | 动作 `id` | 文案 | 计划出现条件 |
| --- | --- | --- | --- |
| 文本 | `text_generate` | 写下描述生成文本 | 默认可点击；打开下方操作区并隐藏 Try，配置草稿还在文本上游场景引用此 ID。 |
| 文本 | `write_content` | 自己编写内容 | 默认。绑定独立的 writeContentAction，单选节点并直接进入正文编辑；顶部 edit_text 保留切换编辑行为。 |
| 文本 | `image_reverse_prompt` | 反推提示词 | 有可用内容的图片上游。 |
| 文本 | `video_summary` | 总结这个视频 | 有可用内容的视频上游。 |
| 文本 | `video_shot_breakdown` | 按镜头拆解 | 有可用内容的视频上游。 |
| 文本 | `video_to_script` | 整理成脚本 | 有可用内容的视频上游。 |
| 文本 | `video_reverse_prompt` | 反推提示词 | 有可用内容的视频上游；与图片反推使用不同 ID。 |
| 视频 | `first_last_frame_to_video` | 首尾帧生成视频 | 默认，或上游为文本、图片、音频。ID 与现有同名能力一致，但动作处理尚未绑定。 |
| 视频 | `first_frame_to_video` | 首帧生成视频 | 默认，或上游为文本、图片、音频。ID 与现有同名能力一致，但动作处理尚未绑定。 |

上表保留早期草稿的计划条件；当前实际显示只取真实 `/canvas/config` 的 `slots.try`，其视频 `none` 槽位为 `edit_text`，并未下发两项首帧动作。仅注册动作不会让 Try 按钮出现在画布。接口数据只传动作 ID 和展示字段，不传前端的 `handlerFile`。

下表记录本地处理模块；配置就绪时，实际展示项和顺序由接口槽位决定：

| 按钮 `id` | 显示条件 | 当前行为 |
| --- | --- | --- |
| `add_to_chat` | 配置槽位包含 ID | 点击后通过可取消事件将当前节点加入会话引用；按 nodeId 去重，重复添加仅 toast 提示“节点【节点名称】已经在会话区，不能重复添加”，不调整顺序；选中节点本身不自动加入。会话未就绪或锁定时提示并拒绝；无接收者时保留待接入提示。 |
| `add_group_to_chat` | 单组或多选，选中至少两个组时只展示这一个按钮 | 点击后读取组内直属子节点或当前选中的普通节点，多组时合并两者并按节点 ID 去重，按画布顺序批量加入会话引用；已有 nodeId 保留原顺序，缺少可引用内容的成员跳过并提示。会话中展示和发送的仍是各成员节点，不创建组引用。 |
| `edit_text` | 配置槽位包含 ID | 切换文本编辑，激活文案为“完成”。 |
| `reverse` | 配置槽位包含 ID | 托管可用图片后执行反推任务，回写提示词；缺少图片或失败时提示。 |
| `upscale`、`layer_split` | 配置槽位包含对应 ID | 当前 Mock 展示入口；处理文件保留原有待接入提示。 |
| `regenerate` | 配置槽位包含对应 ID，且来源为 generate | 在原节点旁复制空结果节点，保留生成设置和上游入线，不继承下游出线；原节点及原有连线保留，用户在副本操作区手动发送。 |
| `image_annotate` | 接口槽位引用当前 ID | 图片标注独立于 `image_edit`，处理逻辑待接入；不兼容旧 ID。 |
| `preview`、`download` | 配置槽位包含对应 ID | 解析当前主媒体并预览或下载。 |
| `open_history` | 配置槽位即使包含 ID，当前无执行绑定 | 旧流程版本面板已移除；该动作不执行。 |
| `prompt_info` | 配置槽位包含 ID | 由 `prompt-info.tsx` 的专用 `Toolbar` 打开提示词弹窗；Entity 改读 `按 main → triple → audio 读取的 description`，标题为“主体描述”，复制按钮及成功／失败反馈使用“描述”。空白描述提示“暂无描述”且不回退读取 prompt；普通节点保留原提示词及空内容提示。复制保留原始空白，只读画布仍可查看。 |
| `video_edit`、`video_extend` | 配置槽位包含对应 ID | 创建引用原视频的空白下游，继承可用模型并切到编辑／延长模式；不自动生成。见[视频编辑与延长](#视频编辑与延长下游卡片)。 |
| `run_node`、`run_image_edit` | 配置槽位包含对应 ID | 分别由各自处理文件向后端提交节点动作。 |
| `group_selection` | `nodes` 中可打组的多选 | `group-selection.ts` 调用画布建组，沿用选区与只读校验。 |
| `ungroup_node` | `single_group` 中的解组按钮 | `ungroup.ts` 复核只读状态并解散当前唯一选中的组。 |
| `run_selected_group` | 组配置槽位包含 ID | 按链路执行该组的直属任务 DAG。 |
| `group-layout`、`layout-grid`、`layout-flow`、`layout-column` | 暂不显示 | “更多”菜单和紧凑、链路、单列排序入口暂时隐藏；排序处理模块保留。 |

`GraphActionToolbar` 与专用 `Toolbar` 的浏览器组件属性 `promptKind?: 'description'` 仅用于展示文案：Entity 显式传入 `'description'`，未传时保持普通提示词文案。配套 `prompt?: string` 承载待展示文本，Entity 从 `按 main → triple → audio 读取的 description` 读取并将 null 转为 undefined，不修改原节点。两项均不是新增接口或持久化字段；按钮名称继续读取配置槽位。2026-11-24 的 `mediaToolbar.test.tsx` 与 `function/actions.test.ts` 共 54 项通过；Entity 描述、复制、空值与布局的真实浏览器检查见[画布主体展示](entity.md#画布主体-action-展示)。

本次组批量加入通过 `useChatReferences.test.tsx` 的定向用例检查直属成员、组外节点、无结果成员和重复添加，单项用例通过；`actions.test.ts` 的 30 项组动作注册与执行测试通过，`npm run typecheck` 通过。完整 `useChatReferences.test.tsx` 另有一个上传失败提示用例在本次环境中失败，单独重跑仍失败；该用例不触发组添加事件。测试文件 `useChatReferences.test.tsx` 受仓库 `.gitignore` 的 `*.test.tsx` 规则忽略，当前验证不代表该文件已纳入版本控制。

`ungroup-selection`、`run-group` 与 `rename-group` 不在前端操作条注册中；组解散由 `ungroup_node` 执行，组内执行使用 `run_selected_group`。组名编辑逻辑在 `function/rename.ts`，由名称双击或聚焦后按 Enter 触发。未注册的动作跳过，旧连字符 ID 不转换；旧 v9 Mock 缓存不读取。

普通节点未注册顶部 `rename` 按钮，后端下发该 ID 时跳过该按钮；任务节点及组名都可通过名称双击或聚焦名称后按 Enter 内联改名，F2 不再打开编辑，组名入口不受组节点 `ui.action` 是否为空影响。输入／输出节点继续展示名称，不新增改名入口。[KeyboardShortcuts.tsx](../../src/page/canvaspage/KeyboardShortcuts.tsx) 绑定全局快捷键，分别调用 `function/copy.ts`、`paste.ts`、`delete.ts` 的事件处理。Ctrl／Cmd+C 调用 `copySelected`；Ctrl／Cmd+V 先由 `paste.ts` 处理画布的图片和完整工作流 `paste` 事件，未处理时通过 [useCanvasMediaInput.ts](../../src/page/canvaspage/useCanvasMediaInput.ts) 注册的入口按最后鼠标位置调用 `pasteFromClipboardAt`，副本整体左上角对齐鼠标；鼠标离开后沿用画布内最后位置，从未进入则使用画布中心。Ctrl／Cmd+Shift+V 仅在可编辑画布读取系统剪贴板导入工作流，不安排内部节点副本粘贴。Delete／Backspace 仅由全局快捷键调用一次 `removeSelected`，输入框和只读画布不删除；窗口重新聚焦后，焦点仍在应用内也可删除。画布容器不再处理节点双击聚焦或聚焦 Escape；全局 Escape 清除画布选区。上述操作不经过节点顶部按钮分发；原按钮专用删除确认弹窗已移除，快捷键删除仍写入内部历史。Ctrl+Z 和 Cmd+Z 不恢复画布节点、连线或清单。节点提示词、重命名、AI 输入框与独立标注编辑器保留各自的编辑撤销。

按动作 ID 和 `scope` 匹配槽位，匹配不到的项不展示。`resolveNodeActionList` 和 `resolveGroupActions` 跳过未注册的动作，开发环境按作用域和 ID 仅警告一次。已注册的占位模块仍由各节点按原规则处理。只读时单组按钮禁用，多选操作条隐藏。工具条不读取或写入节点 `ports/ui`。

普通多选、多组与单组由 `GroupNodeActionToolbar` 分别读取[组与多选顶部操作条](canvas-config.md#组与多选顶部操作条)的 `nodes`、`groups`、`single_group`，由 [resolveGroupToolbarActions](../../src/page/canvaspage/nodes/action/resolve.ts) 对配置和默认按钮应用相同的打组、解组限制，再经 `resolveGroupActions` 绑定执行模块。`add_group_to_chat` 共用 `GroupActionExecutorContext.execute` 和 `addGroupToChatAction`，详见[会话引用规则](chat.md#画布选区批量引用)。 多组仅保留首个 `add_group_to_chat`，缺失时回退到默认会话入口。重复项和其他动作均不展示。

## 执行、结果与错误

[dispatch.ts](../../src/page/canvaspage/nodes/function/dispatch.ts) 直接调用运行态按钮的 `handlerFile.execute`，并检查只读、模块是否提供执行方法及同一节点同一动作的执行中状态；完成或失败后释放。该前端防重不替代后端任务幂等或权限校验。`run-node.ts`、`run-image-edit.ts` 主动调用 [api.ts](../../src/page/canvaspage/nodes/function/api.ts)，复用 [canvasGraphActions.ts](../../src/api/canvasGraphActions.ts) 的 POST 请求，透传当前输入；无已保存画布 ID 时提示先保存。仅返回单个节点时先确认响应 `node.id` 与请求目标一致，并拒绝旧 `ports/ui` 字段；失败时不写入画布。`run-selected-group.ts` 在前端按链路调度组内直属任务，不调用已删除的组节点 API 动作。预览和下载由 [media.ts](../../src/page/canvaspage/nodes/function/media.ts) 解析当前主结果；视频结果弹窗仍通过自身选择的媒体打开预览。

服务端动作返回整图时，`function/api.ts` 在响应到达后记录当前节点 ID，完成既有整图校验与保留布局加载后，对实际新增节点调用统一聚焦。整图替换按实际移除的 ID 清理已展示记录，即使节点总数不变或增多，后续明确重新加入原 ID 也能聚焦。同批多个新增只通知一次，画布 Hook 合并同帧目标，测量就绪即按 Toast“查看全部”居中缩放。图片重新生成、姿态与局部编辑、尺寸与视角灯光调整，以及视频重新生成、编辑、延长、剪辑等操作创建新节点时同样生效。完成时原位回写不再聚焦。以回写前而非发请求前的节点为基准，避免把请求期间已加入的节点重复聚焦。没有新增、回写失败或切换画布后的迟到响应不发聚焦；单节点替换及 `run_node` 的生成分流保持原行为。公共 `load` 未增加通知，所以普通加载、手动打组、历史撤销重做不受影响；聊天占位策略不变。详见[新增节点视口聚焦](canvas.md#新增节点视口聚焦)。

本轮只读取运行态节点 ID，不修改 text/image/video/audio/entity/group 的字段、层级、类型或适配。当前模板 GET 被本机代理拒绝，未取得最新响应；结构依据沿用 `src/api/canvasConfig.ts`、[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)及现有完整文本图样例。

整图聚焦补齐验证：`api.test.ts` 7 项及关联动作、聚焦、连接、上传、聊天恢复、Job、分组历史回归共 11 文件／194 项最终通过，TypeScript 与差异检查通过；本轮未重新执行生产构建或浏览器验收。详见[本轮验证范围](canvas.md#服务端动作整图新增聚焦补齐2026-11-24)。

节点协议不再含 `ports` 或 `ui`。图根级和节点级只接受当前字段；`selectionActions`、旧按钮数组及其他多余字段均校验失败，不自动转换。本地创建普通节点、导入素材节点及新组时不写入 `ui`。单节点 API 响应写入前检查节点 ID 与旧字段；画布级 `canvasActions` 的完整对象协议仍保留原有字段。校验入口见 [flowGraphAdapter.ts](../../src/lib/flows/flowGraphAdapter.ts) 和 [graphDocument.ts](../../src/page/canvaspage/graphDocument.ts)。真实后端通过 `/canvas/config` 下发 action 列表和 `slots.toolbar`，不通过节点携带按钮对象。

[框选单个完整组](canvas.md#建组和批量复制)或只框住它的全部直属成员，且没有其他组或组外节点时，松手后只选中该组，直接沿用单击选组的完整工具栏、禁用条件和动作分发。仅单组选中时可以解组。紧凑、链路、单列排序只在恰好选中一个组时作用于整个组；只框选部分组内子节点、同时选中多个组以及组和组外节点混选均隐藏整组工具栏，多选至少两个节点时使用选区会话入口。画布 store 的 `arrangeGroupChildren` 仍保留可选节点 ID 参数，供聊天画布按指定节点排列。

## 验证重点

空节点的图标占位由 `EmptyNodeContent.tsx` 按 `node_types[].icon` 展示，与新建节点入口及名称共用 Tabler 官方名称解析，详见[节点类型图标](canvas.md#节点类型图标)；“试试：”与按钮统一由 `CanvasTryActions.tsx` 渲染，共用容器左边缘并左侧对齐。配置加载中、没有匹配规则、规则动作为空、动作缺少节点级定义、节点已有结果或只读时，提示和按钮均不显示；未登记本地处理器但存在接口动作定义的按钮仍可展示。提示与按钮在节点内一起纵向滚动。

空节点没有 Try 操作区时，图标在占位区域水平、垂直居中，尺寸为 54px；有 Try 时使用 48px 图标及顶部 28% 的位置。`CanvasTryActions` 仅在实际展示时输出 `data-canvas-try-actions`，`EmptyNodeContent` 通过所属 `.canvas-node-shell` 的 CSS `:has()` 条件切换布局，不新增配置订阅或重复匹配规则。四类空节点共用该布局，只读或配置未就绪时也按无 Try 展示。

此次图标布局调整已通过类型检查、Try 定向测试（1 项）及生产构建。独立 Edge 浏览器使用生产 CSS 和源码中的图标 class，在 400×300 的隔离外壳内检查无 Try 时图标为 36×36、中心为 (200,150)，有 Try 时为 24×24、顶部为 84px（28%）；未验证完整画布页面或真实后端。构建仍有部分分包超过 500 kB 的提示。

当前 [CanvasTryActions.test.tsx](../../src/page/canvaspage/nodes/CanvasTryActions.test.tsx)通过静态渲染同时检查图标占位与 Try 区域，覆盖加载中、未配置、规则未命中、空动作、缺少动作定义、正常展示和只读场景的提示／按钮同步显隐，并保留占位图标。它不验证浏览器实际几何对齐、点击交互、生成请求或生成结果；下列记录保留各阶段的验证范围。

本次将 `placement` 改为字符串并保留运行态 `type`，`npm run typecheck` 通过；`function/actions.test.ts` 与 `mediaToolbar.test.tsx` 两个定向文件共 43 项通过。用例检查九个 Try 标记 ID 与常规动作 ID 不重复、普通节点均按 ID 进入 `nodeActionList`，以及图协议不会因为 `placement: 'try'` 拒绝有效的 `ui.action` 引用。当前未接入 `slots.try` 渲染或具体处理模块，因而这些用例不验证 Try 按钮的实际显示与点击。

本次节点内事件收口、复查及移除兜底后，`npm run typecheck` 通过；定向运行 `function/local-events.test.ts`、`function/actions.test.ts`、`function/rename.test.tsx` 与 `mediaToolbar.test.tsx`，4 个文件共 52 项通过。新增用例覆盖任务节点嵌套输入与提示词镜像、组及输入输出节点的单层字段限制、能力参数双写、错误类型拒绝、素材引用增删、智能建议写回节点，以及 `@` 引用插入时保留后续文本。未执行浏览器拖拽、画布绘制或真实后端联调；这些界面事件仍在各组件及 `Canvas.tsx` 中。

本次将“查看提示词”完整交互归入 `function/prompt-info.tsx`：`npm run typecheck` 和生产 `npm run build` 通过；`mediaToolbar.test.tsx` 与 `function/actions.test.ts` 共 42 项通过，覆盖按钮注册、只读查看、无图标回退、空提示词提示、弹窗关闭、复制原始文本、剪贴板失败提示，以及点击／指针／键盘事件不传给画布。隔离生产预览的 `node-shell-smoke.mjs` 通过画布入口和节点工具栏加载检查，无页面异常；该脚本未在浏览器实测提示词弹窗或系统剪贴板，未连接真实后端。构建仍提示部分分包超过 500 kB。

本次本地事件归档及遗漏复查后，`npm run typecheck` 通过；定向运行 `KeyboardShortcuts.test.tsx`、`rename.test.tsx`、`delete.test.ts` 和 `actions.test.ts`，4 个文件共 32 项通过。用例覆盖窗口失焦后返回画布仍能删除、输入和只读保护、Ctrl／Cmd+Shift+V 不触发节点副本粘贴、图片／工作流已处理时不重复粘贴节点、任务名称 Enter／Escape、组名编辑及未注册的顶部按钮 ID。生产构建和隔离生产预览的复验结果见 [画布说明](canvas.md#功能与数据流)；未连接真实后端。

本次移除名称铅笔与 F2 入口后，`npm run typecheck`、`rename.test.tsx` 的 2 项测试和 `npm run build` 均通过；隔离生产预览中的 `group-node-toolbar-smoke.mjs` 与 `node-size-removal-smoke.mjs` 均通过，分别检查组名双击和任务名称双击、无编辑图标、F2 不触发任务名称编辑、Enter／Escape 及画布布局。构建仍提示部分分包超过 500 kB；浏览器检查使用模拟接口，未连接真实后端。

移除本地编辑按钮注册后，`npm run typecheck` 通过；`actions.test.ts`、`mediaToolbar.test.tsx`、`graphDocument.test.ts` 和 `api.test.ts` 四个定向文件共 66 项通过。测试确认 `copy`、`duplicate-node`、`delete` 不再有顶部按钮处理器，图读取拒绝这些 ID；未连接真实后端，也未执行浏览器冒烟。

本次移除旧按钮兜底后，`ui.action` 中的未注册或归属错误 ID 会报错；组固定动作与接口组动作共用画布上下文，配置不再含 `placement`。最终代码的 `npm run typecheck`、五个定向测试文件共 79 项、`npm run build` 和隔离生产预览 `group-node-toolbar-smoke.mjs` 均通过。测试覆盖图读取拒绝错误 ID、单节点响应及 Mock 直接保存拒绝非法按钮、固定解组只作用于唯一选中组，以及有效接口按钮按原顺序渲染；浏览器脚本实际点击固定“解组”和排序项。构建仍提示部分分包超过 500 kB；未连接真实后端。

本次清理后，节点动作单节点响应会校验目标 ID 和按钮协议；图读取与保存会拒绝旧根级 `selectionActions`、按钮多余字段和重复 ID。普通节点与组节点解析器不再静默去重；组编辑区不需要空动作或空执行函数，共用按钮条不再提供无调用方的 `leading` 与偏移属性。执行 `npm run typecheck` 与四个定向 Vitest 文件，后者共 64 项通过；本次未执行构建或真实后端联调。

当前接口按钮展示字段改造执行 `npm run typecheck`、4 个定向测试文件共 73 项和 `npm run build`，均通过。隔离生产预览的 `group-node-toolbar-smoke.mjs` 与 `node-shell-smoke.mjs` 也通过；前者覆盖后端组按钮顺序、文案、图标、分隔线、固定动作及空列表，后者覆盖对象夹具下的节点容器。后续将 `icon` 改为可省略字段：省略时清除本地图标，提示词按钮也不使用组件默认图标；显式 `null` 无效。对应回归覆盖省略图标、`dividerBefore: false`、旧 ID 数组拒绝与 Mock 对象种子。Mock 缓存切换到 `Aideaon.mock-data.v10`，旧 v9 缓存不读取；真实后端尚未联调。

本次把“解组”“更多”及三个排序项改为固定动作后，`npm run typecheck`、4 个定向测试文件共 75 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过。测试覆盖接口 ID 过滤、Mock 新种子及旧缓存清理；浏览器脚本确认旧固定 ID 不重复渲染、组 `ui.action` 为空时仍显示两个入口和三个排序项，并点击“解组”及“紧凑排序”。构建仍提示部分分包超过 500 kB；未连接真实后端。

此前调整“解组”图标与顺序后，`npm run typecheck`、2 个定向测试文件共 38 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过。测试和浏览器脚本确认“解组”带图标并排在“更多”前；浏览器脚本点击“解组”验证原处理文件。构建仍提示部分分包超过 500 kB；未连接真实后端。

此前把组名编辑改为固定入口后，`npm run typecheck`、5 个定向测试文件共 77 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过。Mock 测试覆盖新种子及旧 v9 缓存中 `rename-group` 的清理；浏览器脚本故意从模拟接口返回该旧 ID，验证组操作条不显示“编辑组名”，组 `ui.action` 为空时组名旁铅笔仍显示，点击后可进入编辑。构建仍提示部分分包超过 500 kB；未连接真实后端。

此前删除 `run-group` 后，`npm run typecheck`、4 个定向测试文件共 75 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过。Mock 测试覆盖新种子和旧 v9 缓存清理；浏览器脚本故意从模拟接口返回旧 `run-group` ID，验证按钮不显示，`run_selected_group` 仍显示，`ungroup-node` 点击后仍可解组。构建仍提示部分分包超过 500 kB；未连接真实后端。

[mediaToolbar.test.tsx](../../src/page/canvaspage/nodes/mediaToolbar.test.tsx) 覆盖普通节点按后端顺序与展示字段显示、跳过未注册 ID、分隔线、提示词弹窗、选区槽位切换和图标原样展示；[actions.test.ts](../../src/page/canvaspage/nodes/function/actions.test.ts) 覆盖组接口动作解析、打组、解组与排序处理模块、API 处理文件调用、只读、防重和错误处理；[api.test.ts](../../src/page/canvaspage/nodes/function/api.test.ts) 覆盖单节点响应的旧格式、错误 ID 和未注册动作拒绝；[rename.test.tsx](../../src/page/canvaspage/nodes/function/rename.test.tsx) 覆盖组名编辑；[graphDocument.test.ts](../../src/page/canvaspage/graphDocument.test.ts) 覆盖旧 ID 数组拒绝、按钮对象保存、重复 ID 和错误绑定拒绝。历史 `backend.test.ts`（当前文件已删除） 验证演示组节点完整按钮对象、新缓存隔离与已保存空列表。本地隔离 Edge 用例 `scripts/canvas-selection-handles.browser.test.ts` 使用模拟槽位验证普通多选、单组和多组，打组与解组分别下发 `clock` 和 `scissors`，检查图标随配置切换。

此前删除 `ungroup-selection` 后，`npm run typecheck`、4 个定向测试文件共 76 项及 `npm run build` 均通过。隔离生产预览的 `group-node-toolbar-smoke.mjs` 验证即使接口返回旧 `ungroup-selection` ID 也不显示该按钮，保留的 `ungroup-node` 点击后可解组；Mock 测试覆盖旧缓存中已删除 ID 的清理。构建仍有大于 500 kB 的分包提示，真实后端不在当次验证范围。

此前单排合并执行 `npm run typecheck` 通过、5 个定向测试文件共 77 项通过、`npm run build` 通过；隔离生产预览的 `group-node-toolbar-smoke.mjs` 验证单排组按钮、空 ID 隐藏、普通多选打组和混合选区。构建有超过 500 kB 的分包提示；浏览器脚本使用模拟接口，未验证真实后端是否已把旧组按钮 ID 合入组节点 `ui.action`。

此前针对旧 Mock 演示组只剩三个按钮的截图，执行 `npm run typecheck`、5 个定向测试文件共 77 项及 `npm run build:mock`，均通过。隔离 Edge 在本地 Mock 预览中将 v9 缓存还原为仅有 `run-group / rename-group / ungroup-node` 且无根级旧字段，当时刷新后单排显示 8 个按钮，组节点 `ui.action` 持久化 10 个 ID（含 3 个菜单子项）；该检查不依赖真实后端。

历史入口拆分由 `actions.test.ts` 验证“打组”不在组动作配置中及历史 ID 被忽略；当时的浏览器脚本检查两排按钮。该记录属于改动前版本，当前单排行为以本节上方源码与本次验证结果为准。入口拆分时执行的 `npm run typecheck`、三个定向测试文件共 45 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过；构建仍有超过 500 kB 的分包提示，真实后端未参与该检查。

恢复普通多选的节点数量后，再次执行 `npm run typecheck`、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs`，均通过；脚本在打组前核对“已选中 2 个节点”与“打组”并列，打组后核对组操作按钮。该次未重新运行定向单测，真实后端仍不在浏览器检查范围内。

本次严格校验与冗余分支清理后，`npm run typecheck`、5 个定向测试文件共 73 项、`npm run build` 及隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过。测试覆盖本地新建和导入节点保存、打组初始化、非法运行态按钮拒绝、单组整组排序及节点顶部 ID 过滤；构建仍提示大于 500 kB 的分包，浏览器脚本使用模拟接口，未验收真实后端。

此前移除下方面板协议和模块内重复执行方式配置后，图片编辑由 `action.ts` 的 `image_edit` 按钮直接打开 PoseEditor；若弹窗模块仍在延迟加载，点击会在当前单选节点挂载完成后打开，选区变化时撤销待打开请求。节点 `ui.editor` 必填且逐项校验，旧 `ui.renderer`、`ui.operationPanels` 不再进入接口或 Mock 种子。Mock 缓存键更新为 `Aideaon.mock-data.v9`，旧版本不读取。组选区浮动条只在恰好选中一个组时出现；组与普通节点混选或同时选中多个组时，连计数一起隐藏。此次 `npm run typecheck`、5 个定向测试文件共 74 项、`npm run build`、JSONC 示例解析及隔离生产预览的组工具条脚本均通过；脚本覆盖图片编辑弹窗、普通多选、单组、混选及多组选区。真实后端尚未参与验证。

此前节点与组选区按钮统一按接口 ID 显示，删除各处理文件中的 `isVisible` 与显示上下文；当时仍保留两排组工具栏。该次 `npm run typecheck`、两个定向测试文件共 40 项、`npm run build` 和隔离生产预览的 `group-node-toolbar-smoke.mjs` 均通过；该结果不代表当前单排版本已验证。

## Chat 多结果的主结果选择

图片与视频共用 `selectNodeResult(nodeId, resultId)`。选择时重新读取节点，核对结果类型和 ID，仅更新 `content.selectedResultId`。会话引用、预览、下载和上游生成均根据当前结果取值。缺失或失效的主结果 ID 不会选中数组首项。

## 模型与供应商清理

节点模型、提示词改写选项和图片编辑解析统一使用公共画布目录。模型选择和执行 patch 不再写入供应商字段；旧模型目录参数补全已移除；当前素材驱动补选只从真实目录的可用组合中选择，已有选择由用户操作更新。图片编辑的覆盖、复制、尺寸导出仍保留原处理时序，查询任务结果只提交任务身份，不附带供应商。视频图像参考入口改按所选模型的 image 素材声明显示，时长不再按供应商硬编码校正。

再次复查移除无调用方的 Veo／Minimax 专用时长常量，后续首轮清理确认通用时长和采样数量常量也已无调用方，已删除 `taskNode/constants.ts`；接口模型控件继续展示各模型能力提供的参数。

本次 TSX 修改集中在已有模型数据源、相关副作用和旧面板挂载删除；模型操作区已由 CanvasNodeModelControls 独立负责，没有新增完整业务 JSX 区域，未顺带拆分其他节点职责。

图片编辑和拼图派生文件托管显式 isCanva=false，顶层媒体结果由原前端逻辑回写；接口异常不返回本地文件地址。 协议见[公共媒体上传](../engineering/media-upload.md)。

## 媒体节点高级设置入口移除

`TaskNode.tsx` 删除高级设置按钮、Popover、开关状态和专用导入，下方操作区不再为该按钮保留占位。文本、图片、视频节点均不再自动查询旧节点预设列表，专用选择／创建状态与弹窗已删除；样例、锚点和视频参考处理继续保留，已有节点数据不因界面删除被主动清空。

本次只删除已有界面职责，没有新增业务区域；已检查 TaskNode 的拆分机会，未为已删除的浮层新增组件，也未重构无关区域。验证重点为任意任务节点不请求旧预设接口，以及模型参数、提示词样例和执行入口继续显示。

当前节点预设清理验证：`npm run typecheck`、`npm run build` 通过；排除用户已有 `.worktrees/` 副本后，`nodeCapabilities.test.ts` 与 `nodeSkill.test.ts` 两个文件共 37 项通过。生产预览的项目画布脚本检查文本节点挂载及其他入口，8 个隔离场景均未请求旧预设接口。未验收真实后端；模板接口本轮因网络环境无法取得当前响应。

“添加到会话框”复用 `function/add-to-chat.ts` → `chat/useChatReferences.ts`，保持节点选中后的工具栏及其他展示逻辑。取消选中不移除已加入的引用，移除引用不修改画布选中态；字段与验证入口见[画布引用主动加入](chat.md#画布引用改为按钮主动加入)。

## 配置槽位的当前行为

工具条显示模式由槽位 label 决定：空串为纯图标，动作名称保留作提示及无障碍名称；activeLabel 由配置覆盖。Try 使用当前下划线 ID，text_generate 打开文本操作区，write_content 绑定独立的正文编辑入口，没有 execute 模块的其他动作禁用并提示待接入。节点模型菜单展示 tag，失效选择及手动切换遵循[模型选择规则](models.md#手动切换模型保留模式2026-12-03)。节点参数弹层显示目录中的 -1/adaptive，选中后请求保留原值。字段和验证见[画布配置接口](canvas-config.md)。

## 配置能力提示与首尾帧顺序

节点提示词框使用当前能力的 placeholder。节点下方已移除素材角色下拉框；首尾帧模式使用图片参考卡片顺序，第一张为首帧、第二张为尾帧。参考卡片不再支持拖拽排序；新连接按入线顺序追加，已有画布保存的 `upstreamReferenceOrder` 继续参与展示和提交，避免旧节点的首尾帧对调。连线 `data.role` 仍按来源类型建立和回读，不在此处编辑；提交时 `mediaInputs` 按参考顺序传递，服务端对首尾帧模式的实际解释仍需联调。模式菜单只显示当前模型自身声明的能力；无模式的图片模型只显示模型和参数。

配置接入层不再执行参数、素材或模型资格校验，也不提供配置重试；限制只按目录展示，完整职责及保留的固定动作见[当前前端职责边界](canvas-config.md#当前前端职责边界)。

Try 的文本判定以所选结果正文或无结果的手写 prompt 为准；清空所选正文不回退生成提示词。连线变更会重新匹配全部槽位，固定 action 注册表保持不变。

执行按钮的旧 `validateNodeCapabilityParameters` 调用及无运行调用方的 `getNodeCapabilityDefaultPatch` 已删除，旧 meta 必填／范围规则不再阻止执行或补参数。执行、取消、Skill 分发和必要的图输入结构保护仍保留。

Try 的上游集合来自 `collectCanvasMaterials`，包括入边与规范 `mediaInputs` 引用，并按节点 ID 去重。断线后若显式引用仍存在，Try 继续展示对应素材动作；删除最后一处来源才匹配 none。固定 action 及其点击绑定保持不变。

## 编辑与接口回写的完整节点边界

`schema-input.ts` 只修改当前 inputs 已存在的路径；缺少容器、中间对象或叶子字段时明确报错，不新建对象补字段。TaskNode、GroupNode、IONode 控件直接传当前 inputs，不传空对象替代缺值。`ParamModal` 只编辑图片／视频已有的 inputs.prompt；缺失时显示错误并禁用保存，提交时只更新编辑项，保留期间到达的新数据。已删除字幕旧表单、未使用的 `inspector/forms.ts` 以及默认参数合并路径。

节点 API 动作完整替换响应 node，关系变化需要完整 graph；图片编辑、拼图不得只抽取 results 回写。协议与当前后端限制见[执行说明](runner.md#完整任务节点写回与接口缺口)。本轮 TaskNode 只移除 inputs 的空对象替代，未新增 JSX 或状态职责；参数弹窗已有单一提示词职责，无新增完整业务区域需要拆分。

本轮节点流转回归、构建及真实接口核对范围见[严格节点复核验证](canvas-resource-flow.md#本次严格节点复核验证)。

## 空文本节点由上游自动打开操作区

空文本节点只要存在 `edge.target === 当前节点 ID` 的直接入线，就自动进入下方操作区状态并隐藏节点内的 Try。不再读取来源节点的结果、类型、状态或占位标记：空节点、上传／查询占位、排队、生成中、失败或已有结果的来源均可触发。显式 `inputs.mediaInputs` 引用和间接上游不单独触发。当前文本自身是否为空仍只读取所选文本结果，不把生成提示词当正文；面板出现不代表可以发送，模型和素材条件仍由原有发送校验负责。

实现位于 `useTaskNodeVisibility.ts`，订阅的布尔值只随直接入线的存在与否变化；满足空正文与直接入线条件后，只将现有 `textGenerationOpen` 置为 true。断线、删除或清空上游不把该状态重置，因此面板和草稿继续保留。单选且未拖动时展示，取消选中、多选或正文编辑仅暂藏；再次单选或退出编辑恢复。只读画布不自动开启；生成成功仍按现有逻辑关闭，失败保留重试。面板出现不改变选中节点、不抢焦点、不发送生成请求，发送仍遵守现有模型／素材门禁。

打开状态只存在于当前组件挂载期间，不写入节点或卡片包。刷新后重新按当前内容和入线判断：直接入线仍在则自动打开，已断线则恢复 Try；文本生成草稿同样仅保留在组件内，刷新丢弃未发送编辑；空结果节点从已有 inputs.prompt 回填，有结果节点初始为空；不新增草稿持久化。本次复用独立的 `TaskNodeBottomPanel`，仅增加父节点的显示协调，未新增 JSX 区域或拆分无关存量组件；不修改接口、节点结构、序列化、媒体节点操作区及执行协议。

字段核对依据为 [画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和现有隔离画布样例。2026-11-25 请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 被本机 `127.0.0.1` 代理拒绝，HTTP 为 `000`，未取得当前响应。本次打开判断只读取当前文本的既有正文判空与边的 `target`，不读取 text/image/video/audio/entity 来源的内容字段；不修改 `nodeType/source/groupId/position/size/status/connections/inputs/content` 结构，group 不在此次变更范围。

验证入口：`scripts/canvas-toolbar-smoke.mjs --text-upstream` 在隔离页面覆盖五类空上游直接入线、上游排队／运行／失败、文本上游随后新增／清空正文、面板与 Try 互斥、编辑／选中切换、断线撤销重做、草稿保留及刷新重判，并断言这些操作没有自动生成或查询请求。随后通过自动打开的面板显式发送，验证 422 受理失败后仍可编辑及重试、成功回写后关闭操作区，即使直接入线仍在也不重开，刷新后保留正文。共用内容、Try 与富文本定向单测覆盖读取规则。

2026-11-25 首版（检查上游内容）验证结果：`npm run typecheck`、`npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 及 `git diff --check` 通过。`canvasGenerationState.test.ts`、`CanvasTryActions.test.tsx`、`richTextDocument.test.tsx` 共 3 文件 25 项通过。构建保留既有大分包提示；首次构建／单测因沙箱阻止 esbuild 子进程报 EPERM，授权重试后通过。独占生产预览 `127.0.0.1:8907` 上 `--text-upstream` 通过，截图 `artifacts/canvas-action-bar/text-upstream.png` 已查看。首次新用例纠正了“文本草稿刷新保留”的错误预期，并将来源选择点击移至卡片边角，避开 Entity 主图预览热区；没有为测试修改业务持久化或预览行为。

另行运行原 `--text-try` 时，脚本在文本流程开始前因旧 Entity 输入端口可见性断言失败（实际 `aria-hidden=true`）；未改动无关端口规则，也不将该脚本报告为通过。本次文本手动恢复入口、正文编辑及生成失败／成功已由新专项实际覆盖；未执行完整画布冒烟或真实后端生成，当前节点模板响应仍未核对。

首版生产产物生成于后续并行文本空态图标替换之前；当时 `TextContent.tsx` 及对应画布说明中的图标改动已保留，未纳入首版截图验证范围。

2026-11-25 修正版取消上游有效性要求，只订阅直接入线；删除来源节点查找、结果判断、类型限制及占位过滤。复用既有面板和父级打开状态，没有新增 JSX 职责，无需拆分组件。`npm run typecheck` 通过；Try 与富文本两个测试文件共 19 项通过；`npm run build -- --outDir artifacts/text-incoming-build` 通过，仍有既有大分包提示。独占预览 `127.0.0.1:8917` 上执行 `--text-upstream` 通过，实际覆盖五类无结果来源（含空 Entity ID）、上游 queued/running/error、无入线刷新恢复 Try、断线保留、选中与正文编辑切换、草稿生命周期、生成失败重试／成功关闭和结果刷新。`node --check scripts/canvas-toolbar-smoke.mjs`、本轮四个文件的 `git diff --check` 通过。本轮再次请求当前节点模板接口仍被代理拒绝（HTTP 000），只使用已有协议样例与隔离接口；未验证真实上传过程或后端生成，也未重跑已知受 Entity 端口断言阻断的旧 `--text-try`。

## 上游参考卡片与上传

下方操作区通过 `collectConnectedUpstreamReferenceItems` 展示当前节点的实际入线；只有 Entity 使用带名称和「Entity」标识的横向卡片，其余普通节点统一为 38×38 CSS px 方形缩略图或类型图标，完整名称留在 `aria-label`。各类卡片均不显示名称浮层，也不挂载正文或媒体预览。图片方卡优先读取所选结果的 `thumbnailUrl`，缺失时读取同一结果的 `httpUrl`；视频方卡只读取所选结果缩略图，不把视频地址当图片；Entity 参考卡只读取 main 结果的 thumbnailUrl。音频和仍无可用图片的节点显示类型图标，没有原片时也不弹出内容或名称提示，不做浏览器抽帧或猜测资源地址。生成任务仍使用原来的媒体引用采集函数；文本参考卡仅属浏览器展示，不加入媒体 @ 候选或节点持久化字段。参考卡不可拖拽，`nodrag nopan` 阻止从卡片移动画布节点或视口，图片也禁用原生拖拽；右上角断线按钮和上传入口保留；卡片左上角新增连续序号，样式和边界见上文说明。

视频参考方卡有缩略图时，中央叠加白色播放三角和半透明圆形底，纯展示且不接收指针事件；图片、Entity 等参考方卡不显示。视频缺少缩略图时继续使用原有视频类型图标；叠加标识只作类型提示，右上角断线按钮保持不变。

此前移除卡片拖拽时，`npm run typecheck`、`mediaToolbar.test.tsx` 与 `canvasMediaGeneration.test.ts` 共 34 项通过，覆盖卡片与缩略图禁拖、旧顺序回读和首尾帧请求排序。本次视频标识按 `src/api/canvasConfig.ts`、已有节点样例和当前入线展示路径核对；`npm run typecheck` 与 `mediaToolbar.test.tsx` 23 项通过，覆盖视频有封面时显示播放标识、图片不显示。再次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得最新登录态模板；未执行真实生成或浏览器视觉验收。

`previewUrl: string | null` 仅是 `UpstreamReferenceDisplayItem` 的浏览器运行态悬停资源地址；图片与 Entity 使用原图，视频使用所选原片，地址缺失时为 `null`。可选的 `textContent?: string` 也只用于文本卡悬停正文。两者不属于节点模板、接口结果、画布卡片包或保存字段。

本次连线展示验证：`mediaToolbar.test.tsx` 检查只有 Entity 展示名称，其余类型保持方卡；隔离生产预览的 `--references`、`--text-hover`、`--video-hover` 与 `--drag-hotspots` 均通过，分别覆盖原图引用回归、文案浅色换行预览、真实视频播放及内容区拖动。测试不代表登录态真实素材服务可用；本地模板 GET 返回 401，仍按[现有字段依据](canvas-config.md#画布节点结构核对依据)核对。

本次文本入线展示复核：`mediaToolbar.test.tsx` 与 `canvasMediaImport.test.ts` 合计 38 项通过，覆盖手写正文、所选生成正文、无效选择不回退旧结果、空文本卡和已有媒体入线；`tsc --noEmit -p tsconfig.json` 通过，`git diff --check` 通过。节点字段仍按[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)和已有真实样例读取；当前环境直连模板接口被本地代理拒绝，未核对登录态最新响应，也未做真实服务联调。

本轮视频与 Entity 展示验证：`mediaToolbar.test.tsx` 21 项及会话菜单相关 2 文件 14 项通过，`npm run build` 通过。隔离生产预览 `canvas-toolbar-smoke.mjs --video-hover` 用浏览器录制的 WebM 确认视频悬停后实际播放、静音循环及移开后卸载；`--entity-reference` 确认参考卡与 @ 候选均显示主图缩略图、名称和「Entity」；`--references` 图片引用回归通过。全量类型检查仍只报现有 `useChatReferences.test.tsx` 的 `PendingUploadsBar` TS2307。节点模板匿名请求返回 401，浏览器夹具结果不等同真实视频服务或登录态接口联调。

上一轮方卡恢复验证：`mediaToolbar.test.tsx` 共 21 项通过，当时覆盖文本入线隐藏、音频无图、图片原图与视频方卡封面；`npm run build` 通过，保留既有大分包提示。隔离生产预览的 `canvas-toolbar-smoke.mjs --references` 验证方形卡、悬停原图加载、右上角断线、@ 引用和回读；`--reference-cycle` 验证 120px 操作区换行、上传、断线及刷新，均通过，截图已检查。`node --check scripts/canvas-toolbar-smoke.mjs` 与 `git diff --check` 通过。全量 TypeScript 检查仍仅报现有 `useChatReferences.test.tsx` 对已删除 `PendingUploadsBar` 的 TS2307；当前节点模板接口匿名请求返回 401，未做真实服务联调。

上一轮会话悬停样式对齐：节点方卡仍使用原有缩略图和 `previewUrl`，悬停内容改由 `ChatReferencePreview` 渲染，并复用会话的白色圆角、内边距、阴影与原比例图片，不显示文件名和箭头。`npm run build`、隔离生产预览 `canvas-toolbar-smoke.mjs --references`、`node --check scripts/canvas-toolbar-smoke.mjs` 与 `git diff --check` 通过，悬停截图已人工核对；全量类型检查仍只报现有 `PendingUploadsBar` TS2307。模板接口本轮匿名请求仍返回 401，未验证登录态真实响应。

参考区不显示“上游参考”标题，直接展示方卡与上传加号；空列表时加号仍是可见入口。方卡按操作区宽度自动换行，不横向滚动；素材行不留上下内边距，Entity 按钮、素材行和提示词输入区之间使用 6px 间距。上传和断线保持原有行为；参考卡片排序入口已在后续版本删除。

上一轮横向名称标签布局验证：`npm run build`、隔离生产预览的 `canvas-toolbar-smoke.mjs --references` 与 `--reference-cycle` 均通过；当时浏览器检查了单行素材上下间距、220px 操作区下的多素材换行和无横向溢出，以及原有 @ 引用和断线回读。`node --check scripts/canvas-toolbar-smoke.mjs` 与 `git diff --check` 通过。当前节点模板直连返回 401，本次仅调整展示布局，未更改节点协议。

本次展示验证：`npm run build` 通过（保留既有大分包提示），隔离生产预览的 `node scripts/canvas-toolbar-smoke.mjs --references` 通过标题消失、上传加号可见、参考卡片和刷新回读；`git diff --check` 通过。该浏览器检查使用隔离接口，不代表真实上传联调。节点模板直连请求仍因本机代理无法连接而未取得当前响应；本次没有修改节点结构、字段或保存适配。

上传加号与普通参考方卡均为 38×38 CSS px 正方形；Entity 参考卡高 38px，宽度随名称伸展并受容器限制。加号点击直接打开多文件选择器。允许格式取现有画布上传策略与当前 `connection_rules` 的交集；只读、任务运行中或没有可连媒体时禁用。上传占位进入加载状态时立即显示“占位 → 当前节点”的临时入线；上传成功后在同次图更新中以服务端节点 ID 接续真实入线，参考卡此时才出现，失败则移除临时线。临时边不进保存与节点 `connections`，占位也不进入参考卡。目标被删除或配置已禁止连线时，成功素材保留在画布并提示未连接。

先前横向名称标签与内侧断线按钮已撤回；当前方卡使用 `rounded-md` 外框与右上角独立断线按钮。

本次圆角调整经 `npm run build`、隔离生产预览的 `canvas-toolbar-smoke.mjs --references` 与 `git diff --check` 验证，截图确认参考卡片仍正常显示；浏览器检查使用接口夹具，不涉及节点协议变更。

原“从画布选择参考”入口、专用 Hook、全局状态、顶部退出提示及候选置灰逻辑已删除。上传选择与布局协调留在 `TaskNodeBottomPanel`，卡片展示留在 `UpstreamReferenceStrip`；本次检查组件职责后未增加包装层，未扩大提示词及模型区域。

本次验证：类型检查、生产构建、15 项上传导入定向测试与隔离浏览器 `--references` 专项通过。现有通用脚本的文本 Try 可用性断言失败，完整画布烟测未通过；真实模板与上传接口未联调。

参考方卡不显示左上角六点拖动提示及其专用样式选择器；整张方卡仍可拖动排序。音频和缺少图片地址的节点显示 18px 类型图标，文本不展示；不恢复旧序号。该展示调整不变更节点字段或接口取值。

本轮展示调整的生产构建与 git diff --check 通过；构建仍有既有大分包提示，未重跑浏览器交互回归。

断线按钮位于方卡右上角外侧，点击仍按当前 `edgeId` 断线。

断线按钮样式复验：生产构建、隔离浏览器 --references 的宽高与右上角定位断言通过；构建保留既有大分包提示。本次仅改样式，未重新联调节点接口。

断线按钮的圆角与层级调整已核对组件类名和 git diff --check；本轮未重跑构建或浏览器验证。

角标外移复验：生产构建、浏览器 --references 的正方形及顶部／右侧外移断言通过，截图确认按钮完整显示；git diff --check 通过。

上游参考区上传加号默认使用 bg-muted 背景，与现有 ghost 按钮的 hover:bg-muted 使用同一颜色令牌。已核对公共按钮样式及 git diff --check；此次仅增加默认背景，未重跑构建或浏览器验证。

序号进一步缩小并靠近左下角的样式调整已核对类名及 git diff --check；本轮未重跑构建或浏览器验证。

## 在节点操作区添加 Entity 参考

空任务节点的操作区在参考卡片上方提供“+ Entity”按钮，打开复用的主体列表弹层，可筛选、勾选并点击“添加并连接”。按钮只在当前 `/canvas/config` 的 `connection_rules` 明确允许 `source: "entity" → target: 当前节点 kind` 时渲染；配置未就绪、缺少该规则或 `allowed` 不为 `true` 时不展示。已展示的按钮在只读或节点运行中禁用；提交时再次核对配置。选择期间不修改画布，成功后关闭弹层；接口失败保留选择并显示错误。

`TaskNodeEntityPicker` 每次将所选 entityIds 批量转换为新节点，在当前节点左侧布局并建立 Entity 入线；不复用画布中同主体节点，不按主体业务 ID 匹配返回值。节点、连接和撤销历史仍一次提交，异步作用域与连接规则保留。主图读取 results[type=main].thumbnailUrl。

验证：`canvasResourceNodes.test.ts` 的 6 项测试通过，覆盖批量乱序回执、原子连线、参考展示、保存引用、撤销、配置拒绝和已有节点复用；`npm run build`、隔离生产预览 `canvas-toolbar-smoke.mjs --references` 与 `git diff --check` 通过。浏览器检查分别验证配置禁止 Entity 入线的音频操作区没有按钮、配置允许的视频操作区按钮可点击且弹出列表，以及原有参考上传和刷新回读；接口响应使用夹具。全量 `npm run typecheck` 仍被现有 `useChatReferences.test.tsx` 对已不存在的 `PendingUploadsBar` 导入阻断，本次改动没有产生其他类型错误。真实配置及节点模板因本机代理无法访问，尚未完成在线联调。


### 文本 Try 与正文编辑互斥

`text_generate` 注册到已有 `textGenerateAction`，点击只单选目标节点、隐藏 Try 并打开下方生成操作区。用户填写描述后点击发送，继续使用 [文本单任务生成](runner.md#文本单任务生成) 的提交、幂等、Job 查询与结果回写链路。打开 Try 本身不提交生成或启动轮询。

`write_content` 注册独立的 `writeContentAction`，通过 `openTextEditor` 明确进入正文编辑，不复用顶部 `edit_text` 的编辑开关。进入编辑只暂时隐藏生成操作区，保留此前打开状态和提示词草稿；退出编辑后，已打开的生成操作区恢复，重新选中仍可继续填写和发送。单独从手写 Try 进入编辑不会额外设置生成交互的打开状态；退出后正文仍为空时，按空节点规则直接显示操作区。编辑期间即使正文为空，Try 也保持隐藏。经 Try 进入编辑后，退出空正文编辑也不恢复 Try，有正文则按现有正文规则展示。点击隐藏状态由共用 Try 组件维护，拖动、取消选中和再次选中不会重新露出 Try；刷新重新挂载后按内容和配置判断初始入口。

文本预览双击通过 `TaskNode` 的独立回调检查操作区实际可见条件及所属节点内实际挂载的 `data-canvas-try-actions`：任一显示时静默结束，不进入正文编辑、不切换面板，也不增加提示；两者都未显示时沿用原双击编辑。操作区渲染与双击门禁共用 `isBottomPanelVisible`，不单独按历史 `textGenerationOpen` 判断，避免面板隐藏后仍被限制。首击选中使操作区显示后，后续双击同样受限。显式“自己编写内容”及其他编辑动作仍直接进入编辑；提示词输入、节点选中／拖动、正文选择／复制／滚动不作修改，只读检查及正文自动保存、Escape 提交退出沿用现有逻辑。

2026-11-25 操作区显示时禁止双击验证：`npm run typecheck`、Try 与富文本两个测试文件共 19 项、`npm run build -- --outDir artifacts/text-doubleclick-build`、脚本语法检查及本轮文件的 `git diff --check` 均通过。独占生产预览 `127.0.0.1:8918` 的 `--text-upstream` 通过，覆盖五类来源自动打开、已显示面板时双击不进入编辑、从未选中状态首击显示后双击仍被拦截、草稿保留、断线／撤销重做、生成失败重试、成功收起后在同次挂载中恢复正文双击及刷新回读。`--text-try` 同步更新了手动打开时的拦截断言，本轮未重跑其已知的 Entity 端口前置阻断。

本次仅复用父节点已有面板显隐条件，修改双击回调及子组件附近说明，无新增 JSX 区域，无需拆分组件，不修改节点数据或保存协议。text 字段依据仍为 `src/api/canvasConfig.ts` 与[节点结构核对依据](canvas-config.md#画布节点结构核对依据)；当前模板请求再次被本机代理拒绝（HTTP 000），没有核对实时响应。构建有大分包及 `canvasJobs.ts` 同时静态／动态导入提示；浏览器使用隔离接口，不代表真实后端联调。

本次检查了组件职责：Try、正文和下方操作区已分别由独立组件承担；`TaskNode` 仅增加跨区域选区与显隐协调，不新增 JSX 业务区域。状态留在节点组件，不写入节点协议或持久化包。结构依据为 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)及现有画布冒烟 text 样例：task/text/generate、groupId、position、size、status、connections、inputs、content 的层级和类型均保持不变。2026-11-22 请求当前 node-templates 时本机代理 127.0.0.1:9 拒绝连接，未核对到当前响应。

本次验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/function/actions.test.ts src/page/canvaspage/nodes/CanvasTryActions.test.tsx src/page/canvaspage/runner/canvasGeneration.test.ts --maxWorkers=1 --minWorkers=1` 共 35 项通过。Try 本地测试的旧正文夹具更新为 `inputs.prompt`；该测试文件仍受现有 Git 忽略规则影响。生产构建通过，保留大分包提示；隔离生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过，覆盖双击、手写空编辑、生成入口、单次提交、Job 查询和结果保存。该轮预览只读 prompt 的断言已由后续正文与提示词分离修改替换，当前规则见[文本正文](canvas.md#文本正文与生成提示词)。类型检查仅报告现存 `useChatReferences.test.tsx:7` 对已删除 `PendingUploadsBar` 的 TS2307 引用错误；未运行全量单测或真实生成服务联调。


后续正文分离交付：文本操作区提示词使用组件内独立草稿，刷新不恢复；只有点击发送才作为生成请求的 inputs.prompt。节点正文展示所选生成结果或无结果的手写内容，手写和结果编辑均沿用自动保存。字段、回读和本轮 53 项定向测试及浏览器验证范围见[文本正文](canvas.md#文本正文与生成提示词)。


文本任务 `status` 成为 success 时关闭下方操作区，仅展示所选生成结果；失败不自动关闭。此切换只改变组件内状态，不持久化操作区草稿。文本右下角缩放结束及方向键调整后经 `saveTextNodeResize` 调用既有画布保存入口，尺寸仍由 React Flow → persistedSize → GraphNode.size 的原链路写入，见[节点尺寸](canvas.md#节点尺寸与文本拖拽)。

失败文本在刷新后单选会直接打开下方操作区，再次主动发送时保持面板挂载。已停止的查询从本地 Job 日志恢复错误展示，不继续轮询；操作区不显示提交中文案或重试按钮。参数和参考素材的复查约束见[生成链路复查](runner.md#生成链路复查参数参考与刷新)。

## 任务状态与卡片拖动

文本、图片、视频节点的拖动能力与任务状态独立：空白、提交等待、排队、生成中、成功、失败、取消及请求异常均保留节点拖动。`GenerationErrorContent` 不再将整块错误区标为 nodrag，标题、消息和内部留白均交给 React Flow 起拖；select-none 避免鼠标拖动变成正文选择。overflow-y-auto 保留内部滚动、高度、宽度和换行规则；滚轮由 `nodes/nodeWheel.ts` 在捕获阶段按边界判断，不再使用 nowheel 无条件拦截。无溢出或到达滚动方向的边界后允许画布平移，Ctrl/Meta 滚轮放行给画布缩放入口；共用此组件的 Job 失败占位同样生效。错误区不再提供鼠标划选文字，以满足从错误文字直接拖动卡片的交互。

生成蒙层保留 pointer-events-none，不截获拖动事件。输入框、下拉菜单、按钮、媒体控制及尺寸手柄仍隔离各自操作，不能为恢复卡片拖动而批量删除控件 nodrag。只读画布继续沿用权限限制；未修改节点数据或持久化结构。本次只修改已有独立错误组件，不需要进一步拆分 TaskNode。

节点结构核对沿用真实失败回执、现有模板类型及当前渲染链；2026-11-24 再次请求 node-templates 返回 401「Token 无效」，未取得最新登录态响应。本次没有新增或改名任何协议字段。

## 空视频默认选择与 Try 模式切换

选中空视频节点时，`CanvasNodeGenerationControls` 保留有效已有选择；素材数量或类型变化后同样优先保留当前模型及模式，当前模式失效先在同模型内补选，整个模型不可用时才跨模型匹配，见[节点连线保留可用模型](models.md#节点连线保留可用模型2026-12-16)。新建节点仍由模板与 `/canvas/config` 的明确默认值初始化；用户切换模型时保留目标模型内可点的当前模式，否则按模式菜单顺序补选；两种情况都写入目标层默认参数。无 `capabilities` 的模型展示根层参数。

`text_to_video`、`first_last_frame_to_video` 和 `first_frame_to_video` 均绑定 `function/video-generation-mode.ts`。按钮 action ID 作为当前模型 `capabilities` 的 key；当前模型支持时沿用，否则仅使用 `/canvas/config` 为该动作明确给出的 `default_model`，不取目录首个匹配模型。点击后更新模型、模式及该层默认参数，保留提示词、素材和模型版本，并选中节点显示操作区；不自动提交。无可用模型时提示错误并保留输入，只读和排队／生成中不切换。

字段映射仍遵循[模型配置](models.md#节点模型层级与提交原值)；没有新增节点或持久化字段。2026-11-24 当前本机代理的 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401「Token 无效」，未核对最新登录态响应。本次按 `src/api/canvasConfig.ts` 和既有视频样例核对 task/video、source、groupId、position/size、status、connections、inputs、content 的边界；只改变运行态 inputs 的选择，不改身份、布局及结果适配。

拆分检查：继续复用现有模型控件，独立动作文件承接两个 Try 的共同职责；未添加新的 JSX 区域，无需拆分 TaskNode。

本次验证：`node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；定向执行 `VideoGenerationMode.test.tsx`、`CanvasNodeGenerationControls.test.tsx`、`CanvasTryActions.test.tsx`、`function/actions.test.ts`，4 个文件共 34 项通过。新增集成用例使用真实 Store、Try 注册和模型控件，覆盖空视频无默认配置时初始化、排除其他节点类型、按目录首个匹配切换两种能力、默认数字／固定布尔值写入、保留提示词与版本、重渲染保留选择。测试文件遵循现有忽略规则，未强制加入 Git。首次沙箱执行被 esbuild 子进程权限阻断，获准在沙箱外重跑后通过；未运行浏览器端到端和真实生成服务。


## 所有节点点击 Try 后统一隐藏

文本、图片、视频、音频与 Entity 共用 `CanvasTryActions`：点击任一可执行按钮后，立即隐藏“试试：”及全部 Try 按钮，再执行原动作。异步动作失败也保持隐藏；未接入的禁用按钮不能触发隐藏。只影响当前节点，顶部 action 不受影响。

Try 列表不再标记 nowheel，改用与文本正文相同的边界规则：内部仍可沿滚轮方向滚动时只阻止传播，保留原生滚动；无溢出、到达边界、纯横向滚轮或 Ctrl/Meta 滚轮交给画布。只改变滚轮分配，按钮点击、禁用、拖动隔离与显隐状态保持原样。实现与验证范围见[节点内部滚轮与画布视口](canvas.md#节点内部滚轮与画布视口)。

隐藏标记是组件局部状态，不加入节点、Store 或持久化卡片包；当前挂载期间重渲染、选区变化、编辑／生成面板切换以及错误态切换都不恢复。刷新或离开画布后重新挂载时，仍根据内容和配置重新决定初始入口。TaskNode 始终挂载共用组件，通过 `hidden` 传入失败和文本编辑／生成时的临时隐藏条件，避免卸载丢失点击状态。文本生成面板取消选中时仅隐藏，重新选中仍可继续填写和发送。

组件拆分检查：显隐职责集中在已有 CanvasTryActions；TaskNode 仅传递临时隐藏条件并保留生成入口状态，没有新增独立界面区域，不拆分其他业务。Entity 已直接使用共用组件，无需单独修改。

2026-11-24 当前 node-templates 请求返回 HTTP 401「Token 无效」，未核对最新响应。依据 `src/api/canvasConfig.ts` 与[模板说明](canvas-config.md#画布节点结构核对依据)检查 text/image/video/audio/entity 边界，本次不更改 nodeType、kind、source、groupId、position、size、status、connections、inputs、content 或结果字段；只新增浏览器组件状态。

本次验证：TypeScript 检查通过；`CanvasTryActions.test.tsx`、`VideoGenerationMode.test.tsx`、`function/actions.test.ts`、`mediaToolbar.test.tsx` 共 4 文件 62 项通过，覆盖五类节点点击隐藏、禁用按钮、节点间隔离、临时显隐后不恢复，以及两个视频 Try 的模型切换。生产构建通过（仍有大分包提示）；独占本机生产预览执行 `canvas-toolbar-smoke.mjs --text-try` 通过，实际验证文本手写退出、生成入口、切换选区、提交和结果回写。接口均为隔离夹具，不代表真实后端联调；未运行完整画布冒烟。测试文件沿用仓库忽略规则。


### 正文编辑后恢复已打开的文本生成操作区

`TaskNode.startTextEditing` 不再清除 `textGenerationOpen`，只初始化正文编辑草稿。传给 `TaskNodeBottomPanel` 的 `visible` 在文本编辑期间为 false，保证正文编辑与生成操作区互斥；退出编辑后依据正文是否为空、原打开状态和单选条件展示。生成提示词仍由原组件状态持有，不被正文编辑覆盖。任务成功回写仍关闭生成操作区；手写入口没有打开过生成交互且不存在直接入线时，退出后正文仍为空则显示操作区，正文非空则隐藏。Try 的点击隐藏状态不受此切换影响。

本次只调整现有界面状态与展示条件，不新增组件、Hook 或节点字段。检查了大组件中涉及的职责，仍由 TaskNode 协调正文与独立底部面板，没有新增可单独拆分的业务区域。2026-11-24 当前 `node-templates` 请求返回 HTTP 401「Token 无效」，未核对最新响应；依据 `src/api/canvasConfig.ts`、既有 text 模板和脚本样例复核 task/text/generate、groupId、position、size、status、connections、inputs、content 边界，这些字段及结果适配均未更改。

当前双击限制后的回归入口：`canvas-toolbar-smoke.mjs --text-upstream` 检查自动打开面板后双击不进入编辑、从未选中状态连续双击也被拦截、草稿与面板保留，以及生成成功收起面板后在同次挂载中恢复双击编辑。`--text-try` 的手动打开场景同步改为检查双击被拦截，原手写入口退出检查仍覆盖未曾打开生成面板的路径。显式编辑入口的暂藏／恢复逻辑未修改；下方正文编辑后恢复记录为此前版本验证。

验证结果：新增浏览器断言在修复前产物上于退出编辑后的面板恢复检查失败；修复后生产预览执行同一 `--text-try` 用例通过，覆盖两种正文状态、保留提示词、继续输入及单次提交／查询／回写。TypeScript 检查通过；`CanvasTryActions.test.tsx`、`function/actions.test.ts`、`mediaToolbar.test.tsx` 共 3 文件 60 项通过；生产构建通过，仍有原有大分包提示。浏览器使用隔离接口，未执行完整画布冒烟或真实后端联调。

## 重新生成：复制空结果节点

重新生成抽帧图片时，新副本自动继承原视频入线，即使当前配置不允许手动从视频连到图片。其他方向仍按配置校验，详见[视频抽帧的自动连线](canvas.md#视频抽帧的自动连线)。

### 新节点仅保留上游连线（2026-12-10）

本轮仅调整 `src/stores/canvasStore.ts` 的 `regenerateNode`：保留原节点、原有边及其 ID，副本复制上游入线并清空 outgoing；原出线不再参与复制、完整性或可连接性检查。保留提示词、素材引用绑定、模型参数、组归属与手动发送时序。`createVideoDownstream` 已只创建原视频到新节点的入线，本轮保持实现，仅补充已有上下游时的回归验证。不涉及 TSX 业务组件或 JSX 职责调整。

结构依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 及[节点结构核对依据](canvas-config.md#画布节点结构核对依据)。逐项核对 text/image/video/audio 的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content`：模板 task/generate、group_id 为 null、坐标与尺寸可空；运行态沿用既有布局和分组适配。连接容器为 incoming/outgoing 数组，引用 id/role 为 string、order 为 number 或 null；本轮将副本 outgoing 明确设为无连接的空数组，不改字段名、类型、结果协议或模板占位清理。引用绑定仍由 inputs.media_inputs 保留，React Flow 边、运行态 connections、graphNode 基线和保存结果同步一致。2026-12-10 请求当前模板网关因本机代理连接失败返回 HTTP 000，未核对当前在线响应；上述依据为已有样例，不能据此声称已与最新接口一致。

实际验证：

- 修改前，新增／调整的回归复现 6 项失败：四类副本多出下游边，以及 0／2 条入线时被无需复制的出线规则阻止；视频编辑／延长回归已通过。
- 修改后执行 `node node_modules/vitest/vitest.mjs run src/stores/canvasStore.grouping.test.ts src/stores/canvasStore.videoDownstream.test.tsx src/page/canvaspage/nodes/function/actions.test.ts`，共 80 项，79 项通过、1 项失败。两个 Store 文件分别 30／15 项全部通过，覆盖四类副本、无上游／多个上游、角色及句柄、原边保留、原下游不变、视频原结果保留、持久化回读和撤销重做。动作文件 34 项通过，重新生成与两个视频动作的映射及手动发送检查通过；唯一失败为既有 `resolveNodeMedia` 精确对象断言未包含当前返回的 `details`。该测试 mock 了 canvasStore，媒体解析源码与 HEAD 一致，本轮未修改其断言或实现。
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过。首次沙箱运行因 esbuild 子进程 `spawn EPERM` 未启动，后续在获准的沙箱外执行得到上述测试结果。
- `canvasStore.videoDownstream.test.tsx` 仍为现有 Git 忽略的本地测试，未修改忽略规则。本轮未执行全量单测、生产构建、浏览器点击或真实后端保存／生成联调；保存回读验证使用现有图序列化与 Store 加载入口。

`function/regenerate.ts` 调用 `canvasStore.regenerateNode`，支持 source 为 generate 的 text、image、video、audio 任务节点。复制事务完成后返回新节点 ID，按钮只负责复制，不调用发送或审核入口。副本沿用空节点操作区，用户确认提示词、模型与参数后手动发送。音频同样只创建副本，点击重新生成不再提示未接入；音频模型与发送接口仍受现有能力限制。原节点保留，副本选中并使用现有画布聚焦机制。只读、排队／运行中、模板未就绪、关系未完整加载或当前规则禁止复制连线时整次拒绝，不留下节点或部分连线。

字段依据为用户于 2026-11-24 提供的当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 完整响应，并对照 `src/api/canvasConfig.ts`。四类普通任务都是 task/generate，版本 0，status 为 idle/null/null，selectedResultId 为空字符串；模板连接、素材与结果数组中的空身份对象仅为结构占位，不复制为实际素材。Entity 的 results 和 groupData 不进入此普通任务动作。

| 字段／边界 | 副本处理 |
| --- | --- |
| node.id、React Flow id | 同一新安全 UUID；边另建独立 UUID |
| version | 使用当前模板的 0；模型 version 保留原值 |
| nodeType/kind/source/name | 保留当前任务类型、来源及名称 |
| groupId、parentId | 保留原组归属；未分组仍为 null／无 parentId |
| position | 原节点 x 加实际展示宽度及 80 画布单位，y 不变；组内使用相对坐标 |
| size、persistedSize | 保留当前协议外框；运行态测量重新建立，不从旧媒体像素尺寸补值 |
| status.state/jobId/error | 重置为当前模板的 idle/null/null；保留其他扩展，删除旧 progress/runId |
| inputs.prompt/skills/model/capability/parameters | 保留当前值，包括 false、0、null 和未展示的扩展 |
| inputs.mediaInputs | 深拷贝保留原引用数组；来源节点 ID、类型、名称、正文范围、重复引用及业务槽位均保留，不替换为副本 ID |
| content.selectedResultId/results | 分别为 ""、[]；其他 content 扩展保留 |
| isAssetRegistered、referenceImages、assetInputs、anchorBindings、poseReferenceImages、poseStickmanUrl、poseMaskUrl | 若存在于节点顶层、inputs 或浏览器 data，则删除这些已知素材字段 |
| 浏览器 jobId/taskId/videoTaskId/generationError/runToken/logs/museTaskId/museSessionId | 不继承；taskId 或 videoTaskId 从新的 status 投影为空，lastError 同步为空 |
| 其他服务端与浏览器扩展 | 按用户确认保留；sampleCount、imageEditSize、镜头与灯光设置不因素材清理丢失 |

从当前 React Flow 边只复制 `edge.target === 原节点 ID` 的上游入线，将 target 替换为副本 ID，保留来源、句柄和角色。副本的 `connections.outgoing` 初始化为空，仅检查待复制入线的完整性与可连接性，并按原相对顺序为副本入线编号；原节点和原有连线保留，不新增副本到原下游的连线，也不重排原下游入线。随后一次生成两端 connections，并同步运行态与 graphNode 基线。组框仅按现有 contain 规则扩大以容纳副本，整个操作记录一次撤销。节点、边和历史通过同一 store 事务进入现有自动保存链路，不占用剪贴板。

`mediaInputs` 与提示词一同深拷贝，编辑器按现有来源身份及正文范围恢复引用标签；保留连线仅能恢复上游参考，无法代替正文绑定。旧版本已清空并保存的绑定不会按名称猜测补回，可从仍保留完整绑定的原节点重新生成。副本不继承出线，原下游不会增加一个尚无结果的来源。结果与引用协议仍见[执行](runner.md)。

验证使用 `canvasStore.grouping.test.ts` 的四类节点样例和拒绝场景，覆盖身份、字段、非素材扩展、组归属、两端连接、保存与 JSON 回读、撤销重做及失败不产生部分副本；当时的 `function/actions.test.ts` 检查仅复制行为，已由下述自动发送验证更新。2026-11-24 `npm run typecheck`、上述两个定向文件的 53 项测试及 `git diff --check` 通过。首次测试被沙箱禁止启动 esbuild 子进程，允许本地测试执行后通过。用户提供的模板用于结构核对；未执行生产构建、浏览器交互或真实后端生成／保存验收。

## 删除素材后的选择联动（2026-11-25）

删除参考卡连线或上游节点时，共享连接维护同时移除该来源的显式 `mediaInputs`，包括同一来源占据的多个槽位；操作区立即按剩余计数重新匹配。节点联动测试实际调用 `deleteEdge/deleteNode/undo/redo`，核对槽位、模式与参数恢复，避免仅改展示计数而让提交继续带已删除引用。详见[引用清理](canvas.md#删除引用与模型联动复查2026-11-25)及[验证结果](models.md#三处联动复查2026-11-25)。

## 全能参考优先验证（2026-11-25）

本节保留当时的验证记录；2026-12-16 起节点素材变化按[保留可用模型规则](models.md#节点连线保留可用模型2026-12-16)处理，不再主动重排有效选择。

节点自动选择与首页、画布聊天共用 `findAvailableModelSelection`。真实菜单回归验证一个图片槽位即可跨模型选全能参考、其他可用模式仍能手选、面板重新挂载保留手选参数、增加槽位重新优先全能、手动换模型采用目标模型全能，以及删除全部后按 list 选择空素材模式。素材与有效选择同时恢复时保留历史快照，撤销／重做不会覆盖恢复的首尾帧及自选参数。只改选择值与组件 ref，不改节点结构；当前模板 GET 因本机代理不可达（HTTP 000），字段沿用 `src/api/canvasConfig.ts` 和既有样例，未核对在线响应。两处 TSX 沿用既有菜单与协调组件边界，没有新增可独立拆分的 JSX 区域。


### 副本落图后自动发送（2026-11-25）

历史行为，已由下文“副本手动发送”取代；本节仅保留当时实现及验证记录。

复制清理字段、位置、连线及撤销规则不变；`regenerateNode` 同步完成图事务后返回新 ID，`regenerateAction` 使用该 ID 调用现有 `runAction.execute`，并传入浏览器调用选项 `saveSnapshot: true`。不从选区查找副本、不沿用原节点提示词草稿，也不调度整张图。文本、图片、视频立即显示“提交中”，冻结点击时的输入及画布快照，保存本次副本和相关连线并确认版本后自动发送，不等待后续无关编辑的保存。音频同样调用发送处理器，当前会显示“当前节点没有已接入的生成接口”，不臆造音频 API。

动作等待发送受理／失败，沿用 dispatcher 的同节点同动作防重。复制失败不会发送；发送失败不回滚副本，沿用现有错误提示与节点错误展示，用户可修改副本后重新发送。字段依据沿用用户提供的完整模板；2026-11-25 再次请求当前模板被本机代理 127.0.0.1:9 拒绝，未取得当日在线响应，本次不变更节点协议。

本轮验证：`npm run typecheck` 通过；`actions.test.ts`、`canvasStore.grouping.test.ts`、`canvasGeneration.test.ts` 三个定向文件共 81 项通过，覆盖副本先入图再发送、新 ID 定位、复制失败不发起请求、发送期间重复点击、发送失败保留副本及音频提示。`git diff --check` 通过。首次检查发现新增测试使用了当前 Vitest 不支持的断言方法，已改用现有断言并重新通过；未执行生产构建、浏览器交互或真实生成请求。

### 本次提交时序优化验证（2026-11-25）

`npm run typecheck` 通过；`canvasSaveQueue.test.ts`、`canvasGeneration.test.ts`、`actions.test.ts`、`canvasStore.grouping.test.ts` 共 4 文件 88 项通过，`mediaToolbar.test.tsx` 25 项通过，合计 113 项。覆盖快照保存完成即发送、后续队列不阻塞当前请求、保存与受理期间不并行覆盖、提示词／上游素材／连线变化不影响点击快照、版本回填、失败解除提交状态、保存中删除或切换取消、受理中切换仍登记原作用域，以及卡片“提交中”和按钮禁用／加载提示。首次界面断言假设底层按钮保留 aria-busy，实际共用组件会按 loading 属性覆盖它；本次改为核对真实可见加载图标、禁用属性与无障碍名称，没有修改无关的共用按钮。

`git diff --check` 通过。新增队列测试和现有生成测试仍受仓库 `.gitignore` 忽略，文件存在于工作区且已执行，未修改跟踪规则。没有执行 production 构建、完整浏览器冒烟或真实服务保存／生成联调；不能据此承诺实际网络延迟。当前模板仍不可达，沿用前述用户提供的真实样例。实现与浏览器状态字段说明见[执行时序](runner.md#重新生成的提交状态与输入快照2026-11-25)及[保存队列](canvas.md#重新生成的快照保存时序2026-11-25)。

## 视频编辑与延长下游卡片

`function/video-edit.ts` 与 `function/video-extend.ts` 调用 `canvasStore.createVideoDownstream`。点击已有结果的视频节点后，从视频空白模板创建一个新节点，以原节点右侧（原节点展示宽度 + 80 个画布单位）、相同纵坐标为首格锚点；连续操作一行两个向下追加，右侧受阻时在原列向下避让，旧节点保持原位，规则见[统一摆放](canvas.md#新增节点统一摆放)。组内节点沿用原父组和相对坐标，只扩张组框容纳新卡片。新节点单选，下方操作区自动展示原视频引用；原节点的输入和结果保持不变。点击仅准备下游，用户填写需求后主动发送。

| 按钮动作 | 新节点 `inputs.capability` | 模型及参数 |
| --- | --- | --- |
| `video_edit` | string，固定为 `video_edit` | 优先使用原 `inputs.model.id` 对应且支持此能力及一个视频素材的模型，否则按模型目录 list 顺序取首个适用视频模型 |
| `video_extend` | string，固定为 `video_extension` | 同上，仅查延长能力；不得将按钮 ID 当成能力键 |

list 指 `/canvas/config/models` 的 `data.models`，按 `node_type === 'video'` 筛选并保留顺序；不按配置 `default_model` 或 `model_list` 重排。参数仅初始化目标能力的 `fixed/default`，沿用现有 `buildCanvasModelSelectionPatch` 映射到 `inputs.parameters`；不继承原提示词、Skill、素材槽位、生成结果或执行身份。模型版本保留空白模板原值，不从原节点或目录哈希补造。完整参数字段见[模型配置](models.md#视频动作的模型选择)。

Store 在一次图事务中提交节点、模型模式、原视频到新视频的连线及单选状态，仅增加一条历史记录。参考区与生成请求复用入线解析，创建时不额外写重复 `mediaInputs`；共享连接维护同时同步原节点 outgoing 和新节点 incoming。连线句柄来自前端视频节点规则，不写入节点 `ports/ui`。操作区第一次挂载即读取完整引用和有效模式，保留指定的编辑／延长模式，不引入持久化模式锁；后续用户增删素材仍遵循原素材联动规则。

原视频及原有上下游连线全部保留。新节点只新增“原视频 → 新节点”这一条入线，`connections.outgoing` 为空；不复制原视频的入线，也不连接原视频已有的下游。例如 `A → B → C` 对 B 执行编辑／延长后，只增加 `B → B′`，不增加 `A → B′` 或 `B′ → C`。这与重新生成增加 `A → B′` 的引用来源不同，两类操作的新节点均无出线。

只读、原视频运行中或无当前可用视频结果、配置缺失、无适用模型或视频连线被禁止时，不创建部分节点、连线或历史；统一由动作分发提示错误。无模型分别提示“暂无支持视频编辑的模型”／“暂无支持视频延长的模型”。

本次结构依据为 `src/api/canvasConfig.ts`、[已有模板字段对照](canvas-upload-template-field-comparison.md) 及仓库配置样例 `src/page/canvaspage/nodes/action/Untitled-1.jsonc` 的能力键。涉及 video 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content`：节点从完整空白模板创建，仅替换身份、名称、布局、组归属、模型及模式参数，清理模板连接、媒体引用和结果占位；视频结果只从原节点当前选中项读取，不补造素材字段。2026-11-25 实际请求当前 `node-templates` 与 `models` 均因本机代理连接失败返回 HTTP 000，未核对在线响应。

验证入口：`canvasStore.videoDownstream.test.tsx` 覆盖固定位置、组归属、模型继承／缺失／不支持／素材数量不符回退、失败无部分写入、真实操作区模式保持、保存刷新及撤销重做；`function/actions.test.ts` 覆盖两动作映射与只读门禁。浏览器入口为 `canvas-toolbar-smoke.mjs --video-actions`，使用隔离接口，不调用真实生成服务。本次复用已有节点、参考区和模型控件，没有修改 TSX 业务组件或新增 JSX 区域。

2026-11-25 本轮验证：4 个 Vitest 文件共 73 项通过（视频下游、动作分发、节点模型控件、相邻组与历史操作），`npm run typecheck`、`npm run build` 与 `git diff --check` 通过。构建保留已有大分包提示。独立生产预览 `WEB_BASE=http://127.0.0.1:8898/muse` 下执行 `node scripts/canvas-toolbar-smoke.mjs --video-actions` 通过，实际点击两按钮并验证新卡片、模型、单个视频引用、目标模式及保存刷新，未触发生成请求。新增 `canvasStore.videoDownstream.test.tsx` 受既有 `.gitignore` 忽略规则影响，已在本地执行但未纳入 Git 跟踪；未改变测试跟踪约定。所有验证使用隔离接口和已有样例，当前接口核对限制见上文。

## 节点输入框人脸审核

参考卡和提示词正文标签通过 `useNodeAuditDisplay` 共用目标生成节点的模型要求；切换免审核模型即隐藏旧失败 icon、失败提示和红框，Entity 名称弹层同时隐藏旧失败原因。切回恢复，成功和审核中状态保留。Hook 订阅目标、模型目录及既有审核缓存，不新增全局状态，不改正文、引用范围或撤销记录；上游素材的模型不参与该判断。[共用展示规则与验证](chat.md#模型切换后的审核失败展示)

节点模型栏不显示发送前或审核中的人脸审核提示文案，`CanvasNodeGenerationControls` 不再为提示订阅审核状态。节点发送与 Enter 进入统一生成入口，当前图片／视频模型明确要求审核且正在审核时，按钮无障碍名称仍为“人脸审核中”；提示词、模型、Skill、Entity 添加、上传和断线在提交期间冻结。本次删除“人脸审核中，通过后自动生成”提示展示，沿用现有模型控件职责，无需新增组件，不修改节点字段、素材数据或审核通过后自动生成的流程。流程、失败重试及快照一致性见[节点生成前人脸审核](runner.md#节点生成前人脸审核)。

本次文案删除的节点结构依据仍为 `src/api/canvasConfig.ts` 与[已有模板说明](canvas-config.md#画布节点结构核对依据)：当前模板 GET 因本机代理连接失败而未取得响应；改动仅涉及提示展示及其专用订阅，不涉及节点结构或数据适配，不声称已核对当前接口响应。定向运行 `CanvasNodeGenerationControls.test.tsx` 的 4 项测试通过，源码检索确认已移除该提示；未执行浏览器视觉验证和真实后端联调。

`UpstreamReferenceStrip` 只协调列表与目标节点审核状态；单卡预览、断线和审核标记抽到 `UpstreamReferenceCard`。保留原 DOM 卡片类名、edgeId key、媒体所有权、视频封面播放标识、不可拖拽及悬停预览。复用会话 `ChatReferenceAuditIcon` 显示审核中、通过盾牌和失败原因，图标可聚焦。节点参考卡的三种图标均使用透明容器，固定于缩略图右下角（`bottom-0 right-0`）：普通方卡的缩略图填满卡片，Entity 则以左侧 32×32px 缩略图容器为定位基准，不放在整张横卡的右下角。缩略图容器不设置 `aria-hidden`，确保审核图标可聚焦并读出提示；loading 不带背景色。Entity 名称通过共用 `EntityAuditPopover` 打开主图／每张衍生图状态，支持键盘 Enter 和 Escape；全部当前视图通过才显示整体通过。替换结果后按照新地址显示状态，不能继承旧 URL 成功。

本轮检查 TSX 职责边界：将参考卡和主体详情两个明确职责独立；`TaskNodeBottomPanel` 仅增加审核状态订阅和按钮传递，`CanvasApp` 仅增加画布作用域清理，虽达到检查阈值，未拆分无关编辑／保存区域。审核失败保留现有错误区及草稿；收起再展开继续显示同一审核任务。

节点引用右上角断线按钮使用 60% 不透明度黑色背景，按钮悬停时为 80%，无常态边框并保留键盘焦点样式；断线图标为 12px 白色，按钮原有 14px 尺寸、位置、禁用及事件阻止逻辑保持不变。审核标记的 24px 容器仍锚定缩略图右下角，内部 16px 图形改为右下对齐，相对居中位置向右、向下各移动 4px。所有引用类型复用 `UpstreamReferenceCard`，Entity 继续以左侧方形缩略图为基准。节点参考区不添加「清空所有引用」按钮，只保留单项断线和原上传入口。

本次节点按钮对齐验证：`npm run typecheck`、节点操作条 25 项及素材布局浏览器 1 项共 26 项测试通过。隔离 Edge 在 1280／390／320px 检查断线按钮图标尺寸、背景透明度和无边框、审核 SVG 贴角、无节点清空入口，并回归主体详情及断线；已查看 390px 截图。本轮模板 GET 返回 401，未取得当前响应，沿用 `src/api/canvasConfig.ts` 与既有节点展示样例；没有修改节点字段、素材读取或保存适配，未执行生产构建及真实后端联调。仅修改单卡既有样式职责，无额外组件拆分。

本轮右下角定位只修改现有参考卡样式，未新增独立 JSX 职责；原右上角断线按钮及卡片预览保持原交互。成功标记同时写回上游，刷新展示依赖保存回读字段；具体层级和防误写规则见[审核成功回写与保存](runner.md#审核成功回写与保存)。

历史记录（已由当前黑色半透明底、白色图标样式替代）：2026-11-25 断线图标样式：`UpstreamReferenceCard` 的 `IconLinkOff` 使用 `text-primary`，跟随 `src/styles/tailwind.css` 的 `--primary` 主题色；直接设置 SVG 前景色，悬停按钮时仍显示主题色。图标由 8px 放大为 12px（size-3），移除常态与悬停背景，并显式覆盖 ghost 按钮的深色悬停底色；保留 14px 按钮、禁用、键盘焦点和断线行为，不新增组件。已静态核对主题变量、共用按钮样式、类名及差异格式；未运行浏览器或构建。此调整不改变节点字段，沿用 `src/api/canvasConfig.ts` 与既有展示样例；当前 node-templates 请求被本机代理拒绝，未核对在线响应。

2026-11-25 缩略图定位验证：类型检查、`mediaToolbar.test.tsx` 25 项及 `scripts/chat-material-layout.browser.test.ts` 通过。隔离 Edge 在桌面和 390／320px 下实测 Entity 审核标记与 32px 缩略图右下边界重合，主体详情、Escape 和断线回调可用；未修改节点的主图／多视图读取、身份、状态或保存。当前模板请求因本机代理连接失败，直连又遇 TLS 凭据错误，未取得当前响应；沿用现有模板说明及展示样例，不声称真实后端一致。其余覆盖范围见[会话素材卡验证](chat.md#输入区素材卡与消息标签)。

## Entity 的素材名额（2026-11-25）

`collectCanvasMaterials` 与 `countCanvasRequestMaterials` 统一使用共享计数：一个 Entity 引用按一张图片计入图片数量和素材总数，多个视图不展开。展示仍保留 entity 类型；显式槽位覆盖对应入线时不重复计数，未覆盖的有效 Entity 入线同样参与模型限制。真实节点菜单回归覆盖 Entity 槽位增删、全能参考优先、手选、参数及撤销／重做；纯计数回归覆盖多视图主体与入线去重。规则和接口核对边界见[Entity 按图片计数](models.md#entity-按图片计数2026-11-25)。


## 新增入口复核补充（2026-11-25）

图片派生的 addNode 使用浏览器选项 connectFrom 将新节点和入线同次提交；尺寸导出与视频剪辑使用 appendImportedNodes 的连接参数，一次撤销覆盖创建、连线和组框扩展。图片保存回调可携带 insertion（冻结位置、画布身份和交互计数），导出期间切图／删来源不回写，移动来源不改变锚点。API 整图响应校验内容冲突并保留最新布局，新内容使用来源右侧放置；冲突不自动重发动作。字段定义见[入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。


## 空文本单选直接显示操作区（2026-11-25）

`TaskNode` 的下方操作区将空文本纳入与其他空任务相同的单选显示条件。无直接入线、尚未点击 Try 的空文本也展示提示词与发送入口，模型配置区按文本模型数量显示，保留原有 Try；不再要求先点击生成入口。取消单选、多选或拖动仍隐藏操作区，正文编辑期间仍暂藏操作区。只修改既有显示条件与中文注释，沿用已拆分的 `TaskNodeBottomPanel`，没有新增独立界面职责，因此未进一步拆分存量大组件。

本次对照 `src/api/canvasConfig.ts`、[节点模板说明](canvas-config.md#画布节点结构核对依据)及 `scripts/canvas-toolbar-smoke.mjs` 的现有 text 样例，保持 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 及文本结果结构不变。当前模板 GET 因本机代理连接失败返回 HTTP 000，未核对最新响应。

验证：内存上限 4096MB 的 TypeScript 检查通过；`CanvasTryActions.test.tsx`（7 项）及 `mediaToolbar.test.tsx`（25 项）共 32 项通过，覆盖既有 Try 与操作条交互。未执行浏览器验收、生产构建或真实生成；这些单测不替代本次空文本面板显隐的浏览器检查。


## 右键基础操作入口

节点右键菜单提供重命名、复制、粘贴、创建副本和删除；Entity 不显示重命名项，其余四项保留。菜单不注册后端 toolbar 动作，不改变 `/canvas/config` 按钮顺序。完整交互见[画布节点右键菜单](canvas.md#节点右键菜单)。

`function/rename.ts` 的 `requestNodeRename(id)` 发送浏览器内编辑请求，任务与组名称 Hook 仅响应自身 ID，卸载时清理监听；草稿、Enter 提交、Escape 取消和失焦规则沿用现有实现。`KeyboardShortcuts.tsx` 增加 Ctrl／Cmd+D，和菜单共用 `canvasStore.duplicateSelected`；输入区域不拦截该快捷键，菜单及编辑器已消费的按键不再执行画布操作。复制、删除仍调用原 Store 操作；菜单粘贴只使用内部快照，系统图片／JSON 粘贴保留原键盘入口。


右键入口补充运行态约束：目标处于 submitting／queued／running 时不展示菜单；打开期间进入运行态即关闭，动作执行和延迟重命名也复核最新目标状态。只限制节点右键菜单，不新增生成请求，不改变既有键盘快捷键；验证范围见[运行中菜单验证](canvas.md#运行中节点菜单拦截验证2026-11-26)。


### 副本手动发送（2026-11-27）

重新生成只执行 `regenerateNode`，副本维持 idle、空结果，选中和聚焦后等待用户发送；创建、自动保存、刷新及撤销重做不发起生成或审核。复制失败沿用动作错误提示，不产生部分副本；普通画布自动保存继续生效。手动发送读取副本当前输入，按原入口完成校验、需要时审核、保存及生成；原节点结果不变。删除 `NodeActionContext.saveSnapshot` 及 run 动作的专用分支，底层审核仍使用共用快照保存。

[useNodePromptDraft](../../src/page/canvaspage/nodes/taskNode/useNodePromptDraft.ts) 在无结果或已有内联 Skill 范围时从 `inputs.prompt` 和 `inputs.media_inputs` 同时恢复文本生成草稿。其他有结果的文本从空草稿开始。结果正文和生成输入各自编辑。断线时按直接入线清理引用，保留仍有入线但尚未加载的来源。[useTaskNodeActions](../../src/page/canvaspage/nodes/taskNode/useTaskNodeActions.ts) 在文本提交前调用 `getTextPromptForSubmission`，按 Store 最新入线再次核对，避免断线后立即发送携带旧标签。发送前的检查只生成提交参数。

节点协议保持不变：按已有四类普通任务样例及 `src/api/canvasConfig.ts` 核对 nodeType/kind/source/groupId/position/size/status/connections/inputs/content 与结果形态；副本仍由原 Store 事务生成。当前模板 GET 因本机代理拒绝返回 HTTP 000，浏览器工具也因已有配置目录被占用无法读取登录态，未核对最新接口响应。验证结果见下方记录。


本轮实际验证：`actions.test.ts`、`canvasStore.grouping.test.ts`、`canvasGeneration.test.ts`、`canvasSaveQueue.test.ts` 四文件 98 项通过，`run.skill.test.ts` 3 项通过，合计 101 项。覆盖四类节点只复制不提交、复制失败、主动发送当前草稿、原节点与连线保留、保存回读、撤销重做，以及既有生成和快照队列行为。首次定向测试因沙箱禁止 esbuild 子进程失败，允许本地运行后通过；首次类型检查发现旧 Skill 测试仍使用已删除参数，已同步更新并复查通过。

`npm run typecheck`、`npm run build`、脚本语法与 `git diff --check` 通过；构建保留既有大分包提示。独占生产预览上 `canvas-toolbar-smoke.mjs --manual-regenerate` 通过，实际验证文本副本选中后提示词回填、正常保存、刷新无生成、切换选区保留编辑、手动仅提交副本一次且携带最新提示词、结果回写及原节点正文保留。当轮其余三类只复制通过动作／Store 定向测试验证；随后补充的三类浏览器检查见下文。未执行全量单测或真实后端联调。`run.skill.test.ts` 为现有 Git 忽略的本地测试，未更改跟踪规则。


### 图片重新生成补充检查（2026-11-27）

在上一轮已构建的生产预览运行 `canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=image`，退出 0。实际点击重新生成后从一个节点变为两个，副本 idle、jobId/error 为 null、结果为空，保留提示词和模型。等待自动保存并刷新后，生成／审核／任务查询请求均为 0，原节点素材不变，无提交中展示。

### 视频重新生成补充检查（2026-11-27）

同一隔离入口使用 `--regenerate-kind=video`，退出 0。使用本地 WebM 素材，真实按钮点击后只新增一个副本；自动保存、刷新及挂载后等待均没有生成、审核或任务查询。副本仍是 idle 和空结果，原视频结果及副本提示词、模型保留。

### 音频重新生成补充检查（2026-11-27）

同一隔离入口使用 `--regenerate-kind=audio`，退出 0。副本成功创建、保存和回读，保持 idle、空结果；生成、审核、任务查询均为 0，也未显示“当前节点没有已接入的生成接口”。此结论仅验证重新生成按钮不发送，不表示音频生成接口已接入。

三个场景均在浏览器 request 事件处统计生成、审核与任务路径，避免遗漏未配置路由的意外请求；页面异常和未定义接口请求均为空。默认文本分支重新执行并通过。当前业务源码未新增修改，仅扩展既有验证脚本；未重新构建或运行全量单测。模板 GET 再次被本机代理拒绝（HTTP 000），沿用当前 DTO 和已有样例；所有业务接口隔离，不等同真实后端联调。


### 图片副本修改后手动提交检查（2026-11-27）

在隔离生产预览执行 `canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=image --regenerate-submit`，退出 0。真实点击重新生成，保存刷新后在副本操作区将提示词改为“修改后的图片提示词”，通过参数弹层将比例从 1:1 改为 16:9、分辨率从 1K 改为 2K，随后点击生成。实际生成请求只包含副本一个节点，`inputs.prompt` 为修改后的正文，`inputs.parameters` 精确为 `{ aspectRatio: "16:9", resolution: "2K" }`；带有幂等键，生成请求总数为 1。

### 视频副本修改后手动提交检查（2026-11-27）

同一检查使用 `--regenerate-kind=video --regenerate-submit`，退出 0。副本提示词改为“修改后的视频提示词”，通过时长滑块从 4 秒改为 6 秒、分辨率从 720p 改为 1080p。实际请求只提交副本一个节点，`inputs.prompt` 使用新正文，`inputs.parameters` 精确为 `{ durationSeconds: 6, resolution: "1080p" }`，数字时长保持 number；请求带幂等键，生成请求总数为 1。

两个场景在生成受理前暂停模拟响应，确认发送按钮禁用，再点击同一按钮位置仍无第二次提交。放行后检查成功回写、修改后参数保存与刷新；成功及刷新后仍只有一次生成，原节点输入和结果不变。参数选项是隔离目录夹具，字段映射沿用 `canvasConfigRuntime.PARAMETER_FIELDS`；不表示线上具体模型支持这些选项。本轮只更新浏览器验证脚本与说明，未改业务逻辑；使用上一轮相同业务源码的生产构建，脚本语法及 diff 检查通过，未重新构建或运行单测。当前模板 GET 仍因本机代理拒绝返回 HTTP 000，未核对最新响应，未进行真实后端或付费生成联调。

## 重新生成引用绑定修复（2026-11-27）

`canvasStore.regenerateNode` 不再清空深拷贝后的 `inputs.media_inputs`，保留原素材节点 ID、类型、名称、同一来源的全部二维引用范围及未定位的业务槽位。副本继续清空结果和旧执行身份，保持 idle，等待用户发送。`TaskNode` 的空文本初始化同时恢复提示词与引用草稿，避免 Store 已保留绑定而文本编辑器仍只收到正文；媒体编辑器沿用原有路径。本次只调整已有状态初始化，无新增界面职责，检查大组件拆分后未另建组件或 Hook。

引用仍使用[节点保存协议](canvas.md#节点提示词改用名称引用)定义的 `inputs.media_inputs`，没有新增字段、默认值或兼容回退；React Flow 和保存卡片包沿用现有适配。四类 task/generate 节点的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 根据 `src/api/canvasConfig.ts`、本页既有真实模板依据及回归样例核对。当前模板 GET 因本机代理连接失败返回 HTTP 000，未核对最新在线响应；未变更 Entity 或 group 结构。

### 重新生成后的显示验证

最终生产产物在独占本机预览运行 `canvas-toolbar-smoke.mjs --manual-regenerate --regenerate-kind=<类型> --regenerate-references`，text、image、video、audio 四次均退出 0。两个同名、共用 assetId 的图片来源连接到目标，第二个来源在正文重复引用；实际点击重新生成后，三个原子标签依次显示“图片2、图片2、图片1”，三张缩略图均加载成功。首次扩展检查发现文本草稿未初始化引用，修复后四类重跑均通过；图片和文本截图已目视检查。

### 保存刷新验证

同一浏览器专项等待实际自动保存请求更新隔离服务夹具，再刷新页面、重新选中副本。四类均再次显示三个标签及已加载图片，保存数组的来源 ID、名称与 range 精确等于原输入，正文不变；原节点输入与结果保持不变，期间无生成、审核或任务查询。`canvasStore.grouping.test.ts` 同时检查重复引用、无正文定位的独立业务槽位、深拷贝不共享数组／对象／范围、保存 JSON 回读与撤销重做。

本轮四个定向文件（Store 分组／副本、引用工具、引用编辑历史、节点工具栏）共 66 项通过，`npm run typecheck`、`npm run build`、脚本语法与 `git diff --check` 通过；生产构建保留既有大分包提示。浏览器使用隔离接口，不代表真实后端保存或生成联调；未运行全量单测，也不自动修复历史已丢失的引用。脚本用法见[开发与维护](../engineering/development.md#重新生成引用显示与保存刷新检查2026-11-27)。

### 引用标签缩略图地址一致性补修（2026-11-27）

`taskNode/upstreamReferences.ts` 的 `collectConnectedUpstreamAssetMentionRefs` 在校验展示 URL 前，复用已有 `getTrimmedString` 去除首尾空白，与上方参考卡处理一致。此前同一个带首尾空白的地址在参考卡中可以显示，在 @ 候选和正文标签中却被判为无效而变成类型图标。普通图片／视频仍读取所选结果的 `thumbnailUrl`，Entity 读取主视图的 `thumbnail_http_url`；图片和 Entity 缺缩略图时使用同一结果或主视图原图，视频不借用视频地址。处理只作用于浏览器展示，不修改原始节点、引用身份或保存字段。

显示验证：新增 image、video、entity 三项地址一致性测试，修复前均失败；带空白缩略图的图片重新生成浏览器检查也在修复前因图片未加载失败。修复后三个定向文件共 42 项通过，四类重新生成专项均通过，覆盖一个缺缩略图来源和一个地址带空白来源的三处标签；图片截图目视确认显示缩略图。保存刷新验证：四类专项刷新后均保持图片、引用数组和原节点输入／结果一致。

`npm run typecheck`、`npm run build`、脚本语法与 `git diff --check` 通过，构建仍有既有大分包提示。当前模板 GET 再次因本机代理失败返回 HTTP 000，沿用上一节模板及类型依据，不新增字段；未取得用户截图对应的实际节点响应，已验证的是可复现的地址处理差异，不能据此断言用户素材一定含首尾空白。浏览器接口均为隔离夹具，未进行真实服务联调。

### 对应上传引用数据的复现检查（2026-11-27）

根据用户确认对应的原节点与副本保存报文，新增 `--regenerate-upload-reference` 浏览器专项。保留上传节点 ID、独立 resultId 与 assetId、完整文件名、`range: [0,39]`、上传节点 `status: {}`、结果像素尺寸为 0、生成节点可空外框和原模型 ID；同一上传来源连接多个生成节点。生成结果使用本机图片，其他下游只模拟连接结构，不声称复刻全部真实画布。业务接口全部隔离，可通过 `REFERENCE_IMAGE_BASE` 单独放行用户指定的原图及缩略图读取，不把真实素材 URL 写入脚本。

首次显示检查：读取实际 Tiptap 文档的标签 `sourceKey`，确认等于 `mediaInputs.id`；逐个断言 DOM 的 `img.src` 等于该上传节点所选结果的缩略图地址，并检查 `complete/naturalWidth`。本轮实际原图及缩略图 HEAD 均为 HTTP 200、image/png；独占生产预览 8947、独占开发服务 8948、已有开发服务 8888 的独立浏览器上下文均显示真实缩略图，未复现用户截图中的类型图标。后两者也执行了切换选区后恢复检查。保存刷新检查：各轮均等待自动保存、刷新并再次核对标签图片、引用数组与原节点输入／结果；无生成、审核和任务查询。原同名重复引用专项追加精确图片来源断言后也通过。

本轮只扩展验证脚本和说明，没有追加业务修复。当前生产产物沿用上一轮业务源码一致的构建，未重复运行构建、类型检查和单测；脚本语法及 `git diff --check` 通过。模板 GET 仍因本机代理失败返回 HTTP 000，沿用现行 DTO 和用户提供的实际结构，不能宣称已核对最新模板。持久化报文与新浏览器上下文无法还原用户当前页面的全部运行状态；现场问题尚未定位，不能把专项通过报告为已修复现场缺图。用法见[开发与维护](../engineering/development.md#对应上传引用专项2026-11-27)。

## 未接入的回调模块清理（2026-11-27）

删除 TaskNode 中结果未被读取的 useSystemPromptChange、useSystemPromptToggle、useBindPrimaryAnchor、useMosaicToggle、useMoveMosaicItem、useMosaicSave 调用及各自的 function/system-prompt-change.ts、system-prompt-toggle.ts、bind-primary-anchor.ts、mosaic-select.ts、mosaic-reorder.ts、mosaic-save.ts 文件。六个模块只声明类型及返回 useCallback 的 Hook，无顶层业务操作；源码、测试与动态注册未发现其他调用方。回调内的上传、写回和提示在删除前也未被触发，本次不改变已接入的动作注册与执行。

当轮保留了异步拼图预览与系统提示词缺省回填；2026-12-11 挂载优化确认预览无界面及动作消费者后，移除 TaskNode 中这段闲置初始化。系统提示词仅在旧运行态已启用且缺正文时继续回填，锚点草稿同步不变，`runner/mosaicRunner.ts` 本轮未修改。当前实现与性能验证见[首次挂载开销](canvas.md#strictmode-下的首次挂载开销2026-12-11)，此前核查依据保留在[二次核查记录](../engineering/development.md#剩余未使用项二次核查2026-11-27)。

## 节点操作区组合输入与积分预估

`TaskNodeBottomPanel.tsx` 在已有 `.tc-task-node__composer` 容器捕获组合输入开始、结束和失焦事件，只接受 `.task-node-prompt__input-wrap` 内的目标；模型参数等其他控件不会暂停正文预估。组件内 `composingNodeId` 为当前节点 ID 或 null，属于浏览器局部状态，只向 `NodeCreditEstimate.isComposing` 传递布尔值，不写入节点、请求或保存包，也不阻止编辑器事件传播。面板隐藏、节点切换、只读或运行锁定时清理；失焦同样结束组合状态，防止遗漏 compositionend 后持续暂停。

正文更新和保存、候选菜单、Enter 生成及发送门禁保持原有流程；仅积分预估在正文停止变化或组合结束后等待一秒，其他触发仍为 400ms，混合变化取两个截止时间的较晚者。计时、测试和接口核对边界见[正文输入专用防抖](node-credit-estimate.md#正文输入专用防抖2026-12-17)。本次没有新增 JSX 区域，继续由操作区协调正文和独立积分组件，不改变 DOM 包装、Portal、挂载条件或共享编辑器。

## 节点候选分类

节点提示词的共用 `@` 菜单采用[素材菜单紧凑间距](chat.md#-素材菜单紧凑间距2026-12-17)：Entity 为 20px 圆头像、32px 普通单行候选；图片和视频为 24px 圆角缩略图、36px 普通单行候选，名称到右侧图标预留 12px，并保留紧凑标题和分组留白。右侧展示 Entity 标签或已有配置的类型图标，hover 与键盘高亮为灰蓝底。原 340px 宽度、上方优先定位、禁用原因、捕获阶段点选及引用绑定保持不变；`PromptMentionMenu` 仍由独立定位脚本使用，当前任务节点不再挂载它。

Node 节点提示词与首页、AI 对话统一使用[共用分组菜单](chat.md#素材候选分类)。经共用 `useReferenceMenu` 按名称／ID 过滤后，`sortChatMaterialCandidates` 按 Entity、图片与视频、音频、文档排序；图片和视频同组混排并保留原顺序，Entity 和媒体分组标题分别为“Entity 主体”“添加参考”，候选顺序同时用于显示和键盘选择。真实素材类型、右侧类型图标和引用写回不变；不截取前 12 项，空组不显示，超过浮层高度时内部滚动。

节点编辑器按来源 ID 展开 `inputs.media_inputs[].range` 的每个区间，在正文中逐处恢复胶囊。相同素材多次出现时，上方参考卡仍为一个，正文每处使用同一张缩略图。输入、删除、改名和断线均按正文更新位置，删除最后一次 @ 保留连线。选中 Skill 后，`skill_refs` 与素材范围一起更新，避免标签互相错位。字段示例见[节点提示词](canvas.md#节点提示词改用名称引用)，验证见[二维引用检查](../engineering/development.md#画布素材二维引用验证)。

`AssetMentionRef.kind` 纳入 `audio`，`collectConnectedUpstreamAssetMentionRefs` 收集直接入线且具有有效服务端结果的音频，与图片／视频一样读取所选 `content.results` 的 `assetId`、`name`、`httpUrl` 和已有 `thumbnailUrl`，没有封面时使用音频图标，不将音频原片作为图片。Entity 读取 content.results 的 main 图片结果。空音频、无效地址及未连入当前节点的资源仍不进入候选；身份、范围绑定和生成前引用恢复继续复用已有逻辑。

以上均为既有字段的消费范围调整，不新增节点字段；当前模板接口被本机代理拒绝，未取得最新响应，依据与验证边界见[共用候选分类](chat.md#素材候选分类)。

2026-11-30 Entity 动作复核：主体工具栏不再整体依赖图片 httpUrl，添加会话和描述保持可用，预览动作仍按真实地址判断。上游引用计数不再漏掉无预览地址的主体；参考卡与 @ 预览携带按既定优先级读取的公共分类，字段只属于浏览器展示。图片拖动和验证范围见[Entity 迁移行为复核](canvas-entity-results.md#迁移行为复核2026-11-30)。
