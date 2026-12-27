# 画布、节点与图文档

## Studio 入口与项目加载

[CanvasApp](../../src/page/canvaspage/CanvasApp.tsx) 装配加载页、错误页、画布、导航、Portal 与[首建弹窗](../../src/page/canvaspage/panels/FirstProjectDialog.tsx)。弹窗的草稿、创建锁和失败重试身份留在入口层，加载视图切换时仍可保留。项目面板、聊天及视频编辑器的挂载位置和延迟加载条件保持不变。

[useCanvasProjectSession](../../src/page/canvaspage/useCanvasProjectSession.ts) 负责项目选择、按 URL 加载画布、校验响应归属和补齐会话地址。加载键只包含项目和画布 ID。载入前同步标记加载状态，清空旧图和初始视图，再设置目标画布，避免旧图触发新项目的保存。[useCanvasAutoSave](../../src/page/canvaspage/useCanvasAutoSave.ts) 只在画布就绪后监听图数据和名称。普通编辑按 600ms 合并，操作区草稿只标记待保存。

本次拆分前请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未核对当前线上响应。根据[模板核对依据](canvas-config.md#画布节点结构核对依据)、[配置类型](../../src/api/canvasConfig.ts)和[已有响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查 text、image、video、audio、entity 的身份、分组、位置、尺寸及任务字段，并区分 group 壳与子节点。样例中的 `inputs.skills` 和当前类型中的 `inputs.skill_refs` 存在差异，本次不调整字段映射、卡片包和保存接口。

## 建组和批量复制

拖框过程中保留原生矩形。松手时若只选中一个节点，[选区逻辑](../../src/page/canvaspage/useCanvasSelection.ts)保留该节点的 `selected`，取消附带的连线选中态，按单击规则置顶，并在 React Flow 完成框选后解除原生多选遮罩。节点沿用单击时的高亮、工具栏、输入面板和连接加号，不保留额外虚线框或批量操作。单独框住组内一张卡时也只选中该卡。

手动打组仅选中新组，工具栏和快捷键都要求至少两个未入组的普通节点。打组后移除原生多选遮罩，点击和拖动卡片直接作用于成员，组名与组内空白保留整组拖动。仅单独选中一个组时可用工具栏或 Ctrl／Cmd+Shift+G 解组，成功后清空节点与连线选区。空选区按 Delete 或 Backspace 不产生撤销记录。自动解组保留剩余节点的选中状态。详见[分组操作与保存](flows.md#打组解组删除时序)。

本次核对节点模板 GET 返回 HTTP 401。按[核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查 text、image、video、audio、entity 的节点类型、来源、分组、位置、尺寸、状态、连接、输入与结果，以及 group 的组壳与成员边界。样例含 `inputs.skills`，当前类型声明 `inputs.skill_refs`，本次不改字段、结果、图片展示或持久化格式。选框按浏览器实测尺寸计算，框选手势不写入历史和保存数据。

定向回归覆盖组操作、快捷键、批量连线和节点操作条。隔离 Edge 通过 `scripts/canvas-selection-handles.browser.test.ts` 检查 100%、83%、69%、58%、48% 下单卡松手后的选中状态、输入面板位置与单击一致，检查单卡置顶与直接拖动、打组后首次点击成员再删除、单组按钮与快捷键解组、多组及混选禁止快捷键解组、空选区删除和撤销。组持久化测试分别校验空媒体展示宽度 460 与样例协议宽度 320。组框包围展示外框，成员写回仍保留其协议尺寸或手动调整值。

框选松手时，[选区逻辑](../../src/page/canvaspage/useCanvasSelection.ts)检查最终选中的节点。[框选目标判断](../../src/page/canvaspage/canvasSelection.ts)只在松手时执行。若只框住一个组壳及其部分或全部成员、只框住组壳，或仅框住同一组的全部直属成员，保留组壳选中，取消成员和连线的选中态，移除原生多选遮罩。此时与单击选组一致，整组置顶并使用原有组边框、完整组工具栏和单组操作，不出现多选虚线框和批量连线加号。只框住部分成员、按 Ctrl／Cmd 逐个追加成员时均不自动选组。选区包含其他组或组外节点时维持混选。

多选状态下，[选区逻辑](../../src/page/canvaspage/useCanvasSelection.ts)和[批量连线](../../src/page/canvaspage/canvasBatchConnections.ts)共用 [getSelectionLayout](../../src/page/canvaspage/utils/groupFrame.ts)。未入组、同组、跨组、组内外混选都用 `getNodeAbsRect` 将选中节点换算到画布绝对坐标，再复用正式打组的 `calculateGroupFrame`。左右各留 53、上下各留 20 个画布单位，最小尺寸 160×90。混选中包含一个或多个组壳时，直接合并已有组框，额外选中的组外卡片按上述边距计算后并入，不给组框再加一层留白。预览和连线加号使用同一次计算结果，实际提交连线时复核最新选区。原有分组、成员位置和正式组壳圆角保持不变。

[多选预览](../../src/page/canvaspage/components/CanvasGroupPreview.tsx)随画布缩放和平移，与拖动框选、普通多选共用[浅紫色背景和紫色虚线](../less-styles.md#画布交互样式)，不接收指针事件。预览框将宽高换算为屏幕尺寸，缩小画布时仍保持 1px 虚线和 6px 圆角。拖动框选时只显示原生矩形，松手后仍为多选时保留原生选区的拖动、焦点和键盘行为。预览不会创建临时组节点、写入历史或触发保存。

选中至少两个组壳时仅保留 `selection_slots.groups` 的第一个会话按钮，不显示批量加号，快捷键也不能解组，其他多选选框读取 `selection_slots.nodes`。只有全部选择项都是未入组普通节点时，才允许显示“打组”。两者通过 `NodeTopToolbar` 复用[节点顶部操作条外观](node-toolbar-schema.md#节点顶部操作条外观)，包括 39px 高度、10px 圆角、双层投影及按钮交互色。操作条仍按[组工具栏偏移](../../src/page/canvaspage/nodes/nodeToolbarLayout.ts)提前留出组名所需的 25 个画布单位和 12px 屏幕间距，靠近顶部时距视口上沿至少 8px。拖动节点或移动视口期间隐藏操作条。

本次模板 GET 返回 HTTP 401，未取得最新响应。按下方接口类型和现有样例核对六类节点的布局边界，未更改节点协议。定向回归使用 `canvasBatchConnections.test.ts`、`canvasStore.grouping.test.ts` 和 `scripts/canvas-selection-handles.browser.test.ts`。隔离 Edge 以 100% 和 83% 缩放检查按钮打组和快捷键打组。组顶上方空间充足时，预览与组框的位置、尺寸、操作条下沿和成员位置偏差均小于 1 个屏幕像素。组顶移出视口时，预览按钮保留顶部保护，正式组工具栏仍跟随组名移出视口，组框与成员位置不受影响。

[画布 Store](../../src/stores/canvasStore.ts) 的两个建组入口共用 `createGroupInNodes`。只有至少两个未入组的普通节点才能成组。两处都从组模板创建组根，按当前可见尺寸和端口热区计算组框，将成员绝对坐标转换成组内相对坐标。组根排在成员之前，成员身份、版本和原有连线保持不变。

- 框选建组后只选中新组，不移动其他节点。只读时拒绝该操作。
- 按 ID 建组保留其他节点的选中状态，继续执行原有顶层避让。只有显式传入 `preserveLayout: false` 才整理组内网格。
- 粘贴、选区副本与工作流导入共用[批量复制与放置](canvas-node-placement.md#节点菜单粘贴与创建副本)。每次成功建组或批量复制均记录一次撤销，具体规则见[节点编辑与历史](../engineering/state-stores.md#节点素材联动与撤销记录)。

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对当前在线响应。依据[接口说明](canvas-config.md#画布节点结构核对依据)、[类型定义](../../src/api/canvasConfig.ts)和[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查 text、image、video、audio、entity 的身份、父组、坐标、尺寸、状态、连接、输入与结果结构，以及 group 的 `group_data` 组壳。未更改节点字段、模板或保存格式。

回归用例见 [canvasStore.grouping.test.ts](../../src/stores/canvasStore.grouping.test.ts)。隔离 Edge 挂载真实画布并使用本地节点样例，比较初始、框选、两种建组、节点编辑、撤销重做、整组副本、粘贴和工作流导入等 11 个状态。稳定后的截图、节点几何、选区、图文档、聚焦请求和历史步数一致。17 个测试文件共 387 项，379 项通过，视频下游位置、组框尺寸和节点数据校验的 8 项失败与修改前相同。

## 曲线与折线的共用显示

[TypedEdge](../../src/page/canvaspage/edges/TypedEdge.tsx) 和 [OrthTypedEdge](../../src/page/canvaspage/edges/OrthTypedEdge.tsx) 通过 [useEdgeBoundaryPoints](../../src/page/canvaspage/edges/edgeVisualAnchors.ts) 读取两端测量结果。曲线仍按原曲率计算，折线仍按原端口避障并接回节点边缘。两者将路径和按钮坐标交给 [TypedEdgeView](../../src/page/canvaspage/edges/TypedEdgeView.tsx)，沿用各自的类名、标记、命中宽度和原有流光。

可编辑时，只有悬停连线才显示对应的剪刀按钮。选中连线或框选节点不会直接显示剪刀。普通连线沿用 React Flow 的鼠标进入和离开事件。当原生选框或组背景挡在连线上方时，[悬停判断](../../src/page/canvaspage/edges/edgeHover.ts)从指针下的元素中查找已有连线热区，不穿过普通卡片，也不接管选区拖动。离开后沿用 [uiStore](../../src/stores/uiStore.ts) 的 180ms 延迟隐藏，移入按钮会取消隐藏。

曲线与折线共用 [EdgeButtonLayer](../../src/page/canvaspage/edges/TypedEdgeView.tsx)。剪刀固定在连线锚点，通过 React Flow 的 `EdgeLabelRenderer` 显示在组背景上方、普通节点下方。悬停组内连线即可点击剪刀断开这一条线，无需解组。普通节点和原生选框仍优先接收点击，选框挡住剪刀时可先取消框选。

按钮仅在悬停时订阅缩放比例，反向缩放使点击区保持 20×20 CSS 像素。红色剪刀保持原大小，按钮显示时和鼠标移入后背景均透明，连线本身的悬停热区不变。按下和点击均阻止事件传播，点击按原连线 ID 断开。视口移动和端口高亮规则见[画布交互样式](../less-styles.md#画布交互样式)。

本地 `scripts/canvas-selection-handles.browser.test.ts` 用视频卡片覆盖连线中点，检查重叠处点击选中卡片并保留连线。另检查普通连线和组内连线的断开与撤销、原生选框优先命中，以及 33%、100%、120% 缩放时曲线和折线剪刀的尺寸与位置。

本轮请求节点模板返回 HTTP 401，未取得当前在线响应。已按[节点结构说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对四类任务、Entity 与组壳。本次仅调整剪刀的渲染层和缩放，不读取节点测量数据，不改节点字段、连接协议或持久化格式。

## 输入区域与视频帧拖拽

[快捷键](../../src/page/canvaspage/KeyboardShortcuts.tsx)、[粘贴](../../src/page/canvaspage/nodes/function/paste.ts)和[横向滚动保护](../../src/lib/usePreventBrowserSwipeNavigation.ts)共用 [isTextInputElement](../../src/lib/isTextInputElement.ts)。事件目标或当前焦点落在 `input`、`textarea`、显式 `contenteditable="true"` 元素及其内部时，沿用原有编辑行为。菜单、对话框、只读状态和断线快捷键的附加限制仍由各入口处理。横向滚动保护也用于子流程编辑器。

[VideoContent](../../src/page/canvaspage/nodes/taskNode/components/VideoContent.tsx) 保留帧图片和卡片两个拖拽起点。指针按下时由卡片阻止事件继续传给画布；图片的 `dragstart` 冒泡到卡片后，只写一次帧数据，并调用 [setAideaonImageDragData](../../src/page/canvaspage/dnd/setAideaonImageDragData.ts) 写入通用图片地址、纯文本和复制效果。浏览器拖拽数据格式、帧时间、悬停播放和落图流程均保持原样。

本次节点模板 GET 返回 HTTP 401，未取得当前在线响应。依据[节点结构说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对四类任务、Entity 与组壳的结构边界。未改节点字段、素材转换、连接、结果或保存协议。

定向回归覆盖快捷键、粘贴、视频、[姿势编辑器](node-actions.md#姿势绘制和提示词候选)、[行内引用](chat.md#输入与历史恢复的有效入口)和[参考图处理](runner.md#参考图来源与去重顺序)，18 个测试文件共 218 项通过。隔离 Edge 复测了切换和重开弹窗、自定义尺寸边界及两处抽帧拖拽。帧图片起拖的数据写入由 6 次降至 3 次，卡片起拖保持 3 次，两种起点的最终数据均与原来一致。该检查未调用真实上传或生成服务。

## 画布节点生成进度

[TaskNode](../../src/page/canvaspage/nodes/TaskNode.tsx) 与 [useTaskNodeSubmission](../../src/page/canvaspage/nodes/taskNode/useTaskNodeSubmission.ts) 共用[生成和重试的提交键](../../src/page/canvaspage/runner/canvasGeneration.ts)。卡片仅在键值为 `true` 时展示提交层，操作区在键值为 `false` 时仍阻止重复提交。这些状态只存在于浏览器，不写入节点、保存内容或撤销记录。

本次 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401，未取得当前响应。按[节点核对依据](canvas-config.md#画布节点结构核对依据)、[配置类型](../../src/api/canvasConfig.ts)和[仓库响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对任务节点的 `id`、`kind` 和分组边界。样例中的 `inputs.skills` 与当前类型的 `inputs.skill_refs` 不同，本次未修改节点字段、转换或接口参数。

[GenerationOverlay](../../src/page/canvaspage/nodes/taskNode/components/GenerationOverlay.tsx) 在“生成中”提示下方、卡片底部显示紫色进度条及百分比。进度条独立定位，保留中间的旋转图标、提示文字和节点原有尺寸。提交、排队、上传、预览加载及错误提示都不显示生成进度。

普通任务节点和临时 Job 占位共用此提示。仅运行态 `status === 'running'` 时挂载 `NodeGenerationProgress`，通过 React Flow 的节点 ID 和 [currentCanvasJobId](../../src/page/canvaspage/runner/canvasJobRetry.ts) 取得当前绑定的任务，再按项目、画布及 Job 读取[查询进度](runner.md#生成清单的查询进度)。重试后跟随新 Job。画布可独立展示进度，不依赖 AI 会话、消息或清单，也不增加请求。

首次查询返回前仅展示原提示。收到 `progress: 0` 显示 0%，收到 `progress: 22` 显示 22%。100% 不触发完成，节点仍由真实任务状态切换。进度不写入节点、画布保存包或历史快照。

验证入口为 `scripts/canvas-job-retry.browser.test.ts`。隔离 Edge 只挂载画布，按相反顺序返回同批图片和视频的查询结果，检查进度归属、条宽、底部位置、尺寸、取消后隐藏及序列化边界。本次经开发代理请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前模板。已对照[核对说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[已有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查文本、图片、视频、音频的任务身份、布局、状态、连接、输入和结果结构。模板中的旧 `inputs.skills` 不用于补充当前 `skill_refs`。本次未修改节点协议或转换流程。

## 连线默认与选中配色（2026-12-16）

`src/styles/styles.less` 仅对画布内 `.typed-edge-path`／`.orth-typed-edge-path` 的底线描边着色：默认 `rgba(123,91,255,0.5)`，边本身选中（`.selected`）或单选关联或多选内部连线高亮（`.animated`）时为 `rgba(123,91,255,0.72)`。紫色基准来自参考站的 `--accent-purple`；按用户反馈，将默认描边透明度从 0.32 提高到 0.5，将选中态从 1 降至 0.72，使默认线更清楚、选中线更柔和。使用局部 `!important` 覆盖既有 `edgeStyle` 与展示边映射的内联描边色，节点关系透明度、2px 线宽、实线、曲线／折线路径、箭头、命中热区和断开动作保持原样；不改变临时拖线颜色或流光叠层的颜色与节奏。

本次只改展示样式和注释，不写入节点、连线数据或保存包，不改选中状态派生及接口字段。初版 0.32／1 配色阶段，隔离浏览器挂载实际 React Flow、TypedEdge、OrthTypedEdge，六组默认／直接选中／关联高亮状态均得到当时目标颜色，线宽仍为 2px、底线保持实线，命中路径存在且仅关联高亮时渲染原流光。首次隔离挂载因重复导入不同 URL 的 React Flow 模块导致上下文不一致，统一模块 URL 后检查通过；此问题不涉及产品代码。Less 编译及 `git diff --check` 通过，未运行完整业务画布、节点接口、类型检查、生产构建或旧流光测试（其颜色断言仍对应历史灰底线）。

透明度微调验证：Less 编译及 `git diff --check` 通过，核对仅修改上述两处描边 alpha；本轮未重复浏览器或业务测试，前述浏览器结果属于初版配色。

## 图片和视频等面积展示

[节点尺寸计算](../../src/page/canvaspage/nodeSizes.ts)统一处理普通图片、视频和已知比例的上传占位。主画面基准为 460 × 460，最长边 720，单位均为画布单位。选中结果的正数宽高 `width` 和 `height` 同乘 `min(460 / √(width × height), 720 / max(width, height))`。中途不取整。长短边之比大于 `(720 / 460)²` 时优先限制长边，画面面积相应减小。相同比例的 1K 至 4K 使用相同尺寸。

| 原始宽高 | 画面宽高（近似） | 单结果外框（近似） |
| --- | --- | --- |
| 1752 × 2336 | 398.37 × 531.16 | 400.37 × 561.16 |
| 3061 × 1312 | 702.62 × 301.16 | 704.62 × 331.16 |
| 1024 × 1024 | 460 × 460 | 462 × 490 |
| 1280 × 720 | 613.33 × 345 | 615.33 × 375 |
| 720 × 1280 | 345 × 613.33 | 347 × 643.33 |
| 4000 × 1000 | 720 × 180 | 722 × 210 |

[TaskNode](../../src/page/canvaspage/nodes/TaskNode.tsx) 在有素材时只去掉媒体外壳内间距，保留每侧 1px 边框、圆角与选中效果，标题另高 28。外置候选、多结果提示和抽帧列表不占主画面面积。图片和视频封面按完整自然比例贴合边框内沿，无外扩裁切、额外填充或拉伸。播放就绪时由视频原片接替封面排版，比例一致时边界不变，比例不同则按各自比例撑高。源文件自带的透明区、黑边保留。没有有效结果尺寸时仍估算为 460×358，预览加载后由自然比例决定高度，不从解码值反推素材字段。

新建和首次生成保持 460×360。上传预检与正式结果分别使用[各自的尺寸来源](canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。加载、切换结果、保存重开均按选中结果排版，没有图片视频手动缩放、尺寸记忆或自动重排历史坐标。原始协议 `size`、素材像素和版本不变。Entity、文本和音频沿用原有规则。

当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401。依据[节点核对说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)、[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)和[三接口对照](canvas-image-node-interface-comparison.md)复核 image/video。样例的 node_type 为 task，source 为 generate，group_id 与 position、size 中的值可空，status、connections、inputs、content 为对象，当前结果由 selected_result_id 匹配 results 数组，width/height 为数值或 null。旧样例的 skills 不用于输入适配。未修改协议，未验证在线响应。

## 图片视频生成与预览高度保持（2026-12-15）

尚未返回正式卡片的任务使用[Job 占位](runner.md#批量新增的视口通知)。临时加载卡填满 React Flow 预留的 460×360 外框，正式图片或视频卡片接替时保留相同外框。首次生成结果在预览解码及淡入完成后才检查实际可见性，越界时按[生成占位与结果适配](canvas-node-placement.md#生成占位与结果适配)调整视口。媒体比例、用户已有节点的高度和保存尺寸沿用下述规则。

图片和视频的生成状态与预览加载分开。新结果确定后先按其比例计算宽度，解码前保留上一内容高度；当前缩略图解码成功才显示完整画面。

`useMediaPreviewFrame` 在画面就绪时直接采用自然比例排版，用 200ms 淡入替代限制溢出的高度动画，避免横竖图切换时暂时截断画面。系统启用减少动态效果时直接显示，旧动画与迟到的就绪通知在结果变更或卸载时取消。

以下为旧高度动画的历史验证，当前检查见[等面积展示验证](../engineering/development.md#图片视频等面积验证)。

连线跟随沿用 React Flow 和现有 `useNodeHandleResize` 的尺寸观察器：真实布局高度在每帧变化，端口与连线按同一布局更新；不另加连线动画、不保存动画尺寸。隔离 Edge 的尺寸观察采样覆盖图片／视频展开、收起、单／多结果、50%／75%／100%／125% 缩放，以及曲线和折线的源／目标端点。12 组就绪场景共 204 次布局采样，端点纵向偏差均为 0；4 组动画中途重新生成／切换结果取消了旧动画，锁定高度差小于 0.32 个画布像素。生成到加载的 8 组、160 帧回归仍保持原高度及提示位置。

本轮过渡验证：尺寸、图片／视频组件、图文档及浏览器专项共 5 文件、75 项通过，TypeScript 检查通过。加载背景、图标和文字仍复用原 `GenerationOverlay`，不新增加载样式或协议字段。职责检查将动画留在已有共用 Hook 内，未增加界面区域或修改大型 `TaskNode.tsx`。当前模板 GET 返回 HTTP 401，未取得最新响应；继续依据已有 HTTP 模板、`src/api/canvasConfig.ts` 及正式投影核对 image/video 的结构和只读消费，未进行真实生成服务联调、全量测试或生产构建。

加载背景追加调整：图片与视频的“加载中／资源不可用”遮罩逐层继承 `NodeShell` 的默认背景，与原生成遮罩的背景来源一致。移除这两处遮罩的 `bg-card`，不新增或复制色值；图片已就绪的媒体底板和外置候选保持原有样式。复用现有媒体组件，无新增界面职责；高度保持、加载完成时序和接口数据均不变。

背景调整验证：现有 `scripts/canvas-media-height.browser.test.ts` 1 项通过，采样确认两类加载遮罩的计算背景均与各自 `NodeShell` 相同，已复核 `artifacts/media-height/image-loading.png` 和 `video-loading.png`；原有高度保持、失败和切换场景继续通过，`git diff --check` 通过。本次仅调整展示背景，未重复类型检查、全量测试或生产构建；模板核对仍沿用本节 HTTP 401 的限制。

加载样式统一：图片、视频的预览“加载中”直接调用现有 `GenerationOverlay`，不再分别维护纯文字加载层。共用组件增加可选展示参数 `label: string`，提供时只替换提示文案；原 `status` 调用仍按提交／排队／运行显示“提交中／排队中／生成中”。预览显示“加载中”，图片原上传提示保留“上传中”；这些参数只属于 React 展示，不写入节点协议。32px 旋转图标、原有图标颜色、上下排列、8px 间距、继承字体／背景、圆角及 `role="status"` 均复用共用组件。生成期间由外壳展示提示，预览层不重复叠加；资源失败仍保留“资源不可用”，不显示旋转图标。

加载组件复用验证：图片组件 6 项、视频组件 3 项及独立 Edge 1 项，共 10 项通过；类型检查与差异空白检查通过。逐帧记录确认两类节点的提交／排队／生成／预览阶段均只有一个状态提示，计算样式统一为 32px 旋转图标、16px 继承文字、8px 上下间距以及同源颜色与默认背景；两张加载截图已复核，高度保持和迟到结果隔离继续通过。本次未运行完整测试集、生产构建或真实生成服务，模板仍沿用上文 HTTP 401 的核对限制。

生成到预览的连续切换复核：此前检查记录样式与高度，但未连续对比切换帧中的图标／文字坐标。本轮补测发现，单结果图片与视频的高度和位置均稳定，多结果视频新增顶部信息时，封面区域的中心下移 11 个画布像素，导致预览提示随之移动。`VideoContent` 现将同一个 `GenerationOverlay` 放在整个视频正文容器中，和生成阶段共用正文中心，结果标题、操作行及抽帧列表不参与提示定位；正文容器沿用 12px 圆角。没有新增加载样式或坐标补偿，图片现有位置逻辑无需改动。

浏览器专项在持续逐帧采样中直接切换“生成中→加载中”，检查节点高度、图标中心、文字左上角及宽高，并在真实媒体下载完成后继续阻塞 `decode()` 的交付，确认此时仍保持原框和原位置。覆盖首次生成、重新生成、单／多结果以及 50%／75%／100%／125% 缩放；当前结果解码就绪后才恢复自然比例。协议边界保持上文定义，本轮模板 GET 超时返回 HTTP 000，未核对当前完整响应，继续使用既有 HTTP 模板与正式投影。组件职责检查仅移动现有视频加载层，无新区域或额外 Hook。

连续切换最终结果：`nodeSizes.test.ts`、图片／视频组件与上述浏览器专项共 4 个文件、23 项通过，TypeScript 与差异空白检查通过。8 组转换累计 160 帧的节点高度差均为 0，图标中心和文字边界的最大差异小于 0.001 个画布像素；完整流程另含解码等待、失败重试及切换，共采样 368 帧。已复核生成／加载及多结果视频截图。本轮只修正视频加载层定位，图片保留现有实现；未执行完整测试集、生产构建或真实服务联调。

| 阶段 | 展示规则 |
| --- | --- |
| 新建空节点、首次生成 | 保留现有 460×360 外框；上传占位继续采用既有本地比例预布局 |
| 已有结果再次提交、排队、生成 | 保留 React Flow 实测宽高，不退回默认占位 |
| 任务成功但缩略图尚未就绪 | 使用新结果估算宽度，保留上一内容高度并显示“加载中” |
| 当前缩略图加载并解码成功 | 按自然比例排版，完整画面淡入，连线随实际布局更新 |
| 缩略图加载／解码失败 | 原框内显示“资源不可用” |
| 生成失败与重试 | 错误区和下一轮生成沿用当前测量高度；已有错误文案及重试提交语义不变 |

实现入口为 [nodeSizes.ts](../../src/page/canvaspage/nodeSizes.ts)、[useMediaPreviewFrame.ts](../../src/page/canvaspage/nodes/taskNode/useMediaPreviewFrame.ts)、[ImageContent.tsx](../../src/page/canvaspage/nodes/taskNode/components/ImageContent.tsx) 和 [VideoContent.tsx](../../src/page/canvaspage/nodes/taskNode/components/VideoContent.tsx)。`TaskNode` 原有调用显式传入 `mediaProcessing` 以及 React Flow 的 `width/height`，尺寸函数只在此组件边界保留测量宽高；图投影、布局估算的协议 `size` 不被误当作测量值。端口继续由现有 `useNodeHandleResize` 监听实际外框并刷新。

共用 Hook 用 `offsetHeight / ResizeObserver.borderBoxSize` 保留加载前的高度。A→B→A、缓存命中、错误重试都只等待当前预览，旧的加载回调与解码 Promise 不改变新预览。

没有新增接口字段、节点状态、Store 字段或持久化字段。`node_type/kind/source/group_id/position/size/status/connections/inputs/content` 保持原层级，图片／视频结果继续只读当前 `selected_result_id` 对应的 `thumbnail_url`，`width/height` 的数值／可空约束不变；身份、版本、生成参数和媒体结果不由展示测量回填。核对依据为 `src/api/canvasConfig.ts`、`fixtures/node-templates.http.json`、[节点模板依据](canvas-config.md#画布节点结构核对依据)及[三接口字段对照](canvas-image-node-interface-comparison.md)。本轮 GET 当前模板在沙箱内被本机代理拒绝，沙箱外返回 HTTP 401「Token 无效」，未取得当前完整响应；隔离浏览器从已有 HTTP 模板构造 image/video 样例并调用正式图投影，不代表在线协议已验收。

验证命令、逐帧检查及边界见[高度保持验证](../engineering/development.md#图片视频高度保持验证2026-12-15)。

## 音视频节点秒时长展示（2026-12-14）

视频、音频节点右上角直接读取当前 `selected_result_id` 对应结果的平铺 `duration_seconds`，以 `toFixed(1)` 固定显示一位小数并加 `s`，例如 80 → `80.0s`。视频按宽高在前、时长在后的顺序使用 ` · ` 分隔，例如 `1274 × 714 · 80.0s`；音频没有宽高时只显示时长。图片仍只显示原有宽高。重命名编辑时沿用标题元信息隐藏规则。

显示顺序调整验证：仅交换 `TaskNodeHeader` 的标题信息拼接顺序，同步注释、文档示例和测试预期，不改变字段来源、空值处理或主结果切换。`mediaDuration.test.tsx` 与 `scripts/canvas-audio.browser.test.ts` 共 10 项通过，已复核视频标题截图；UTF-8 和 `git diff --check` 通过。本轮未重复构建或真实后端联调。

用户确认音频播放器右下角也采用同一秒字段、同样的 `80.0s` 格式；左下角已播放时间继续使用浏览器 `currentTime` 并显示 `mm:ss`。不再以浏览器原生 `duration` 更新总时长标签，也不从毫秒字段、生成参数或其他结果补值。秒字段可选 `number | null`，单位秒，无前端数据默认值；0 显示 `0.0s`，null／缺失时顶部省略时长及多余分隔点，播放器右下角保留未知占位 `--:--`。接口字段定义见[画布 HTTP 协议](canvas-http-protocol.md#节点字段)。

实现由 `TaskNode.tsx` 传递当前结果秒字段，`TaskNodeHeader.tsx` 负责标题拼接，`AudioContent.tsx` 传递给 `AudioPlayer.tsx` 展示；未新增节点字段、Store 状态或持久化内容。音频预加载、播放／暂停、失败重试、资源切换清理、选中与拖动保持原行为。历史视频弹窗及抽帧继续使用下节的毫秒字段，此处不改它们的单位。已检查组件职责：大组件 TaskNode 只增加既有结果字段透传，标题和播放器的展示均留在现有独立子组件，没有新增可拆出的业务区域。

上传期间的例外：显式上传占位尚无主结果，右上角使用本次预检的临时宽高与秒时长，同样按“宽高 · 时长”展示，缺失项省略，已取得的 0 保留，例如 `0 × 720 · 0.0s`；不挂载本地播放器。零尺寸的布局仍使用默认外框，不影响标题数据。上传成功后恢复上述正式结果读取，不用临时数据补值。来源、生命周期和验证见[上传占位标题元数据](../engineering/media-upload.md#上传占位标题元数据2026-12-14)及[本地零值规则](../engineering/media-upload.md#本地元数据零值与缺失值2026-12-14)。

当前模板接口经本机代理连接被拒绝，直连返回 HTTP 503，未取得当前响应；按 `src/api/canvasConfig.ts`、仓库模板样例及用户明确的平铺秒字段要求核对 video/audio 结果消费，不改节点容器、身份、布局或数据适配。

本轮验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/components/mediaDuration.test.tsx src/page/canvaspage/nodes/mediaToolbar.test.tsx src/page/canvaspage/nodes/taskNode/videoDuration.test.tsx --reporter=dot`，3 文件、60 项通过；覆盖一位小数、0／null／缺失、尺寸组合、重命名隐藏、结果变化与原生媒体事件不覆盖总时长，并回归媒体操作、历史弹窗和抽帧。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。

`node node_modules/vitest/vitest.mjs run scripts/canvas-audio.browser.test.ts --reporter=dot`，独立 Edge 1 项通过：真实 TaskNode／React Flow 中确认顶部与底部的 80.0s、视频 `1274 × 714 · 80.0s` 右对齐且不溢出；真实 WAV 的 12 秒元数据不覆盖接口 80 秒，播放、暂停、拖动、多选、只读、资源切换、空态高度及失败重试继续通过。媒体 404 为失败场景主动模拟，无未捕获页面异常。已复核 `artifacts/canvas-audio/node.png` 与 `video-header.png`；源码／测试／文档 UTF-8、207 个本地文档链接及 `git diff --check` 通过。测试沿用项目忽略规则，未强制加入 Git；未执行全量测试、生产构建或真实后端联调。

### 主结果切换复核（2026-12-14）

复核 `selectedCanvasResult`、`getNodeRenderMetrics`、`TaskNode` 的 memo 比较及音频组件参数传递：主结果切换通过 `selectNodeResult` 更新 content，生成新的节点 data 引用；时长和宽高均重新读取所选结果，音频总时长没有单独缓存。现有业务实现无需修改，本轮只补充浏览器回归和本说明。

`scripts/canvas-audio.browser.test.ts` 使用真实选择函数和真实 TaskNode／React Flow，在同一候选数组中连续切换 80 秒、12.25 秒、缺失、null、0，再切回原结果，验证标题和播放器同步更新。视频尺寸同步从 1274×714 切换为 1920×1080、640×360、720×1280、800×600；无尺寸时仅显示时长，尺寸及时长均为空时隐藏整个信息标签，不残留上一结果或多余间隔点。音频缺失或 null 时顶部隐藏、右下角显示 `--:--`。

候选刻意包含冲突的 `duration: 99000`、`duration_milliseconds: 88000` 和 `parameters.duration_seconds: 77`，确认没有回退；未选中的其他候选时长也不能补值。音频同地址切换保留当前播放器与播放状态，不同地址切换暂停旧音频、已播放时间归零；测试确认候选数组内容始终未被改写。

本轮 `node node_modules/vitest/vitest.mjs run scripts/canvas-audio.browser.test.ts --reporter=dot` 1 项通过；`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/components/mediaDuration.test.tsx src/page/canvaspage/nodeSizes.test.ts --reporter=dot` 2 文件、20 项通过。浏览器保留原有拖动、多选、播放／暂停、只读、失败重试等检查；404 是主动模拟的媒体失败，无未捕获页面异常。当前模板 GET 返回 401，未取得最新响应，仍依据已有协议及用户确认的字段；未重复生产构建、全量测试或真实后端联调。测试文件沿用既有忽略规则。

## 视频结果时长读取（2026-12-14）

普通节点的 `CanvasResult` 移除旧 `duration` 声明。视频抽帧 `nodes/function/video-frames.ts` 读取 `duration_milliseconds`，除以 1000 后沿用原来的逐秒采样、长视频间隔、末帧去重及最小 1 秒规则；缺失、非有限或非正时长仍仅尝试第 1 秒。抽帧底层继续由浏览器原生媒体时长约束实际时间，不改变加载、错误反馈和帧资源清理。

历史视频卡片 `nodes/taskNode/VideoResultModal.tsx` 只在毫秒值为正数时显示 `Math.round(duration_milliseconds / 1000)` 秒；例如 12500 显示 13s、400 显示 0s，0／null／缺失不显示。不从旧字段或 `duration_seconds` 回退，预览与设为主视频按钮保持原行为。该组件未新增独立界面职责，无需拆分。

字段为可选 `number | null`、单位毫秒、无前端补造默认值；共享定义见[画布 HTTP 协议](canvas-http-protocol.md)。当前模板 GET 返回 401，未核对最新响应；依据用户提供的真实上传响应、`src/api/canvasConfig.ts` 和仓库模板样例核对。定向测试与验证限制见[公共媒体上传](../engineering/media-upload.md#上传时长下游清理2026-12-14)。

## 已有连线位于节点下方（2026-12-11）

[画布基础样式](../../src/styles/base.less)在 React Flow 视口内将已有连线容器 `.react-flow__edges` 设为 `z-index: -2`，将组壳 `.react-flow__node-groupNode` 固定为 `z-index: -1`，选中组时也保持这个顺序。连线容器限制内部 SVG 的层级，选中线与组内线均在组背景下方。剪刀沿用默认标签层，同层普通节点排在标签之后，组成员作为组壳的同级元素保留自身层级。

拖拽中的临时连线使用独立的 `svg.react-flow__connectionline`，不在已有连线容器内，保留原有 `z-index: 1001`。连线动画、端口、选中行为及断开按钮沿用现有实现；本次只调整显示样式，不向节点、连线 Store 或画布保存包写入层级字段。

协议边界：已对照 `src/api/canvasConfig.ts` 和[节点结构核对依据](canvas-config.md#画布节点结构核对依据)。当前节点模板 GET 请求返回 HTTP 000，未取得最新接口响应；本次不修改任何节点字段、结构、类型或数据适配。

验证：独立无头 Edge 加载已安装的真实 React Flow、其默认 CSS 和编译后的项目 `base.less`，通过浏览器命中顺序核验普通边、组内边、选中普通边、选中组内边、连接选中节点的边及组内选中折线共 6 种场景，均低于遮挡节点和组框。夹具显式开启 `elevateEdgesOnSelect`，覆盖 SVG 内部层级为 1000／1001 的情况；当前应用未开启该选项。实际鼠标拖拽创建的临时连线仍为 1001，且不在已有连线容器内。修改前复现了组内连线覆盖节点，修改后检查通过；这是隔离渲染验证，不代表完整业务画布、真实后端或生产构建验收。

## 组与 Entity 状态背景（2026-12-18）

仅加深 `GroupNode.tsx` 和 `EntityNode.tsx` 的悬停／选中容器背景：未选中悬停为 `rgba(123,91,255,0.1)`，选中为 `rgba(123,91,255,0.14)`；选中后悬停继续保持选中色。组默认 `#eef0ff / 50%`、Entity 默认 `rgba(123,91,255,0.035)` 不变。组节点通过已有 `selected` 展示参数映射 `data-selected`，仅供 Tailwind 状态样式使用，不新增业务状态或写入节点；Entity 复用 `NodeShell` 原有状态属性。

原边框、投影、圆角、名称、图片适配、操作条间距、连线、拖动和选择规则保持不变。本次在已有组件职责内调整类名，无新增独立界面区域，不拆分组件。隔离 Edge 挂载真实 GroupNode／EntityNode，检查默认、悬停、移出、选中、选中悬停及取消选中，颜色符合上述值；尺寸、边框宽度和圆角不变，无页面异常。截图 `artifacts/node-state-background/hover-selected.png`。当前模板 GET 为 HTTP 401，未取得最新响应，沿用现有模板和 `src/api/canvasConfig.ts`；本次不改变节点字段或适配，仅验证展示状态。未重复单测、类型检查、生产构建或真实服务联调。

## 连线视觉端点贴合节点边缘（2026-12-18）

普通任务节点与 Entity 的左右连线显示端点改为节点卡片侧边，保留原端口的纵向高度；加号仍位于原位置，大小、间距、悬停／选中显隐均不变。此处的边缘是画布节点可见卡片边界，Entity 使用整个主体卡片边界，不改变内部视图的比例、留白或图片适配。

- `edges/edgeVisualAnchors.ts` 的 `nodeBoundaryPoint` 只读取 React Flow 运行态 `internals.positionAbsolute` 与 `measured.width`，将左右端口显示坐标投影到卡片边缘；分组节点使用绝对坐标，缩放不靠固定像素回推。未测量完成时保留原端点；顶部／底部端口保持原坐标。
- `TypedEdge.tsx` 继续使用原 0.35 曲率，底线、流光和线条命中路径共用贴边后的路径。`OrthTypedEdge.tsx` 保留原避障搜索及中间路线，仅在两端补齐到卡片边缘的线段；原删除入口和路径命中宽度不变。
- `edges/MagneticConnectionPreview.tsx` 独立负责单节点拖线预览。起点贴合节点侧边，未命中时终点跟随鼠标，有效目标使用其侧边坐标。`useCanvasConnections.tsx` 为正反向拖线传入[共用预览样式](../../src/page/canvaspage/edges/edgeStyle.ts)中的紫色圆头虚线（`#7B5BFF`，线宽 2px，`strokeDasharray="4 5"`），吸附时仍为虚线，圆点沿用线条颜色。[选区批量连线](#选区批量连线)按命中状态切换虚实，已建立的连线保持原样。

本次仅调整单节点预览描边。节点模板 GET 返回 HTTP 401，未核对最新响应。已对照[节点结构说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[现有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查任务节点、Entity 与组壳的连接字段边界，未改动节点、连接判定或保存格式。

职责检查仅抽出本次涉及的拖线预览组件（约 30 行）和无界面的坐标计算。存量大型 `Canvas.tsx` 保留现有跨区域状态与事件协调，未为本次视觉调整重构其他业务区域；两种边组件均维持原职责。

验证：隔离 Edge 修改前测得普通节点到 Entity 的线头距边缘为 +32／-32px；修改后曲线和折线在 0.1／0.25／0.5／1／2／4／8 倍缩放下两端偏差均为 0px。组内节点与组移动、自由拖线、原生端口吸附、画布显式候选、反向拖线及松到空白处取消通过，实际创建的 source／target 和端口 ID 未变；26px 加号与中心 20px 距离保持，未悬停目标仍隐藏，无页面异常。截图 `artifacts/edge-boundary/connected.png` 为隔离渲染样例，普通节点使用共享真实端口，Entity 使用真实组件，不代表线上素材服务联调。

`connectionDropTarget.test.ts`、`canvasConnections.test.ts`、`TaskNodeHandles.test.tsx`、`TaskNodeHandles.resize.test.tsx`、`Canvas.insert.test.tsx` 五个现有测试文件共 63 项通过；`tsc --noEmit -p tsconfig.json` 通过。当前模板 GET 返回 HTTP 401，未取得最新响应；继续对照 `src/api/canvasConfig.ts`、已有 `fixtures/node-templates.http.json` 及正式节点投影核对边界。本次不修改 text／image／video／audio／entity／group 的协议字段、结构或类型，仅消费浏览器布局测量；未执行全量测试或生产构建。

## 断开上下游连线快捷键

| 操作 | Windows | macOS | 断开范围 |
| --- | --- | --- | --- |
| 断开上游连线 | `Alt + [` | `Option + [` | 从选区外直接连入选区的所有线 |
| 断开下游连线 | `Alt + ]` | `Option + ]` | 从选区直接连到选区外的所有线 |

例如 `A → B → C → D` 中同时选中 B、C，左方括号组合只断开 A → B，右方括号组合只断开 C → D。两种操作都保留 B → C、全部节点和原选区。选中整个组时将组内成员计入选区，单独选中组员时只处理该成员。操作直接生效，不弹确认框，不提供右键菜单入口。

**快捷键断线不能撤销。** [画布状态](../../src/stores/canvasStore.ts)的 `disconnectSelection` 在一次更新中处理匹配的边，不增加历史记录。因为撤销和重做使用整图快照，已有快照也同步移除边 ID、来源和目标均相同的连线，避免恢复其他编辑时重新接回。悬浮剪刀和删除节点仍保留内部历史记录。

[画布快捷键](../../src/page/canvaspage/KeyboardShortcuts.tsx)已解除 Ctrl+Z 和 Cmd+Z 的画布撤销绑定。在空白区、节点、框选、连线、菜单关闭后和只读模式下，单按和重复按键都不移动历史指针、不额外保存，也不拦截编辑器的本地撤销。删除等操作本身仍按原规则保存。Ctrl/Cmd+Y、Ctrl/Cmd+Shift+Z 沿用重做和只读门禁。

[快捷键入口](../../src/page/canvaspage/KeyboardShortcuts.tsx)优先识别物理方括号键位。输入文字、输入法组字、按键自动重复、菜单或对话框内操作、画布只读时均不触发。未选节点或没有对应方向连线时不修改图，也不拦截按键。

[连线处理](../../src/page/canvaspage/canvasConnections.ts)按受影响的目标分别从零重排剩余正式入线，同步两端 `connections`，清理已断开来源的 `inputs.media_inputs` 槽位并将正文中的对应 `@` 引用还原为普通名称。保存沿用[两端连接同步](canvas-config.md#两端-connections-同步)，节点与保存格式不变。

2026-12-19 核对时，`GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态响应。按[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)与[已有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对了 text、image、video、audio、entity 的任务结构与组壳、组成员边界。断线依据运行态边的来源和目标，不读取模板中的占位引用，不改动素材结果或版本。

验证入口为 `KeyboardShortcuts.test.tsx`、`canvasStore.grouping.test.ts` 和 `scripts/canvas-selection-handles.browser.test.ts`。覆盖按键过滤、保留内部连线、组员选区、素材引用清理、历史快照与图序列化回读。隔离 Edge 使用已有样例实测图片和 Entity 多选断出线、单选图片断入线。macOS 仅模拟键盘事件，未进行真实后端保存联调。

## 选区批量连线

框选结束或追加选择后，若选中至少两个节点、包含可输出的任务节点，且选中的组壳少于两个，则在[统一多选预览](#建组和批量复制)右侧垂直居中显示一个“批量连线”加号。和[断开连线按钮](#曲线与折线的共用显示)共用画布坐标换算后，再加上固定的屏幕偏移。加号中心距右边缘 20 个屏幕像素，命中框为 26×26px。普通节点和 Entity 的独立加号保持隐藏。框选过程中、拖动节点时、只读或没有可用输出时不显示统一加号。恢复单选后沿用单节点交互。

- 批量拖线时只画一条紫色圆头预览线（`#7B5BFF`，2px）。在空白处或目标不可连接时显示虚线（`4 5`）。拖到选区外节点的输入加号或卡片本体且至少有一个来源可连时，切换为紫色实线，输入端显示白边紫色实心圆点，指针旁不显示数量。移出有效目标后恢复虚线并隐藏圆点。
- 松手重新命中，兼容来源各自建立一条独立的边。连接已有节点或新建下游时，只要新增了连线就不弹通知，包括部分来源被跳过的情况。没有可连接的来源或操作失败时仍提示。选区内部、无效端口、重复边、可能形成环路的边、上传和任务占位均不能新建连接。
- 拖到画布空白底面时，[新建菜单](../../src/page/canvaspage/panels/NodeCreationMenu.tsx) 只列出配置可创建且至少有一个来源兼容的类型。选择后在[固定松手点](canvas-node-placement.md#入口规则)新建一个下游并连入符合条件的来源。点到不兼容卡片时不打开新建菜单。键盘聚焦加号后激活也可打开菜单，Esc 取消本次拖线或菜单并保留原选区。
- 组内成员可作为来源。组壳只参与外框计算，不展开成员。连接校验使用当前 `connection_rules`、端口、已有边和环路，沿用单线的模型和参数规则。

[CanvasToolbar](../../src/page/canvaspage/components/CanvasToolbar.tsx) 在 React Flow 工具层装配[选区连线组件](../../src/page/canvaspage/components/CanvasSelectionConnectHandle.tsx)，与顶部打组条独立。选框使用所选节点的绝对位置和布局尺寸，按视口变换定位。选区与节点端口共用 [CanvasHandlePlus](../../src/page/canvaspage/components/CanvasHandlePlus.tsx) 的缩放外观。拖线预览、菜单和固定落点保留在当前选区组件内，切换画布或选区会清除，不写入节点、单线插入菜单或保存包。

单节点拖线、多选拖线和已建立的曲线／折线底线在 100% 缩放时均为 2px，屏幕线宽为 `2 × zoom` 个 CSS 像素。多选预览通过 Portal 挂载在 `document.body`，因此 `BatchPreview` 将加号右缘和终点的屏幕坐标除以缩放倍数，再对路径应用等比例缩放。这样线宽和虚线间距与画布视口同步，加号、指针和吸附圆点仍使用屏幕坐标。选中连线的流光和命中热区独立于底线。

隔离 Edge 验证使用 SVG 计算线宽和 `getScreenCTM()` 核对屏幕宽度。10%、25%、50%、100%、200%、400%、800% 下，单节点拖线、多选虚线与吸附实线、已建立的曲线与折线分别测得相同的 0.2、0.5、1、2、4、8、16 CSS 像素。各档均检查了加号右缘、指针和吸附圆点的对齐，移出目标后恢复虚线。另在 50% 下松手建成两条边，并验证[子流程编辑器](flows.md#子流程编辑器)的紫色实线预览。节点模板 GET 返回 HTTP 401，未核对在线响应。使用[已有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)并清空图片节点的素材占位数组进行隔离验证，本次只调整显示，不改变节点结构或保存格式。

[canvasBatchConnections.ts](../../src/page/canvaspage/canvasBatchConnections.ts) 共用预览、菜单、提交校验。连接已有目标时从它出发遍历一次下游，排除能由该目标到达的来源。[canvasStore.ts](../../src/stores/canvasStore.ts) 的 `connectSelection` 提交前复核选区和配置，保留旧入线相对顺序，按来源绝对位置从上到下、同高从左到右追加。新边的 `role` 取来源 `kind`，沿用 [canvasConnections.ts](../../src/page/canvaspage/canvasConnections.ts) 的目标入线编号和双向引用同步。整批只产生一条历史。按 Ctrl+Z 后新增边与下游保留，批量连线测试显式调用隔离夹具恢复后续场景。没有可连来源时不写图或历史。

以下为浏览器调用示例，两个目标分支互斥，不新增 HTTP 字段。

```ts
connectSelection(['a', 'b'], { nodeId: 'target', handleId: 'in-image' })
connectSelection(['a', 'b'], { kind: 'video', position: { x: 820, y: 320 } })
```

| 参数或返回值 | 类型 | 条件与含义 |
| --- | --- | --- |
| `selectionIds` | `string[]` | 必填，当前选区完整 ID 序列，按节点列表顺序复核，无默认值 |
| `destination.nodeId`、`destination.handleId` | `string` | 已有目标分支必填，实际命中的节点与输入端口 ID，无默认值 |
| `destination.kind` | `TaskNodeKind` | 新建分支必填，枚举见 [taskNodeSchema.ts](../../src/page/canvaspage/nodes/taskNodeSchema.ts)，受可创建配置限制，无默认值 |
| `destination.position` | `{ x: number, y: number }` | 新建分支必填，画布坐标，不吸附网格，无默认值 |
| 返回值 | `number` | 实际新增边数，选区失效、只读或无匹配时为 0。模板未就绪或异常时中止并提示 |

批量新建弹窗沿用普通新建菜单的宽度（`w-62`，默认 248px）和行布局。选项只展示图标、名称和配置描述，不显示可连接数量。全部兼容和部分兼容的类型均可选择，完全不兼容的类型仍隐藏。

历史验证（2026-12-19，解绑前）：`canvasBatchConnections.test.ts`、`scripts/canvas-selection-handles.browser.test.ts` 与单线插入、端口、命中、布局、图读写等 9 个文件共 155 项通过。隔离 Edge 验证了框选与 Ctrl 多选、100% 和缩小后的定位、输入端和整卡落线、Esc、只读、Ctrl+Z 和重做。全部可连与部分可连时均显示目标圆点，拖线期间无数量提示，成功新增连线后无通知。再次拖到已经全部连上的目标时仍提示无可连接节点，撤销只移除上一次新增的边。弹窗实测宽度为 248px，选项不显示计数，完全不兼容的类型未出现。新建后解除旧选框遮罩，菜单留在应用内以保持快捷键有效。应用源码与本次测试的独立类型检查通过，全仓类型检查仍有聊天测试缺少 `muse-chat-20261217.json` 及回调类型报错。

本轮模板 GET 返回 HTTP 401，未核对在线响应。对照[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和 `src/page/canvaspage/fixtures/node-templates.http.json` 检查 text、image、video、audio、entity 及 group 的结构边界。实际测试通过模板投影和图序列化回读验证新建视频及多种来源的双向引用，未修改素材结果、组壳、接口或持久化格式，未做真实服务联调。

## 节点叠放与取消选择

单击普通节点或 Entity 时，卡片移到同级最前方，其他卡片保持相对顺序。单独拖动节点时在起拖阶段置顶一次。点画布空白处或按 Esc 取消选中后，选中描边和工具栏消失，叠放顺序保留。框选结果只有单卡或单组时，松手后按单击的规则置顶。悬停、拖框途中、多选、Ctrl／Cmd 追加选择、批量拖动和 Alt 快捷连线不改写这份顺序。切换只读沿用当前顺序，刷新、离开或切换项目和画布后重新按加载顺序显示。

例如从前到后原为 C、B、A，单击 A 再取消选择后为 A、C、B。随后单击 B 再取消选择，顺序为 B、A、C。

[Canvas.tsx](../../src/page/canvaspage/Canvas.tsx) 只向 React Flow 传入排序后的显示列表。[useCanvasNodeStacking.ts](../../src/page/canvaspage/useCanvasNodeStacking.ts) 在组件内记录节点 ID 和组归属，每次投影复用最新节点对象。组成员在同组内调整，组框与直属成员整体移动，组框排在成员之前。已删除节点退出列表，新增和换组节点按业务数组的先后追加。选区、资源、折线避障、历史记录和保存仍读取原图。点击置顶不会触发额外保存或撤销，也不写入浏览器存储、节点 `zIndex` 或卡片包。

主画布按以下职责拆分，各入口均位于 `src/page/canvaspage/`。

| 入口 | 职责 |
| --- | --- |
| `Canvas.tsx` | 组合 React Flow、视图样式、选中连线高亮、工具条与各交互回调 |
| `useCanvasNodeDrag.ts`、`useCanvasSelection.ts` | 处理拖动吸附和位置变更，按业务顺序计算选区、组范围与操作条位置 |
| `useCanvasConnections.tsx`、`canvasConnectionHandles.ts` | 处理拖线命中、连接预览与快捷连线，与插入菜单共用默认端口选择 |
| `components/CanvasInsertMenu.tsx` | 显示空白处和连线插入菜单，按冻结落点创建节点并记录撤销 |
| `useCanvasViewport.ts` | 管理初始视口、聚焦、小地图、指针高亮和手势监听 |
| `useCanvasMediaInput.ts`、`useCanvasImageResources.ts` | 处理粘贴、文件选择、拖放及主图资源释放 |
| `useCanvasGroupActions.tsx` | 管理组操作上下文、工作流表单和模板封面 |

本轮请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态响应。按[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[模板类型](../../src/api/canvasConfig.ts)及[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video、audio、entity 的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 及 `content.results` 结构，组壳仍从 `group_data` 读取。叠放只使用 React Flow 的 `id`、`type` 和 `parentId`，不改变模板、素材转换、上传回执或保存适配。

叠放回归由 `useCanvasNodeStacking.test.ts` 和 `scripts/canvas-selection-handles.browser.test.ts` 覆盖。隔离 Edge 验证了悬停、单击切换、空白取消、单节点拖动、Ctrl 多选、同 ID 切换画布、空白处新建及刷新。点击前后，`fromReactFlowGraph` 生成的完整保存投影与撤销、重做栈长度一致。组内置顶、整组移动、打组解组、节点增删和结果更新使用单元测试验证，未调用真实保存服务。

本轮拆分后，21 个文件共 292 项定向测试通过，其中包括选区交互、新建聚焦、连线展示三项隔离浏览器测试。独立目录生产构建通过，仍有 MediaInfo WASM 路径和大分包提示。全仓类型检查受聊天测试缺少 `muse-chat-20261217.json` 以及相关回调参数类型报错影响。仅排除这 4 个聊天测试文件后，包含画布浏览器用例的类型检查通过。

## 任务卡片与连线端口

[TaskNode.tsx](../../src/page/canvaspage/nodes/TaskNode.tsx) 按类型分发主体与普通任务。普通任务在节点层保留卡片外壳、所选结果、正文编辑与生成提交的协调。提示词样例、正文和视频历史仍按原条件懒加载，节点标识、焦点边界和[叠放顺序](#节点叠放与取消选择)保持不变。

本次拆分核对了[节点模板类型](../../src/api/canvasConfig.ts)和[仓库响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)中四类普通任务的身份、来源、分组、位置、尺寸、状态、连线、输入和结果结构。模板的 `status.state` 与卡片订阅的运行态状态分属不同层级。样例仍含旧的 `inputs.skills`，当前 Skill 读写沿用 `inputs.skill_refs`。本次请求[节点模板接口](canvas-config.md#画布节点结构核对依据)返回 401，未核对线上最新响应。主体、组、节点投影及保存格式沿用原实现。

在隔离的 Edge 中对照拆分前后的节点空态、加载与失败、结果展示，三组截图一致。改名保存与取消、文本键盘缩放、断线后立即提交和草稿同步均已检查。另用同一份模板数据对照了 92 组节点状态，顶部工具栏、底部操作区、Try 与错误展示一致。本地旧显隐脚本使用的 `nodeType` 等字段未通过现有图投影校验，替换为模板样例后仍有一项历史预期差异。空闲 Entity 在拆分前后均未显示 Try。

| 入口 | 职责 |
| --- | --- |
| [TaskNodeHeader.tsx](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeHeader.tsx) | `EditableTaskNodeHeader` 管理改名草稿、新建标记和标题数据来源。上传占位使用临时元数据，正式标题使用媒体尺寸与当前结果秒数，展示复用 `TaskNodeHeader`。 |
| [TaskNodeToolbar.tsx](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeToolbar.tsx) | 解析顶部工具栏配置，过滤已退役动作与非生成来源的重新生成入口，复用 `SchemaNodeControls`。 |
| [TextNodeResizeControl.tsx](../../src/page/canvaspage/nodes/taskNode/components/TextNodeResizeControl.tsx) | 可编辑画布上单选、非拖动且未编辑正文时显示文本缩放手柄。拖拽与方向键沿用原尺寸限制和保存入口。 |
| [useTaskNodeVisibility.ts](../../src/page/canvaspage/nodes/taskNode/useTaskNodeVisibility.ts) | 区分提交、生成、上传和失败状态，协调遮罩、上下操作区与 Try 入口。 |
| [useTaskNodeActions.ts](../../src/page/canvaspage/nodes/taskNode/useTaskNodeActions.ts) | 连接工具栏与 Try 的动作分发、图片编辑命令、视频历史和生成入口。底部操作区及失败重试共用节点层的提交状态。 |
| [useNodePromptDraft.ts](../../src/page/canvaspage/nodes/taskNode/useNodePromptDraft.ts) | 管理提示词、样例、素材及 Skill。断线同步和文本生成前的即时检查共用引用清理逻辑。 |
| [TaskNodeHandles.tsx](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeHandles.tsx) | 普通任务和主体只传入节点类型、可连接状态。组件按类型读取静态端口，输入和输出共用渲染逻辑，分别按方向判断权限。 |
| [TaskMediaContent.tsx](../../src/page/canvaspage/nodes/taskNode/components/TaskMediaContent.tsx) | 将当前结果、节点尺寸和抽帧预览交给媒体组件，[useVideoFrameSamples](../../src/page/canvaspage/nodes/function/video-frames.ts) 在节点卸载时释放临时地址。保留图片候选切换和原生音频控件的选中行为。 |
| [TaskImageEditors.tsx](../../src/page/canvaspage/nodes/taskNode/components/TaskImageEditors.tsx) | 图片卡片持有编辑尺寸，单选时才挂载懒加载的图片、相机和打光编辑器。切换选区时清除尚未执行的打开请求。 |
| [useTaskTextEditing.ts](../../src/page/canvaspage/nodes/taskNode/useTaskTextEditing.ts) | 管理正文草稿、焦点和提交。滚轮在捕获阶段将 `textContentRef.current` 交给 [handleNodeWheelCapture](../../src/page/canvaspage/nodes/nodeWheel.ts)，沿用内部滚动、1px 边界容差与 Ctrl/Meta 缩放放行规则。操作区的 Portal 仍按节点归属判断，编辑期间保留生成草稿。 |
| [useTaskMentionOptions.ts](../../src/page/canvaspage/nodes/taskNode/useTaskMentionOptions.ts) | 单选时订阅上游素材，按节点 ID 去重，保留引用同一资产的不同节点。 |

普通任务的 `-wide` 宽端口只供历史连线定位，继续沿用原来的 ID 和方向，不响应指针。主体节点只挂载 `in-entity` 和 `out-entity`。左右加号的位置按端口方向和缩放计算一次，禁用端口保留布局。所有端口均为前端视图，不写入节点、保存包或撤销记录。

[useCanvasConnections.tsx](../../src/page/canvaspage/useCanvasConnections.tsx) 中的 React Flow 端口提示、拖线预览、松手落点和 Alt 快捷连接共用类型、重复边、自连和环路预检。输入端反向拖线先还原来源和目标再校验。预览只控制高亮和临时路径，松手重新读取最上层命中，最终由 Store 用当前图复核。Alt 再次点击同一节点或点击空白会清除待连接状态，无效快捷连接保持静默。

本次模板 GET 返回 HTTP 401。依据[配置说明](canvas-config.md#画布节点结构核对依据)、[模板类型](../../src/api/canvasConfig.ts)和[已有响应样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video、audio、entity 的类型、来源、位置、尺寸、状态、连接、输入和结果形态，以及 group 的 `group_data` 组壳。未修改节点结构、接口适配或持久化协议，未取得当前登录态响应。

拆分后 28 个文件共 282 项定向测试通过，覆盖端口权限、测量、挂载、编辑器延迟加载、素材展示和生成操作。另有 6 项隔离浏览器测试通过，生产预览中对视频、图片、文本、音频和主体分别验证了加号与卡片落点、反向拖线、移出预览、缩放和撤销。测试入口见[单节点连线与任务卡片回归](../engineering/development.md#单节点连线与任务卡片回归)。构建通过，仍有 MediaInfo WASM 路径及分包体积提示。全仓类型检查受 4 个聊天测试缺少 `muse-chat-20261217.json` 及关联参数类型错误影响，排除这 4 个文件后的类型检查通过。

## 两侧加号固定屏幕尺寸（2026-12-18）

普通任务节点和 Entity 共用 `TaskNodeHandles.tsx`，左右加号订阅 React Flow 的缩放值 `transform[2]`。当前外观在 10%～50% 缩放时由 18px 平滑增至 26px，50% 及以上保持 26px，图标按 `14 × 圆底尺寸 / 26` 等比调整；白底灰色图标及投影移到不接收指针事件的[CanvasHandlePlus](../../src/page/canvaspage/components/CanvasHandlePlus.tsx) 内层 `span`。真实命中框始终为 26×26px，中心距节点边缘始终为 20px，以免小比例时难以点击或改变连线测量。图标、圆底、命中框和侧边偏移各自除以 zoom 后布局，圆底为 `#fff`，图标为 `#667085`，屏幕投影为 `0 2px 8px rgba(15,23,42,0.16)`。纵向仍按原端口布局定位，默认最小尺寸已覆盖；左右 transform、方向权限、只读、顶部／底部端口及隐藏宽端口保持不变。此说明替代此前所有缩放下圆底固定 26px 的外观记录。

普通任务节点和 Entity 的左右加号跟随卡片叠放。B 遮住 A 时，悬停 A 露出的部分或加号只控制加号显隐。重叠处仍由 B 接收鼠标事件，包括 B 遮住的 A 加号位置。点选 A 后可从露出的加号拖线，点击空白取消选中后[保留当前叠放顺序](#节点叠放与取消选择)。

[base.less](../../src/styles/base.less) 的通用端口尺寸和层级规则排除左右加号。[styles.less](../../src/styles/styles.less) 不给端口容器或加号指定层级，左右加号沿用 React Flow 的居中定位，悬停和拖线时无需重设位置。单选时加号常显，未选中时默认隐藏，移入加号可保持悬停。只读和方向权限由 `TaskNodeHandles.tsx` 控制。

本次精简后，11 个文件共 101 项定向测试通过。`scripts/canvas-selection-handles.browser.test.ts` 在隔离 Edge 中加载上述两份样式，验证悬停卡片和露出的加号时卡片层级不变，端口容器和加号的 `z-index` 均为 `auto`，遮挡处仍命中上层卡片，拖线时两端中心不偏移。当前模板 GET 返回 HTTP 401，核对依据为[节点叠放与取消选择](#节点叠放与取消选择)所列本地样例和类型。本次未改节点字段或保存格式。

此前的尺寸验证在隔离 Edge 中覆盖 10%／25%／50%／100%／200%／800% 缩放，加号外观为 18～26px，命中框为 26px，10% 实际拖线创建成功，未悬停目标仍隐藏。三类工具栏同时核对统一 12px 名称间距，详见[顶部操作条间距](node-toolbar-schema.md#顶部操作条间距2026-12-18)。`groupToolbarLayout.test.ts`、`mediaToolbar.test.tsx`、两个 `TaskNodeHandles` 测试及 `connectionDropTarget.test.ts` 共 58 项通过，类型检查通过。截图为 `artifacts/node-controls-spacing/low-zoom.png`。当时模板 GET 返回 HTTP 401，未运行生产构建或真实业务服务联调。

框选或追加选择达到两个及以上节点时，所有选中节点（含 Entity）的左右加号立即隐藏，悬停或拖动选区时保持隐藏，恢复单选后按原规则显示。样式复用 `Canvas.tsx` 的 `data-heavy-selection="true"`，只对 `.react-flow__node.selected` 下的 `.tc-handle--plus` 关闭过渡、设为透明并覆盖内联指针事件，避免从隐藏加号误起线。选中单个组也会设置该标记，但组壳没有这类加号，未选中的组内成员仍可悬停显示。端口 DOM 和尺寸保留，已有连线测量、整卡落线规则和打组操作不变。

多选验证（2026-12-19）：隔离 Edge 用例 `scripts/canvas-selection-handles.browser.test.ts` 在松手前从一张图片框选到图片和 Entity，确认四个加号透明且不接收指针事件，端口宽度仍为 26px。另验证了选区拖动、框选操作栏、Ctrl 追加多选、未选节点悬停、恢复单选后拖线和已有连线显示。与端口权限、尺寸测量及落点测试合计 20 项通过。当前模板 GET 返回 HTTP 401，未取得在线响应。依据[画布节点结构核对说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和 `src/page/canvaspage/fixtures/node-templates.http.json` 核对六类节点边界，本次只改样式，未改节点字段、结果或保存格式。

连线准备／拖拽阶段也沿用上述显隐：旧 `[data-connecting-active="true"]` 全局兼容端口高亮选择器统一排除 `.tc-handle--plus`，避免 image／video／audio／subtitle 或 any 类型规则覆盖隐藏状态，让其他节点加号全部亮起。非加号端口的兼容高亮保留；没有修改连线状态、候选匹配、落点或提交逻辑。隔离 Edge 复现旧样式在起线后令未悬停 image／any 加号由 0 变为 1；修复后四种连接类型下非悬停／非选中加号均为 0，选中起点与悬停 Entity 目标为 1，移出隐藏，实际鼠标拖线创建连接及结束清理正常，无页面异常。截图位于 `artifacts/node-handle-connecting/dragging.png`；本次仅局部 Less 选择器调整，未重复单测、类型检查或完整构建。

白底加号验证：隔离 Edge 逐一验证普通节点和真实 Entity 的默认隐藏、节点悬停显示、移出隐藏、选中常显、取消选中隐藏，确认白底、灰色加号和投影。10%～800% 尺寸、图标及间距检查、连续缩放、组内节点、悬停位置和实际拖拽连线通过；截图位于 `artifacts/node-handle-appearance/`。端口权限、批量测量和 `connectionDropTarget` 三个测试文件共 19 项通过。当前模板请求 HTTP 000，未核对最新在线响应；本次仅外观和 CSS 显隐调整，未重复类型检查或完整构建。下方 22px 描边圆圈阶段的验证为历史记录，当前尺寸以上文为准。

`useNodeHandleResize.ts` 同时监听端口容器和左右加号的真实尺寸。端口定义由静态节点类型决定，切换类型时重新绑定观察，权限变化只更新可见性与命中状态。缩放触发布局测量，平移不触发缩放订阅，卸载释放本层和加号的监听。

验证：隔离 Edge 使用真实 React Flow、共享任务端口和真实 `EntityNode`，覆盖 0.1／0.25／0.5／0.75／1／1.25／2／4／8 倍缩放，4 个加号的尺寸、图标、20px 间距误差小于 0.15px；隐藏宽端口中心同步。连续缩放中尺寸及间距误差小于 0.04px；悬停不改变中心，鼠标拖拽可创建连线，节点高度改变及组内节点仍可测量。React Flow 使用整数 `offsetWidth/offsetHeight` 测量端口，极端缩放的端点取整误差实测不超过 2px；未改库内部测量或连线协议。截图位于 `artifacts/node-fixed-handles/`。

`TaskNodeHandles.test.tsx` 与 `TaskNodeHandles.resize.test.tsx` 共 12 项通过，覆盖方向权限、只读、批量去重、多画布隔离、加号尺寸通知和 StrictMode／卸载清理；TypeScript 类型检查通过。当前节点模板 GET 为 HTTP 000，未核对最新在线响应，继续依据 `src/api/canvasConfig.ts`、已有 `node-templates.http.json` 与现有节点投影核对普通节点及 Entity 边界。本轮不改变 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content`、端口 ID、生成或保存数据；未运行完整构建或真实服务联调。

## 刷新时的端口尺寸批量测量（2026-12-11）

`TaskNodeHandles.tsx` 的实际端口层继续接受 ResizeObserver 测量，监听职责提取到 `nodes/taskNode/useNodeHandleResize.ts`。同一 React Flow 实例共用一个观察器，一轮通知中的节点 ID 去重后一次传给公开的 `useUpdateNodeInternals`；该 API 自行安排一个动画帧，不再每个节点各安排一帧，也不额外等待第二帧。React Flow 内部会在更新尺寸后通知订阅者，因此合并也减少了同一批变化中的重复通知。

注册表以 React Flow Store 的稳定 `getState` 函数区分画布，不使用每次 Hook 返回的包装对象；多画布互不混合。每个端口层卸载时解除监听，最后一层卸载后断开观察器并删除注册项；迟到通知只处理仍登记的层，StrictMode 清理重放不会留下旧观察器。只变化一个节点时仅刷新该节点，保留图片内部高度改变而外框不变时的端口定位能力。

影响范围为普通任务与 Entity 复用的端口层测量；不改 Entity 图片展示、连线句柄身份、权限、DOM、焦点、生成或保存流程。原组件未增加完整界面区域，无需进一步拆 JSX。新增注册表仅为浏览器测量资源，不进入节点数据、接口或持久化格式。依据 `src/api/canvasConfig.ts`、已有节点样例及[模板说明](canvas-config.md#画布节点结构核对依据)核对边界；当前模板 GET 返回 HTTP 401，未核对最新响应。

同一 5 节点隔离样例保留 StrictMode，`raf-before`／`raf-after` 各三次：

| 指标 | 合并前 | 合并后 |
| --- | --- | --- |
| 每次刷新动画帧回调数量 | 6／6／6 | 2／2／2 |
| 动画帧回调累计耗时 | 21.747／12.432／10.924ms | 4.177／3.875／3.669ms |
| 累计耗时中位数 | 12.432ms | 3.875ms |
| 单次回调最大耗时 | 6.682／4.227／3.882ms | 4.013／3.681／3.472ms |

这里累计的是整次刷新录制中的回调执行时长，不能与截图的单次 80ms 等同。样例未复现真实画布的 80ms 警告；`loadend` 优化后的同期测量仍为 146.541～163.419ms，未消除同步挂载。环境存在波动，不将本轮 XHR 耗时差全部归因于端口批量处理。

浏览器在录制后只修改图片节点内部端口层高度，确认外框高度不变时连线路径随之更新，恢复高度后路径恢复；同时验证视频操作区输入、切换选中后草稿保留及零生成请求。定向测试覆盖同画布合并、不同画布隔离、相同 ID 去重、迟到通知、卸载、StrictMode 重放与既有端口权限。测试入口和输出见[挂载性能诊断](../engineering/development.md#画布挂载性能诊断)。React DevTools 提示和隐藏署名的 React Flow 提示不属于这次性能优化，未修改日志或署名设置。

## StrictMode 下的首次挂载开销（2026-12-11）

`useNodePromptDraft.ts` 不再为未启用的系统提示词创建本地状态、无条件写入 Store 或添加撤销记录。旧运行态已启用 `showSystemPrompt` 且正文缺失时仍沿用原默认回填，同一节点后续启用时也会回填；已保存正文保持原值，兼容 `remoteRunner.ts` 的既有读取。不清理原节点扩展字段，不改变生成协议。

原拼图弹窗已无打开入口，预览结果也未被 JSX／动作消费；普通任务节点移除该闲置区域的状态、初始化 Effect 和异步画图。已有 `mosaicImages` 等字段保持原样，不迁移、不删除；`runner/mosaicRunner.ts` 本轮不修改。`function/video-frames.ts` 清理抽帧时，空数组沿用原引用，避免 StrictMode 清理重放触发额外渲染；有帧时继续清空并释放 Blob URL。`src/main.tsx` 的 StrictMode 保留。

本轮仅处理普通 text/image/video/audio 节点挂载，不改变 Entity 分发、节点 DOM、编辑草稿或生成入口。已检查存量大组件职责：删除的是闲置初始化，没有新增界面区域，依照仓库约定不顺带拆分未涉及的现有交互。节点协议依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 及[模板说明](canvas-config.md#画布节点结构核对依据)；当前模板 GET 返回 HTTP 401，未核对最新响应。本轮不改节点协议字段、结果适配或保存格式。

相同开发服务、StrictMode、独立 Edge、5 节点隔离夹具和 CPU 采样配置下各录制三次：

| 指标 | 优化前 | 优化后 |
| --- | --- | --- |
| 画布快照 XHR 完成处理耗时 | 239.021／233.593／220.644ms | 199.097／185.669／205.392ms |
| 中位数 | 233.593ms | 199.097ms（减少约 14.8%） |
| 每个普通任务节点渲染次数（含 StrictMode） | 10 | 4 |
| 普通任务挂载期间的节点数据写回次数 | 4 | 0 |

表格采用 `before-summary.json` 与最终源码的 `final-summary.json`。首轮优化后的 `after-summary.json` 中位数为 151.994ms，后续录制存在环境波动，因此以最终独立复测的约 14.8% 为本轮结果，不承诺固定降幅；各轮优化后渲染次数和写回次数一致。计量的是响应到达后的主线程处理，包含同步渲染，不是后端等待时间。剩余挂载仍会阻塞；该样例不代表用户真实画布的 958ms 已消除，也不是生产构建性能验收。执行方式与夹具边界见[挂载性能诊断](../engineering/development.md#画布挂载性能诊断)。

验证：6 个定向测试文件共 62 项通过，覆盖真实任务挂载、旧系统提示词启用／自定义正文保留、抽帧释放、失败重试与发送门禁、节点操作区和视频预览；新增挂载断言调整后单独复跑 7 项通过。最终 TypeScript 类型检查、`git diff --check`、UTF-8 与本地文档链接检查通过。浏览器检查视频节点提示词输入、切换选中后草稿保留及零生成请求通过。测试与诊断文件按现有规则被 Git 忽略，未执行生产构建或真实后端联调。

## 选中节点的连线动画

`Canvas.tsx` 的 `viewEdges` 对高亮连线设置仅供展示的 `animated: true`。单选普通节点时高亮所有入线和出线。框选或追加多选时，只高亮两端都在选区内的连线。组和组外节点混选、选择多个组时，[选区逻辑](../../src/page/canvaspage/useCanvasSelection.ts)复用复制和断线快捷键的 [getSelectedNodeIds](../../src/stores/canvasStore.ts)，将选中组的成员计入动效范围。单独选中成员不扩大到同组其他节点，跨选区连线保持静止。`TypedEdge.tsx` 与 `OrthTypedEdge.tsx` 将该属性用作自定义流光开关：完整实线保留（当前默认与选中配色见上文“连线默认与选中配色”，原灰色内联值由局部 CSS 覆盖），每段亮芯从淡紫尾部（`#c4b5fd`）渐变到紫色亮头（`#8b5cf6`），宽 3px，比 2px 底线更粗；亮芯及外圈光晕从来源端沿路径移向目标端。切换选中节点时更新关联边，取消选择或单独选中一个组时停止；拖动节点、平移或缩放视口期间沿用静态轻量连线，结束后按当前选区恢复动效。

`edges/EdgeFlowHighlight.tsx` 为曲线和折线共用的装饰组件，复用底线的同一条 `d` 路径，使用 `pathLength: 96` 归一化长度，每 32 单位重复一段流光，一条连线约同时展示三段均匀分布的流光，端点处允许部分亮段进入或离开。淡紫亮芯以 `10 22` 虚线模式绘制，再用 15 层逐渐缩短的紫色圆头描边细分叠色：第 i 层（1～15）的起点为 `i × 10 / 16`，不透明度为 `1 / (16 - i)`，层叠后的紫色占比逐步增加至 1，避免两三段硬切色。每层通过 CSS 变量 `--edge-flow-phase` 保持起点偏移，末端对齐；该变量必须使用带 `px` 的长度值。底层保留淡紫色、9px 宽、0.1 不透明度的圆头光晕。`styles.less` 使用 1.6 秒线性 CSS 动画，各层偏移从 `var(--edge-flow-phase, 0px)` 移到 `calc(var(--edge-flow-phase, 0px) - 32px)`，统一长度类型以保证连续插值；结合归一化路径，每周期移动 32 单位，相当于 4.8 秒移动整条路径。2026-12-17 按用户反馈将周期从 0.8 秒延长至 1.6 秒，速度减半；路径按比例归一化，因此长短连线的全程时间相同，屏幕像素速度随线长及缩放变化。流光组统一应用 `drop-shadow(0 0 5px rgba(139, 92, 246, 0.25))` 增加淡紫色柔光；完整底线不发光。不使用逐帧 React 更新或 DOM 路径测量。组件声明 `aria-hidden` 与 `pointerEvents: none`，命中热区、端点标记和连线层级沿用原实现，剪刀显隐见[曲线与折线的共用显示](#曲线与折线的共用显示)。

紫色叠色层统一放在 `canvas-edge-flow__gradient` 中，使用 `blur(0.25px)` 轻微柔化相邻色阶边界，减少亮芯发虚。淡紫底芯独立保留清晰的圆头轮廓；9px 宽光晕和 5px 外圈柔光的不透明度分别从 0.2／0.5 降到 0.1／0.25，宽度与紫色渐变保持不变，当前周期统一使用上文的 1.6 秒。不增加描边层数，也不引入逐帧计算。

`animated` 仍只派生到展示边，不写回 Store、节点 `connections` 或保存包，不新增节点协议字段。样式显式覆盖 React Flow 的非分层内置动画，使底线保持实线且静止；系统 `prefers-reduced-motion: reduce` 时隐藏流光并停止其动画，保留当前状态颜色的完整底线。此次检查了大组件拆分机会，将新增装饰职责独立为两类连线共用的小组件，Canvas 继续负责选中状态协调，不拆分无关区域。

协议依据为 `src/api/canvasConfig.ts` 及[节点结构核对依据](canvas-config.md#画布节点结构核对依据)；本轮 GET 当前节点模板接口返回 HTTP 401，未核对最新响应。本次不改变 text/image/video/audio/entity/group 的结构、类型、结果适配或持久化格式。

专项验证入口为 `node node_modules/vitest/vitest.mjs run scripts/canvas-edge-flow.test.ts`：使用独立 Vite 和无头 Edge，挂载真实 React Flow、两类自定义连线与实际样式，通过源码中的展示边映射驱动选中关联关系，隔离业务节点和后端。检查底线与流光颜色、实线静止、路径一致、亮段偏移、减少动态效果、取消／切换／多选及视口移动，截图写入 `artifacts/edge-flow/selected.png`；测试文件按现有 `.gitignore` 保留在本地，不代表完整业务画布或真实接口验收。此前内置动画阶段的 `Canvas.insert.test.tsx` 有两项 Backspace 失败，关闭动画后仍复现，不作为本轮流光验证结果。

本轮验证：TypeScript 检查与 `git diff --check` 通过；上述隔离浏览器用例 1 项通过，最终颜色与 3px 线宽、两类走线、选中与视口状态、底线及流光独立动画均已检查。固定动画中段后复核截图，确认蓝色亮段及渐淡尾部清晰可见，未关联边保持原样。未运行完整业务画布、生产构建、全量测试或真实后端联调。

多段流光调整验证：更新后的隔离浏览器用例 1 项通过，沿真实曲线及折线采样 SVG 描边命中，固定相位下均检测到三个彼此分离的亮头；同时回归颜色、线宽、动画偏移、减少动态效果与选中状态，复核三段流光截图。`git diff --check` 通过；本轮只调整 SVG 常量与 CSS 动画周期，未重复类型检查、完整业务画布或生产构建。当前模板 GET 仍返回 HTTP 401。

2026-12-14 紫色渐变与宽光晕验证：隔离浏览器用例 1 项通过，检查曲线／折线的淡紫与紫色、渐进叠色、各层末端对齐及周期一致、3px 亮芯、9px 半透明光晕、5px 柔光、圆头、三个分离亮段以及原有 0.8 秒周期；选中切换、视口移动、灰色底线静止和减少动态效果回归通过，已复核实际截图。TypeScript 与 `git diff --check` 通过。修改仅涉及共用流光组件和样式，当前模板 GET 返回 HTTP 401，不改变节点结构或保存数据；细分渐变增加了选中关联边的 SVG 描边层数，未执行大量连线的性能验收、完整业务画布或生产构建。

2026-12-14 渐变柔化验证：隔离浏览器用例 1 项通过，曲线与折线均检查叠色层的 0.6px 柔化、淡紫底芯无模糊滤镜、原有光晕和速度；选中及减少动态效果回归通过。已检查普通视图与四倍放大截图 `artifacts/edge-flow/gradient-detail.png`，确认色阶交界柔化且圆头保留。类型检查与 `git diff --check` 通过；当前模板 GET 仍返回 HTTP 401，未取得最新响应。本次不改变节点协议，未验收大量连线性能或生产构建。

2026-12-14 流光静止修复与淡光晕验证：复现了无单位数字与 `calc` 混用导致的离散动画，0～200ms 内所有 17 层的实际偏移增量均为 0；跳到一个完整周期后虚线位置重复，视觉上像静止。统一相位和关键帧的长度单位后，全部层在 200ms 内连续移动 -8 单位。此前仅检查偏移“发生变化”和固定相位截图，未发现整周期跳变，不能作为连续运动的证据。现有浏览器用例已补充每层位移断言及曲线／折线在 0、200ms 的实际 PNG 像素差异检查，并回归淡光晕、清晰底芯、渐变、圆头、选中与减少动态效果；1 项通过，普通及四倍放大截图已复核，帧图位于 `artifacts/edge-flow/{smooth,orth}-{0,200}.png`。当前模板 GET 返回 HTTP 401，未核对在线响应；本次不改变节点协议，未验收完整业务画布、生产构建或大量连线性能。

### 流光减速验证（2026-12-17）

仅调整 `src/styles/styles.less` 的共用动画周期及相关中文注释，曲线／折线统一从 0.8 秒改为 1.6 秒，整条路径用时从 2.4 秒改为 4.8 秒。现有 `scripts/canvas-edge-flow.test.ts` 同步检查新周期、200ms 内每层偏移 -4 单位，并将历史灰色底线断言对齐当前紫色选中态；固定截图采样时间等比例延长，保持原采样相位。

执行 `node node_modules/vitest/vitest.mjs run scripts/canvas-edge-flow.test.ts`，退出 0，1 项隔离 Edge 用例通过：覆盖两类走线的 17 层连续位移及实际帧差异、三段亮头、底线静止、选中切换／取消／多选、视口移动恢复和减少动态效果。已复核 `artifacts/edge-flow/selected.png`；Less 编译与 `git diff --check` 通过。首次测试因沙箱阻止 esbuild 子进程而未启动，按权限流程重跑通过。测试沿用 Git 忽略规则；本次为样式参数调整，未运行类型检查、全量测试、生产构建、完整业务画布或大量连线压力测试，减速不代表渲染性能改善。

已对照 `src/api/canvasConfig.ts` 与[节点结构核对依据](canvas-config.md#画布节点结构核对依据)，本次无节点字段或适配变更。当前模板 GET 被本机代理拒绝，HTTP 000，未核对最新在线响应。

### 大量连线性能检查（2026-12-14）

**结论：当前流光在大量同屏连线场景下明显掉帧，不能报告为性能验收通过。** 本轮只增加本地压力测试和记录，不调整产品效果。执行 `node node_modules/vitest/vitest.mjs run scripts/canvas-edge-flow-performance.test.ts`，用真实曲线／折线组件、样式及展示边映射，完成 108 次静止视口的开关对照和 6 次模拟连续平移缩放采样，共 114 次；脚本执行成功表示采样与恢复检查完成，不表示流畅性达标。复现方式见[连线流光压力测试](../engineering/development.md#连线流光压力测试)。

环境为 i7-12650H、16GB 内存、Edge 159.0.4402.55，无头模式；实际渲染器为 Intel UHD Graphics／ANGLE D3D11，GPU 合成与栅格化已启用，没有使用机内 RTX 3050。窗口 1440×900、DPR 1，Vite 开发模式。节点仅为简化占位，连线全部同屏并集中连接至两个源节点，属于高重叠、长连线压力场景，不等同用户的完整业务画布或生产包。每档预热 500ms、采样至少 2 秒、重复三轮并交替开关。以下取三轮中位数；“频率”是 `requestAnimationFrame` 调度频率（次/秒），用于比较掉帧风险，不直接代表显示器实际呈现帧率。

| 总连线 | 同时流光 | 曲线频率 | 曲线 P95 帧间隔 ms | 折线频率 | 折线 P95 帧间隔 ms |
| --- | --- | --- | --- | --- | --- |
| 500 | 关闭（100 条关联边的对照） | 144.0 | 7.2 | 144.0 | 7.2 |
| 500 | 5 | 34.3 | 41.7 | 50.0 | 27.8 |
| 500 | 10 | 25.2 | 55.5 | 36.9 | 34.8 |
| 500 | 25 | 15.0 | 83.3 | 18.9 | 62.6 |
| 500 | 50 | 10.3 | 124.8 | 13.1 | 103.5 |
| 500 | 100 | 5.8 | 215.3 | 7.3 | 180.4 |
| 500 | 300 | 2.8 | 423.6 | 3.0 | 444.3 |
| 500 | 500 | 1.9 | 673.6 | 1.6 | 763.8 |
| 100 | 100 | 7.2 | 187.6 | 6.8 | 187.7 |
| 300 | 300 | 2.9 | 395.6 | 2.2 | 610.9 |

500 条总连线、100 条关联流光的移动分支确认移除了全部流光描边，停止后恢复 100 条；连续调用 React Flow 视口 API 模拟平移缩放时，原曲线／原折线场景的频率中位数分别为 30.7／28.9，三轮范围为 26.1～32.7／26.2～28.9，P95 间隔为 41.9／48.5ms。两者移动时都切到轻量曲线，因此不能把这组数据当成折线避障性能或真实鼠标拖动延迟；完整业务页面的视口事件生命周期仍需另行验收。

当前每条流光包含 17 条动画描边与两层滤镜，100／500 条并发分别产生 1700／8500 条动画描边。开关对照表明流光整体成本显著；本轮未分别拆出渐变叠层与滤镜的独立占比，不把总开销全部归因于某一项。建议后续减少绘制层数及滤镜开销，并验证可见流光数量受控时的效果；仅限制到 5 条也不能据此保证所有画布达到 60 次/秒。高压档的样本帧数较少，开发模式、硬件、视口、线长与重叠程度都会影响数值，不将本次数据当作跨设备固定阈值。

原始环境、逐轮间隔、当次汇总和截图保存在 `artifacts/edge-flow-performance/environment.json`、`results.json`、`summary.json` 及 `*-500-total-100-active.png`。测试脚本和产物遵循现有 Git 忽略规则；`git diff --check` 与文档引用检查通过。本轮没有产品代码修改，未重复类型检查、功能全量测试或生产构建。

## 拖动校准线

`components/CanvasAlignmentGuides.tsx` 统一绘制拖动节点时的边缘和中心校准线。横纵两个方向均使用 `#A79ADC`、1px 虚线，分别通过 `border-t` 和 `border-l` 配合 `border-dashed` 实现。线宽固定为屏幕像素，位置随画布平移和缩放换算。边缘和中心可以同时显示，同方向重合坐标只绘制一次。覆盖层不拦截鼠标事件，结束拖动时统一清除。

本次仅调整校准线的颜色和宽度。模板 GET 返回 HTTP 401，未取得最新响应。已对照[节点结构说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)与[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对六类节点的位置和尺寸边界，未改动吸附计算、节点字段或保存格式。

`canvasAlignmentGuides.ts` 复用 `utils/nodeBounds.ts` 的 `getNodeSize` 与 `getNodeAbsPosition`：以 React Flow 测量尺寸优先的既有展示尺寸计算左、中、右及上、中、下六类锚点，组内节点叠加父组坐标。`buildAlignmentIndex` 在拖动开始时冻结并排序参考坐标，排除正在移动的选中节点、随组移动的后代及隐藏节点。`resolveNodeAlignment` 在每个方向选择距离最近的同类锚点，分别支持左侧、水平中心、右侧和顶部、垂直中心、底部吸附；距离相同时按左／上、中心、右／下的顺序稳定选择。

[拖动处理](../../src/page/canvaspage/useCanvasNodeDrag.ts)用同一份对齐索引读取选区成员和组内端口的父组。连续移动复用起拖快照，松手和程序定位按最新节点重建索引。在一批变更中保留位置、测量和选中事件的相对次序，坐标未变也保留拖动开始和结束标记。仅普通定位会跳过两个方向差值都不超过 0.001 的重复坐标。

[画布 Store](../../src/stores/canvasStore.ts) 在连续移动时只应用位置和同批选中事件，首次起拖记录撤销快照。松手时按组 ID 查找原组，仍有可见面积重叠就保持归属。需要重新入组时，每个成员只计算一次用于判断的绝对中心，沿用原来的面积和组 ID 优先级。组框调整与临时坐标清理保留排好的父子次序。

顶部基准调整（2026-12-18）：`hy` 使用节点正文卡片上沿，而非名称行所在的外框顶部。普通 `taskNode`（text／image／video／audio）的内容框从 `TaskNodeHeader` 下方开始，因此在绝对 y 坐标上加共用 `NODE_HEADER_H`（当前 28 个画布单位）；`kind: entity`、组及其他节点保持原顶部，名称伸出框外不参与对齐。参考索引、移动节点和提示线共用 `getNodeAnchors`，双向拖动均按相同基准。其余五个锚点、吸附阈值、网格、组内保护、选择、连线和位置保存链路不变；没有修改节点 DOM、名称位置、协议字段或持久化结构。

顶部修复验证：新增用例先复现原顶部坐标为 200 而正文应为 228 的差异；修复后 `canvasAlignmentGuides.test.ts` 16 项与提示线组件 2 项共 18 项通过，包含四类普通节点与 Entity 双向对齐、名称行不再触发顶部提示、组内绝对坐标和其余锚点保持。类型检查通过。隔离 Edge 使用真实 TaskNodeHeader／NodeShell、EntityNode、React Flow 和吸附模块，25%／50%／100%／200% 下实际正反向拖动，正文上沿和绿色横线屏幕坐标逐一相同，松手后保留非网格吸附位置并清除提示。低缩放使用逐步鼠标移动检查可达性；截图 `artifacts/node-top-alignment/dragging.png`。当前模板 GET 返回 HTTP 401，未核对最新响应，继续依据 `src/api/canvasConfig.ts` 与现有模板核对运行态 `type/kind/position/parentId` 边界；本次未修改业务数据适配，未执行生产构建或真实服务联调。新增测试沿用现有忽略规则保留在工作区。

吸附范围统一为 8 个画布坐标单位（含边界），是现有 16px 拖动网格的半格，避免目标处于两个网格点中间时无法命中。吸附后可以落在非网格坐标；`useCanvasNodeDrag.ts` 的位置变更与拖动提示共用同一计算结果，只绘制最终位置实际重合的校准线（0.001 浮点容差），不展示冲突且未命中的候选。松手仍通过原位置变更链路保留吸附坐标并清除提示。沿用组和组内节点不参与全局吸附的保护，它们只显示 5 单位范围内的对齐提示。计算与展示分别放在工具模块和组件，`useCanvasNodeDrag.ts` 保留拖动状态和历史边界，`Canvas.tsx` 将起拖事件交给拖动和叠放逻辑。

运行态 `CanvasGuides` 的字段均为可选 `number`：`vx`／`cx`／`rx` 分别表示左侧／中心／右侧纵线的画布 x 坐标，`hy`／`cy`／`by` 分别表示顶部／中心／底部横线的画布 y 坐标。无匹配时不设置字段（读取为 `undefined`），坐标 `0` 有效，无默认值或枚举。六个字段仅在 React 状态中使用，不属于接口节点或持久化卡片包；吸附仅通过现有位置变更更新节点坐标。已对照 `src/api/canvasConfig.ts` 与[节点模板依据](canvas-config.md#画布节点结构核对依据)，此次不改六类节点的协议字段、结果或适配。当前模板 GET 返回 HTTP 401，未核对最新接口响应。

验证：`canvasAlignmentGuides.test.ts` 与 `components/CanvasAlignmentGuides.test.tsx` 的 13 项测试及类型检查通过。用例覆盖不同尺寸节点的六类吸附与提示一致性、半网格阈值、负坐标与小数、冲突锚点最近优先及等距顺序、组保护、多选及移动组排除、组内绝对坐标、测量尺寸优先、六线共存、重合去重及视口换算。测试文件按仓库现有 `.gitignore` 规则保留为本地验证文件。

独立无头 Edge 使用真实 React Flow、统一吸附模块、展示组件及项目 Tailwind 样式，开启 16px 网格，以 400×300 的参考节点和 200×100 的拖动节点验证左上、中心、右下三组吸附。参考节点位于 `(100, 200)`，拖动节点松手后分别保持 `(100, 200)`、`(200, 300)`、`(300, 400)`，对应虚线准确显示于 `(100, 200)`、`(300, 350)`、`(500, 500)` 并在松手后清除。沙箱曾阻止子进程启动，获准执行后验证通过；此隔离检查不覆盖完整业务画布、真实后端或最新模板响应。

## 媒体预览弹窗

普通图片、视频和音频节点预览使用 shadcn Dialog，恢复系统默认半透明遮罩及轻微模糊，居中完整展示素材，没有白色面板、名称标题或信息区；下载按钮固定在视口底部居中、留出 16px 或设备安全区，右上方保留灰色关闭按钮。透明容器占满视口高度，素材与按钮可交互，空白处仍由 Dialog 遮罩关闭。`previewAction` 原样传递当前媒体，不再附加仅供旧标题使用的 `nodeId`；工具栏 `resolveNodeMedia` 仍按 selected_result_id 读取原结果，下载使用当前素材的 `name`，无后缀时补同一结果的 `file_format`，无法组成完整名称时取原链接文件名，详见[素材下载](assets.md#素材下载)。Entity 不提供预览按钮，主图／衍生图只展示，不绑定点击打开弹窗。

预览组件按容器、媒体展示、下载按钮划分职责，关闭和焦点由共用 Dialog 管理，弹窗键盘事件不冒泡到画布。浏览器运行态字段表、响应式规则及验证见[媒体预览布局](assets.md#媒体预览布局)。当前模板请求为 HTTP 000，未核对在线响应；依据已有真实模板、`src/api/canvasConfig.ts` 及 `graphNodeToRuntimeData` 的 `name → label` 映射核对 image/video/audio，本次不改变节点共享字段、生成输入、上传转换或持久化。

## 模型切换后保存输入（2026-12-03）

节点更换模型后的模式选择与参数替换遵循[共用模型规则](models.md#手动切换模型保留模式2026-12-03)。`fromReactFlowGraph` 保存时以当前运行态 `inputs.capability/parameters` 为准，已删除的可选字段不再从原始节点基线补回，避免切换到无模式或无参数模型后刷新恢复旧配置。其他扩展输入仍保留原合并规则；字段边界、修复原因和验证见[卡片包说明](flows.md#模型切换后保存可选输入2026-12-03)。

## 闲置画布工具清理（2026-12-02）

删除 `utils/aspectRatio.ts` 的无调用比例格式化函数和 `utils/constants.ts` 的无引用 `CANVAS_CONFIG`。当前画布不读取这两处实现；节点布局继续由 `canvasPlacement.ts` 等既有模块负责，现行尺寸、比例展示、拖拽及历史配置保持原值。此次只删除完整闲置文件，没有修改运行函数或新增界面职责。

节点处理模块的删除范围及模板核对限制见[闲置处理模块清理](node-actions.md#闲置处理模块清理2026-12-02)，实际验证见[闲置源码清理](../engineering/development.md#闲置源码文件清理2026-12-02)。

## 浏览器冗余状态清理（2026-11-30）

任务节点创建、复制、导入和加载不再维护没有业务用途的 `nextId`；任务身份仍使用 UUID，分组序号 `nextGroupId` 及撤销重做保持原实现。画布查询不再把 `sceneCreationProgress` 复制到 `uiStore.creationSession`；图文档的原始字段仍保留，不改变接口或保存格式。Job 查询不再额外保存完整结果节点和节点 ID 副本，结果仍通过原路径应用到画布。

再次复查删除 `uiStore.currentFlow.updatedAt`，加载和保存完成后不再复制接口更新时间到 UI 状态。项目／画布接口的 `updatedAt`、保存快照和 `version` 保持原协议；当前 UI 仍保留画布身份、名称、来源和归属，加载及异步保存的身份校验不变。此次 TSX 只删除元数据写入，没有新增独立界面职责；检查存量大组件后不做无关拆分。验证范围见[再次复查清理](../engineering/state-stores.md#再次复查清理与错误提示2026-11-30)。

已尝试当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates`，本机代理拒绝连接（HTTP 000），未取得最新响应。依据 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)及已有样例检查；本次不修改六类节点的字段、结果或适配规则。验证范围见[状态目录](../engineering/state-stores.md#无消费者状态清理2026-11-30)。

## 节点卡片线框

非组节点的 `NodeShell.tsx` 外壳增加柔和下投影：`0 6px 18px -8px rgba(15,23,42,0.16)`，覆盖文本、图片、视频、音频、Entity 及共用外壳的输入／输出节点，默认与选中状态保持相同投影。组节点使用独立 `GroupNode` 外壳，不受此次修改影响；顶部工具条和底部操作区仍沿用各自阴影。此次只增加外壳样式，无新增组件职责；已核对调用范围、注释并通过 `git diff --check`，未重跑构建或浏览器投影验证。

`NodeShell.tsx` 的默认与选中边框统一为 1px，覆盖文本、图片、视频、音频、Entity 及共用外壳的输入／输出节点；选中继续使用主题色，不加粗边框。组节点默认使用 1px 虚线，选中时切换到与框选同色的 1px 实线，见[组背景](flows.md#组背景)。背景、圆角、内边距和交互逻辑不变；仅修改现有样式与职责注释，无新增组件职责或节点数据变化。本轮核对默认／选中的宽度来源并通过 `git diff --check`，未重跑构建或浏览器线框验证。

## 节点类型图标

文本、图片、视频、音频和 Entity 按节点类型匹配 `/imagestudio/imgapi/v1/canvas/config` 的 `node_types[].id`，读取对应 `icon`。名称图标（`NodeNameIcon.tsx`）、四类空态图标（`EmptyNodeContent.tsx`）与新建节点入口共用 `src/components/TablerIcon.tsx` 的 `useTablerIcon`，按名称懒加载官方单图标模块；Entity 类型标签和引用占位同样复用此入口，不维护类型图标表。配置未就绪、类型条目不存在、图标为空或当前图标库没有该名称时不显示图标，不回退到前端固定类型图标。组名称不属于这五类配置，继续使用固定 `folder` 图标。字段约定与本轮核对边界见[接口图标统一使用 Tabler 名称](canvas-config.md#接口图标统一使用-tabler-名称)。

名称图标保持 14px，位于文字／输入框切换区域之外，重命名时不隐藏；长名称继续省略，图标不收缩、不拦截鼠标且标记 `aria-hidden`。空态图标有 Try 时在 38px 基础上再增加 10px，宽高为 48px；无 Try 时宽高为 54px，原有居中／偏上位置不变；音频内容区不再重复显示类型图标。图标订阅配置，不写入节点数据或保存包；Try 动作图标仍独立读取 `actions[].icon`。

本次尺寸调整复用独立的 `EmptyNodeContent`，修改图标尺寸，并将 `CanvasTryActions` 普通节点最大高度调整为 `calc(72% - 76px)`，为 48px 图标、8px 间隔及 20px 底距留位，同步职责注释，无新增界面职责。`CanvasTryActions.test.tsx` 的 7 项测试及 `git diff --check` 通过；独立无头 Edge 使用源码 class 与项目 Tailwind 样式，实测有 Try 图标为 48×48px、无 Try 为 54×54px，460×360 隔离外壳内操作区达到最大高度时与图标间距约 8px。未验证完整画布或真实后端。按 `src/api/canvasConfig.ts` 和[已有模板说明](canvas-config.md#画布节点结构核对依据)确认不涉及节点字段、结果适配或持久化；当前模板 GET 因本机连接失败返回 HTTP 000，未核对当前响应。

任务节点由 `TaskNodeHeader` 将 `kind` 传给 `EditableNodeName`；组节点传 `group`。Entity 名称优先显示主体名称，缺失时显示运行态 `data.label`，再缺失时显示 `Entity`；回退仅用于展示，不新增 Entity 重命名能力。空 Entity 同样保留名称行。

本次检查了任务节点大文件、组节点及图片展示的连续 JSX 职责：沿用现有名称组件与空态组件，只共用图标键解析，不拆分无关区域。用户提供的配置响应版本为 `63372e581c5b`，本轮当前节点模板接口仍返回 HTTP 401「Token 无效」；只核对了配置响应及现有类型，未核对当前模板，不改变节点字段或结果适配。

本轮 `npm run typecheck`、`CanvasTryActions.test.tsx`／`rename.test.tsx`／`mediaToolbar.test.tsx` 三文件共 39 项、生产构建（`artifacts/config-node-icons-build`）及 `git diff --check` 通过；构建保留既有大分包提示。独占预览读取用户附件的真实图标键，检查菜单／名称／空态一致、Entity `category`、缺少音频条目以及组图标保持，并核对同屏截图；另用隔离配置验证文字图标切换为 `box`、空／缺省／未知键不回退、音频 `microphone` 在名称／空态／预览标题均显示。测试夹具及请求均隔离，不代表真实后端联调或当前模板已核对；现有空态测试按 `kind` 参数及加载中无图标的新约定更新，测试文件仍受原 Git 忽略规则影响。

## 节点卡片默认背景

`NodeShell.tsx` 的画布节点卡片默认背景为 `#F7F9FC`，颜色取自用户提供的参考图。共用外壳的普通任务节点、Entity 与输入／输出节点使用此背景；媒体结果仍沿用自身展示。`GenerationOverlay.tsx` 的提交中、排队中、生成中提示使用 `bg-inherit` 继承直接父级外壳的不透明背景，覆盖底下的占位图标、旧媒体与图片内部白底；`styles.less` 已移除该层的背景模糊，避免 loading 中出现灰色模糊块或图片、视频底色不一致。`GenerationErrorContent.tsx` 的上传／生成异常内容区仍为透明，沿用外壳底色。加载图标、文字及异常内容交互保持不变。顶部工具条、底部操作区及全局 `--card` 不变。Try 悬停配色见[节点按钮](node-actions.md#try-按钮图标与样式)。

图片、文本、视频、音频的 `TaskNode.tsx` 外层与正文 `NodeShell` 统一为 12px 圆角，对照本次参考图收小转角；loading 继承正文圆角。共用外壳默认值仍为 18px，Entity 与输入／输出沿用各自已有样式覆盖，不参与此次圆角调整。卡片原有边框、内间距及各状态的尺寸规则保持不变。此次只调整现有独立加载组件和任务卡片外壳样式；检查了 `TaskNodeInner` 的拆分机会，无新增独立界面职责，不拆分无关区域。

本次模板 GET 被本机代理拒绝（HTTP `000`），未核对当前响应。依据 `src/api/canvasConfig.ts` 与[已有模板说明](canvas-config.md#画布节点结构核对依据)核对 text/image/video/audio 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 展示边界；圆角与背景仅为浏览器样式，不新增或改写节点字段、结果、运行态适配或持久化格式。

2026-11-27 本次 loading 与圆角验证：`npm run typecheck` 与 `git diff --check` 通过。独占 Vite 开发服务和隔离 Edge 复用 `canvas-toolbar-smoke.mjs` 的接口夹具，在真实画布检查 text/image/video/audio 的普通、提交、排队、生成、完成状态及浅色／深色系统偏好；四类外壳均为 12px，加载层计算背景为 `rgb(247, 249, 252)`、`backdrop-filter: none`，圆角继承、8px 间距与状态文案正确，结束时加载层消失，页面无异常。场景包含已有图片结果与空媒体，截图 `artifacts/card-loading-radius.png` 已核对。初次检查误把 Entity 自身覆盖后的圆角当作外壳默认值，按源码修正断言后确认 Entity 保持原样；未运行完整冒烟脚本、生产构建或真实后端生成。

此前透明遮罩阶段的状态背景验证（已被上述不透明 loading 方案替代）：`npm run typecheck`、现有 `GenerationErrorContent.test.tsx` 的 10 项用例及 `git diff --check` 通过。隔离 Edge 挂载真实 `NodeShell`、加载与异常组件及项目样式，检查浅色／深色系统偏好下提交中、排队中、生成中、文本异常的内层计算背景均为透明，外壳均为 `rgb(247, 249, 252)`。首次浏览器脚本因模块导入写法失败，修正验证脚本后通过；未执行完整画布交互或生产构建。当前模板 GET 被本机代理拒绝（HTTP `000`），未核对当前响应；依据 `src/api/canvasConfig.ts` 与[已有模板说明](canvas-config.md#画布节点结构核对依据)检查展示边界，本次不改变节点结构、类型或结果适配。

空视频的 `.video-content-placeholder` 在 `styles.less` 使用透明背景，移除原来的 `var(--card) !important` 白底；空图片的 `ImageContent.tsx` 同样将框架与占位底色设为透明，且仅在有主图时绘制白色玻璃高光，避免内层覆盖外壳导致类型间色差。文本、音频与空 Entity 沿用外壳背景，有媒体内容时保留原有媒体底色与高光。`ImageContent` 的连续 JSX 超过拆分检查阈值，本次只调整同一图片展示职责下的背景与装饰条件，无新增独立区域，不作额外拆分。

内层修复验证：`npm run typecheck`、生产构建（`artifacts/empty-card-colors-build`）与 `git diff --check` 通过；构建保留既有大分包提示。隔离浏览器使用五类空节点夹具，验证全部外壳为 `rgb(247, 249, 252)`，图片框架／占位、视频占位与音频内层为透明，空图片不绘制白色高光；五类同屏截图已核对。随后给图片夹具设置真实格式的结果并刷新，确认有主图时仍使用原白色媒体底色和高光。此次测试覆盖实际内层，补足此前只检查外壳颜色的范围；未运行完整画布冒烟或真实后端联调。

2026-11-27 当前节点模板接口返回 HTTP 401「Token 无效」，未核对当前响应；本次不改变运行态与持久化数据，结构依据沿用[画布配置](canvas-config.md#画布节点结构核对依据)与 `src/api/canvasConfig.ts`。

本轮生产构建（`artifacts/try-colors-build`）通过，保留既有大分包提示；独占预览上的隔离浏览器专项验证卡片计算背景为 `rgb(247, 249, 252)`，以及 Try 默认透明、悬停白底／紫色图文、移开恢复和系统深色偏好下仍为浅色，截图已核对。仅执行本次配色专项，未重跑完整画布冒烟或真实后端联调。

## 视频抽帧的自动连线

AI 从视频抽取图片时，画布保留视频到图片的来源关系。即使 `connection_rules` 没有这一方向或明确返回 `allowed: false`，[画布 Store](../../src/stores/canvasStore.ts) 也允许以下操作给**本次新建的图片**接入视频。

- `appendImportedNodes` 接入生成清单的素材引用，包括实时新增、延迟落位和确认补回。导入上游素材并连接到已有目标时仍查配置。
- `addNode` 通过 `connectFrom` 自动建立上游关系。`regenerateNode` 复制已有图片时自动继承视频入线。

该例外只放宽 `video → image` 的类型限制。配置仍须就绪，上传占位、端口、重复边和环路校验保持有效。手动拖线、改接、抽线新建和批量连线仍须接口明确允许。用户主动断开后，手动重连同样遵循配置。

新建边沿用来源的 `role: "video"` 和目标入线顺序，保存时写入两端的 `connections`。加载已有画布时，[画布投影](../../src/lib/flows/flowGraphAdapter.ts) 按有效入线恢复关系，Store 核对端点和端口，不因手动连线配置删除已有边或报错。节点、连线及卡片包均不新增字段。

本次模板 GET 返回 HTTP 401，未核对在线响应。依据[已有模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)、[接口类型](../../src/api/canvasConfig.ts)和[模板核对说明](canvas-config.md#画布节点结构核对依据)核对图片、视频的 `node_type`、`kind`、`source`、`group_id`、坐标、尺寸、状态、连接、输入和结果容器。回归覆盖清单建线、保存投影和回读、补回、重新生成、手动连接及环路拦截，未调用真实生成服务。

## 缺失节点与单边连线

首次加载、Job query 回写和保存回读不因连接对端不存在或单边记录而阻断。完整画布只展示两端存在的 incoming；只有 incoming 时同步来源 outgoing，仅有 outgoing 时不恢复旧边。运行态、原图及保存缓存同步有效引用，保存时跳过悬空边，不补造节点或恢复已删除节点。字段类型、身份、版本、自连与环等其他保护保持。实现、数据边界和验证记录见[连接容错](flows.md#缺失对端与单边连接容错)。

[连线维护](../../src/page/canvaspage/canvasConnections.ts)按节点 ID 集合识别本次删除的节点，再按来源和目标索引已加载节点的入线。已有出线保留原顺序和扩展字段，角色与编号取对应入线，缺失的出线按目标出现顺序追加。同批删除或改接多条边时，各旧目标的剩余正式入线分别从零开始编号，上传预览边不参与。断线时只清理已经消失的来源，单纯换序或更改角色不会移除素材槽位。

本次优化涉及[节点更新与撤销](../engineering/state-stores.md#节点素材联动与撤销记录)和[拖动校准线](#拖动校准线)。GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得最新响应。对照[节点结构说明](canvas-config.md#画布节点结构核对依据)、[配置类型](../../src/api/canvasConfig.ts)和[仓库模板](../../src/page/canvaspage/fixtures/node-templates.http.json)，核对了 text、image、video、audio、entity 的类型、来源、父组、坐标、尺寸、状态、连接、输入和结果结构，以及 group 的 `group_data` 组壳。未改动节点协议、素材转换、持久化格式或页面样式。

## 空画布快捷新建

画布没有任何节点且非只读时，在可视区域中央展示横向圆角类型按钮和“点击快速新建”；窄屏自动换行。添加第一个节点后隐藏，删除全部节点或撤销到空画布后恢复。入口位于画布容器内，随聊天面板让位，不随画布缩放移动，也不阻挡按钮区域外的画布操作。

快捷按钮按动图参考在悬停时上浮 2px，采用浅紫边框、白色背景和轻微阴影，名称加深，图标变为紫色并使用淡紫底色；移开后恢复。按钮与图标使用 200ms ease-out 过渡；键盘聚焦采用相同的颜色强调并保留焦点环，不触发上浮。减少动态效果偏好下关闭过渡和位移。2026-11-27 本次仅调整 `CanvasEmptyState.tsx` 的交互样式与职责注释，不涉及节点数据；逐帧查看参考 GIF，并检查共用 Button 样式覆盖和 `git diff --check`，未进行浏览器视觉验收。

`components/CanvasEmptyState.tsx` 独立负责展示；它与 `panels/AddNodePanel.tsx` 共用 `panels/useNodeCreation.ts`。选项继续来自 `listVisibleCanvasNodeTypes`，采用接口的可见性、顺序、名称、图标和描述（空状态描述用按钮提示展示），不固定文本／图片／视频／音频数量。配置加载、失败和无选项均有提示。两处点击都调用同一个 `addNode('taskNode', undefined, { kind, centerInViewport: true })`，沿用模板、摆放、聚焦、历史与保存链路；成功关闭添加面板，失败保留入口并提示，执行前再次核对只读状态。

结构依据：2026-11-26 请求当前模板接口未成功（HTTP 000），未核对最新响应。沿用 `src/api/canvasConfig.ts` 与[已有模板依据](canvas-config.md#画布节点结构核对依据)检查 text/image/video/audio/entity 的字段边界；本次仅复用创建入口，不改 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 或结果结构，group 不属于此入口。`Canvas.tsx` 超过拆分检查阈值，本次新增展示区域已抽成独立组件。

验证结果：`npm run typecheck`、`git diff --check` 通过；`Canvas.insert.test.tsx` 共 23 项通过，新增覆盖配置顺序、隐藏类型、自定义名称与描述、点击后真实创建、撤销恢复、只读隐藏、配置加载／错误及创建失败提示。节点正文和视口测量使用既有隔离夹具；本轮未执行生产构建或真实浏览器视觉验收，不代表真实后端验收。测试文件按仓库既有规则被 Git 忽略，仅保留在本地工作区。

## 新增节点统一摆放

统一实现与完整入口表见[新增节点放置规则](canvas-node-placement.md)。明确点击／松手／粘贴位置采用精确模式，允许重叠；全局入口忽略旧选区，以扣除贴边面板后的可见中心开始自动避让。自动下游先按每张新卡的直接上游包围框定位，无入线才使用操作来源。右侧间隔 80，一行两个，遇阻在同列向下避让。上游或落点在视口外也遵循相同规则。输入参考从目标左侧向外双列续排。居中首张和独立批次保留最多 64 个候选的局部避让，始终只移动新增根节点。

独立素材按提交顺序双列排列，每列取最大宽，每行取最大高。所有自动新增网格与关联序列的横纵间距均为 80，窄视口保持双列。复制和工作流保留内部结构。实际入线按落图时的上游位置计算，结果替换保留最新位置，加载、历史恢复及撤销重做不重排。续排游标仍只存在于本页内存，刷新后的下一次新增根据已保存的同源连线和绝对坐标恢复末行，识别范围见[批次与避让](canvas-node-placement.md#批次与避让)。

## 拖线精确命中

拖线只在松手指针实际命中可连接加号或卡片本体时建立边。卡片本体取现有 `NodeShell` 的 `.canvas-node-shell`，文本、图片、视频、音频和 Entity 共用；标题、透明节点外框、阴影、顶部工具栏、下方参数面板及溢出正文不属于该热区。以浏览器 `elementFromPoint` 返回的最上层元素为准，不穿透浮层或重叠卡片寻找其他节点。禁用、隐藏、旧宽端口及错误方向的加号不能落线，也不回退为整卡命中。

`utils/connectionDropTarget.ts` 只负责 DOM 命中和同一卡片内的端口类型排序；`useCanvasConnections.tsx` 的 `resolveDropTarget` 复用配置方向、重复边和环路判断。预览与松手使用同一判定：指针进入有效目标时高亮端口，离开后清除；松手重新读取事件坐标，不提交之前预览的目标。已删除最近端口、最近卡片和连线路径相交的兜底，以及仅供这些逻辑使用的 `connectionAutoSnap.ts`。

React Flow 设置 `connectionRadius={0}`、`connectOnClick={false}`；拖线只由 `onConnectEnd` 提交，避免原生 `onConnect` 使用最后一次移动的缓存结果提前建边。输出端拖到目标输入端或卡片可连接；输入端反向拖到来源输出端或卡片也可连接。松在不兼容卡片上不会改连其他节点。从输出端松手但没有有效目标时保留插入菜单及固定落点；输入端反向拖到空白处打开可连接的上游类型菜单。Alt 快捷连接、走线样式、节点移动网格、撤销重做和双向 `connections` 同步仍走原入口。

本次只修改交互命中，不增加节点协议字段。按 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)检查既有 text/image/video/audio/entity 样例的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 和结果边界；保留普通结果 camelCase、Entity 视图 snake_case，以及已有字段类型、空值、身份和版本。group 外壳没有连线端口，不作为落线目标。2026-11-25 请求当前模板接口被本机代理 `127.0.0.1` 拒绝（HTTP 000），未核对当前在线响应，不声明与最新服务端一致。

拆分检查：`Canvas.tsx` 仍超过组件检查阈值，本次删除重复目标搜索并将无 React 状态的 DOM 命中提取为普通工具函数；没有新增独立 JSX 区域，原菜单、卡片和操作面板组件继续复用。

验证入口：`Canvas.insert.test.tsx`、`utils/connectionDropTarget.test.ts`、`canvasConnections.test.ts` 共 42 项通过，覆盖精确命中、边界／遮挡／隐藏端口、旧预览不提交、反向拖线、插入菜单、撤销重做和序列化。`npm run typecheck`、生产构建通过，构建保留已有大分包提示。浏览器执行方式及覆盖类型见[精确落线浏览器检查](../engineering/development.md#精确落线浏览器检查)。本地新增测试按现有 `.gitignore` 规则保留在工作区，未强制加入 Git；隔离接口验证不等同真实后端联调。

## 抽线新建节点

从节点右侧输出端拖到空白处时，[插入菜单](../../src/page/canvaspage/components/CanvasInsertMenu.tsx) 只展示当前节点允许连接且可手动创建的下游类型，顺序沿用 `node_types`。从左侧输入端拉线时按相反方向筛选上游。没有符合条件的类型时显示“暂无可用选项”。双击或右键空白处、底部添加面板仍展示全部可手动创建的类型。字段和示例见[画布配置](canvas-config.md#配置字段与显示)。

选择类型后，`CanvasInsertMenu.tsx` 使用模板创建节点，按实际方向再次校验连线，并复用 `canvasConnections.ts` 的 `appendCanvasConnection` 初始化新边。新边的 `role` 取来源节点 `kind`，目标的第一条入线 `order` 为 `0`，再同步双方 `connections`，将节点、连线和撤销历史一次提交。普通拖线、程序式改接、Entity 导入与上传替换也使用该初始化函数，避免插入入口遗漏必填字段。

抽线松手且未连接已有目标时，立即调用 `screenToFlowPosition(release, { snapToGrid: false })`，将画布落点保存到插入菜单的 `flowPosition`；菜单显示仍使用屏幕 `x/y`。选择类型后以新节点的对应输入／输出端口对齐固定松手点，精确放置并允许重叠，不做网格吸附或周围节点重排。菜单贴边偏移、打开后缩放或平移不会重新计算落点。抽线入口在提交后关闭菜单并发送新增聚焦通知，与普通双击空白新建统一自动拉近，已有目标按[拖线精确命中](#拖线精确命中)判定。

创建或连线同步抛错时保留原图、历史和菜单。成功后单独选中新节点，提示词输入框使用自身模板初始值，不复制上游节点提示词，也不清空已有节点的输入。句柄和曲线／直角路由保持现状。一次撤销同时移除新节点和新边，重做恢复原坐标与引用。

插入菜单新增字段属于浏览器瞬态，不是节点模板或保存协议；`useInsertMenuState` 浅比较读取它。关闭或再次打开未提供该字段的菜单时清除旧值。

| 字段 | 类型 | 含义与约束 |
| --- | --- | --- |
| `x/y` | 必填 `number` | 菜单屏幕坐标；抽线时取松手的 client 坐标，菜单贴边布局不回写该值 |
| `flowPosition` | 可选 `{ x: number; y: number }` | 抽线入口提供松手时转换的画布坐标，允许小数和负数，不吸附网格；缺省为 `undefined`，双击／右键空白菜单也在打开时冻结坐标 |

例如菜单状态 `{ x: 997, y: 743, flowPosition: { x: 425.5, y: 382 }, fromNodeId: "source", fromHandle: "out-text" }` 表示屏幕松手点与画布落点不同；创建以固定值作为端口锚点，将端口对齐后的左上角写入运行态 `position`，经现有保存适配输出节点 `position`，不会保存 `flowPosition`。

`Canvas.insert.test.tsx` 覆盖视频下游筛选、允许项建线、缺少规则时的空菜单、普通空白新建和反向拉线。隔离 Edge 使用配置 `e3367bf0cf92` 实际拖动文本、图片、视频、Entity 的右侧加号，核对四种菜单及视频到新建文本的连线。当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对登录态模板。按 [模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json) 和 [接口类型](../../src/api/canvasConfig.ts) 核对四类任务节点的 `kind` 和连接结构。本次只筛选菜单项，不改变节点、结果或保存格式。

2026-11-24 回归通过真实菜单 DOM 点击覆盖文本／图片／视频、撤销重做、序列化回读、失败不提交与聚焦时机；节点正文和 React Flow 测量被隔离。共用连线及保存请求检查、模板核对限制见[抽线新建回归](canvas-config.md#抽线新建入口修复与回归2026-11-24)。

## 节点内部滚轮与画布视口

文本正文与提示词编辑器复用相同的滚轮判断，各自传入内层滚动元素，未挂载时放行。画布容器仍由 `CanvasInner` 合并 `.tc-canvas` 与调用方类名。新建菜单保留标题、操作项和焦点样式，输入输出节点仍由 Handle 的方向和位置决定连线行为。

本次清理只涉及浏览器事件、提示词编辑区与展示类名。按[模板核对依据](canvas-config.md#画布节点结构核对依据)检查了 `src/api/canvasConfig.ts` 和本地 `fixtures/node-templates.http.json` 的四类任务节点。样例的 `inputs.skills` 与当前类型的 `skill_refs` 有差异，未用旧样例推断新字段。模板 GET 返回 401，未确认在线响应。节点身份、输入回写、结果结构、连接和保存格式均未改动。

Entity、错误提示区、“试试”区域、节点提示词输入框及提示词建议列表遵循文本正文的滚轮边界规则：当前滚动容器沿纵向滚轮方向仍有可滚动内容时，在 React 捕获阶段仅阻止事件传播，保留浏览器原生内部滚动；无溢出、到达该方向边界或纯横向滚轮时，交给 React Flow 平移画布。边界判断保留与文本节点一致的 1px 容差。Ctrl/Meta 滚轮不在节点内拦截，由现有画布缩放入口处理，不修改浏览器页面缩放或另建视口计算。

共用处理函数为 `src/page/canvaspage/nodes/nodeWheel.ts` 的 `handleNodeWheelCapture`。`EntityNode.tsx` 移除整个图片区的 nowheel，只在衍生图实际滚动容器绑定处理函数；主图、标题及图片区留白允许画布直接处理滚轮，衍生图顶部向上、底部向下会平移画布。`GenerationErrorContent.tsx` 与 `CanvasTryActions.tsx` 也移除 nowheel，在各自 overflow-y-auto 容器绑定同一处理函数；错误区的短文字、Try 少量按钮不会占用滚轮。错误组件被普通任务错误和 Job 失败占位共用；Try 被文本、图片、视频、音频与 Entity 共用。尺寸、DOM 层级、点击、节点起拖和显示状态保持原样，浮层的独立滚轮规则不变。

节点下方提示词经 `NodeToolbar` Portal 挂载到 React Flow 的事件容器。只有 CSS `overflow-y: auto` 不能阻止画布滚轮处理器取消原生滚动；`NodePromptReferenceEditor.tsx` 向[共用正文编辑器](chat.md#共用正文编辑器)传入 `onWheelCapture`，由 `EditorContent` 在捕获阶段调用同一处理函数，并显式传入实际滚动的 `editor.view.dom`，不使用外层包装高度。`handleNodeWheelCapture` 的第二参数为可选 `HTMLElement | null`：省略时仍读取 `event.currentTarget`，传入 null 表示编辑器尚未挂载并直接放行；该参数仅属于浏览器事件处理，不进入节点或持久化格式。提示词建议列表独立绑定处理函数，不能让编辑器外层根据正文滚动位置提前拦截建议列表的滚轮。`@` 素材菜单、`/` Skill 菜单和模型控件保持自身事件规则。

此次修改仅涉及浏览器事件，继续沿用现有组件职责，不新增界面区域、Hook 或状态源。按 `src/api/canvasConfig.ts` 与[节点模板依据](canvas-config.md#画布节点结构核对依据)核对边界：不调整 text/image/video/audio/entity 的 nodeType、kind、source、groupId、position、size、status、connections、inputs、content 或结果字段，Entity 仍读取 entityObjects 的 snake_case 视图字段，事件不会写入节点或保存包。2026-11-25 请求当前 GET `/imagestudio/imgapi/v1/canvas/config/node-templates` 被本机代理 `127.0.0.1` 拒绝，HTTP 000；本轮沿用已有样例，未核对最新接口响应。

验证入口为 `scripts/node-wheel.browser.test.ts`：独立 Vite 与 Edge 上下文挂载真实 React Flow、Entity、错误区、Try 和节点提示词编辑器，隔离业务接口；检查五处滚动区域的内部双向滚动、上／下边界平移、横向平移、Ctrl 缩放，以及短内容和 Entity 主图的平移／缩放。编辑器通过真实 `NodeToolbar` Portal 挂载，测试同时检查正文与建议列表的滚动互不影响、建议点击、Enter 发送、Shift+Enter 换行及 `@` 引用选择。`CanvasTryActions.test.tsx` 回归按钮显隐，`GenerationErrorContent.test.tsx` 回归错误内容、换行和节点起拖标记。测试夹具为浏览器运行态展示数据，不代表当前接口响应或完整业务画布验收；测试文件沿用 `.test.ts/.test.tsx` 并受现有 Git 忽略规则管理。

2026-11-25 验证结果：`node node_modules/vitest/vitest.mjs run scripts/node-wheel.browser.test.ts src/page/canvaspage/nodes/CanvasTryActions.test.tsx src/page/canvaspage/nodes/taskNode/components/GenerationErrorContent.test.tsx` 退出 0，3 个文件共 18 项通过（浏览器回归 1 项、Try 7 项、错误内容 10 项），浏览器无页面异常。`node --max-old-space-size=4096 node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0；本次涉及文件的 `git diff --check` 通过。未运行生产构建、真实后端联调或 macOS 实机手势测试；Meta 仅按与文本节点一致的放行条件处理，不宣称已完成对应平台实测。

同日补充提示词输入框修复：上述命令中的 17 项组件测试通过，新增编辑器场景首次运行在 Vite 冷启动页面加载阶段超时，未进入交互断言；将浏览器测试改为 DOM 加载后等待真实组件可见，并为冷编译预留时间后，单独运行 `node node_modules/vitest/vitest.mjs run scripts/node-wheel.browser.test.ts` 退出 0。最终分批共 18 项通过，类型检查与本次文件差异检查通过，无页面异常。当前模板 GET 再次被本机代理拒绝，仍未核对在线响应；此修复只改变浏览器事件分配，不改变提示词序列化、节点字段、菜单行为或保存时序。复用现有编辑器和建议列表职责，未新增界面区域或状态源。未执行生产构建、真实后端联调、macOS 手势或完整画布保存重载验收。

## 新增节点视口聚焦

[画布视口](../../src/page/canvaspage/useCanvasViewport.ts) 的 `selectCanvasNodeRect` 供外部定位和小地图点击节点共用。先切换单选，复用选中状态未变的节点对象，再读取最新图中的目标和父组计算绝对外框。外部 `__tcFocusNode` 最低倍率 80%，动画 250ms，找不到目标时不移动镜头。小地图点击节点维持当前倍率，动画 260ms，当前图已无目标时仍使用点击时的节点。小地图空白点击维持 180ms 平移。

自动新增走独立的聚焦事件。落图与镜头共用外框合并计算，首次结果的实际高度只用于当次复核，批次对象和节点索引均不写入保存数据。[useNewNodeFocus](../../src/page/canvaspage/useNewNodeFocus.ts) 管理帧调度、可见性等待和用户打断。每次绑定画布时分别创建[新增队列](../../src/page/canvaspage/canvasFocusQueue.ts)和[展示记录](../../src/page/canvaspage/canvasFocusDisplay.ts)，供自动定位与提示按钮共用。

手动新建、正反向抽线或多选连线创建、节点粘贴和创建副本、档案与 Entity 添加、图片和视频派生、工作流与模板导入以及节点动作和任务返回的额外新节点，与会话落图和素材上传共用 Toast“查看全部”。`canvasNodeFocus.ts` 提交本次新增 ID，`useNewNodeFocus.ts` 在首个测量就绪的动画帧调用 `canvasFocusViewport.ts`。即使目标已经可见，也会按单个或整批新节点重新居中缩放。只计新增目标，排除已有来源和参考目标。单个缩放范围 10%～800%，批量最高 800%，必要时可低于 10%。面板扣除、边距和组内坐标规则见[新增节点镜头规则](canvas-node-placement.md#异步与镜头)。

动画为 250ms，系统要求减少动态效果时直接定位。节点位置、选中态和撤销历史沿用各入口行为。初始加载的历史节点、只读展示、撤销重做和普通结果更新不发出新增聚焦。初始视图尚未就绪时，当页实时新增先排队，整图适配结束后按最新身份展示。切图、进入只读或重置初始视图清除旧请求。画布可见时，画布上的滚轮、按键、指针按下会停止自动定位，聊天面板内输入、点击和滚动不打断镜头。画布指针未松手时本次新增先排队，松手后执行，取消手势不重启。后台、零尺寸和面板完全遮挡期间保留新增请求，恢复可见后按最新目标统一展示。首帧前收起遮挡面板也会保留待展示请求。

会话同轮输入、清单和跨分段 Job 共享 `focusBatch`，自动重连继续沿用。每次清单或 Job 数组仅在同步落图期间使用 `beginCanvasNodeFocusBatch` 收集新增 ID，落图后立即通知。实时清单若等待配置或初始视图，按原批次通知本次访问实际补建的节点。Hook 在下一帧合并同帧新增，测量就绪即按“查看全部”居中缩放。后续分段新增节点时，连同本轮已落图且仍可见的节点一起适配。会话结束不触发定位。等待回复期间的操作不阻止落图时自动查看。

拖拽上传、粘贴图片、工具栏选择文件和节点参考上传统一在占位整批出现后的首个可测量帧聚焦一次。单个居中，多个按整批新增节点的包围框适配，已有参考目标不计入范围。剪贴板同时包含有效工作流和图片时，在预检后将两者一起放置并聚焦，详见[异步与镜头](canvas-node-placement.md#异步与镜头)。上传成功时只更新目标 ID，逐项回写不再移动视口。

同帧落图的不同批次和无批次新增只调用一次“查看全部”。不同批次分别累计自己的成员。当前画布已展示的 ID 跨批次、跨帧去重，一对一替换沿用占位的展示记录。删除时按移除的实际 ID 清理记录，显式补回同 ID 可以再次定位。若某批追加项在遮挡期间全部被删除，该批旧节点不再参与恢复聚焦。画布可见时用户打断排队后本批停止自动聚焦，多个节点提供“查看本批全部”，单个提供“查看全部”。生成清单手动定位已有节点保留原倍率与可见性判断。来自“我的空间”的新建画布保留首次整图适配。历史 Job、恢复素材、409 指定运行核对及首页会话交接关闭新增聚焦。续接流中首次创建的实时清单和[新媒体占位](runner.md#批量新增的视口通知)仍按新增处理。聚焦失败或节点已删除不会重新创建节点。

服务端节点动作返回完整 `graph` 时，`nodes/function/api.ts` 以响应到达、回写前的当前节点 ID 为基准，沿用 `projectCanvasGraph` 校验和 `load(..., { layout: 'preserve' })`，成功后仅将实际新增 ID 整批交给统一聚焦入口。请求期间已加入的节点、重复整图、仅更新／删除节点及单节点响应不新增聚焦。通知不进入 `load` 公共方法，普通加载、手动打组和撤销重做保持当前视口。会话和其他生成任务在占位出现时通知，一对一替换不重复聚焦，展开为多个新节点时重新适配整批。

浏览器事件 `tc:canvas-node-focus` 的结构如下，只用于当页通知，不是接口或持久化格式：

| 字段 | 类型 | 含义与约束 |
| --- | --- | --- |
| `projectId` | `string \| null \| undefined` | 发起时当前项目 ID；允许未创建项目，消费时必须与当前项目一致 |
| `flowId` | `string \| null \| undefined` | 发起时当前画布 ID；允许本地空画布，消费时必须与当前画布一致 |
| `ids` | `string[]` | 必填，本次实际新增节点 ID，空数组不发事件；消费时去重并忽略已删除／隐藏节点 |
| `replacedId` | `string`（可选） | 被替换的上传占位、Job 占位或同一 Job 上一张被移除的正式卡片 ID。省略表示新增。替换时更新队列及主动定位目标，已展示的批次仅在目标数量增加时重新适配 |
| `focusBatch` | `object`（可选） | 当页批次引用身份。所有同帧新增合并展示，只有显式批次跨帧累计成员。重复回执不重播，不持久化 |
| `showAll` | `boolean`（可选） | 通知时传递计算后的模式。新增默认 `true`，与“查看全部”共用视口。手动定位已有节点为 `false`，一对一占位替换只同步 ID |
| `deferred` | `boolean`（可选） | 未启用 `showAll`、非占位替换且交互计数变化时为 true，仅提示主动定位；省略或 false 可自动执行 |

聚焦判断统一放在 `canvasNodeFocus.ts`：创建／导入入口提交新增 ID 和 `CanvasNodeInsertion` 上下文，通知模块检查来源、只读状态、初次加载和画布归属，并收集具有明确结束边界的批次；Hook 执行同帧新增合并、测量与视口动画。`appendImportedNodes` 第三个参数、`materializeChatReferenceNodes` 第二个参数使用此上下文；`CanvasJobScope` 复用其来源枚举。已删除沿聊天回调传递的 `focusNewNodes` 开关。

| 调用上下文字段 | 类型 | 必填条件、默认与约束 |
| --- | --- | --- |
| `origin` | `'create'` 或 `'restore'` | 可选，省略按新增处理；恢复入口明确传 `restore`，通知模块不发聚焦事件 |
| `canvasProjectId` | `string`、`null` 或 `undefined` | 可选；省略不额外限制项目，提供该键时必须与当前项目匹配 |
| `canvasFlowId` | `string`、`null` 或 `undefined` | 可选；省略不额外限制画布，提供该键时必须与当前画布匹配 |
| `replacedId` | `string` | 可选，默认无；上传占位、Job 占位及同一任务的正式卡片换 ID 时用它映射目标，一对一不触发第二次聚焦 |
| `focusBatch` | `object` | 可选；省略时使用上下文 batch 的对象引用，省略两者时仍参与同帧合并，不累计跨帧成员；仅浏览器身份 |
| `showAll` | `boolean` | 可选，省略时新增和一对多替换使用 `true`，一对一替换使用 `false`。清单手动定位原节点传 `false`。仅供当页聚焦，不写入节点、Job 日志或接口 |

上下文是浏览器调用参数，不属于节点或后端接口；Job 日志保存身份及可选预留 `position`，不保存 `origin`、交互计数、batch 或 focusBatch；字段定义见[放置规则](canvas-node-placement.md#数据边界)。`trackCanvasJob` 同时接收一个回执或回执数组，逐项登记与查询，在新占位出现时调用统一通知入口，回写时映射 ID；`applyChatJob` 只转发，不再读取画布 Store 或自行计算新节点。手动新建、粘贴及导入继续使用现有 Store 创建入口，Canvas 普通空白插入菜单和本地模板的直接提交入口也调用同一通知函数；抽线插入提交后也发通知，原图事务不变。任务层已移除 `trackOneCanvasJob` 包装、批次开始时的节点 ID 快照及结束时的 Job 节点扫描；数组返回的 `Promise.all` 仅保留调用方观察全部查询完成的原有语义，不控制聚焦。

统一新增聚焦时，`GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前响应。按 `src/api/canvasConfig.ts`、[仓库模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)与[既有字段对照](canvas-image-node-interface-comparison.md)核对 text/image/video/audio/entity/group 的数据边界，保持 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 和结果原样。聚焦只读取 React Flow 的 ID、父组、位置和测量外框，不增加业务字段、不重新转换素材。具体范围见[新增聚焦验证](canvas-node-placement.md#七类新增即时聚焦验证)。

此前入口收敛的验证（本轮简化结果见下节）：回归涵盖聚焦、批量乱序 Job、上传、Job 回写、会话恢复及实时／恢复来源转发；真实回写测试额外核对恢复仍正常落图、来源不进入任务日志、其他画布通知被拒绝。最终 10 个定向测试文件共 178 项通过，TypeScript 与差异检查通过。入口收敛后的生产构建及浏览器验证见下节；仍未连接真实后端。新增测试使用 `.test.ts/.test.tsx`，受仓库既有 `.gitignore` 忽略规则管理，未强制加入 Git。隔离 Vite 浏览器挂载真实 React Flow 与聚焦 Hook，确认单节点在 1000×600 视口中心、三个相距较远的节点一次全部纳入视口、滚轮取消后视口保持原位；没有连接真实后端。此前分组撤销测试失败的原因与后续修正见下节。


## 服务端动作整图新增聚焦补齐（2026-11-24）

业务代码仅调整 `nodes/function/api.ts` 的整图响应分支，复用现有 ID 通知，不改公共加载、打组、任务占位和历史实现。`api.test.ts` 使用真实图投影、Store 与浏览器事件，覆盖单个／批量新增、重复整图、请求期间已落图的节点、仅更新／删除、单节点回写、加载校验失败、切换画布，以及撤销重做不追加通知。

验证：11 个定向文件共 194 项最终通过；其中整图动作 7 项在修正无效数据夹具后单独复跑通过，其余 10 文件／187 项首轮通过。失败用例改用现有校验明确拒绝的重复 ID，未为测试扩大业务校验范围。除下节的 9 个定向文件外，本轮另运行 `nodes/function/api.test.ts` 与 `nodes/function/actions.test.ts`。`npm run typecheck` 和 `git diff --check` 通过。本轮未重新执行生产构建或浏览器端到端检查，下节构建与浏览器结果属于此前简化版本。

当前模板 GET 仍被本机代理拒绝，未核对最新响应；沿用 `src/api/canvasConfig.ts`、既有模板说明和完整文本图样例，仅比较运行态 ID，不改节点协议。未连接真实动作后端，不能据此确认具体服务端动作会新增哪些节点。

## 新增即聚焦的简化与验证（2026-11-24）

以下为历史版本验证；跨秒批次在显式收尾后统一定位，当前行为见[新增节点放置](canvas-node-placement.md#异步与镜头)。

本轮业务代码仅调整 `runner/canvasJobs.ts`：删除批次快照、批次结束后的节点扫描及 `trackOneCanvasJob`，单个与批量都在实际回写新增节点时通知；视口合并仍由现有 Hook 的 100ms 窗口负责。保留来源／画布隔离、用户交互取消、上传占位映射和已有节点更新不聚焦的规则。左右加号修复、节点图事务、撤销重做和保存逻辑未修改。

- 9 个定向测试文件共 157 项通过：覆盖任务回写、批量乱序立即通知、慢任务隔离、重复登记、生成中首次落图与后续更新、历史恢复、上传、连接引用、左右加号、分组历史及聚焦 Hook。新增时序断言证明不需要等到生成成功或整批结束；分批到达各自聚焦，同窗口并发仍合并。测试入口为 `canvasConnections.test.ts`、`chat/chatJobs.focus.test.ts`、`chat/museCanvasRun.test.ts`、`nodes/taskNode/components/TaskNodeHandles.test.tsx`、`import/canvasMediaImport.test.ts`、`useNewNodeFocus.test.tsx`、`chat/homeChatEntryRecovery.test.ts`、`runner/canvasJobs.test.ts`（均位于 `src/page/canvaspage/`）及 `src/stores/canvasStore.grouping.test.ts`。
- `npm run typecheck` 和 `npm run build` 通过；生产应用仍有 `index`、`CanvasApp` 两个超过 500 kB 的分包提示。
- 重新编译并执行下节的生产浏览器夹具：单节点居中偏差 0px；三个批量节点全部可见；六个左右加号可见，允许连线及禁止连线分别生效；新增撤销重做、组成员删除后的撤销→重做→再次撤销均通过，历史操作不额外聚焦。
- 浏览器夹具增加真实 `trackCanvasJob`／请求封装／回写链路，仅拦截查询网络响应：保持慢任务请求未返回，先释放快任务，确认快节点已经居中；再释放慢任务，确认后来节点居中。结果见 `artifacts/focus-browser/report.json` 的 `jobArrival`。应用实际生产模块初始化与夹具均无脚本异常。

当前节点模板 GET 再次被本机代理拒绝，未核对当前服务响应；本次不改节点字段、结构或适配，只沿用既有类型与样例验证通知时序。浏览器正文、鉴权与查询响应使用隔离夹具，不等同真实后端联调或完整媒体正文验收。测试和本地浏览器产物仍遵循仓库现有忽略规则。

## 封装后的生产构建与浏览器验证

执行 `npm run build` 成功，生产包仍提示 `index`（约 1.80 MB）和 `CanvasApp`（约 654 kB）超过 500 kB。独立应用生产预览加载实际 `CanvasApp`、`TextContent` 和 `RichTextEditor` 分包，模块初始化无脚本异常。

浏览器使用隔离 Edge。`artifacts/focus-browser/canvas.test.tsx` 与应用共用 Vite production 配置，输出到独立 `artifacts/focus-browser-dist/`，不覆盖应用 `dist/`。夹具直接导入真实画布 Store、节点适配、聚焦 Hook 与端口组件，通过页面按钮调用实际导入、删除、撤销和重做入口；正文使用固定尺寸展示夹具，应用启动鉴权使用现有隔离响应，未连接真实项目或生成服务。

| 检查项 | 实际结果 |
| --- | --- |
| 单节点聚焦 | 节点中心与视口中心的水平、垂直偏差均为 0px；缩放保持 1，新增通知仅一次 |
| 批量聚焦 | 三个相距较远的新增节点完整进入视口，整批只通知一次；缩放约 0.4883 |
| 左右加号 | 六个端口均可见；允许拖线新增一条边，禁止拖线后边数量保持不变 |
| 新增撤销重做 | 撤销移除新增节点、重做恢复，聚焦通知次数没有增加 |
| 分组撤销重做 | 删除组成员后自动解组，剩余成员保持绝对位置；撤销→重做→再次撤销的节点、父组、位置及连接引用与对应快照一致，视口不变且无新增聚焦通知 |
| 浏览器异常 | 应用分包初始化与隔离验证页面均无 `pageerror` |

执行入口为 `node artifacts/focus-browser/verify.test.ts`，需要应用生产预览 8898 和隔离夹具预览 8899。报告在 `artifacts/focus-browser/report.json`，截图为同目录的 `single.png`、`batch.png`、`undo-redo.png`。这些本地验证产物受既有忽略规则管理，不代表真实后端联调或完整媒体正文验收。

## 端口可见性与分组撤销回归

`TaskNodeHandles.tsx` 按方向权限显示加号：配置存在 `target === kind && allowed === true` 且节点允许交互时显示左侧输入加号，存在 `source === kind && allowed === true` 时显示右侧输出加号。普通任务节点与 Entity 共用此规则；不允许的方向、配置尚未取得或只读时设置 `visibility: hidden`，同时设置 `aria-hidden`、`aria-disabled` 并关闭 `isConnectable`、`isConnectableStart`、`isConnectableEnd` 和指针命中。端口继续挂载，保留原 ID、位置和尺寸，不使用 `display: none`，以便已有连线继续定位。宽端口仍只保留历史连线定位，不作为拖线入口。这里只调整既有组件的可见性，无新增独立界面职责；无需拆分组件，聚焦不负责隐藏端口。

2026-11-24 最新可见性验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/nodes/taskNode/components/TaskNodeHandles.test.tsx src/page/canvaspage/Canvas.insert.test.tsx` 共 17 项通过，其中端口 7 项覆盖配置缺失、禁用、只读、允许、单侧输入／输出及动态切换保持同一个端口和尺寸；插入菜单 10 项保持通过。`npm run typecheck` 通过。本轮使用 jsdom 的真实 React Flow 端口检查 DOM 样式、能力及可访问属性，未执行真实浏览器、生产构建或后端联调；旧验证中“禁用仍显示加号”的行为已由本次需求替换。当前模板 GET 仍被本机代理拒绝，未核对最新响应；不修改节点字段与保存协议。

分组撤销失败来自 `canvasStore.grouping.test.ts` 的夹具：它直接用 `setState` 写入了非空 `edges` 和全空的 `nodes[].data.connections`，然后要求撤销恢复时自动补齐引用。实际图编辑先同步双向引用，撤销／重做恢复保存的快照。现将夹具先交给现有 `syncCanvasNodeConnections`，保留原有完整节点及连线断言，并增加重做和再次撤销检查。未改动撤销算法，避免为测试中的不一致状态重写历史、清除服务端尚无展示边的引用。

当前节点模板接口请求仍被本机代理阻断，未取得最新响应。端口沿用既有前端类型规则与 `connection_rules`；本次不写回节点 `ports/ui`，不改接口数据、组结构或保存格式。

此前显示禁用加号版本的验证：最终 9 个定向文件共 150 项通过，包含分组测试 18 项、端口测试 4 项，以及连接引用、聚焦、Job、上传和聊天恢复；TypeScript 检查通过。隔离浏览器使用真实 React Flow、端口组件和项目样式，验证允许拖线产生一条边，禁止和只读均为零条边，配置缺失仍显示图标，聚焦后加号仍可见；隔离 Edge 的真实鼠标输入验证节点选择与拖动，截图保存在 `artifacts/node-handles/verified.png`。浏览器验证采用展示夹具，没有连接真实业务后端，不代表本轮隐藏加号版本已做浏览器验收。

扩大检查的 `nodeFlowIntegrity.test.ts` 有两项已有失败（运行态缺少 connections 的加载断言、模板模型／能力／参数默认值断言），使用 HEAD Store 临时基线模块复现相同结果；它们不属于此次端口与聚焦改动。未将这两项标为通过。

## 上传与生成失败文案

`TaskNode.tsx` 使用既有浏览器标记 `data.__canvasUploadPlaceholder === true` 判断上传占位，交给 `GenerationErrorContent.tsx` 显示“图片上传失败”“视频上传失败”或“音频上传失败”，保留具体错误原因。音频上传失败同样进入错误内容区，不再显示空白音频占位；失败时隐藏 Try，避免与错误信息重叠。

普通文本、图片和视频节点继续显示对应的“生成失败”；浏览器 `generationError.phase` 为 `submit`／`query`／`retry` 时分别显示“生成提交失败”／“任务查询失败”／“任务重试失败”。节点重试使用专用任务接口，状态与请求边界见[节点任务重试接口](runner.md#节点任务重试接口2026-12-17)。不根据文件名、错误正文或素材 `source` 猜测失败阶段，Job 查询占位也不当作上传占位。上述组件参数仅控制展示，不新增节点接口字段或画布持久化状态；上传成功仍由服务端完整节点替换占位。

本次只调整已有错误组件与调用条件，未增加独立界面区域；大型 `TaskNode` 继续复用已拆出的错误组件。结构依据为 [模板核对说明](canvas-config.md#画布节点结构核对依据)、[三接口对照](canvas-image-node-interface-comparison.md)、[上传节点对照](canvas-upload-template-field-comparison.md) 和 `src/api/canvasConfig.ts`，不改变 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 或结果适配。2026-11-25 请求当前模板时本机代理 `127.0.0.1:9` 拒绝连接，未核对当前响应。

定向验证入口：`src/page/canvaspage/nodes/taskNode/components/GenerationErrorContent.test.tsx`，覆盖三类上传错误、文本／图片／视频生成错误、提交／查询阶段、具体原因、缺失信息及长文本。本次该文件 10 项测试通过，`tsc --noEmit -p tsconfig.json` 通过；测试文件沿用仓库现有忽略规则。仅验证本地渲染与类型，未执行浏览器端到端验证，不代表真实上传或生成服务已联调。

## Job 节点与连接

画布挂载不再启动单独的视频结果定时器，项目载入也不再按旧 `task_` 标识重启任务；[useCanvasProjectSession](../../src/page/canvaspage/useCanvasProjectSession.ts) 在当前项目的画布快照加载完成后调用 `resumeCanvasJobs`。

收到 Job ID 时，`JobNode.tsx` 先显示不参与卡片包保存的加载卡；查询返回真实节点后，`runner/canvasJobs.ts` 用 `resultGraph.nodes` 替换该卡。文本、图片、视频、音频、Entity 和 group 均走同一查询与结果回写入口；浏览器布局只处理画布坐标、外框和选中态。查询卡片的 `connections` 作为节点关系基础；合并当前画布和同批结果后，回写节点会移除无真实对端的 incoming/outgoing，运行态与原图同步清理，避免刷新恢复的旧上传引用阻断整图保存和删除。有效连接的附加字段保留，新增节点的 incoming 会补齐现存上游的 outgoing，删除节点会清理所有幸存节点对它的 incoming/outgoing 引用。缺失对端不补造节点，分批边界与验证见[Job 结果与连接保存](flows.md#job-结果与连接保存)。双向引用由 `canvasConnections.ts` 和 `canvasStore.ts` 的图更新维护，保存仍走[卡片包](flows.md#job-结果与连接保存)。

删除 Job 节点还会按当前画布和 `jobId` 记下删除意图，避免在途查询或刷新把它重建；撤销与重做按 Job 节点的存在性更新该意图。节点操作区不再提供停止按钮；服务端查询若返回 `cancelled`，仍显示取消终态。Chat 输入区的“停止生成”属于 Chat 运行控制，不是节点 Job 停止操作。当前模板 GET 因本机代理拒绝连接未取得最新响应，本节结构只依据仓库现有样例与类型实现，尚未完成真实接口联调。

2026-11-14 状态清理：`canvasStore` 移除无人写入的 `aiSessionRunningByNode` 及 `markNodeAiSessionRunning/clearNodeAiSessionRunning/clearAllNodesForAiSession`。`TaskNode` 和 `TaskNodeHeader` 同步删除订阅、属性传递及对应的“AI 生成中”旧标签分支；现有生成遮罩继续由 `data.status` 的 `queued/running` 驱动，标题名称、新建标签、媒体尺寸和编辑交互保持现状。此次只删除无效状态链路，没有新增独立界面职责，保留既有组件拆分。图格式、保存、撤销重做、聊天媒体删除抑制和创作进度不变。

画布工作区入口、节点与连线位于 `src/page/canvaspage/`，图状态与操作位于 `src/stores/canvasStore.ts`；聊天、流程、模型面板与执行器分别位于 `chat/`、`flows/`、`models/`、`runner/` 子目录。`src/storeHooks/useCanvasHistoryActions.ts` 只为画布键盘操作读取重做，插入菜单由 `src/storeHooks/useInsertMenuState.ts` 浅比较展示字段。状态文件迁移不改变画布装配、动态导入、图数据或状态流转；具体导入约束见[状态目录](../engineering/state-stores.md)。

## 统一媒体导入

画布底部上传、文件拖入、图片粘贴及本地视频帧统一进入 [canvasMediaImport.ts](../../src/page/canvaspage/import/canvasMediaImport.ts)，`useCanvasMediaInput.ts` 协调文件选择、粘贴、拖入的落点和项目／画布上下文。文件选择器由场景规则生成 accept，支持图片、音频、视频；统一限制单个图片 30M、视频 50M、音频 30M，节点参考素材上传也继承同一规则；单位、边界和整批拒绝行为见[公共媒体上传](../engineering/media-upload.md#场景规则)。

本批全量预检通过后才创建排队节点并发起请求；预检不合格时不产生节点或上传请求，汇总本批全部问题。排队节点不含媒体地址，成功只写入新接口的远程 URL 和 `assetId`，失败写错误并清空全部媒体结果，不使用 Blob/data、本地 File 或旧上传接口兜底。切换画布或用户后忽略迟到结果，不重新创建已删除的占位节点。图片反推仅接受已托管资源，不自动下载和恢复本地资源。模板封面也使用同一单图函数。

本地编辑器仍可为裁剪和剪辑读取文件；这不作为接口异常后的展示方案。旧资产 DTO 不参与新上传转换，新资源与创作档案的关联待后端确认。新协议下的 `canvas-toolbar-smoke.mjs` 已在隔离生产预览通过，覆盖接口失败不保留本地结果及 768/390px 布局；画布导入定向用例覆盖零预检节点、成功回写和迟到隔离。公共组件的大图弹窗、单项列表移除、接口和重试约定见[公共媒体上传](../engineering/media-upload.md)，不改变画布原有节点删除行为。

## 当前画布配置接入

画布初始化并行读取真实 `/canvas/config`、`/canvas/config/models` 和 `/canvas/config/node-templates`。添加节点面板与连线插入菜单只按 `node_types` 的顺序和名称展示可手动创建的空节点，不与模板或模型集合交叉筛选；当前配置包含 text/image/video/audio/entity，仅 canvas_available=true 的项显示，因此显示 text/image/video/audio；音频没有默认模型或生成能力，Entity=false 不进入创建菜单。`node-templates` 为所有节点提供结构，包括当前未在菜单中的 audio 和打组所用的 group；创建时复制对应 `nodes[0]`、清空占位数组并使用接口已提供的默认能力、模型与参数。打组保留现有选区和位置算法；配置未就绪时不新建空白节点或组。手动连线先按 `connection_rules` 的有向 `allowed` 判断，保留自连、重复、成环、端口校验。自动创建图片时可保留[视频上游](#视频抽帧的自动连线)。节点与组按钮显示分别读取 `slots.toolbar` 和 `selection_slots.single_group`，Try 按配置顺序合并所有命中的有效上游规则。详见[画布配置接口](canvas-config.md)。

本地图文档将连线保存在两端节点的 `connections` 中。新建空节点清空模板中的占位连接。画布通过资产服务卡片包读写；节点、连线、视口与名称变化均由自动保存协调，具体请求见[流程](flows.md)。Mock 首次取得真实配置后重建演示画布，保留其他项目及画布身份并清空其旧节点与连线；随后不再覆盖用户编辑。本页后续关于 `ui.action` 直接决定按钮显示、固定创建排序及旧 Mock 种子的段落记录原功能演进；上述当前配置接入规则是现行行为。

空画布提示组件及其展示条件、项目列表跳转回调、定位类和局部样式已删除；画布不再显示“添加节点开始创作”或“尚未绑定项目”覆盖层。分步教程的定位属性全部移除，添加节点仍通过底部操作条打开面板，正常保存、项目归属与节点编辑逻辑继续使用现有实现。

底部操作条的“新建节点”面板创建空白节点时，按当前 React Flow 视口的画布坐标和节点估算外框尺寸计算左上角，使节点中心落在可见画布区域中央；展开的左侧 AI 对话抽屉会从可见宽度中扣除。中心有重叠时自动局部避让，只移动新节点。`centerInViewport` 仅作为 `addNode` 的运行态创建选项使用，不写入节点数据或卡片包。空图加载后立即消费初始自适应请求，不让首次创建触发过期的 `fitView`。画布双击、连线插入和拖拽创建继续使用操作发生的位置；没有可用视口时使用默认操作锚点，再执行统一的局部避让。

手动新建任务节点时，底部菜单、拖入创建和图片编辑的空节点路径复用 `canvasStore.addNode`，画布双击与连线插入使用 `components/CanvasInsertMenu.tsx` 的 `handleInsertNodeAt`。两条路径均把新节点追加到当前节点数组末尾、取消旧节点及连线的选中态，并只选中新节点。新节点显示在已有同级卡片上方，取消选择后仍保持该顺序，详见[节点叠放与取消选择](#节点叠放与取消选择)。批量上传、档案与会话导入沿用各自的导入选中行为，不参与手动新建的单选规则。此前新建入口的定向 Vitest 3 文件共 38 项、类型检查与生产构建均通过；隔离 Edge 使用配置和模板夹具验证底部菜单及空白画布插入，两处新节点分别成为唯一选中节点且实际 `z-index` 为 1000，旧节点取消选中。该浏览器检查不代表真实后端联调；当前模板接口在本机代理下拒绝连接，未取得登录态响应。

本次沿用[画布配置接口](canvas-config.md#画布节点结构核对依据)记录的节点模板结构，仅调整 React Flow 运行态的创建坐标与初始视角时机，不改模板字段、节点内容或持久化格式。定向测试覆盖缩放、平移、中心已有节点及创建选项不入节点数据；隔离浏览器覆盖空图首次创建和聊天抽屉展开时的可见位置。当前节点模板网关连接失败，未核对登录后的最新响应。

当前结果、主体视图、缺少媒体字段时的行为及剪辑回写见[素材流转](canvas-resource-flow.md#候选预览与审核)。富文本编辑使用草稿与正文，原有 `content.results` 保留给生成结果；依赖调度识别 `entityObjects.entity_id`，主体作为引用参与画布。

## 功能与数据流

`CanvasApp.tsx` 读取画布失败时，“重试加载画布”使用紫底白字，点击后重新读取当前项目的画布。“返回项目列表”使用浅灰底深色字，点击后进入 `/projects`。两者保留原有顺序、尺寸和键盘操作。配色范围见[画布加载失败页按钮](../less-styles.md#画布加载失败页按钮)。

画布导航 `FloatingNav` 在 `CanvasApp.tsx` 中直接渲染于应用根节点内，层级为 20；底部操作条同为 20，新建与档案面板为 30。全局通知挂到 `body` 的 80 层，脱离 `#root` 的隔离上下文，覆盖导航、弹窗和菜单。节点工具条使用其所在画布上下文的局部 10／20／30，未改变 React Flow 自身节点排序。导航仍为左右透明操作条，首页跳转及面板开关沿用原实现；统一规则与验证入口见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。此次仅改展示 class，不涉及节点字段、创建、转换或持久化协议。

导航最前面的项目名称由 `ProjectIdentityCell.tsx` 内联编辑，`renameCanvasProject.ts` 在项目改名成功后回读当前 `/asset/v1/flows/{flowId}`，只将项目名称与版本同步到 `currentProject`，不刷新项目列表。回读使用原始快照读取函数，不投影节点、不替换图缓存、不更新未保存内容或保存基线；`CanvasApp.tsx` 的项目画布加载效应只随项目 ID、路由和初始化状态触发，改名时不重新水合画布。交互、版本来源及回读失败处理见[项目管理与项目画布](projects.md#功能与流程)。

导航中的 Entity 按钮打开主体浏览与管理列表，分页、新建、更新、详情和软删统一接入资产服务五个接口；卡片支持勾选、已选数量和取消／确认；确认在当前会话就绪后将主体 HTTP 主图、名称和 ID 去重加入聊天输入区，会话未就绪时保留勾选并提示重试；重新打开弹层从空选择开始，取消只清空弹层草稿并保持打开，关闭则丢弃草稿，不调用旧选择接口。创建／编辑使用跨页面共用弹窗；图片上传已迁入统一媒体接口，AI 保持原路径，Entity 全流程不申请或缓存 session。普通编辑只提交变更字段，删除核对最终收藏态后刷新。画布浮层可将主体通过转换接口落成独立主体节点；加入会话后发送时也会建立主体节点引用。具体字段与调用方式见[Entity 主体管理](entity.md)。

画布 Skill 面板过滤推荐分类，复用 shadcn Tabs 展示其余服务端分类；标签超出左栏时可横向滚动。切换分类或搜索词时取消旧请求并重置列表分页，列表接近底部时自动续页。每次打开都不选中 Skill，右栏先预览当前分类首项，再随列表悬停或键盘聚焦更新且在离开后保留。切换分类保留弹窗中已选的 Skill，右栏改为预览新分类首项；修改搜索词才清空弹窗选择。只有点选 Skill 后“清除”和“应用”才可用，点击“应用”才写入当前聊天标签；聊天请求字段仍按原有规则组装。

本次导航层级验证：`npm run typecheck` 与定向 `git diff --check` 通过；独立 Edge 在本地开发服务中检查 1440/390px、深色系统偏好下的导航归属与实际层级、消息重叠区域命中和关闭、资产面板开关及键盘焦点，均通过且无页面异常，已检查窄屏截图。临时脚本和截图位于忽略的 `artifacts/nav-toast-layer/`；未执行生产构建或真实后端验收。

`TaskNodeToolbar.tsx` 读取画布配置的 `node_types[].slots.toolbar`，通过 `resolveCanvasToolbarItems` 和 `resolveNodeActionList` 绑定 `nodes/action/action.ts` 中的动作。`useTaskNodeActions.ts` 负责构建上下文并分发给 `nodes/function/*.ts`。重命名事件与任务／组名编辑状态集中在 `function/rename.ts`；复制、粘贴、删除事件分别在 `function/copy.ts`、`paste.ts`、`delete.ts`，界面组件只绑定事件入口。四类操作不进入节点按钮协议：任务节点和组名通过名称双击或聚焦名称后按 Enter 改名，F2 不再触发编辑，输入／输出节点保持现有名称展示；选区使用 Ctrl／Cmd+C、Ctrl／Cmd+V、Delete／Backspace，创建副本使用节点右键菜单或 Ctrl／Cmd+D，直接克隆选区且不覆盖剪贴板。图更新和撤销记录仍由画布 store 的现有操作完成，原按钮专用删除确认弹窗和单节点 `duplicateNode` 操作已移除；当前 `duplicateSelected` 与粘贴共用克隆实现。编辑结果应用、提示词生成、绑定与参考操作的文件映射见 [节点按钮说明](node-actions.md#独立业务文件与界面边界)。节点内图片／视频上传与采纳及其采纳字段已删除；节点坐标、连线和执行器沿用既有定义，界面文件不承载这些动作的请求与结果编排。

节点复制由 `KeyboardShortcuts.tsx` 绑定快捷键，`function/copy.ts` 判定焦点与文字选区后调用 `copySelected`。按 Ctrl／Cmd+V 时，`function/paste.ts` 先让画布的 `paste` 事件处理图片或完整工作流；未处理时调用 `useCanvasMediaInput.ts` 注册的节点粘贴入口，将画布最后记录的鼠标屏幕坐标经 React Flow 的 `screenToFlowPosition` 转换，再传给 `canvasStore.ts` 的 `pasteFromClipboardAt`。Ctrl／Cmd+Shift+V 只在可编辑画布读取系统剪贴板并导入完整工作流，不同时安排内部节点副本粘贴。转换时关闭 `snapToGrid`，避免画布的 16 像素拖拽网格把粘贴落点移离鼠标；拖拽网格本身不变。副本整体根节点边界的左上角以该位置为锚点，精确保留落点，多节点保持相对布局；鼠标离开画布或被面板遮挡时回退到可见画布中心。粘贴时按当前视口换算坐标，节点和连线重新生成 ID，并写入一条撤销记录；原固定偏移的 `pasteFromClipboard` 已移除。`function/delete.ts` 跳过输入框和只读画布，统一调用一次 `removeSelected`；画布容器不再重复处理 Delete／Backspace。窗口失焦再返回且键盘焦点仍在应用内时，删除键继续有效。图格式和后端按钮协议不变。

本次事件文件归档及遗漏复查：`npm run typecheck`、生产 `npm run build` 通过，节点快捷键、重命名、删除与按钮注册 4 个定向测试文件共 32 项通过。用例覆盖粘贴优先级、Ctrl／Cmd+Shift+V 的独立导入入口、名称 Enter／Escape、窗口重新聚焦后的删除与只读保护。隔离生产预览的 `node-shell-smoke.mjs` 验证节点副本对齐鼠标位置、一次 Delete 后一次撤销恢复及页面无异常。构建仍提示部分分包超过 500 kB；浏览器脚本未实测系统图片／工作流粘贴，未验收真实后端。

本次粘贴入口调整执行 `npm run typecheck` 通过；定向运行 `KeyboardShortcuts.test.tsx` 和 `canvasStore.grouping.test.ts`，共 7 项通过，覆盖节点粘贴回调、图片已处理时阻止重复节点粘贴及画布 store 的分组回归。`npm run build` 通过，仍提示部分分包超过 500 kB。隔离生产预览的 `node-shell-smoke.mjs` 使用已安装 Edge 和模拟接口，验证单节点副本左上角与鼠标屏幕坐标一致、撤销后节点数量恢复及页面无异常；未连接真实后端，也未浏览器实测鼠标离开画布后的最后位置和不同缩放下的落点。

### 素材复制仅使用内部剪贴板（2026-11-26）

快捷键和节点右键菜单共用 `canvasStore.copySelected`，选中节点及内部连线只保存在 Store 的内存 `clipboard` 中，不再序列化为 JSON 写入系统剪贴板。内部快照仅供画布节点粘贴使用，不通过系统剪贴板跨标签页传递，刷新后不保留。节点身份重建、组选区及相对布局、鼠标落点和撤销仍复用现有实现。

聊天、提示词、重命名和富文本输入框继续正常读取系统剪贴板；复制画布素材不覆盖之前的系统文字，也不清除此前已经写入的 JSON。用户在输入框粘贴时仍可能得到之前复制的文字，合法 JSON 文本不被过滤。画布外部图片粘贴、完整工作流导入及创建副本入口保持原有行为。

本次仅删除系统剪贴板写入副作用，不改变节点字段、投影或持久化协议。核对依据为 `src/api/canvasConfig.ts` 和[已有模板说明](canvas-config.md#画布节点结构核对依据)；当前模板网关 GET 未取得响应（HTTP 000），未核对当前服务响应。节点复制回归使用已有结构样例，不代表真实后端验收。

验证：`npm run typecheck` 通过；`node node_modules/vitest/vitest.mjs run src/stores/canvasStore.contextMenu.test.ts src/stores/canvasStore.grouping.test.ts src/page/canvaspage/KeyboardShortcuts.test.tsx` 共 3 个文件、39 项通过。新增回归覆盖复制不调用系统写入、内部快照定位粘贴及撤销、输入焦点下不阻止原生复制粘贴且不操作画布节点；既有测试覆盖组成员和连线、只读及图片／工作流粘贴后的去重。首次测试因沙箱阻止 esbuild 子进程（EPERM）未启动，允许子进程后通过。`canvasStore.contextMenu.test.ts` 受 `.gitignore` 忽略，未强制纳入 Git；`KeyboardShortcuts.test.tsx` 已被跟踪。未运行生产构建、浏览器系统剪贴板或真实后端联调，本次结果不代表这些检查已通过。

补充封装覆盖图片编辑弹窗提交与深度描述生成、候选展开／选择、富文本按钮和模型／视频参数操作：`PoseEditor.tsx` 协调弹窗模式、输入和保存，[usePoseCanvases.ts](../../src/page/canvaspage/nodes/taskNode/usePoseCanvases.ts) 分别管理姿势绘制与深度圈选。上传及任务编排仍由原有保存流程负责；`RichTextEditor.tsx` 调用 `function/rich-text/` 内每个按钮的独立命令，`ImageContent.tsx` 通过候选动作方法回写状态。该次封装未改变模型字段、富文档 JSON 和视频规格键；顶部按钮现由前端配置和 `ui.action` 对象数组管理，参数转换、链接协议校验与候选索引规则保持原行为，完整入口和验证依据见 [节点按钮说明](node-actions.md#独立业务文件与界面边界)。

`Canvas.tsx` 使用 React Flow 的 `ReactFlowProvider` 包裹画布。普通多选由 `CanvasGroupPreview` 定位并挂载 `GroupNodeActionToolbar` 的选区模式；选中单个组时，[GroupNodeActionToolbar.tsx](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx) 在组节点顶部显示唯一一排组操作条按钮。普通节点和组节点共用 [GraphActionToolbar.tsx](../../src/page/canvaspage/nodes/GraphActionToolbar.tsx) 的按钮、图标、菜单与分隔线。接口按钮按 `/canvas/config` 的节点工具栏或对应的 `selection_slots` 槽位顺序显示，文案、图标和分隔线由配置提供；[action.ts](../../src/page/canvaspage/nodes/action/action.ts) 按 ID 绑定 `handlerFile`。当前选区没有可用配置时显示[默认组按钮](canvas-config.md#组与多选顶部操作条)，有可用配置时只显示接口指定的按钮；“更多”及三个排序项暂时隐藏。组名由 [EditableNodeName.tsx](../../src/page/canvaspage/nodes/EditableNodeName.tsx) 共用组件渲染、[rename.ts](../../src/page/canvaspage/nodes/function/rename.ts) 管理编辑，不依赖后端按钮 ID。

组名左侧不显示点阵拖动图标；组名与任务节点名称展示态均无名称容器边框和编辑铅笔，编辑态共用 24px 高、4px 圆角的输入框及聚焦描边。[EditableNodeName.tsx](../../src/page/canvaspage/nodes/EditableNodeName.tsx) 固定名称行高度，展示文字和输入框均设置 4px 左内边距，输入框文字另受 1px 边线影响；`GroupNode.tsx` 将组名区域固定为组宽减 8px，展示态长名称在该范围内省略，编辑框填满同一范围，不再缩到原先的 144px。组名与任务节点名称使用相同字重；组名标签仍保留拖动光标和“拖这里移动组”提示。组框未选中时为 1px 虚线，选中时为 1px 紫色实线，`box-border` 保证描边变化不改变组的外框尺寸。拖动入口仍由 [Canvas.tsx](../../src/page/canvaspage/Canvas.tsx) 指定的 `.tc-group-node__shell` 保持。名称双击或聚焦后按 Enter 可打开编辑；组名保存、取消及只读切换继续由 `useGroupNameEditor` 处理。

任务节点的名称行、外框留白和正文展示区均可拖动节点：图片主图不区分 `source`，视频缩略图、文本预览、音频时间文字与卡片留白、Entity 主图和衍生图也交给 React Flow 拖动。图片与视频缩略图仍禁用浏览器原生图片拖出；Entity 视图点击仍打开预览。文本进入富文本编辑后由编辑器接管指针，音频播放按钮保留自身交互，固定音波区域交给 React Flow 选择和拖动，图片候选与视频抽帧继续拖出素材，按钮、输入框、连线点和调整柄沿用自身操作。组框和输入输出节点原有卡片区域可拖动。`nodeContentSelection.ts` 只为音频播放器等 `nodrag` 交互区补充按下选中与 Ctrl／Cmd／Shift 多选；其余正文由 React Flow 选中和拖动。此规则只影响 React Flow DOM 事件，不改节点字段或持久化格式。本次请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 仍被本机代理 `127.0.0.1:9` 拒绝；按[已有模板字段依据](canvas-config.md#画布节点结构核对依据)检查 text、image、video、audio、entity 的展示入口，未取得当前登录态响应。

此前统一热区验证：`npm run typecheck`、`npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 与 `git diff --check` 通过；构建仍提示部分分包超过 500 kB。排除未跟踪的 `.worktrees/` 副本后，定向运行 `mediaToolbar.test.tsx`、`ImageContent.test.tsx`、`VideoContent.test.tsx` 共 24 项通过。生产预览在独立 Edge 与隔离接口夹具下执行 `canvas-toolbar-smoke.mjs --drag-hotspots`，当时图片、视频、音频、文本及 Entity 内容区均未移动节点，点击选中与名称行／外框移动通过。这是本次统一整卡拖拽之前的历史结果，不能当作当前热区验收。未连接真实后端，也未核对当时模板响应。

此前上传主图热区修复验证：`npm run typecheck`、`npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 和 `git diff --check` 通过；排除 `.worktrees/` 后，图片与操作条定向测试 2 个文件共 23 项通过。隔离 Edge 分别运行 `--drag-hotspots --drag-upload-image` 和 `--drag-hotspots`：当时前者确认 `source: "upload"` 主图可拖动节点，后者确认生成主图仍不拖动。这是本次修改前的历史结果；当前图片主图不再按来源区分拖拽。构建仍有大分包提示；未验收真实上传服务或当时登录态模板。

本次整卡热区验证：`npm run typecheck`、`npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 和 `git diff --check` 通过；图片、视频与操作条的 3 个定向测试文件共 25 项通过。生产预览的隔离 Edge 分别以生成图片和 `source: "upload"` 图片运行 `--drag-hotspots`，真实鼠标从图片主图、视频缩略图、文本预览、音频标题与 Entity 可预览视图拖动均使节点移动，名称行也可拖动；原生音频播放器保持独立操作。候选图片与抽帧卡片仍保留各自的素材拖出热区。构建有既有大分包提示；没有核对真实接口响应或后端保存回读。

单组有可用配置时，顶部操作条中的“整组执行”“创建模板”“创建工作流”“添加到会话框”和“解组”均由 `selection_slots.single_group` 决定是否显示与顺序，图标取自对应 `actions[].icon`。无可用配置时仍显示“添加到会话框”和“解组”。“更多”菜单与紧凑、链路、单列排序入口暂时隐藏，三个 `layout-*.ts` 处理模块保留。`rename-group` 和 `run-group` 已删除；组名双击入口继续可用。`run-selected-group.ts` 执行组内直属任务 DAG，`create-group-template.ts` 和 `create-group-workflow.ts` 打开原有弹窗，`ungroup.ts` 解散当前组。组节点工具栏使用 [nodeToolbarLayout.ts](../../src/page/canvaspage/nodes/nodeToolbarLayout.ts) 的共用缩放偏移，距组名顶部保持 12px，原组选区第二排不再渲染。原组选区动作所需的画布状态通过 [GroupActionExecutorContext.ts](../../src/page/canvaspage/nodes/GroupActionExecutorContext.ts) 传入；点击执行对应 `handlerFile`。

组节点紧凑、链路、单列排序的处理模块仍限定恰好选中的一个组，当前没有顶部入口；混合选区、多组选区或仅选部分组内子节点时不显示整组操作条。选中多个组或组内、跨组及组内外混选至少两个节点时，使用选区操作条，默认只提供会话按钮。组“添加到会话框”读取直属子节点，按可引用的节点批量加入，发送引用不包含组根 ID。节点不再读写 `ui.action`；接口控制的按钮来自 `/canvas/config`，固定按钮只存在于前端运行态。

“创建模板”“创建工作流”仍由 [create-group-template.ts](../../src/page/canvaspage/nodes/function/create-group-template.ts) 和 [create-group-workflow.ts](../../src/page/canvaspage/nodes/function/create-group-workflow.ts) 校验当前单组选区、子图及所需项目，并生成弹窗初始数据。共享的 `collectGroupSubgraph` 按一层分组约束收集直属节点和组内连线；预览图读取已收集节点，弹窗提交时重新读取最新子图。当前只有工作流资产模式执行保存请求，模板模式尚无创建或更新请求。配置按钮按 `selection_slots.single_group` 的 ID 显示，执行时仍复核当前选区和保存状态。“创建工作流”打开原有名称弹窗；排序入口暂时隐藏，处理模块仍会在没有可用排序范围时保持画布不变。

框选和单组按[选区槽位](canvas-config.md#组与多选顶部操作条)独立配置按钮。无可用配置时，单组显示“添加到会话框”“解组”，可打组的多选显示“添加到会话框”“打组”，其余多选仅显示“添加到会话框”。`group_selection` 通过 [group-selection.ts](../../src/page/canvaspage/nodes/function/group-selection.ts) 调用选区建组，组内、跨组或组内外混选不能重复打组。建组成功后新组单独选中，操作条切换到 `single_group`。`add_group_to_chat` 在各槽位共用 [add-to-chat.ts](../../src/page/canvaspage/nodes/function/add-to-chat.ts)，按[会话引用规则](chat.md#画布选区批量引用)一次提交有效成员。右侧[选区批量连线](#选区批量连线)独立于顶部操作条。拖动节点或移动视口时隐藏操作条，结束后按原条件恢复。只读模式隐藏普通多选操作条，单组按钮禁用。

框选改动使用 `scripts/canvas-selection-handles.browser.test.ts` 检查拖动及松手后的圆角虚线、连线流光、按钮顺序、组与框选配置同步、批量加入事件和打组。在 100% 和 83% 缩放下分别框选单个完整组和该组全部成员，比较单击选组的默认按钮、配置按钮、组 ID 事件以及原生遮罩清理结果。另在 83% 缩放下检查同组多选，在 100% 下检查跨组、组内外及连组壳一起框入的混选，核对四边留白、操作条居中、右侧加号位置、会话事件及图和历史快照。在 58% 下检查追加选择和框选两个组的选区边界、会话事件、批量加号隐藏和解组快捷键不生效。`canvasBatchConnections.test.ts` 检查组内外混选时的锚点与连线来源排序。连线用例同时覆盖单组、组内外混选、仅追加选择多个组壳、框选完整多组时的流光，以及剪刀的悬停、移开、遮挡和无遮挡时的点击断线。`scripts/canvas-edge-flow.test.ts` 区分选区内部连线和跨界连线。当前模板 GET 返回 HTTP 401，未取得线上响应。对照[模板说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和 `src/page/canvaspage/fixtures/node-templates.http.json` 核对 text、image、video、audio、entity 任务及 group 组壳。选择、流光与会话事件只作用于浏览器，不改节点身份、类型、来源、分组、布局、状态、连接、输入、结果及保存格式。

历史验证（移除操作条数量时）：`npm run typecheck` 与 `git diff --check` 通过。`node node_modules/vitest/vitest.mjs run src/stores/canvasStore.grouping.test.ts` 为 29 项通过、1 项失败；失败位于第 306 行旧短组加载后的高度断言，预期 900、实际 978，所属组尺寸逻辑未在本次修改。未执行浏览器视觉与交互验收、生产构建或真实后端联调。

组高度失败原因核查：单独运行该用例仍失败；临时使用删除数量展示前的 `HEAD`（`f8892d7cf`）版 `Canvas.tsx` 时，同样得到 978 而非 900，已逐字恢复当前改动。此前提交 `9c0f7b72d` 将完成态媒体节点宽度由 320 改为 460，400×800 竖图外框高度变为 `(460 - 10) × 800 / 400 + 28 + 10 = 938`，加组上下各 20 留白后需要 978；原用例把 900 当作足够大的手动留白，前提已失效。仅临时替换为该提交前的 `nodeSizes.ts` 后，同一用例通过（1 项通过、29 项跳过），随后逐字恢复。结论是已有测试尺寸前提未同步，加载扩张到 978 符合包围成员的现有规则；上述核查阶段未修改业务实现或测试断言。

测试修正：`canvasStore.grouping.test.ts` 在真实打组所得高度上额外增加 200 作为手动留白，加载后严格断言高度等于该手动值，验证足够大的组框既不收缩也不意外扩张。保留旧短组补足边界与切换竖图扩张的原有检查，不固定当前计算结果 978，也不修改节点样例字段或业务逻辑。

修正后重跑 `node node_modules/vitest/vitest.mjs run src/stores/canvasStore.grouping.test.ts`，30 项全部通过，`git diff --check` 通过。本轮仅修改已跟踪的测试及本说明，保留上一轮工具栏改动；未重跑类型检查、生产构建、全量测试或浏览器验收。

框选打组调用 `canvasStore.ts` 的 `addGroupForSelection`，按所选节点当前绝对坐标计算组框，并把这些节点的位置换算为相对组坐标；原节点的画布绝对坐标、未选节点位置、连线和视口均保持不变。即使未选节点落在新组矩形内，也不加入组、不为避免组框重叠而移动。此入口不调用组内自动适配或顶层兄弟节点重排；需要排序时由用户单独触发排序操作。键盘打组与浮动操作条打组使用同一 store 动作，撤销仍恢复打组前快照。[打组回归测试](../../src/stores/canvasStore.grouping.test.ts) 覆盖组框内未选节点、已选节点绝对坐标、连线及撤销。

编辑画布时，删除组内节点、批量删除选中节点或把节点拖出原组后，只检查这次受影响的父组：直属子节点剩 1 个时自动解组并将剩余节点提升到顶层；剩 0 个时移除空组。自动解组沿用手动解组的绝对坐标换算，保持剩余节点的位置和原有选中状态，不触发顶层重排；指向已删除节点或组的连线随节点一并清理。一次删除或拖拽连同自动解组只占一条撤销记录。`createGroupForNodeIds` 的有效目标不足 2 个时返回 `null`，不创建单节点组。普通加载与撤销、重做按原快照恢复，不主动清理已有数据中的单节点组。[分组回归测试](../../src/stores/canvasStore.grouping.test.ts) 覆盖删除、空组、拖出、坐标、连线、程序化建组下限及撤销。

[创建模板弹窗](../../src/page/canvaspage/components/GroupTemplateModal.tsx) 仅在模板模式挂载，使用共用 `DialogPanel`、`Tabs`、表单字段、`ChoiceGroup`、`Card` 和按钮；恒为真的打开属性与从未更新的提交加载属性已移除。创建／更新模式在弹窗顶部横向切换；更新模式的历史模板用可键盘操作的按钮选择，当前项以 `aria-pressed` 标识。封面预览与名称、可见范围、备注在宽屏分列、窄屏纵向排列；预览 URL 无法加载时显示文字占位，上传入口始终可见。底部提供取消和按模式命名的提交按钮；表单值和封面上传由 `useCanvasGroupActions.tsx` 管理；提交按钮连接到现有回调，但模板模式目前尚未写入模板数据。

组节点创建动作传给画布的 `GroupWorkflowDialogState` 仅为浏览器运行态，不属于接口数据或持久化图文档。状态定义见 [nodes/function/types.ts](../../src/page/canvaspage/nodes/function/types.ts)；两个动作只传递模式、组 ID、默认名称和预览地址，弹窗标题与确认文案按模式固定，描述和封面输入在打开及切回创建模式时清空。

| 字段 | 类型 | 必填／可空 | 含义与约束 |
| --- | --- | --- | --- |
| `mode` | `'asset' \| 'template'` | 必填 | 决定打开工作流资产名称弹窗或模板弹窗；无额外默认值。 |
| `groupId` | `string` | 必填 | 当前恰好选中的组 ID；无额外默认值。 |
| `initialName` | `string` | 必填 | 弹窗预填名称，取组名并加动作前缀；无额外默认值。 |
| `previewUrl` | `string \| null` | 必填，可为 `null` | 从组内节点推导的预览图地址；没有可用预览时为 `null`。 |

完整运行态示例（非接口请求或持久化格式）：`{ "mode": "asset", "groupId": "group-1", "initialName": "工作流片段 · 组 1", "previewUrl": null }`。

此前撤销误加的组顶部按钮及双工具栏错位处理后，`npm run typecheck`、`npm run build` 和 4 个定向测试文件共 56 项通过。当时 Edge 在 Mock 开发页及生产预览的演示画布中打组：打组前为“计数＋打组”，打组后为“计数＋整组执行＋解组＋更多”；组名编辑图标保留，组顶部按钮数为 0，页面异常数为 0。随后在 Mock 页实际点击组名编辑图标，按钮条与图标相隔约 10px；将组选区拖到画布顶边附近后，按钮条移入组框顶部，编辑图标仍可点击。该历史按钮数量不包含后来恢复展示的选区专用按钮；当时仅保留“创建模板”“创建工作流”，现行组按钮包含接口控制项与前端固定项。生产预览使用内置演示数据，仓库现有 `canvas-toolbar-smoke.mjs` 的隔离接口模拟未接管请求，因此等待“已保存”按钮超时；真实后端动作未验收。

### 节点双击与空白新增

`Canvas.tsx` 的根容器双击捕获与 React Flow 的 `onPaneContextMenu` 共用 `openBlankPaneInsertMenu`，仅接受事件目标本身为 `.react-flow__pane` 的空白底面，不通过祖先匹配判断空白，也不依赖逐项排除界面元素。双击节点、端口、连线（含透明命中区域）、工具栏、小地图或浮层不会打开新增节点小弹窗；节点名称、组名和富文本区域的双击编辑仍由各自组件处理；双击普通节点本体不再聚焦或筛选子图，React Flow 的默认双击放大也已关闭。可编辑状态下双击或右键单击空白直接打开鼠标位置的同一新增节点菜单，类型列表、创建、选中、历史及聚焦均复用原链路；只读状态不处理这两个入口。底部添加节点按钮及连线拖出后的创建入口沿用原逻辑。

编辑态继续使用 `panOnDrag={[1, 2]}`，保留中键和右键拖动画布。右键按下再松开且未发生平移时，由 React Flow 派发 `onPaneContextMenu`；右键拖动平移后不弹新增菜单。不要在根容器 `onContextMenu` 中判断 `defaultPrevented` 后打开菜单：启用右键平移时，React Flow 会提前阻止原生事件，导致旧入口无法执行。根容器仅负责抑制非文本区域的浏览器菜单，输入框、提示词和富文本保留原生菜单；节点右键操作仍走 `onNodeContextMenu`。共享入口打开时冻结 `flowPosition`，菜单避让和后续视口变化不改变创建位置，见[新增节点放置](canvas-node-placement.md#空白双击与右键落点)。本次只调整事件接线，没有新增界面区域，沿用已有菜单组件和状态，不拆分画布主组件。

本次空白右键修复（2026-11-27）未改变 text/image/video/audio 的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 定义或创建适配，Entity 与 group 不新增入口。修改前对照 `src/api/canvasConfig.ts` 和[模板核对依据](canvas-config.md#画布节点结构核对依据)，当前经本机开发入口请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得最新登录态响应；浏览器回归使用已有模板结构样例，不代表当前后端协议联调。

本次验证：类型检查与生产构建通过（保留既有超过 500 kB 分包提示）；独占 `127.0.0.1:8933/muse` 生产预览下，`CanvasPaneContextMenu.browser.test.ts` 与既有 `CanvasNodeContextMenu.browser.test.ts` 均通过，节点菜单组件 8 项测试通过，共 10 项。空白专项使用真实鼠标事件覆盖右键／双击菜单一致、右键拖动只平移、平移缩放后的四类精确落点、单选、只读及恢复编辑；原节点菜单专项覆盖复制／粘贴／副本／改名／删除／撤销及输入框原生右键。初次专项失败是测试混用 innerText 与 textContent 比较，修正后通过；自动保存回执及其回读快照也已在夹具中隔离。无页面运行异常或模拟接口格式／同步错误提示，已检查截图。测试夹具不代表真实保存或生成联调，新增 `*.test.ts` 继续受仓库现有 Git 忽略规则约束。

当前节点双击聚焦已删除：`Canvas.tsx` 不再注册 `onNodeDoubleClick`，不再筛选上下游节点或连线；`uiStore` 不再保存聚焦节点，聚焦面包屑与退出入口一并移除。Escape 继续由全局快捷键清除选区；聊天落图使用发送时冻结的本轮锚点，仅明确从节点加入会话的来源参与定位，旧选区不决定位置。此改动只涉及 React Flow 运行态、展示和交互，不变更模板、节点字段或卡片包。类型检查通过；定向 Vitest 2 个文件、33 项通过，生产构建通过（仍有超过 500 kB 的分包提示）。现有 `node-size-removal-smoke.mjs` 在等待第 6 个节点显示时超时，未到达富文本双击检查；该隔离浏览器检查本轮不计通过。当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 经本机开发入口返回 401，未取得登录态最新响应；字段依据沿用[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)。

历史双击入口验证（删除节点聚焦前）：`npm run typecheck` 与关闭内置 Mock 的 `npm run build` 退出 0，构建仍有超过 500 kB 的分包提示。独立 Edge 在生产预览和隔离模拟接口下派发双击事件，覆盖空白打开菜单、节点／工具栏／小地图／新增面板不触发；用临时 SVG 路径验证透明连线命中元素不被识别为空白，无页面异常。临时检查脚本位于 `artifacts/canvas-double-click/smoke.mjs`（忽略的本地产物）；未验收真实后端、物理鼠标连线命中或只读页面。

画布背景与[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)同步（2026-12-16）：底色为 `#F1F4F8`。`src/styles/tailwind.css` 定义 `--canvas-background` 并映射为 Tailwind 颜色，`Canvas.tsx` 的 ReactFlow 容器使用 `bg-canvas-background`，基础网格 `Background` 同时通过 `bgColor="var(--canvas-background)"` 显式设置实际可见底面，避免仅修改容器工具类时受到 React Flow 样式覆盖。`src/styles/styles.less` 仅在基础网格 SVG 的背景上叠加两层白色径向渐变：中心分别为 60% 25%／90% 75%，起始透明度为 0.6／0.4，分别在 50%／45% 处透明，与参考站当前 `.main` 的背景效果一致。该颜色与渐变仅用于画布底面，节点、悬浮工具栏和其他页面沿用各自背景；网格仍为原有 16px 间隔、1px 点和原颜色，鼠标聚光层不叠加这两层渐变，深色系统偏好下仍显示同一浅色背景。

背景验证（2026-12-16）：从参考站实际画布及祖先容器的计算样式读取底色和渐变；隔离浏览器加载本地 Tailwind／Less 并挂载空 React Flow 及两个实际 Background 组件，确认基础层为 rgb(241,244,248) 和上述两层渐变，聚光层透明且无背景图，网格间隔仍为 16px，普通页面 body 仍为白色。浅色与深色系统偏好结果一致，样式编译和 `git diff --check` 通过。本次仅修改 CSS／Less，不涉及节点结构或接口字段；未运行类型检查、业务单测、完整画布联调或生产构建。

节点拖拽时的边缘与中心校准线由 `components/CanvasAlignmentGuides.tsx` 绘制，横纵方向共用相同的虚线样式。配色、线宽、触发条件和坐标转换见[拖动校准线](#拖动校准线)。

顶部导航的点击范围仅覆盖左右两条操作栏。[FloatingNav](../../src/page/canvaspage/panels/FloatingNav.tsx) 的固定定位外层使用 `pointer-events-none`，两侧沿用 [ActionBar](../../src/components/ui/action-bar.tsx) 的 `pointer-events-auto`。在两栏之间点击时，浏览器直接命中下方节点或画布空白处。框选、平移和缩放沿用画布原有交互。

隔离 Edge 验证覆盖 320、390、1128、1440px 宽度下两栏间的空白画布。1128px 下还验证了点击选中下方图片节点、左键框选、中键平移、Ctrl 加滚轮缩放，以及 Entity 与创作档案开关。节点模板接口返回 HTTP 401，页面验证使用[仓库模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)和模拟接口。此次只调整鼠标命中范围，不涉及节点数据或保存协议。

画布顶部由 `FloatingNav.tsx` 渲染两条透明、无边框和投影的 `ActionBar`：左侧依次为 14px 首页图标、项目名称、Entity，右侧“创作档案”使用 14px 文件夹线性图标，复用 `ActionBarButton` 的 `outline` 变体：白底、浅色描边、无阴影，32px 高、8px 圆角、左右 12px 内边距、6px 图文间距，13px 常规字重和灰蓝色文字；悬停保持白底并加深描边和文字，展开反馈、提示与浮层开关行为保留。导航容器距窗口顶部 8px，左右边距在桌面为 16px、窄屏为 8px；左侧操作条左移 7px，抵消首页按钮内居中图标的水平留白，使图标可见左缘与“创作档案”的右侧外缘具有相同的窗口边距。首页、项目名称使用 `text-foreground` 前景色，Entity 和创作档案入口使用 `text-slate-600`；按钮保留中文无障碍名称、提示、焦点及原有点击逻辑；项目名称仍可内联编辑，360px 以下展示宽度收至 48px 并保留完整的无障碍名称，Entity 浮层从左侧导航下方展开，Skill 已移至聊天输入框底部工具栏并向上展开，创作档案从右侧按钮下方靠右展开。Skill 与 Entity 分别锚定自己的按钮，弹窗左边缘与按钮左边缘对齐，窗口过窄时由 Popover 调整到视口内；切换时仍互斥；项目改名、聊天 Skill 应用及 Entity 加入会话逻辑不变，分别见[聊天说明](chat.md#画布-skill-能力选择)与[Entity 主体](entity.md)。展开的 AI 对话抽屉顶部留出 48px 给左侧导航，不再贴住窗口顶边。底部主操作条由 `components/CanvasToolbar.tsx` 保留添加节点与上传素材，不显示自动保存状态；工具箱占位不显示。缩放、自适应与小地图操作位于 `components/CanvasViewportToolbar.tsx`，固定在画布右下角，操作条分两层、右对齐，层间距 8px：上层为独立的 32px 白底描边圆角小地图按钮，使用 14px 地图图标和轻阴影；下层依次为一键整理、自适应、只读小锁、缩小、百分比和放大，透明底、无外边框和投影，按钮点击区域为 28px，图标为 14px，整体使用 slate-400 灰蓝色，百分比使用半粗字重。继续使用共用按钮的提示、焦点、悬停与禁用状态；一键整理复用原整理能力及父级回调契约，只读小锁仅切换图标，具体行为见下文“画布只读小锁”。右侧间距与右上角“创作档案”一致，桌面 16px、640px 以下 8px；底部与顶部导航的上边距一致，至少 8px，并在安全区更大时避让；主操作条固定在左下角，左距 76px、底距至少 16px，左侧 Logo 为 40px，与操作条内 32px 高的“添加”按钮中心对齐；白色底板高 46px、圆角 14px，依次为上传图标、竖分隔线、紫色“＋添加”按钮。480px 以下 Logo 与主操作条一起上移至底距至少 96px，避免与右下角视图条重叠。新增面板从主操作条上方靠左展开，窄屏限制左侧位置以保留 16px 窗口边距。小地图向上靠右展开，距按钮 8px；弹层宽 168px，使用白底、浅色边框、12px 圆角和轻阴影，内边距 6px。顶部显示灰蓝色 `MINIMAP` 标题及“−”收起按钮，按钮通过 `onMapOpenChange(false)` 关闭弹层，保留焦点返回触发器的行为。地图区域为 154×96px、6px 圆角，浅紫色遮罩搭配粉色视口底面及粉色描边；节点颜色和点击／平移回调继续使用父级参数，缩略图样式不修改节点数据；其开关仍由父组件管理，添加节点时关闭小地图，两处操作条按 Escape 均关闭小地图及新增面板。缩放上下限、160ms 缩放动画、带 0.2 padding 的 200ms 自适应，底层整理能力仍保持原逻辑，回调按下文执行。主操作条高度测量继续供新增面板定位，视图条不参与该测量。共用组件说明见 [样式说明](../less-styles.md#共用操作条)。

聊天工具栏 Skill 入口由 `CanvasSkillMenu.tsx` 复用与会话其他按钮一致的 `AppButton variant="ghost" size="sm"`，默认透明背景和边框，28px 高，沿用共用字号、间距与交互反馈，详见 [Skill 工具栏入口](skills.md#画布聊天工具栏入口2026-12-14)。左上角 Entity 入口由 `CanvasEntityMenu.tsx` 复用 `AppButton` 的 `outline` 变体：白底、浅色描边、无阴影，32px 高、8px 圆角、左右 12px 内边距，文字为 13px 常规字重和灰蓝色。Entity 使用 14px 四宫格图标，图标与文字间距 6px。装饰图标设置 `aria-hidden`；Entity 悬停保持白底，描边加深为 slate-300、文字使用前景色。两处通过原生 `title` 分别提示“选择 Skill”“选择 Entity”，不叠加 Tooltip。首页和项目名悬停显示 gray-200 浅灰底；首页保留共用深色 Tooltip，提示“返回首页”，可编辑项目名原生提示“点击修改项目名称”；点击后原地切换为白底输入框，显式聚焦并全选名称，使用主题蓝紫色描边和浅色外环；编辑框桌面宽 180px、高 32px、圆角 8px，sm 以下宽 96px。焦点、展开／选中反馈及弹层定位保持不变。此次仅调整入口外观，不涉及节点数据或接口适配。

画布视角由 `Canvas.tsx` 的 React Flow 配置管理：普通滚轮通过 `panOnScroll` 平移，Ctrl＋滚轮由现有 `zoomOnPinch` 入口连续缩放并以鼠标位置为锚点，右下角按钮通过 `zoomIn/zoomOut({ duration: 160 })` 固定步进；三者共用 `minZoom=0.1`、`maxZoom=8` 和同一百分比显示。画布根节点的 Ctrl/Meta 滚轮监听只阻止浏览器页面缩放，不生成另一套视角变换；浮层及 `nowheel` 内容维持各自滚动规则。缩放和平移只修改浏览器视口，不进入节点或卡片包。隔离 Edge 的 `--wheel-zoom` 检查已确认画布空白及图片节点上的 Ctrl＋滚轮缩放、光标锚点和普通滚轮平移，因此本次未改画布业务实现。当前 `node-templates` 请求被本机代理 `127.0.0.1:9` 拒绝，未核对最新登录态节点模板；此项视角核查不涉及节点结构或保存字段。

[ChatDialogSurface](../../src/page/canvaspage/chat/ChatDialogSurface.tsx) 保留展开态的 20px 圆角与外侧投影，内容卡片继承圆角。拖宽热区在裁切层外，开关、定位与尺寸约束见[聊天说明](chat.md#输入与历史恢复的有效入口)。

早期颜色与抽屉外观复验记录中，`npm run typecheck`、`npm run build`、隔离生产预览 `scripts/canvas-toolbar-smoke.mjs` 均通过；浏览器计算样式确认创作档案为纯白背景、左上／右上／右下按钮文字颜色一致、展开抽屉顶部为 1px 边线且右上角为 20px。检查不涉及真实服务。

顶部导航拆分后的同一脚本实测 1440／768／390／320px 左右操作条分列、14px 图标、透明背景及浮层开关；在 1440px 展开 AI 对话后核对抽屉顶部位于导航下方。`npm run typecheck`、`npm run build` 和隔离浏览器脚本均退出 0，未验证真实服务。

操作条浏览器验证使用 `scripts/canvas-toolbar-smoke.mjs`：分别检查两组按钮、透明背景、14px 图标、缩放／自适应、小地图及新增面板联动，并在 768／390／320px 检查两条不重叠。脚本采用隔离接口，不验证真实后端。

本次角落间距调整后，`npm run build` 退出 0。独占生产预览的 `canvas-toolbar-smoke.mjs` 已通过 768／390px 的两组操作条边界与不重叠检查；完整脚本随后在 390px 创作档案列表的“加载更多不被悬浮操作条遮挡”断言处失败，因此不将整套浏览器检查记为通过。390px 画布截图已核对右上、右下控件的右侧边距与底部留白；未联调真实后端。

本次左上角视觉边距调整后，`npm run typecheck` 与 `npm run build` 均退出 0；生产预览脚本已通过桌面及 768／390px 的顶部导航分列和操作条边界检查，1440／390px 截图已核对首页图标可见左缘与“创作档案”右缘的窗口边距。完整脚本仍在 390px 创作档案“加载更多”遮挡断言处退出 1，未覆盖后续 320px 检查，也未联调真实后端。

本次拆分实测：`npm run typecheck`、`npm run build` 与上述生产预览浏览器脚本均退出 0，桌面及三种窄屏通过且无页面异常；深色系统偏好下仍使用浅色主题。构建保留既有大于 500 kB 的分包提示。360px 以下新增面板同步主操作条上移量，保持面板在按钮上方；局部定位显式覆盖 React Flow 未分层的默认定位规则。未验证真实后端或触发真实生成。

画布“创作档案”浮层由 `canvaspage/panels/CanvasArchivePanel.tsx` 装配，与“我的空间”共用 `page/components/assets/` 的筛选、列表和媒体样式；可见分类为全部、图片、视频、音频，文本分类仅隐藏，文本仍留在“全部”中。音频卡片使用原生播放控件，添加按钮沿用音频节点的 `audioUrl`、`audioTitle`、`audioResults` 字段；来源切换和卡片拖拽均已移除。字段与 Mock 音频样例见[资产说明](assets.md#服务端资产与画布资产)。

聊天工具栏 Skill 浮层桌面宽度最多 760px，Entity 与创作档案仍为 440px，三处均保留 24px 视口宽度安全边距、10px 圆角、描边和投影。Skill 的搜索分类、列表滚动、详情及底部操作由 `CanvasSkillMenu.tsx` 协调；Entity 保持固定高度，创作档案按内容自适应并设置安全滚动上限。外观来源见[样式说明](../less-styles.md#共用操作条)。

本次定位复验：`npm run typecheck`、`npm run build`、`CanvasSkillMenu.skills.test.tsx` 的 2 项测试和隔离浏览器操作条脚本均通过；桌面下两个弹窗与各自按钮左边缘的差值不超过 2px。390／320px 下两处弹窗均保持在视口内。测试使用本地夹具，不验证真实 Skill／Entity 服务。

Skill、Entity 的 Popover 分别以自身按钮为定位基准，`align="start"`，Skill 向上、Entity 向下，间距均为 8px；创作档案容器独立位于右侧 `top: 48px; right: 16px`（600px 以下 `right: 12px`）。按钮只管理各自的开关状态。Entity 在矮屏缩小中间可滚动区域，底部仍预留 24px；Skill 以定位器 `--available-height` 限制弹层高度并允许滚动；Skill 保留底部应用操作，Entity 保留顶部关闭入口、卡片管理菜单和底部取消／确认操作；创作档案维持内容自适应。

打开 Skill 或 Entity 会关闭创作档案；点击创作档案时显式关闭 Entity。Skill 与其他入口之间的切换由 Popover 外部点击关闭处理，Skill 的展开状态由 `AiChatDialog` 管理，Entity 仍由 `FloatingNav` 管理。关闭按钮、Escape 与已选内容的业务处理分别沿用原组件逻辑。

此前左上角导航调整验证（不代表后续右上角定位已完成浏览器验收）：`npm run typecheck`、关闭内置 Mock 的 `npm run build` 与 `git diff --check` 通过，构建仍有超过 500 kB 的分包提示。独立 Edge 在生产预览和隔离模拟接口下检查了 1440/768/390/320px 导航顺序、禁用占位、左侧定位、资产面板开关与边界、键盘焦点、Escape、固定浅色及首页跳转，无页面异常，并核对桌面与手机截图。临时检查脚本和截图位于忽略的 `artifacts/canvas-nav/`；本轮未执行全量单测，未验收真实后端、上传或生成服务。

已删除顶部文本／图片／视频显示筛选：包含类型归类、筛选状态、节点淡化与交互禁用、连线淡化、顶部 Portal 挂载槽和专用样式。对应节点的创建、编辑与执行保留；只读、参考选择及选中连线强调沿用原逻辑。`edgeRelationship.ts` 不再接受 `mutedByVisibility`。

底部“添加节点”按钮在 `CanvasToolbar.tsx` 中使用共用按钮的 `default` 变体，以主色背景及主色前景色显示；面板展开时也保持主色，悬停、焦点与只读禁用反馈复用现有按钮样式。点击开关添加面板及关闭小地图的行为不变。紧接其后、缩放分隔线之前增加工具箱图标按钮，复用 Tabler `IconTableOptions` 和共用 ActionBarButton 的默认图标尺寸与提示；当前为禁用占位，提示“工具箱（暂未开放）”，不绑定业务动作或新增面板状态。

`CanvasToolbar.tsx` 管理缩放、小地图和上传入口，整理回调来自 `Canvas.tsx`。可见的 `canvasActions[actionId=auto-layout]` 若为 `enabled: false`，按钮禁用；其余情况统一在浏览器执行 `autoLayoutAllDagVertical`，不调用配置中的 API executor。打组由普通多选按钮通过 `group_selection` 调用 `nodes/function/group-selection.ts`。整理后以 0.2 padding、200ms 动画自适应全部节点；位置及组尺寸变化进入画布撤销历史和自动保存。

### 组内节点排列

[组内排列计算](../../src/page/canvaspage/canvasGroupLayout.ts)只为当前组中参与排列的直属普通成员计算相对坐标与可见尺寸。普通框选建组默认保持原位。按 ID 建组且明确传入 `preserveLayout: false`、单组宫格和一键整理的组内步骤共用同一套宫格。原有组内操作入口和显示条件保持不变。

| 方式 | 成员顺序及换行规则 |
| --- | --- |
| 宫格 `grid` | 按原纵坐标、横坐标和 ID 排序，坐标差在 1 以内视为同一位置。列数取成员数平方根向上取整，例如 5 个成员排成 3 + 2。每列按最宽成员、每行按最高成员计算起点 |
| 单列 `column` | 沿用宫格的成员顺序，按每个成员自身的高度向下排列 |
| 流程 `flow` | 仅考虑参与排列的成员之间的连线。按横向顺序从各起点逐层展开，每个起点独立成列。重复边和自环不占位，汇合成员仅进入先到达的列，最后补排无起点的环。列内与单列共用纵向计算 |

[画布 Store](../../src/stores/canvasStore.ts) 的 `collectGroupMembers` 按组建立本次操作的直属成员索引。一键整理只建立一次索引，集中回写各组位置与组框，再执行顶层关联块布局。局部排列只移动指定成员，重复或不属于本组的 ID 不占格。有效成员不足两个时保留节点和撤销记录。组内间距沿用 [网格与续排配置](canvas-node-placement.md#批次与避让) 的 80 个画布单位。

`updateGroupFrame` 统一处理组框收紧、仅扩展和组原点移动时的坐标补偿。排列时复用实测尺寸，未选普通成员也参与包围。单独调用 `fitGroupToChildren` 可限定测量成员，组原点变化仍补偿所有直属成员。普通加载和拖动沿用各自的尺寸来源，加载时的组内水平去重叠仍按原行处理，不触发宫格重排。测量和索引仅用于本次运行态计算，成员协议尺寸、素材内容、连线及保存格式保持不变。

本轮核对依据为[节点结构说明](canvas-config.md#画布节点结构核对依据)、[配置类型](../../src/api/canvasConfig.ts)及[接口样例](../../src/page/canvaspage/fixtures/node-templates.http.json)。在线节点模板 GET 返回 HTTP 401，未能核对当前响应。已核对本地 text、image、video、audio、entity 任务模板与 group 的 `group_data`，并用[分组测试](../../src/stores/canvasStore.grouping.test.ts)覆盖混合宽高、局部排列、流程分支、组框补偿、撤销重做及保存边界。隔离业务请求的 Edge 对比中，建组原位、宫格、单列、流程、局部排列及一键整理的截图、节点位置与组框尺寸均与改动前一致。

**已知限制**　在单组连续执行两次宫格排列的样例中，组框横坐标从 100 变为 67，再变为 34。成员排版从 20 起算，组框为连接按钮预留的水平边距为 53，两者相差 33 个画布单位。改动前后均可复现，本轮保留原落点。分组测试 50 项通过。跨组连线的旧整理用例仍因缺少 `role` 和 `order` 在同步连线时失败，无法用该用例验证重复整理。

### 一键整理的关联块与换行

点击“整理画布”时，`canvasStore.ts` 先对每个多成员组执行现有宫格排列，组内横纵间距均为 80 画布单位，上下边距为 20，左右边距在 20 的基础上额外避让连接按钮热区，并按成员尺寸重算组外框。顶层普通节点保持独立节点，整个组作为一个顶层节点；跨组或组内外连线映射到各自顶层节点，同一组内部连线不作为顶层连线。按映射后的连线求无向连通块，没有连线的顶层节点也是单独的块。块内复用平衡 DAG 布局，所有连线类型都参与左右层级，将有入边且无出边的结果排在右侧、有出边且无入边的来源排在左侧；显式一键整理会重排原先带 `layoutLocked` 的节点，普通自动重排仍遵守锁定。布局只改变浏览器节点的位置和组外框，不改变节点 ID、归属、连线及内容协议。

2026-12-14 间距调整：组内排列的横纵间距 从 12 增至 80，让相邻卡片两侧伸出的连接按钮保留空隙；一键整理及共用该函数的组内宫格、纵向、流程排列统一使用此间距。该值现复用 `canvasPlacement.ts` 的 `CANVAS_GRID_GAP`，批量上传和档案／全局 Entity 添加也使用同一配置，具体范围见[批次与避让](canvas-node-placement.md#批次与避让)。组框继续按成员实测外框自适应。沿用 `src/api/canvasConfig.ts` 与现有节点样例核对，仅调整运行态位置和组框；本次模板 GET 仍返回 HTTP 401，未核对当前在线响应。分组测试 35 项及类型检查通过，四成员场景检查横纵间距、组框完整包围和保存边界；未进行本轮浏览器视觉验收。

所有宽高和间距均使用画布坐标，与屏幕宽度和当前缩放无关。普通节点读取已测量外框，未测量时沿用现有尺寸估计；组读取整理后的显式外框。块宽高取内部所有顶层节点的外接矩形。`canvasOrganizeLayout.ts` 根据**全部块**的外框面积和估算比例 1.2，按 `sqrt(面积总和 × 1.2)` 得到目标行宽，并限制在 1800～5200。块按组内整理后的顶层位置从上到下、从左到右摆放；同一行相邻块及相邻两行间距均固定为 220。当前行已有内容时，只有 `已占宽度 + 220 + 下一块宽度 <= 目标行宽` 才继续同行；否则换行。宽于目标行宽的单块完整独占一行，不拆开。整理起点保持组内整理后顶层节点外接区域的左上角。

2026-12-14 修复整理后组框未包住竖图：`autoFitSingleGroupNode` 与成员排列统一通过 `getNodeSize` 读取可见外框，优先使用 React Flow 的 `measured`，未测量时仍走已有尺寸读取与估算。此前组框调用忽略测量值的 `getNodeSizeForGroupLayout`，会在实际图片高于估算值时把组框算矮。一键整理、组内宫格／纵向／流程排列及显式收紧组框共用此次修复；组自身仍比较显式布局尺寸，避免使用尚未刷新的旧组测量值。成员的 `persistedSize`、素材结果尺寸和内容不变，保存只反映本次位置与组框变化。

本轮核对依据为 `src/api/canvasConfig.ts`、`src/page/canvaspage/fixtures/node-templates.http.json` 和[节点结构核对依据](canvas-config.md#画布节点结构核对依据)；本机当前模板 GET 返回 HTTP 401「Token 无效」，未核对在线响应。本次不改变 HTTP 节点字段、可空性或结果协议。`canvasStore.grouping.test.ts` 新增 5 个场景，使用既有图片／组结构及独立模拟的 React Flow 测量值复现：竖图要求组框至少高 880，修复前仅为 398；修复后检查完整包围、组框保存、成员协议尺寸与结果不变。分组与 `graphDocument.test.ts` 共 87 项通过，类型检查通过。额外运行旧 `canvasOrganizeLayout.test.ts` 时，4 项通过，跨组连线用例因夹具缺少当前必需的 `role/order` 而失败。浏览器工具因配置目录被占用无法连接，未完成登录态页面视觉验收。

本次仅调整布局运行态，未增改画布节点字段。结构核对沿用[空白模板字段说明](canvas-config.md#画布节点结构核对依据)和[三接口字段对照](canvas-image-node-interface-comparison.md)：text、image、video、audio、entity 都是 `nodeType: task`，按各自 `kind` 保留 `source/groupId/position/size/status/connections/inputs/content` 的原层级和类型，结果仍留在 `content`；组的 `groupData` 是组壳，`nodeType: group`，成员继续通过 `groupId` 归属。布局只读取 React Flow 的 `parentId`、画布位置和节点外框；已测量时使用运行态尺寸，未测量时 text 用受限文本尺寸、image/video 在空态／处理中按 460×360、完成态按已有资源比例估计、audio 用固定音频外框、entity 用既有默认外框，组用整理后的显式外框。布局不读取或合成节点状态、素材结果、连接内容及身份字段。尝试请求当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 时，命令行本机代理拒绝连接，Chrome 匿名请求返回 401「Token 无效」，未取得登录态节点数据；因此本次不声称已用在线模板验收。

本次定向验证：`npm run typecheck` 通过；`canvasOrganizeLayout.test.ts` 的 5 项测试与现有 `graphDocument.test.ts` 的 38 项测试通过，覆盖面积上下限、固定间隔、超宽块、跨组连线和重复整理；`npm run build` 通过，仍有现有的分包体积提示。生产预览可启动，但未登录访问会跳转到本地不存在的 `/user/login`；现有 `canvas-toolbar-smoke.mjs` 在到达整理按钮前，因脚本仍期待已删除的 Ctrl+S 本地快照而失败。因此本次没有完成登录态页面中的整理交互验收，也未核对真实后端模板响应。

`CanvasApp.tsx` 不在底部显示自动保存状态，失败仍通过错误提示通知；无画布级手动保存按钮、Ctrl+S 本地保存和刷新画布入口；文本编辑器工具栏提供正文保存按钮，编辑期间不写入图状态，失焦或显式提交时才保存。首次加载失败仍可重试加载；普通节点、连线、位置、大小、组和画布名称变化在 600ms 防抖后提交。空任务节点下方操作区的提示词、`@`、`/` Skill 与模型参数编辑保留为待保存草稿，不单独发保存请求；上游连线和素材节点等图结构编辑仍自动保存，业务显式保存会提交草稿。打开／关闭“新建节点”面板及平移／缩放视角不属于保存变更，画布查询响应的视口也不用于恢复页面视角，进入页面按节点自适应显示。保存订阅比较实际进入卡片包的字段；节点组件仅在旧运行态已启用且缺正文时回填 `systemPrompt`，未启用时不写回；这类展示数据及 React Flow 回填的 DOM 测量不触发保存。上传进度或失败占位不会触发保存，也不进入保存正文；其他编辑在上传期间仍可独立保存，完整上传结果替换占位后只走一次自动保存队列。四个画布接口不轮询，失败不按时间重试；下一次普通编辑或业务显式保存才重发。[卡片包保存协议](flows.md) 区分画布、组和成员的版本。

底部操作条限定可用宽度，窄屏按分组折行，并在 sm 以下隐藏分隔线以免形成孤立行。ResizeObserver 将实际操作条高度写入浏览器运行态 CSS 变量 `--canvas-action-bar-height`，卸载时清理；AddNodePanel 使用该高度及安全区保持在工具栏上方。小地图仍由 Popover 定位，不持久化面板开关或操作条高度。

本次操作条验证：`npm run typecheck` 退出 0；定向运行 `core-components.test.tsx` 与 `graphDocument.test.ts`，2 个文件共 12 项通过；设置 `VITE_USE_MOCK_DATA=false` 的 `npm run build` 退出 0，仍有超过 500 kB 的分包提示。`node scripts/canvas-toolbar-smoke.mjs` 在生产预览上通过，使用独立 Edge 与隔离模拟接口覆盖按钮顺序、共用外观／分隔线、禁用提示、焦点、缩放、自适应、小地图、添加面板、上传选择器、导航面板、保存失败重试、刷新确认及 1440/768/390px 布局，深色系统偏好下仍为浅色，无页面异常；已检查桌面与窄屏截图。未验收真实上传、后端保存、API 整理动作或生成服务。文档 UTF-8、链接与 `git diff --check` 通过。

底部工具栏不显示自动保存状态，也不提供手动保存和刷新画布。画布快照导出已删除，包括相机按钮、DOM/字体/样式捕获、节点下载元数据、进度弹窗、SSE 导出及 HTML 下载；不保留旧入口、兼容或兜底分支。`CanvasApp.tsx` 不再挂载快照组件，原 `src/page/canvaspage/snapshot/` 实现已删除。项目保存与卡片包版本见 [项目](projects.md) 和 [流程](flows.md)；资产浏览操作见 [资产](assets.md)，资产 ZIP 导出已移除。

[useCanvasAutoSave](../../src/page/canvaspage/useCanvasAutoSave.ts) 注册的 `silentSaveProject` 是画布与聊天共用的保存完成信号。并发调用返回同一轮排队保存的 Promise。请求读取当前项目和画布身份、画布名、节点及连线。返回时先核对目标身份，再检查期间的图数据变化，避免用旧快照清除 dirty。视口变化、临时占位、版本回写及 DOM 测量不触发保存。聊天媒体落图只有在该 Promise 完成且 dirty 已清除后才清理待补齐记录。该机制是浏览器保存时序；具体写入字段见[卡片包接口](flows.md#四个接口与数据边界)。

删除快照导出的当次验证：`npm run typecheck` 与关闭内置 Mock 的 `npm run build` 通过，构建仍提示分包超过 500 kB。独立 Edge 上下文在生产预览上使用隔离模拟接口，确认空画布无导出按钮或弹窗、保存与刷新正常渲染、深色系统偏好不改变默认样式、无页面异常；未验收真实后端保存。复用的默认样式检查曾在资产页旧选择器 `.asset-center-panel-grid` 等待超时，后续定向画布检查通过，不代表全站样式回归通过。

后续遗漏复查覆盖隐藏及被忽略的源码文件、公共资源、脚本、依赖清单与生产产物：快照导出入口、专用类型、选择器、请求地址、导出字段和字体依赖均无残留，原空 `snapshot/` 目录也已移除。搜索命中的 `flow_snapshot_stale` 是保存版本冲突保护，资源/任务/聊天的 `Snapshot` 是运行态数据，这些均不调用快照导出，不属于该功能的兼容或兜底逻辑。资产 ZIP 功能现已完全移除，范围见 [资产说明](assets.md#资产操作范围)。

画布、连线、任务节点及姿态/视角编辑器使用一套默认外观。画布网格直接读取固定色板，删除 `canvasTheme.ts` 配置构建器及未使用的返回字段；连线和节点直接使用固定色板的 `rgba` 工具与颜色，不保留主题存在性检查或备用主题色。编辑器没有颜色模式属性，媒体阴影命名为 `mediaCardShadow`。语义变量与样式入口见 [样式说明](../less-styles.md)。

SVG 固定业务颜色由 `src/lib/canvas-colors.ts` 的 `canvasColors / canvasRgba` 提供，画布、连线与任务节点直接导入；普通文字使用 shadcn 语义颜色。画布面板冒烟脚本不写入旧主题存储键。

文本节点不提供文字颜色或背景色设置。`TaskNode.tsx` 不读取或写入 `textColor / textBackgroundColor`，不保留色板、颜色默认值或透明度转换；节点正文外壳使用统一白色背景，`TextContent.tsx` 正文继承节点文字色，面板使用 `styles.less` 中已有的白色背景。旧颜色字段不参与渲染，不增加迁移、回退或字段清理分支。字体大小、字重及富文本编辑沿用现有实现；富文本补丁测试使用 `textFontSize` 验证非内容字段修改不会使文档失效。

文本节点的预览和编辑区都不显示已用 Skill 的标签或移除按钮，也不为标签预留间距。`TaskNode.tsx` 保留文本 `NodeShell` 的内边距、边框、圆角和裁切。`TextContent.tsx` 直接渲染正文预览或富文本编辑器，编辑时仍可用 `/` 选择 Skill。生成提示词区继续管理已选 Skill。`tc-task-node__text-preview` 负责正文展示和内部滚动。滚轮只在正文尚可继续滚动时阻止画布接管，到边界及 Ctrl/Meta 缩放时放行。

本次模板 GET 返回 HTTP 401，未取得当前响应。依据[模板说明](canvas-config.md#画布节点结构核对依据)、[配置类型](../../src/api/canvasConfig.ts)及[已有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对了 text 节点的类型、来源、分组、位置、尺寸、状态、连接、输入及所选文本结果。样例含旧的 `inputs.skills`，当前引用按类型使用 `inputs.skill_refs`。此次只调整展示，未改动节点结构、生成或保存逻辑。`TaskNode.mount.test.tsx` 使用无范围引用和 HTML 标题验证正文不显示 Skill 名称，标题与输入引用均保留。

文本编辑态由 `RichTextEditor.tsx` 的 `EditorContent` 使用 `h-full` 传递正文可用高度，`richText.less` 将 `.tiptap` 的最小高度设为 `100%`。短正文的可编辑区域填满工具栏下方空间；长正文在既有 `tc-task-node__text-preview` 容器内滚动，工具栏不随正文滚动，节点外框不被内容撑高。此次只调整既有编辑区域的高度关系，没有新增独立展示或交互职责，保留现有组件拆分。

2026-11-22 使用隔离 Edge 页面加载实际 RichTextEditor、Tiptap 和项目样式验证：460×360 外框下，短正文可编辑高度和可用高度均为 283px，无溢出；100 行正文 scrollHeight 为 3463px，scrollTop 可达到 200px，外框仍为 360px，无页面异常。验证只覆盖编辑器布局，不覆盖完整画布保存链路；当前模板 GET 返回 401，未取得登录态响应。本次未修改节点字段或数据适配，沿用已有 text 模板结构依据。

本次合并验证：`npm run typecheck`、`npm run build`、`node --check scripts/node-shell-smoke.mjs` 和定向 `git diff --check` 通过；排除 `.worktrees/` 副本后的富文本与 Skill 两个测试文件共 9 项通过。`node-shell-smoke.mjs` 已按文本节点 16px 的外壳内边距及无内层 Card 更新断言，但现有夹具在等待音频节点时超时；`canvas-toolbar-smoke.mjs` 在等待画布操作条时超时，两者均未执行到本次 DOM 断言，因此浏览器布局与交互尚未验收。生产构建仍提示部分分包超过 500 kB，真实模板接口与后端未验收。

本次颜色功能删除验证：`npm run typecheck` 通过；定向运行 `richTextDocument.test.tsx`、`actions.test.ts` 和 `graphDocument.test.ts`，共 25 项通过；`npm run build` 通过，仍有大于 500 kB 的分包提示。生产预览通过独立 Edge 上下文和隔离 Mock 图检查了文本工具栏、旧颜色字段不参与渲染、深色系统偏好下的固定浅色、富文本编辑与提交、重命名、节点缩放、Mock 保存及重载，无页面异常；未验收真实后端保存或全部节点类型。

画布提供节点编辑、分组、连线、视口和结果展示。界面使用 React Flow 的 `Node[]`、`Edge[]`；服务端持久化使用 `CanvasGraph`。`normalizeGraphFlowDto` 校验图格式，缓存图文档并投影成界面节点和边；保存使用反向转换。

任务节点 `kind` 包含 `text/image/video/audio/entity`，手动创建入口由 `node_types[].canvas_available` 决定，Entity 使用专用主体组件。`imageEdit` 与 `character` 不属于节点类型，创建、图读取和运行均不提供旧类型兼容。普通图片节点仍通过“图片编辑”按钮打开 PoseEditor，编辑生成的新节点仍为 `image`，图片编辑任务类型 `image_edit` 保留；视角和灯光编辑 Hook 不再接收已无用途的节点类型参数。画布 store 对当前任务节点统一保留正常选中行为，没有空的禁选类型分支。特性、端口和核心媒体类型通过 schema 解释。文本使用 Tiptap 文档，模型动态能力见 [节点能力专题](../node-capability-config.md)。

节点按钮由 [统一注册表和独立按钮文件](node-actions.md) 管理。普通节点和组节点读取 `/canvas/config` 的 action 列表与 `slots.toolbar`、`selection_slots`，组和多选仅在当前槽位无可用动作时回退到默认组合。暂不显示“更多”排序菜单。各 `handlerFile` 执行本地操作或调用 API。组节点只有一排工具栏，组选区动作继续通过画布运行态上下文执行。独立的画布级 `canvasActions` 协议保持原样。

图读取和导入共用 `CanvasGraph` 校验与 React Flow 投影；保存由运行态节点和边反向生成图文档。图片核心类型的旧结构化提示词在投影及保存边界转换为普通文本，规则见下文；其他业务类型沿用现有转换。Mock 种子图也直接转换，不预先过滤节点。

脚本节点的类型、schema、图标、创建排序、Mock 示例节点和连线及执行分支已删除，同时删除多选“拼接脚本”入口、动作分发、store 合集构建与专用字段写入。创建菜单顺序为图片、视频、文本、音频。旧脚本文档不再参与生产证据识别或聊天文本节点识别，不提供迁移、转换、过滤或专用兜底。


schema 查询对未注册或缺失的类型抛出错误，核心类型查询返回 `undefined`。任务节点创建、运行态加载、类型更新、图文档校验与 DAG 执行均核对当前注册类型；非法图在读取边界报错，不自动丢弃节点或转为其他类型。[节点能力回归测试](../../src/page/canvaspage/nodeCapabilities.test.ts)直接以 `imageEdit` 和 `character` 验证创建、加载及 Mock 执行均拒绝，聊天创建也不会因配置中写了 `image` 而回退。连接校验与聊天自动执行拒绝未识别的核心类型。画布 `@` 联想只使用当前图中图片或视频节点的主结果；旧项目资产列表、角色卡查询、替换、自动注图和角色锚点均不参与。文本结果数据仍供资产导入、聊天和生成结果共用。

脚本节点删除验证：`npm run typecheck` 退出 0；全部单测 7 个文件、38 项通过；关闭内置 Mock 的 production 构建退出 0，仍有超过 500 kB 的分包提示。独立 Edge 在生产预览与隔离模拟接口下验证 1440/390/320px 菜单只显示图片、视频、文本、音频，四类节点均可创建，选中节点后无“拼接脚本”，关闭、Esc、键盘焦点与固定浅色检查通过，无页面异常；已有 `canvas-toolbar-smoke.mjs` 回归通过。未验收真实后端、付费生成或连线创建菜单操作。旧图不会被迁移，未注册的任务节点导致加载报错。

未使用的 `inspector/forms.ts` 已删除，参数面板只编辑当前 inputs.prompt，不合并旧表单默认值或生成 script 字段。远程执行中的通用文本／聊天兜底链路也已移除，实际执行范围见 [执行说明](runner.md)。视频提示词由节点下方输入框编辑；原有根据上游文本自动生成当前视频提示词的专属按钮和调用链已删除。项目“文档脚本”分类仍用于浏览资料。

## 持久化格式

以下是完整的空 `CanvasGraph` 示例；连接保存在节点内，根级没有 `edges`。

```json
{
  "format": "canvas-graph",
  "graphId": "flow-demo",
  "revision": 0,
  "name": "示例画布",
  "maxGroupDepth": 1,
  "viewport": { "x": 0, "y": 0, "zoom": 1 },
  "creationOptions": [],
  "canvasActions": [],
  "nodes": []
}
```

| 字段 | 类型 / 条件 | 含义与约束 |
| --- | --- | --- |
| `format` | 必填固定值 `canvas-graph` | 项目图格式标识；与空白模板外壳区分 |
| `version` | 可选服务端原值，无前端默认值 | 浏览器图外壳兼容字段；卡片包节点版本在各节点 `version`，画布版本来自快照顶层 |
| `graphId`、`name` | 必填 `string` | 图标识和名称；保存优先沿用缓存图标识，否则用画布 ID 或生成 UUID |
| `revision` | 必填 `number` | 浏览器图外壳字段；资产服务画布元数据 CAS 使用快照顶层 `version` |
| `maxGroupDepth` | 必填固定值 `1` | 仅允许一层分组 |
| `viewport` | 浏览器图外壳使用 `{ x, y, zoom: number }` | 仅为现有 `CanvasGraph` 内部结构占位；画布接口返回值不用于页面显示，不进入 metadata 或卡片包写请求 |
| `sceneCreationProgress` | 可选 `unknown` | 旧浏览器图字段；当前四接口不保存此字段 |
| `creationOptions` | 必填数组 | 浏览器图外壳字段，不进入卡片包请求 |
| `canvasActions` | 必填 `GraphAction[]` | 浏览器图外壳字段，不进入卡片包请求 |
| `nodes` | 必填 `GraphNode[]` | 节点和节点内连接记录 |

## 节点与连接字段

| `GraphNode` 字段 | 类型 / 条件 | 含义 |
| --- | --- | --- |
| `id`、`kind`、`name` | 必填 `string` | 唯一节点标识、业务种类和显示名 |
| `nodeType` | 必填 `task / group / input / output` | 节点结构类型 |
| `groupId` | 普通节点必填 `string \| null`，组根不含 | 普通节点的内部图父组；成员指向组 UUID，组根使用自身 `id` 识别 |
| `position`、`size` | 必填对象 | 分别为 `{ x, y }` 与 `{ width, height }`，值为数字 |
| `status` | 必填对象 | `state` 为 `idle / queued / generating / success / failed / cancelled`；`progress`、`jobId`、`runId`、`error` 仅按来源原值保留，不补默认值。Canvas 单任务查询的 `error` 为 `null` 或 `{code:string,message:string,retryable:boolean,keys?:string[]\|null}`；原公共任务的错误字符串仍可回读 |
| `connections` | 必填对象 | `incoming`、`outgoing` 均为对端引用数组，无对应方向的连线时为空数组 |
| `inputs` | 必填 `Record<string, unknown>` | 业务输入；具体字段由节点种类、能力和协议决定 |
| `content` | 必填对象 | `selectedResultId: string \| null`、`results: Record<string, unknown>[]`；不再写入采纳结果 ID |
| `ports`、`ui` | 禁止 | 后端已删除这两个节点字段；前端从节点类型／连接规则生成句柄，从画布配置取得按钮 |

图文档的 `content.selectedResultId` 必填，可为结果 ID 或 `null`；无结果时投影为 `null`，有结果时按当前主索引选择并回退到有效候选。`content.results` 必填，类型为结果对象数组，无结果时投影为空数组；每项由对应媒体结果携带 `id` 和 `mediaType`，媒体类型为 `text / image / video / audio`。这是接口／持久化图字段；浏览器内的资源上传句柄另见 [资源与上传](../engineering/resources.md)，不写入 `content`。当前结构不定义采纳状态字段，示例见 [图文档](../canvas-graph-v1.schema.jsonc)。

节点 A 连到 B 时，A 保存 `outgoing: [{"id":"B","role":"","order":null}]`，B 保存 `incoming: [{"id":"A","role":"","order":null}]`。每项只允许这三个键。对端 ID 必须非空，两端的角色和顺序相同。普通素材与 Entity 均使用画布节点 ID，媒体结果和主体视图保留各自字段。边 ID、端口和走线样式用于浏览器交互。[两端连接字段](canvas-config.md#两端-connections-同步)

文本节点正文展示使用接口字段 `content.results[].text`，只取 `content.selectedResultId` 指向的文本结果，例如 `{"content":{"selectedResultId":"text-result","results":[{"id":"text-result","mediaType":"text","text":"<h2>标题</h2><p>正文</p>"}]}}`（仅展示相关字段，不是完整节点）。无结果时不以 `inputs.prompt` 补正文。Tiptap `JSONContent` 是预览和编辑时由当前结果 `text` 建立的浏览器临时文档，不属于接口、原图缓存或节点持久化字段；生成结果自带的 HTML 格式仍保存在 `text` 字符串中。

## 校验、兼容与维护

图结构校验检查节点类型与 ID、父组关系、Entity 内容、连线字段和两端引用。读到旧完整边、缺失对端、单边关系、自连、重复节点对或环时，拒绝加载并保留原快照。操作按钮来自画布配置。图状态投影为运行态时，`generating/failed/cancelled` 分别映射为 `running/error/canceled`。

- [类型、转换和校验](../../src/page/canvaspage/graphDocument.ts)、[图缓存与 DTO 归一化](../../src/lib/flows/flowGraphAdapter.ts)、[图格式 JSONC 示例](../canvas-graph-v1.schema.jsonc)（不是 JSON Schema 校验文件）。
- [节点 schema](../../src/page/canvaspage/nodes/taskNodeSchema.ts)、[画布状态](../../src/stores/canvasStore.ts)、[持久化清理](../../src/page/canvaspage/utils/persistenceSanitizer.ts)、[富文本转换](../../src/page/canvaspage/nodes/taskNode/richTextDocument.tsx)。
- 修改时验证图往返转换、连接两端一致性、分组坐标、结果选择、文本导入与保存清理；图结构和字段变化必须同步更新本文、JSONC 示例及受影响的 [流程](flows.md)、[执行](runner.md)、[聊天](chat.md) 说明。
- 当前图文档示例通过实际校验函数；小地图入场动画会影响即时位置断言，稳定后位置及其余工具栏流程已在临时检查中通过。原始冒烟与分包修复前的生产初始化失败见 [初次复查](../../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)。自动分包后生产画布入口与相关交互的实测范围见 [修复验证](../../.cursor/docs/project-audit.md#2026-10-09-生产分包修复验证)，不能由图校验通过推断所有画布功能可用。

## 画布外观维护

上传入口保持透明背景，悬停也不出现底色；保留提示、键盘焦点和 32px 点击热区。`CanvasToolbar.tsx` 对上传按钮使用 -9px 右外边距，抵消 14px 图标在 32px 热区内的右侧留白，使图标可见区域到竖线、竖线到紫色添加按钮的间距均为 12px（共用操作条 gap 8px 加分隔线单侧外边距 4px）。仅调整现有按钮样式，无新增组件职责；不改变上传和添加逻辑。2026-11-27 已核对共用按钮／分隔线样式并通过 `git diff --check`，未进行浏览器视觉验收。

底部上传／添加操作条保持原定位：收起时 40px Logo 在 48px 宽入口内居中，右缘为 63px、操作条左距为 76px，可见间距为 13px；展开时操作条相对右侧画布左距为 10px，不再额外保留 Logo 占位。`canvasToolbar.less` 通过 `--canvas-toolbar-left` 同步操作条与新增菜单的水平定位，操作条位置变化沿用 220ms 过渡，减少动态效果偏好下取消过渡。

AI 对话现改为距左侧及底部 16px、距顶部 48px 的无描边悬浮面板，采用 20px 圆角和柔和投影，详见[聊天面板外观](chat.md#抽屉覆盖画布与操作区让位)。`reservedWidthForExpanded` 在实际面板宽度上加 16px 左侧留白，因此上传／添加操作条继续与面板右缘保持 10px 间距，空状态与新增菜单也同步避让。`canvasScreenRect` 的现有 24px 贴边识别范围覆盖该 16px 留白，仍按面板实际右缘扣除遮挡，不改画布坐标或节点协议。

顶部悬浮导航及主容器 `.app-shell-main-box` 保持透明，主容器不再设置聊天宽度的 `padding-left`：真实画布铺满页面，聊天抽屉覆盖其上，顶部 48px 导航下方可直接看到画布网格和经过该区域的节点，而非页面白底。`canvasToolbar.less` 单独按 `--tc-ai-chat-reserved-width` 偏移上传／添加操作条与 `.canvas-empty-state`，新增菜单沿用既有偏移；拖宽时关闭这两处布局过渡，减少动态效果时也关闭。新建节点位置继续使用现有 `canvasScreenRect` 扣除贴边抽屉，不改节点坐标或协议。只调整现有布局职责，无需新增组件。

2026-11-27 验证：两份受影响 Less 编译、`git diff --check` 通过。独立 Edge 加载真实 Less 的布局夹具，在 1280px 视口、480px／800px 聊天宽度下确认画布左缘为 0、宽度为 1280，导航下方命中画布，操作条位于抽屉右侧 10px，空状态从抽屉右缘开始。首次读取发生在过渡结束前，改为等待布局稳定后通过；此检查未挂载完整应用、真实 React Flow 节点或连接后端，不等同完整页面验收。

节点外壳、顶部工具条、底部面板及两个懒加载编辑器 Host 已使用 React 19 的 `ref` prop；编辑器 Host 仍通过 `useImperativeHandle` 暴露打开方法。节点动作中的可写引用类型改用 `React.RefObject<T>`，创建、编辑和保存时序不变。摄像机与灯光的单滑块显式传入单项 `defaultValue`，并按官方 Slider 的单值或数组回调读取数值。

新建节点面板、空白画布及连线创建菜单共用 `panels/NodeCreationMenu.tsx`，继续使用现有 `PanelCard` 和 shadcn `Button`。2026-12-18 按[参考页面](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)的 `.canvas-add-*` 样式同步外观：白底、13px 圆角、7px 内边距，按用户要求取消外框及 ring，投影为 `0 1px 2px rgba(30,40,60,.06), 0 10px 28px rgba(30,40,60,.12)`。外壳样式由 `NODE_CREATION_PANEL_CLASS_NAME` 共享，保留现有 248px 宽度、视口约束及定位计算。

标题／分区说明使用 10.5px、`#989CAB`；选项名称为 13px／600／`#1A1D23`，描述为 11.5px／400／`#9AA3B2`，名称与描述行高均为 1.4。选项内边距 9px、图文间距 10px、圆角 9px，图标容器 30px、图标 15px，默认底色 `#F7F9FC`、图标色 `#4A5160`。悬停及键盘聚焦使用 `#F6F5FC` 背景，图标变为 `#7B5BFF`、图标容器变为 `#EFE9FF`。保留键盘焦点提示，描述为空不补文案，不新增接口未配置的音频等选项。菜单普通外观使用组件内 Tailwind；选项仍取消按压位移，短视口仍支持内部滚动。节点顺序、创建、连线及落点逻辑保持原样；`components/CanvasInsertMenu.tsx` 复用 `NodeCreationMenu` 和共享外壳样式。

底部“添加”、双击或右键画布空白处、从输入或输出端拖线、选区批量连线共用 [NodeCreationMenu](../../src/page/canvaspage/panels/NodeCreationMenu.tsx)，标题栏均不显示关闭按钮。各入口自行处理收起操作。

- [底部添加面板](../../src/page/canvaspage/panels/AddNodePanel.tsx) 可再次点击“添加”或在操作条上按 Escape 收起。
- [空白处与单条连线菜单](../../src/page/canvaspage/components/CanvasInsertMenu.tsx) 可点击菜单外部收起。连线时保留来源或目标标题和“新建节点”提示。
- [批量连线菜单](../../src/page/canvaspage/components/CanvasSelectionConnectHandle.tsx) 可点击菜单外部收起，也可按 Escape 取消并保留选区。

`Canvas.insert.test.tsx` 在 jsdom 中检查上述入口均无关闭按钮，并覆盖外部点击、批量连线按 Escape 取消后再次创建及底部面板选择后收起。与 `canvasBatchConnections.test.ts` 合计 41 项通过。生产预览使用隔离数据，Edge 通过空白处双击与右键菜单检查和以视频为目标的[精确落线浏览器检查](../engineering/development.md#精确落线浏览器检查)。此次仅调整菜单展示，模板 GET 返回 HTTP 401，未核对实时响应。已对照 `fixtures/node-templates.http.json` 和 `src/api/canvasConfig.ts`，未变更节点数据或创建流程。

本轮添加／右键菜单验证：`Canvas.insert.test.tsx` 与 `CanvasNodeContextMenu.test.tsx` 共 33 项通过，TypeScript 和差异空白检查通过。独立 Edge 挂载真实菜单组件，检查无外框、投影、字号、间距、图标、悬停、禁用粘贴、键盘选择、复制派发、关闭按钮与 Escape；最终截图位于 `artifacts/canvas-menu-style/menus.png`。应用更新后首次复核等待全部资源加载超时，改为等待 DOM 与组件就绪后通过。浏览器使用隔离数据和回调，不等同真实后端或完整画布验收。本次模板 GET 返回 HTTP 401，未取得当前响应；依据已有 `fixtures/node-templates.http.json` 与 `src/api/canvasConfig.ts` 核对边界，本次没有修改任何节点字段、适配或持久化结构。

本次只调整菜单选项按压样式，不改节点模板字段或创建适配。以现有 `node-templates` 样例和 `src/api/canvasConfig.ts` 核对数据边界；当前接口匿名 GET 因本机代理拒绝连接，未取得登录态响应，不能据此确认在线模板。隔离浏览器在 630×456 视口使用画布配置夹具按住最后一项，滚动容器按压前后均为 `clientHeight=241`、`scrollHeight=241`，未出现瞬时溢出；该检查不覆盖真实后端。

聊天抽屉从左侧展开时，画布主容器通过 `padding-left: var(--tc-ai-chat-reserved-width)` 让出面板宽度，将画布内容及内部底部操作条向右推开，收起后恢复。展开／收起使用 220ms 过渡，拖动调宽时取消过渡以实时跟随，减少动态效果偏好下不播放布局过渡。React Flow 容器宽度随可用空间调整，不修改节点坐标或持久化内容；顶部导航保持原位。Portal 中的新增菜单同步计算抽屉偏移，并继续受窗口右侧安全边距限制。画布文本节点使用现有富文本实现，当前没有 `MarkdownContent variant="canvas"` 调用，已删除对应的全局 Markdown 专用规则。默认画布滚动、工具栏和抽屉调宽需一起验证。

全屏画布页通过 `.app-shell-main-box` 定位，将 html/body 的 `scrollbar-gutter` 设为 auto，避免稳定滚动条槽位在右侧留下空白，保证画布铺满可用宽度，展开的聊天面板贴合页面左边缘；工作区列表页继续使用原有 stable 槽位。聊天边界与交互见 [聊天说明](chat.md#样式维护边界)。

控件、小地图、句柄与面板的最终语义外观由 `tailwind.css` 维护，基础尺寸、连线交互和拖拽期间关闭模糊的规则保留。已删除无当前入口的旧空画布引导和旧节点 capability 操作区规则；节点按钮继续使用 [节点按钮实现](node-actions.md)。资产浮层复用 [资产卡片样式](assets.md#卡片共用样式)，资产、历史、记忆浮层仍使用已有 `PanelCard` 外壳及容器局部布局。

新建节点底部面板的层级为 `z-30`，与右上角导航保持各自的浮层位置，避免窄屏中工具栏遮挡面板标题或选项。验证重点为面板开关、窄屏边界、小地图、聊天浮层覆盖、拖拽和缩放，以及节点选中与焦点；富文本编辑器生成的 `selectedCell` 样式保留。

新建节点样式调整验证：`npm run typecheck` 退出 0；关闭内置 Mock 的 `npm run build` 退出 0，仍提示分包超过 500 kB。独立生产预览与 Edge 上下文使用隔离模拟接口，检查了 1440/390/320px 视口、面板与工具栏边界、44px 选项行高、图标收纳、真实 Tab 切换后的焦点、关闭按钮、Esc、文本节点创建及深色系统偏好下保持浅色，无页面异常；桌面与 320px 截图已核对。未验收真实后端、其他节点创建或连线菜单操作。

右上角按钮条外观来自 ActionBar；`canvasPanels.less` 仅为资产浮层维护右侧定位和视口宽度，不覆盖导航按钮外观。聊天面板宽度仍由运行态变量控制，画布不为其预留左侧空间；合成属性和底部窄屏折行继续保留。清除图片编辑尺寸小预览移除后的性能选择器分支，其他移动/拖拽期间的效果关闭规则保留。


## 样式清理与复用

画布面板、参数表单、模板/提示词弹窗和节点操作统一使用 shadcn 基础组件。PanelCard 复用 Card 默认外壳，InlinePanel 使用 muted 表面；工具栏普通控件不再使用旧兼容外观。布局工具类优先，base.less / styles.less 与 canvasPanels.less 仅保留几何、运行态、响应式与性能规则。

SVG 连线、网格与端口直接读取 src/lib/canvas-colors.ts 的 canvasColors / canvasRgba；业务类型颜色不扩展为控件主题。画布快捷键通过 data-slot=dialog-content / alert-dialog-content 判断弹窗上下文，弹窗 Portal 默认层级 50，内部菜单为局部 60。

姿态、视角、音视频与富文本编辑器保留真实计算样式、裁剪、拖拽和懒加载。Checkbox/Switch 直接布尔回调，Slider 采用数组，选择控件使用 onValueChange。底部隐藏的保存入口与节点创建复用共用操作条；验证包括节点创建、浮层切换、输入焦点、快捷键隔离及窄屏布局。


## 全局样式维护

连接类型高亮统一使用 `react-flow__handle`：TaskNodeHandles 的 Handle 由第三方自动提供该类，不重复维护 `tc-handle` 的相同高亮。无类型限制的 any 提示、磁吸轮廓和连线热区继续保留。生成遮罩移除无引用的四个变量；上游参考卡片和图片使用现有工具类的背景、边框与文字，卡片拖拽的抓取光标、缩放和过渡样式已删除。

任务节点左右连线点在 `TaskNodeHandles.tsx` 中使用 22px Tabler `IconCirclePlus`，26px 手柄承载图标；`styles.less` 隐藏原中心圆点和额外伪元素热区，固定加号在悬浮与连线状态的中心位置，起线入口限于加号本身。手柄内联清除 React Flow 默认黑色背景。上下端口保持原显示，连接手柄的 ID、类型和坐标不变。`useCanvasConnections.tsx` 按[拖线精确命中](#拖线精确命中)统一检查加号与卡片本体，已取消靠近端口的磁吸和最近卡片兜底；整卡命中沿用类型兼容、重复边和环路校验。曲线和折线的悬浮断开按钮均使用 Tabler `IconScissors`，仍执行原有删边动作。

taskNode 与 groupNode 的第三方节点外壳重置共用同一声明，分组尺寸调整柄及专用边框样式已删除；连接热区、状态高亮及拖拽性能规则继续保留。`ControlChips` 已直接使用 DropdownMenu 与 Button，不再保留旧菜单容器选择器。媒体工具条的执行／停止按钮使用既有 `size="icon"` 的默认尺寸和圆角，保留窄屏满宽布局。统一维护入口见 [样式说明](../less-styles.md#全局样式精简)。

## 导入维护

Canvas 移除未使用的 canvasRgba、cn 与项目服务绑定；store 移除 estimateTextNodeSize、MEDIA_BASE_W、normalizeWorkflowEdgeMeta 的未引用导入；TaskNode 移除未使用的图标、任务服务、能力校验和常量绑定。该导入整理未改变节点/连线/表单正文；文本尺寸估算模块及导出现已随节点尺寸调整功能删除。 JSX 使用项目 react-jsx 配置；导入的引用分析及验证边界见 [开发与维护](../engineering/development.md#未使用导入维护)。

## 本地共享源码

画布布局、语义绑定、生产元数据、结构化图片提示词与视角控制的共享底层已迁入 `src/shared/aideaon/`，通过 `@aideaon/*` 引用；现有画布业务适配层保留。实现及验证覆盖见 [工程说明](../engineering/development.md#aideaon-共享源码)。本次调整模块来源与名称，沿用现有数据字段和接口请求格式。

## 拖放入口

画布读取 `application/aideaon-image-url` 与 `application/aideaon-frame-sample` 接收图片、视频帧；模板和流程入口分别读取 `application/aideaon-template`、`application/aideaon-flow`。图片载荷与来源字段以 [资产拖拽说明](assets.md#媒体拖拽数据) 为准，读取工具为 `dnd/setAideaonImageDragData.ts`。Alt 快捷连线仅在 `useCanvasConnections.tsx` 的 `pendingSource` 中记录来源节点 ID，不写入持久化图。


## 节点尺寸与文本拖拽

当前尺寸见[图片和视频等面积展示](#图片和视频等面积展示)，下方 2026-12-11 等宽规则和对应验证记录仅作历史参考。

2026-12-11 等宽调整：图片、视频有素材时从 320 宽改为复用空节点的 460 宽，实际正文继续等比自适应高度。只修改 `nodeSizes.ts` 的媒体展示档位及中文说明；文本手动尺寸、音频档位、Entity、素材像素尺寸与原始持久化 `size` 保持原规则，没有修改 TSX 或新增界面职责。

本轮验证：`nodeSizes.test.ts`、`graphDocument.test.ts`、`import/canvasMediaImport.test.ts`、`import/canvasResourceNodes.test.ts` 共 88 项通过，覆盖阶段切换、缺失尺寸、上传替换、撤销重做、保存回读及音频／文本既有规则；尺寸与上传测试按既有规则保留为 Git 忽略的本地文件。类型检查通过。独立无头 Edge 加载已有真实画布夹具，在深色系统偏好下检查图片和视频各自的 720×1280、1280×720、1024×1024 素材，六种场景外框均为 460，正文宽 450 且高度符合比例；保留结果的处理中外框仍为 460×360，无页面异常。浏览器请求已隔离，未运行生产构建或完整操作条冒烟脚本；后者的阶段宽度断言已同步，验证入口见[阶段尺寸验证](../engineering/development.md#图片视频阶段尺寸验证2026-11-27)。

结构核对沿用 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)及既有节点样例：图片／视频的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 层级、类型、可空值和结果结构均未修改；展示宽度不写入素材结果或协议 `size`。本轮 GET 模板接口因本机代理连接失败返回 HTTP 000，未核对当前响应。

文本节点恢复右下角 `NodeResizeControl`：仅单选、非只读且未编辑正文时显示，命中区域为 24×24。拖动实时改变外框宽高，字号不变，正文自动换行，超高内容内部滚动。默认 460×360，最小 280×180，最大沿用原有 1240×680，单位均为画布单位；不锁定比例。`nodeSizes.ts` 的 `TEXT_NODE_LIMITS / getTextNodeSize` 统一约束渲染、投影和实际调整后的保存；缺失、非有限值或非正数按单个维度回退默认值，其他越界值截断至上下限。未调整的旧节点仍按当前限制展示，但不会仅因投影时的截断改写原始 `size`。未恢复字符尺寸估算、内容自动撑高或旧手动尺寸标记。

图片、视频、分组及输入／输出仍没有调整柄。分组按子节点实际边界自动包围，文本拖拽也触发边界更新。输入／输出按端口数量显示。

空态或首次生成使用 460×360 外框，含 28 高的标题行，空态内容保留原有内间距。已显示的媒体再次生成或失败时保留实测外框，协议尺寸不用于冻结展示。

文件上传占位按照[上传占位预布局](canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)计算，成功后丢弃临时宽高并原位替换为服务端节点。

完成后根据当前结果计算画面宽高，封面按固有比例自然排版。结果宽高为 0、null、缺省或缩略图尚未加载均不代表仍在生成。图片候选外置，视频多结果提示和抽帧列表在主画面外排版。

`getNodeRenderMetrics` 通过 `mediaProcessing` 区分组件处理阶段与图投影。`fixedMediaSize` 控制固定占位，`flushMedia` 控制贴边，均为计算所得的运行态布尔值，不写入协议。图片／视频仍由内部容器与 ResizeObserver 决定实际尺寸。

`estimateNodeRenderSize`、上传占位及资源转换落图使用上述规则，转换投影保留原始 size，展示不被接口外框锁定。文本手动大小仍使用既有上下限；音频有播放地址时 460×220、空态 460×360，small 类型 320×180、其他非媒体 420×240，Entity 保持自动高度。分组、连线和整理画布继续使用实际测量及现有估算入口，不把 DOM 变化写入已有节点协议尺寸。

图协议 `GraphNode.size: { width: number; height: number }` 是画布单位的持久化布局字段，不能作为媒体像素尺寸显示。已有节点只在用户手动调整大小时更新 `size`；图片、视频内容加载、候选切换、DOM 测量或移动位置均保留原尺寸。`getNodeSize` 仍服务于展示和布局，不再是已有节点的保存尺寸来源。图片和视频重载继续自然撑开，不把保存高度写成固定 CSS；文本手动调整受现有上下限约束；音频按有播放地址 460×220、空态 460×360 展示。分组与输入／输出同样不把测量值写回协议。旧 `inputs.nodeWidth / nodeHeight`、`textManualSized / mediaAutoSized / manualSize` 不参与尺寸判断，旧 inputs 继续按原协议透传。

浏览器运行态的 `data.persistedSize` 在投影时复制原始 `GraphNode.size`，仅手动 `dimensions` 事件（`resizing: true`，或已有缩放过程的结束事件）更新。普通 ResizeObserver 回调只更新 `measured` 等展示字段，不更新该值，也不触发组的自动包围布局。用户拖动或缩放仍可调整组展示布局。`persistedSize` 随撤销／重做快照恢复；序列化不以保存后推进的缓存尺寸覆盖撤销意图。没有协议尺寸的新建本地组等仅首次采用创建时布局，忽略 DOM 测量和 React Flow 的 `width/height`。`CanvasApp` 订阅该尺寸意图以安排防抖，但最终请求仍须通过卡片包内容比较。持久化只输出既有 `GraphNode.size`，不新增接口或 inputs 字段；本次未增加图片／视频的缩放控件，现有文本鼠标、方向键入口继续保留。

| 尺寸字段／边界 | 类型与约束 | 来源及用途 |
| --- | --- | --- |
| `GraphNode.size` / 接口与持久化 | 必填 `{width:number,height:number}`，沿用节点协议；空白模板的可空占位在创建适配阶段处理 | 原始节点尺寸或用户手动调整值，不从 DOM 补齐 |
| `data.persistedSize` / 浏览器运行态 | 可选同形对象；投影时有原始尺寸，手动事件只接受有限正数，无独立默认值 | 记录待保存尺寸与撤销意图，未直接发给接口 |
| `measured`、`width/height`、`style.width/height` / 浏览器展示 | React Flow 与组件的运行态字段 | 测量、按阶段变化的媒体外框、布局；不据其与协议尺寸不同而自动改写已有节点 |

调整柄可通过 Tab 聚焦，以左／右方向键增减宽度、上／下方向键增减高度，每次 16 单位并受相同上下限约束；按键不会传播为画布移动操作。鼠标拖拽沿用画布当前的网格吸附与缩放换算。

恢复后实测：`npm run typecheck` 退出 0；图文档与富文本 2 个测试文件共 20 项通过，涵盖文本拖拽历史、撤销重做及保存重载；`VITE_USE_MOCK_DATA=false` 的 `npm run build` 退出 0，仍有大于 500 kB 分包提示。更新后的 `node scripts/node-size-removal-smoke.mjs` 在独立 Edge 和生产预览通过，覆盖拖拽放大、最小尺寸、缩放后拖拽、方向键调整、编辑时隐藏、模拟保存重载，以及既有媒体和分组回归；无页面异常。已检查生成截图；脚本语法与 `git diff --check` 通过。未验收真实后端保存和生成接口。


### 节点名称、媒体尺寸与操作位置

视频节点顶部工具栏提供“编辑视频”和“延长视频”按钮，普通工具栏直接提供，节点需在 `ui.action` 中提供对应 ID。当前两项操作仅显示对应的“功能待接入”提示，不修改素材；无视频时也可查看提示，只读模式禁用。动作实现与 schema 配置规则见 [节点按钮](node-actions.md#已有按钮与实现范围)。

任务节点顶部工具栏已移除重命名按钮及独立弹窗、弹窗状态和专用宿主回调，涵盖默认操作、能力配置和 schema 顶部菜单；名称双击或聚焦后按 Enter 可进入内联编辑，F2 不再触发。任务节点与组节点的名称展示和输入框由 [EditableNodeName.tsx](../../src/page/canvaspage/nodes/EditableNodeName.tsx) 共用，展示态不带名称边框或编辑图标，编辑输入框通过 `rounded-[4px]` 固定圆角为 4px，共用 Input 和其他编辑框沿用原样式。动作入口和分组边界见 [节点按钮](node-actions.md)。

4px 圆角已在独立 Edge 中读取实际计算样式核对，标题组件夹具及隔离模拟接口的完整画布均通过；同时复查全宽输入、提交／取消、尺寸隐藏与恢复和长名称省略。类型检查及节点动作／Mock 数据 17 项定向测试通过；本次未重新构建或验证真实后端保存，工具栏检查范围见 [节点按钮](node-actions.md)。

`TaskNodeHeader.tsx` 的标题行限定在节点当前宽度内；展示态名称占用扣除尺寸与状态提示后的剩余宽度，单行超出显示省略号，悬停通过 `title` 查看全文。共用名称组件直接使用共用 `Input`，避免 `InputField` 包装层限制伸展；标题行两态均不加水平内边距，展示文字及输入框统一设置 4px 左内边距。编辑时暂时隐藏媒体尺寸、新建和 AI 生成中提示，使输入框铺满节点当前宽度，随节点宽度自适应。Enter 或失焦提交，Escape 取消，退出编辑后恢复尺寸及状态提示；名称保存及只读约束沿用宿主处理。

标题编辑布局验证：`npm run typecheck` 退出 0；独立 Edge 加载实际标题组件和项目样式，在隔离夹具中验证 240/460px 宽度、编辑中调整节点宽度、长名称省略与全文提示、双击编辑、Enter 提交、Escape 取消、失焦提交、编辑时尺寸及状态隐藏／退出恢复，以及 375px 视口，无页面异常。临时夹具、检查脚本和截图位于忽略的 `artifacts/node-header/`；本次未重新构建，未验收完整画布的保存重载或真实后端。

`TaskNodeHeader.tsx` 已删除旧副标题和未展示的元信息分支，统一为所有任务节点提供左上角单行名称，过长省略并通过 title 查看全文，双击或聚焦名称后按 Enter 可重命名，只读时不允许修改；保留新建与 AI 生成中提示；输入／输出节点继续只显示其实际名称，分组保留左上方组名。图片和视频标题行右侧只显示当前结果的 `宽 × 高`，名称和尺寸不覆盖媒体。图片底部不再重复显示节点名称或比例标签；图片候选展开按钮仍位于媒体内容内部右上角。单个视频结果不显示“共 1 个”，不再在视频底部重复显示文件名。

`TextContent.tsx`、`ImageContent.tsx`、`VideoContent.tsx` 和 `AudioContent.tsx` 的无内容状态共用 `EmptyNodeContent.tsx`：显示各类型图标与“试试：”提示，不显示此前的拖拽、等待生成或创作说明。文本默认图标使用 Tabler `IconAlignLeft` 的三条左对齐横线，替代字母 A；沿用共用空态的大小、颜色及有无 Try 时的定位。接口 `slots.try` 命中的动作由 `CanvasTryActions.tsx` 放在提示下方的节点内部，一行一个；没有槽位动作时不显示按钮，动作较多时在该区域纵向滚动。文本只在非编辑态、文档仅含空段落时显示占位；格式错误仍显示错误信息，含内容的文档仍正常预览。这个占位只属于浏览器界面，不写入图文档。

2026-11-25 空态图标调整：文本替换为横线图标；文本、图片、视频和音频的共用图标统一放大约三分之一。无 Try 时从 36px 调至 48px（`size-12`），有 Try 时从 24px 调至 32px（`size-8`），尺寸为画布缩放前的 CSS 尺寸；保持原有颜色、线宽和定位。仅调整展示，不涉及节点字段、正文读取或持久化。已对照 `src/api/canvasConfig.ts` 与[节点模板依据](canvas-config.md#画布节点结构核对依据)；当前模板 GET 被本机代理拒绝连接（HTTP 000），未取得当前响应，不能声明已与在线模板核对一致。本次复用现有 `TextContent`／`EmptyNodeContent` 职责，没有新增需拆分的界面区域。

上述空态图标调整已通过 `npm run typecheck` 与 `git diff --check`；已核对四类内容组件均复用同一空态组件，未执行浏览器视觉回归。

`ImageContent.tsx` 不再显示采纳、上传／替换按钮，也不保留空占位区点击上传或候选图采纳。候选展开、设为主图、拖拽生成新节点和图片加载状态沿用现有处理。图片文件导入由画布级上传入口负责。

`VideoContent.tsx` 不再显示采纳、上传／替换按钮或已采纳标签；无缩略图时显示共用空态，闲时只展示封面，悬停时按[视频节点封面与悬停播放](#视频节点封面与悬停播放)显示控制栏，抽帧内容保持原行为。`VideoResultModal.tsx` 的历史卡片也只展示缩略图，保留使用 `http_url` 的全屏预览和设为主视频。视频节点的隐藏文件选择器、上传处理器和采纳处理器已删除，动作注册表不再提供相应 client 动作；详见 [节点按钮](node-actions.md#已有按钮与实现范围)。

画布图片内容区双击不打开预览，也不设置聚焦专用的阻止冒泡处理。图片预览统一通过“放大预览”按钮进入：顶部工具栏通过 `useTaskNodeActions.ts` 分发预览动作，经 `preview` 动作复用现有媒体解析与预览弹窗（见 [节点按钮](node-actions.md)）。主图选择和候选展开沿用原有处理。

移除图片双击预览的验证：`npm run typecheck` 退出 0；定向运行 `actions.test.ts`，1 个文件共 13 项通过，包含图片预览动作及指定结果传递。已核对图片内容区不再调用 `openPreview`；本次未运行浏览器交互检查或重新构建。

尺寸数据源为 [图格式示例](../canvas-graph-v1.schema.jsonc) 的 `content.results[]`，经 `graphNodeToRuntimeData` 投影为 `imageResults / videoResults`，按当前主结果索引选取，与保存的 `selectedResultId` 对应。结果切换后使用新结果的尺寸；缺失、非法或主结果索引越界时不借用首个或其他结果的尺寸。未提供主结果索引时沿用当前展示的第一个结果。画布视频首次悬停前仅加载当前结果的 `thumbnail_url`，悬停播放、预览与下载使用该结果的 `http_url`，下载文件名只取 `name`。不读取图片 `naturalWidth / naturalHeight` 或视频 `videoWidth / videoHeight` 补算结果尺寸；旧同名 inputs 不参与显示或排版。素材固有比例由浏览器对缩略图原生排版使用，业务代码不读取或持久化这些元数据。生成参数 `inputs.parameters.width / height`、比例字符串和模型配置均不代替结果尺寸。字段缺失处理见[素材流转](canvas-resource-flow.md#上传结果与会话恢复)。

| 字段 | 类型与条件 | 含义、默认与约束 |
| --- | --- | --- |
| `content.results[].width` | 可选 `number`；与 height 同时有效才使用 | schema 提供的资源像素宽度；必须有限且大于 0；缺失不显示，不推测默认值 |
| `content.results[].height` | 可选 `number`；与 width 同时有效才使用 | schema 提供的资源像素高度；必须有限且大于 0；缺失不显示，不推测默认值 |
| `content.selectedResultId` | `string \| null` | 当前结果 ID；投影为对应媒体主结果索引；既有协议定义不变 |
| `GraphNode.size` | 必填 `{ width: number; height: number }` | 持久化布局尺寸，只由手动调整更新；DOM 测量不写入。文本调整宽 280～1240、高 180～680；音频有播放地址时展示 460×220、空态 460×360；图片／视频保持原尺寸，与资源像素尺寸分开 |

例如，选中结果 `{ "id": "image-1", "mediaType": "image", "url": "gs://bucket/image.png", "httpUrl": "https://example.com/image.png", "thumbnailUrl": "https://example.com/image-thumb.png", "name": "image.png", "width": 1280, "height": 720 }` 时，画布加载缩略图，右上角显示 `1280 × 720`；若缩略图也为 16:9，媒体区域为 320×180，含标题的节点为 320×208。仅有 `httpUrl` 而没有 `thumbnailUrl` 时卡片显示空态，但仍可预览；仅有 `thumbnailUrl` 时可展示但预览和下载不可用。schema 与缩略图比例不一致时，文字保持 schema 值，排版跟随缩略图，不裁切、不拉伸。此处仅为结果片段，完整图协议沿用原格式。


此前删除的 `canvas-layout/textNodeSize.ts` 及入口导出、媒体尺寸调整配置和 `.tc-group-node__resize-handle` 继续保持删除；文本调整柄和专用上下限已按本节恢复。`textContentRef` 服务于正文滚动和编辑器焦点，`nodeShellRef` 服务于编辑失焦判断，继续保留。

当前验证依据：`graphDocument.test.ts` 覆盖协议尺寸保留、文本手动缩放及撤销重做、图片／视频首次保存和 DOM 测量隔离、组内测量不改变布局、结果切换不改外框持久化值，以及音频有无素材时的展示高度。`cardBundleSave.test.ts` 通过真实 Store 与图序列化检查两种媒体的 359／597px 测量零保存、移动只提交一个节点、每次 save 后单次查询、删除零查询，并验证图片／视频／文本手动 resize 事件的尺寸保存和保存后撤销重做。图片／视频仍无手动缩放控件，相关用例验证统一事件处理边界，没有新增这两个类型的缩放 UI。此前的 `node-size-removal-smoke.mjs` 记录为历史验证，不代表本次运行结果。

2026-11-20 尺寸误保存修复：定向 Vitest 三文件 73 项通过（图文档、卡片包、分组），类型检查及生产构建通过；生产预览 `scripts/project-card-studio-smoke.mjs` 共 10 个隔离场景通过，包括新增的图片／视频双节点场景，均断言未变节点不进入请求、拖动保持协议尺寸、save 后恰一次 GET、删除不 GET。构建仍有既有大分包提示。当前模板匿名 GET 返回 401，按用户提供样例、`src/api/canvasConfig.ts` 与[模板依据](canvas-config.md#画布节点结构核对依据)核对；`size` 类型与接口字段未改变，未执行真实后端写入联调。`CanvasApp.tsx` 本次仅调整无界面的比较函数，没有新增 JSX 或可独立拆分的界面职责。以下为更早删除功能时的历史记录。


本次删除实测：`npm run typecheck` 退出 0；定向运行图文档、富文本、节点按钮和 Mock 数据 4 个测试文件共 31 项通过；关闭内置 Mock 的 production 构建退出 0，仍有大于 500 kB 分包提示。`scripts/node-size-removal-smoke.mjs` 在独立生产预览、Edge 上下文和本机模拟接口下检查文本、图片、视频、图片编辑、分组及输入节点无调整柄，旧尺寸不影响任务外壳，长文本滚动和编辑、媒体加载后尺寸稳定、分组包围、模拟保存和重载正常，无页面异常。视频使用模拟元数据事件，未验收实际视频播放；未验收真实后端保存和付费生成。


遗漏复查进一步删除图片变体的 `variantsBaseWidth / variantsBaseHeight` 读取、数值兼容、尺寸回退及开关时的尺寸快照写入。候选卡片直接使用当前节点宽高，开关只写 `variantsOpen: boolean`；旧 inputs 字段仍按图协议透传，但不影响候选卡片，不增加迁移或清理路径。复查搜索包含隐藏及被忽略文件；测试夹具故意保留旧尺寸值，用于验证无效，聊天抽屉调宽和 React Flow 内部测量字段清理属于现有其他能力。


遗漏复查实测：类型检查通过；图文档和节点按钮 2 个测试文件共 22 项通过；关闭内置 Mock 的 production 构建通过，仍有大分包提示。更新后的 Edge 隔离页面检查通过，验证旧变体宽高 1200×900 不参与渲染、候选卡片保持 320×320、展开/收起、固定文本编辑滚动、分组包围和模拟保存重载正常，无页面异常；两个相关脚本语法检查通过。`measureGroupFit.mjs` 未使用真实用户浏览器资料运行，真实后端与媒体播放未验收。


当前比例布局验证依据：`graphDocument.test.ts` 覆盖宽高缺失、非法值、选中结果切换、资源尺寸保留及保存重载；`scripts/node-size-removal-smoke.mjs` 增加标题位置、尺寸文案、图片内按钮、横图／竖视频、候选切换和忽略浏览器元数据的隔离浏览器检查。历史固定 320×320 的实测记录描述修改前状态，当前行为以本节为准；本次实际结果见任务报告。


本次比例布局实测：`npm run typecheck` 退出 0；图文档与节点按钮定向测试 2 个文件共 24 项通过；关闭内置 Mock 的 production 构建退出 0，仍有大于 500 kB 的分包提示。更新后的 `node-size-removal-smoke.mjs` 在独立 Edge、深色系统偏好及本机隔离模拟接口下通过，检查标题／尺寸、图片内按钮、横图与竖视频、候选切换、Enter／F2 重命名与 Escape 取消、文本编辑、分组包围和模拟保存重载，无页面异常。图片测试资源比例及注入的视频元数据故意与 schema 不同，确认只信任 schema 结果尺寸且不会写入 naturalWidth；已检查截图。首轮候选点击被旁边视频遮挡，脚本补齐先选中图片节点后通过，未使用强制点击跳过候选交互。脚本语法、文档 UTF-8／本地链接和 `git diff --check` 通过；沙箱内测试／构建曾因 esbuild `spawn EPERM` 未启动，按权限流程在沙箱外执行后通过。未验证真实后端、实际视频播放或付费生成。


尺寸代码清理：删除无调用的 `deriveDisplayLabel` 及名称比例后缀正则，保留比例格式化函数；合并图片／视频相同的默认尺寸配置，删除只用于配置转查的 `pickNodeSizeProfileKey / getNodeSizeProfile` 和重复的媒体类型判断入口。TaskNode、图投影与节点创建复用一次计算所得的尺寸，删除 `naturalWidth / naturalHeight` 中转命名、组件端高度兜底和从总高减去标题高的反算。schema 缺尺寸时的默认占位规则集中保留在 `getNodeRenderMetrics`，有效宽高的边界校验、React Flow 实测、分组边界及候选卡片排布继续保留。新增图文档用例验证越界／非整数主结果索引不借用首个结果的宽高；原有比例、旧字段无效、结果切换和保存重载检查继续适用。此清理不变更图协议字段或持久化格式。


本次尺寸清理验证：`npm run typecheck` 退出 0；图文档与节点按钮 2 个测试文件共 25 项通过，含新增的主结果索引越界检查；关闭内置 Mock 的 production 构建退出 0，仍有超过 500 kB 的分包提示。现有 `node-size-removal-smoke.mjs` 在独立 Edge 和本机模拟接口下通过，覆盖标题与尺寸、图片内按钮、横竖比例、候选切换、键盘重命名与取消、忽略浏览器元数据、文本编辑、分组和模拟保存重载，无页面异常；已检查截图。废弃函数与组件高度兜底的源码引用检查、文档 UTF-8／本地链接及 `git diff --check` 通过。未验证真实后端、实际视频播放或付费生成。


本次父 DOM 自适应修正替代此前“按 schema 高度限制媒体容器”的实现，前面的历史实测仅描述各次修改时的状态。新增单测覆盖媒体实测外框保存及重载不固定高度；更新的浏览器脚本使用 schema 与真实文件比例不一致的图片和可解码 WebM，以及不含 schema 尺寸的视频／候选图片，检查素材、父容器与节点高度、切换结果和保存重载。


父 DOM 自适应实测：类型检查通过；图文档与节点按钮 2 个测试文件共 26 项通过；关闭内置 Mock 的 production 构建通过，仍有超过 500 kB 的分包提示。更新的隔离 Edge 脚本通过横图、竖图候选、横／竖 WebM、schema 比例冲突、缺尺寸素材、媒体与父容器等高、标题增加 28 高、重命名、结果切换、图片失败提示、文本编辑、分组包围和模拟保存重载检查；真实 WebM 解码成功并实际推进播放时间，无页面异常，已检查截图。首轮 WebM 因测试录制未捕获画面帧导致解码失败，改为连续绘帧并主动请求帧后通过；候选图片检查等待异步资源替换透明占位后执行。没有在业务代码读取或回写媒体元数据。脚本语法、文档 UTF-8／本地链接和 `git diff --check` 通过；未验收真实后端或任意用户视频文件。


尺寸读取去重：`getNodeSize` 按 DOM 实测、React Flow 宽高属性、style 的顺序分别取得宽高，仅在任一维度缺失时使用调用方指定的预计值或节点默认尺寸，不再为已知尺寸重复计算 schema 预估。`getNodeAbsRect` 删除没有调用方使用的 fallback 参数；分组自适应等仍实际使用的 `getNodeSize` 可选预计值保留。非任务节点保存删除独立的 style／属性／历史 size／300×200 兜底链，复用与布局相同的读取入口：分组未测量且没有当前宽高时为 240×160，输入／输出为 104×36；若仅缺一个维度，只补该维度，不以旧图尺寸覆盖当前节点。图加载已将协议 size 投影为 style，因此正常加载后尚未测量的节点仍可使用当前图尺寸。非媒体任务保持固定尺寸规则，媒体继续按 DOM 实测保存；协议字段不变。图文档测试补充分组实测优先、输入／输出未测量及单维度缺失、保存重载和布局一致性检查。


尺寸读取去重实测：类型检查通过；图文档与节点按钮 2 个文件共 27 项测试通过；关闭内置 Mock 的 production 构建通过，仍有超过 500 kB 分包提示。独立 Edge 的本机隔离回归通过，新增逐个核对所有节点保存外框与 DOM 实测一致，包含分组与输入／输出；既有横竖媒体、父容器紧贴、真实 WebM 解码播放、编辑、失败提示、候选切换和模拟保存重载均通过，无页面异常。脚本语法、文档 UTF-8／本地链接及 `git diff --check` 通过。未验收真实后端或任意用户视频文件。


## 节点公共外壳与操作区

### 媒体贴边与圆形失败图标（2026-12-18）

普通媒体已移除旧版四周外扩 4px 的装饰图片。缩略图直接参与解码、加载状态和自然排版，保留图片 8px、视频 12px 圆角。详见[图片和视频等面积展示](#图片和视频等面积展示)。

普通图片的 [ImageContent](../../src/page/canvaspage/nodes/taskNode/components/ImageContent.tsx) 外层背景继承节点外壳的圆角，主图高光层继承图片框的圆角。两层均使用 `rounded-[inherit]`，避免四角露出直角底色。多候选时外层保留 `overflow: visible`，允许候选图在节点外展开。此次圆角调整未更改节点数据。节点模板接口返回 HTTP 401，使用[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对普通图片节点。

`GenerationErrorContent.tsx` 将三角警告图标替换为同尺寸 18px 的 `IconAlertCircle`，保留红色、失败文案、重试与禁用逻辑。共享失败组件覆盖图片、视频、文本和音频以及上传失败。

旧装饰层截图和外扩断言已不再适用，当前检查以媒体内容和边框内沿的位置为准。

`nodes/NodeShell.tsx` 提供 `NodeShell`、`NodeTopToolbar`、`NodeBottomPanel`，均透传原生 div 属性、事件和 ref，不读取或持久化节点数据。任务节点保持外层 `.tc-task-node` 负责尺寸和定位，名称位于正文外；文本和媒体内容以及生成覆盖层共同放入 `NodeShell`，端口与浮动工具栏仍在外层。

正文固定 1px 实线 `--border`（#E4E4E7）、`#F7F9FC` 底色，空媒体正文保留 4px 内间距，有素材时为 0，文本正文使用自身内间距。2026-12-18 按[参考页面](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)的素材、文本、视频及组容器规则调整外观：图片节点 8px、文本节点 10px、视频／音频节点 12px，共用外壳默认 10px；组与 Entity 容器为 14px。选中读取 React Flow 的 selected，普通外壳保留原 1px 边框占位但设为透明，改用 `rgba(123,91,255,.55)` 细外描边及 `0 5px 20px rgba(123,91,255,.15), 0 2px 6px rgba(30,33,50,.06)` 投影。任务节点仅在选中时订阅缩放，通过 `selectionZoom` 将描边宽度换算为 `1.25 / zoom` 画布像素，保持屏幕上的细线，不修改布局或节点尺寸。

组的选中背景和描边跟随[框选配色](../less-styles.md#画布交互样式)，去掉原有外光晕。Entity 保留原 1px 虚线占位，选中颜色为 `rgba(123,91,255,.95)`，外光晕为 `0 0 0 3px rgba(123,91,255,.14)`。不调整主体标签、内部图片比例、连线与工具栏。默认、空内容、加载、异常和成功沿用同一外壳，生成覆盖层位于边框内。内部内容仍不提供重叠的选中描边，图片正文计入外壳边框以避免溢出。此次调整复用现有 `NodeShell`、GroupNode 和 EntityNode 职责；TaskNode 仅添加选中描边的缩放订阅和样式参数，不新增业务区域或拆分无关逻辑。

圆角及选中态浏览器验证：独立 Edge 中挂载真实 NodeShell、GroupNode、EntityNode 与 React Flow，核对各圆角、透明边框、紫色光晕、选中前后尺寸不变及背景保留，覆盖 25%／50%／100%／200% 缩放。普通任务内容使用外壳夹具，未验收完整媒体与真实后端；截图为 `artifacts/node-selection-style/selected.png`。当前模板 GET 返回 HTTP 401，未取得最新响应；对照已有模板样例和 `src/api/canvasConfig.ts`，本次不更改节点字段或持久化结构。

配套回归维护：`TaskNode.mount.test.tsx`、`TaskNode.failure.test.tsx` 补充真实 ReactFlowProvider；挂载测试补齐 jsdom 缺少的 ResizeObserver，并按当前 `canvasConfig.ts` 与 `graphDocument.ts` 将夹具的旧 `skills` 改为 `skill_refs`，避免旧协议迁移干扰挂载断言，不修改业务迁移逻辑。两文件共 15 项最终通过，类型检查通过；未运行全量测试或生产构建。

输入／输出节点也使用 NodeShell；分组继续保持虚线组框的语义。顶部名称不纳入正文卡片，外层不设置 overflow:hidden，避免裁切端口、候选图和工具栏。文本、媒体及 schema 操作条共用顶部容器；旧下方参数工具栏和 schema 编辑区共用底部容器，具体操作与显示条件不变，见 [节点按钮](node-actions.md)。该次外壳调整没有新增图协议或持久化字段；节点顶部按钮当前使用 `ui.action` 对象数组。

`nodes/taskNode/components/GenerationOverlay.tsx` 共用加载覆盖层在卡片正文内水平、垂直居中，加载图标在上，状态文字在下，间距为 8px；图标尺寸为 32px，颜色复用 `src/styles/styles.less` 的 `--handle-color-video`（`#845ef7`），与视频节点右侧加号一致；文字沿用原有继承字号和颜色。提交显示“提交中”，排队显示“排队中”，运行显示“生成中”；图片、视频的预览加载也复用本组件，通过可选 `label` 展示“加载中”，详见[加载样式统一](#图片视频生成与预览高度保持2026-12-15)。覆盖层继承外壳的不透明底色及圆角，无背景模糊，保留 `role="status"` 和指针事件穿透，装饰图标不重复进入无障碍树；仅调整展示，不改变节点尺寸、状态来源或保存结构。组件本身已独立承担加载提示职责，无需进一步拆分。

本次加载布局调整对照 `src/api/canvasConfig.ts` 与[模板核对依据](canvas-config.md#画布节点结构核对依据)，未修改任何节点协议字段；当前模板接口请求因本机代理拒绝连接返回 HTTP 000，未取得当前响应。

图标颜色调整核对：颜色工具类仅施加于 `IconLoader2`，复用视频端口现有颜色变量；32px 尺寸、文字元素与容器布局保持不变。已核对变量定义和差异，未重复浏览器验证；本次模板接口重试仍因本机代理拒绝连接未取得当前响应。

加载布局验证：居中布局调整时类型检查通过；独立无头 Edge 使用实际 `NodeShell`、`GenerationOverlay` 与项目 Tailwind 样式，核对 320×320、460×360、320×180 三种外框的水平／垂直居中、8px 上下间距、排队／生成文案、隐藏状态、旋转动画与指针穿透，深色系统偏好下仍为白底。测量时冻结图标旋转，避免旋转外接矩形影响间距读数；未覆盖完整画布或真实生成服务。后续图标放大至 32px 仅修改 `size` 属性，核对文字与布局 class 未变并检查差异，未重复浏览器验证。

验证重点：四类任务节点及输入／输出的默认和选中边框、空内容／生成／失败／媒体不可用、多选和拖动；上下操作容器一致，文本编辑滚动、媒体比例、候选展开和端口定位正常，深色系统偏好仍显示固定浅色。


图片和视频此前计入 2px 边框和 4px 内间距的旧估算已由[等面积展示](#图片和视频等面积展示)替代。DOM 测量不更新原始协议尺寸。


本次外壳统一验证：`npm run typecheck` 退出 0；定向运行 `graphDocument.test.ts`、`richTextDocument.test.tsx`、`function/actions.test.ts`，3 个文件共 32 项通过；关闭内置 Mock 的 `npm run build` 退出 0，仍提示分包超过 500 kB。生产预览的 `node-shell-smoke.mjs` 和 `node-size-removal-smoke.mjs` 通过，已查看截图，覆盖范围及前提见 [开发与维护](../engineering/development.md)。验证使用隔离模拟接口，未验收真实后端、付费生成或所有业务动作。

边框加粗与留白调整验证：`npm run typecheck` 退出 0；`graphDocument.test.ts` 的 14 项测试通过；关闭内置 Mock 的生产构建通过（仍有大分包提示）。`node-shell-smoke.mjs` 核对 2px 边框和 4px 内间距通过，`node-size-removal-smoke.mjs` 的比例、编辑与保存重载回归通过；已查看媒体截图，未验收真实后端。

## 普通文本提示词

`TaskNode.tsx` 通过 `PromptSection` 编辑普通 `prompt`，不提供结构化 JSON 编辑模式。图投影、store 补丁和远程执行直接使用当前字段；旧结构化提示词转换器、解析/编译共享包及其配置别名均已删除，没有读取、迁移或字段清理分支。

| 字段 / 所属层 | 类型与条件 | 含义、默认与约束 |
| --- | --- | --- |
| `inputs.prompt` / 持久化图；`data.prompt` / 浏览器运行态 | 可选 `string` | 文本生成输入，其他节点为提示词；正文编辑不再写入此字段，也不作为正文展示回退值；没有统一默认值 |
| 编辑器内部 `document` / 组件临时状态 | Tiptap `JSONContent` | 仅用于当前编辑会话，按当前展示的结果 `text` 初始化；JSON 不写入节点、缓存或 save 请求；已有结果的格式通过 `content.results[].text` 中的 HTML 保存 |

文本节点展示只读取所选 `content.results[].text`，无结果时显示空态；浏览器 `data.prompt` 仅为 `inputs.prompt` 的投影，不读取旧 `data.text` 或日志。文本生成操作区使用独立的本地提示词草稿，发送时才放入请求快照；具体条件见[节点按钮说明](node-actions.md)。节点类型只接受 `text/image/video/audio`，不再转换 tts、imageFission、composeVideo 等别名。提示词组装、上游视频帧引用、生产元数据推断及锚点切换同步移除旧类型判断；图片展示不再保留裂变角标。审批状态只读取当前 `approvalStatus`，不把任务执行 `status` 解释为审批字段。

[节点能力测试](../../src/page/canvaspage/nodeCapabilities.test.ts)检查当前节点类型、普通/无历史补丁和正文清空；[图测试](../../src/page/canvaspage/graphDocument.test.ts)检查当前提示词、模型及自定义 inputs 的保存往返和原图保持；[富文本测试](../../src/page/canvaspage/nodes/taskNode/richTextDocument.test.tsx)检查所选结果 HTML 的格式展示、不安全链接、普通文本不解析 Markdown 及编辑补丁边界。

## 删除图片与视频生成参数

图片的生成质量、提示词强度、智能增强提示词、随机种子，以及视频的运动强度、镜头运动、生成环境音、排除内容已删除。源码不再定义这些参数的控件、默认值、状态或回写逻辑；`ControlChips.tsx` 的质量菜单与 props、`TaskNode.tsx` 的声音状态/effect/摘要/工具栏分支已移除。模型、比例、尺寸、时长、画幅、分辨率继续使用现有实现。

不保留这些参数的旧数据清理、字段黑名单、别名、schema 屏蔽或执行前兜底；共用能力配置、图 inputs 与模型参数使用现有通用处理。store、图加载/保存和远程执行均不转换旧图片提示词，也不增加图片/视频参数清理包装。回归测试核对当前能力、图往返及提示词编辑，不再维护删除参数的迁移用例。字段删除范围见 [节点能力配置](../node-capability-config.md#已删除的生成参数)。

完全删除参数兼容逻辑后的验证：类型检查通过；全部 8 个测试文件共 60 项通过；关闭内置 Mock 的生产构建和现有 `node-shell-smoke.mjs` 页面回归通过，无页面异常。源码（含隐藏/忽略文件）与生产产物未检出这些参数的专用标识或兼容函数。文档 UTF-8、相对链接及 diff 空白检查通过；构建仍有大分包提示，未调用真实生成服务。

## 音频节点操作范围

音频节点有资源时保留播放器和顶部媒体操作；空节点展示共用的下方操作区，含上游参考、提示词输入框、模型、模式、参数及禁用的发送按钮。用户提供的模型响应没有音频候选，界面显示无模型状态，不提供音频生成。`taskNodeSchema.ts` 的音频 features 仍仅包含 audio；音频正文的上传／替换入口、时长和独立生成能力未接入；下方上游参考区可上传素材并新增上游节点，见文末参考上传交互。现有下方操作区复用任务节点控件，不恢复过去删除的音频专用工具栏或上传入口。

音频无素材时隐藏顶部 action，并显示共用空态图标和“试试：”；只有配置接口为音频提供 Try 槽位时，提示下方才显示对应按钮。音频正文不渲染上传／替换按钮、文件选择器或上传回调；下方参考区的选择器仅用于新增上游素材。`nodes/function/audio-upload.ts` 已删除。有素材时由 `AudioPlayer.tsx` 显示固定装饰音波、播放／暂停和时间文字；标题继续由公共节点名称行展示，正文不重复图标、名称或“音频预览”，结果名称仅用于播放器无障碍名称。创作档案添加音频节点仍可写入音频 URL 与标题，属于独立入口，见 [资产说明](assets.md#服务端资产与画布资产)。

音频有播放地址时外框为 460×220，空态保留 460×360；已有音频的播放、暂停及媒体加载失败均保持 220 高。`nodeSizes.ts`、图投影和 store 规范化使用同一展示尺寸；旧图的原始 `size` 在音频未编辑时保留，DOM 测量不会单独触发改写。`TaskNode.tsx` 只为文本显示 `NodeResizeControl`，音频没有拖拽或键盘缩放入口；音频正文填满固定外框，现有播放器与空态内容在框内展示。`graphDocument.test.ts` 覆盖旧尺寸与测量值的保存重载，`node-shell-smoke.mjs` 在选中音频后检查实际外框和缩放柄。

此前删除操作区的验证：类型检查通过；Mock、节点能力、图往返和按钮注册共 42 项测试通过；生产构建通过（仍有大分包提示）。独立 Edge 当时检查空音频、带播放器音频及带 schema 数据的节点均无下方操作区，图片视频下方操作区正常；更新后的 `node-shell-smoke.mjs` 通过，无页面异常，截图已查看。这是删除节点内上传入口之前的历史结果，不能据此断言当前仍有上传按钮；未调用真实后端。

## 新建节点菜单提示行

普通新建节点菜单以“添加节点”为轻量标题，标题下直接展示节点类型列表；添加面板与画布插入入口共用 `NodeCreationMenu.tsx`。列表采用浅色图标底、加粗名称及下方描述，不显示标题分隔线、右箭头或关闭按钮。两处菜单宽度统一为 248px，并保留窄屏宽度限制；面板与选项各使用 8px 水平内边距。悬停或键盘聚焦时整行呈浅紫色背景，图标底色加深并变为紫色，保留原有焦点环且不产生位移。选项最小高度为 60px，描述自动换行；画布插入浮层按该行高估算底部边界，长内容仍在浮层内滚动。`sectionLabel` 为可选，连线入口保留来源上下文标题及“新建节点”提示。节点类型、创建动作与菜单关闭行为沿用原实现。

两处入口直接传递 `/canvas/config` 的 `node_types[].description`，其 TypeScript 契约为必填 `string`，无前端默认值、无枚举；空字符串不显示说明，不按类型补造文案。名称、图标、顺序及可见类型仍取自同一配置，参考图中的音频仅在接口允许时出现。描述只用于菜单展示，不写入节点 `content`、`inputs` 或保存卡片包。本次字段依据为用户提供的配置截图（文本说明“生成和编辑文本”）及 `src/api/canvasConfig.ts`；没有调整节点结构、模板适配和创建时序。

职责检查：展示已集中在独立的菜单组件；`Canvas.tsx` 本次仅传递描述和调整浮层高度估算，未新增独立业务区域，因此未进一步拆分大型画布组件。

后续收窄与悬停样式调整仅影响面板宽度、边距、颜色及水平边界估算；类型检查与差异空白检查通过，未重新执行插入测试或浏览器视觉验收。

本次验证：`npm run typecheck` 通过；`Canvas.insert.test.tsx` 现有 21 项通过，覆盖插入与连线行为。`GET /imagestudio/imgapi/v1/canvas/config/node-templates` 请求未取得响应（HTTP 状态 `000`），未核对当前在线模板。浏览器工具因已有配置目录被占用而连接失败，未完成真实页面视觉验收；未运行生产构建。


首页和项目列表卡片使用列表项首张 `flowData[0]` 进入 Studio；Studio 从 URL 的 `projectId/flowId` 读取并校验当前画布快照，不以项目详情的首画布替换指定 `flowId`。缺少两个 ID 时显示错误入口；进入 Studio 后，快照的会话目录用于缺少 `sessionId` 时恢复或绑定，补齐 URL 不重复加载图。已有画布保存必须持有画布 ID，不会通过空 ID 新增画布。节点、连接、编辑、执行和已有图文档保存格式保持原逻辑，具体入口和异常处理见[项目说明](projects.md#单会话入口实现)。

## Chat 媒体结果节点

新版 Chat 一个 taskId 对应一个节点，保存 `museTaskId` 与 `museSessionId`，全部结果存入现有 imageResults/videoResults；主图／主视频选择同步 URL 和 assetId。删除入口（节点删除、批量删除和 React Flow remove）记录浏览器删除抑制，迟到结果不自动重建；撤销恢复原节点后可继续更新。粘贴、导入清除这两个绑定字段。数据字段、保存补偿与自动恢复流程见[聊天媒体](chat.md#媒体与画布)。

保存仍使用 CanvasApp 现有串行 silentSaveProject；Chat 的投影与保存按画布互斥，利用 dirty、savePending、saveAttemptId 以及删除意图和资产快照区分“节点已显示”和“本次投影已确认保存”。相同结果重放不修改节点，也不产生额外保存／撤销记录；失败重试复用资产缓存。节点保存携带当前已确认版本，不自增；成功后按 `data.items[].nodeId/version` 同步版本，再查询一次画布。409 时不自动覆盖其他窗口编辑；画布名称元数据的独立版本规则见[卡片包规则](flows.md)。相关回归在 museCanvasMedia.test.ts、图文档往返测试和节点操作测试，不修改普通节点执行协议。

媒体日志按任务逐项校验：单条损坏不会隐藏其他有效结果，也不会在写入其他任务时覆盖损坏原文和有效的删除抑制标记。目标任务记录损坏或整份日志无法读取时，迟到事件不查询结果、不自动创建节点；不再通过独立结果面板展示异常提示。删除意图使用独立任务键，任务日志缺失也能记录；undo/redo 只对任务节点存在性的变化更新抑制，不把服务端加载或位置变化视为删除。真实 store 回归见 canvasStore.chatMedia.test.ts；损坏记录的人工修复入口仍未提供。

会话区上方的生成结果列表及其跨窗口／聚焦刷新订阅已删除；仅用于列表重绘的 revision 状态与手动加入画布函数一并移除。媒体日志和独立删除意图仍保留原有存储格式，自动查询、落图、保存补偿与历史恢复继续使用它们。第 4 阶段通过任务查询锁、日志短锁和画布投影锁处理媒体并发；整图编辑仍依赖服务端版本拒绝陈旧保存，冲突后保留本地结果并提示处理。需求已明确不需要整张画布的多人协同合并，该能力不列入后续开发或验收；现有多窗口 Chat、媒体并发处理和保存保护继续保留。删除最后一个节点后的空图保存仍要求用户通过原有保存入口确认。
## Chat v2 引用节点准备

`chatReferencePreparation.ts` 先为每条新提交的上传媒体和文本附件预留独立节点 ID；`canvasStore.addNode(type,label,data,reservedId?)` 第四参数可选，普通调用仍自动生成 ID。指定 ID 已存在时拒绝创建；Chat 重试先检查已有节点并复用。新建节点继续使用现有撤销历史与图格式，不添加私有节点类型。

文本附件仍由浏览器创建 text 节点；会话区已上传媒体使用 `isCanva:true` 的 `resultData.nodes`，发送时以服务端节点 ID 落图，不按 URL、候选字段或本地状态拼造媒体节点；museRefs 只传 type/id/name/range，其中 id 是 nodeId。已有画布引用复用节点，不因缺 assetId 拒绝；节点类型必须与引用一致，当前媒体主结果为空或仍为 blob/data 时禁止发送。图片优先结果数组的主图，视频按原数组索引选择，不先过滤后改索引；固定引用的预览跟随当前主结果更新。

节点准备后等待 silentSaveProject，dirty 未清或保存失败不能 POST；保存后只复核引用，不再次落图。referenceNodes.inserted 只表示已插入本地内存，发送准备、保存完成及可能已提交由独立 phase 记录。缺失的已准备节点不会自动重建；尚未 posting 时允许用户二次确认恢复原附件节点，按原 ID、原内容补回，之后仍需显式重试并保存。可能已发送的请求不提供此恢复入口，已有画布引用也不会从附件日志中重建。字段和边界见[聊天持久化说明](chat.md)。

Entity 批量转换按独立主体节点落图。会话通过 `content.entityObjects.entity_id` 匹配节点；在画布上建立新连接时按 `config.connection_rules` 校验两端类型和方向。配置绑定见[Entity 在画布上的配置绑定](canvas-config.md#entity-在画布上的配置绑定)。

## 退役供应商字段

当前控件和任务请求不生成供应商路由字段；图 `inputs` 保持开放业务数据结构，投影和保存不再执行旧字段黑名单、递归清理或迁移。前端只解释当前实现使用的模型 ID、能力和参数，未知输入不自动转换为另一套配置。

浏览器不再清理已退役的供应商缓存键，状态初始化只读取当前设置。相关边界见[模型](models.md)和[状态说明](../engineering/state-stores.md#退役供应商状态)。

画布选择、拖入、粘贴和本地帧通过 canvasMediaImport 统一 isCanva=true；模板封面和派生文件托管 false。顶层字段供媒体展示；画布节点从 resultData.nodes 校验并投影，失败保留错误状态。 协议见[公共媒体上传](../engineering/media-upload.md)。

## 手动刷新画布入口移除

`CanvasApp.tsx` 删除底部“刷新画布”按钮、`handleRefreshCanvasFlow`、`refreshingCanvas`／`refreshConfirmation` 状态、确认弹窗、通知及专用导入，同时解除保存按钮对已删除刷新状态的依赖。上传入口保留，底部不显示自动保存状态。首次加载、加载失败重试、浏览器重新加载及静默保存继续使用原有流程，读取接口和图协议不变。

本次仅删除完整的刷新职责，检查大组件后未发现本次需要新增抽取的业务区域，不重构无关功能。两个浏览器回归脚本改为验证刷新按钮不存在，并通过浏览器重新加载核对已保存内容恢复；历史验证记录中的刷新按钮行为仅代表当时版本。

## 视频节点封面与悬停播放

`nodes/taskNode/components/VideoContent.tsx` 根据当前选中的结果显示 `thumbnail_url` 封面，缺少封面时保留占位。首次进入主画面且该结果有 HTTP(S) `http_url` 时，`useVideoPreview.ts` 等待 100ms，提前移出就取消。停留达到阈值后，`VideoPlaybackControls.tsx` 挂载行内播放器，静音循环播放。已缓存的播放器再次悬停时立即调用 `play()`，不重复赋值 `src`，不调用 `load()`。悬停期间原片加载超时或失败，画面回到封面或占位，保留底部控制栏供手动刷新。

### 播放器保留与回收

`nodes/taskNode/videoPreviewCache.ts` 按 React Flow 实例隔离缓存。已访问的节点保留各自的原生播放器，即使两个节点引用同一地址也不共享控制状态。首次打开画布只加载封面，不批量预取原片，也不额外下载整段视频到本地存储。

| 场景 | 播放与回收规则 |
| --- | --- |
| 移出主画面 | 立即暂停、静音、隐藏原片并恢复封面。控制栏淡出 150ms 后卸载，不再刷新进度。若开头已缓冲且可跳转，提前定位到开头 |
| 再次移入 | 取消旧计时，复用同一个播放器并读取现有时间轴。若开头已不在缓冲内且允许跳转，此时才定位到开头。浏览器仍可能重新请求已回收的片段 |
| 缓存上限 | 每张画布最多保留 3 个播放器，含当前活动项，同时只播放 1 个。容量不足时先释放屏外项，同等条件下淘汰最久未访问的项 |
| 保留时间 | 已就绪的原片每次移出后重新计时 60 秒，播放期间不计时。还未拿到首帧的请求最多等待 1 秒，切换到其他视频时优先取消。等待期内就绪仍按移出时间计算 60 秒 |
| 离屏或切入后台 | 只观察缓存内的媒体容器。节点离屏或标签页隐藏即暂停静音，恢复前台时检查过期项 |
| 切换结果或地址、删除节点、卸载画布、加载超时或媒体出错 | 解除旧播放器的资源绑定，取消计时与观察。缓存清空后移除页面监听。空闲播放器出错直接回收，不显示刷新按钮 |

### 底部控制栏

控制栏在主画面内部下沿按顺序显示播放或暂停按钮、已播放时间、进度条、总时长和音量。`videoPlaybackControls.less` 将黑色渐变限制在控制栏覆盖层底部的 70% 内，从底边的 52% 不透明度过渡到进度条中心附近的 36%，再向上淡至透明。控件位置和点击范围保持不变。常用缩放下控件保持可读，画布缩小到 65% 以下时同步缩小。覆盖层不参与外框与连线测量。

- 等待视频可播放时，左侧播放按钮原位显示旋转加载图标，暂时禁用点击。仅收到 `play` 或元数据仍保留加载提示，收到 `canplay` 或 `playing` 后恢复相应图标。已就绪的缓存直接显示播放状态，自动播放受限时恢复可点击的播放按钮。
- 仅当前悬停的加载项计时。等待满 10 秒仍未就绪，或收到媒体错误、原片无法播放时，左侧按钮原位变成“重新加载视频”刷新图标，进度和音量暂时禁用。就绪、移出和卸载都取消加载计时，正常播放不会在 10 秒后中断。
- 点击刷新立即用当前结果的原地址创建新播放器，静音从头播放并重新计时。旧播放器的事件不影响新请求。失败后停留在节点上不会自动重试，移出后清除失败状态，再次悬停按首次加载处理。刷新只重试媒体加载，不触发视频生成或画布保存。
- 点击进度条跳转。拖动时暂时暂停并预览目标帧，松开后恢复拖动前的播放状态。滑块捕获指针，拖出节点后在外部松手才结束预览。时长未知时显示 `--:--`，浏览器没有可跳转区间时禁用跳转。
- 点击喇叭切换静音，悬停喇叭或键盘聚焦时向上展开音量滑块。调至零保留上一次非零音量，本次悬停内可点击恢复。再次移入时重新静音。
- 只有控制栏隔离画布拖动、平移及控件按键。画面正文仍可拖动节点，抽帧列表保留素材拖出行为。历史卡片、全屏预览、聊天附件和[静态上游参考卡](node-actions.md#上游参考卡片与上传)不挂载此控制栏。

播放状态、`currentTime`、`duration`、`seekable`、静音与音量均为本次预览的浏览器状态，不回填节点、修改选中结果或触发保存。调整渐变时模板 GET 经网关返回 401，未核对当前登录态响应。本次按[节点模板核对依据](canvas-config.md#画布节点结构核对依据)、[HTTP 模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json) 和 `src/api/canvasConfig.ts` 核对视频任务结构，继续按 `content.selected_result_id` 匹配 `content.results[].id`，沿用[结果字段协议](canvas-http-protocol.md)，不更改接口或持久化结构。

定向单测 `src/page/canvaspage/nodes/taskNode/components/VideoContent.test.tsx` 共 18 项通过，覆盖 10 秒超时边界、快速移出再移入的计时清理、失败重试、旧事件隔离、自动播放限制和缓存回收。隔离 Edge 挂起横屏视频请求，确认加载图标在超时后变成刷新图标。首次刷新模拟 HTTP 404，按钮再次可用，第二次刷新后恢复播放、进度和音量控制。另在 50 个视频节点的画布中验证了同一播放器再次出帧、最多保留三个实例和单个活动项。测试使用录制的 MP4 和模拟业务接口，命中后浏览器仍可能补读尾部数据，未实测线上素材。运行方法见[画布视频播放验证](../engineering/development.md#画布视频播放验证)。

画布节点名称的展示文本可双击进入编辑，`EditableNodeName.tsx` 为该入口显示 `pointer`；进入输入态后由输入框显示文本光标。画布原有的平移、拖拽、缩放、端口连接和绘制光标依对应交互保留，不受全站普通按钮光标规则覆盖。

## 配置输入与图保存

当前模型规范输入为 inputs.model / parameters，视频另有 inputs.capability；字段映射与隐藏值见[配置说明](canvas-config.md#当前执行与保存边界)。新节点沿用模板或转换接口版本；已有节点和组的版本按[卡片包规则](flows.md#元数据与完整卡片包)更新，模型版本仍按节点协议保留。图保存明确排除旧模型镜像和顶层规范输入投影，避免覆盖最新 inputs；仍被图片编辑、文本正文、聊天任务绑定使用的其他业务字段继续按现有图协议持久化，尚未作为新生成模板提交。

模型状态协调已从超过 300 行的 TaskNode 抽到 CanvasNodeGenerationControls，主节点只传 ID、类型和只读状态；没有拆分无关图片编辑与预览区域。生成前校验不影响已有任务恢复查询。

规范 mediaInputs 不接受 nodeId/ref 别名。选中结果不存在时不借用旧预览或其他结果。节点下方已移除连线素材 role 下拉框和参考卡片拖拽排序；首尾帧模式按图片参考卡片顺序使用第一张和第二张，旧画布保存的顺序继续回读。TaskNode 仍订阅当前能力的 placeholder。

### 配置驱动交互的职责边界

`canvasStore` 与图序列化从同一批编辑器边生成两端 `connections`。插入菜单创建并连线时一次更新连接引用、模型参数与撤销记录，随后由卡片包自动保存。选中节点按 Delete／Backspace 会从运行态移除节点及所属连线，防抖后对照已读快照调用 `nodes/delete`；只删除连线则通过受影响节点的 `nodes/save` 更新两端引用。断线、删除节点、改接、角色排序以及撤销重做覆盖同一关系。复制导入按新节点 ID 派生引用，回读时使用节点中的两端记录。[两端连接字段](canvas-config.md#两端-connections-同步)

自动保存只提交持久化内容发生变化的卡片包，每批 `nodes/save` 成功后查询一次画布，查询只更新已确认缓存，不覆盖期间的新编辑或触发循环保存。节点删除只调用 `nodes/delete`，用回执和删除规则同步本地缓存，不查询画布，也不补存删除导致的连接清理与自动解组；同轮其他节点的独立编辑仍正常保存。save 成功但回读失败时，后续事件只补查而不重复写入。完整时序、组卡边界和服务端删除清理的联调前提见[卡片包规则](flows.md#打组解组删除时序)。

创建菜单按 `canvas_available` 列出可创建类型，[抽线新建节点](#抽线新建节点)还按方向检查 `connection_rules.allowed`。连线保留端口、自连、重复边及环路的图结构约束。节点配置错误不提供重试入口，三个配置请求不执行前端业务校验。Try 改为合并所有匹配槽位；模型、角色和参数交互继续使用现有独立组件。字段及 action 的服务端／前端分工见[配置职责边界](canvas-config.md#当前前端职责边界)。

节点自动能力参数现在与图更新原子提交，未选中节点也响应连线、断线和结果变化；撤销／重做恢复原参数快照。插入菜单不再在配置缺失时创建空对象节点，普通创建的空结果数组仍应用接口模板。实现及验证见[创建与连线变化复核](canvas-config.md#创建与连线变化复核)。

## 资产转换后的运行态与保存

画布浮层批量转换创作档案和主体；本地及会话上传直接消费返回的画布节点。普通素材按所选结果、Entity 按主体及其视图读取。转换请求、发送受理时机、保存字段和异常处理见[素材与 Entity 入画布](canvas-resource-flow.md)。

### 节点保存版本回写

`nodes/save` 请求保留当前节点版本，最新响应为 `data: { operationId, flowId, items: [{ nodeId, version, isDeleted }] }`；字段校验、组包及失败重试见[卡片包说明](flows.md#元数据与完整卡片包)。不使用 `currentVersion`。`cardBundleSave.ts` 先确认冻结请求中的内容，按 ID 更新版本，再进行一次画布查询；只保存真正持久化变化的节点，删除仅调用 delete，不跟随查询。

`canvasStore.applyNodeVersions` 只更新当前画布现有节点的 `data.version`、`data.graphNode.version` 及历史快照中的版本，不改位置、尺寸、内容、选中态，不创建历史记录或恢复被删节点。`CanvasApp.persistentNodeData` 排除这两处版本字段，避免回执导致无效自动保存。查询只同步缓存和版本，保留请求期间的新编辑；旧查询结果在进入缓存前校验已确认版本。DOM 测量仍不持久化，只有用户手动缩放更新 `data.persistedSize` 对应的协议 `size`。

本次 CanvasApp 改动仅涉及持久化比较函数，没有新增 JSX、局部交互或可独立命名的界面区域，因此保留现有组件边界。节点模板当前匿名访问返回 401，依据已有真实样例核对共享字段，未宣称与当前登录态接口完成联调。

验证：版本同步与差量保存相关的 5 文件／90 项测试、类型检查、生产构建通过；生产预览 10 个隔离场景通过，含图片和视频的原版本请求、后端版本回写及删除不查询。测试入口与未联调范围见[流程验证](flows.md#源码与验证)。

### UUID 组与加载适配

框选打组和 `createGroupForNodeIds` 都从组模板深拷贝创建 UUID 组，保留成员 ID 和绝对位置。协议组根只设置 `id`，成员 `groupId` 指向该 ID；内部组根不含 `groupId`，运行态 `parentId` 只用于成员。模板字段、类型与接口样例见[组协议说明](flows.md#uuid-组根协议与内部父组边界)。

组根首次创建即携带完整内部原始快照。框选打组与按 ID 打组在点击时沿用框选所见的 React Flow 节点尺寸：已测量节点读取 `measured`，未测量节点使用现有布局回退，再加组边距确定组根 `position/size`。`createGroupForNodeIds` 保留布局时不再次按协议估算尺寸收紧新组。序列化组框尺寸取显式 `style.width/height`，因此这次打组的实际组框大小直接进入 `nodes/save` 的 `data.groupData.size`；普通任务仍只取 `persistedSize`，图片结果宽高为 `null` 也不从浏览器补值。纯 DOM 测量事件不发起保存。回执及查询转换回同一种内部表示后再比较，避免组壳与内部图容器差异造成无效差量。

`groupPersistence.test.ts` 通过真实 Store、图序列化、请求封装、回执和读取链路验证图片／视频的建组、重载、组内编辑、解组及无变化时零保存；HTTP 为隔离回执。浏览器入口沿用 `project-card-studio-smoke.mjs`，新增真实快捷键打组、重载、解组场景。本次没有修改 TSX 或新增界面职责。

本轮实际验证通过 6 文件／93 项测试、类型检查、生产构建及 11 个隔离浏览器场景（含 UUID 组重载和解组）。没有执行真实资产服务写入，当前模板匿名访问 401 的限制见组协议说明。

### 多组布局隔离

拖动组根只更新位置，不再触发全画布组包围计算；拖动或手动缩放成员只更新实际旧／新父组。`onNodesChange` 将受影响组集合传给 `autoFitGroupNodes`；拖动结束先比较成员完整可见外框与重算前的原组框，有重叠就留组，边缘仅接触或完全不相交才允许离组／跨组。已有组的非拖动自动包围使用 `getNodeSizeForGroupLayout`；显式单组整理、一键整理、组内成员拖动结束、实际离组／跨组后的受影响组，以及新建组，使用与框选一致的 `getNodeSize` 计算成员可见外框。跨组仍按原规则解散不足两个成员的源组，保留成员绝对位置；手动扩大且未参与操作的其他组不收紧。

[画布状态](../../src/stores/canvasStore.ts)的 `onNodesChange` 在一批变更内共用原节点索引，先识别整组移动并登记删除任务的抑制状态。普通测量与拖动同时到达时仍走完整处理流程，测量值交给 React Flow，仅手动缩放过程及其结束事件记录有效尺寸。手动缩放开始时记一次历史，结束时保留小数尺寸。[回归用例](../../src/stores/canvasStore.grouping.test.ts)覆盖混合测量、拖动和手动缩放。

本轮请求节点模板返回 HTTP 401，未核对当前在线响应。按[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)与[本地模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对 text、image、video、audio、entity 的任务结构及 group 的 `group_data`。本次只调整运行态处理，节点协议、持久化字段和组框计算规则保持不变。

没有新增接口或持久化字段。`data.persistedSize` 仍是原始／手动任务尺寸，`graphNode.size` 是原始协议尺寸，组 `style.width/height` 是显式组框；React Flow `measured/width/height` 用于展示、点击打组和成员拖动结束后的受影响组框计算，纯测量事件不更新组框或触发保存。手动缩放组根同步显式组框。保存范围和测试入口见[多组保存规则](flows.md#多组编辑的布局与保存范围)。当前匿名模板请求返回 401，继续按用户已提供的 group、image、video、entity 样例核对字段；本次没有调整节点协议结构。

已有组在非拖动路径通常按图片／视频当前结果的宽高比估算可见外框，再与原始／手动尺寸逐维取较大值，避免旧 `persistedSize` 小于实际卡片高度。新建组及成员拖动结束后的受影响组按框选实测尺寸计算，Entity 动态内容增加的高度也计入组框；读取旧组、切换结果和完整结果回写时，只扩张不够包围成员的组框，保留已有手动留白和成员绝对位置。组节点仍使用既有 `style.width/height` 保存修正后的边界；显式移动组成员可以把实测外框写入**组根尺寸**，不会写入成员的素材尺寸。具体计算与接口核对范围见[多组保存规则](flows.md#多组编辑的布局与保存范围)。

多组布局修复已通过 100 项定向测试及最终 17 项相关复验、类型检查、生产构建和 11 个隔离浏览器场景；浏览器实际拖动一个手动留白组，验证另一个组未变化、组尺寸不收紧，只有目标组保存且只查询一次。组内移动／图片与视频缩放／跨组和源组解散由三个组的完整保存链路测试覆盖。未调用真实写入接口。

## 节点参考上传交互

上游参考区的正方形加号直接选择本地媒体，统一上传成功后新增素材节点并向当前节点连线。参考卡按实际入线显示；仅 Entity 显示主图缩略图、名称与「Entity」标识，其他普通节点均为方形缩略图或类型图标，完整名称保留在无障碍名称中。视频方卡有封面时在中央叠加无交互播放图标，图片方卡没有该图标。文本悬停读取当前正文，并复用会话区的浅色预览与滚动高度；图片或 Entity 悬停显示原图，视频有原片地址时静音循环播放。详见[节点按钮](node-actions.md#上游参考卡片与上传)和[素材流转](canvas-resource-flow.md#从节点参考区上传)。画布不再有“从画布选择参考”模式及其顶部提示条，普通拖线与 Alt 快捷连线继续使用既有规则。

文本、图片、视频下方生成操作区在提示词编辑器内按 Enter 发送，Shift+Enter 换行；`@` 引用和 `/` Skill 菜单打开时 Enter 用于选择候选。提交、只读与运行中保护沿用发送按钮逻辑，具体见[节点按钮](node-actions.md#空媒体节点发送反馈)。


## 文本编辑自动保存与会话引用

文本编辑器取消 `.tiptap:focus-visible` 的内层阴影和额外左侧内边距，保留节点选中外框及正文滚动。编辑器只在正文或格式实际变化时发出草稿；仅进入编辑、聚焦和移动光标不会产生修改。中文输入法组合期间暂不写入中间字符，compositionend 后更新完整的本地草稿，仍等待失焦或显式提交。

TaskNode 编辑期间仅将变化保留在 `textDraftRef`，不写入节点、不触发 600ms 自动保存。离开编辑器焦点、点击外部或工具栏右侧“保存”、Ctrl/Cmd+Enter、Escape 时，由 `useCommitTextEditing` 收齐草稿，通过 `buildTextNodeRichTextPatch` 一次写入节点并立即调用统一保存入口，最终请求 `POST /asset/v1/flows/{flowId}/nodes/save`。这些提交方式都会退出编辑；Escape 仍表示提交退出，已保存正文通过画布撤销恢复。格式按钮和归属编辑器的 Portal 菜单不算外部失焦。失败由统一保存入口提示并保留 dirty 与正文。首次手写正文创建并选中文本结果，HTML 写入 content.results[].text；已有结果更新同一 text，保留结果身份和其他条目。两种入口都不改 inputs.prompt。节点位置、大小等其他图操作仍沿用原自动保存。

加入会话与发送前的 `saveTextNodeChanges` 通过仅含 `{nodeId:string}` 的浏览器事件同步提交编辑，再等待同一保存入口；未成功保存不能继续引用。该事件不是接口 DTO。文本图标、悬浮正文、快照及禁止 @ 的边界见[文本节点加入会话与预览](chat.md#文本节点加入会话与预览)。本次保持 TaskNode 数据协调和已有独立 RichTextEditor 的职责，未新增 JSX 业务区域；验证范围与模板 401 限制见该节。


## 文本正文与生成提示词

文本节点的正文展示由 `TaskNode.tsx` 读取 `content.selectedResultId` 指向且 `mediaType: "text"` 的 `content.results[].text`；结果缺失、`text` 为 null 或空字符串时展示空态，不以 `inputs.prompt` 补正文。`TextContent.tsx` 将该字符串按 HTML 解析为现有 Tiptap 文档后渲染标题、粗体、列表等格式；不再先将 Markdown 转成 HTML，普通文本中的 `**`、`#` 等标记按字符展示。原始结果字符串及节点字段均不因展示而改写。`textNodeContent.resolveTextNodePlainText` 仍用于上游文本和会话引用的既有读取路径；正文编辑的变化判断直接比较所选结果 text，不再通过提示词判断。

操作区的文本提示词是组件内的字符串草稿，不写入节点正文或持久化卡片包；关闭后再选中当前挂载节点可保留，刷新或卸载后不恢复。发送时保存现有画布，再将草稿作为生成请求 `inputs.prompt`，其他节点字段来自保存后的快照。未收到受理回执时仍重放原请求和幂等键。没有结果的 Job 回执保留画布原有手写 prompt，避免排队或失败回执将生成指令显示为正文；成功结果展示和保存遵循所选结果。

无选中结果的手写编辑在失焦或显式提交非空 HTML 时创建一个 `mediaType: "text"` 结果，用项目 `createUuid()` 分配结果 ID，并将 `selectedResultId` 指向它；有选中结果时只修改该结果的 `text`，保留结果 ID、其他结果和生成参数。清空所选正文保存空字符串并保留结果身份，不保存编辑器的 `<p></p>` 占位；空节点未输入或输入后全删再提交不创建结果。沿用现有结果协议，不新增正文或编辑器字段。服务端生成和用户编辑后的 HTML 均可预览与刷新回读；仅修改加粗、标题等排版也会在提交时保存。

| 边界 | 字段 | 类型与约束 |
| --- | --- | --- |
| 浏览器操作区 | 本地 prompt 草稿 | string，初始空串；不持久化 |
| 生成请求 | inputs.prompt | string，发送时使用草稿；空白拒绝提交 |
| 生成及编辑后的正文 | content.results[].text | 既有可空字符串；按 selectedResultId 选取 text 类型结果；编辑时保存 HTML，清空保存空字符串；空值显示为空 |
| 首次手写正文 | content.results[].text | 非空 HTML 首次提交时创建文本结果并选中，之后展示、编辑、刷新均读取同一 text；inputs.prompt 保持原值 |

此前 HTML 展示调整的验证：`richTextDocument.test.tsx`、`canvasGenerationState.test.ts`、`CanvasTryActions.test.tsx` 共 3 个文件、20 项通过，覆盖结果 HTML 的标题、粗体、代码、列表与不安全链接，以及无结果不回退 `prompt` 的 Try 判断；`npm run typecheck`、`npm run build` 和 `git diff --check` 通过，构建保留既有大分包提示。隔离生产预览的 `node scripts/canvas-toolbar-smoke.mjs --text-try` 通过，检查无结果手写 `prompt` 不显示、Try 仍可用，生成结果的 `h2/strong` 真实 DOM、刷新回读及编辑保存。浏览器脚本使用模拟节点与接口；当时直连模板 GET 因本机代理拒绝连接失败，未核对登录态模板或真实生成服务。

本次移除文本节点 Markdown 分支：`richTextDocument.tsx` 只解析 `text` 的 HTML，不再导入 `react-markdown`、`remark-gfm` 或 React 的 `renderToStaticMarkup`，也不再把 GFM 的任务列表类名改写为 Tiptap 属性。原有 Tiptap 标题、表格、图片、任务项与危险链接处理仍可用；聊天消息仍通过共用 `MarkdownContent` 使用 Markdown，两个依赖保留。`richTextDocument.test.tsx` 8 项通过，覆盖 HTML、普通 Markdown 标记按字面展示及危险链接；`npm run typecheck` 和 `npm run build` 通过，构建仍提示既有大分包。隔离生产预览 `node scripts/canvas-toolbar-smoke.mjs --text-try` 通过，覆盖 HTML 结果的真实 DOM、刷新、编辑保存和 Try；脚本使用模拟接口，不代表真实生成服务联调。本机请求当前节点模板 GET 仍被代理拒绝连接，未核对登录态响应。

共享结构和结果定义见 [canvasContent.ts](../../src/page/canvaspage/canvasContent.ts) 及[生成协议](runner.md#文本单任务生成)。本次模板 GET 因本机代理拒绝连接未取得当前响应；沿用已有 text 节点结构和用户提供的 Job `resultGraph.nodes[0].content.results[0].text` HTML 样例，不声明已与当前在线模板一致。现有 TextContent、RichTextEditor、TaskNodeBottomPanel 保留职责，TaskNode 只协调数据和草稿，没有新增 JSX 业务区域。

### 引用正文的富文本预览

引用预览与节点正文共用 `richTextDocument.tsx` 的解析和静态渲染规则。`UpstreamReferenceCard` 将所选结果正文原串交给 `ChatReferencePreview`，后者显式加载 `richText.less`：HTML 列表、引用与行内格式呈现为排版结果，纯文字保留换行，长内容在受视口限制的浮层内滚动；空正文、缺失内容及解析失败的处理与聊天素材预览一致。完整入口、数据边界和本次接口核对限制见[引用正文的富文本预览](chat.md#引用正文的富文本预览)。此处仅调整展示，不改变节点字段、结果选择、编辑或保存时序。

2026-11-25 验证：共用预览与文本回归 22 项、三入口隔离浏览器专项 1 项、类型检查和 production 构建通过。浏览器实际核对上游卡片的列表编号、引用线及加粗；生产画布已初始化，但完整 `--text-try` 冒烟被既有 Entity 输入端口可见性断言阻断，未完成生产文本编辑回归。当前模板 GET 返回 401，未与在线响应核对；完整范围及截图见上述聊天说明。

## 删除非协议 textDocument 字段

`src/api/canvasConfig.ts` 的节点输入定义没有 textDocument。`graphDocument.withoutTextNodeDocument` 在文本节点投影、原图缓存和保存出口删除节点顶层及 inputs 下曾误写的 textDocument；运行态不再投影该字段。旧字段内容一律丢弃，不解析、不迁移为 prompt；inputs.prompt 为空时仍保持空白。保存出口再次清理可阻止旧撤销快照、复制数据或原图合并把字段重新带回；其他接口扩展、模型、参数和生成结果保持原值。

### 结果正文富文本保存修复（2026-11-24）

`RichTextEditor.readTextNodeDraft` 在普通更新和中文输入结束时只读取 HTML；组合输入中间态不提交，仅聚焦不创建草稿。`buildTextNodeRichTextPatch` 向所选结果的 `text` 写 HTML；首次手写无选中结果时创建文本结果并选中，不再向 `prompt` 写正文。`useCommitTextEditing` 使用 `hasTextNodeDraftChanges` 比较实际要保存的字符串，避免仅改样式被跳过；后续按失焦保存要求取消实时回写，编辑期间仅保留本地草稿。现有 `resolveTextNodePlainText` 返回的是原始正文字符串，可能包含 HTML，不执行标签剥离。

| 边界与字段 | 类型、必填条件与约束 |
| --- | --- |
| 浏览器 `TextNodeDraft.html` | 必填 `string`，由 `editor.getHTML()` 取得；`editor.isEmpty` 时为 `''`；仅用于结果正文，不作为节点新增字段 |
| 保存卡片包 `nodeList[].data.nodes[].content.results[].text` | 沿用[当前结果定义](../../src/page/canvaspage/canvasContent.ts)的可选、可空字符串；首次非空手写创建 text 结果；已有结果只修改所选项，编辑提交 HTML，清空为 `''` |

例如浏览器草稿 `{ "html": "<p><strong>重点</strong></p>" }` 保存为所选结果的 `text: "<p><strong>重点</strong></p>"`。首次手写会创建结果身份；后续编辑复用它。示例仅展示变化字段，不是完整节点或保存请求；不改 inputs、节点身份、状态或 `textDocument`。

字段结构已对照 `src/api/canvasConfig.ts`、[模板核对依据](canvas-config.md#画布节点结构核对依据)和既有 text HTML 结果样例；`nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 的层级、类型及可空性保持原协议。本次请求当前模板被本机代理 `127.0.0.1` 拒绝连接，未核对在线响应。TaskNode 和 RichTextEditor 虽达到拆分检查阈值，本次仅调整既有草稿数据流，沿用 TextContent、编辑器和命令模块，没有新增独立 JSX 职责。

本次验证：`richTextDocument.test.tsx` 10 项与 `RichTextEditor.skills.test.tsx` 6 项全部通过，覆盖格式变化、所选结果与其他结果保持、HTML 回读、空串、中文组合输入及 Skill 菜单；后一个现有测试文件受 `.gitignore` 忽略，未强制添加。完整类型检查和 production 构建通过，构建保留既有超过 500 kB 的分包提示。独占生产预览的 `canvas-toolbar-smoke.mjs --text-try` 通过，检查仅加粗的实际 `nodes/save` HTML、刷新后的标题加粗 DOM、外部点击与两种键盘退出、全选退格清空保存与刷新，并确认生成提示词不变。初次运行被过时的 Entity 输入端口隐藏断言阻断，已按现有“可见但禁用”源码修正；清空场景使用真实键盘全选与退格。脚本语法和 diff 空白检查通过。业务 API 均使用隔离夹具，未验证真实后端保存或全量单测。

此前删除 textDocument 的验证使用已有图样例覆盖加载、缓存、旧快照保存及 JSON 重载，编辑器测试当时覆盖工具栏保留与回调仅携带纯文本。该次模板接口返回 401，未核对响应；字段依据为用户明确的接口约束、现有类型及[模板说明](canvas-config.md#画布节点结构核对依据)。

此前字段删除实测：文本、图文档、会话引用及真实 Tiptap 编辑器 6 个测试文件 92 项通过；共用图适配器、画布服务和卡片保存 3 个测试文件 44 项通过。类型检查当时被 `useChatReferences.test.tsx:7` 的 `PendingUploadsBar` 模块缺失阻断，未通过。未执行真实后端 save 联调。


本次正文与生成提示词分离验证：`richTextDocument.test.tsx`、`canvasGeneration.test.ts`、`function/actions.test.ts`、`CanvasTryActions.test.tsx`、`chatUserMaterials.test.tsx`、`canvasGenerationState.test.ts` 六个文件最终共 53 项通过（分批运行）；旧 text 夹具已调整为当前 inputs.prompt。生产构建通过，保留既有分包提示。隔离浏览器 `canvas-toolbar-smoke.mjs --text-try` 验证手写输入、自动保存、刷新、清空、Try 双击拦截、独立提示词、生成结果展示、刷新及编辑结果后的再次保存回读，全部通过。类型检查仍仅报告 `useChatReferences.test.tsx:7` 的 PendingUploadsBar 失效导入；部分本地测试仍受现有 Git 忽略规则影响。未执行真实后端生成／保存联调或全量单测；当前模板请求被本机代理拒绝，未核对在线响应。


文本生成成功时下方操作区自动关闭，失败保留供重试。文本右下角 `NodeResizeControl.onResizeEnd` 与方向键调整共用 `saveTextNodeResize`；该函数在微任务中调用 `silentSaveProject`，因为 React Flow 的 onResizeEnd 早于结束 dimensions 事件。统一保存器负责串行、去重、版本和失败提示，失败仍保留 dirty。实际请求为 `POST /asset/v1/flows/{flowId}/nodes/save`，卡片包中的 `size.width/height` 使用最终画布尺寸，拖动过程继续沿用既有自动保存订阅。

本次只增加状态收尾与尺寸保存触发，未新增 JSX 区域，沿用现有正文、操作区和缩放组件职责；不修改节点协议或草稿持久化边界。已对照 `src/api/canvasConfig.ts` 和既有 text 样例，当前 node-templates 请求仍因本机代理拒绝连接未取得响应，未完成在线核对。


本次收尾验证：`graphDocument.test.ts -t '文本尺寸限制、拖拽历史和保存重载保留实际外框'` 1 项通过、41 项未选中；生产构建和隔离生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过，覆盖生成成功隐藏操作区与 Try、真实鼠标拖拽、nodes/save 请求和持久化宽高增长及刷新回读，并回归手写和结果编辑保存。类型检查仍只报告既有 `useChatReferences.test.tsx:7` 的 PendingUploadsBar 失效引用。当前节点模板请求不可达，未执行真实后端联调或全量单测。


### 生成正文双击编辑的保存核查

生成结果预览双击经 TaskNode 进入 RichTextEditor；Try 展示时的双击拦截不影响已有生成结果。编辑器 onUpdate 只更新本地草稿，保持节点的结果与 inputs.prompt 不变。失焦、工具栏“保存”、Ctrl/Cmd+Enter 或 Escape 提交时，useCommitTextEditing 才将最后草稿写入所选结果并通过 silentSaveProject 保存；未修改正文或排版时不会重复写入节点。工具栏新增按钮复用项目 Button，固定在右上角；窄节点的格式按钮在左侧换行，保存按钮不随之下移。支持键盘聚焦与 Enter，鼠标按下不抢走正文选区。没有新增独立业务区域，沿用 TaskNode、TextContent、RichTextEditor 的现有组件边界。

此前核查确认了原编辑中防抖保存链路，相关浏览器检查当时通过；当前改为失焦或显式提交后保存，不再以该历史结果作为编辑期间发请求的验收依据。节点字段沿用既有 text 模板和 HTML 结果样例，本次当前模板请求仍被本机代理拒绝连接，未核对在线响应。

2026-11-24 失焦保存与按钮验证：富文本和真实编辑器 2 个文件共 17 项通过，类型检查、生产构建及脚本语法检查通过；构建仍提示既有大分包。独占生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过：手写、只改格式、修改正文各停顿 1 秒均无新增保存请求；点击外部、移出焦点、鼠标／键盘保存按钮及原有快捷键均提交 HTML 并经刷新回读；格式按钮和编辑器内焦点切换不触发提交，清空仍保存空串。已查看 `artifacts/canvas-action-bar/text-save-button.png`，较窄节点的保存按钮固定在工具栏右上角。无真实后端联调，未运行全量单测；真实编辑器测试文件仍受现有 `.gitignore` 忽略。此次仅改变既有草稿提交时机和工具栏布局，没有独立业务区域需要进一步拆分。


### 文本工具栏精简

移除截图指定的行内代码、代码块、链接、撤销、重做五个按钮，同时删除链接编辑表单、专用状态与样式。保留段落样式、加粗、斜体、下划线、删除线、无序列表、有序列表、引用和右上角保存按钮。仅收敛工具栏入口，既有 HTML 的代码与链接展示、编辑器原生快捷键、失焦保存和手动保存继续沿用当前实现，不改变节点字段或持久化格式。本次删除既有工具栏内容，没有新增独立 JSX 职责，沿用现有组件拆分。当前模板 GET 仍被本机代理拒绝连接，未核对在线响应。

本次验证：现有富文本与真实编辑器测试 17 项、类型检查、production 构建、`git diff --check` 均通过；构建仍有既有大分包提示。隔离生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过，回归编辑中不保存、失焦与按钮保存、HTML 刷新回读；已查看更新的 `artifacts/canvas-action-bar/text-save-button.png`，五个按钮已移除，保存按钮仍在右上角。未访问真实业务服务或运行全量单测。


### 手写正文与生成结果统一保存

“自己编写内容”的正文、格式、重新编辑和刷新均使用 `content.selectedResultId` 指向的 `content.results[].text`。旧实现写 inputs.prompt 而读结果 text，导致手写保存后空白；现已删除手写保存到 prompt 的分支及浏览器草稿 plainText。首次非空提交创建结果；后续只更新同一个结果，包括清空和再次输入。编辑中草稿仍留在本地，失焦、保存按钮和原有提交快捷键才写节点并保存。

| 字段 | 类型、来源与约束 |
| --- | --- |
| `content.selectedResultId` | 现有 `string / null`，首次非空手写提交后设为新结果 ID；再次编辑和清空保留该值 |
| `content.results[].id` | 必填非空 `string`；首次创建用户手写正文时使用已有安全 UUID 生成器；不复用节点 ID，不在输入过程中反复创建 |
| `content.results[].mediaType` | 现有结果类型枚举中的 `text`；手写结果固定为文本 |
| `content.results[].text` | 现有可选、可空字符串；手写创建及编辑时明确写 HTML 字符串；清空写 `""` |

首次提交后的 content 片段示例（虚构结果 ID，不是完整保存请求）：

```json
{
  "selectedResultId": "89a50fa5-728f-42aa-99a6-e994d87eeb10",
  "results": [
    {
      "id": "89a50fa5-728f-42aa-99a6-e994d87eeb10",
      "mediaType": "text",
      "text": "<p><strong>自己编写的正文</strong></p>"
    }
  ]
}
```

结果字段依据 [canvasContent.ts](../../src/page/canvaspage/canvasContent.ts)、[节点模板类型](../../src/api/canvasConfig.ts)和用户提供的空 results 保存请求。首次手写结果是本次用户创作的数据；不补造素材地址、资产 ID、状态或尺寸。nodeType、kind、source、groupId、position、size、status、connections、inputs 和节点版本保持原值；已有 content 扩展与其他结果完整保留，缺少结果容器直接报错。本次在线模板 GET 被本机代理拒绝连接，未取得当前响应；当前请求与节点样例的 null 尺寸等边界已用于定向验证。

历史仅写入 inputs.prompt 的内容不自动迁移：该字段也可能是真实生成指令，不能猜测为正文。正文展示仍不回退提示词；原值保持不变。手写结果创建后，上游引用和会话引用通过已有选中结果路径读取 HTML，无需新增协议或全局状态。RichTextEditor 只收敛草稿字段，没有新增独立界面职责，沿用现有组件拆分。

本次验证：`richTextDocument.test.tsx` 12 项与 `RichTextEditor.skills.test.tsx` 7 项共 19 项通过，完整类型检查、production 构建及脚本语法检查通过；构建保留既有大分包提示。单测以用户空结果请求的结构验证首次手写结果字段、null 尺寸与其他节点字段保持、JSON 保存回读、HTML 渲染、再次编辑及清空复用结果 ID、未选中结果和 content 扩展保留、空草稿不创建结果与缺少容器报错。独占生产预览 `canvas-toolbar-smoke.mjs --text-try` 通过，实际操作自己编写入口并检查 nodes/save 请求、保存后立即显示、再次编辑、刷新样式恢复、失焦二次提交、无修改不重复保存、清空恢复 Try 和原有生成链路。已查看 `artifacts/canvas-action-bar/handwritten-text-restored.png`。编辑中等待 1 秒仍无保存请求，inputs.prompt 全程不被手写正文覆盖。测试使用隔离业务接口，未验收真实后端；真实编辑器测试仍受原 `.gitignore` 忽略。

## 重新生成副本

生成来源的 text/image/video/audio 节点通过 `function/regenerate.ts` 调用 `canvasStore.regenerateNode`，在所继承上游的整体右边界外 80 个画布单位起排副本，无入线时才使用原节点右侧。新节点使用独立 UUID、版本 0 和空结果，保留当前名称、模型、模式、参数、提示词、Skill、外框、组归属及非素材扩展；具体清理字段与用户提供的当前模板依据见[重新生成字段规则](node-actions.md#重新生成复制空结果节点)。

原节点及原边继续存在，副本只连接原上游，不继承原下游；边 ID 新建，句柄和角色保留，仅按原相对顺序为副本入线编号。副本 `connections.outgoing` 为空，两端 connections 和保存基线一次同步，原下游引用及顺序不变。无上游时创建无连线的副本；原出线不参与复制或可连接性检查。组内副本使用相对坐标，组框按现有 contain 规则容纳；一次撤销移除副本和新增边并恢复组框。新节点单独选中并进入现有聚焦流程；不使用内部或系统剪贴板。复制事务返回新 ID 后即结束按钮动作，四类节点均等待用户手动发送；副本 idle 状态和空结果正常自动保存。刷新、撤销重做不触发生成，文本空结果副本重新挂载时回填已有提示词。手动发送失败保留副本，详见[副本手动发送](node-actions.md#副本手动发送2026-11-27)。定向验证覆盖四种类型、保存回读和撤销重做，入口见节点按钮说明。

视频编辑／延长沿用“原视频 → 新节点”的单条入线，原视频及其原有连线保留，新节点同样不连接原下游；引用来源与重新生成不同，详见[视频编辑与延长](node-actions.md#视频编辑与延长下游卡片)。本轮结构核对依据、测试结果与在线接口限制见[仅保留上游连线验证](node-actions.md#新节点仅保留上游连线2026-12-10)。

### 重新生成的快照保存时序（2026-11-25）

历史记录：2026-11-27 已取消重新生成后的自动提交，副本只进入普通自动保存。下述队列与快照能力仍由生成前审核等共用路径使用，重新生成按钮本身不再调用；现状见[手动提交边界](runner.md#手动重新生成的提交边界2026-11-27)。

`useCanvasAutoSave.ts` 使用 [canvasSaveQueue.ts](../../src/page/canvaspage/canvasSaveQueue.ts) 串行协调普通保存与重新生成快照。普通 `silentSaveProject` 保持原有语义，每一轮保存单独入队，调用者仍等待这一轮追加保存排空。重新生成走 `saveCanvasSnapshot(snapshot, submit)`，只等待自己的快照保存和生成受理，不等待随后入队的自动保存；若已有保存正在执行，仍先等待该项结束，以保持卡片包版本顺序。

点击时深拷贝当前画布的 nodes、edges 和名称，以既有 `saveProjectFlow` 差异保存链路保存，保证副本、两端连线及上游引用属于同一份快照；不是新增局部保存协议。保存期间的新编辑留在当前 Store，后续普通保存处理最新内容，快照保存不把旧图覆盖回浏览器，也不清除当前 dirty。保存成功并完成必要回读后，在同一队列工作中提交生成请求，直到生成接口返回 jobId 才释放后续保存，防止生成受理前上游引用被下一轮保存改写。仍需要本次实际保存和回读的网络耗时，没有并行跳过版本确认。

`saveCanvasSnapshot` 仅是浏览器函数，输入沿用 `SaveProjectFlowInput`，回调接收保存得到的 `FlowDto`；调用选项与提交展示状态均不进入节点、卡片包或后端 status。生成参数、取消和失败清理见[执行时序](runner.md#重新生成的提交状态与输入快照2026-11-25)。画布身份改变或卸载时，只移除当前实例登记的保存函数，同时释放订阅和防抖计时器。

## 删除引用与模型联动复查（2026-11-25）

节点已保存 `inputs.media_inputs` 时，删除入线或上游节点必须同时删除该来源的全部显式槽位，否则已删除素材仍会参与模型匹配，提交还会因缺少入线失败。`canvasConnections.ts` 在 `syncCanvasNodeConnections` 中按实际消失的 incoming 清理槽位，在 `maintainCanvasNodeConnections` 中按本轮确认删除的节点 ID 清理槽位。对应的提示词引用转成普通名称文字，运行态与已有 `graphNode.inputs` 同步。未加载的远端引用、仍有效的重复槽位和无关输入字段保留，不创建缺省 `media_inputs`，不修改版本、结果或尺寸。

通过剪刀删除连线或删除节点时，对应槽位清理沿用同一次 Store 历史记录。操作区随后根据剩余素材补选模型。撤销恢复原连接、槽位、模式与参数，重做再次清理。[断开上下游连线快捷键](#断开上下游连线快捷键)同步清理槽位且不支持撤销。普通角色／顺序调整不删除槽位。回归包含纯连接函数、真实 Store 删除、双槽位计数、节点自动切换和撤销重做，结果见[本轮模型复查](models.md#三处联动复查2026-11-25)。

本轮再次请求当前 `node-templates` 仍被本机代理拒绝连接（HTTP 000），依据 `src/api/canvasConfig.ts` 及既有真实模板核对 `inputs.mediaInputs` 数组和 `connections.incoming` 引用；只删除已确认不再关联的现有条目，不新增协议字段。text/image/video/audio/entity 的节点结构与 group 外壳均未改动，未宣称核对当前在线响应。

## 审核通过后的快照保存

需要人脸审核的节点也复用 `saveCanvasSnapshot`：点击时冻结请求和画布，真实成功标记同步合并到当前上游和冻结快照，审核全部通过后才将这份快照排入既有串行保存队列，保存回读只更新请求版本，随后提交。审核等待不占用保存队列；后续编辑留在浏览器，由原自动保存处理，不回灌旧快照。`CanvasApp` 在项目／画布切换或卸载时调用 `clearCanvasMaterialAudits`，释放所属审核控制器和内存结果；节点输入框的隐藏不触发清理。完整取消、字段和校验范围见[执行说明](runner.md#节点生成前人脸审核)。

## 离开画布时的浮层状态

`CanvasApp` 卸载时清除 `uiStore` 的 `activePanel`、`panelAnchorY`、`subflowNodeId`、`paramNodeId`、`preview` 和 `webcutVideoEditModal`，并调用插入菜单的 `closeMenu` 与通用弹窗的 `closeAll`，释放本次浮层的内容和回调。再次进入画布不恢复先前打开的面板、参数弹窗、媒体预览、视频剪辑或子流程编辑器；组件局部弹层随卸载自然销毁。AI 抽屉也不恢复打开状态，宽度偏好仍保留，详见[聊天说明](chat.md#抽屉开关的页面生命周期)。

这里只清理页面展示状态，不变更当前项目、画布内容、保存基线或聊天任务恢复记录，不涉及节点模板和持久化节点协议。页面已有较大组件，本次只增加页面级卸载清理，无新增独立 JSX 区域，因此未拆分组件。

本次验证：`useAiChatDialogController.materials.test.tsx` 的 8 项测试通过，覆盖抽屉旧记录和重新挂载；`git diff --check` 通过。`npm run typecheck` 未通过，阻塞点为未修改的 `chatMaterialEntrypoints.test.tsx:174` 对 `window.silentSaveProject` 的类型访问（TS2339）。未执行浏览器路由往返、各弹窗逐项实测或真实接口联调；浮层清理经源码核对。

节点审核部分失败时，已成功的来源仍通过普通静默保存持久化，不提交生成；目标或引用节点被删除时取消未完成审核，避免旧快照重新保存被删除的来源。登记字段更新不增加撤销步骤，保存版本仍由原卡片包回执推进。字段与验证范围见[审核成功回写与保存](runner.md#审核成功回写与保存)。


## 新增入口复核补充（2026-11-25）

各新增写入点复核补齐了远程帧预下载、模板动态加载和剪贴板读取的跨画布检查；节点派生连线原子创建，组复制、异步结果历史和 Job 重做续接均有回归覆盖。节点动作整图新增也经过共用放置，等待期间发生业务编辑时拒绝覆盖。当前规则及验证见[新增入口全面复核](canvas-node-placement.md#新增入口全面复核与修复2026-11-25)。

### 左下角操作条参考图样式

`CanvasToolbar.tsx` 与 `canvasToolbar.less` 将上传／添加入口移至 Logo 右侧，沿用原上传、添加、只读禁用和 Escape 行为。按钮保留中文无障碍名称，添加按钮增加可见文字。此次仅调整展示和浮层定位，不涉及节点字段、创建逻辑或保存协议；组件保持现有独立职责，无需进一步拆分。

验证：类型检查、生产构建和差异空白检查通过；构建保留现有大分包提示。复用现有隔离接口夹具，在 Edge 的 1280／390／320px 视口检查 Logo 尺寸与同高对齐、工具条不重叠、添加点击、菜单边界及 Escape 关闭，均通过，截图位于忽略目录 `artifacts/toolbar-layout/`。完整 `canvas-toolbar-smoke.mjs` 在既有 Entity 输入端口可见性断言处失败，未宣称整套通过；未联调真实后端。本次仅修改界面展示，未核对节点模板在线响应。


## 节点右键菜单

[CanvasNodeContextMenu.tsx](../../src/page/canvaspage/components/CanvasNodeContextMenu.tsx) 独立管理右击目标、菜单展示与操作派发；`Canvas.tsx` 只接入 React Flow 的节点右击回调及菜单挂载，不继续堆叠菜单 JSX。复用共用 DropdownMenu 的菜单项、禁用态、键盘导航及新增的可选坐标锚点；其他菜单缺省仍由触发器定位。

2026-12-18 外观同步上述参考页面的 `.canvas-ctx-*`：保留 196px 宽度，白底、12px 圆角、6px 内边距，无外框和 ring，投影为 `0 1px 2px rgba(30,40,60,.06), 0 10px 28px rgba(30,40,60,.14)`。选项使用 12.5px／500／`#1A1D23`、上下 7px／左右 10px 内边距及 8px 圆角；悬停和键盘聚焦背景为 `#F7F9FC`。快捷键为 11px／500／`#9AA3B2`，悬停不改色；禁用项为灰色且无悬停底色，删除文字为 `#D4493F`。内部分隔线保留 `#E4E8EE`。样式仅传入当前菜单，不修改全局 DropdownMenu 外观或动作权限。

- 菜单顺序：重命名、复制、粘贴、创建副本、分隔线、红色删除。Windows 显示 Ctrl，macOS 显示 ⌘，删除提示 Del。
- 右击未选中节点切换选区并清除旧选中边；右击已选中节点保留多选。多选时禁用重命名。普通任务节点和组节点调用现有名称编辑；右击 Entity（运行态 `data.kind === 'entity'`）时直接隐藏“重命名”项，其他四项保留；输入／输出节点不新增名称编辑。
- 右击目标处于 `submitting`、`queued` 或 `running` 时不打开节点菜单，也不切换原选区；范围与节点生成遮罩一致。已打开的目标进入这些状态时立即关闭菜单，执行动作和延迟进入重命名前也重读状态。接口 `generating` 经现有投影映射为运行态 `running`；任务结束后可重新右击。此限制针对右击目标，不扩展改变现有键盘操作或其他选中节点的规则。
- 输入框、提示词和富文本保留原生文字右键菜单。节点菜单和空白新增菜单互斥；目标消失、选区变化或切换项目／画布时关闭。Escape 只关闭菜单，保留选区；执行后焦点返回可聚焦的画布容器，重命名由节点输入框接管焦点。
- 菜单粘贴只消费 Store 内部节点剪贴板，没有节点快照时置灰，不读取系统图片或工作流 JSON。现有键盘粘贴优先级不变。内部粘贴左上角对齐打开菜单时冻结的画布坐标，不使用菜单项点击位置。
- `duplicateSelected` 与 `pasteFromClipboardAt` 通过 `insertGraphCopy` 新建身份、归零版本、清理运行身份并映射内部引用和边，保留结果且不启动生成。副本放在选区边界右侧 32 画布单位，单独组成员复制到组外，整组保持成员相对布局。
- 创建副本不调用 `copySelected`，不读写系统剪贴板，也不替换内部快照。副本和粘贴选中新节点，各自只新增一条撤销记录。删除沿用 `removeSelected` 的组成员、连线及迟到任务结果处理。
- 只读时仅允许复制；菜单执行时再次检查只读状态，Store 的内部粘贴和副本入口也有保护。上传和 Job 展示占位沿用不可复制规则。

节点结构依据：本次尝试 GET `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 000，未取得当前响应。按 [配置接口说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和已有样例核对 text/image/video/audio/entity/group；不新增节点协议字段，不写入 ports/ui。运行态选区、菜单坐标和编辑请求不进入节点持久化数据。


### 右键菜单验证（2026-11-26）

- `npm run typecheck`、`npm run build` 通过；构建仍有大于 500 kB 的分包提示。
- 定向单测共 40 项通过：`canvasStore.contextMenu.test.ts`（7 项）、`canvasStore.grouping.test.ts`（27 项）、`rename.test.tsx`（3 项）与 `KeyboardShortcuts.test.tsx`（3 项）。新增用例覆盖四类任务与 Entity 的副本身份、输入／结果保留、内部及系统剪贴板不变、整组成员／连线映射、单独成员脱组、只读和占位保护、精确粘贴及一次撤销。
- 独占 `127.0.0.1:8927/muse` 生产预览配合 `CanvasNodeContextMenu.browser.test.ts` 在独立 Edge 中通过，覆盖空剪贴板置灰、右击切换选区、先复制甲再创建乙副本后仍粘贴甲、固定落点、菜单改名与输入聚焦、Escape 保留选区、Ctrl+D、单选／多选删除与撤销、输入框原生右键及快捷键保护，无页面异常。菜单焦点在 Portal 卸载后恢复，避免随后撤销被忽略；浏览器用例先清除恢复后的多选再验证单节点改名。
- 浏览器用例需先启动生产预览，再设置 `WEB_BASE` 并执行 `node node_modules/vitest/vitest.mjs run src/page/canvaspage/CanvasNodeContextMenu.browser.test.ts`；未设置时跳过，普通单测不启动浏览器。本次新增 `*.test.ts` 遵循仓库忽略规则，属于本地验证文件，未强制纳入 Git。测试夹具不代表最新接口响应，未验收真实后端保存、全部节点的浏览器外观或系统图片／JSON 粘贴。
- 沙箱内 Vitest 曾被 esbuild `spawn EPERM` 阻止；按权限流程在沙箱外运行已安装工具后通过。初轮新增组测试缺少连线 role/order，补齐既有协议后通过。


### 运行中节点菜单拦截验证（2026-11-26）

`CanvasNodeContextMenu.tsx` 复用现有节点运行态字段，不修改节点协议、生成流程或克隆逻辑。新增本地 `components/CanvasNodeContextMenu.test.tsx` 七项回归通过：提交／排队／生成中禁止打开且保持选区，菜单开启后的三种运行态切换自动关闭，恢复空闲可重开，以及旧事件节点与最新 Store 不一致时使用最新状态并关闭旧菜单。用例挂载真实菜单 Hook／Store 订阅，只替换浮层 UI 和 React Flow 坐标转换；不作为真实浏览器或后端验收。测试文件沿用仓库 `*.test.tsx` 忽略规则。

`npm run typecheck` 与 `git diff --check` 通过；本次未重复生产构建或浏览器回归。

本次模板接口 GET 仍返回 HTTP 000；状态依据为 `TaskNode.tsx` 的生成遮罩、`graphDocument.ts` 的 generating → running 投影及已有协议说明，未核对最新接口响应。


Entity 菜单项调整验证（2026-11-26）：仅按已有运行态 kind 控制右键菜单展示，不修改节点数据或标题双击入口。`CanvasNodeContextMenu.test.tsx` 共 8 项通过，新增检查 Entity 无重命名、其余四项保留以及普通节点仍显示重命名。类型检查通过；本次未重跑生产构建或浏览器验证。

## 同名引用编号（2026-11-26）

节点与首页、AI 抽屉复用 `nameChatMaterials`，按完整 name 精确判重和完整候选列表顺序编号，不删除扩展名、空格或改变大小写。`图片.png` 与 `图片` 属于不同组；两个 `图片.png` 插入为 `图片.png1`、`图片.png2`。候选和引用区保持原名，唯一名称不编号。

### 节点 @ 候选名称来源

`collectConnectedUpstreamAssetMentionRefs` 的 displayName、rawLabel 读取节点顶层 name 的运行态映射 data.label，不使用结果文件名或 Entity 内部业务名称。缺少字符串 label 时不生成候选，不以 ID 补名；TaskNode 保留完整名称。素材身份与地址仍读取选中结果或 Entity 主视图；候选按节点 ID 去重，共用 assetId 的不同节点保持独立。

### 节点同名标签插入与回读

`NodePromptReferenceEditor` 的原子标签显示完整编号名和缩略图，中文直接邻接标签也不丢失绑定。图片和 Entity 缺少缩略图时使用已有原图，视频缺封面仍显示图标。输入回调在同一次更新中提交 prompt 和 mentions，父节点将 mentions 映射到既有 mediaInputs；不把编辑器 JSON 或浏览器 sourceKey 写入协议。

## 节点提示词改用名称引用

正式素材统一由[节点 ID 校验](../../src/page/canvaspage/canvasReferenceId.ts)检查。加载、保存、清单落图、生成及任务回写均校验每个显式槽位。缺失、空白或类型错误直接报错，不根据名称、素材 ID、地址或顺序推断节点，不迁移旧数据。空白模板只在创建阶段清除占位槽位。

本次请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前响应。按[结构核对依据](canvas-config.md#画布节点结构核对依据)、[仓库模板](../../src/page/canvaspage/fixtures/node-templates.http.json)及导出的画布核对。文本、图像、视频和音频任务沿用各自的输入结构，Entity 与分组不添加素材字段。未调整节点结果、坐标、版本或接口字段类型。

画布使用 [CanvasMediaInput](../../src/api/canvasGeneration.ts) 表示一条素材引用。节点编辑与生成调用 [groupNodePromptMentions](../../src/page/canvaspage/nodes/function/nodePromptReferences.ts)，先将编辑器的 `sourceKey` 映射为来源节点 ID，再复用会话 [buildMuseRefs](../../src/page/canvaspage/chat/museRefs.ts) 校验名称并聚合所有位置。画布传 `media_inputs[].id`，会话 HTTP 层仍传 `muse_refs[].ids`。

| 字段 | 类型、含义与约束 |
| --- | --- |
| `inputs.prompt` | string，生成必填，按编辑器原文保存 `@完整名称及编号`，不裁剪空白。与绑定一起更新 |
| `inputs.media_inputs` | `CanvasMediaInput[]`，模板可省略，生成必填，无参考时为 `[]`。同一来源重复 @ 只占一条，首尾帧等不同业务槽位仍独立 |
| `media_inputs[].id` | 必填非空白 string，无默认值，使用真实来源画布节点 ID 原值。同名或共用 `asset_id` 的不同节点分别绑定 |
| `media_inputs[].type` | 必填 string，`text`、`image`、`video`、`audio` 或 `entity`，发送时与上游 kind 校验。文本参考不生成素材标签 |
| `media_inputs[].name` | 必填非空 string，允许重复。绑定时为 @ 后的完整名称，包含编号及扩展名。未绑定的显式槽位保留原名，即使与标签同名也不改写 |
| `media_inputs[].range` | 可选 `[number, number][]`，无默认值。按起点升序保存全部 UTF-16 `[start,end)`，含 @，不含尾随空格。仅一次也为二维。无定位时省略，空白模板的 `null` 占位在创建时清空 |

例如 `😀@图片2生成` 保存 `{id:"node-B",type:"image",name:"图片2",range:[[2,6]]}`。删除排在前面的同名 node-A 后，关闭编辑器、保存刷新再打开，仍通过 node-B 恢复为 `😀@图片1生成`，不能绑定到新列表中排第二的 node-C。来源重命名、列表变化和发送前同步均使用相同身份映射；发送副本重新计算最终 prompt 和范围，不修改原素材。

删除来源或断开入线时，`canvasConnections` 先将该来源所有 @ 标签降级为普通名称文字，再删除槽位并同步其余绑定范围。清理与断线在同一次图更新中完成，撤销规则取决于[断线入口](#断开上下游连线快捷键)。未加载的远端槽位保留，来源暂不可用时不借用其他同名节点。

文本操作区的生成提示词和素材绑定与手写正文分开。空结果或已有内联 Skill 的文本节点在挂载时恢复草稿，发送时 `mediaInputsDraft` 和 `promptDraft` 一起进入请求快照。媒体节点使用 `inputs` 保存回读。副本复制保留引用的规则见[重新生成](node-actions.md#重新生成引用绑定修复2026-11-27)。

同一图片在 Skill 两侧各出现一次，保存和生成均保留以下输入片段。素材计数仍为一张，Skill 单选规则不变。

```json
{
  "prompt": "@图 /带货 @图",
  "media_inputs": [
    { "id": "node-A", "type": "image", "name": "图", "range": [[0, 2], [7, 9]] }
  ],
  "skill_refs": [
    { "key": "sell", "name": "带货", "range": [[3, 6]] }
  ]
}
```

回读时按每个位置恢复独立标签。同名编号变化会同步更新所有标签、后续位置及 Skill 区间。任务回写保护见[保存身份与最终正文同步](runner.md#保存身份与最终正文同步2026-11-26)。

编辑器根据 `media_inputs[].id` 查找对应来源节点，再逐段核对 `range` 是否覆盖原文的 `@名称`。没有绑定的 `@名称`、`@资产ID`、`@节点ID` 均保留为普通文字。即使只有一个候选，也不自动关联。候选编号用于区分正文标签，生成请求按节点 ID 区分同名素材。

例如，两张同名图片都已连线，只有第二张在正文中被引用。第一张保留原名，第二张的编号和定位随正文保存。

```json
{
  "prompt": "参考 @图片2",
  "media_inputs": [
    { "id": "node-A", "type": "image", "name": "图片" },
    { "id": "node-B", "type": "image", "name": "图片2", "range": [[3, 7]] }
  ]
}
```

删除一次 @ 只移除该位置，删除最后一次时保留素材并省略 `range`。断线清理也作用于文本操作区独立草稿，发送前再依据最新 incoming 排除已断开的绑定，避免副作用尚未提交时发送过期草稿；手写正文仍不修改。自动编号通过 preserveHistory 更新派生状态，不增加画布撤销步骤或清空重做栈；三个入口共用 syncChatEditorDocument 原位同步标签属性，必要时只替换正文差异，事务不写入编辑器历史。只读状态切换也不触发正文更新。

### 结构核对与验证范围

本次节点引用调整请求测试环境 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前模板响应。依据[配置接口说明](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)、[模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)和用户提供的画布导出核对任务输入与连线。text、image、video、audio 的空引用占位与实际提交数组分开处理，Entity 使用来源节点 ID，组壳不参与引用。没有调整节点类型、来源、版本、组归属、坐标、尺寸、状态、连线、结果或持久化格式。生成验证见[节点名称引用的请求定位](runner.md#节点名称引用的请求定位)。

2026-12-15 通过本地代理请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 401。已对照[模板快照](../../src/page/canvaspage/fixtures/node-templates.http.json)、[配置类型](../../src/api/canvasConfig.ts)、[模板核对依据](canvas-config.md#画布节点结构核对依据)及用户提供的「视频-10」和上传图片样例。text/image/video/audio 模板为 task/generate，Entity 为 task/entity，组壳保留在 group_data。本次仅修改素材正文范围，节点身份、版本、组归属、布局、状态、连线及各类选中结果结构保持原样。二维格式依据用户确认的会话规则，快照的空槽及历史一维样例均不能证明线上支持。验证范围见[重复引用检查](../engineering/development.md#画布素材二维引用验证)。

本次检查了 TaskNode、PromptSection、TaskNodeBottomPanel 和编辑器的拆分机会：只补齐现有回调链的数据，没有新增独立界面区域；转换逻辑集中在 nodePromptReferences.ts，保留焦点、Portal、键盘、审核和发送时序。验证结果见[专项验证](../engineering/development.md#节点--缩略图专项验证)。

## 节点引用缩略图核查

正常插入、保存后回读、中文邻接和删除前方同名来源使用独立 Edge 的 `canvas-toolbar-smoke.mjs --reference-thumbnail` 检查；同一专项也验证 AI 抽屉无缩略图时原图回退及 Chat 请求名称和范围。夹具采用共用 assetId 的不同节点，避免只靠不同素材 ID 掩盖串绑问题。截图与执行结果见[专项验证](../engineering/development.md#节点--缩略图专项验证)。


## 画布只读小锁

右下角 `CanvasViewportToolbar.tsx` 在“自适应画布”和“缩小”之间提供只读切换：默认开锁图标，提示“切换为只读”；开启后仅切换为闭锁图标，不显示文字、不改变背景及图标颜色，提示“恢复编辑”，用 `aria-pressed` 表达状态。复用现有 ActionBar 和 Tabler 图标。按钮属于现有视图工具栏职责，无需新增包装组件。

状态复用 `uiStore.viewOnly`，仅存在于当前浏览器运行态，不写节点、卡片包或后端权限。刷新、切换项目或画布身份恢复可编辑；同一画布名称更新不解除只读。切换时保留视角，收起编辑面板、新增菜单和连线手势，并清除选中态。平移、缩放、小地图及已有媒体查看能力保留；节点拖动、编辑、上传、新增、连线、删除、打组、整理、撤销重做及新生成禁用。快捷键和 Store 用户命令同时保护；加载、版本回写和后台任务同步保留。已有大组件仅补充切换清理，没有新增独立业务区域。

聊天发送及重试受只读控制，发送准备完成后再次检查状态；已提交任务继续查询、更新结果，不因本地锁定丢失结果。尚未恢复的失败查询沿用原恢复策略，只读时不主动重建失败占位。

结构依据：本次请求当前节点模板接口连接失败（HTTP 000），未核对最新响应。依据 `src/api/canvasConfig.ts` 和本仓库已有模板／Job 样例核对；本次不修改 text/image/video/audio/entity/group 的字段、层级、类型、结果适配或持久化协议。只读为前端防误操作能力。

验证：TypeScript 检查通过；视图工具栏 2 项、快捷键 5 项、Job 97 项、聊天发送 44 项，共 148 项定向测试通过。覆盖锁按钮顺序与状态、关闭编辑面板、切换画布复位、删除／撤销保护、只读期间已受理任务回写和聊天回归。新增工具栏测试及现有 Job 测试受仓库 `*.test.ts(x)` 忽略规则影响，仅为本地验证文件；已跟踪的快捷键测试照常更新。真实浏览器检查因 Chrome 调试配置目录被占用而未执行；未执行生产构建或真实后端联调。

右下视图按钮依次为“一键整理 → 自适应画布 → 小锁 → 缩小 → 缩放比例 → 放大”。一键整理复用已有 `onOrganize` 布局与自适应回调，只读或接口明确禁用整理时按钮禁用。小锁保持 28px 图标按钮，覆盖共用按钮的 pressed 配色，仅通过图标、提示和 `aria-pressed` 表达状态。本次仅调整现有工具栏，无新增独立区域，无节点结构变更。

本轮工具栏调整验证：TypeScript 检查与工具栏 2 项定向测试通过，核对整理入口顺序、小锁切换无文字及只读时整理禁用；未执行真实浏览器视觉验收。

## 安全声明清理补充（2026-11-27）

本节记录首轮清理；其中暂存的计算链、回调和组件样式属性已在[二次核查](#剩余声明二次清理2026-11-27)继续收敛，首轮验证数保持历史原值。

`TaskNode` 删除未消费的 Store 订阅、样式常量、锚点提示派生文本、未调用的私有提示词提取函数和弹窗打开回调，以及读写两端均闲置的 `scale`／`compareOpen` 状态。`sampleCount` 只移除未使用的 setter 绑定；反推和拼图预览只省略未读取的状态值，原有状态 Hook、setter、异步预览、Effect 和清理顺序继续保留。`CanvasApp` 不再订阅未使用的 `addNode`，`Canvas`、`SchemaNodeControls` 和上游引用模块清理未使用导入或类型。

自定义 Hook 返回值、`materials`／`productionMeta`／`availableImages` 的计算链、组件业务参数和跨文件导出尚未完成副作用或对外契约核查，本轮保留。大型组件本次只删除局部声明，没有增加或搬移 JSX、事件职责和状态边界，因此不另行拆分。实际验证统一记录在[安全清理验证](../engineering/development.md#安全清理未使用声明2026-11-27)。

本次当前模板 GET 因本机代理拒绝连接返回 HTTP 000，未取得最新响应；对照 `src/api/canvasConfig.ts` 与[已有模板依据](canvas-config.md#画布节点结构核对依据)，text/image/video/audio/entity/group 的字段、类型、结果适配和持久化结构均未调整。

## 首轮闲置声明清理

`CanvasInner` 移除无人读取的 `load`、`setActivePanel`、`setPanelAnchorY` 订阅，以及 `longSelect`、`downPos`、`timerRef` 状态／引用；Store 对应能力继续保留。`canvasStore.ts` 删除未调用的 `readNodeStyleRecord`、`parseMaybeJsonValue`、`readNumericField`、`readOptionalNumericField`、`toNodeRect`，删除无导入方的 `workflowMeta.ts`，不改变图加载、布局、保存或接口字段。此次只移除闲置声明，没有新增界面职责，因此保留现有组件拆分。

模板依据：本次 GET `https://client-gw.mesocial.cn/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 000，未取得当前响应；沿用 `src/api/canvasConfig.ts` 与[已有模板说明](canvas-config.md#画布节点结构核对依据)。本次不调整六类节点的字段、类型、适配或持久化结构，不能据此声称已与当前接口核对一致。

验证：TypeScript 类型检查通过；聊天工具卡、用户素材、画布插入、打组和生成相关 6 个测试文件共 143 项通过。生产预览成功加载画布，但现有 `canvas-toolbar-smoke.mjs:1275` 要求无输入连接许可的 Entity 端口可见，与 `TaskNodeHandles.tsx` 根据 `connection_rules` 隐藏端口的行为冲突，冒烟未通过；本次未改端口实现、配置或该脚本，未完成全量浏览器回归。

## 剩余声明二次清理（2026-11-27）

TaskNode 的占位文案只依据当前目录和节点 inputs，移除无用的 collectCanvasMaterials 调用及额外画布订阅；getNodeProductionMeta 与 allImages／availableImages 均只生成未消费的值，删除局部计算，保留其他调用方使用的共用函数。移除 6 个仅创建未调用回调的 Hook 及其独占的闲置状态／订阅；系统提示词回填、锚点草稿同步、反推及拼图异步预览继续按原顺序运行。拼图候选计算删除后仍保留失败图片剔除和异步状态更新，不删除相关 Effect。

图片和视频正文保留现有 DOM、样式、选中、拖动与播放逻辑，只删除以下内部组件属性及调用方传值：

| 组件 | 原属性 | 原类型与约束 | 当前状态 |
| --- | --- | --- | --- |
| ImageContent | nodeShellText、subtleOverlayBackground | 必填 string，无默认值 | 从组件属性类型、解构及 imageProps 传值中移除，组件原来未读取 |
| VideoContent | mediaFallbackText | 必填 string，无默认值 | 从视频组件及调用方移除；其他弹窗仍消费同名颜色变量，继续保留 |

这些是浏览器组件属性，不是接口节点或持久化字段。PromptSection 只移除未使用的 mirrorRect 测量，紧随其后的 marker.getBoundingClientRect() 仍完成布局并取得光标坐标；隐藏镜像创建与移除不变。nodeSizes 的私有 getNodeMediaSize 去掉未使用的 mediaType 参数，外层继续仅对 image/video 分支读取当前选中结果尺寸。

本次没有新增或搬移连续 JSX、状态区域或独立交互职责，已检查大组件拆分机会，保持现有组件边界。当前模板接口 HTTP 000，未核对最新响应；六类节点结构与结果适配未改。保留原因及验证详见[二次核查记录](../engineering/development.md#剩余未使用项二次核查2026-11-27)。


### 图片视频阶段尺寸（2026-11-27）

本节为历史记录，当前展示规则见[图片和视频等面积展示](#图片和视频等面积展示)。

2026-12-15：以下是原阶段规则的历史记录；已挂载图片／视频的重新生成、预览加载和失败现在遵循[高度保持规则](#图片视频生成与预览高度保持2026-12-15)。上传占位、素材结果和持久化边界保持原约束。

2026-12-14 更新：文件上传占位在上传申请前复用本地元数据按素材比例撑高，再执行整批布局；未知宽高仍为 460×360。此例外仅用于临时上传占位，生成空节点与 Job 占位保持原规则；成功后按服务端节点原位替换。字段边界、公式、验证与当前接口核对限制见[上传占位按素材比例预布局](canvas-node-placement.md#上传占位按素材比例预布局2026-12-14)。

本次涉及 `nodeSizes.ts`、`TaskNode.tsx`、`ImageContent.tsx`、`VideoContent.tsx`、`graphDocument.ts`、`canvasResourceNodes.ts` 和 Store 的 `enforceNodeSelectability`。仅调整已有容器、阶段判断与外框测量约束；已检查大组件拆分机会，没有新增独立业务区域，保留现有媒体组件边界。固定态和自然态均不修改素材身份、像素元数据、生成参数或保存尺寸。

协议依据为 `src/api/canvasConfig.ts`、[模板说明](canvas-config.md#画布节点结构核对依据)、[三接口对照](canvas-image-node-interface-comparison.md)及已有真实上传／转换样例。text/image/video 的 nodeType、kind、source、groupId、position、size、status、connections、inputs、content 和结果字段保留原层级与类型；上传 `status:{}`、零像素尺寸、转换可空布局和空模板占位不被展示尺寸补齐。`mediaProcessing`、`fixedMediaSize`、`autoWidth` 为组件参数／计算结果，不写入接口、节点 inputs 或卡片包。当前模板 GET 被本机代理拒绝（HTTP 000），未取得当前响应；未调用真实上传、转换或付费生成服务。

验证：10 个定向测试文件共 160 项、类型检查、生产构建及隔离浏览器的阶段尺寸／生成失败专项通过；新建、上传等待、提交、生成、完成、保存回读均已覆盖。命令、范围及限制见[阶段尺寸验证](../engineering/development.md#图片视频阶段尺寸验证2026-11-27)。

## 音波播放器与公共功能边界（2026-12-05）

`AudioContent.tsx` 保留空态与播放器切换，`AudioPlayer.tsx` 负责固定装饰音波及底部控制行：当前时间靠左、播放／暂停按钮居中、总时长靠右，不显示时间分隔斜杠。2026-12-14 按用户确认方案增加圆角底板和独立播放进度竖线，空态与有数据态统一为 460×220；仍不提供音波点击／拖动定位、音量滑块或静音按钮。真实音波下载／解码模块 `audioWaveform.ts`、对应采样测试与旧 `audioContent.less` 保持删除。节点标题、类型图标、工具栏、右键菜单、下方操作区、连接点及保存实现保持原样，进度展示留在已有独立播放器内。

固定资源为 [canvas-audio-wave.svg](../../public/canvas-audio-wave.svg)：600×80 viewBox，60 条均匀间隔的紫色（#9270FF）圆头竖条，线宽 5；开头五条高度为 14、34、20、46、28，围绕 y=40 居中，形成短长交错的起伏轮廓。按用户新参考图调整为遍布整条音波的不规则高低起伏，替代原先两端渐弱的细密轮廓。图片一开始就展示，播放、暂停及切换资源均使用同一图形，不显示实际振幅或动态采样结果；2026-12-14 追加以分段透明度区分已播放与未播放部分，分界与独立红色竖线同步。图像设置空 alt、aria-hidden、draggable=false 和 pointer-events-none，仅作展示；它所在区域沿用公共节点的选择与拖动，不接管进度定位。现有创作档案的 `sound-wave.svg` 保持原样。

只有播放按钮使用 `nodrag/nopan/nowheel`，复用 `onRequestSelect` 与 `stopNodeContentModifierEvent` 处理主键选中和 Ctrl／Cmd／Shift 多选；仅按钮的空格、Enter 激活键不向画布传播。只读时仅按钮保留 pointer-events-auto，节点仍不可选择或拖动。播放使用原生 HTMLAudioElement、项目 Button 与 Tabler 图标；`preload="none"` 保留，打开画布不自动播放、不预取媒体元数据，也不额外 fetch 音频。未知时长显示 `--:--`，播放失败可重试，音频结束后可重播。

| 数据边界 | 来源与约束 |
| --- | --- |
| 组件输入 | `url: string` 来自选中音频结果 `http_url`；`title?: string \| null` 来自 `name`，仅用于无障碍名称；`durationSeconds?: number \| null` 来自结果 `duration_seconds`，按一位小数展示总秒数，缺失显示 `--:--`；父级仍按 `media_type === 'audio'` 选择结果 |
| 浏览器播放状态 | `currentTime: number` 初始 0，来自媒体事件；playing／pending／failed 为初始 false 的局部布尔状态；总时长标签直接使用组件输入。进度线直接读取媒体元素 `currentTime / duration`，比例限制在 0～1，duration 尚非有限正数时停在 0；不缓存或回填媒体时长 |
| 装饰音波 | 固定 SVG 资源路径，非接口字段；两层共用同一图片，按浏览器播放比例裁剪已播放层，无峰值数组或节点进度字段 |
| 持久化 | 不新增或改写节点字段、content、inputs、status、size 或素材身份。URL 切换重新挂载播放器、暂停旧音频并重置局部状态；迟到 Promise 不更新卸载组件 |

本轮再次 GET `http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401（Token 无效），未核对当前在线响应。依据 `src/api/canvasConfig.ts`、[节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[三接口协议边界](canvas-image-node-interface-comparison.md) 检查 audio 的 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 与选中结果 `selected_result_id/media_type/http_url/name`，沿用已有结构、类型及可空值；静态图片与媒体事件不补写节点数据。真实服务联调仍不在本次验证范围内。

本轮验证：类型检查、`git diff --check` 通过；媒体工具栏 38 项与独立 Edge 浏览器 1 项共 39 项通过。实际检查固定 SVG 在播放前即显示、播放／暂停／切换后图形不变、进度与音量控件均不存在、无额外媒体 fetch、音波拖动只移动节点而不改变播放时间、播放按钮不拖动节点、Ctrl 多选、节点 data 不变、旧音频停止、失败可重试和只读试听／禁止拖动。截图 `artifacts/canvas-audio/node.png` 已复核；唯一网络错误为夹具主动返回的媒体 404，无未捕获页面异常。未重跑生产构建、全量测试、旧完整冒烟及真实后端联调。

参考图外观调整验证：本次仅修改固定 SVG 的路径、颜色与线宽，并同步上述资源说明；SVG XML、60 条路径与线宽检查及 `git diff --check` 通过，独立 Edge 音频节点检查 1 项通过，更新后的实际节点截图已复核。未改播放器或公共节点逻辑，因此未重复类型检查、全部单测及生产构建。再次请求当前节点模板仍返回 401，未核对最新响应。

### 已有音频紧凑高度（2026-12-05）

2026-12-14 更新：`nodeSizes.ts` 的 `getNodeRenderMetrics` 按 audio 类型统一返回 460×220，空态、未选中结果、缺少播放地址、上传／生成中、播放及失败状态均不改变外框。播放地址仍由 `AudioContent` 的现有条件决定是否挂载播放器，不从其他候选或浏览器状态补足。此前“有地址 220、空态 360”的阶段规则已被替换。

组件、图投影、Store 规范化及未测量时的布局估算复用这一入口，未修改公共节点组件或连接点规则。460×220 包含原有 28px 标题区；原音波大小、底部播放控件及内容内边距保持不变，底板与竖线见下节。没有新增音频手动缩放能力，Try 沿用已有高度限制和内部滚动。该修改仅为浏览器展示计算，不更改接口节点 size、content 或结果字段；保存仍使用原始 size，DOM 测量不会覆盖旧值。以下 2026-12-05 的阶段切换结果为历史验证，当前规则以本段及下节为准。

本轮 GET 当前节点模板仍返回 HTTP 401，未取得最新响应；按上述 `src/api/canvasConfig.ts`、节点结构与三接口协议说明核对 audio 的公共字段、当前结果及可空值。本次使用既有协议夹具验证展示高度和保存回读，不代表当前接口联调。

本轮实际结果：类型检查、`git diff --check` 通过；尺寸计算 2 项、图保存回读 2 项、独立 Edge 1 项，共 5 项定向测试通过，其余 56 项按名称筛选跳过。浏览器确认有音频时高 220px、移除地址恢复 360px、重新提供地址回到 220px，以及播放／暂停／失败时高度稳定；固定音波拖动、多选、只读试听与禁止拖动仍通过。`artifacts/canvas-audio/node.png` 已复核。没有重跑生产构建、完整测试集或真实后端联调。

开头竖条微调：仅将第一、第二条由 72／60 缩短为 14／22，后续 58 条、颜色、线宽及播放器行为不变。SVG XML 解析、总条数及未修改路径对比检查通过；本次为静态资源小幅调整，未重跑浏览器、类型检查或构建。

### 音频统一尺寸、波形底板与播放进度（2026-12-14）

本次保留 `public/canvas-audio-wave.svg` 原文件及原有 80px 展示高度、宽度、颜色、条形排列。`AudioPlayer.tsx` 在音波外增加定位容器，底板左右各向外扩展 12px、上下各 8px，使用 `rounded-xl`（当前主题 14px）；按用户追加要求，底色改为音波同色相 `#9270ff` 的 10% 透明度（`bg-[#9270ff]/10`），叠加在节点外壳上呈淡紫色。只叠加底板，不增加挤压音波的 padding。竖线宽 2px、高度与音波一致，使用红色 `bg-destructive`，无鼠标热区；波形区域仍由 React Flow 选择、拖动节点。项目当前固定浅色，未新增主题切换。

`playing` 事件启动 `requestAnimationFrame`，逐帧直接更新竖线位置，不触发画布 Store 或 React 逐帧渲染。暂停、缓冲等待、结束、错误和清空媒体时取消循环；媒体时间／元数据／定位事件同步位置，结束停在右端，再次播放沿用现有从头播放逻辑。资源地址切换或卸载时移除监听、取消动画并暂停旧音频。首屏仍为 `preload="none"`，竖线停在起点；接口总时长仅用于原标签，如真实媒体为 12 秒而接口为 80 秒，播放 6 秒竖线在中点，标签仍显示 `80.0s`。

尺寸计算统一来自 `nodeSizes.ts`，空态、上传占位、生成中及有结果均为 460×220；落点、分组边界和图投影复用该尺寸，协议 `size` 仍按原值保存。组件职责检查：播放器原有媒体状态与波形展示职责清晰，修改后仍低于拆分检查阈值，不触及大组件 `TaskNode.tsx`，不新增 Hook 或全局状态。

协议核对：本轮 GET 当前模板接口返回 HTTP 401，未取得最新响应；依据 `src/api/canvasConfig.ts`、`fixtures/node-templates.http.json` 的真实 audio 样例及[节点结构核对依据](canvas-config.md#画布节点结构核对依据)，检查 `node_type/kind/source/group_id/position/size/status/connections/inputs/content` 和结果字段的既有层级、类型及可空性。本次只读取既有 `http_url` 与 `duration_seconds`，媒体进度属于浏览器状态，不新增协议字段、旧字段回退或结果补值。

验证：`nodeSizes.test.ts` 11 项、`graphDocument.test.ts` 52 项、`mediaDuration.test.tsx` 10 项、独立 Edge 浏览器 1 项，共 74 项定向用例通过；TypeScript 类型检查通过。浏览器检查波形仍为 414×80、底板外扩 24×16、暂停在媒体中点为 50%、结束到 100%、重播从头开始、切换资源归零，以及 0.7 倍缩放定位、空态／完成态统一 220 高、Try 图标与按钮不重叠、公共拖动／多选／只读试听和失败重试。已复核 `artifacts/canvas-audio/progress.png`、`empty.png`、`empty-try.png`；媒体 404 为主动模拟失败，无未捕获页面异常。测试仍遵循既有 Git 忽略规则，未强制加入版本控制；未运行生产构建、完整测试集或真实后端联调。

淡紫底色追加验证：仅调整底板颜色及附近注释；既有独立 Edge 音频浏览器用例 1 项通过，已复核更新后的 `artifacts/canvas-audio/progress.png`，差异空白检查通过。波形资源、尺寸和播放逻辑未改，本轮未重复类型检查、完整测试或生产构建；当前模板仍沿用上文 HTTP 401 的核对限制。

进度线圆角追加调整：`AudioPlayer.tsx` 为红色竖线增加 `rounded-full`，上下两端呈圆头，保留 2px 宽度、原高度、颜色及移动逻辑。已核对样式类和中文注释并执行差异空白检查；本次仅修改圆角，未重复浏览器回归、类型检查或构建。

未播放音波透明度追加调整：保留原 SVG、完整尺寸和淡紫底板，未播放区域按用户最新要求使用 `opacity-50`（50% 不透明度），已播放区域保持原紫色与 100% 不透明度。两层复用同一 SVG，已播放层通过 `clip-path: inset(...)` 按进度裁剪，不改变图片宽度或竖条排列。`syncProgress` 在同一次更新中同步圆头竖线和图层裁剪，首屏／换资源时全淡，播放结束时全深；暂停和缓冲沿用现有清理逻辑，不新增计时器、媒体请求或持久化字段。本次仍属于现有播放器的波形展示职责，无需新拆组件。

透明度调整验证：独立 Edge 浏览器用例 1 项、TypeScript 类型检查及差异空白检查通过；已核对两层分别为 40%／100% 不透明度、同源同尺寸，0%／50%／100% 的裁剪边界及资源切换归零。原有播放、暂停、缩放、拖动、多选、只读和 Try 布局回归继续通过，已复核 `artifacts/canvas-audio/progress.png`。本轮模板 GET 仍返回 HTTP 401，未核对最新响应；未运行完整测试集或生产构建。

60% 不透明度追加验证：更新底层音波样式及既有浏览器断言，独立 Edge 用例 1 项通过，确认未播放层为 0.6、已播放层为 1，原进度与交互检查继续通过。差异空白检查通过；本次仅调整视觉强度，未重复类型检查或生产构建，上段 40% 为调整前的验证记录。

50% 不透明度追加验证：既有独立 Edge 用例 1 项通过，确认未播放层为 0.5、已播放层为 1；差异空白检查通过。同步更新了浏览器预期和业务约定，未重复类型检查或生产构建；以上 40%／60% 记录均为历史值。

### 音频底栏三列布局（2026-12-05）

`AudioPlayer.tsx` 底栏使用左右等宽、中间自适应的 Grid，当前时间左对齐、播放按钮水平居中、总时长右对齐；两侧文本长度变化不推动按钮。时间继续使用 tabular-nums，未知总时长显示 `--:--`，分别提供“已播放时长”和“总时长”无障碍名称。仅调整现有播放器底栏 JSX 和函数说明，无新增独立界面职责，不另拆组件；固定 SVG、220px／360px 外框、播放事件、按钮选区处理及持久化均保持原实现。

当前模板 GET 仍返回 401，未取得最新响应；本次只改布局，继续沿用上述现有节点样例、`src/api/canvasConfig.ts` 和结果读取边界，不新增或修改节点字段。

本轮独立 Edge 检查 1 项通过：实测底栏左右边界、按钮中心及总时长右对齐，并覆盖播放／暂停、时间更新、节点拖动与多选、失败提示、只读和空态高度切换。实际截图 `artifacts/canvas-audio/node.png` 已复核。浏览器的媒体 404 为失败用例主动模拟，无未捕获页面异常；未重跑生产构建或真实后端联调。

底栏布局本轮类型检查、UTF-8 与 `git diff --check` 通过。

开头起伏调整：最新轮廓采用 14／34／20／46／28 的交错高度，替代此前连续递增的开头；后续 55 条路径、颜色、线宽和交互均未改变。SVG XML、60 条总数及后续路径一致性检查通过，`git diff --check` 通过。本次仅调整静态 SVG 与说明，未重跑浏览器、类型检查或构建。
