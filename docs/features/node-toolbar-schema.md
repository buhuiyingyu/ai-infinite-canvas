# 节点顶部按钮协议

本页记录当前节点按钮的数据边界。画布持久化卡片包中的节点不含 `ui`、`ports`，普通节点按钮顺序、文案和显隐来自 `/imagestudio/imgapi/v1/canvas/config` 的节点类型、动作与 `slots.toolbar`。组与多选优先使用 `selection_slots`，没有可用动作时展示[默认组合](canvas-config.md#组与多选顶部操作条)。画布节点结构见[画布配置](canvas-config.md)，保存方式见[卡片包](flows.md)。

## 节点顶部操作条外观

文本、图片、视频、音频、Entity 和组节点的 [GraphActionToolbar](../../src/page/canvaspage/nodes/GraphActionToolbar.tsx) 与[多选打组操作条](../../src/page/canvaspage/components/CanvasGroupPreview.tsx) 共用 [NodeTopToolbar](../../src/page/canvaspage/nodes/NodeShell.tsx) 提供的外框和按钮样式。单击和框选单卡松手后，操作条距节点名称均为 12px，原有最大宽度和横向滚动保留。多选入口沿用自身的预览框和位置计算，按钮交给组工具栏的选区模式渲染。

- 外框为 `#1F2230`，无边框，圆角 10px，最小高度 39px，内边距 4px，相邻操作间距 2px。投影为 `0 8px 28px rgba(0,0,0,.22), 0 2px 6px rgba(0,0,0,.14)`。
- [按钮样式](../../src/page/canvaspage/nodes/graphActionToolbar.less) 只作用于操作条内。图文按钮高 31px，内边距 6px × 10px，图文间距 6px。沿用 Geist 和 Noto Sans SC，白字 13.5px、行高 19px、字重 600。白色图标线宽 2px，图文按钮图标 14px。
- 纯图标按钮为 26px 正方形，图标 15px。普通动作和[提示词／主体描述入口](../../src/page/canvaspage/nodes/function/prompt-info.tsx) 仅在图标可用且无需文字时标记 `data-icon-only`，加载中或缺图时保留文字宽度。该标记仅用于 DOM 样式。
- 按钮圆角 7px，默认透明，悬停及展开时叠加 10% 白色，按下时叠加 16% 白色。分隔线宽 1px、高 14px，左右各 3px，使用 22% 白色。禁用、焦点、菜单项和提示词弹窗沿用原有行为及样式。

本次模板 GET 返回 HTTP 401，未取得当前登录态响应。按[画布节点结构核对依据](canvas-config.md#画布节点结构核对依据)、[接口类型](../../src/api/canvasConfig.ts)和[现有样例](../../src/page/canvaspage/fixtures/node-templates.http.json)核对六类节点的类型、来源、分组、布局和任务节点的状态、连接、输入及结果。操作条未读写或变更节点数据，旧样例不作为最新协议证明。

验证覆盖 `mediaToolbar.test.tsx`、`groupToolbarLayout.test.ts`、`TablerIcon.test.tsx` 共 61 项。隔离 Edge 挂载真实共用组件，核对 39px 外框、投影、按钮和分隔线、图标加载失败、悬停／按下、菜单回调、提示词弹窗 6px 间距、390px 横向滚动及待建组外框。未在登录态画布逐类执行实际业务操作。

多选打组同步后，隔离 Edge 对比真实 `CanvasGroupPreview` 与使用相同图标和文案的 `GraphActionToolbar`，两处外框均为 75×39px，按钮为 67×31px，图标为 14px，投影、文字和配色一致。多选按钮的悬停及按下状态通过。工具条与偏移单测 39 项通过，`canvas-selection-handles.browser.test.ts` 首次在批量连线悬停时超时，独立重跑通过，覆盖点击打组及快捷键打组。

## 顶部操作条间距（2026-12-18）

多选时，[CanvasGroupPreview](../../src/page/canvaspage/components/CanvasGroupPreview.tsx) 将操作条水平居中放在选框上方，操作条底边与选框顶边的距离和单组一致，均为 `12 + 25 × zoom` 屏幕像素。选框上移时，操作条可部分或完全移出视口，移回后仍在原来的相对位置。取消视口顶部 8px 限制后，操作条不会停在顶部遮挡选中内容。拖动和视口移动期间的显隐规则保持不变。

2026-12-24 在隔离 Edge 中以 100% 缩放平移画布，比较框选与打组后的初始位置、操作条部分出界、操作条完全出界、选框完全出界和移回原位。五次测量中两种操作条的上下沿坐标均一致，均水平居中，底边距框顶 37px。模板 GET 返回 HTTP 401，未核对在线响应。验证使用[仓库模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)，依据[画布节点结构核对说明](canvas-config.md#画布节点结构核对依据)及 `src/api/canvasConfig.ts` 确认改动仅涉及屏幕定位，不读写节点字段。

普通、组和 Entity 的操作条底边统一距节点最上方可见内容（包含名称）12px，间距为屏幕像素，不随缩放变化。普通节点名称位于节点框内；组名和 Entity 标签伸出框外，先按缩放补偿名称位置，避免把框外名称占用的高度误算成空白或盖住名称。名称布局、操作条尺寸、按钮和触发行为均不变。

原 `groupToolbarLayout.ts` 扩展并迁为共用 `nodeToolbarLayout.ts`，导出 `NODE_TOOLBAR_GAP=12` 和 `getNodeToolbarOffset(zoom, kind)`。普通节点单选时 `SchemaNodeControls` 使用 12；组 `GroupNodeActionToolbar` 使用 `12 + 25 × zoom`；Entity 使用 `12 + 9 × zoom`。25／9 为现有名称区域伸出节点的画布距离，已计入 1px 外框边框。框选只命中一张普通卡或主体卡时，松手后直接沿用单击时的顶部偏移和底部输入面板位置，不增加选框留白。 仅框住同一组全部成员时，松手后沿用单组偏移。多组只显示一个会话按钮，见[选区槽位](canvas-config.md#组与多选顶部操作条)。

隔离 Edge 在 10%／25%／50%／100%／200%／800% 下逐类测量名称顶部与操作条底部，18 组间距均为 12px（浮点误差小于 0.001px）；普通和组使用实际操作条组件与原名称几何，Entity 使用真实组件。`groupToolbarLayout.test.ts` 扩展为三类节点的 5 个缩放用例，与 `mediaToolbar.test.tsx`、两个端口测试及命中测试共 58 项通过，TypeScript 检查通过。当前模板 GET 为 HTTP 401，沿用现有模板和 `src/api/canvasConfig.ts`，未核对最新响应；本次没有修改节点结构或字段，未执行生产构建或真实接口联调。同步调整的悬停加号层级与低缩放尺寸见[画布说明](canvas.md#两侧加号固定屏幕尺寸2026-12-18)。

本次涉及组件均在原职责中调整布局；共享偏移为无状态纯计算，复用现有工具文件，不增加业务区域或新全局状态。

## 运行态绑定

历史配色核对（当前节点外框见[节点顶部操作条外观](#节点顶部操作条外观)）：此前操作条背景及同色外边框统一为 `#1F2230`，提示词弹窗与复制按钮默认底色也为 `#1F2230`。隔离 Edge 实测背景 `rgb(31,34,48)`，无名称悬停提示、点击回调、复制、Escape／焦点恢复、长文滚动及窄屏检查通过。截图位于 `artifacts/node-toolbar-final-color/`。

2026-12-18 顶部操作条配色：共用 `NodeTopToolbar` 使用 `#1F2230` 黑底和同色边框，文字及 `currentColor` 图标为白色；容器内 `--foreground` 为白色、`--muted` 为 `#333`、`--border` 为 20% 白色，让悬停／展开按钮及分隔线保持可见。变量只作用于工具条 DOM，Portal 菜单、提示词弹层和节点下方输入区保持原配色。节点、组及多选打组共用操作条同步，布局、尺寸、圆角、阴影、权限与操作分发不变。只调整已有容器样式，无新增界面职责、状态或节点字段，不拆分组件。

配色验证：隔离 Edge 挂载真实 `GraphActionToolbar` 及提示词弹层，测得背景 `rgb(23,23,23)`、文字与图标白色、悬停／展开背景 `rgb(51,51,51)`；点击回调、禁用状态及 0.5 透明度正常，Portal 弹层仍为白底，无页面异常。截图位于 `artifacts/node-toolbar-dark/`；UTF-8 与定向 `git diff --check` 通过。仅样式变更，未运行类型检查、构建或真实生成请求。

每个顶部动作由同文件 `GraphToolbarItem` 独立调用 `useTablerIcon`，按官方名称加载单个模块；加载中、失败和未知名称时保留按钮文字，下载完成只更新图标和尺寸，保持按钮 DOM、键盘焦点与专用提示词弹层状态。图标请求不参与动作执行中的禁用判断，不改变处理器调用或排序。

普通节点、组与多选工具栏的接口按钮只展示 `actions[].icon` 指定的图标。解组动作 `ungroup_node` 的位置优先按单组槽位排列。使用默认组合时，解组在会话按钮右侧，默认图标由前端展示项提供。`GraphToolbarItem` 不追加固定下拉箭头，菜单项各自读取自己的图标。图标缺失、无效或尚未加载时保留按钮文字，不按动作 ID 选择替代图标。

2026-12-14 原生图标替换验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；`node node_modules/vitest/vitest.mjs run src/components/TablerIcon.test.tsx` 的 22 项通过。另在一次性 Vitest 进程中将 `layers-difference` 加入现有参数化用例，23 项全部通过，覆盖所选图标的真实动态加载、SVG 渲染和无障碍属性；未改写测试文件。独立 Node／Vite SSR 探针未能加载该模块，不能替代项目 Vitest 环境结果；本轮未执行完整登录态画布交互或生产构建。

`actions[].icon` 是可选的 Tabler 名称字符串，`GraphNodeAction.icon` 原样保留，不再限制为本地图标枚举或经过额外白名单。`GraphActionToolbar` 与 Try 共用 `src/components/TablerIcon.tsx`，直接读取官方 React 图标；名称不存在时不抛渲染异常，保留按钮文字。动作 ID 的执行注册与图标名称分开，删除图标名单不改变执行权限或处理器绑定。完整字段约定见[接口图标](canvas-config.md#接口图标统一使用-tabler-名称)。

`src/page/canvaspage/nodes/action/action.ts` 按动作 `id` 绑定前端执行模块；它不把 `handlerFile`、`scope`、提示或 React 事件写入节点。`GraphActionToolbar.tsx` 与节点控件按配置展示，未注册的顶部动作跳过，开发环境按作用域和 ID 仅警告一次。`open_history` 的旧流程版本面板已删除，当前没有执行绑定；如果配置仍给出这个 ID，应作为不可执行动作处理，不能调用旧 `/flows/.../versions` 接口。打组、解组与删除的持久化请求另见[流程](flows.md#打组解组删除时序)。

组选区与普通多选共用 [GroupNodeActionToolbar](../../src/page/canvaspage/nodes/GroupNodeActionToolbar.tsx)。各自优先使用[选区配置](canvas-config.md#组与多选顶部操作条)。当前槽位没有可用动作时回退到包含 `add_group_to_chat` 的默认组合。点击时通过[组动作模块](../../src/page/canvaspage/nodes/function/add-to-chat.ts)加入会话，成员范围见[画布选区批量引用](chat.md#画布选区批量引用)。本次模板 GET 返回 HTTP 401，对照[现有模板说明](canvas-config.md#画布节点结构核对依据)、`src/api/canvasConfig.ts` 和仓库样例核对，未修改节点协议。

| 数据 | 所在边界 | 规则 |
| --- | --- | --- |
| `actions[].id`、`slots.toolbar[]` | 画布配置接口 | 决定动作身份及展示位置；具体枚举以当前登录态响应为准 |
| `actionConfig.action[].id/scope/handlerFile` | 前端运行态 | 只绑定执行模块，不进入卡片包节点 JSON |
| `connections.incoming/outgoing` | 持久化节点 | 双向连线引用，格式见[画布](canvas.md#节点与连接字段) |
| `ports`、`ui`、`selectionActions` | 已退役字段 | 不生成、不保存，节点校验遇到多余字段报错 |

当前节点模板接口在本次迁移时无法从本机访问；节点字段仍依[既有模板核对依据](canvas-config.md#画布节点结构核对依据)，登录态联调时须重新核对配置按钮是否仍下发 `open_history`。
