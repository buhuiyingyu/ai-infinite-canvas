# 模型配置与节点能力

## 节点模型与生成参数弹窗圆角

[生成参数弹窗](../../src/page/canvaspage/chat/ChatComposerParameters.tsx)的时长滑杆仅在自身覆盖 `--primary` 与 `--ring`，首页、画布 AI 对话和节点共用[紫色滑杆样式](chat.md#生成参数线框按钮)。时长仍按模型目录档位选择并提交原始数值。

画布节点的[模型菜单](../../src/page/canvaspage/chat/ChatComposerModelMenu.tsx)和[生成参数弹窗](../../src/page/canvaspage/chat/ChatComposerParameters.tsx)外框统一使用 `rounded-2xl`（默认 16px）。仅节点参数入口覆盖 Popover 的默认圆角。首页和 AI 对话保留原有弹窗外框，三个入口的[参数选项样式](chat.md#生成参数线框按钮)一致。节点独立生成模式菜单保留原样。

本次仅调整展示样式。模板接口 GET 返回 HTTP 401，未取得当前响应。已对照 [模板说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和仓库内 `node-templates.http.json` 的图片、视频样例，未改动节点字段、参数读写或保存格式。

## 模型列表图标、亮点与悬停描述

首页、画布 AI 对话与节点下方操作区共用 [ChatComposerModelMenu](../../src/page/canvaspage/chat/ChatComposerModelMenu.tsx)。`ModelOptionContent` 左侧用 32px 底框居中显示 18px 模型图标，右侧首行依次显示模型名、非空标签与靠右的非空亮点。入口按钮跟随选中模型显示 14px 图标，未选中时使用原有方块图标。图标为装饰图片，保留按钮的无障碍名称与窄屏收起行为。

三处模型列表行共用 `system-ui, sans-serif`。各状态的标签、亮点和说明保持同一套排版，工具栏入口和生成参数弹窗沿用各自样式。

| 内容 | 字号 / 行高 | 字重 | 文字颜色 |
| --- | --- | --- | --- |
| 模型名称 | 13px / 20px | 600 | 默认和悬停为 `#1A1D23`，选中为 `#6B45E0` |
| 标签（如“新”） | 10px / 16px | 600 | `#0E9F5E` |
| 右侧亮点（如“最高 4K”） | 11px / 16px | 500 | `#9AA3B2` |
| 模型说明 | 11.5px / 16px | 400 | `#9AA3B2` |

未选中行使用白底，图标为 `#4A5160`，图标底框为 `#F2F3F5`。可用项悬停或键盘高亮时，行背景为 `#F7F9FC`，图标底框加深至 `#EBEDF2`。选中行由 `data-checked` 控制，使用 `rgba(128, 90, 253, 0.1)` 背景、白色图标底框与 `#7B5BFF` 图标，悬停或键盘高亮时保持选中色。三处入口按钮的模型图标均无独立底色、底框或额外内边距。

[节点操作区](../../src/page/canvaspage/nodes/CanvasNodeModelControls.tsx)的模型、模式和配置（生成参数）按钮分别跟随自身的 `aria-expanded`。弹层展开时，仅当前按钮的图标、文案和下拉箭头变为 `#7B5BFF`，关闭后恢复。单纯悬停、聚焦或已有选中值均不触发展开色。首页和 AI 会话的入口始终保留原图颜色，沿用原有的文字、箭头和按钮反馈。

外链图标继续使用原始 `img` 地址，`chatComposerToolbar.less` 对列表内图片按选中状态使用灰蓝或紫色滤镜，工具栏按钮仅节点模型入口展开时使用紫色滤镜。图标资源应使用透明背景，图片内自带的实色背景也会被着色。加载失败时通用 SVG 沿用对应入口或列表行的颜色。该调整不增加图片请求，也不改变目录字段、节点输入或保存协议。

模型菜单和[图片、视频生成确认卡](chat.md#生成确认卡的模型图标)共用 [ModelIcon](../../src/page/canvaspage/chat/ModelIcon.tsx)，直接请求目录给出的地址。地址缺失或图片加载失败时，当前图标位置显示通用 `IconCube`，保留模型可用性和原始 URL。图标组件按 URL 挂载，换到不同地址会重新加载。资源服务器需允许实际页面的来源。此前直连样例中的四个 SVG 均返回 403，错误说明为存储桶 Referer 限制。在 `localhost:8888` 和 `127.0.0.1` 的 Edge 中也未能加载这些图片，尚未验证部署域名的资源权限。

[菜单样式](../../src/page/canvaspage/chat/chatComposerToolbar.less)将弹层宽度限制为 340px，窄屏保留两侧空间，列表最多高 360px。每行固定 52px。普通项首行居中，悬停或键盘高亮时首行上移 8px，下方说明同步淡入，移出后收起。选中项保持浅紫底、紫色名称和展开的说明。行和图标底框的颜色过渡用时 180ms，文字动效用时 200ms，开启减少动态效果时直接切换。

说明区域紧接名称行，两行顶部相距 20px。超长文本保持单行省略。空说明不占位，名称保持垂直居中。

用户提供的 `/imagestudio/imgapi/v1/canvas/config/models` 快照版本为 `424a0c4e9f2d`，包含 1 个文本、10 个图片和 6 个视频模型。17 项均提供字符串 `icon` 和 `highlights`，文本模型亮点为空字符串。字段见[模型目录字段表](#画布模型目录接口)。模型目录仍存放在浏览器内存，展示字段不写入节点输入、保存数据或生成请求。素材可用性、目录顺序与选中参数规则不变。

本次节点模板 GET 返回 HTTP 401，未取得当前在线响应。依据[模板类型](../../src/api/canvasConfig.ts)、[节点核对说明](canvas-config.md#画布节点结构核对依据)和[仓库样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对文本、图片、视频与音频任务节点。菜单从模型目录读取展示数据，节点仍通过 `inputs.model.id` 关联模型，保留已有版本处理，不改节点结构与结果字段。

验证使用本地 `scripts/model-menu-appearance.browser.test.ts`（受 Git 忽略规则约束）。按节点操作区现有默认与悬停配色修正入口断言，分别检查三个入口的菜单字体、文字和图标颜色、说明展开、键盘高亮、切换选中模型与图标加载失败回退，另检查 320px 视口边界。隔离 Edge 中模型菜单和参数弹窗两个用例、80 项定向单测及排除测试文件的源码类型检查通过。使用本地目录样例，未验证线上图标地址的访问权限。

## 节点生成模式菜单排版与图标（2026-12-16）

`CanvasNodeModelControls.tsx` 的生成模式弹层按参考图调整为 212px 宽（窄屏仍受视口约束）、12px 外圆角、6px 内边距。标题为 12px 常规字重、`#9AA3B2`；选项为 13px、20px 行高、最小高度 32px、10px 圆角，左右内边距 8px、图文间距 10px，行间距保留 2px。无边框投影沿用 `canvas-controls-popup`。

专用 `canvas-capability-popup` 样式位于 `chatComposerToolbar.less`：默认文字 `#4A5160`，仅未选中的可用项 hover／键盘高亮使用浅灰 `#F7F9FC` 背景，文字与图标保持 `#4A5160`；可用选中项固定使用 `#EFE9FF` 背景、`#7B5BFF` 文字及 600 字重，悬停不改变选中样式。禁用样式同时匹配 `data-disabled` 和 `aria-disabled="true"`，优先于选中及聚焦样式：背景透明、文字和图标固定为 `#B8BECC`、字重 400，鼠标移入或键盘高亮均不变化；不显示勾选图标，不改变模式可用性和事件处理。

选中图标追加修复：`data-checked` 分支显式将直接子 SVG 及内部路径的颜色固定为 `#7B5BFF`，避免基础组件的后代聚焦规则令 active 图标变黑；后置禁用规则仍优先。隔离浏览器挂载真实 `CanvasNodeModelControls` 并加载项目样式，验证已选中的“全能参考”在鼠标移入和聚焦前后，可见模式图标及内部路径的 `color`／`stroke`、文字和背景均一致；禁用“视频延长”仍保持灰色，重复点击当前模式未触发选择回调。此处检查可见模式图标，不包含已隐藏的勾选指示器。`git diff --check` 通过，本轮仅修改样式，未重跑业务测试或真实生成。

禁用图标内部路径修复：基础 `DropdownMenuRadioItem` 的 `focus:**:text-accent-foreground` 会直接为 SVG 内部 `path` 设置颜色，原先只固定外层 SVG 的规则无法阻止路径变黑。因此禁用分支同时固定 `> svg *` 的 `color`，让线条的 `currentColor` 保持灰色；没有修改基础组件或可用项样式。隔离浏览器挂载实际 `CanvasNodeModelControls` 并加载完整项目样式，修复前确认禁用项聚焦后外层 SVG 为 `rgb(184, 190, 204)`、内部路径却变为 `rgb(24, 24, 27)`；修复后验证“视频编辑”“视频延长”的 SVG 及全部路径在鼠标移入、聚焦前后 `color`／`stroke` 均保持灰色，禁用项点击未触发选择回调。`git diff --check` 通过；未执行真实生成或完整画布联调。下述前两轮样式验证仅检查了 SVG 外层，未覆盖内部路径，不能作为该问题已解决的依据。

悬停与选中区分验证：Less 编译、`git diff --check` 通过；隔离浏览器加载实际编译样式，检查普通、选中和禁用三类选项的鼠标移入、聚焦及 `data-highlighted` 状态，仅普通项背景变为 `rgb(247, 249, 252)`，选中和禁用项的背景、文字、图标颜色与字重均不变化。本轮仅调整 CSS，未重跑业务测试或完整画布联调。

禁用态追加验证：Less 编译、`git diff --check` 通过；在隔离浏览器加载实际编译样式，对普通禁用项及选中后禁用项检查鼠标移入、聚焦和 `data-highlighted` 状态，前后背景、文字、图标颜色和字重均一致。该次仅为 CSS 状态验证，未重跑完整画布联调或业务测试；以下 14 项回归记录来自前一轮图标与排版调整。

按能力键映射语义图标：`text_to_video` 使用方框 T，`first_frame_to_video`／`first_last_frame_to_video` 使用叠层，`multi_reference_to_video` 使用方框加号，`video_edit` 使用摄像机，`video_extension` 使用向右延伸箭头；其他能力使用网格图标。此映射只影响展示，不新增模式或改名，名称、顺序、可用性、选择回调与默认参数仍由原模型逻辑决定；未新增底部提示文案。现有小组件内完成展示调整，没有新状态或独立业务区域，不涉及节点字段或协议。

下方模式入口复用同一份 `capabilityIcons` 映射，直接按当前 `selection.capabilityKey` 渲染图标，选中其他模式或外部恢复选择后随 props 同步更新，不维护额外状态。入口保留 14px 大小及原灰蓝色，图形和 1.6 描边与菜单对应；未映射模式沿用网格图标，选择和禁用逻辑不变。

入口图标同步验证：类型检查、现有 `CanvasNodeModelControls.test.tsx` 的 14 项回归测试及 `git diff --check` 均通过；源码核对按钮与菜单读取同一图标映射。本轮未进行浏览器视觉验收或真实接口联调。

验证：同步维护 `CanvasNodeModelControls.test.tsx` 中原先要求无图标的断言，现有 14 项回归测试通过，覆盖禁用、模式切换及参数类型；类型检查、`git diff --check` 通过。隔离浏览器挂载真实组件，验证五项图标、13px 字号、32px 高度、10px 圆角、鼠标移入触发的高亮及键盘聚焦配色、禁用项透明背景、选择回调和关闭菜单；使用模拟模型目录，未请求真实生成服务或进行完整画布联调。

## 节点模式与参数弹层外框（2026-12-16）

`CanvasNodeModelControls.tsx` 的生成模式菜单及 `ChatComposerParameters.tsx` 的节点参数弹层，统一添加 `canvas-controls-popup`；在 `chatComposerToolbar.less` 中与模型／聊天弹层共用无边框、无 ring 的两层投影。两处直接导入该样式，独立挂载也可生效。该公共类只覆盖外壳边框与投影，不匹配模型菜单选项的高亮规则。模式菜单后续排版见上节；参数按钮的描边、素材限制提示、弹层宽度、位置和滚动方式保持原样。

本次仅增加样式类，没有新增界面区域或状态，沿用现有组件边界；模式可用性判断、默认参数、回调和写入逻辑不变，不涉及节点协议字段。验证：类型检查、`git diff --check` 通过。隔离浏览器挂载实际节点控件，模式与参数弹层均无外框且投影一致，宽度分别为 200px／352px；模式选项原圆角、禁用状态、参数内部线框和素材限制仍保留，切换模式及修改分辨率回调正确，选择后／Escape 关闭正常。使用隔离目录，未连接真实业务接口或执行完整画布联调、生产构建。

## 节点模型菜单外观同步（2026-12-16）

节点操作区通过 `ChatComposerModelMenu.tsx` 复用模型列表，`display="node"` 弹层与首页／AI 对话共用 `chat-composer-toolbar-popup` 外框。组件直接导入 `chatComposerToolbar.less`，仅挂载节点菜单时也保留无描边的双层投影。下方为当时的同步记录，当前行样式见[模型列表图标、亮点与悬停描述](#模型列表图标亮点与悬停描述)。

只同步弹层展示，不更改触发按钮、节点参数弹层、模型目录、素材适用性、加载／禁用状态、选择回调、节点参数写入或保存格式；`display` 仍参与原有可用性校验。现有小组件职责明确，无新增业务区域或状态，不额外拆分。

验证：类型检查与 `git diff --check` 通过。隔离浏览器分别挂载聊天／节点模式的实际菜单，确认无边框、两层投影、标题和说明字号／颜色、10px 圆角、hover／键盘高亮及选中背景一致；不适用项仍禁用，Enter 选择可用项分别触发一次原回调并关闭菜单。样式仅由菜单自身导入，不依赖 AI 对话是否挂载。使用隔离模型目录，不涉及节点数据或在线接口核对，未进行完整业务画布联调或生产构建。

## 节点连线保留可用模型（2026-12-16）

节点操作区在连线、断线、引用增删或结果变化后，先检查当前模型是否仍支持最新素材。`CanvasNodeGenerationControls` 复用 `findModelSwitchSelection`：当前模式可用时保留模型、模式及用户参数；当前模式不适用时，按该模型模式菜单顺序选择首个可用模式，保留模型；只有当前模型缺失或所有模式都不适用时，才调用 `findAvailableModelSelection`，按既有全能参考优先和目录顺序跨模型补选。无模式图片模型直接校验根层 `materials`，不会因为目录前面存在其他可用模型而被替换。

数量、类型及总数限制仍以模型目录为准。全部模型不可用时保留已有选择，由原发送门禁阻止发送。只有模型／模式组合发生变化才写入目标层 `fixed/default` 参数；同一组合不写回。自动补选继续并入素材操作的撤销历史，运行／只读期间不写入，解锁后检查最新素材。删除原有节点素材签名 ref 后，重新挂载及撤销重做同样按当前选择可用性判断，无需额外持久化状态。首页和画布聊天仍沿用原素材变化全能参考优先规则，本次只调整节点协调入口。

生产代码仅修改已有协调组件，不新增 JSX、状态源或独立界面职责，无需拆分组件。继续由 `buildCanvasModelSelectionPatch` 写入既有 `inputs.model.id/capability/parameters`，保留 `inputs.model.version` 及其他输入；不新增或改变接口字段。当前 `GET http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前响应；核对依据为 `src/api/canvasConfig.ts`、[节点结构说明](canvas-config.md#画布节点结构核对依据)及 `src/page/canvaspage/fixtures/node-templates.http.json`。text/image/video/audio 的 `node_type/kind/source/group_id/position/size/status/connections/content` 和结果结构不变，Entity/group、上传转换与持久化适配不变；已有模板的占位值只在测试夹具中替换为测试节点身份、坐标、输入和图片结果。

新增 `CanvasNodeGenerationControls.connections.test.tsx` 通过真实 Store `onConnect`、节点操作区和既有模板结构回归：图片未超限保留模型及自选参数、超限补选、同模型模式回退、全不可用、版本保留、撤销重做、断线、运行锁与重新挂载。修复前图片及视频保留场景均失败，证明有效选择被覆盖。原 `CanvasNodeGenerationControls.test.tsx` 同步新节点策略，并纠正原有手选模式和 adaptive 展示的过时断言；不改变参数组件行为。测试文件沿用仓库 `*.test.tsx` 忽略规则。

实际验证：8 个 Vitest 文件共 94 项通过，分别为 `CanvasNodeGenerationControls.connections`、`CanvasNodeGenerationControls`、`canvasModelAvailability`、`CanvasNodeModelControls`、`useChatModelSelection`、`canvasConnections`、`canvasGenerationState`、`VideoGenerationMode`；使用 `node node_modules/vitest/vitest.mjs run <文件路径> --maxWorkers=1 --minWorkers=1` 执行。沙箱内 esbuild `spawn EPERM` 后，按执行权限流程在沙箱外完成测试。`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`git diff --check`、本次文件 UTF-8 及新增文档链接检查通过。该阶段未执行生产构建或浏览器拖线，后续浏览器结果如下；节点协议结论不代表已核对当前接口响应。

同日追加完整画布浏览器验收：`scripts/canvas-model-connection.browser.test.ts` 在独立 Edge 加载正式 `/design/studio`，通过真实菜单选择目录第二项模型，并将参数设为 `resolution: "2K"`、`aspect_ratio: "9:16"`、`quality: "fine"`。鼠标依次拖动三张图片来源的输出端口到目标输入端口：前两条连线均保留全部原输入及模型版本；第三张超过当前模型两张上限后，切换至支持三张的后备模型，采用其 `1K / 1:1 / standard` 默认参数。检查实际保存请求和回执后刷新，三条边、新模型及参数仍一致。

浏览器专项 1 项通过，包含五个阶段快照、3 次保存，页面异常与未配置请求均为 0。截图及原始记录位于 `artifacts/canvas-model-connection/` 的 `01-before.png`、`02-supported-1.png`、`03-supported-2.png`、`04-over-limit.png`、`05-reloaded.png`、`results.json`；已目视检查支持两张与超限后的截图。所有业务接口及模型上限为隔离夹具，不代表线上模型实际能力；再次匿名请求当前模板仍为 HTTP 401。本轮未改产品代码、未运行生产构建，也未调用真实保存或生成服务。脚本入口、隔离与执行方式见[节点模型连线浏览器验证](../engineering/development.md#节点模型连线浏览器验证2026-12-16)。

## 聊天工具栏模型与参数分阶段收起（2026-12-14）

`ChatComposerModelMenu.tsx` 与 `ChatComposerParameters.tsx` 的 `display="chat"` 入口保留自然文字宽度，移除共用 680px 收起断点，分别使用临时 DOM 属性 `data-toolbar-collapse="model"`／`"parameters"` 标记布局顺序。共享工具栏先将参数摘要收为图标，继续变窄才收起模型名称；变宽时先恢复模型名称，再恢复参数摘要。首页与画布会话共用，具体测量、验证范围见[输入工具栏发送按钮布局](chat.md#输入工具栏发送按钮布局2026-12-14)。

`display="node"` 不输出顺序属性，保留原有模型 220px／参数 240px 最大宽度和文字展示；菜单、模型选择、固定值、时长 -1、音频、禁用和提交数据均不变。本次仅维护既有展示职责，无需拆分组件，不涉及节点协议或字段。

## 手动切换模型保留模式（2026-12-03）

首页、画布聊天及节点共用 `canvasModelAvailability.ts` 的 `findModelSwitchSelection`：先按 `capabilityKey` 在目标模型中保留当前可点模式；模式缺失、当前入口隐藏或因素材限制置灰时，按该入口模式菜单的接口顺序选第一个可点项。手动切换不再优先全能参考，也不跨到其他模型。模式按钮与选择函数共用 `getModelSelectionReason`，数量、类型、总数及 Chat 的 `show_in_chat === true` 判断保持一致；节点仍展示全部模式。无可用模式时模型不可选；真正无模式的模型以浏览器空模式键读取根层限制及参数，不把全部隐藏的能力当成无模式。

`useChatModelSelection.selectModel` 服务首页和聊天，`CanvasNodeModelControls` 服务节点。模型发生变化时，即使模式键相同，也在一次已有状态更新内替换模型、最终模式和该层全部参数；`fixed` 优先于 `default`，保持 `false/0/null` 等 JSON 原始类型，缺少声明值不补首项，不继承旧模型的同名值或其他参数。重复选择当前有效模型／模式不重置已编辑参数。首页和聊天素材增删继续使用原有 `findAvailableModelSelection` 全能参考优先规则；节点先保留支持素材的当前模型，见[节点连线保留可用模型](#节点连线保留可用模型2026-12-16)。普通重渲染不覆盖有效手选。

浏览器选择的 `modelId/capabilityKey/values`（节点控件为 `parameterValues`）不新增协议字段。节点沿用 `buildCanvasModelSelectionPatch` 写 `inputs.model.id/capability/parameters`，保留版本和其他输入；无模式时省略 `inputs.capability`，无参数时省略 `inputs.parameters`。Chat 沿用 `generationOptions` 投影，无模式不发 capability。未改动 text/image/video/audio 的 node_type、kind、source、group_id、position、size、status、connections、content 及结果，也不涉及 Entity/group 或上传转换。HTTP 与运行态边界见[下划线协议](canvas-http-protocol.md)。当前本机服务的 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前响应；依据 `src/api/canvasConfig.ts`、[已有模板说明](canvas-config.md#画布节点结构核对依据)及既有样例验证输入适配，不能据此声称已核对当前后端模板。

浏览器验证发现保存适配会从原始节点补回已删除的模式与参数；现已同步修正 `fromReactFlowGraph`，这两个字段只以当前输入为准，其他扩展输入仍沿用原合并规则，见[保存可选输入](flows.md#模型切换后保存可选输入2026-12-03)。

本次界面改动只涉及已有事件处理，没有新增 JSX、状态源或独立界面职责；节点控件保留原 DOM、Portal、焦点、禁用与挂载生命周期，无需再拆组件。修改函数的中文注释同步更新。定向测试覆盖三入口真实控制器／菜单、同模式保留、缺失／置灰／隐藏回退、根层模型、全不可用、参数原子替换、重复选择、素材自动补选及运行锁；执行记录与浏览器脚本见[三入口模型切换验证](../engineering/development.md#三入口模型切换验证2026-12-03)。

## 下划线协议迁移（2026-12-03）

音频参数已统一为 enable_audio；已删除 PARAMETER_FIELDS 和反向映射，节点、目录、首页及会话按同一 key 读写。aspect_ratio、duration_seconds、resolution 及其他目录键直接使用。模型 require_face_audit 保留 requireFaceAudit 兼容，新字段 false 优先于旧 true。参数原值、模型切换及固定值规则保持不变。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

## 模型选项去除重复字段（2026-12-03）

`ModelOption` 只保留 value、label 和 model，`useModelOptions` 不再生成无人读取且与 value 相同的 modelKey。value 仍为接口模型 ID，label 仍为接口名称，model 仍保留原始目录对象；按节点类型筛选、图片编辑映射至 image、ID 匹配与目录订阅／清空行为不变。

此调整只涉及浏览器选项对象，不改变节点 `inputs.model`、持久化格式或任务接口 `extras.modelKey`。模型测试通过真实 Store、Hook 和匹配函数验证选择与原始模型对象；图片编辑调用链继续验证实际任务 modelKey 原值。验证结果见[执行入口收敛](runner.md#执行入口收敛2026-12-03)。

## 图片编辑与素材校验入口清理（2026-12-03）

图片编辑的 `usePoseSaved` 直接使用 imageModel，删除没有解析行为的异步包装及其单字段返回类型。保留一次 await 的微任务让出时机，再读取画布状态和发起任务；不改所选模型 ID、不补默认值。引用板上传处移除只原样抛错的内层 catch，上传失败仍进入原有外层中文提示及 finally 清理，不能继续提交任务或回写结果。

首页、聊天控制器及画布生成状态直接从 `src/lib/models/canvasModelAvailability.ts` 导入计数、范围校验及 MaterialCounts，删除聊天目录的再导出中间文件；媒体数量和模型／模式门禁保持不变。

旧模型包装测试迁移到 `nodes/function/image-edit.test.tsx` 的真实 Hook，覆盖原始／未知／空模型 ID、微任务时序、等待引用板、上传和任务失败、状态清理；普通生成的模型原值断言迁入 `runner/canvasMediaGeneration.test.ts` 的真实请求投影。公共目录订阅与素材上限测试仍保留。图片保存回归保留“等待前冻结锚点”断言，去掉对旧默认布局坐标的依赖。节点字段和转换回写不变，验证结果及模板获取限制见[本次入参核对](chat-request-payload.md#业务调用链清理与验证2026-12-03)。

## 模型标识闲置包装清理（2026-12-02）

上轮删除无调用的 `model-select.ts` 后，`getModelOptionRequestAlias` 已无消费者，本轮从 `src/lib/models/useModelOptions.ts` 删除该函数。当次模型目录映射、`findModelOptionByIdentifier`、图片模型解析和 `useModelOptions` 保持原实现（当前清理见上节），模型 ID、版本及参数不变。验证见[函数级冗余清理](../engineering/development.md#函数级冗余清理2026-12-02)。

## 选项名称、音频图标与时长单位（2026-12-03）

首页、聊天和画布节点共用 `ChatComposerParameters.tsx`：普通选项与摘要取匹配选项的 `options[].name`，参数标题取 `parameter.name`。`enable_audio` 的布尔原值在摘要中以 `IconVolume2`（true）／`IconVolumeOff`（false）展示；弹层选项、按钮的 `title` 和无障碍名称仍保留目录名称。非布尔值不转换成开关图标。`duration_seconds` 在摘要、滑块当前值和固定／离散选项名称后由前端补 `s`，例如名称 `5` 显示为 `5s`；数字和布尔类型的其他名称仍按字面文本渲染。

音频图标显式继承摘要文字色，覆盖节点操作区针对装饰 SVG 的浅灰色规则；开启和关闭两种状态均与旁边参数文字同色。

`aspect_ratio` 的 `adaptive` 原样展示对应选项的 `name`，不翻译或替换名称；首页、聊天及节点均展示该选项。`duration_seconds` 的 `-1`／`"-1"` 仍按 value 隐藏整个区域及摘要，不能因 name 是可读文字就重新显示。选中匹配、滑块数值、固定项判断及保存／提交仍使用原始 value，name 和 `s` 不进入参数状态。

固定值或已有值没有匹配选项时，不再将 value 合成展示名称；无名称的摘要省略、无匹配固定选项的控件不展示，原参数值不清除也不补值。参数协议和动态写入边界不变。已有比例绘制、参数控件及摘要职责可复用，本次未新增业务区域，无需进一步拆分组件。

此前直接展示 name 的版本通过 41 项定向测试、类型检查、生产构建及 13 个生产浏览器场景，历史结果见[模型参数浏览器验收](../engineering/development.md#模型参数浏览器验收)，不代表本次图标及单位修改的浏览器验收。本次只改展示，不改节点结构、默认值、保存与生成逻辑；当前本机代理的 node-templates GET 返回 401，未核对当前线上模板，沿用 `src/api/canvasConfig.ts` 与[既有模板说明](canvas-config.md#画布节点结构核对依据)。本次修改仍在已有参数摘要与控件职责内，无需拆分新的业务组件。

本次验证：`ChatComposerParameters.test.tsx` 与 `CanvasNodeModelControls.test.tsx` 共 26 项通过，覆盖音频开关图标及继承色、目录名称提示、时长 `s`、键盘选值与请求原始类型；测试文件沿用现有 Git 忽略规则。类型检查在沙箱内因内存分配失败退出，沙箱外运行同一 `tsc --noEmit -p tsconfig.json` 通过；`git diff --check` 通过。未执行本次生产构建或浏览器视觉验收。

## 画布动态参数完整读写（2026-12-02）

画布节点的画质、复杂度不保留、不提交，原因是参数读写和生成请求将四项字段映射当作白名单。现在 `canvasConfigRuntime.ts` 的创建、回读、选择写入，以及 `runner/canvasMediaGeneration.ts` 的请求投影均按当前模型／模式目录处理全部参数；新增目录参数无需添加前端字段分支。首页、聊天和节点继续共用现有参数控件，没有新增 JSX 区域或状态源。

| 数据边界 | 字段、类型与约束 |
| --- | --- |
| 模型接口 | `params[].key/name/options` 定义参数身份、名称和选项；`options[].value` 为原始 JSON 值，展示使用 `options[].name`；仅支持新选项结构 |
| 浏览器选择 | `parameterValues` 为目录键到 JSON 值的对象；仅从当前模型根层或选定能力层读取，不合并其他层 |
| 节点运行态及持久化 | `inputs.parameters` 为可选 JSON 对象。`enable_audio` 直接读写，无字段映射；`aspect_ratio/duration_seconds/resolution/quality/complexity` 与其他目录键原样保存 |
| 生成请求 | `CanvasGenerationParameters = Record<string, CanvasModelParameterValue>`；只发送当前目录声明且节点已有的参数，不补值、不传 `name/value` 选项对象、不带旧模型／模式参数 |
| 初始与切换 | 新建及切换模型／模式时优先使用该层 `fixed`，其次 `default`；没有声明的值不补首项。已有节点加载与提交不重置为默认值，固定参数沿用只读控件 |
| 值与特殊项 | JSON 的字符串、数字、布尔、null、数组及对象保持类型，包括 `0/false/null`。仅 `duration_seconds` 的 `-1` 或 `"-1"` 隐藏但仍原值保存／提交；其他键的 `-1` 不全局过滤。`adaptive` 在首页、聊天及节点均可展示和选择，仍按原值提交 |

示例为某目录声明 `quality/complexity/extra` 后的节点参数片段，不代表所有模型具有这些字段，也不是完整保存卡片：

```json
{
  "inputs": {
    "parameters": {
      "aspect_ratio": "9:16",
      "quality": "high",
      "complexity": "high",
      "extra": { "enabled": false, "count": 0, "items": [null, "0"] }
    }
  }
}
```

目录依据仍为下节用户提供的 `38f6563c1542`；本次当前 `node-templates` GET 因本机代理不可达返回 HTTP 000。节点结构依据 `src/api/canvasConfig.ts` 的 JSON 参数对象及现有模板／卡片样例，动态扩展按本次确认的参数方案实现；未核对线上后端的实际接收结果。仅扩展 task 的参数对象，节点身份、版本、坐标、尺寸、状态、连接、结果及 Entity/group 不变，也未修改上传转换边界。

保存时机保持现状：单独编辑操作区参数会标记待保存，不立即自动提交；节点移动等画布操作触发既有自动保存，发送也会先保存。刷新验证必须先等待保存成功，不将未保存草稿视为已持久化。

修复后 9 个定向测试文件、154 项通过；类型检查、production 构建通过。生产 Edge 浏览器 10 个场景全部通过，覆盖三入口、固定参数、未预设的嵌套 JSON 参数、模型切换、选择保存刷新及实际请求。捕获 6 次 Chat、4 次生成和 12 次保存，均为隔离 API，无页面异常或未知业务请求。以下“三入口生产浏览器验证”为修复前记录；当前命令、产物与范围见[模型参数浏览器验收](../engineering/development.md#模型参数浏览器验收)。

## 参数选项 name/value 结构（2026-12-02）

模型目录采用用户提供的响应 `38f6563c1542`（`generated_at: 2026-12-02T15:37:32+08:00`）：17 个模型、146 个参数、918 个选项。根层及能力层 `params` 共用 `CanvasModelParameter`，参数名称为字符串；全部选项为 `{ name, value }`，样例中的名称和值分别包含字符串、数字和布尔值。类型定义见 `src/api/canvasModels.ts`；只读取新结构，不兼容原始值数组，也不在 Store 增加转换层。

`ChatComposerParameters.tsx` 为首页、AI 对话和画布节点共用入口。参数标题直接取 `parameter.name`，选项、滑块旁文案和摘要按原值匹配后展示 `option.name`；数值及布尔名称按字面文字显示，避免 React 隐藏布尔内容。选中比较、点击回调、隐藏规则和滑块计算均使用 `option.value`，保留类型，重复名称不影响选择。时长保留数字滑块，不追加单位；音频选项与摘要展示目录名称。比例按原值绘制线框、按名称展示文字，`adaptive` 同样原样展示选项 `name`。仅 `-1` 时长隐藏；自适应比例在首页、聊天及节点均展示。

`fixed` 优先于 `default`，包括 `false`、`0`、`null`；样例的全部默认值与固定值均可匹配选项。固定值匹配选项时只读展示名称；未匹配的固定值或已存选择不从 value 合成名称，不补写目录或状态，也不自动选首项。运行态、首页交接、节点参数及请求只存原始值，不存选项对象；节点字段映射和发送时不补默认值的规则不变，不兼容旧 `options` 数组。

本次只调整 DTO、已有参数控件和测试夹具，保持 DOM、样式、状态归属、Portal 和事件时序。检查共用组件的长 JSX 后，参数控件与素材限制已有独立职责边界，本次没有新增业务区域，因此沿用现有拆分。相关函数中文注释随读取语义更新。

节点结构核对：本次 GET 当前 `node-templates` 因本机代理 `127.0.0.1` 连接失败返回 HTTP 000，未取得当前响应。以 `src/api/canvasConfig.ts` 和已有样例核对 `inputs.parameters` 仍为原始 JSON 值；未改动 text/image/video/audio 的节点身份、版本、位置、尺寸、状态、连接及 content，也未涉及 Entity/group、上传与资产转换。模型字段依据上述附件，不宣称已与在线模板核对一致。

验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 退出 0。定向运行 18 个测试文件，按每个文件最终结果合计 249 项通过、5 项失败；17 个文件全部通过。覆盖接口与目录 Store、默认值、参数弹层、节点模型控件、首页与聊天选择、模型切换写入、生成请求及视频动作。新增回归验证中文标签、同名选项按类型区分、固定 null、布尔展示及数值滑块键盘交互；首次新增滑块测试误用显式 role 查询，改用 Base UI 实际渲染的 `input[type=range]` 后通过。未改变滑块实现。

5 项失败全部位于 `src/stores/canvasConfigTransitions.test.ts`，与下方既有记录相同：空 edges 加载后的引用断言 1 项，期望 null 而实际采用目录默认 `1:1` 的断言 3 项，以及读取旧 text/textDocument 的正文断言 1 项；该文件另 2 项通过。本次只迁移其目录夹具，不修改断言或关联生产行为。测试首次因沙箱禁止 esbuild 子进程（EPERM）未启动，获准运行后取得上述结果。`git diff --check` 通过；未运行生产构建、浏览器冒烟或真实生成请求。现有未跟踪测试（含 `ChatComposerParameters.test.tsx`）继续受 `.gitignore` 忽略，测试通过不代表已纳入版本控制。

首页跳转的模型选择是一次性初始化来源：画布直接恢复发送时的输入类型、模型、能力及原始参数，不套用画布默认值。回填快照立即消费，当前会话仅记录素材计数基线；基线未变时保持选择，即使新输入框已没有上一轮素材也不自动切换。素材不足或模型失效仍阻止发送。计数变化或用户主动选择后解除保护，按下述规则联动；字段与生命周期见[首页配置回填](home-chat.md#模型配置的一次性回填)。

### 三入口生产浏览器验证（2026-12-02）

在 production 构建上启动独立本机预览，使用无界面 Edge 和每场景独立上下文，目录完整读取用户提供的 `38f6563c1542` 响应。`scripts/model-options.browser.test.ts` 不替换组件或 Store，通过真实页面菜单、滑块及发送按钮操作；所有业务 API 隔离，截获实际请求体，模拟 SSE 受理和 Job 成功回执，不调用真实生成服务。本轮只新增验证脚本和更新说明，未修改业务实现。

共 7 个场景：6 个通过、1 个部分通过；因确认的节点缺口，最终脚本退出码为 1，不能报告为全部通过。

| 场景 | 结果与范围 |
| --- | --- |
| 首页图片、视频 | 2 个通过。普通中文名称与选中态正确；比例选择、数字滑块及布尔音频原值提交；受理后跳转画布，参数恢复且输入解锁，不重复发送 |
| 画布聊天图片、视频 | 2 个通过。请求使用原始字符串、数字和布尔值，受理后清空输入；390px 窄屏弹层未越界，Escape 关闭并恢复焦点；当时聊天隐藏 adaptive（历史验证行为；当前已改为展示） |
| 视频节点 | 通过。分辨率／比例／时长／音频选择、提交、成功回写、保存及刷新保持原值，节点保留自适应比例，刷新不再次生成 |
| 固定分辨率图片节点 | 通过。Nano Banana 2 Lite 的 `1K` 固定项只读，修改比例后提交、保存及刷新正常 |
| GPT Image 图片节点 | 部分通过。分辨率和比例正常；画质／复杂度可见但点击后不保留，保存和生成请求不包含这两项，见下方缺口 |

实际捕获 4 次 Chat、3 次节点生成及 9 次节点保存请求；全部场景无 `pageerror`、无未配置业务请求。图片请求验证 `quality: "high"`、`complexity: "medium"`（首页及聊天）；视频验证 `duration_seconds: 30`、`generate_audio: false`，节点对应 `durationSeconds: 30`、`enableAudio: false`，模型版本保留。截图在动画完成后检查选中高亮；视频未悬停时使用已有缩略图展示，不要求预加载播放器。

**修复前发现的缺口（现已修复）：** 当时 `PARAMETER_FIELDS` 被作为四项参数白名单，节点 `quality/complexity` 点击不保留且请求缺失；首页及聊天不受影响。该轮只验证并记录，后续按用户确认方案完成动态参数读写，见[画布动态参数完整读写](#画布动态参数完整读写2026-12-02)。

构建命令 `node node_modules/vite/bin/vite.js build --mode production` 退出 0，保留大于 500 kB 的分包提示。首次验证的历史夹具 `total: 0` 不符合当前协议，改为 `null` 并返回首页已受理用户消息；Job 成功夹具补齐选中媒体结果，刷新断言遵循完成态展示结果的既有行为。这些均为验证脚本修正，不是业务逻辑修改。当前 `node-templates` GET 仍因本机代理连接失败（HTTP 000）不可达；使用现有模板与卡片包样例，不能替代线上协议联调。

复现命令、产物和忽略规则见[模型参数浏览器验收](../engineering/development.md#模型参数浏览器验收)。完整请求记录位于 `artifacts/model-options-browser/results.json`，桌面及窄屏截图位于同目录。脚本会关闭本轮浏览器和随机端口预览。

## 参数弹层底部素材限制

共用 `CatalogParameterControl` 的时长滑块与离散选项通过 `parameterTitleClasses` 统一标题样式。底部 `MaterialLimitHint` 与标题同为灰蓝色 `#9AA3B2`，使用更小的字号和常规字重。三个入口的字号、字重及选项状态见[生成参数线框按钮](chat.md#生成参数线框按钮)。

标题配色验证：`ChatComposerParameters.test.tsx` 与 `CanvasNodeModelControls.test.tsx` 共 22 项及 `git diff --check` 通过；本轮未执行浏览器视觉检查、类型检查或生产构建。

共用 `ChatComposerParameters.tsx` 将已有“素材限制”文案放在全部参数控件及空参数提示之后；文案上方使用 `border-t border-border` 分割线和 12px 内间距。没有素材限制时整段及分割线均不渲染。首页、AI 对话和节点复用此布局：有模式时读取当前模式的 `capabilities[capabilityKey].materials`，无模式时读取模型根层 `materials`，切换模式即更新。视频节点即使将模式菜单独立显示，参数弹层底部也保留当前模式限制；独立模式菜单本身仍不展示逐项限制。不调整文案内容、参数顺序、选择或提交逻辑。

此次仅移动既有独立提示组件并添加样式；检查超过 200 行的参数组件后，未发现本次需新增拆分的职责，不新增状态或包装组件。`npm run typecheck`、`ChatComposerParameters.test.tsx` 与 `CanvasNodeModelControls.test.tsx` 两文件共 21 项及 `git diff --check` 通过；未执行浏览器视觉验收或生产构建。本次不涉及节点结构、上传和持久化数据，未重新请求节点模板。

视频节点补修：移除仅允许聊天或无模式节点渲染提示的旧条件，直接复用当前 `settings.materials`。新增真实参数弹层回归，覆盖视频节点模式独立时的底部位置和分割线、模式切换后的图片／视频限制更新、空限制同时隐藏文案与分割线，以及渲染不触发参数变更。`npm run typecheck`、上述两文件共 22 项和 `git diff --check` 通过；未执行浏览器视觉验收或生产构建，仍不涉及节点数据结构。

## 模型弹窗名称与描述

当前名称配色、图标、排版及展开规则见[模型列表图标、亮点与悬停描述](#模型列表图标亮点与悬停描述)。以下为早期字号与颜色调整记录。

仅调整弹窗名称／描述的字号、颜色和名称字重，保留行高、间距、图标、角标、背景、宽度及选择逻辑。外部模型入口不受影响，首页和 AI 对话入口保持已恢复的原样，节点入口仍为正常字重。沿用已有独立菜单组件，无新增状态或界面拆分。

本轮验证：`ChatComposerToolbar.test.tsx` 与 `CanvasNodeModelControls.test.tsx` 共 19 项及 `git diff --check` 通过；核对三处共用菜单及默认／选中／聚焦颜色覆盖。未执行浏览器视觉验收、类型检查或生产构建，不涉及节点数据或接口协议。

清晰截图复查：补上模型名称 600 半粗体，保持描述 400 和外部入口原样。新增 `scripts/model-menu-appearance.browser.test.ts`，独立 Edge 挂载真实菜单与项目 CSS，分别检查 node/chat 展示（AI 对话与首页共用 chat）、名称 13px／600、描述 11px／400、普通与选中名称颜色、悬停和键盘聚焦后颜色、角标白字、Escape 焦点恢复与切换模型。浏览器检查通过并目视核对截图，无页面异常；业务网络均拦截，不代表完整页面或真实后端联调。首次页面模块加载等待超时，改为等待真实菜单挂载后通过。脚本沿用 Git 忽略的测试命名，运行方式见[模型弹窗外观检查](../engineering/development.md#模型弹窗外观检查)。

## 文本节点模型配置区显隐

画布文本节点的 `CanvasNodeModelControls` 通过 `useCanvasModels('text')` 读取目录中 `node_type === 'text'` 的全部模型。0 个或 1 个时，整组模型、模式和参数控件都不渲染，也不显示“暂无可用模型”。即使唯一模型有多个模式，规则也相同。至少 2 个时按原规则展示，因素材限制置灰的模型仍计入总数。图片、视频、音频节点及首页和聊天入口沿用各自的规则。

`CanvasNodeGenerationControls` 保持挂载，空容器不占工具栏间距。自动补选、已有参数保留、积分预估、发送校验和保存逻辑均不随显隐变化。无模型时仍受原有发送限制。

本次核对依据为 [画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和 `src/page/canvaspage/fixtures/node-templates.http.json` 的文本样例。核对了任务类型、来源、组归属、布局、状态、连接、输入及文本结果层级，显隐只读取模型目录，不修改节点字段或适配。当前 `node-templates` 请求返回 HTTP 401，未核对到最新模板。

## 节点模型层级与提交原值

节点底部模型、模式和参数入口收起时文字使用正常字重（400）和 `#4A5160`，下拉箭头、模式和参数图标使用 `#9AA3B2`，模型图片保留原色。展开时的紫色限定在 `CanvasNodeModelControls` 内的当前按钮，见[共用模型菜单](#模型列表图标亮点与悬停描述)。首页和 AI 对话保留原有文字和箭头样式，见[模式、模型和参数入口配色](chat.md#模式模型和参数入口配色)。

入口配色验证：`CanvasNodeModelControls.test.tsx` 11 项及 `git diff --check` 通过，静态核对变更仅含颜色选择器与中文注释。本轮未执行浏览器视觉验收、类型检查或生产构建，不涉及节点数据与模板协议。

节点字重调整：仅给容器直属入口按钮增加 `font-normal`，不影响菜单或弹窗内部文字。首页和 AI 对话恢复原样后，节点仍保留此设置；已静态核对并通过 `git diff --check`，本次未重跑单测、类型检查、构建或浏览器视觉验收。

此前 208px 版本的按钮默认图标与收窄验证：浏览器隔离菜单测得外框 208px、按钮前图标 14px、选项字号 12px，底部提示保持单行且无横向溢出；选中项聚焦前后均为 `rgb(73, 83, 248)`。`npm run typecheck`、节点模型控件 11 项测试和 `git diff --check` 通过。本次仅修改现有菜单展示，未改节点协议或请求，未重新核对当前模板响应。

视频模式选中项在鼠标移入或键盘聚焦时，名称继续保持 `primary` 文字色。基础 `DropdownMenuRadioItem` 的 `focus:**:text-accent-foreground` 会直接覆盖子元素颜色，因此节点模式菜单在选中且聚焦时对直接子级文字显式设置 `primary`，避免仅设置选项容器颜色仍被后代规则覆盖；不修改其他菜单的基础样式。

此前悬停修复在浏览器隔离菜单中读取名称元素的计算样式：未聚焦、聚焦及恢复修正规则后均为 `rgb(73, 83, 248)`；临时移除修正规则时复现原来的 `rgb(24, 24, 27)`。同时确认字号为 12px、菜单宽度为 224px；`git diff --check` 通过。本次仅调整展示选择器及中文注释，未改节点协议，也未重新核对当前节点模板响应。

视频编辑和延长动作采用目标能力内的模型回退规则，见[视频动作的模型选择](#视频动作的模型选择)；其他入口的素材联动优先级保持不变。

模型与模式切换共用 `getCanvasParameterDefaults`：选择时采用接口 `fixed/default` 原始 JSON 值，固定值优先；不再经历字符串化及发送时反查类型。缺省、`null` 或空数组参数均不展示节点参数入口。发送时只投影当前模型层级声明的参数键，不补默认值或判断选项合法性。

节点下方模型栏按 `/canvas/config/models` 实际层级展示：`capabilities` 有条目才展示模式；否则直接读取根层 `params`，即使没有 `materials` 也可展示参数；所选层 `params` 缺失或为空时不显示参数入口。首页、AI 对话和节点参数弹层在有效时长为数字 `-1` 或字符串 `"-1"` 时隐藏整个时长区域及摘要时长，原值仍提交；节点比例仍展示 `adaptive`；画面比例中的 `adaptive` 在选项、按钮摘要及无障碍说明中均原样展示匹配选项的 `name`，选择和请求仍使用原值。2026-11-24 用户提供的真实响应版本 `edd2b5e3b348` 中，文本模型有无参数的 `text_generate`，六个图片模型无模式而有根层参数，五个视频模型有模式及各自参数；这些形态不互相补齐。

本次文案调整只作用于 `ChatComposerParameters.tsx` 的显示层，不改画布节点结构或模型目录值。`npm run typecheck` 与参数组件、节点模型控件共 8 项定向测试通过；尝试读取当前 `node-templates` 时本机网络代理 `127.0.0.1` 连接失败，未取得最新响应。

节点有模式时，文本、图片、视频和音频统一使用紧凑模式菜单：标题按节点类型显示“文本／图片／视频／音频生成模式”，选项只显示模式名称，不再显示底部“添加参考素材后可使用更多模式”提示，也不显示逐模式素材数量。标题和选项使用 `text-xs`（默认 12px）。无模式模型没有模式菜单，根层 `materials` 限制继续留在参数弹层；聊天入口也维持参数弹层提示。不改变参数或节点保存格式。

菜单与触发器左边缘对齐，标题和选项统一左对齐，水平内边距为 6px。模式标题采用 `font-semibold`（字重 600），上下内边距各 4px；选项之间留 2px 间距，上下内边距各 6px，菜单随底部提示移除自然收短。已选项使用 `primary/15` 浅紫背景和 `primary` 文字色，聚焦时保持该颜色，不显示右侧对号。模式按钮文字前固定显示 14px 的 `IconLayoutGrid` 四宫格装饰图标；下拉选项不显示图标，不适用项继续置灰且不可选择。模式名称、顺序和可用性仍取当前模型目录，不补充目录未声明的模式。所有节点模式菜单宽度为 200px，窄屏限制为视口宽度减 1.5rem，优先向上展开，空间不足时由基础浮层组件避让。模式选项使用 `rounded-sm`（当前主题为 6px），比原先的 10px 圆角更小；菜单外框圆角、边框、阴影与 Portal 沿用原视频菜单，高度随内容自适应；键盘选择和选中值不变。

本次统一沿用 `CanvasNodeModelControls.tsx` 的现有菜单，无新增状态或独立业务区域，保留在原组件内；`ChatComposerParameters.tsx` 仅更新素材提示函数的用途注释。只调整菜单展示，不涉及节点内容、模板适配、参数写入或持久化协议，未重新核对当前节点模板响应。

底部提示移除验证：删除共用菜单中的提示段落，覆盖所有节点模式菜单；同步更新既有控件测试，断言提示不再渲染。`CanvasNodeModelControls.test.tsx` 11 项及 `git diff --check` 通过。本轮未重复浏览器检查、类型检查或构建；测试文件沿用现有 Git 忽略规则。

此前左对齐与提示弱化验证（底部提示现已移除）：仅调整现有菜单样式和对齐属性。独立 Edge 对四类菜单实测标题、选项和底部提示的文字左边缘一致，菜单与触发器左边缘一致，提示字号为 10px、颜色为 muted-foreground 的 70% 不透明度；既有宽度、展开方向、禁用、选中色、键盘选择、Escape 焦点恢复及浅色主题检查通过，视频截图已目视检查。`git diff --check` 通过；本轮未重复单测、类型检查或构建，未进行完整画布和真实接口联调。

此前圆角与辅助字号微调（底部提示现已移除）：仅修改 `CanvasNodeModelControls.tsx` 的两处样式类。独立 Edge 浏览器对四类菜单实测选项圆角为 6px、底部提示为 11px，选项仍为 12px；宽度、向上展开、禁用、选中聚焦颜色、Escape 焦点恢复、键盘选择及深色系统偏好检查通过，文本截图已目视检查。`git diff --check` 通过；本次未重复类型检查、单测或构建，未进行完整画布及真实接口联调。

统一样式验证：`npm run typecheck`、`CanvasNodeModelControls.test.tsx` 11 项与 `git diff --check` 通过。独立 Edge 浏览器挂载真实组件并注入隔离模型目录，四类节点均验证菜单宽度 200px、选项字号 12px、向上展开、禁用状态、选中项聚焦颜色、Escape 关闭与焦点恢复、键盘选择，以及深色系统偏好下保持浅色；文本和视频截图已目视检查。首次本地运行因沙箱禁止 esbuild 子进程失败，获准运行后通过。未执行生产构建、完整画布页面或真实后端联调。

2026-11-27 模式菜单内容调整仅修改 `CanvasNodeModelControls.tsx` 的局部展示，并同步共享素材提示注释与已有控件测试。菜单仍属现有模型控件职责，没有新增独立状态或业务区域，因此保留在原组件内。已对照 `src/api/canvasConfig.ts` 和[节点模板说明](canvas-config.md#画布节点结构核对依据)，未修改节点字段、参数写入或保存结构；当前模板 GET 因本机网络连接失败返回 HTTP 000，未核对最新响应。

收窄及去图标调整验证：`npm run typecheck`、`CanvasNodeModelControls.test.tsx` 11 项及 `git diff --check` 通过，确认未选中选项不渲染图标、禁用与模式切换参数行为正常。本轮未做浏览器视觉验收，未运行生产构建；纯展示调整未重新请求节点模板，最新响应仍未核对。

此前图标版验证：`npm run typecheck` 通过；`CanvasNodeModelControls.test.tsx` 与 `ChatComposerParameters.test.tsx` 共 21 项通过，覆盖标题、底部提示、装饰图标、逐项数量文案移除、选中状态、禁用及模式切换参数。`git diff --check` 通过。真实浏览器已挂载隔离菜单并打开浮层，但截图工具未返回，未完成视觉及键盘验收；未运行生产构建或真实生成服务。

节点和 AI 会话的模型下拉菜单已选项都使用相同的 `primary/15` 背景和 `primary` 文字色，聚焦时保持选中颜色；菜单仍不显示对号。模型切换与目录数据不变。

节点模型配色调整通过 `npm run typecheck`、`CanvasNodeModelControls.test.tsx` 11 项及 `git diff --check`；定向测试确认选中模型仍保留 `data-checked`。本次将同一颜色用于会话模型菜单及会话模式菜单，`npm run typecheck` 与 `npm run build` 通过；未做浏览器视觉验收。当前 `node-templates` 请求被本机代理连接错误阻断，未核对最新模板，本次未修改节点字段。

本次间距与选中颜色调整通过 `npm run typecheck`、`CanvasNodeModelControls.test.tsx` 11 项、`npm run build` 及 `git diff --check`；测试确认选中项保留 `data-checked` 并应用隐藏对号的局部样式，构建产物包含新增的选中与聚焦颜色规则。未做浏览器视觉验收；当前 `node-templates` 请求仍被本机代理连接错误阻断，本次只修改菜单外观。

本次逐模式提示调整通过 `npm run typecheck` 及 `CanvasNodeModelControls.test.tsx`、`ChatComposerParameters.test.tsx` 共 18 项定向测试，覆盖不同模式分别显示各自的素材范围；未做浏览器视觉验收。当前 `node-templates` 请求被本机代理连接错误阻断，仍以既有结构样例核对，本次未修改节点字段。

手动切换模型时，保留目标模型中可用的当前模式，否则按模式接口顺序取首个可用项；无模式模型采用根层配置。模型或模式实际变化时，一次替换为目标层的 `fixed/default` 原始 JSON 参数；当前组合仍可用时保留用户参数。缺少画布协议映射的目录参数不自行造节点字段。素材驱动的补选规则见[素材驱动的自动选择](#素材驱动的自动选择)。

模式菜单只由模型目录决定，已删除 `capabilityWritable` 与静态模式分支。用户选择或按素材自动补选的模式写入可选的 `inputs.capability`；实际选中参数写入 `inputs.parameters`，不要求空白模板预先包含这两层。无模式时不新建空能力字段；无参数时清空旧参数，原本缺少参数层则继续缺省。这里写入的是选择阶段的节点草稿，发送阶段不补层或补值。创建空白节点仍按 `/canvas/config` 的明确默认模型／模式和模型目录默认参数替换模板已有字段。

| 数据边界与字段 | 类型、存在条件及行为 |
| --- | --- |
| 模型接口 `params`、`capabilities.<key>.params` | 可选参数数组，也可为 `null`；缺省、`null`、`[]` 均表示该层不展示参数入口，不产生默认参数 |
| 模型接口 `params[].default/fixed` | JSON 值；`default` 为接口声明的默认值，`fixed` 可选且优先，`false`、`0`、`null` 均保留原类型 |
| 节点草稿／持久化 `inputs.capability` | 可选 string，记录明确选择的模式；没有模式时清空原有值，不新增空字段 |
| 节点草稿／持久化 `inputs.parameters` | 可选对象，采用[画布参数映射](canvas-config.md#模型与参数)后的字段；有选择才建立对象，无选择不补参数 |
| 生成请求 | 只投影当前输入，文本／图片不发送模式，视频发送已有非空模式；参数原值见[执行](runner.md) |
| Chat 浏览器运行态 `composerSelections[mode].values` | `Record<string, JSON 值>`；仅当前模型或模式的参数键，切换时整体替换；数字、布尔、null、对象及数组不字符串化 |
| Chat 接口 `generationOptions.video.params` | 可选对象；当前模式声明且已选的原始参数值，并附当前模型声明的 `capability` 字符串；与画布持久化的 camelCase 参数字段分开 |

允许的空参数层示例（边界示例，不冒充本次真实响应）：`{"name":"生成文本","params":null,"materials":{}}`；省略 `params` 或使用 `[]` 的展示行为相同。用户选择该模式后，节点可从 `{"model":{"id":"text-model"}}` 变为 `{"model":{"id":"text-model"},"capability":"text_generate"}`，仍不产生 `parameters`。实际请求按下述节点类型规则投影。

真实响应 `edd2b5e3b348` 的 Omni「全能参考」示例：目录参数 `duration_seconds.default` 是数字 `6`；Chat 运行态保存 `{"modelId":"google-gemini-omni-1.1-flash-preview","capabilityKey":"multi_reference_to_video","values":{"resolution":"720p","aspect_ratio":"16:9","duration_seconds":6}}`；Chat 请求的 `video.params` 保持这些 snake_case 键及数字 `6`，另含 `"capability":"multi_reference_to_video"`。画布节点输入依生成协议写成 `resolution/aspectRatio/durationSeconds`，不复制 Chat 请求格式。

发送从节点当前输入与当前模型目录交集投影参数键，视频仅在当前模型确有该模式时发送 `inputs.capability`；不检查参数值是否属于 `options`，不补 `default/fixed`。请求投影函数在目录缺失时不借用旧参数或补模式；交互提交入口会阻止目录未就绪或无效选择。2026-12-18 起，仅视频生成请求的外层 `capability_key`（内部参数名 `capabilityKey`）改为本次请求节点的 `inputs.capability` 原值，例如全能参考为 `multi_reference_to_video`；普通提交取最终请求，快照／审核提交取冻结请求，后续模式编辑不影响已冻结值。文本继续使用 `text_generate`，图片继续使用 `run_node`；模式选择、参数投影及节点内模式的原有省略规则不变，不新增默认或回退模式。字段约束、模板核对限制和验证范围见[执行](runner.md#空图片空视频下方发送)。

本次节点结构依据 `src/api/canvasConfig.ts` 的可选输入字段和已有真实模板样例；浏览器工具因已有会话占用无法读取当前 `node-templates`，未核对登录态最新响应。模型目录依据用户提供的真实响应；缺省／null 参数层作为用户明确允许的边界补充验证。未改动节点身份、版本、布局、状态、连接或结果结构，目录无需新增请求。以下带日期的旧验证记录保留其历史事实，节点模型当前行为以上述实现为准。

此前发送原值调整验证：9 个相关测试文件 71 项通过，并完成当时的类型检查、构建及隔离生产预览 `canvas-toolbar-smoke.mjs --media-generation`。这些历史结果不计入本轮默认参数修复验证。

本轮验证：`CanvasNodeModelControls`、`CanvasNodeGenerationControls`、`canvasConfigRuntime`、`canvasModelParameters`、`ChatComposerParameters`、`canvasModelCatalog`、`runner/canvasGeneration` 共 7 个现有测试文件 67 项通过，覆盖真实菜单操作、选择写入、空参数层、类型还原及发送不补值；TypeScript 与 `git diff --check` 通过。另以内存执行用户真实目录的 12 个模型、37 个参数集合，核对 fixed/default、节点字段映射和版本保留。未调用真实生成服务，未重新执行生产构建或浏览器联调。

扩展运行 `src/stores/canvasConfigTransitions.test.ts` 为 2 项通过、5 项失败：加载空 edges 时连接断言失败 1 项、创建参数仍断言 null 而实际为接口默认 `1:1` 的 3 项、使用旧 text/textDocument 字段判断正文的 1 项。这些失败发生在本轮未改动的加载、创建和正文读取路径；本文件仅随 params 可空类型更新测试夹具的非空声明，未调整上述行为或断言。与本次有关的模型选择／撤销重做用例通过，不将扩展测试报告为全部通过。

本次沿用已有模型栏及共用参数弹层，只改选择事件与空层级读取，没有新增独立界面职责，因此未拆组件，也未引入新的状态层、请求、依赖或发送补值逻辑。

文本空参数模式复核：`google-gemini-3.8-flash` 的 `text_generate.params: []` 可与缺少 `inputs.capability/parameters` 的节点并存；模式下拉仍展示“生成文本”，点击后记录能力选择，参数层继续缺省。共用参数组件接受缺省或 null 参数目录，不补空参数。

## 画布模型目录接口

画布页面在登录用户就绪后并行读取 `/canvas/config`、`/canvas/config/models` 和 `/canvas/config/node-templates`，完整路径与加载失败处理见[画布配置接口](canvas-config.md)。模型请求不传 `node_type` 或 `capability`，设置 `baseURL: ''`，由公共 `request<T>` 原样返回响应，目录状态只检查三个响应的业务 `code`。[目录状态](../../src/stores/canvasModelCatalogStore.ts)在内存中保留三个响应；同一用户重复初始化复用在途请求和已有状态，刷新页面重新加载，切换用户时清空。[目录读取 Hook](../../src/storeHooks/useCanvasModels.ts)仍只按 `node_type` 筛选；三个配置请求均走真实后端。

页面初始化请求：`GET /imagestudio/imgapi/v1/canvas/config/models`。下方是按当前 name/value 结构编写的层级示意，省略其他参数与素材限制，并非完整响应。图片模型的参数与素材限制位于模型根层，文本和视频仍按能力键提供；实际模型、选项与限制以服务端返回为准：

```json
{
  "code": 200,
  "message": "请求成功",
  "data": {
    "version": "38f6563c1542",
    "generated_at": "2026-12-02T15:37:32+08:00",
    "models": [{
      "id": "byteplus-seedance-2.5",
      "name": "Seedance 2.5",
      "description": "字节跳动 Seedance 2.5 视频生成，最新版本能力升级，支持文生视频和多模态参考生成。",
      "icon": "https://example.com/logo/video.svg",
      "highlights": "最高1080P",
      "node_type": "video",
      "require_face_audit": false,
      "tag": "New",
      "capabilities": {
        "text_to_video": {
          "name": "文生视频",
          "params": [{ "key": "resolution", "name": "分辨率", "options": [{ "name": "480p", "value": "480p" }, { "name": "720p", "value": "720p" }], "default": "720p" }],
          "materials": {}
        }
      }
    }, {
      "id": "google-gemini-3.1-flash-image",
      "name": "Nano Banana 2",
      "description": "图片生成与会话编辑模型",
      "icon": "https://example.com/logo/image.svg",
      "highlights": "最高4K",
      "node_type": "image",
      "require_face_audit": false,
      "params": [{ "key": "resolution", "name": "分辨率", "options": [{ "name": "512", "value": "512" }, { "name": "1K", "value": "1K" }, { "name": "2K", "value": "2K" }, { "name": "4K", "value": "4K" }], "default": "1K" }],
      "materials": { "image": { "min": 0, "max": 14 } }
    }]
  }
}
```

用户提供的 2026-11-22 截图中，模式对象新增字段如下（仅字段位置示意，非完整响应）：

```json
{ "data": { "models": [{ "id": "byteplus-seedance-2.0-fast", "capabilities": { "first_frame_to_video": { "show_in_chat": true } } }] } }
```

| 接口字段 | 类型、条件与默认值 | 含义与约束 |
| --- | --- | --- |
| `node_type` 查询参数 | 可选枚举 `text / image / video / audio`；本页面不传 | 完整列表到达后由前端按模型的 `node_type` 筛选 |
| `capability` 查询参数 | 可选字符串；本次不传 | 接口支持按能力过滤；界面读取完整模型后，仅显示模型自身声明的能力 |
| `code`、`message` | 数字、字符串；样例为 `200`、`请求成功`，默认值未定义 | 业务状态与消息；三个配置响应均检查业务 `code` |
| `data.version`、`data.generated_at` | 字符串；样例提供，默认值未定义 | 目录版本与生成时间；前端不读取或校验 |
| `data.models` | 模型数组；样例提供，默认值未定义 | 完整目录，模型菜单按 `node_type` 筛选，生成确认卡按任务的 `model.id` 匹配 |
| `models[].id`、`name`、`description` | 字符串；样例提供，默认值未定义 | 模型 ID、名称与说明；会话区和节点操作区共用模型菜单 |
| `models[].icon` | 图片地址字符串，共用 `CanvasModel` 类型可选，已有快照各项均提供，无默认值或枚举 | 模型列表、已选入口及生成确认卡使用原始 URL，样例为 HTTPS SVG，区别于节点类型的 Tabler 图标名 |
| `models[].highlights` | 字符串，共用类型可选，本次目录各项均提供，可为 `""`，无默认值或枚举 | 首行右侧原样显示亮点，空字符串不占位，不从分辨率选项推算 |
| `models[].tag` | 可选字符串，可为空，无默认值或枚举 | 名称后用绿色圆角标签显示非空原文，例如 `New` |
| `models[].node_type` | 类型支持 `text / image / video / audio`；本次真实响应只有前三类 | 模型归属的节点类型；列表按该字段展示，不向其他接口追加一致性校验 |
| `models[].capabilities.<key>.show_in_chat` | 可选 boolean；缺失时默认值未定义 | 仅 `true` 的模式及其配置在 AI 对话中展示；`false` 或缺失不展示。Chat 初选或切换模型时只在这些模式中取可见默认模式或首项；画布节点能力不按此字段筛选 |
| `models[].capabilities.<key>` | 可选的能力键到对象映射；本次响应 text/video 提供，image 不提供 | 模型声明了才展示模式；按响应键顺序显示，并将所选键传给 Chat 后端 |
| `models[].params`、`models[].materials` | 均可选；无能力列表时分别读取模型根层参数数组与素材限制对象 | 有 `params` 即展示其参数，不要求同时存在 `materials`；`materials.<媒体类型>.max` 可省略或为 null |
| `capabilities.<key>.name`、`params`、`materials` | 已声明能力内的字符串、参数数组、素材限制对象 | 当前模式的名称、参数与素材范围；不从 `/canvas/config` 补出缺失的模式 |
| `params[].key` | 必填 string，无默认值 | 参数标识，用于状态及请求键，不用展示名称代替 |
| `params[].name` | 必填 string，无默认值 | 参数标题；根层和能力层规则相同 |
| `params[].options` | 必填 `{ name, value }[]`，可为空；无默认值 | 仅接收对象选项，按响应顺序展示 |
| `params[].options[].name` | 必填 string / number / boolean，无默认值 | 选项、摘要及滑块当前值展示名，不参与选中比较；adaptive 不翻译名称；时长补 `s`、音频摘要图标与提示见上方名称展示规则 |
| `params[].options[].value` | 必填 `CanvasModelParameterValue`：string / number / boolean / null / JSON 数组或对象，无默认值 | 选择和提交的原始值；此次真实样例只出现字符串、数字、布尔值，保留既有 JSON 值类型边界 |
| `params[].default`、`fixed` | `default` 必填 JSON 值，`fixed` 可缺省；无前端补造默认值 | 选择组合时 `fixed` 优先，包括 null/false/0；发送不补值或校验选项，不改为 `{ name, value }` |

会话区和画布节点下方操作区的模型、模式、参数只读取 `/canvas/config/models`：模型按 `node_type` 筛选，模式只来自当前模型的 `capabilities`；无模式时参数与素材限制取模型根层，有模式时取当前能力。`/canvas/config` 给出初始默认模型及类型级 `default_capability` 候选；Chat 初选仅在默认组合可见且满足素材限制时采用，否则按[素材驱动的自动选择](#素材驱动的自动选择)补选，不拼接模式或参数。Chat 切换模型时保留目标模型可点的当前模式，否则按菜单顺序选首个可点模式，并替换为目标层参数；节点输入只写当前模型选中层的 `inputs.model/capability/parameters`，无模式或参数时省略可选字段。生成器从规范输入投影请求，不维护旧模型镜像。用户提供的 2026-11-24 响应版本 `edd2b5e3b348` 包含 text 1、image 6、video 5，图片模型均无 `capabilities`；节点模板和保存边界见[画布配置接口](canvas-config.md#当前执行与保存边界)。

本次字段依据是用户提供的真实模型响应；空白节点模板沿用此前提供的真实样例。尝试读取当前 `/canvas/config/node-templates` 时，执行环境的网络代理拒绝连接，未取得当前响应。涉及的 image/video/text 模板只调整 `inputs.model/capability/parameters`；`nodeType/kind/source/groupId/position/size/status/connections/content` 沿用已有模板结构和类型，不以空白模板的占位身份、坐标或结果替代运行态。定向回归覆盖扁平图片模型的空节点默认参数、两处参数控件、模式省略及 Chat 请求；真实节点模板和生成服务仍需在可访问的登录环境核对。

目录的浏览器运行态由 `userId`、`response`、`config`、`templates`、`status: idle/loading/ready/error` 和 `error` 组成；三个响应初始与退出用户时为 `null`，不整体写入画布图或本地存储。节点选择值按现有图输入字段保存。同一用户的失败状态也会复用；刷新页面或切换用户后才重新请求。

[接口定向测试](../../src/api/canvasModels.test.ts)检查无参数请求；[目录状态测试](../../src/stores/canvasModelCatalogStore.test.ts)检查响应保存、初始化去重、错误重试与用户切换；[目录默认值测试](../../src/lib/models/canvasModelCatalog.test.ts)检查数字、布尔及接口默认值原样使用。节点模型读取与图片编辑解析见下方定向验证。

## 模型选项与执行标识

`useChatModelSelection` 按 `node_type` 读取完整模型列表；聊天只检查 `show_in_chat === true` 的模式，节点检查完整模式。模型没有模式时直接检查根层限制；有模式但全部对 Chat 隐藏时，该模型不可选。恢复的选择已失效时同样补选可用组合。

### 素材驱动的自动选择

首页输入框、画布聊天和节点下方操作区共用 `src/lib/models/canvasModelAvailability.ts` 的纯函数。调用方直接导入共用计数、校验及 MaterialCounts，不再通过聊天目录转发。节点先用 `findModelSwitchSelection` 保留可用的当前模型／模式，同模型所有模式不适用时才进入跨模型补选，具体见[节点连线保留可用模型](#节点连线保留可用模型2026-12-16)。下列素材变化主动重排优先级规则适用于首页和画布聊天：

1. 素材数量或类型变化且仍有媒体时，优先当前模型可用的全能参考；当前已经是可用全能参考则保持。全能参考只按协议键 `multi_reference_to_video` 识别，不匹配中文名称。
2. 当前模型没有可用全能参考时，按当前生成类型的模型 list 顺序选择第一个可用全能参考。
3. 全能参考均不适用时，按模型 list → 模式返回顺序选择首个可用组合，不再优先当前模型的其他模式；数量、类型、总数和入口可见性校验不变。
4. 无素材时取消全能参考优先，当前组合有效则保持，否则按模型和模式顺序补选。普通重渲染、参数编辑、同类型同数量的素材替换、有效选择的重新挂载不触发优先级重选。
5. 没有可用组合时保留已有选择并禁用发送；原本未选时继续未选。不自动跨图片／视频／Agent 切换。

手选模型只在目标模型内匹配，优先保留当前可点模式；缺失、隐藏或置灰时按该入口模式菜单顺序选择首个可点项，不使用全能参考优先。首页和聊天手选可用模式保留到下次素材数量或类型变化；节点手选模式在素材变化后仍有效时继续保留，不会被副作用切回全能参考。手选不适用模型或模式不写入。只有模型或模式实际变化才重建该层 `fixed/default` 参数。默认模型和默认模式也是候选，必须通过素材校验；例如 Seedance 2.5 的可见模式都要求素材时，空素材会尝试后续可用视频模型，不强行停在该模型。

| 边界 | 规则 |
| --- | --- |
| 接口 `materials.<image/video/audio>` | 按已有 `min`、`max` 判断；`max` 缺省或 null 表示不限；限制对象中未声明的媒体类型不接受 |
| 接口 `materials.total` | 仅声明时检查总数，与单类型约束同时成立 |
| 整个 `materials` 缺省 / `{}` | 缺省沿用原有不附加数量限制的语义；空对象拒绝媒体；无效模型或模式不能借此绕过门禁 |
| 浏览器 `MaterialCounts` | `{image:number,video:number,audio:number,total:number}`，四项必填，由引用派生；空引用均为 0，不写入请求或持久化节点 |
| Chat 附件 | 统计本次附件条目，按 key 避免上传占位与结果重复计数；同一素材的正文重复 @ 不增加数量；上传中、失败仍阻止发送 |
| 节点引用 | 复用 `countCanvasRequestMaterials`：显式 `mediaInputs` 槽位分别计数，已被显式引用覆盖的入线不重复计数；额外入线只统计有结果的媒体；断线／删除上游同时清理对应显式槽位，避免已删除素材继续计数 |
| 组件 `materialCounts` | `ChatComposerToolbar` 和选择 Hook 必传；独立模型／模式／参数控件可省略，默认四项为 0。均为组件输入，不新增接口字段 |
| Entity | 每个主体按 1 张图片参与模型限制：`image + 1`、`total + 1`；主图及多视图不展开计数，引用类型和完整主体载荷仍为 Entity |
| 文本、Skill、文档 | 不折算成图片或媒体总数 |

三个入口不适用的模型、模式只置灰，不新增逐项禁用原因文案或 tooltip；节点模式菜单不显示底部素材提示，其他入口的素材限制展示位置不变，选项保持接口顺序。模型至少有一个当前入口可用模式才可选；图片／视频生成类型至少有一个可用模型组合才可选，Agent 沿用自身规则。发送按钮原有校验反馈继续保留。

Chat 用一次 `updateSessionRuntime` 写入 `composerSelections[mode]`；节点使用 `buildCanvasModelSelectionPatch` 和既有 `updateNodeData`，只改 `inputs.model.id/capability/parameters`，保留版本及其他输入。节点自动补选传 `preserveHistory:true`，跟随素材操作的撤销重做，不增加会阻断撤销的独立记录；手选仍单独记录历史。节点操作区挂载时响应引用与目录变化，只读／运行中不写入；解除锁定后重新匹配。Chat 按会话与生成类型在 Hook ref 中记住已处理的素材计数，Agent 往返不覆盖有效手选；节点不再记录素材签名，直接保留当前有效模型、模式及参数，包括撤销／重做恢复的选择。不新增请求、节点或持久化字段。

结构依据为 `src/api/canvasConfig.ts` 和[已有真实模板样例](canvas-config.md#画布节点结构核对依据)。本轮对模型目录和 `node-templates` 的 GET 均被本机代理连接失败阻断（HTTP 000），未核对当前响应。text/image/video 仅改变现有选择值；`nodeType/kind/source/groupId/position/size/status/connections/content`、结果及 Entity/组结构均不变，不补造素材字段。

验证覆盖素材上下限、混合类型、总数、根层模型、Chat 隐藏模式、失效恢复、参数保留与重置、运行锁、动态禁用和节点撤销重做；详见本页末尾本轮验证记录。测试使用隔离目录和引用样例，不调用真实生成服务。

`src/lib/models/useModelOptions.ts` 只订阅现有 `canvasModelCatalogStore.response`，按节点类别筛选，不直接发请求、不维护另一套选项缓存。普通图片和图片编辑模型类别归入 image，视频归入 video，音频归入 audio，其余归入 text。配置尚未加载或用户切换清空时选项为空；失败重试使用现有公共目录入口。

| 浏览器选项字段 | 类型、默认与含义 |
| --- | --- |
| value | 必填 string，直接采用接口模型 id，无额外默认值 |
| label | 必填 string，直接采用接口 name，无别名推断 |
| model | 可选 CanvasModel；新目录选项始终提供原模型对象，供界面读取能力和素材支持，不整体持久化 |

现有任务接口的 `extras.modelKey`、`extras.modelAlias` 字段名保持原契约；传入值使用公共目录的真实模型 ID，不再读取旧 modelAlias。`findModelOptionByIdentifier` 精确匹配 ID，不删除 `models/` 前缀、不按模型名推断供应商。节点不再因旧列表不包含已保存模型就自动改成首项，也不再运行旧目录参数补全或固定时长校正副作用。

图片编辑请求直接使用当前选择的模型 ID，普通图片生成使用实际请求投影中的 inputs.model；不在发送前补默认模型或跨目录校验。模型选择仍通过现有节点控件同步到任务字段。视频参考图入口按所选模型能力的 image 素材声明展示，不再按供应商名称判断。

## 已退役的供应商功能

前端供应商管理、密钥／Base URL／鉴权配置、模型增删与默认槽位面板已经移除。旧 `/model-catalog/vendors`、`/model-catalog/models`、`/model-config` 的读写封装、配置映射服务、面板、槽位辅助逻辑和专用样式不再存在；Mock 不再返回旧供应商、模型、槽位及映射数据。

复查已删除无调用方的旧图片编辑模型白名单和型号判断函数，以及 Veo／Minimax 专用时长常量；图片编辑按公共配置解析模型，节点时长不再保留这些型号专用预设。本地空模型列表、默认模型与标签查询函数已删除；模型选项只来自服务端目录。风险说明同步改为公共配置与任务契约的实际边界，不再引用已删除的旧目录 DTO。

节点不再维护 modelVendor、imageModelVendor、videoModelVendor，任务提交、查询、参考图上传及草稿建议不发送前端供应商选择；也不再清理或迁移旧浏览器缓存，见[状态说明](../engineering/state-stores.md#退役供应商状态)。图输入沿用当前协议，不保留旧字段黑名单，见[画布说明](canvas.md#退役供应商字段)。服务端凭据及路由不属于本 Web 仓库的删除范围。

## 验证入口与边界

[模型读取测试](../../src/lib/models/useModelOptions.test.tsx)验证多个节点共享目录、不发网络请求、清空状态；图片编辑和生成的原值提交分别由真实 Hook 与请求投影测试覆盖；[图往返测试](../../src/page/canvaspage/graphDocument.test.ts)验证当前模型、自定义 inputs 与原图保持不变。[聊天模型测试](../../src/page/canvaspage/chat/useChatModelSelection.test.tsx)使用现有公共目录 Store，覆盖显式模型／模式切换和当前层参数投影。素材数量门禁见下节。

普通任务提交和结果查询暂沿用已有协议；真实服务是否接受公共目录模型 ID 仍需联调。前端任务流已删除，不接替代接口；任务进度沿用现有结果查询，见[执行说明](runner.md#任务进度与恢复)。

## Chat 素材与参数约束

共用 `ChatComposerParameters` 在首页、AI 对话及节点入口统一隐藏自动时长区域和摘要；有效值优先读取 `fixed`，否则读取当前参数，数字 `-1` 和字符串 `"-1"` 均隐藏。首页、聊天及节点均展示比例 adaptive；固定值只读。用户选中模式时按接口 `fixed/default` 初始化当前参数，普通展示和发送阶段不补值；音频布尔值显示“开启／关闭”。参数控件仍为 `CatalogParameterControl`。

聊天与节点共用参数弹层中的模式、分辨率、画面比例及其他离散配置按钮统一使用 `accent` 浅灰作为默认背景；悬停保持原有 `accent` 颜色，选中项改用 `primary/15` 浅蓝背景和 `primary` 文字。滑块型时长控件沿用滑块外观，配置值和请求数据不变。样式集中在 `ChatComposerParameters.tsx` 的 `configurationChoiceClasses`，不改变全站 `ChoiceGroup`。

参数触发按钮的可见摘要仅在前面已有模式名称或其他参数时显示 `·` 分隔点；无模式的图片模型及节点独立模式按钮场景，首个参数前不显示多余的点。`aria-label` 与 `title` 仍使用完整参数描述，不受可见分隔点影响。

聊天与节点的参数触发按钮始终显示 `IconAdjustmentsHorizontal` 默认图标；聊天窄屏只显示图标，展开摘要后图标继续保留。图标只作视觉提示，按钮原有的 `aria-label` 和参数值保持不变。

`useChatModelSelection` 的默认、手选及恢复补选统一遵循[素材驱动的自动选择](#素材驱动的自动选择)。参数采用接口 JSON 原值并只在组合变化时替换；运行期间保持锁定。无模式图片读取根层参数，空能力键只存在于浏览器选择，不发送模式字段。

共用模型菜单和参数弹层只取模型目录。节点下方模式菜单只列当前模型自身 `capabilities`；无模式模型显示根层参数。Chat、首页及节点发送按钮按当前层 `materials` 判断本次媒体数量；同一条件也作用于 Enter 和直接提交入口。未声明的媒体类型不接受，`total` 仅在声明时比较，文本不计入媒体；每个 Entity 按一张图片计入图片数量和素材总数。参数键按当前层投影，值不做选项或类型校验；已冻结的重试请求不改写。既有人脸审核、节点准备和受理后落图继续执行。

Chat 已删除素材超限感叹号、Tooltip 及其数量计算；Chat 模型菜单也不展示目录加载错误。Skill 不再禁用图片／视频／Agent 切换。参数回调直接保存当前键值，不做目录枚举校验；固定值只读及菜单选项仍按目录展示，不改变后端参数值。

历史记录（对应提示现已删除）：2026-11-14 实时提示回归：边界、错误展示、控制器、发送与模型选择共 5 文件／96 项通过，另有隔离 Edge 浏览器 1 项通过，核对真实工具栏位置、悬停文案与切换后更新；类型检查通过。命令入口、截图与验证限制见[聊天说明](chat.md)。

Agent 固定自动选择，不提供模型或参数配置，不保存独立的手动参数状态。新提交的 `generationOptions` 固定为空对象 `{}`。图片／视频复用公共画布目录；所选模型有 `capabilities` 时提交选中 key，没有时只提交 `model` 与 `params`，不从 `/canvas/config` 推断能力。发送层不额外校验面板与模式是否匹配；实现和请求字段见[聊天说明](chat.md)。

[聊天模型选择测试](../../src/page/canvaspage/chat/useChatModelSelection.test.tsx)覆盖配置默认模式优先、不可见时取首个可见模式、无可见模式、切换参数原值及运行锁；[素材范围测试](../../src/page/canvaspage/chat/chatModelValidation.test.ts)覆盖上下限、未声明类型和总数。[参数弹层测试](../../src/page/canvaspage/chat/ChatComposerParameters.test.tsx)与[节点控件测试](../../src/page/canvaspage/nodes/CanvasNodeModelControls.test.tsx)覆盖无模式图片、三个入口隐藏自动时长区域／摘要／无障碍时长、首页、Chat 与节点均展示 `adaptive` 及原始值写入。隔离夹具不代表真实后端联调。

## 当前配置接入约束

模型必填 `require_face_audit`（boolean），表示节点生成需要审核，不代表素材已通过。[节点生成前人脸审核](runner.md#节点生成前人脸审核)按最终模型配置对未登记的 GS 素材执行。首页和画布 AI 会话只[展示已有标记](chat.md#人脸审核图标)，不会因此创建或查询审核批次。参数支持 JSON 值；max=null/缺省表示未设置上限。首页、聊天和节点均隐藏 -1 时长区域及摘要；adaptive 比例在首页、聊天及节点均展示；节点状态和请求保留原值，不自动选择首项。节点选择失效时按当前模型优先、目录顺序补选适用组合。所有目录版本仅原样保留、不参与判断。完整字段、展示规则及状态源清理及尚未迁移的素材路径见[画布配置接口](canvas-config.md)。

## 配置消费边界调整

三个配置接口直接采用业务成功响应，不执行前端结构、引用、数量或参数合法性校验；已移除共享目录 retry 以及节点、创建面板和聊天模型菜单中的配置重试入口。图片模型适配器只返回当前模型 ID，不检查目录资格或替换默认模型。参数值仍保留原类型；自动时长在三个入口均隐藏整个区域及摘要，adaptive 比例在首页、聊天及节点均展示。当前行为以[配置职责边界](canvas-config.md#当前前端职责边界)为准；Chat 发送校验已按下节职责调整，由后端执行业务判断。


## 2026-11-21 Chat 生成面板

Chat 的 generationOptions 仅包含当前 image/video 面板的 model 和 params；视频能力位于 params.capability。参数状态直接保存接口 JSON 原值，发送只遍历当前模型层级的参数键，不反查选项、不补缺值、不带其他层级的旧键。目录缺失时仍保留当前模型 ID，但不借用旧参数。调用方直接使用 `canvasModelAvailability` 的共享媒体数量校验，交互入口还检查模型／模式身份与可用性；Agent 不发送生成面板。Chat 仅在展示层隐藏 `-1` 时长，`adaptive` 比例正常展示；已选择的原值照常提交。字段见[聊天](chat.md#请求格式与核心字段)。

2026-11-21 协议确认：视频 `params.generate_audio` 为可选字段。选择阶段仍可使用模型目录明确提供的 fixed/default 初始化；发送阶段仅提交当前值，缺少时不补默认值、不拦截，已有 `false` 不作为缺省过滤。该调整不要求移除模型目录的音频选项，也不改变现有人脸审核策略。

## 文本与媒体统一提交原值

文本、图片和视频提交均按当前模型层级投影节点已有参数键，原始值不改写；缺少目录或模式时不补值，也不带旧层级参数。空白节点创建仍使用服务端明确默认值；显式切换模式时采用该模式的接口默认值。入口为 `canvasConfigRuntime.ts`、`CanvasNodeModelControls.tsx` 和 `runner/canvasMediaGeneration.ts`；见[统一生成链路](runner.md#三类节点统一生成链路)。

更换模型时保留目标模型内可点的当前模式，否则按模式菜单顺序选首个可点项，并采用目标层默认参数；素材变化遵循上方“素材驱动的自动选择”规则。文本操作区显示已选 `inputs.capability`。生成请求仅视频发送当前模型确实声明的 capability，文本及图片模式只用于选择参数集合。
## 素材联动验证（2026-11-24）

本轮 `npm run typecheck`、`npm run build`、`git diff --check` 通过。构建保留既有大分包提示，没有构建失败。11 个定向测试文件共 89 项通过：`canvasModelAvailability`、`chatModelValidation`、`useChatModelSelection`、`ChatComposerParameters`、`ChatComposerToolbar`、`CanvasNodeModelControls`、`CanvasNodeGenerationControls`、`useHomeChatComposer`、`canvasGenerationState`、`canvasConfigRuntime`、`useChatSend.serverValidation`。现有部分测试和新增 `canvasModelAvailability.test.ts` 仍受仓库 `.gitignore` 忽略规则影响，文件在本地可执行，未改变测试跟踪约定。

生产预览 `WEB_BASE=http://127.0.0.1:8897/muse` 下运行 `node scripts/canvas-toolbar-smoke.mjs --media-generation` 通过，覆盖空图片／视频节点、提交锁定、实际参数投影、Job 回写和刷新回读。首次运行发现脚本仍期待目录未声明的遗留参数；本轮同步更新相关断言后复验通过，未修改发送参数投影实现。模型及模式动态置灰由真实组件 DOM 测试验证，未将上述生成烟测当作三处完整真人交互验收。

本次沿用已有模型菜单、参数弹层和节点操作区边界，只传递素材计数并提取共享纯判断，没有新增完整 JSX 业务区域。已检查 `AiChatDialog`、`TaskNodeBottomPanel` 等存量较长组件，本轮不拆无关区域。节点写入和中文函数注释同步维护；API 当前响应因本机代理不可达未核对，真实生成服务未调用。

## 三处联动复查（2026-11-25）

发现并修复节点断线／删除上游后显式 `mediaInputs` 残留：共享连接维护现在同步清理该来源全部槽位，再由现有计数和选择逻辑重新匹配。未加载的远端引用、有效重复槽位及参数保留规则不变。行为与节点保存边界见[画布引用清理](canvas.md#删除引用与模型联动复查2026-11-25)。

首页 `useHomeChatComposer.test.tsx` 取消对模型选择 Hook 的替身，实际联动上传占位、成功结果、移除、模型切换、模式切换和参数保留。画布聊天新增 `useAiChatDialogController.materials.test.tsx`，实际挂载控制器、引用管理、模型选择及发送可用性，仅隔离历史恢复和上传网络；覆盖混合素材、无适用组合、上传成功／失败、删除和运行锁。节点测试通过真实 Store 删除连线及上游，核对双槽位清理、自动模式切换和撤销／重做。

菜单继续按素材数量置灰，展示文案以[当前菜单说明](#节点模型层级与提交原值)为准。每个 Entity 按一张图片计数，文本、Skill 不计入媒体数量；首页与画布聊天遵循 Chat 可见性，节点沿用全部模式。测试不替代真实模型服务和当前接口响应核对。

本轮验证：上述联动及相邻连接、分组、发送校验、参数菜单共 16 个 Vitest 文件、155 项测试通过；`npm run typecheck`、`npm run build` 通过，构建仍有大包体积提示。生产预览 `WEB_BASE=http://127.0.0.1:8897/muse` 下重新执行 `node scripts/canvas-toolbar-smoke.mjs --media-generation` 通过，覆盖空图片／视频发送、提交禁用、Job 回写、参数原值及刷新回读；使用隔离接口，未调用真实生成服务。当前模板接口仍因本机代理连接失败而未核对在线响应，节点字段依据及范围见上述画布引用清理说明。

## 全能参考优先验证（2026-11-25）

本节保留当时的验证记录；节点当前采用[连线保留可用模型](#节点连线保留可用模型2026-12-16)规则，首页和聊天继续使用全能参考优先规则。

后续优先级调整集中在共享纯函数、Chat 选择 Hook、节点协调与手选模型控件。回归同时检查同模型全能优先、跨模型按 list 选择全能、全能均不适用时按完整 list 兜底、入口隐藏模式、无匹配、清空素材，以及全能优先不影响其他有效模式的可选状态。首页和画布聊天测试实际挂载控制器；节点测试通过真实菜单修改 Store，并检查面板重挂载、增删槽位、参数、运行锁和撤销／重做。普通参数编辑、占位替换及有效手选不触发重新排序。

本次最终 16 个 Vitest 文件、160 项测试通过，`npm run typecheck`、`npm run build`、`git diff --check` 通过。构建保留已有大分包提示；独占生产预览下再次运行 `node scripts/canvas-toolbar-smoke.mjs --media-generation` 通过，检查空图片／视频发送、提交禁用、Job 回写、参数原值及刷新回读。测试使用隔离接口，未调用真实生成服务；当前 `node-templates` 请求仍因本机代理连接失败返回 HTTP 000，未取得在线响应。没有新增节点或请求字段；现有节点结构、版本及素材边界不变。菜单和协调组件职责继续复用，没有新增完整 JSX 区域；相关说明同步到首页会话、聊天和节点按钮文档。

## 视频动作的模型选择

视频编辑 `video_edit` 与视频延长 `video_extend` 创建新下游时，目标能力分别为 `video_edit`、`video_extension`。`canvasStore.createVideoDownstream` 从 `/canvas/config/models` 的 `data.models` 按接口顺序查找 `node_type: video` 且声明目标能力、满足一个视频引用数量约束的模型。原节点 `inputs.model.id` 精确匹配且适用时优先沿用；ID 缺失、下架或能力／素材限制不适用时，选 list 中第一个适用模型，不采用配置默认模型优先级。全部不可用则拒绝创建并提示，不改原节点。

新节点 `inputs.model.id` 为选定模型 ID（string）；`inputs.model.version` 保留空白模板原值。`inputs.capability` 为上述能力键（string）；参数采用目标能力 `params` 中 `fixed` 优先于 `default` 的 JSON 原值，再经现有映射写入 `inputs.parameters`，不复制原视频的生成参数或其他模式参数。不新增字段、默认值或版本推断，字段映射来源见 [canvasConfigRuntime.ts](../../src/page/canvaspage/canvasConfigRuntime.ts)。

创建与连线原子完成，操作区首次挂载保留有效模式，避免先创建默认模式再连线造成全能参考重选。此入口不修改普通素材增删和手选模型规则，也不新增持久化锁定状态。完整交互、节点模板核对限制及验证结果见[视频编辑与延长](node-actions.md#视频编辑与延长下游卡片)。

## Entity 按图片计数（2026-11-25）

依据用户确认，`countMediaKinds` 对每个 `entity` 条目累加一次 `image` 与 `total`。首页、画布聊天、节点请求槽位计数及节点素材展示均复用该规则；例如一个 Entity 加两张图片得到 `{image:3,video:0,audio:0,total:3}`。Entity 主图和多视图数量不影响名额；只改变素材限制判断，不把节点 kind、引用 type 或发送的主体对象改成普通图片。原有按引用 key／节点 ID 去重、显式槽位计数和入线去重保持不变。

Entity 增删参与既有全能参考优先匹配、模型／模式置灰和发送门禁；移除超限 Entity 后恢复可用状态。10 个相关 Vitest 文件共 97 项通过，覆盖单主体、多视图、混合图片、图片和总数上限、首页实际主体选择／移除、画布聊天、节点真实菜单及撤销重做；`npm run typecheck` 通过。本轮未执行生产构建或浏览器冒烟。当前 node-templates GET 仍因本机代理失败（HTTP 000）未取得响应，依据 `src/api/canvasConfig.ts` 和已有 Entity 样例核对；没有节点字段或请求协议变更。

## 会话统一接收 Entity 后匹配

画布会话的 `composerMaterialCounts` 从 `useAiChatDialogController` 合并后的全部素材计算，包含 `selectedEntities[].reference`，修复此前仅统计普通附件、直接从 Entity 弹层加入时未触发匹配的问题。输入先按节点／附件身份去重，再用已有 `countMediaKinds` 统计；一个主体计入一次 `image` 和 `total`。展示、候选与匹配共用该有序素材源，不在 Entity、档案或上传入口分别执行选型。

继续使用原有全能参考优先规则和当前模型目录限制：类型或数量变化触发匹配，审核更新和单纯重排不覆盖手选；同一模型／能力组合保留参数，无可用组合则阻止发送。运行中冻结选择，结束后按最新草稿匹配；不会强制切换 Agent／图片／视频大类。实际回归与当前接口限制见[会话统一接收](chat.md#会话接收处统一混排与模式校验)。

## 自动时长统一展示（2026-11-27）

首页 `HomeChatComposer` 和 AI 对话通过 `ChatComposerToolbar`、节点通过 `CanvasNodeModelControls` 复用 `ChatComposerParameters`。有效时长为 `-1`（数字或字符串）时，即使选项还包含 5、10 秒，也不渲染整个时长 fieldset、标题、滑块／选项，按钮摘要、title 和 aria-label 同时不含时长。fixed 优先于当前参数值；恢复普通时长后区域和摘要重新显示。其他参数及 adaptive 原有规则不变。

隐藏只影响渲染，不调用参数变更、不删除或替换原值。Chat 仍通过 `buildChatGenerationOptions` 提交 `generationOptions.video.params.duration_seconds`；节点通过 `prepareCanvasRequestNode` 保留 `inputs.parameters.durationSeconds`。两者仍要求当前模型层级声明该参数且运行态已有该值，发送阶段不补值。

验证依据：参数组件测试覆盖 chat/node 两种展示、fixed／当前值、数字／字符串 -1、混合时长选项、普通时长恢复和 Chat 请求原值；节点请求测试覆盖数字 -1 投影和原节点不变。节点 DTO 对照 `src/api/canvasConfig.ts` 及[模板核对依据](canvas-config.md#画布节点结构核对依据)，本次只改展示，不改节点结构。当前模板 GET 被本机代理拒绝（HTTP 000），未核对当前响应；测试采用已有结构夹具，不代表真实后端联调。

实际验证：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/chat/ChatComposerParameters.test.tsx src/page/canvaspage/nodes/CanvasNodeModelControls.test.tsx src/page/canvaspage/runner/canvasMediaGeneration.test.ts` 共 3 文件／48 项通过；`npm run typecheck` 通过。测试首次因沙箱 `spawn EPERM` 无法启动 esbuild，提升权限后执行通过。本次修改的两个测试文件受现有 `.gitignore` 规则忽略，仅保留在本地工作区。浏览器工具因现有 Chrome profile 占用无法连接，未进行真实页面及接口抓包验证。

## adaptive 名称直接展示（2026-12-05）

依据用户提供的模型选项截图，`{ "name": "adaptive", "value": "adaptive" }` 在节点比例选项、已选摘要、title 和 aria-label 中均显示 `adaptive`；后端返回其他名称时原样展示该名称。`ChatComposerParameters.tsx` 移除两处固定“自适应”文案及摘要按 value 补文案的例外，继续使用匹配选项的 `name`。四角图标及保存／提交原始 `value` 的规则保持不变；首页、聊天和节点均展示该选项。

本次仅修改已有摘要与比例标签函数，沿用参数控件职责边界，不新增 JSX 区域。已对照 `src/api/canvasModels.ts`、`src/api/canvasConfig.ts` 和[模板核对依据](canvas-config.md#画布节点结构核对依据)，没有节点字段或适配变更；当前模板 GET 因本机代理连接失败返回 HTTP 000，未核对在线响应。验证使用用户选项样例及自定义名称，不能代替真实后端联调。

实际验证：定向运行 `ChatComposerParameters.test.tsx`、`CanvasNodeModelControls.test.tsx`，共 2 文件／30 项通过；更新的名称用例在修改前两项失败，修改后通过，覆盖选项、摘要、title 和 aria-label 的原样展示。定向测试因沙箱内 esbuild `spawn EPERM` 改为沙箱外执行；测试文件沿用现有 Git 忽略规则。`tsc --noEmit -p tsconfig.json` 和本次文件的 `git diff --check` 均通过。本次未执行生产构建或浏览器视觉验收。

## adaptive 三入口统一展示（2026-12-05）

首页和 AI 对话通过 ChatComposerToolbar、画布节点通过 CanvasNodeModelControls 共用参数控件。isHiddenCanvasParameterValue 现在只识别自动时长，不再将 aspect_ratio 的 adaptive 视为隐藏值；三个入口均按目录 options[].name 展示该选项、选中摘要、title 和 aria-label，允许选择并原样提交字符串 adaptive。固定值仍只读，duration_seconds 的数值 -1 与既有字符串 "-1" 仍隐藏且保留请求原值；show_in_chat 的模式可见性保持不变。

本次业务修改仅位于 src/lib/models/canvasModelCatalog.ts 的共用展示判断和中文职责注释，复用现有参数组件，不新增或调整 JSX 区域。回归测试扩展现有 chat/node 用例，检查固定与非固定 adaptive、自定义目录名称、选项点击回调、请求原值及自动时长隐藏；不额外拆分现有测试职责。模型、画布配置、聊天和执行说明已同步，历史浏览器结果明确保留为历史依据。

节点协议依据为 src/api/canvasConfig.ts、既有 node-templates.http.json 样例及[模板核对依据](canvas-config.md#画布节点结构核对依据)。当前 GET http://localhost:8888/imagestudio/imgapi/v1/canvas/config/node-templates 返回 HTTP 401，未核对当前响应；本次未改动节点身份、类型、状态、输入值、内容、结果或持久化字段。

实际验证：修复前 ChatComposerParameters.test.tsx 的 4 个回归场景失败；修复后运行 ChatComposerParameters.test.tsx、CanvasNodeModelControls.test.tsx、canvasModelCatalog.test.ts、canvasMediaGeneration.test.ts，共 4 文件／64 项通过。测试因沙箱内 esbuild spawn EPERM 改为沙箱外运行，参数组件测试仍受既有 Git 忽略规则影响，保留在本地工作区。tsc --noEmit -p tsconfig.json、git diff --check、UTF-8 与新增说明锚点检查均通过。未执行浏览器视觉验收、生产构建或真实后端联调。
