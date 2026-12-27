# src 目录说明

按功能拆分的说明、数据格式及字段表见 [项目文档索引](README.md)。每次修改代码时必须同步更新对应功能或工程说明；移动文件时同步更新本文的归属与受影响文档的源码引用。

`main.tsx` 是 React 挂载入口。一级目录按应用装配、业务、共用能力划分：

| 目录 | 放什么 |
| --- | --- |
| `app/` | 应用编排、路由和导航、工作区菜单模块与离开页面保护 |
| `page/` | 按页面归属放置业务入口、组件、工具、测试和局部样式；`page/components/` 放不参与应用路由装配的跨页面业务组件 |
| `components/` | 通用 UI 层；`ui/` 保留 shadcn 基础组件、表单/弹窗等组合和通知封装 |
| `api/` | 按功能命名的原始接口、共用请求封装、公共请求与响应 DTO、SSE 帧解析 |
| `lib/` | 跨页面的项目、流程、模型和资产业务服务，以及鉴权辅助、资源管理、国际化和媒体工具；流程图转换与保存保护位于 `lib/flows/`。任务直接调用 `api/tasks.ts`，不保留替代提交服务 |
| `stores/` | 九个按业务分开的 Zustand 状态定义；直接导入具体文件，不提供聚合入口 |
| `storeHooks/` | 对应九个 store 的 React 组合选择器；单字段仍可直接订阅 store |
| `styles/` | 全局 Less、Tailwind 4 CSS 入口与唯一主题变量 |
| `shared/aideaon/` | 本地共享布局、画布计划、绑定、生产元数据、图片提示词和视角控制；别名为 `@aideaon/*`，源码与类型共同维护 |
| `types/` | 全局声明、兼容声明和跨模块协议类型 |

## 按页面找文件

| `page/` 子目录 | 职责 |
| --- | --- |
| `mainpage/` | 工作区首页及新建项目入口 |
| `projectpage/` | 项目页、默认画布入口、项目状态辅助文件；`components/` 放项目业务组件，包括画布调用的项目面板 |
| `assetpage/` | 资产事件、展示模型、上传展示、预览和视频裁剪组件；创作档案列表位于 `page/components/assets/`，画布浮层位于 `canvaspage/panels/`，不提供独立资产页面 |
| `spacepage/` | 我的空间页面入口、Entity 与创作档案页签及创作档案布局样式 |
| `usagepage/` | 用量统计页面、日期输入与独立日历弹层、月年导航、任务模型联动、分页明细和 CSV 下载；接口与 DTO 位于 `src/api/usage.ts` |
| `skillpage/` | Skill库页面入口；当前仅展示标题 |
| `canvaspage/` | 画布工作区入口、节点、连线与布局；图状态在 `src/stores/canvasStore.ts`，`chat/`、`flows/`、`runner/` 是该工作区内的业务模块，原有动态导入边界不变 |
| `errorpage/` | 当前用户信息加载失败页面，以及同层级的 403、404 状态页面 |
| `components/` | 不参与应用路由装配的跨页面业务组件；`assets/` 放创作档案与画布浮层共用分类、服务端列表、图片卡片和媒体样式，工作区侧栏与用户菜单已归入 `app/menu/` |

当前工作区没有 `page/admin/` 与 `page/memory/` 目录；画布不加载独立记忆面板，聊天历史恢复仍使用记忆接口，见[记忆说明](features/memory.md)。

## 放置规则

- 页面入口归属对应页面目录；具有明确业务归属的组件留在所属页面目录，即使被另一个页面调用。没有单一业务归属且被多个页面使用的业务组件放 `page/components/`；菜单侧栏同时提供路由入口判定与跨页面展示，统一放在 `app/menu/`。不创建没有实际文件的 `components/hooks/services/types` 层级。
- `.cursor/rules/canvas-runner.mdc` 分别匹配 `canvaspage/` 根目录的 TS/TSX 文件、原画布模块的各子目录、`flows/`、`runner/`，以及 `chat/canvas*.ts` 和 `chat/museCanvasMedia.ts`；`chat/` 的其他文件不纳入这条画布规则。旧供应商模型管理目录已删除，公共模型选项归属 `src/lib/models/`。根目录的 `CanvasApp.tsx` 继续匹配；`src/lib/flows/cardBundleSave.ts` 由画布规则单独匹配。
- 普通接口直接使用 `api/<功能>.ts` 定义原始入出参和请求；图转换、模型映射及项目文本筛选放对应 `lib/` 业务服务。所有业务请求经公共请求器访问服务端。
- 同目录文件使用相对导入，跨模块优先使用 `@/`。已有相对导入不要求为了格式统一而改动。
- 页面、API、运行器和 hook 按需导入 `stores/` 中的具体文件；`storeHooks/` 只在 React 中调用。单值用 store selector，组合值用 `useShallow`，非组件代码沿用 store 的 `getState`、`setState` 与 `subscribe`；详见[状态目录](engineering/state-stores.md)。
- `app/App.tsx` 负责身份校验与路由选择；`app/WorkspaceLayout.tsx` 常驻装配首页、项目页、我的空间与 Skill库共用的侧栏与主内容区。`app/menu/menu.ts` 负责菜单响应校验、Mock 加载和入口路径收集，`MenuProvider.tsx` 按用户会话装配菜单运行态。`WorkspaceSidebar.tsx` 只组合 `WorkspaceBrand.tsx`、`WorkspaceNavigation.tsx` 和 `WorkspaceUserMenu.tsx` 三块侧栏区域；导航组件内部保留递归菜单。`page/canvaspage/CanvasApp.tsx` 是画布工作区的动态入口，负责原有项目水合、保存、刷新、任务恢复和面板装配，组件内部逻辑及挂载条件沿用迁移前实现。
- `app/CanvasLoading.tsx` 是画布等待展示组件，由 `App.tsx` 与 `menu/MenuProvider.tsx` 静态导入，复用于身份加载、菜单加载和画布懒加载 fallback，不依赖画布工作区模块。
- `stores/uiStore.ts` 仍协调跨业务界面和创作会话状态；迁移目录没有拆分它的生命周期。
- `lib/resources/` 保留图片加载、缓存、Worker 与释放机制；上传句柄在 `stores/uploadRuntimeStore.ts`。
- 静态文件放 `public/`；静态文件放 `public/`。我的空间与画布浮层共用 `page/components/assets/ArchiveGallery.tsx` 的服务端分类、列表和媒体样式；`canvaspage/panels/CanvasArchivePanel.tsx` 负责画布浮层外壳与添加节点，不再收集当前画布节点或拖拽档案卡片。项目页仍在进入画布前重置画布状态。
- `main.tsx` 首先导入 `styles/tailwind.css` 建立层顺序，再加载业务模块和 components 层 Less；Less 经 Vite 编译为 CSS。`primitives.tsx` 已移除；业务表单、弹窗、单选模式和提示分别在 `components/form-fields.tsx`、`components/ui/dialog-panel.tsx`、`components/ChoiceGroup.tsx`、`components/ui/hint.tsx`，无调用的官方 Field / Label / Toggle / ToggleGroup 文件已删除。`lib/canvas-colors.ts` 只存放 SVG/端口业务颜色。
- `vite.config.ts` 使用 Vite/Rollup 自动分包，已移除导致生产循环依赖与初始化失败的目录分包规则；源码动态导入继续保留，行为与体积约束见 [构建说明](engineering/development.md#生产分包与按需加载)。
- 画布工作区、富文本、姿态/视角编辑器按需加载；Runner 与画布状态、图转换存在共享依赖，实际归包由 Rollup 自动计算，不保证 Runner 独立成包。

## 验证

- 生产构建：`npm run build`。
- 已有单元测试：`npm test`。当前发现的文件与用例数量见 [最新核查记录](../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)，不在多份说明重复维护数量。
- 类型检查：`npm run typecheck`，已纳入 `npm run check`。
- 浏览器检查：先运行 `npm run build` 和 `npm run preview -- --host 127.0.0.1 --port 8895 --strictPort`，在另一终端按脚本前提设置 `WEB_BASE=http://127.0.0.1:8895/design`。`WEB_BASE` 指完整应用基址，不含末尾 `/`；使用独立浏览器上下文及脚本自带的隔离接口夹具。

当前样式来源与验证见 [恢复 Less](../.cursor/docs/project-audit.md#2026-10-13-恢复-less-样式来源)；此前样式迁移与生产交互验证见 [2026-10-13 记录](../.cursor/docs/project-audit.md#2026-10-13-shadcn-与-tailwind-统一迁移)。此前验证见 [2026-10-09 复查](../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)。原始冒烟存在失败，生产预览也有启动错误，不能将旧的“全部通过”结论作为当前验收结果。

画布图片拖拽的共用写入和读取入口为 `src/page/canvaspage/dnd/setAideaonImageDragData.ts`，节点图片、视频帧和画布使用此工具；创作档案卡片不参与拖拽，载荷见 [资产说明](features/assets.md#媒体拖拽数据)。

聊天的目标效果图选择器 `ChatReferencePickerDialog.tsx` 已删除，普通附件仍由 `ChatAttachments` 和 `useChatReferences` 处理；保留 `ChatComposerToolbar` 中待实现的“优化文案”入口。项目绑定校验集中在 `src/api/projectChat.ts`，会话同步锁复用 `src/stores/chatRuntimeStore.ts`。此次未清理画布执行、计划应用及媒体落图模块。


统一聊天展示以 `ChatMessageList` 的消息数组为入口，问答轨迹行位于 `page/canvaspage/chat/AskUserTraceRow.tsx`，纯解析与答案格式化位于同目录 `askUserPrompt.ts`。旧 `mergeAskUserGroups.ts` 与 `MergedAskUserBubble.tsx` 已删除；不存在第二条三消息合并展示链。依赖演示项目的 Chat 浏览器脚本及其网络夹具已删除；聊天目录内的单测夹具只供测试导入，应用没有模拟会话或回复生成器。


`page/canvaspage/chat/useCanvasChatSession.ts` 读取项目详情中的唯一会话。所有模式共用绑定校验，不设置固定会话或浏览器端创建入口。


单会话入口：`CanvasApp` 持有 `useCanvasChatSession` 结果并传入 `AiChatDialog`。`ChatSessionHeader` 只展示“AI 对话”标题；会话加载状态由消息区展示。标签管理 Hook、ChatSessionTabs 和 chatTabs 身份类型文件已删除，统一使用 `api/projectChat.ts` 的 CanvasChatSession。窗口输入保存在 chatRuntimeStore 内存，运行事务继续由原恢复模块持久化。
