# shadcn/ui、Tailwind 与 Less 样式约定

## 无引用类名与重复声明清理

核对 Less 展开结果、业务源码、测试和脚本后，移除 21 个无样式或交互引用的自定义类名，涉及轻量面板、项目卡片、Markdown 标题、聊天输入与任务清单、画布容器、连线加号、输入输出句柄及新建菜单。保留动态拼接的聊天模式、三级和四级标题专属样式，以及定位菜单操作项和监听组合输入的类名。

- [InlinePanel](../src/components/InlinePanel.tsx) 保留 `rounded-none bg-muted border-0 shadow-none`、原间距选项及调用方最后传入的类名。原来的 `rounded-lg` 和重复背景色已由 `cn` 覆盖。
- [styles.less](../src/styles/styles.less) 移除旧预设行与工具栏按钮的样式，提示词输入容器只定义一次透明背景和无边框。页脚保留 `border-top: 0`，不再单独设置不可见的上边框颜色。编辑器高度仍可由展开状态覆盖。
- 隔离 Edge 在 1200px 和 420px 宽度分别对照组件组合页、节点操作区与打开的素材菜单。组件组合页包含轻量面板、项目卡片、紧凑输入、任务清单、连线加号、新建菜单和 Markdown 标题。清理前后 6 组截图的 SHA-256 均一致，仅覆盖本地模拟数据与这些界面状态。

## 画布交互样式

画布拖动框选、[多选预览](features/canvas.md#建组和批量复制)和[选中组](features/flows.md#组背景)在 `src/styles/base.less` 共用 `@canvas-selection-fill` 和 `--tc-selection-stroke`。底色为 `#7B5BFF`、10% 不透明度，1px 描边使用同色、86% 不透明度。选区和预览使用 `border-box`、6px 圆角和 1px 紫色虚线，拖动中的框选矩形与松手后的选框共用屏幕尺寸的圆角和线宽。松手后若为单卡或单组，移除原生多选遮罩，不绘制 `.tc-group-preview`，由选中对象自己接收点击和拖动。选中已有组时，组壳保留 1px 实线，组名位置不变。

画布有多选预览（含多组、同组、跨组和组内外混选，`data-group-preview="true"`）时，`.react-flow__nodesselection-rect` 背景透明且无描边，避免重复着色。原生多选框仍负责交互，预览层不拦截指针。打组、单选和清空选区后由[选区逻辑](../src/page/canvaspage/useCanvasSelection.ts)移除原生遮罩，避免透明矩形挡住成员。[断开连线按钮](features/canvas.md#曲线与折线的共用显示)仅在悬停时挂载到 React Flow 连线标签层，位于组背景上方，普通节点和原生选框仍可遮挡它。按钮使用 `size-[20px]` 并抵消视口缩放，点击区域保持 20×20px。

`scripts/canvas-selection-handles.browser.test.ts` 检查拖动和松手后的背景色、内描边及原生多选框透明状态。配色仅作用于展示层。节点模板 GET 返回 HTTP 401，按[现有模板核对依据](features/canvas-config.md#画布节点结构核对依据)和仓库样例检查六类节点的布局边界，未修改节点或保存数据。

[styles.less](../src/styles/styles.less) 中，视口平移缩放和大选区拖动分别列出需暂停效果的节点，共用 `.pause-node-effects()` 关闭模糊、阴影、滤镜与过渡。两种状态都暂停玻璃扫光。大选区激活时即关闭连线过渡，无需开始拖动。四种连线用 `.highlight-compatible-handle()` 生成同类型与通用端口的高亮规则，保留各自的描边和光晕颜色，始终排除加号端口。

姿势、角度与灯光、图片候选、提示词、案例抽屉和项目面板直接传入内联样式对象，保留原尺寸、颜色和换行规则。编译前后按选择器展开比对，`styles.less` 中 203 项选择器的声明、取值和 `!important` 标记一致。

隔离 Edge 使用本地模拟数据对照修改前后的组件，23 组截图一致。覆盖 1320px 与 375px 的启动失败、403 和 404，摄像机与主辅光调整，两类连线，项目账号选择，以及公共案例、自定义案例和删除确认。另核对滑块范围、步长、应用参数、连线路径、只读隐藏和按钮操作。未向真实服务提交任何修改。

## 聊天和节点编辑器样式清理

- `AiChatDialog.tsx` 根据模式挂载 `ChatCompactEntry` 或 `ChatComposer`。[ChatDialogSurface](../src/page/canvaspage/chat/ChatDialogSurface.tsx) 保留原折叠容器、展开态 Sheet、动态模式类和文件拖入高亮，拖宽热区仍在内容卡片外侧。行、输入槽、工具和操作区四个类只出现在紧凑输入框中。`styles.less` 与 `aiChatPanel.less` 移除了限定展开态的旧网格和间距规则，保留动态模式类、展开面板容器和真实输入框样式。
- 待回答问题卡使用 `AskUserPendingCard.tsx` 中的局部工具类。已移除旧问答卡 `.tc-ai-chat-ask-user-pending` 及旧上游预览 `.tc-task-node__upstream-preview` 的规则。部分历史浏览器脚本仍用这两个类定位或检查元素缺席，当前业务组件没有输出这些类。
- `PoseEditor.tsx` 保留冒烟脚本定位的 `.pose-editor__modal`，去掉其余没有样式或交互引用的 `pose-editor__*` 类名。三个模式的布局仍由原有 Tailwind 类和内联尺寸控制。`PromptSampleDrawer.tsx` 的提示文字移除浏览器无法解析的 `red.5`、`red.6`、`teal.6`，继续继承原有文字颜色。

清理前后用隔离 Edge 挂载组件并比对截图。姿势、深度、尺寸三个模式，公共案例加载错误、自定义案例校验错误和解析成功，以及 1000px、375px 两种宽度下的紧凑输入与展开问答，共 10 组截图一致。验证使用本地模拟数据，未提交真实上传或生成任务。

## 用量统计基础组件（2026-12-08）

分页新增官方 base-nova `pagination.tsx`（来源：`https://ui.shadcn.com/r/styles/base-nova/pagination.json`），保留官方结构、默认样式及 Link／Previous／Next／Ellipsis 组合，仅适配项目导入、Tabler 图标、中文默认文案和注释，不新增依赖。用量页直接使用 Pagination 系列，容器仅调整右侧对齐。2026-12-10 接入后端分页：加载、失败、空结果和首尾边界的禁用链接无 href，并通过 `aria-disabled`、`tabIndex=-1` 及 `pointer-events-none` 禁用；可用链接拦截默认导航后查询目标页。禁用透明度沿用官方 Button 的 aria-disabled 样式，桌面显示中文上一页／下一页，窄屏保留图标及可访问名称。任务使用现有 Select 单选，模型启用相同组件的原生 multiple 模式；保留纯文字选中底色、192px 等宽触发器，多个模型时显示“已选 N 个模型”，没有圆点和视觉对勾，原生 aria-selected 和多选语义保留。下载与重试使用 Button，未修改共享 UI 组件。

因[用量统计](features/usage.md)的实际需要，从 shadcn 官方 `https://ui.shadcn.com/r/styles/base-nova/` 注册表加入 `calendar.tsx`、`table.tsx`，日期输入字段使用同风格的 `label.tsx`。保留官方默认样式、属性与语义，仅适配本地导入、Tabler 图标和中文职责注释；Calendar 日期按钮把官方焦点引用连接到真实 Button，以支持方向键焦点移动。Table 重新引入用于实际页面，不恢复此前未使用的其他组件。

日期选择按用户动图采用官方输入型 Date Picker 组合：两个 Input 各自展开 Popover／Calendar（`mode="single"`），父级协调互斥。日历 Nav 扩展点用本页 shadcn Button 提供月／年切换；日期网格与选择保留官方行为。日历局部使用官方 `--cell-size` 变量及 day 类设置 36px 日期格，容纳四个导航按钮；通过 classNames.day_button 将日期按钮设为居中的 28×28px，选中／hover 同尺寸；本页覆盖日期按钮的 focused 与 focus-visible ring 为 0，去掉选中和点击外圈，未选中日期的键盘焦点使用浅色底色。不改全站 Calendar 默认尺寸。开始日历的禁选和导航范围由草稿结束日期前 179 天至结束当天决定，结束日历仍可查历史，具体边界见用量统计说明。中文 locale 来自 `react-day-picker/locale`。新增依赖和锁定版本为 `react-day-picker@10.0.2`、`date-fns@4.4.0`，间接依赖包含 `@date-fns/tz`。不调整全站主题，不新增 Less；业务区只用 Tailwind 设置宽度、留白、列宽和响应式排列。日期弹层宽 320px，受视口两侧 16px 约束；表格自身承接横向溢出。

## shadcn 工具入口精简（2026-12-02）

`src/lib/utils.ts` 删除无调用的 `formatFileSize`，只从既有 `cn` 包再导出 className 合并函数，继续满足 `components.json` 的 utils 别名。原组件样式、依赖及 CLI 配置不变。验证见[函数级冗余清理](engineering/development.md#函数级冗余清理2026-12-02)。

## 未接入的 UI 组件清理（2026-12-02）

删除 `src/components/ui/` 下无业务、脚本或测试调用的 `avatar.tsx`、`checkbox.tsx`、`progress.tsx`、`table.tsx`。当前用户头像继续由 `WorkspaceUserMenu.tsx` 使用原生图片展示；现有界面、样式入口及依赖保持原实现。`components.json` 使用的 `src/lib/utils.ts` 仍作为 shadcn 生成入口保留。此次整文件删除未新增 JSX、状态或事件职责，无需拆分存量组件；验证结果见[闲置源码清理](engineering/development.md#闲置源码文件清理2026-12-02)。

新手教程和空画布提示的组件、定位类、Tailwind 类及内联遮罩、测量定位样式已随实现删除；没有单独的教程 Less/CSS 文件或专属依赖需要保留。共用 Button、PanelCard、主题变量和其他浮层样式继续服务现有功能，不新增隐藏教程的样式规则。

业务和全局自定义样式使用 Less；Tailwind 4 框架入口保持 `src/styles/tailwind.css`。本轮恢复 11 个 Less 文件、直接开发依赖与原 Vite 预处理配置，保留已经完成的组件统一、语义变量和冗余清理。

## 唯一视觉规范

- src/styles/tailwind.css 是唯一主题入口，使用 Tailwind 4、Geist／Noto Sans SC 字体与 shadcn 语义 token。主色、文字、背景、边框、焦点和圆角集中定义；业务消费 bg-card、text-muted-foreground、border-border 等工具类。
- 只维护浅色界面，原生控件使用 color-scheme: light，系统深色偏好不切换主题。
- 优先使用现有 Base UI base-nova 组件。按钮采用 default / secondary / outline / ghost / destructive / link，图标按钮使用 icon / icon-sm / icon-lg。页面不再覆盖通用圆角、边框、颜色、焦点、悬停和禁用外观。
- 没有 CSS、交互或维护脚本引用的旧自定义类已删除，保留状态与定位契约；不把旧类名换成另一套样式封装。同用途组件使用同一套默认外观：卡片使用官方以 ring-1 绘制边界的 Card，浮层外壳使用 PanelCard，轻量内容区使用 InlinePanel；间距、宽度、网格和响应式布局用 Tailwind。不要为细微差异新增视觉组件或另一套 token。

## 画布加载失败页按钮

`src/styles/styles.less` 为[画布加载失败页](features/canvas.md#功能与数据流)的两个按钮局部设置配色。重试按钮沿用主按钮的白字和悬停透明度，背景与焦点环使用 Tailwind `violet-600`。返回按钮使用 `secondary` 浅灰底和 `secondary-foreground` 深色文字，悬停时加深底色。

选择器匹配 `main[role="alert"]` 下直接相邻的主按钮和返回按钮，依赖 shadcn 的 `data-slot="button"` 和主按钮的 `bg-primary` 类。单按钮错误页和缺少画布标识时的返回链接不匹配。若更换按钮变体或调整层级，需同步检查此处选择器。

## 全局字体

`src/styles/tailwind.css` 统一导入 `@fontsource-variable/geist` 和 `@fontsource-variable/noto-sans-sc`；后者在 `package.json` 中声明，`package-lock.json` 锁定为 5.3.2。两个字体包的 CSS family 名称分别为 `Geist Variable` 和 `Noto Sans SC Variable`，对应 Geist 与 Noto Sans SC 的可变字体版本，支持 100–900 字重。

`--font-sans` 按以下顺序设置，英文、数字优先匹配 Geist，中文匹配 Noto Sans SC；后面的系统字体仅在所需字形不可用或字体加载失败时接替：

```css
"Geist Variable", "Noto Sans SC Variable", -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif
```

`body`、Tailwind `font-sans` 和继承字体的表单控件共用此配置，覆盖工作区、画布普通文字及挂到 body 的浮层。`src/components/toast.tsx` 的 `ToastHost` 显式将 `fontFamily: 'var(--font-sans)'` 传给 Sonner，覆盖其内置系统字体；调用方仍可通过 `style` 覆盖。代码块保留现有等宽字体规则。页面字号、行高和字重仍由各组件定义。

字体文件由 Vite 打包到站点 `/design/assets/`，不请求 Google Fonts；包内 `font-display: swap` 允许加载期间先显示备用字体，`unicode-range` 让浏览器按实际文字加载所需字形分片，不主动预加载全部中文字体。新增字体会增加部署资源体积，首次加载所需分片后由浏览器缓存。

验证应同时检查生产构建中的字体资源与浏览器实际渲染字体，不能只检查 `font-family` 声明。使用隔离接口检查页面及控件；该检查不代表真实后端业务验收。

2026-12-15 实际验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、`node node_modules/vite/bin/vite.js build --mode production` 和本次文件的 `git diff --check` 均通过。构建仍提示 MediaInfo WASM 地址在运行时解析、部分 JS 分包超过 500kB；首次沙箱构建因 esbuild 子进程权限失败，允许子进程后最终构建退出 0。

独立生产预览配合隔离接口，用 Edge 的 `CSS.getPlatformFontsForNode` 核对首页正文编辑器的纯英文及数字、纯中文、混排和用户菜单；另将真实 `ToastHost` 隔离挂载并复用生产 CSS，核对通知混排，5 组样例均使用预期字体。1440px／390px 下分别检查系统浅色与深色偏好，4 组布局均保持浅色且无页面横向溢出；15 次字体请求均从 `/design/assets/` 返回 200，无页面运行异常。报告及截图位于本地 `artifacts/fonts/`，已检查两种宽度截图。未运行全量单测、画布业务流程或真实后端联调；外部菜单图片在隔离检查中被阻断，不作为图片加载验收。

## 组件与回调

接口图标统一入口为 `src/components/TablerIcon.tsx`：画布配置中使用 Tabler 名称的 `icon` 原样索引 `@tabler/icons-react` 官方动态加载表，使用到哪个名称才加载对应模块，不导入全量图标组件，不维护手写图标表、业务别名或额外白名单。`TablerIcon` 用于渲染，`useTablerIcon` 供需要按图标就绪状态决定容器／文字的组件使用；尺寸、stroke、class 和无障碍属性仍由各位置提供。同名请求和成功结果共用，切换名称隔离旧请求；未提供、未知、加载中或失败时不补图标，工具栏保留文字且加载完成不替换按钮 DOM。工作区菜单继续使用原图片地址；Image/Reel 会话封面直接使用 `cover_url || icon` 图片链接，不进入此加载器。字段与数据边界见[画布配置](features/canvas-config.md#接口图标统一使用-tabler-名称)和[项目会话图标](features/projects.md#image--reel-会话图标与封面)，官方加载表后缀修正与产物验证见[开发说明](engineering/development.md#tabler-接口图标按需加载)。

`src/components/ui/popover.tsx` 的 `PopoverContent` 支持可选 `positionMethod: 'absolute' | 'fixed'`，类型直接取自 Base UI `Positioner.Props`，参数交给定位层而非 Popup 内容层；省略时沿用 Base UI 默认 `absolute`。产品切换浮层显式使用 `fixed` 匹配桌面固定侧栏，其他调用方不受影响。锚点跟踪、Portal、边缘避让及开关动画继续由现有组件处理，详见[产品切换浮层](features/product-switcher.md)。

全局消息继续复用 `src/components/toast.tsx` 的 Sonner 宿主，默认顶部水平居中（`top-center`）。桌面与窄屏距顶部 64px，窄屏左右各留 16px，避开画布顶部导航按钮；`src/main.tsx` 的通知入口统一使用该位置，并将层级设为 80；宿主通过 `createPortal` 挂到 `document.body`，脱离 `#root` 的隔离上下文，高于弹窗、菜单与悬浮提示。“当前画布不可编辑”等所有页面通知共同使用此布局，调用方可通过宿主参数覆盖。节点下载通知复用此宿主，文件名使用省略样式并通过原生 `title` 展示全文，状态正文独立换行，不引入任务面板或全局 Store。

src/components/ui/primitives.tsx 已删除。现有 `src/components/ui/` 基础组件以 shadcn CLI 4.22.1 的 `base-nova` 模板为基础；没有业务导入的官方 `field`、`label`、`toggle-group`、`toggle` 文件已移除，后续若需要再通过 CLI 添加。业务按钮从 `src/components/AppButton.tsx` 导入，其余组件按用途导入。普通布局使用原生 HTML 与 Tailwind。

- `src/components/form-fields.tsx` 组合 InputField / TextareaField / SelectField 与标签、说明、错误，不依赖已移除的官方 Field / Label 文件。输入保留原生事件；选择项通过 options 提供，回调为 onValueChange(string | null)。选择器向 Base UI 提供值与显示标签映射，保留分组与禁用项，关闭菜单时也显示正确标签。创作档案的时间筛选使用独立的菜单式选择入口，复用主体卡片同款 DropdownMenu；表单场景继续使用这里的 SelectField。
- dialog-panel.tsx 的 DialogPanel 使用 open / onOpenChange，dismissible=false 阻止忙碌期间通过 Esc、遮罩或关闭按钮关闭。聊天素材已改用悬浮预览，因此移除仅为其添加的 `DialogContent.overlayForceRender`；共用 Dialog 恢复 Base UI 默认蒙版行为。
- `src/components/ChoiceGroup.tsx` 直接组合 Base UI ToggleGroup 与按钮样式，适用于必须保留一项的业务单选模式；选中按钮仅用白色背景和文字色区分状态，不显示下方投影，所有使用该组件的分类切换共用此外观；不依赖已移除的官方 Toggle / ToggleGroup 文件。
- Checkbox/Switch 使用 onCheckedChange(boolean)；官方 Slider 未传值时默认渲染两个滑块，单滑块调用方显式传入单项 `defaultValue`；Slider 的值及回调可为 number 或 readonly number[]，业务回调按这两种类型取单值。单滑块可用 `thumbAriaLabel` 为实际可操作的 Thumb 命名。Slider 的横纵向轨道和控制区尺寸匹配 Base UI 实际输出的 `data-orientation`，避免旧 `data-horizontal`／`data-vertical` 类未生效时轨道高度为零；Tabs 使用 onValueChange，不模拟旧事件。
- `src/components/ui/tabs.tsx` 的 `TabsList variant="line"` 使用现有 shadcn 样式；`TabsTrigger` 依据 Base UI 实际提供的 `data-orientation` 定位横向下划线或纵向侧线，选中项的 2px 线条随 `data-active` 切换。此前依赖不存在的 `data-horizontal`／`data-vertical` 属性会使线条高度为零；普通 Tabs 外观与业务切换状态不变。Mock 浏览器和生产预览已核对选中线条的计算高度、可见性及切换状态。
- hint.tsx 的 Hint 组合 Tooltip，保留子元素事件与 ref。菜单标题和菜单项必须处于同一个 DropdownMenuGroup。
- `AppButton` 的 loading 保留按钮文字、显示加载指示并禁用重复操作；`aria-pressed` 控制业务选中态外观，未使用的 `data-active` 样式已移除。官方 `Button` 不提供 loading。ScrollArea 的 viewportRef 指向真实滚动视口，聊天自动滚动仍使用该 ref。

共用 `src/components/ui/input.tsx`、`src/components/ui/textarea.tsx` 与 `src/components/ui/select.tsx` 的输入框、文本域和选择触发器聚焦外圈使用 `focus-visible:ring-1`（1px）；保留原有 1px 边框、`focus-visible:border-ring` 与 `focus-visible:ring-ring/50`，让焦点可辨认且外圈更细。直接使用 Input、Textarea、SelectTrigger，以及通过 InputField、TextareaField、SelectField 组合的字段统一生效；错误状态仍沿用独立的 `aria-invalid:ring-3`，画布节点选中边框由 NodeShell 单独维护。

## React 19 与 shadcn 模板同步边界

`components.json` 使用 `base-nova`、Tailwind 4 与 `tabler`；项目源码通过 `src/lib/utils.ts` 从既有 `cn` 包再导出合并函数，供 CLI 生成文件使用。升级时曾对照 shadcn CLI 4.22.1 的 25 个同名模板文件；后续删除无业务导入的 `field`、`label`、`toggle-group`、`toggle`，保留正在使用的官方组件与业务组合。业务加载、选中态由 `AppButton` 处理，字段组合由 `form-fields` 处理，单选组合由 `ChoiceGroup` 处理。`Hint` 在 React 19 中从 `children.props.ref` 读取子元素 ref，再与外部 ref 合并；`ActionBar`、面板和编辑器 Host 也使用 ref prop，不再使用 `forwardRef`。

保留的本地差异有明确调用前提：画布浮层按下文的统一层级表分配；`SheetContent.showOverlay={false}` 保持聊天侧栏外的画布可交互，`ScrollArea.viewportRef` 提供聊天真实滚动视口；关闭按钮使用中文可访问名称。保留组件的官方深色变体仍在源码中；`tailwind.css` 将 `dark:` 限定到显式 `.dark` 类，页面不添加该类，因此系统深色偏好不会切换组件外观。`Card` 使用官方分区和 `size` API；菜单与滑块使用 CLI 生成结构。新增组件先用 CLI 的 dry-run／diff 核对依赖及画布层级。`core-components.test.tsx` 检查业务按钮、字段和显式单滑块默认值，`hint.test.tsx` 在 jsdom 中检查两个 ref 指向同一按钮且卸载时清空。

这些组合仅解决实际调用需求，不再提供宽泛样式属性转换或通用兼容层。

聊天消息新增官方 base-nova `message.tsx`、`bubble.tsx`、`avatar.tsx`，直接读取 `https://ui.shadcn.com/r/styles/base-nova/<组件名>.json` 的源码及依赖后引入，仅添加中文文件及函数职责注释；所需 Base UI、`cn` 和 `class-variance-authority` 均已安装，未修改依赖或全局主题。业务布局通过 `Message` 的方向、`Bubble` 的 `default/secondary` 变体和 Tailwind 设置头像、宽度、圆角及间距；`aiChatPanel.less` 不再覆盖旧消息卡片的宽度及内边距。官方组件仍保留完整导出及默认能力，聊天仅使用当前所需的头像和气泡槽位。工具状态行沿用现有普通 `div`，具体行为、源码拆分与浏览器验证入口见[聊天消息展示](features/chat.md#消息气泡与工具调用展示)。

## Less 保留边界与顺序

Skill 共用展示已改用 AppButton／buttonVariants、Badge 和 Card，普通布局及响应式规则放在 JSX 工具类中。`src/page/components/skills/skills.less` 全部放入 `@layer components`，保留媒体覆盖位置、缩放／减少动效、紧凑封面占位及顶栏安全高度；Skill 浮层宽度需要以 `!important` 覆盖 Base UI 定位容器的桌面计算宽度，确保窄屏不越界。画布面板内边距及详情弹窗宽度由调用方工具类设置，普通控件外观不使用 `!important`。斜杠菜单使用菜单层 `z-60`；分类保留原生按钮事件，灰色分类继续可浏览。数据与交互说明见 [Skill 功能](features/skills.md)。

全站鼠标光标由 `src/styles/tailwind.css` 的基础层、`src/components/ui/` 的控件状态类及所属业务样式共同决定：可点击的按钮、链接、菜单项、选项和标签页显示 `pointer`；禁用控件显示 `not-allowed`；输入和可编辑内容显示 `text`。共用 Button、Input、DropdownMenu、Select、Tabs、Checkbox、Switch、Slider 对应的禁用样式允许鼠标命中自身，以便显示禁用光标，实际操作仍由原生 `disabled` 或 Base UI 的禁用状态拦截。`pointer-events-none` 继续用于图标、装饰层和不应接收事件的遮罩，不用作禁用控件的光标样式。单纯悬停预览的区域保持默认光标；画布拖动、缩放、绘制和文字编辑的专用光标优先于全局基础规则。

src/main.tsx 必须先导入 tailwind.css，再导入 App 和业务组件，保证 theme / base / components / utilities 的层顺序。全局与业务 Less 放在 @layer components，经 Vite 编译为 CSS，工具类可以覆盖局部布局；第三方 CSS 保持原引用。

业务 Less 用于画布几何、媒体裁切与比例、富文本内容、动态状态、复杂动画及第三方适配。base.less / styles.less 保留画布相关规则，其他 Less 就近存放。静态布局优先工具类；运行时坐标、缩放、测量尺寸和媒体进度可以使用内联样式。

### 浮层层级与堆叠边界

| 职责 | 层级 | 入口 |
| --- | --- | --- |
| 页面与组件内部装饰 | 0～10 | 卡片徽章、局部工具条；React Flow 自有内部层级不改写 |
| 页面／画布工具栏 | 20 | FloatingNav、底部操作条、批量操作条；节点顶部操作栏声明 20，但 React Flow NodeToolbar 的实际内联层级仍跟随节点排序 |
| 普通面板 | 30 | 新建、项目、档案、无蒙版聊天 Sheet、节点底部面板、画布 Entity 列表 |
| 弹窗与媒体预览 | 50 | Dialog、AlertDialog、模态 Sheet 的 Portal；PreviewModal 复用 Dialog；子流程编辑器 |
| 菜单 | 60 | 默认 Popover、DropdownMenu、Select、Skill／素材引用菜单 |
| 悬浮说明与媒体小预览 | 70 | Tooltip、ChatAttachments PreviewCard |
| 全局通知 | 80 | 挂到 body 的 ToastHost |

数字仅在同一堆叠上下文比较。`styles.less` 的 `.ui-modal-layer` 将 Dialog、AlertDialog 和 Sheet Portal 作为整体隔离；遮罩为局部 0、正文为局部 10，Base UI 子 Portal 保留父子关系，子菜单不会逃出所属弹窗。Skill 与素材引用等自定义菜单根据锚点寻找最近的 `.ui-modal-layer`，无所属弹窗时才挂到 body。无蒙版 Sheet 使用 `.ui-panel-layer` 的 30；嵌套弹窗 Portal 在父 Portal 内使用局部 80，覆盖父菜单与 Tooltip，整体仍低于 body 上的通知 80。不要给弹窗正文额外加全局高层级，也不要仅靠增大通知数值绕过 `#root` 的 isolation。

`PopoverContent` 的可选 `positionerClassName?: string` 作用于持有堆叠上下文的定位容器，省略时仍为 `isolate z-60`。画布 Entity 面板传入 `z-30`，使编辑表单和删除确认框可以连同遮罩覆盖列表。`DropdownMenuContent` 将可选 `collisionBoundary` 原样传给 Base UI 的 `Menu.Positioner`，类型取自其属性定义，未指定时沿用默认避让边界。Entity 画布菜单使用滚动区 DOM 元素限制定位，详见[主体管理菜单](features/entity.md#画布主体管理菜单与原位刷新)。

验证脚本 `scripts/layering.test.ts` 使用真实基础组件与隔离页面，检查桌面／窄屏弹窗、内部菜单、嵌套弹窗、通知及点击命中；不访问业务接口。画布 Entity 面板另由 `scripts/entity-menu.browser.test.ts` 验证。

src/lib/canvas-colors.ts 只提供 SVG 连线、网格及端口的业务颜色和 canvasRgba。音频、视频、字幕颜色用于类型识别；普通控件使用 shadcn token，不读取另一套控件色板。

不能凭字面量搜索删除运行时节点状态、聊天布局模式、编辑器选择状态或 Tailwind 主题映射。!important 仅在第三方状态和画布交互需要覆盖时保留，不用于普通控件外观。

Vite 的 Less 配置保留 `javascriptEnabled: false` 与 `math: 'strict'`，避免执行 Less 内嵌 JavaScript 及意外计算普通 CSS 表达式。Tailwind 入口不经 Less 编译，第三方库 CSS 保持原引用。

## 全局滚动条

在 `src/styles/tailwind.css` 的 `:root` 统一设置滑块默认色 `--scrollbar-thumb`（`#D4D4D8`）、悬停色 `--scrollbar-thumb-hover`（`#B4B4BC`）和按下拖动色 `--scrollbar-thumb-active`（`#A1A1AA`）。轨道透明，滑块两端全圆角。悬停正文不改变滑块颜色。

- `src/styles/base.less` 通过 `::-webkit-scrollbar` 系列伪元素设置页面和内部滚动区，横、纵滚动条均为 8px，`data-ux-panel` 自身及内部为 6px。仅支持标准属性时，根元素用 `scrollbar-color` 提供默认配色，面板使用 `thin`，交互颜色和实际尺寸由浏览器绘制。
- `src/components/ui/scroll-area.tsx` 的 `ScrollBar` 直接按 `orientation` 设置横向轨道高度或纵向轨道宽度。Base UI 输出的是 `data-orientation`，旧的 `data-vertical`、`data-horizontal` 选择器未命中，滑块可能缩到 0。按默认字号，10px 拖动区两侧各留 1px，滑块为 8px。轨道两端仍由 Base UI 定位。[用量模型列表](features/usage.md) 保留滚动槽位，并覆盖 Base UI 隐藏原生滚动条的规则。
- 桌面侧栏继续与背景同色，Skill 选择面板内的原生滚动条保持透明。已隐藏滚动条的区域不强制显示。

验证时保留无头 Edge 的原生滚动条，直接在滑块中央取样。普通滚动区、面板自身与内部列表、实际 `ScrollArea` 的三种颜色与拖动滚动均已核对，桌面侧栏和 Skill 选择面板拖动时仍无可见灰条。首页布局用例 `src/page/mainpage/homeChatLayout.browser.test.ts` 按当前 86px 正文高度检查溢出和默认颜色，`scripts/usage-page.test.ts` 检查模型列表的滑块宽度、颜色及滚动。两个本地用例均受仓库忽略规则约束。

## 全局样式精简

`base.less` 的滚动条 thumb、track 外观只定义一次；`data-ux-panel` 仅保留较窄尺寸及原生滚动条配置。`styles.less` 合并 taskNode / groupNode 外壳重置和句柄浅色边框，删除无调用的 `floating-nav-card`、`control-chips-menu`、InlinePanel emphasis 状态与两个无引用的气泡动画。全站颜色、字体及 `color-scheme` 由 `tailwind.css` 维护，基础 margin 复用 Tailwind preflight。

聊天发送按钮、节点预设创建按钮和媒体工具条执行／停止按钮使用现有 shadcn Button 的尺寸、圆角、焦点、悬停、按下与禁用外观，不再用 Less 或局部圆角类覆盖。当前隐藏的聊天标签栏不再保留专用 Less 规则；展开输入区网格只在 `styles.less` 维护，行间距保留实际使用的 12px，不再重复设置输入槽底部边框与内边距。聊天链接的键盘焦点提示仍保留。

动态拼接的 `tc-ai-chat--compact`，以及画布拖拽／连接状态、热区、布局和性能降级仍有调用，必须保留。节点内图片采纳／上传入口删除后，`styles.less` 的视口移动降级规则移除对应的 `task-node-image__upload-trigger`、`task-node-image__variant-adopt` 和 `task-node-image__variant-actions` 选择器，保留候选展开、媒体遮罩及其他仍在渲染的节点选择器。`MarkdownContent` 当前只由聊天入口以 `variant="chat"` 使用，删除无调用的 `tc-markdown--canvas` 规则；项目菜单两个无引用类也已删除。项目卡片和聊天折叠图标中被 Tailwind 工具类覆盖的普通外观声明一并清理，保留有效的定位、状态和交互样式。精简验证覆盖组件静态测试、生产构建及隔离页面的默认主题、按钮焦点／禁用状态和窄屏聊天输入布局；隔离模拟接口不等于真实后端验收。

本次实测：`npm run typecheck` 通过，共用组件定向测试 5 项通过，`npm run build` 通过（仍有大于 500 kB 的分包提示）。`WEB_BASE=http://127.0.0.1:8895` 下默认样式冒烟通过；独立 Edge 隔离检查确认发送按钮为 32px、10px 圆角、禁用透明度 0.5，Tab 导航显示组件焦点环，390px 聊天无横向溢出且无页面异常。未触发真实发送或生成，未覆盖所有节点状态与动态编辑器。

## 验证

第二轮精简删除生成遮罩中未引用的 border、sheen、body-from/to 四个变量，继续保留实际消费的背景与文字变量。任务节点的 Handle 同时带有 `tc-handle` 和第三方 `react-flow__handle` 类，连接类型高亮只保留后者的一套规则；无类型限制的 any 句柄提示、磁吸与热区规则继续保留。

子任务状态背景、上游参考卡片／图片／标记外观、模型预设图标与 API 状态颜色沿用组件现有 Tailwind 工具类，删除 components 层中被覆盖的声明。默认模型三种类型仅合并相同阴影，模型行悬停阴影及位移继续保留；参考卡片已移除拖拽缩放、过渡和抓取光标声明。聊天 body 不生成伪元素，删除无效的 `::before` 隐藏规则。清理不新增视觉封装、组件或依赖，验证需核对参考卡片、连接及其他拖拽入口。

第二轮实测：生产构建通过，仍有既有分包大小提示；独立 Edge 对比精简前后生产 CSS 的 106 组计算样式一致，覆盖五种连接类型、any、磁吸、宽句柄、四种子任务状态、预设选择、默认模型和上游参考拖拽。生产预览的四入口默认样式冒烟通过，深色系统偏好保持浅色且无页面异常；文档链接、编码及差异空白检查通过。本轮仅改 Less 和说明，未重复运行类型检查／单测，未验证真实接口与所有动态编辑器。

参考区标题移除后，`styles.less` 同步删除仅作用于旧标题和无调用的元信息类的 margin 规则；卡片、加号和拖拽样式仍由原选择器与组件工具类控制。

修改组件后运行类型检查、相关测试和生产构建。core-components.test.tsx 检查 Card 原生容器、业务加载按钮、输入错误状态、选择器显示标签和显式单值滑块；浏览器检查弹窗焦点、菜单分组/Esc、聊天滚动和窄屏布局。

scripts/default-style-smoke.mjs 在生产预览、隔离模拟接口中检查四入口及深色系统偏好下的默认 --card 颜色。前提见 [开发与维护](engineering/development.md#辅助脚本与验证边界)，当次结果见 [项目审计](../.cursor/docs/project-audit.md)。Mock 不代表真实上传、生成或后端验收。


## Sheet 组件

`src/components/ui/sheet.tsx` 使用 shadcn base-nova 官方 Sheet 源码，保留 SheetHeader 的 `p-4 gap-0.5`、SheetFooter 的 `p-4 gap-2` 和内容区 `gap-4`；适配现有 Button 与 Tabler 图标。`showOverlay?: boolean` 是本地新增的 Content 属性，默认 true；false 时不渲染 Overlay，而非仅隐藏其颜色。非模态聊天同时使用 Base UI Root 的 `modal={false}` 和 `disablePointerDismissal`，使用方详情见 [聊天说明](features/chat.md#样式维护边界)。标准弹窗行为不改变，不新增依赖。


聊天仅保留左侧抽屉，`styles.less / aiChatPanel.less` 不再包含居中聚焦模式规则。`src/components/panelPosition.ts` 的安全高度计算删除已移除聊天模式的特殊判断；项目、资产、记忆与历史浮层继续使用同一函数检查实际可见对话框边界，不新增兼容分支。

## 共用操作条

`src/components/ui/action-bar.tsx` 组合现有 Base UI Button、Tooltip 和 Separator，不修改全站 Button 默认行为。画布顶部分为左右两条透明操作条：左侧放首页、项目名称、Skill、Entity，右侧单独放白底、浅色描边与轻阴影的“创作档案”图标加文案按钮；顶部距视口 8px，360px 以下项目名展示宽度收至 48px，两处图标为 14px，左上导航、档案按钮与右下视图操作条统一使用 `text-foreground`，浮层分别在所属一侧展开；底部操作条也接入该组件，业务逻辑仍归属功能组件。画布右下角 `CanvasViewportToolbar.tsx` 局部使用透明背景、无边框／阴影、不折行的 ActionBar，按钮覆盖为 28px、图标为 14px，保持共用提示、焦点及禁用外观；`canvasToolbar.less` 管理其右下角定位及两组底栏的窄屏避让，具体行为见[画布说明](features/canvas.md)。创作档案浮层随入口位于右上角操作条下方，移动端保留视口内边距。

| 导出 | 输入与默认值 | 职责 |
| --- | --- | --- |
| `ActionBar` | 原生 div 属性；`orientation?: horizontal / vertical`，默认 horizontal | 共用圆角、边框、背景、阴影和间距；水平折行、垂直排列；toolbar 语义及统一 180ms 提示延时 |
| `ActionBarButton` | 复用 Button 属性但不开放 size；`label: string` 必填；`iconOnly?: boolean` 默认 true；variant 默认 ghost | 32px 图标按钮或同高文字按钮；中文可访问名称；loading 禁用并显示 spinner，图标按钮加载时隐藏原图标 |
| `ActionBarSeparator` | 无业务属性 | 随操作条方向切换分隔线方向；水平操作条在 sm 以下隐藏分隔线，避免折行孤立 |

Button 已有 hover、active、focus-visible、disabled、aria-busy 状态继续复用；展开状态使用 accent，选中状态可直接使用 Button 的 aria-pressed。可用的 ActionBarButton 直接作为 TooltipTrigger，保留 `data-slot="button"` 且不额外生成 span；禁用或加载时才由 span 承接悬停提示。水平操作条向上提示、纵向向右，沿用共用 Portal 层级。ActionBarButton 转发 ref 和事件，可作为 PopoverTrigger 的 render，不嵌套按钮。Tab 保持 DOM 顺序；Escape、面板开关及异步回调由业务层管理。

画布当前使用顶部左右导航与底部两组操作条，全站其他按钮不自动替换。Less 保留画布位置、安全区、面板边界和小地图第三方适配。验证共用组合、禁用提示、Popover ref／事件、保存状态切换、键盘焦点及窄屏折行。

共用 `PopoverContent` 增加可选 `anchor` 属性并原样传给 Base UI Positioner；未传时仍锚定触发按钮。画布左上角的 Skill 和 Entity 各自锚定触发按钮，Popover 使用 `align="start"` 并向下留 8px；桌面左边缘对齐按钮，窄屏受视口边界限制。创作档案独立位于右侧顶部 48px。三者仍由各自按钮控制开关，Popover 的关闭与焦点行为由组件保留；视口变矮时 Skill 和 Entity 的内容高度受底部 24px 安全空间约束。

`canvasPanels.less` 的 `.canvas-top-panel-safe-height` 共用于 Skill 浮层和 Entity 列表，桌面最大高度为 `100dvh - 68px`，`@media (max-width: 600px)` 下为 `100dvh - 68px`；窄屏也保留底部 24px 的安全空间。Skill 的标题、分组栏与底栏不可压缩，滚动区在矮屏收缩，避免底栏被裁切。

`CanvasSkillMenu.tsx` 直接复用 Popover 默认的 10px 圆角、白底、视觉描边和投影，宽度为 `min(760px, 100vw - 24px)`；标题、搜索分类列表、详情与底部操作由 TSX 工具类排列。桌面左列表右详情，小视口上下排列；分类复用 shadcn Tabs，仅包裹 Tabs 的外层容器使用白底并随标签高度撑开，内层 TabsList 保留组件默认背景；超宽时外层只横向滚动并隐藏原生滚动条，不在标签下方留出滚动条槽位。列表由 ScrollArea 独立纵向滚动并触底续页。右侧详情无外框，底部保留“清除／应用”。输入、按钮和标签复用现有 shadcn/ui 与语义色，不在 `canvasPanels.less` 为 Skill 另设视觉规则。具体交互见[聊天说明](features/chat.md#画布-skill-能力选择)。

创作档案直接使用“我的空间”页签标题，不再渲染独立资产页标题；画布创作档案浮层的标题与类型筛选由 TSX 工具类控制，`canvasPanels.less` 负责浮层定位、视口高度上限和列表滚动。列表高度与操作范围见 [资产说明](features/assets.md#资产操作范围)。

创作档案共用的媒体裁切与徽章规则位于 `page/components/assets/archiveGallery.less`，由 `ArchiveGallery.tsx` 导入；`spaceArchive.less` 承接空间页的筛选间距、浏览态光标，并将媒体画幅覆盖为 3:4 竖版，共用列表与图片卡片保留原类名。画布浮层的宽度、右侧定位、视口高度上限和列表滚动由 `canvasPanels.less` 负责；`CanvasArchivePanel.tsx` 直接使用与 Entity Popover 一致的 `rounded-lg`、`bg-popover`、`shadow-md` 和 ring 外壳，标题栏与 `AssetKindFilter.tsx` 的筛选栏使用 `border-b px-4 py-3`，`ArchiveGallery.tsx` 的画布列表使用 `px-4 py-4`。删除来源切换行后，浮层通过嵌套的 `.archive-gallery` 和网格容器维持筛选固定、列表滚动；Entity 浮层保持固定高度，创作档案浮层按内容自适应并受视口高度限制。两处画布列表选中时的 footer 均在滚动区下方占满浮层宽度，以 `border-t` 分隔；外层使用与 Skill footer 相同的 `px-4 py-3` 和常规单行 57px 高度，以 `rounded-b-lg` 对齐弹窗顶部的 10px 圆角。内部 ActionBar 取消自身边框、圆角和阴影，清空与数量左对齐，画布操作按钮右对齐；窄屏换行时保持分组。滚动内容无需为覆盖层额外留白。其余网格和断点规则见 [资产说明](features/assets.md#卡片共用样式)。

两处卡片的信息区内边距和文字等级由 `EntityCards.tsx` 与 `ArchiveMediaCard.tsx` 的 Tailwind 类控制；`ArchiveGallery.tsx` 负责列表及筛选栏布局。排序与时间筛选按钮及 Portal 菜单在空间页和画布统一复用 `archiveFilters.less`（由 [ArchiveFilterMenu](../src/page/components/assets/ArchiveFilterMenu.tsx) 直接导入）：按钮高 36px、白底细边框、10px 圆角，菜单宽 160px，选中项以紫色文字呈现且隐藏勾选标记。空间页按钮宽 92px；画布容器达到 440px 时分类、排序、时间按 2:1:1 同行分配宽度，不足 440px 时按钮另起一行等宽排列，组间距 12px；`align="end"`、菜单单选及请求行为不变。`spaceArchive.less` 同时维护筛选间距、浏览态光标与局部竖版画幅，画布由 `canvasPanels.less` 设置为与空间页一致的 3:4，网格固定三列。Entity 卡和创建入口采用官方 Card 的圆角、白底及 ring 视觉描边，无卡片投影；创作档案 Card 清除默认媒体间隔；空间页保留生成时间，画布弹窗显示名称但不显示生成时间。两处卡片的人脸审核盾牌由 `ArchiveMediaCard.tsx` 放在信息区名称前，使用 Tabler `IconShieldCheckFilled` 的 18px 实心 SVG，分类角标内图标仍为 14px；18px 透明焦点元素承载提示，不包半透明底框；共用 `FaceAuditIcon.tsx` 为所有审核通过盾牌补白色对勾，保留主题蓝填充，不绘制外轮廓。媒体卡片已从列表抽出，旧图片专用组件及文本预览样式已移除。功能细节见[我的空间](features/space-skill-pages.md)与[资产说明](features/assets.md#卡片共用样式)。

画布创作档案卡由 `ArchiveMediaCard.tsx` 在信息区仅显示单行省略的名称和右侧三点菜单；时长、文件大小与生成时间均隐藏，名称与菜单使用 `flex` 同排，信息区使用 `px-2 py-1`，高度由 28px 菜单撑为 36px；`canvasPanels.less` 将图片区改为 5:4，按参考图调整整张卡片高度与图片、文案分界。两列网格、`gap-3` 和列表 `px-4` 与 Entity 产品／场景卡继续一致；空间页保留自身日期和 64px 信息区，媒体为 3:4；其网格使用 `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4`，按视口宽度 640／1024／1280px 递增到三／四／六列，640px 以下保持两列。

逐声明浏览器核对后，资产相关 Less 继续移除已被 utilities 层覆盖的网格断点、间距、文本内边距与行高、徽章坐标及画布卡片背景／边框／圆角；这些外观沿用现有 Tailwind、Card 和 preflight，不保留第二套无效定义。创作档案的响应式列数由 `ArchiveGallery.tsx` 的 Tailwind 类维护，空间页小于 640px 与画布浮层均为两列。


节点尺寸调整柄：仅文本恢复右下角调整入口，最小 280×180、默认 460×360，支持拖拽和方向键调整，正文保留 `overflow-auto`。手柄命中区为 24×24，视觉角标使用主题 `primary`，键盘聚焦显示轮廓；不恢复旧 Less 调整柄样式。媒体和分组仍无调整柄，素材保持原生比例排版。React Flow 普通尺寸测量、连线端口、聊天抽屉调宽样式继续由各自能力维护。具体行为及尺寸来源见 [画布说明](features/canvas.md#节点尺寸与文本拖拽)。


## 画布节点容器

画布专用容器统一在 `src/page/canvaspage/nodes/NodeShell.tsx` 通过 Tailwind 和已有语义颜色维护，包含正文 NodeShell、顶部 NodeTopToolbar 和底部 NodeBottomPanel。正文默认 2px 灰色实线边框和白底，边框与正文之间保留 4px 内间距（p-1），selected 只改变边框颜色，不改变宽度；上下面板使用相同白底、边框、圆角与轻阴影。禁止在音频／媒体 Less、内容组件或生成覆盖层重复声明节点选中外框；原音频选中阴影、音频面板外框及媒体面板模糊和覆盖规则已移除。文本 PanelCard 去掉自身边框和阴影，由 NodeShell 承担外观。具体层级与状态约束见 [画布说明](features/canvas.md#节点公共外壳与操作区)。

旧供应商模型面板已下线，styles.less 中 tc-model-config-modal 专用网格、模型行、预设图标及响应式样式全部删除；通用 Dialog 和其他画布浮层继续沿用共用组件。

2026-11-14 历史聊天嵌套预览蒙版验证：当时的素材弹窗曾启用 `overlayForceRender`，2 个相关测试文件／14 项通过；当前聊天素材改为悬浮预览，专属蒙版属性及相应交互已删除。历史构建结果仅反映当时版本。

2026-11-14 聊天悬浮预览复核：预览使用 Base UI `PreviewCard` 和现有 shadcn token，当时层级为 `z-[10000]`（现已改为上述 70 层）；浏览器检查浮层位于素材上方，靠边自动定位且在 390px 不越界，Esc 仅关闭悬浮层。`npm run typecheck`、`git diff --check`、聊天附件单测 16 项及隔离 Edge 浏览器 1 项通过；旧 Dialog 专属蒙版属性移除后未运行生产构建。

## 首轮无引用样式清理

移除 `styles.less` 中旧子代理进度、Agent 轨迹、旧问答子项及图片选项样式；当前 `AskUserQuestionsCard` 仍使用的根类和伪元素、共用 Markdown 规则继续保留。`aiChatPanel.less` 移除旧缩略图、决策区、时间和资产图片规则；动态拼接的助手气泡类仍有效。

`canvasPanels.less` 首轮删除历史／记忆面板、旧工具栏按钮和提示规则；当时共享规则仅移除失效选择器，保留 `.canvas-side-assets` 的声明顺序、桌面与窄屏覆盖，后续合并见下节。`projectManager.less` 删除六个无引用的 `tc-pm-assets__*` 文本类，项目卡片及菜单规则不变。未清理第三方生成类名或其它未确认规则。

验证：四个 Less 文件分别编译清理前后内容，逐选择器比较声明和父级条件及顺序；共移除 130 个选择器，所有保留规则一致。生产构建通过（仍提示较大分包）。

## 全局遗留样式与重复定位清理

2026-11-30 核对全部 17 个 CSS／Less 入口及源码引用后，清理以下已失效定义；不调整组件 DOM、节点协议或交互。

- `src/styles/styles.less` 删除 23 个无使用位置的自定义类对应规则，涉及旧生成遮罩子元素、旧顶部／文字工具栏、媒体设置区、上游引用序号及聊天旧警告／轨迹／进度／选择网格。共享选择器列表仅移除失效分支，保留现有节点、媒体和聊天规则的声明与顺序。
- 旧生成遮罩的 `tc-gen-overlay-pulse`、`tc-gen-overlay-sheen` 动画及 `--tc-gen-overlay-bg`、`--tc-gen-overlay-text` 变量一并删除。当前 `GenerationOverlay.tsx` 使用 Tailwind、`IconLoader2` 与 `animate-spin`；顶部工具栏由 `NodeShell.tsx` 的 `canvas-node-top-toolbar` 提供外观。同步移除失去对应规则的注释。
- `src/page/canvaspage/chat/chatReferenceEditor.less` 删除无引用的 `.chat-reference-token__name`；名称截断继续由 `ChatReferenceChip.tsx` 的 `ChatReferenceName` 负责。
- `src/page/canvaspage/panels/canvasPanels.less` 删除缺少父级的 `.top-toolbar .top-toolbar-divider`；合并档案浮层的重复定位声明。桌面保留顶部 48px、右侧 16px、宽度 `min(440px, calc(100vw - 24px))`；600px 及以下只覆盖右侧 12px 和宽度 `calc(100vw - 24px)`。各断点共用 `left: auto !important`、层级 30 和顶部变量；通用面板安全高度 `calc(100dvh - 68px)` 不再在窄屏重复声明，Skill 的专属高度覆盖继续保留。

动态拼接的 `tc-ai-chat--compact`、`tc-ai-chat-bubble--assistant`，以及 React Flow、Tiptap 表格的 `selectedCell`、ReactCrop 生成的类名和 Tailwind 主题映射均继续保留；不根据单纯的文本零命中删除第三方或框架样式。

本次验证（2026-11-30）：

- 将上述三个文件清理前的 Git 内容与工作区内容分别编译。全局样式与引用标签保留的 217 个编译选择器（含保留动画帧）的声明、父级条件及顺序完全一致；结果为 `artifacts/style-cleanup-rules.json`。档案面板使用 Edge 隔离夹具比较 320／360／390／600／601／768／1440px 宽度与 400／900px 高度的 14 组视口，全部元素的完整计算样式与几何值一致，包含通用安全高度和 Skill 覆盖，结果为 `artifacts/style-cleanup-responsive.json`。
- `node node_modules/vite/bin/vite.js build --mode production` 退出 0；仍有超过 500kB 分包的提示。初次执行因沙箱阻止 esbuild 子进程而失败，获得执行权限后完成构建，日志为 `artifacts/style-cleanup-build.log`。
- 原 `default-style-smoke.mjs` 在画布步骤等待 `.react-flow` 超时：入口仅有项目 ID，缺少当前要求的画布身份；原 `canvas-toolbar-smoke.mjs` 在查找已不存在的“主体类型”文本时失败。两项完整脚本未通过，日志分别为 `artifacts/style-cleanup-default-smoke.log`、`artifacts/style-cleanup-canvas-smoke.log`；未修改这些脚本或将其失败计为通过。
- 在内存中复用工具栏脚本的现有隔离接口与完整画布入口，对生产预览补做本次样式专项：320／390／600／601／768／1440px 下档案浮层定位、宽度、开合、卡片可见性、系统深浅偏好一致，以及聊天展开、输入区可见和关闭均通过，无页面异常或未模拟业务请求。结果为 `artifacts/style-cleanup-production.json`，截图为 `artifacts/style-cleanup-canvas-<宽度>.png`；检查了 320px 和 1440px 截图。这是独立专项，不替代原脚本的完整交互覆盖，也不代表真实后端验收。
