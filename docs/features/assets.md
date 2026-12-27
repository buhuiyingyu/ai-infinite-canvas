# 资产浏览、上传与媒体操作

## 画布档案列表骨架屏（2026-12-18）

创作档案筛选栏与首排骨架、卡片之间的间距按入口区分。[我的空间](space-skill-pages.md#我的空间列表骨架屏2026-12-18)使用筛选栏的 24px 下边距。画布浮层保持 12px，其中筛选栏底部 8px，滚动区顶部 4px。

`ArchiveGallery` 在 `mode="canvas"` 时，首次加载及筛选、排序、时间变化后的查询等待改用 `CatalogGridSkeleton`，首屏 9 张、3 行 3 列、12px 间距、3:4 比例及 10px 圆角，与浮层媒体卡片一致；初始化即进入加载展示，避免短暂显示空态。追加加载在已有卡片下方显示 3 张骨架，等待期间隐藏原加载更多按钮，成功后恢复原分页或末页提示。错误重试、游标、勾选和请求时序保持原样；这是列表数据加载占位，不修改图片／视频本身的资源加载或播放逻辑。画布 Entity 骨架数量仍为 6 张。空间页 `mode="page"` 现也使用骨架，首屏 18 张、追加 6 张，沿用空间原响应式网格，详见[我的空间列表骨架屏](space-skill-pages.md#我的空间列表骨架屏2026-12-18)。

共用骨架组件位于 `src/page/components/CatalogGridSkeleton.tsx`，同时用于 [Entity 弹窗](entity.md#画布主体列表骨架屏2026-12-18)。浅灰脉冲使用 `motion-safe`，减少动态效果时保持静止；占位无点击控件，装饰块 `aria-hidden`，容器通过 `role="status"` 播报加载状态。两处父组件保留原查询与选择职责，将独立的占位展示抽出，没有顺带拆分其他业务区域。

三行调整补充验证：隔离 Edge 实测档案首屏为 9 张骨架、3 个纵向行位置，Entity 仍为 6 张；差异空白检查通过。只调整占位数量，本轮未重复单测、类型检查或构建。

验证：`ArchiveGallery.test.tsx` 与 `EntityCatalog.test.tsx` 合计 35 项通过，类型检查及差异空白检查通过。隔离 Edge 挂载真实列表并暂缓模拟接口，验证首屏、筛选、追加骨架、旧卡片保留、成功替换与空结果恢复，档案 3 列、Entity 角色 3 列／场景 2 列及减少动态效果均通过；截图为 `artifacts/catalog-skeleton/loading.png`、`filters.png`。未运行完整构建或真实业务接口联调，没有修改节点创建、转换、上传或持久化格式。

## 画布档案首行描边裁切修复（2026-12-18）

画布档案滚动区原来没有顶部内边距，第一行卡片贴住裁切边界，普通 1px 和选中 2px 外扩 ring 的顶部被裁掉。`ArchiveGallery.tsx` 将原筛选栏底部 12px 留白拆成固定栏底部 8px、滚动区顶部 4px，为首行描边保留绘制空间；首行卡片纵向位置、三列宽度、图片画幅和筛选栏到图片的总间距不变。空间页、勾选、分页、底栏和菜单逻辑不变；仅调整现有布局类，没有独立新界面职责，无需拆分组件。

验证：隔离 Edge 实测修复前滚动区与首行顶部均为 148px，修复后滚动区上边界为 144px、首行仍为 148px，2px 选中描边完整处于可见区域。首行三张卡片勾选、滚动后回到顶部及 390px 窄屏检查通过，无页面异常；截图位于 `artifacts/archive-top/`。UTF-8 与定向 `git diff --check` 通过；本次仅样式调整，未运行类型检查、构建或真实接口联调。

## 创作档案卡片菜单投影（2026-12-18）

`ArchiveMediaCard.tsx` 共用的下载／删除菜单移除边框和 ring 描边，改用 `0 12px 28px rgba(34,39,60,.16)` 投影，与画布主体管理菜单一致。卡片菜单的尺寸、圆角、位置、条目颜色、下载状态、删除禁用与确认流程不变；筛选菜单和通用 DropdownMenu 不受影响。仅修改既有操作菜单的样式，无新增界面职责或节点数据变化，无需拆分组件。

验证：隔离 Edge 实测边框 0px、原圆角 10px 与上述投影；本地测试文件下载、删除回调及 Escape 关闭通过，菜单操作未触发整卡勾选，无页面异常。截图位于 `artifacts/archive-menu-shadow/canvas.png`，UTF-8 与定向 `git diff --check` 通过；仅样式变更，未重跑类型检查或构建，未调用真实删除接口。

## 画布档案隐藏批量删除按钮（2026-12-17）

画布创作档案底部操作条仅保留叠图、“已选 N 个”、“清空”和“添加到画布”。`ArchiveSelectionBar.onDelete` 改为可选回调，`ArchiveGallery` 只在空间页传入，未提供时不挂载删除按钮，也不占位。空间页批量删除和两处卡片菜单的单项删除共用 [DeleteConfirmDialog](../../src/page/components/DeleteConfirmDialog.tsx) 的默认布局。`ArchiveGallery` 按单项或勾选数量生成确认文案，取消时清空临时单项 ID，提交期间禁用取消。下文两处同时显示批量删除按钮的记录为历史实现。

验证：`ArchiveGallery.test.tsx` 23 项通过，覆盖画布无批量删除按钮、空间页批量删除成功／失败、两处清空与添加、卡片单项删除等行为；`git diff --check` 通过。本次未重跑浏览器检查、类型检查或真实接口联调。

## 档案共用选择操作条与移除会话入口（2026-12-17）

`ArchiveSelectionBar.tsx` 从 `ArchiveGallery.tsx` 抽出选择操作条，空间页与画布浮层复用 `ArchiveSelectionSummary`、删除按钮及 `CanvasConvertButton`。左侧显示最多 4 张按选择顺序叠放的缩略图、“已选 N 个”和“清空”；右侧顺序为“删除”“＋ 添加到画布”。两处共用 36px 按钮高度、10px 圆角、紫色添加按钮及 hover 样式，窄屏允许换行。原 `.archive-page-batch-add/delete` 类名保留，现为两处共用样式。

列表继续持有唯一选择集合、提交锁、删除确认和添加回调；新组件只接收摘要与操作回调，不读取 store 或复制状态。外层定位由入口保留：空间页贴页面底部，画布操作条占据弹窗底部且不随列表滚动。空间页添加仍新建画布，弹窗仍添加到当前画布；数量限制、失败保留选择、成功清空及重复提交保护不变。

删除 `ArchiveGallery.onAddToChat`、加入会话按钮及专属提交分支；`CanvasArchivePanel.tsx` 移除会话读取、素材转换为会话引用、草稿回写和仅用于该请求的失效计数与清理。保留关闭后焦点恢复及添加到画布回调。公共转换工具、Entity 加入会话、已有画布节点引用及历史会话数据的读取不变。下文档案加入会话相关旧章节仅作为历史记录，不代表当前入口。

本次删除会话入口，不变更任何节点字段、结构、适配或持久化协议。尝试读取当前 node-templates 接口时因本机代理不可达返回 HTTP 000，未取得最新响应；不声称已核对当前节点模板。

画布卡片圆角依据[原型站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/) 实际样式 `.ap-item { border-radius: 10px; }`，在 `ArchiveMediaCard.tsx` 通过 `.canvas-side-assets` 作用域同步为 10px。只覆盖画布卡片圆角，保留空间页原圆角以及选中描边、比例、间距、裁切和交互。

验证：`ArchiveGallery.test.tsx` 24 项及 `chatResourcePreparation.test.tsx`、`chatMaterialEntrypoints.test.tsx` 合计 14 项通过，覆盖两处选择摘要／按钮顺序、清空、添加顺序、加载防重、删除、转换上限、档案不再回写会话，以及 Entity 和已有画布节点引用保留。现有测试文件按仓库忽略规则留在工作区，未强制纳入 Git。`tsc --noEmit` 与 `git diff --check` 通过。本地 Edge 挂载真实组件、模拟资产列表，在 1440／390／320px 视口确认两处操作条没有横向溢出、按钮高 36px、添加按钮默认 `#7b5bff`、hover `#6a48f5`、4 张叠图及清空后隐藏；默认与选中的画布卡片圆角均为 10px，空间页仍为 14px。未连接真实业务服务或执行线上删除、画布转换。


## 画布档案标题区紧凑布局（2026-12-17）

`CanvasArchivePanel.tsx` 移除标题栏底部分隔线及 12px 底部内边距，标题位置保持不变，筛选栏和列表整体上移 13px。筛选栏自身的上下 12px 内边距仍保留，滚动时卡片不会贴住筛选按钮。仅修改标题容器样式，没有新增界面职责，不拆分组件；不修改交互、数据或节点转换。

验证：本地 Edge 以模拟空列表挂载实际档案与 Entity 浮层，在 1440／320px 视口确认两者标题底边框与底部内边距均为 0、标题区高 40px，下方筛选区顶部内边距仍为 12px。`git diff --check` 通过；未连接真实后端，未重跑业务测试或类型检查。

## 画布档案三列竖版卡片（2026-12-17）

`ArchiveGallery.tsx` 的画布模式从两列改为固定三列，保留 12px 卡片间距、列表左右 16px 内边距及 500px 弹窗宽度。`canvasPanels.less` 的媒体区宽高比从 5:4 调整为 3:4，与“我的空间”的 `spaceArchive.less` 一致，即高度为宽度的 4/3。图片、视频和音频共用该媒体区比例，窄屏仍为三列并随弹窗宽度缩小。

保留图片／视频原有居中裁切、音频播放器、角标、勾选、菜单、分页及筛选逻辑；不改变接口数据、节点结构或落图比例。现有列表与卡片组件职责不变，仅修改样式类及说明，无需额外拆分。

筛选栏下方的 12px 留白改由固定筛选栏的 `padding-bottom` 提供，移除滚动列表的顶部内边距，因此初始间距不重复增加，滚动后也不会让卡片贴住按钮。画布分类组对齐 Entity“我的资产／公共资产”切换栏：内边距 3px、项间距 0、按钮无边框，保留三等分和既有灰蓝文字色；空间页不受影响。

验证：本地 Edge 使用模拟资产列表挂载真实浮层，在 1440／390／320px 视口下确认固定三列、图片／视频／音频媒体区均为 3:4、网格无横向溢出，分类组内边距 3px、项间距 0；列表滚动前后，筛选按钮到滚动区的距离均为 12px。`git diff --check` 通过。未连接真实后端，未重跑类型检查和业务测试。

## 画布档案分类与下拉框同行（2026-12-17）

`ArchiveGallery.tsx` 的画布列表使用局部容器查询：容器宽度达到 440px 时，分类组、排序、时间按 `2:1:1` 同行分配可用宽度，列间距均为 12px，分类内部仍三等分。默认 500px 弹窗扣除左右内边距与两处列间距后，三块宽度为 222px／111px／111px，筛选栏高 36px。下拉按钮包装层在同行时使用 `display: contents` 参与外层网格，容器不足 440px 时恢复两行、下拉按钮等宽的布局，避免文案被挤压。既有 160px 下拉菜单样式、分类及筛选逻辑、空间页布局不变。

本次仅调整既有筛选行的布局类，沿用当前组件和状态边界，无新增业务职责或节点协议变化。

首轮同行布局曾验证固定 92px 下拉按钮；后续改为上述比例布局。下文早期两行布局与固定宽度记录均以本节当前实现为准。

比例布局验证：独立 Edge 以模拟空列表挂载真实浮层，500px 与 440px 弹窗下三块宽度分别为 222／111／111px 与 192／96／96px，顶边一致、列间距均为 12px，分类内部保持三等分；416px 与 296px 弹窗恢复两行且无横向溢出，时间筛选选择正常。`git diff --check` 通过，未重跑类型检查或业务测试，未连接真实后端。

后续文字配色：`AssetKindFilter.tsx` 仅对画布分类按钮使用灰蓝色 `#64748b`，选中项使用稍深的 `#475569`，hover 时保持对应文字色。保留字体大小、字重、分类背景及筛选逻辑，空间页和右侧下拉按钮不受影响。

分类圆角与截图中 Entity 的“我的资产／公共资产”切换栏一致：画布分类外层圆角 10px、内部按钮圆角 8px；保留上述灰蓝文字与三等分布局。后续内边距与项间距同步见本页顶部说明。

文字与圆角验证：独立 Edge 挂载真实分类组件，确认外层 10px、按钮 8px，默认文字 `#64748b`、选中 `#475569`，鼠标 hover 保持对应颜色，点击分类后状态和颜色正常切换。显式覆盖通用按钮 hover 的文字色，避免悬停后回到黑色；`git diff --check` 通过。未连接真实后端，本次未重跑类型检查或业务测试。

## 画布档案与 Entity 弹窗同宽（2026-12-17）

`canvasPanels.less` 将 `.canvas-side-assets` 的宽度调整为 `min(500px, 100vw - 24px)`，与顶部 `CanvasEntityMenu.tsx` 一致。移除 600px 以下断点的独立宽度覆盖，避免中等视口下档案宽度超过 500px；该断点只保留右侧 12px 定位。弹窗高度、内部间距、卡片列数及交互不变，卡片随可用宽度按原布局自适应。

验证：独立 Edge 以空列表接口夹具挂载两个真实弹窗，在 1440／600／524／518／390／320px 视口下实测两者宽度分别均为 500／500／500／494／366／296px，档案弹窗无横向溢出；`git diff --check` 通过。本次仅修改 Less 宽度与注释，未重跑类型检查、业务测试或构建，未连接真实后端。

## 画布与空间共用排序、时间筛选样式（2026-12-17）

`ArchiveSortFilter.tsx` 与 `ArchiveTimeFilter.tsx` 分别定义排序和日期选项，通过 [ArchiveFilterMenu](../../src/page/components/assets/ArchiveFilterMenu.tsx) 复用触发按钮、单选组与右对齐菜单。`ArchiveGallery.tsx` 保留筛选条件、查询快照和翻页状态。按钮高 36px、白底、1px `#e1e5ee` 边框、10px 圆角、13px 常规字重与 `#475569` 文字，箭头为 12px；hover 和展开态保持白底并将边框改为 `#cbd5e1`。空间页继续使用 92px 紧凑按钮，画布仍由 `ArchiveGallery.tsx` 的两列网格让按钮等宽铺满，不改变排序在左、时间在右的位置。

两个 Portal 下拉菜单均为 160px 宽、6px 内边距、10px 圆角、细边框与柔和投影；选项字号 13px、圆角 6px，hover／键盘高亮使用 `#f7f8fa`，选中项显示紫色文字并隐藏单选勾选图标。选择值、排序方向、日期范围计算、关闭和焦点行为继续使用原公共菜单及回调。

按钮与菜单的两段样式从 `spaceArchive.less` 原样迁入共用的 `archiveFilters.less`，由两个筛选组件直接导入，保证直接打开画布也能加载。保留已有 CSS 类名，去掉筛选组件不再需要的 `mode` 外观分支，由父列表继续负责布局。现有两个小组件职责完整，无新增状态或业务区域，不额外拆分。

验证：TypeScript 类型检查及 `git diff --check` 通过。独立 Edge 以空资产接口夹具同时挂载真实画布浮层与空间列表，在未加载空间页 Less 时即确认两处按钮默认／hover 色、边框、圆角、字号及字重一致，两个菜单均宽 160px，选项 hover 与紫色选中态正常；切换排序、时间后的按钮文案正常更新。随后加载空间页 Less，画布按钮外观未改变；320px 视口仍两列等宽且无横向溢出，Escape 关闭后焦点返回时间按钮。未连接真实后端，未重跑生产构建或全量业务测试。

## 画布档案类型分类三等分（2026-12-17）

`AssetKindFilter.tsx` 在画布入口（`browseOnly=false`）为现有 `ChoiceGroup` 设置 `grid w-full grid-cols-3`，使“全部／图片／视频”在分类栏内三等分。保留原按钮高度、内边距、组内间距、选中与 hover 样式及筛选回调；空间页保留紧凑导航布局。仅调整现有小组件的布局类，无新增界面职责或状态，无需拆分。

验证：独立 Edge 挂载实际筛选组件，在 408px 和 264px 容器内确认三列等宽（子像素舍入差小于 0.02px）并铺满容器，切换“图片”后单选状态正常，空间页仍为 `inline-flex` 紧凑布局。`git diff --check` 通过；本次未重跑类型检查或业务测试，未连接真实接口。

## 画布档案筛选区分隔线与间距（2026-12-17）

`ArchiveGallery.tsx` 仅调整 `mode="canvas"` 的筛选区和列表内边距：移除筛选区底部的 1px 分隔线与 12px 下内边距，类型分类和排序／时间筛选两行的间距由 8px 改为 12px，列表上内边距由 16px 改为 12px。标题分隔线到类型分类、类型分类到排序／时间筛选、排序／时间筛选到首排卡片三处间距统一为 12px；首排卡片比调整前上移 13px。

标题下方分隔线、弹窗宽高、卡片样式、列表底部 16px 留白与滚动行为保持不变，空间页样式和所有筛选、选择、分页、添加流程不变。沿用现有筛选和列表组件边界，只替换样式类及邻近说明，没有新增可独立拆分的界面职责；不涉及节点结构或协议。

验证：独立无头 Edge 挂载真实档案浮层并模拟 12 条图片资产，在 1440px 与 320px 视口实测三处间距均为 12px、筛选区底边框为 0、标题底边框仍为 1px、列表底部内边距仍为 16px；列表滚动、窄屏无横向溢出与关闭按钮均正常。`git diff --check` 通过。本次仅调整样式与注释，未重跑类型检查、业务测试或生产构建，未连接真实资产服务。

## 画布档案浮层外框投影（2026-12-17）

`CanvasArchivePanel.tsx` 只调整外层 `PanelCard`：使用 `border-0 ring-0` 去掉外边框及视觉描边，投影改为 `0 12px 32px rgba(30,40,60,.08), 0 2px 8px rgba(30,40,60,.05)`，对应[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)档案面板 `.arch-pick` 和 Entity 面板 `.entm-pop` 的实际投影；外边框按用户明确要求移除。该轮保留宽高、圆角、内部标题／筛选分隔线、卡片、按钮和所有交互；筛选分隔线的后续调整见上节，不修改公共 `PanelCard` 或节点数据协议。既有组件职责清楚，仅替换外观类，无需额外拆分。

验证：TypeScript 类型检查及 `git diff --check` 通过。独立无头 Edge 以空列表夹具挂载真实 `CanvasArchivePanel` 和 `CanvasEntityMenu`，核对两者外边框和 ring 宽度为 0、两层投影数值一致、宽度 440px、圆角 10px，档案标题底部分隔线仍为 1px，Entity 的 Escape 关闭与档案关闭按钮均正常。未连接真实资产服务或执行添加、转换操作；未重跑业务测试。

## 暂时隐藏音频分类（2026-12-17）

`AssetKindFilter.tsx` 的可见选项暂时只保留“全部／图片／视频”，空间页和画布创作档案浮层同步隐藏“音频”分类入口。保留 `ARCHIVE_FILE_TYPES.audio = 'AUDIO'`、媒体类型定义及音频卡片、播放和管理能力；“全部”仍不发送 `fileType` 筛选，接口返回的音频素材继续正常显示。仅调整既有选项列表，不增加状态或改变查询流程，无需拆分组件。

验证：核对共用筛选调用方及音频映射保持不变，TypeScript 类型检查和 `git diff --check` 通过；本次未运行浏览器或业务测试。

## 三点按钮焦点与隐藏（2026-12-17）

`ArchiveMediaCard.tsx` 的 `ArchiveMediaActions` 将三点菜单容器的 `group-focus-within` 显示条件改为 `group-has-[:focus-visible]`，区分鼠标残留焦点与键盘可见焦点。点击空白关闭菜单并移出卡片后，即使菜单将普通焦点归还按钮，也恢复 `opacity: 0` 和 `pointer-events: none`；键盘聚焦、菜单打开、下载中与触屏仍保持可见。保持菜单默认焦点归还，不调用 blur，不改变勾选、下载、删除或菜单关闭逻辑。此调整只替换现有显示条件，没有新增界面职责、状态或组件。

验证：独立无头 Edge 挂载真实卡片、拦截外部网络，实测打开菜单后移出卡片仍可见；鼠标点击空白关闭后按钮保留焦点但非 `:focus-visible`，透明度为 0 且不接收指针；键盘聚焦及 Enter 打开、Escape 关闭后保持可见。现有 `ArchiveGallery.test.tsx` 23 项、TypeScript 类型检查及 `git diff --check` 通过。未连接真实资产接口。

## 创作档案圆形勾选（2026-12-17）

`ArchiveMediaCard.tsx` 与 `archiveGallery.less` 统一空间页／画布创作档案的选择外观，依据参考站 `.ap-dot`、`.ap-num`、`.ap-ring`：未选中时鼠标移入卡片显示 18px 圆圈，距顶／右各 7px，1.5px 白色描边、半透明深色底及轻投影；移出隐藏，键盘聚焦和触屏保留可见。选中后标记为 20px 紫色圆形，背景 `#7B5BFF` 并常显；白色对勾使用 13px Tabler `IconCheck`、2.2px 圆头线条及无填充，不复制参考站实心形状。

卡片选中边框保留原有 2px 外描边，仅将颜色改为与圆形勾选按钮一致的 `#7B5BFF`（`ring-2 ring-[#7b5bff]`）；不添加内描边、白色细线或紫色遮罩，不改变卡片尺寸及圆角。标记 hover／按压保持原位和选中颜色，键盘聚焦保留外轮廓。点击卡片或右上标记仍切换同一选择集合；标记阻止冒泡，避免双重切换。原播放、审核、菜单事件隔离，以及悬停播放／菜单时暂时隐藏未选标记的规则保持不变。继续复用短卡片组件与 Button，无新增状态或可独立拆出的业务区域。

取消选择后鼠标离开即隐藏空圆圈，鼠标点击残留的普通焦点不使它常显；仅 `:focus-visible` 键盘焦点使未选标记保持可见。验证：现有 `ArchiveGallery.test.tsx` 23 项、TypeScript 类型检查及 `git diff --check` 通过。隔离浏览器实测默认隐藏、hover 显示、选中常显及 hover 同色，确认对勾为白色圆头线条且无填充；取消后移出隐藏、Space 键切换选择正常，菜单悬停隐藏未选标记且点击菜单不勾选卡片。上述浏览器检查发生在边框恢复之前。随后按用户要求恢复原边框，复核源码与原实现一致并通过类型检查及 `git diff --check`，未重跑浏览器或业务测试。未连接真实资产服务。

## 创作档案媒体角标（2026-12-17）

`ArchiveMediaCard.tsx` 内的 `ArchiveMediaBadge` 统一负责空间页及画布创作档案卡片左上角展示：图片不显示角标；视频使用 9px 实心播放图标，音频使用 10px 竖线音波图标。角标距顶部及左侧各 7px，高 20px、6px 圆角，背景 `rgba(12,14,24,.55)`、白字，字号 10.5px／字重 500，图文间距 3px，左右内边距 5px／7px。图标、尺寸及颜色已对照参考站实际角标样式。

时长仅使用 `POST /asset/v1/page` 返回的 `data.items[].mediaDetail.duration`（可选 `number | null`、单位秒、无默认值），依据现有 `src/api/assets.ts` 的 `AssetMediaDetail` 及本文资产响应样例。有限非负数向下取整后按累计分钟和两位秒数显示，例如 `4.9 → 0:04`、`65 → 1:05`，有效零值显示 `0:00`。缺失、null、非数值、非有限数或负值只保留媒体图标，不显示占位时长；不回退 `metaData.durationMs` 或浏览器媒体元数据。此展示不写回接口对象，不改变请求、选中、播放、下载和删除逻辑；音频播放器内部的已播放／总时长仍沿用原有逻辑。

该展示职责在现有卡片文件内独立为短组件，未引入新状态或扩大父列表职责。

验证：`ArchiveGallery.test.tsx` 共 23 项及 TypeScript 类型检查通过；两种入口均覆盖图片无角标、音视频有效时长，以及缺失／null／非法／负值／零值／小数／跨分钟格式和不读取备用时长。隔离浏览器挂载真实卡片，确认图片无角标、视频 `0:04`／音频 `0:15`、缺失时长仅有图标、零秒 `0:00`，并核对角标颜色、20px 高度、6px 圆角与 9px／10px 图标。`git diff --check` 通过；使用已有接口字段定义与样例，未请求真实资产服务。

## 空间底栏选择摘要（2026-12-17）

空间页底栏左侧使用 `src/page/components/assets/ArchiveSelectionSummary.tsx`：按勾选顺序展示前 4 项的叠放缩略图，每张 26×26px、7px 圆角、2px 白边、向右重叠 8px，并带轻投影。图片优先使用 `mediaDetail.thumbnailUrl`，无缩略图时使用图片的 `publicUrl`；视频／音频没有封面时用对应媒体图标，不播放或额外读取媒体文件。数量显示全部已选数量，文案“已选 N 个”为 12.5px，数字为 `#7B5BFF`、600 字重；“清空”为 12px、`#6B7383`，可用时 hover 加深为 `#1A1D23`。

摘要仅消费父组件已有选择集合与清空回调，不引入新状态；添加／删除期间继续禁用清空。画布浮层保留原取消图标及计数，右侧按钮、固定定位及单行 56px 高度不变；底栏宽度按下节最新加宽规则执行。检查共享列表组件规模后，将这段独立展示职责抽为上述组件，列表继续负责查询和操作协调。

验证：现有 `ArchiveGallery.test.tsx` 21 项及 TypeScript 类型检查通过，覆盖空间页摘要文案、缩略图地址、清空、添加加载与删除流程。隔离浏览器使用 6 条模拟档案挂载真实组件，确认显示 4 张 26px 预览和“已选 6 个”、数量及清空默认／hover 颜色符合参考，清空后底栏消失；1440px 视口下底栏仍为 1200px 宽、56px 高。`git diff --check` 通过；未请求真实资产服务。

## 空间底栏按钮外观（2026-12-17）

依据[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)创作档案底栏 `.msa-del`／`.msa-ok` 的实际默认及 hover 样式，在 `archiveGallery.less` 增加仅空间页使用的 `archive-page-batch-delete`／`archive-page-batch-add` 类。两按钮均为 36px 高、10px 圆角、13px 字号，图文间距 6px。删除按钮白底、`#E4E8EE` 边框、`#E5484D` 图标，左右 14px 留白；hover 背景 `#F7F9FC`、边框 `#CED5DF`，图标仍红色。添加按钮左右 16px 留白、600 字重、白字、`#7B5BFF` 背景及 `0 4px 12px rgba(123,91,255,.25)` 投影，hover 改为 `#6A48F5`；禁用或加载时浅灰底灰字、无投影且不触发 hover。

空间页操作顺序为“删除”在前、“添加到画布”在后：删除入口使用 13px 垃圾桶加“删除”文字，添加入口使用 14px 普通加号加“添加到画布”文字，与参考站一致。`CanvasConvertButton` 新增可选 `icon?: ReactNode` 展示参数，默认仍为方框加号；仅空间页创作档案传入普通加号，加载时统一隐藏自定义图标。按钮仍调用原 `onCreateCanvas` 新建画布流程，没有改为添加到已有画布；原转换上限、删除确认和事件回调保留。画布浮层原按钮顺序、图标和文案不变。底栏上下内边距保持 9px、常规单行高度 56px，底栏宽度按下节最新加宽规则执行。复用既有按钮和一份删除 JSX，没有新增独立业务职责或状态。

顺序与内容追加验证：维护现有 `ArchiveGallery.test.tsx` 文案断言，检查空间页“删除→添加到画布”的 DOM 顺序、普通加号、加载时图标隐藏及原新建回调；21 项测试、类型检查与 `git diff --check` 通过。未为本次文字与图标调整重跑浏览器或真实接口联调。

验证：隔离浏览器挂载实际 `ArchiveGallery`，逐项比对参考站与本页两按钮的默认／hover 计算样式，确认上述颜色、尺寸、圆角与投影一致、底栏高度 56px、删除按钮仍打开原确认弹窗并可取消。现有 `ArchiveGallery.test.tsx` 的 21 项通过，覆盖加载、上限和操作流程；`git diff --check` 通过。未执行真实新建画布、删除或完整路由联调。

## 空间页批量操作栏固定底部（2026-12-17）

`ArchiveGallery.tsx` 的 `mode="page"` 多选操作栏固定贴齐视口底部，背景与操作内容分别控制宽度：外层通过 `--workspace-sidebar-width` 避让侧栏，`archive-page-batch-position::before` 绘制最大 1344px 的居中白底和顶部分隔线，窄屏至少各留 8px；实际 `ActionBar` 最大宽度为 1200px、水平内边距为零，外层使用与工作区一致的 24px／桌面 40px 水平留白，让左侧缩略图及右侧按钮边缘分别对齐卡片网格。背景不拦截点击，操作内容可交互；素材列表宽度不变。左侧展示叠放缩略图、“已选 N 个”与“清空”文字入口，右侧保留原添加、删除等按钮，禁用及回调保持原样，最新按钮外观、文案和顺序见上节。横条无悬浮小卡圆角和投影，常规单行高度为 56px，与 `WorkspaceUserMenu.tsx` 的 `h-14` 一致；使用 `min-h-14` 和上下 9px 内边距，底部保留安全区补偿，窄屏仍允许两组换行自然增高。

本次保留已确认的底栏背景宽度，仅将左右操作内容对齐卡片网格。通过现有定位容器伪元素绘制背景，保持 DOM、按钮、文案、56px 单行高度及业务回调；未增加独立界面职责，无需额外拆分组件。

内容对齐验证：隔离浏览器挂载真实列表及模拟数据，检查 1920／1440／约 1377／1024／390px 视口及 234px／66px／无侧栏三种布局，左侧摘要起点、右侧添加按钮终点均与网格左右坐标一致（仅浮点舍入误差）；宽屏背景仍为 1344px，常规单行高度为 56px。TypeScript 类型检查与 `git diff --check` 通过。本次仅修改布局，未重跑业务测试或连接真实资产服务。

此前高度同步核对：读取左侧用户入口实际使用的 `h-14`，仅将空间底栏最小高度由 60px 改为 56px、上下内边距由 12px 改为 10px；宽度及按钮类不变，`git diff --check` 通过。本次高度微调未重跑浏览器或业务测试。

仅有选中项时显示底栏，并为列表增加 96px 加底部安全区的留白，保证末行及分页提示可滚动到横条上方；取消全部选择后恢复原列表布局。画布浮层的底栏及 Entity 页签不受影响。组件仅复用已有短操作栏 JSX 调整容器布局，没有增加状态或独立业务职责，检查后不额外拆分。

固定底栏首轮验证：`ArchiveGallery.test.tsx` 现有 21 项及类型检查通过。最终内容宽度对齐验证使用实际列表组件和 30 条模拟档案，在 1920／1528／1440／390／320px 视口下实测操作栏与素材网格左右坐标完全一致；覆盖 234px／66px 侧栏避让，宽屏横条为 1200px，外层背景透明，滚动到底后末行仍位于底栏上方。`git diff --check` 通过；本次宽度与背景容器修正未重跑业务测试，未连接真实资产服务或执行真实新建画布、删除请求。

创作档案添加入口复用 `CanvasConvertButton`；默认与 Entity 入口使用 `IconSquarePlus` 方框加号，空间页创作档案通过可选 `icon` 参数使用普通加号；加载时仍只显示加载图标，转换数量提示、禁用条件与添加回调保持不变。

资产预览使用共用 shadcn Dialog 的 50 层，列表批量操作条为工具栏 20 层；下载通知统一挂到 body 的 80 层，覆盖预览和弹窗。统一规则与验证入口见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。

## 素材下载

画布节点工具栏、预览弹窗、我的空间及画布浮层的创作档案共用 [downloadMedia](../../src/page/components/assets/downloadMedia.ts)。[文件名规则与传输方式](../engineering/resources.md#单个媒体下载)适用于图片、视频、音频。画布下载只使用对应素材的名称，重命名节点不影响下载文件名。

| 入口 | 名称 | 扩展名来源 | 原链接 |
| --- | --- | --- | --- |
| 节点工具栏、主结果预览 | 按 `selected_result_id` 和媒体类型选中的 `content.results[].name` | 同一结果的 `file_format` | 同一结果的 `http_url` |
| 视频历史预览 | 所点视频的 `name` | 按所点视频的类型、地址及原名在本节点匹配结果，取其 `file_format`。无匹配或匹配结果格式不一致时，不使用格式字段 | 所点视频的 `http_url` |
| 我的空间、画布浮层的创作档案 | `mediaDetail.metaData.fileName` | 名称无后缀时只取 `publicUrl` 最后一个路径段的扩展名，不从 `fileType` 或 `contentType` 推断 | `mediaDetail.publicUrl` |

已有扩展名的名称直接使用。签名参数保留在请求中，不参与命名。各入口的取名规则如下。

- 创作档案保留非空 `fileName`，缺少后缀时只补原链接的最后一个扩展名。例如 `fileName` 是“宣传片”，`publicUrl` 以 `/视频_123.mp4?sig=abc` 结尾，下载名为 `宣传片.mp4`。只有名称缺失或去除首尾空格后为空时，才使用解码后的链接文件名 `视频_123.mp4`。有名称却无法补齐后缀时提示并停止下载。
- 画布节点和预览继续使用素材的 `name` 和 `file_format`。无法组成完整名称时使用原链接的完整文件名，仍不可用则提示并停止。预览使用打开时的素材，下载期间禁用按钮。Entity 的展示及原有下载禁用规则不变。

### 下载验证

上次核对画布下载时请求 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 时，本机代理和网关均返回 401，未核对当前在线响应。对照[画布配置接口](canvas-config.md#画布节点结构核对依据)、[模板类型](../../src/api/canvasConfig.ts)及[仓库真实模板样例](../../src/page/canvaspage/fixtures/node-templates.http.json)检查 image、video、audio 的 `content.results[].name`、`file_format` 和 `http_url`。通过 `graphNodeToRuntimeData` 投影后修改节点标题，验证工具栏与预览仍按素材命名，不改变节点和保存结构。

创作档案补后缀调整后，下载、预览、节点动作、历史视频和创作档案共 5 个测试文件 114 项通过。`scripts/media-download.browser.test.ts` 在隔离 Edge 中用本地响应验证三个入口的 12 次下载，核对同名素材在档案与画布的不同补后缀规则、签名参数保留及无法命名时停止下载。未联调真实存储服务。按仓库规则，未被跟踪的 `*.test.ts` 和 `*.test.tsx` 只用于本地验证。

## 媒体预览布局

预览按钮配色（2026-12-18）：`PreviewDownloadButton.tsx` 复用画布 `CanvasToolbar.tsx`“添加”按钮的 `bg-violet-500 text-white hover:bg-violet-600`，仅替换下载按钮颜色，不改尺寸、圆角、位置、禁用或下载反馈。`PreviewModal.tsx` 的关闭按钮增加 `rounded-full bg-white hover:bg-white`，保持原 `icon-sm` 尺寸、右上定位及 `text-muted-foreground hover:text-foreground` 图标配色。默认、悬停均保留白底；两处均在现有组件职责内调整样式，无新增状态或拆分需求。

按钮验证：隔离 Edge 确认下载默认／悬停色与 violet-500／600 主题值一致，关闭按钮宽高相等、圆形白底、灰色图标；横图、竖图、小图及窄屏下底部 16px 固定位置保持，下载原文件名、关闭／Escape／空白遮罩、焦点返回和错误反馈继续通过，无页面异常。首次颜色断言因 OKLCH 百分数与小数序列化不同失败，改为比较浏览器归一化后的主题颜色后通过，未因此改动产品代码。截图位于 `artifacts/preview-button-colors/`。本轮仅两个按钮的局部样式，未重复单测、类型检查或完整构建。

`PreviewModal.tsx` 使用项目现有 Base UI 版 shadcn Dialog，恢复系统默认半透明遮罩，不再传入局部深色 `overlayClassName`。默认遮罩来自 `src/components/ui/dialog.tsx` 的 `bg-black/10` 和支持时的轻微背景模糊，在浅色画布上呈现默认浅灰半透明效果。弹窗和媒体容器保持透明，无白色底板、边框、阴影或可见标题。容器宽度 `92vw`、高度 `100dvh`、顶部对齐视口，素材居中；图片／视频最大高度仍为 `calc(100dvh - 160px)`，保持原比例完整显示。下载按钮固定在视口底部居中，距底部 `max(16px, env(safe-area-inset-bottom))`，不再随素材高度移动；关闭按钮位于容器右上方、距视口顶部 24px，使用系统灰色。不显示节点名称、素材名称或其他信息区。

`PreviewMediaContent.tsx` 继续负责图片资源订阅、视频／音频控件与加载失败反馈，提示及音频图标使用 `text-muted-foreground` 适配浅色背景，加载期间仍预留 96px 高度。全高透明容器不接收指针事件，图片、视频、音频、下载和关闭按钮单独恢复指针事件；空白区域由原 Dialog 遮罩接收。切换 URL／媒体类型重建媒体组件，关闭立即卸载播放器。`PreviewDownloadButton.tsx` 管理按钮禁用状态，调用共用下载函数。仅屏幕阅读器可见的通用标题仍为“素材预览”，媒体地址保持不变。复用现有容器、媒体、下载职责，没有新增全局状态或额外组件。

2026-12-18 默认遮罩与固定下载验证：隔离 Edge 在 1920×911 下验证竖图、16:9 横图、160×160 小图，在 390×650 下验证窄屏，确认默认遮罩为 10% 黑色、模糊为 4px，容器透明、素材完整等比展示。下载按钮距视口底部均为 16px，切换大小图后位置不变，未覆盖素材；点击素材保留弹窗，原文件名下载、关闭按钮、Escape、空白遮罩关闭、焦点返回和失败提示通过，无页面异常。截图位于 `artifacts/preview-default-backdrop/`，已查看竖图结果。本轮仅 JSX 布局与样式调整，未重复单测、类型检查、完整构建或真实媒体服务联调。下方深色遮罩及固定面板验证为历史记录。

2026-12-18 无面板预览验证：隔离 Edge 覆盖竖图、16:9 横图及 390×650 窄屏，确认透明容器、85% 黑色遮罩、无可见名称、素材完整等比展示，下载按钮居中且距素材下边缘 16px；下载原文件名、Escape／关闭／遮罩关闭、焦点返回及加载失败提示通过，无页面异常。截图位于 `artifacts/preview-lightbox/`。TypeScript 类型检查及预览／下载定向 4 项测试通过（31 项未选中）；未运行完整构建、真实服务或视频／音频成功播放联调。下方有标题的固定面板验证仅为历史记录。

2026-12-18 最终布局验证：隔离 Edge 使用仓库真实节点模板，经 `graphNodeToRuntimeData`、`createNodeActionContext` 和真实 `previewAction` 打开弹窗；验证节点名称与素材文件名不同、重命名后标题同步而下载仍使用原文件名、信息区全部移除、内外无分隔线。1920×911 视口实测 850×550px，390×650 视口约 359×550px，媒体占满中间区域并等比完整显示；下载、Escape／关闭和返回焦点通过，无页面异常。截图位于 `artifacts/preview-modal-final-layout/`。

定向验证：`tsc --noEmit -p tsconfig.json` 通过；`actions.test.ts -t '预览支持当前|下载当前主结果时'` 4 项通过（31 项未选中），`previewMedia.test.ts` 与 `mediaToolbar.test.tsx` 共 39 项通过；并行测试曾提示 WebSocket 端口占用，测试均以 0 退出。未运行完整构建或真实媒体服务联调。当前本机和网关的 `node-templates` 请求均为 HTTP 000，未核对最新在线响应；依据 `src/api/canvasConfig.ts`、已有真实 `node-templates.http.json` 和 `graphDocument.ts` 核对 image/video/audio 的原协议 `name` 到运行态 `label` 映射。本轮仅新增浏览器预览态 `nodeId`，不改节点的 `nodeType/kind/source/groupId/position/size/status/connections/inputs/content` 或持久化适配。

关闭按钮、Escape 和空白遮罩均可关闭，点击素材或操作按钮不会因透明容器而关闭。Dialog 管理模态焦点和返回焦点；弹窗阻止键盘、指针及滚轮事件向画布冒泡。下载使用[统一命名规则](#素材下载)，获取期间禁用按钮；沿用 Blob 优先、直接链接降级，并区分“已发起保存”和“已尝试通过浏览器下载”，不承诺已落盘。Entity 不进入该弹窗，没有主体描述或复制描述操作。

### 预览运行态与字段来源

[previewMedia.ts](../../src/page/assetpage/components/previewMedia.ts) 已移除没有调用方的 `previewKindLabels`。图片、视频和音频的无障碍名称仍由 `PreviewMediaContent` 根据素材原名与各自的预览文案提供，详情类型和 `getPreviewFacts` 保留。

`previewMedia.ts` 定义 `MediaPreview`，`uiStore.preview` 只保存本次浏览器展示信息，关闭或离开画布时清除；不属于接口或持久化卡片包协议。节点与结果字段的定义、单位和可空约束以[画布 HTTP 下划线协议](canvas-http-protocol.md#节点字段)为准。

| 运行态字段 | 类型、必填与默认值 | 含义与约束 |
| --- | --- | --- |
| `url` | 必填 string；无默认值 | 当前结果的 `http_url`；不从存储地址或缩略图补值 |
| `kind` | 必填 `image / video / audio`；无默认值 | 决定媒体控件；下载按钮统一显示“下载”，获取期间显示“下载中…”；Entity 不进入该运行态 |
| `name` | 可选 string，无默认值 | 当前素材结果的原名，用于下载、无障碍名称和剪辑操作 |
| `details` | 可选对象；无默认值 | 保留共享媒体解析返回的只读结果引用；仅下载时读取格式，界面不展示元数据，Entity 不传入详情 |
| `details.width / height` | 可选 number/null；无默认值 | 结果像素尺寸，当前不展示，不从节点 size 或浏览器自然宽高补值 |
| `details.file_format` | 可选 string/null；无默认值 | 素材名缺少后缀时用于补充扩展名，界面不展示 |
| `details.aspect_ratio / resolution` | 可选 string/null；无默认值 | 结果参数，当前不展示，不从 inputs 或旧 parameters 补值 |
| `details.duration_milliseconds` | 可选 number/null；无默认值 | 结果实际毫秒时长，当前不展示，不回退旧 duration 或 duration_seconds |

普通媒体预览不再声明或展示旧 `details.duration`。独立资产接口的 `mediaDetail.duration` 及浏览器播放器原生 `duration` 不属于该结果协议，保持原样。迁移验证与在线接口限制见[上传时长下游清理](../engineering/media-upload.md#上传时长下游清理2026-12-14)。

运行态节选示例（不是接口响应或保存请求）：

```json
{
  "url": "/media/example.png",
  "kind": "image",
  "name": "角色设定图.png",
  "details": { "width": 1200, "height": 800, "file_format": "png", "aspect_ratio": "3:2", "resolution": "2K" }
}
```

当前协议未提供可确认归属该结果的历史提示词及模型名称，因此不展示这两项，不把当前 inputs 当作历史生成信息。未接入评分、删除或资产保存等额外操作。此次模板 GET 因本机代理连接失败返回 HTTP 000，未核对当前在线响应；结构依据为仓库真实 [node-templates.http.json](../../src/page/canvaspage/fixtures/node-templates.http.json)、`src/api/canvasConfig.ts` 及成功结果平铺字段说明。检查范围为 image/video/audio 的结果读取与运行态详情传递，以及 Entity 预览入口移除，不改节点身份、结构、坐标、状态、连接、输入、保存或上传转换。

### 分栏预览首轮验证（2026-12-05）

以下为移除 Entity 预览前的历史验证；Entity 入口和描述复制已删除，不再代表当前能力。后续纠正的验证结果见本节末尾。

最终代码 `npm run typecheck`、`npm run build`、`git diff --check` 通过；构建保留既有大分包提示。`previewMedia.test.ts` 和 `mediaToolbar.test.tsx` 共 43 项通过，覆盖真实模板样例的选中结果、空字段、Entity 主图、时长单位及现有节点操作。新增测试遵循 `*.test.ts` 命名，仍受项目 `.gitignore` 忽略，未强制纳入 Git。

独立 Edge 的组件专项通过 1440／768／390／320px 分栏与堆叠、横竖图、长描述滚动、描述复制、浏览器下载事件与文件名、加载失败、三种关闭方式、焦点恢复、键盘事件隔离、切换媒体不残留旧内容、音视频卸载以及本机 WAV 成功加载。Windows 剪贴板会按系统规范将 LF 转为 CRLF，断言归一化换行后比较正文；窗口尺寸检查等待 Dialog 过渡稳定后执行。报告与截图位于 `artifacts/preview-dialog/`，已查看桌面、390px 和生产画布截图。

最终 production 预览专项复用现有画布脚本的隔离业务夹具，验证普通节点／Entity 真实入口、原图加载、关闭后焦点恢复和 Delete／Ctrl+D 不修改画布。旧脚本的节点驼峰字段与 entityObjects 导致加载／主体入口失败，本次仅在临时专项脚本中按当前协议改为下划线节点和模板 results，未修改业务代码或原冒烟脚本来兼容旧协议。未运行完整画布冒烟或全量单测；未完成真实后端、远程媒体 CORS 与视频成功播放联调，不能将本地夹具检查视为线上验收。

### Entity 入口纠正验证（2026-12-05）

按用户确认，Entity 不提供预览按钮，图片点击也不进入本弹窗；已删除专用详情透传、描述复制区及 Entity 展示类型的额外元数据。本次 `npm run typecheck`、production 构建和 `git diff --check` 通过，构建仍有既有大分包提示。`canvasEntity.test.tsx`、`previewMedia.test.ts`、`mediaToolbar.test.tsx` 三文件共 56 项通过。最终生产画布专项在隔离配置仍带有 Entity preview 动作的情况下验证按钮不显示、主图点击不打开弹窗，并回归普通节点原图预览、焦点恢复和快捷键隔离；已查看 `artifacts/preview-dialog/entity-no-preview.png`。文档本地链接和 UTF-8 检查通过，未执行全量测试或真实后端联调；当前模板请求仍不可达。

## 功能与数据流

我的空间创作档案图片卡片悬停时，图片以 400ms `cubic-bezier(0.4, 0, 0.2, 1)` 放大至 1.02 倍，移开沿同一过渡恢复，以柔和的起止速度减少突兀感。样式位于 `src/page/spacepage/spaceArchive.less`，仅缩放图片并在原媒体容器内裁剪，卡片尺寸、网格及角落操作控件不变；触屏无悬停能力或系统启用减少动态效果时不放大。画布浮层、视频及音频不应用此效果。

画布右上角创作档案浮层由 `src/page/canvaspage/panels/canvasPanels.less` 固定内容栈高度为 `calc(100dvh - var(--canvas-panel-top) - 24px)`，当前桌面和窄屏顶部偏移均为 48px。相同视口下，加载中、空列表、少量或大量素材及批量选择时外层高度一致；窗口高度改变时随可用视口调整。标题和筛选区不收缩，素材列表独立滚动，选择操作栏出现时占用内部空间，不撑高浮层。此样式仅作用于画布浮层，不影响我的空间列表，也不涉及节点协议。

固定高度验证：Less 编译和本次文件的 `git diff --check` 通过；浏览器隔离布局验证因 Edge 启动 `spawn EPERM` 未执行成功，尚未完成实际页面视觉验证。本次仅修改 Less，未运行类型检查和生产构建。

公共 `MediaUploader`、整批预检及 `uploadMediaFile(s)` 函数支持按场景限制格式／数量／大小／音视频时长，单个和批量选择、图片大图和单项移除。整批任一文件不合格时零上传请求；列表移除不删除服务端资产或画布节点。画布、聊天、Entity、生成图与视频剪辑的上传入口均已迁入新链路，旧上传函数和接口已删除，不保留兼容或本地文件兜底。新资源与创作档案列表的关联仍待联调。源码、场景规则、受控组件用法及字段定义统一见[公共媒体上传](../engineering/media-upload.md)。

创作档案媒体外观由 `page/components/assets/archiveGallery.less` 统一处理。图片、视频和音频卡片的左上角类型角标统一使用 60% 不透明度的黑色底、白色 14px 图标和 24px 容器。角标定位在卡片上，因此媒体 URL 缺失时仍能标识类型。空间页与画布浮层共用该样式；人脸审核盾牌位于媒体左下角，三点菜单位于右下角，不再保留底部文案区。`CanvasArchivePanel.tsx` 负责画布浮层外壳与添加操作，不选择深色分支。全局约定见 [样式说明](../less-styles.md)。

视频裁剪弹窗 `WebCutVideoEditModal.tsx` 的底部分隔线直接使用 `--border`，不保留旧的默认边框变量别名或兜底。

工作区不再有独立 `/assets` 页面；直接访问旧地址进入 404。“我的空间” `/spaces` 的创作档案页签和画布右上角同名浮层都使用 `ArchiveGallery.tsx`，通过 `POST /asset/v1/page` 查询跨会话资产，不传项目或会话筛选。可见分类暂时为全部／图片／视频（隐藏音频入口），按后端确认的 `IMAGE / VIDEO / AUDIO` 识别媒体；未知或缺失类型不伪装成图片。两处卡片均不显示底部名称、大小和生成时间；音频在媒体区域内展示音波、已播放／总时长和播放暂停，下载遵循[素材下载](#素材下载)规则。不读取旧 `data.kind/type/url`，图片和视频不可拖拽。旧 `canvasAssetModel.ts` 无业务调用，已移除。

图片优先读取节点 `imageUrl`，再读取候选结果；视频和音频同样优先直接 URL，候选结果按主索引选择后再回退有 URL 的项。文本根据文档、结果或提示词获取；无有效内容时不生成展示资产。节点资产不等于服务端持久化资产。

上传通过公共媒体服务和[上传运行态](../engineering/resources.md)跟踪，上传中的画布节点不持有本地预览地址。视频裁剪实现仍通过 FFmpeg 导出 File，上传成功后才回写可浏览器访问的服务端资源。

文件上传统一走 [公共媒体上传](../engineering/media-upload.md#多文件上传)。同次选择多个文件只申请一次，签名直传每批最多并发 4 项，结果合并查询。公共受控列表按选择顺序插入分轮就绪的结果，保留单项删除和失败重试。普通素材以顶层 `http_url` 判断是否就绪，画布与会话按 `result_data` 获取完整节点，均不使用本地文件流兜底。

聊天与画布共用新上传函数、身份和错误处理。真实聊天引用只接受服务端 HTTP(S) 或同源根地址；批量预检、回执重试与作用域隔离见[上传运行态](../engineering/resources.md#统一媒体上传)。

申请及查询使用 `requestEnvelope`，共用 Bearer、401 恢复及两个上传路径专用的菜单头；签名文件传输独立 fetch，不发送业务 Token、Cookie 或 FormData。请求约定见[共用请求封装](../engineering/requests.md#输入身份和错误字段)。

节点内图片／视频上传、替换和采纳入口及其专用处理器已删除；音频节点内的上传按钮和文件选择器也已删除。画布浮层的创作档案批量添加现调用 `/asset/v1/nodes/convert`；空间页“新建画布添加”将所选真实资产 ID 写入新项目的默认画布。已存在 URL 的音频节点仍显示播放器；视频剪辑结果回写继续由 `video-clip.ts` 实现。画布级媒体导入及生成／编辑流程均使用新上传服务和共享句柄。转换与落图规则见[素材与 Entity 入画布](canvas-resource-flow.md)，节点入口见[节点按钮说明](node-actions.md#独立业务文件与界面边界)。

图片编辑器的火柴人参考、圈选引导图与尺寸导出图片由 `nodes/function/image-edit-canvas.ts` 和 `image-edit-resize.ts` 完成导出及上传，提交编排归 `image-edit-save.ts`；统一调用 `uploadMediaFile`，仅使用成功结果 URL，失败终止依赖该图的请求。`PoseEditor.tsx` 不直接请求上传接口。图片候选的选择和展开／收起写入归 `image-select.ts` 与 `image-variants.ts`，主索引和资源地址格式沿用原定义。

## 资产操作范围

音频播放／暂停按钮悬停或键盘聚焦（`:focus-visible`）时，通过 `archiveGallery.less` 的 `:has()` 规则隐藏当前卡片未选中的勾选框，并关闭其鼠标命中；鼠标点击后移到卡片其他区域即恢复显示，按钮保留普通焦点不再阻止恢复。已选中的勾选框保持可见，键盘聚焦勾选框自身时仍显示。保留播放按钮原有 `stopPropagation()`，不新增 React 状态，不强制移除按钮焦点；此调整仅改变勾选框展示，不修改播放或选择状态。

播放按钮与勾选框显隐验证：隔离 Edge 使用实际编译的 Less 和最小卡片 DOM，检查点击后移回卡片恢复显示与鼠标命中、播放按钮保留焦点、键盘聚焦播放时隐藏、已选常显及 Shift+Tab 聚焦选择按钮可见，均通过。此前 `ArchiveAudioPlayer.test.tsx` 与 `ArchiveGallery.test.tsx` 共 26 项通过；本次仅将 CSS `:focus` 改为 `:focus-visible`，未重跑单测。浏览器检查未覆盖完整页面或真实后端播放。

创作档案卡片右下角三点按钮在鼠标悬停卡片时显示，离开且无焦点时隐藏并停止响应鼠标点击；键盘聚焦卡片内控件、菜单打开及下载期间保持可见，无悬停能力的触屏设备直接显示。空间页与画布浮层通过 `ArchiveMediaActions` 共用该规则，使用已有 `menuOpen`／`downloading` 状态和卡片 `group` 样式，不新增状态或拆分组件；28×28px 按钮尺寸、菜单操作、勾选及审核标记保持原状。本次仅调整 DOM 展示，不涉及接口或画布节点数据。

悬停显示验证：`node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx` 的 21 项测试通过；独立 Edge 隔离挂载实际卡片验证默认隐藏且不接收鼠标点击、悬停显示、移开隐藏、菜单打开保持、Escape 返回焦点、键盘聚焦显示及触屏常显，菜单点击不触发选择且无页面异常。`git diff --check` 通过；未重跑类型检查或生产构建，浏览器检查未覆盖完整页面及真实下载接口。

画布创作档案已移除加入会话入口及专属转换回写逻辑；Entity 与已有画布节点的会话加入规则保留，详见本页顶部共用操作条说明。

“我的空间”和画布浮层的创作档案共用同一列表、卡片及批量选择：鼠标悬停、键盘聚焦或触屏时显示右上角选择按钮；鼠标悬停三点操作按钮时暂时隐藏未选中的选择框，离开按钮后恢复，已选中的勾选标记保持常显。选择按钮改为未选中 18px、选中 20px 的圆形标记，具体颜色、描边及交互见本文“创作档案圆形勾选”；左上角音视频标记独立使用时长角标，图片不显示类型角标。卡片其他非控件区域点击也切换选择。音频播放控件及登记盾牌不触发选择。缺少真实 `assetId` 的卡片不可选。选中集合仅在当前 `ArchiveGallery` 实例内维护，按 `assetId` 去重；加载更多保留选择，切换媒体、时间、排序或成功删除后的重新查询清空选择。关闭画布浮层会卸载列表，重新打开清空选择。画布卡片不再提供单项添加按钮、`onAdd` 属性或节点创建回调。

每张媒体卡预览区域右下角常显与 Entity 卡相同的 `icon-sm` 三点操作按钮（28px），点击展开共用 `DropdownMenu` 的“下载／删除”，菜单与整卡勾选相互独立；登记盾牌存在时位于媒体左下角。点击下载立即收起菜单，操作按钮在文件读取期间显示加载图标并禁用，完成或失败后恢复三点图标。[公共下载流程](#素材下载)使用原地址读取 Blob，跨域读取失败时尝试直接链接。没有 `publicUrl` 时禁用下载；没有真实 `assetId` 时禁用单项删除。公开地址跨域时，浏览器读取仍取决于资源服务器的 CORS 配置。

单项删除与原批量删除共用确认弹窗和 `POST /asset/v1/assets/batch-hide`，单项提交 `[assetId]`，批量提交已选择 ID。提交成功后两者都只重新调用当前筛选条件下的列表接口，以新响应更新页面和清空选择，不在前端单独移除卡片；失败保留当前列表和删除目标以供重试。单项菜单不改变当前批量勾选集合，确认时仅提交该卡片 ID。关闭或切换筛选时丢弃待确认的单项目标。

选中项大于零时，两处复用 `ArchiveGallery` 内同一份 `ActionBar` 与删除确认弹窗，不新增操作条组件或全局状态。“我的空间”的操作条固定在视口底部，并相对主内容区水平居中；桌面随侧栏展开／收起调整中心，窄屏无侧栏占宽时按视口居中，左侧为叠放缩略图、`已选 N 个` 与“清空”，右侧依次为“删除”和“添加到画布”；按钮调用空间页创建、转换和保存流程，删除按钮通过 `aria-label` 提供名称；空间页列表增加底部留白。画布选中时在列表下方显示与浮层等宽的固定 footer，沿用 Skill footer 的 16px 水平内边距、12px 垂直内边距和常规单行 57px 高度；底部两角与弹窗顶部一样使用 10px 圆角。清空按钮和已选数量靠左，添加到画布、加入会话及删除按钮靠右；窄屏空间不足时左右两组换行且右侧按钮仍靠右。操作按钮仍由共用 ActionBar 承载，但去掉胶囊边框、圆角和投影。列表独立滚动，底栏占据自身高度，加载更多与末行不会被遮挡。画布主按钮文案为“添加到画布”，使用项目主色背景和前景色；转换中由共用 Button 显示旋转图标并隐藏加号，空闲时恢复加号；选择 1 至当前配置上限项时调用转换接口并一次落图；失败保留选择；画布保留原取消图标和“已选择 N 项”计数，勾选与删除逻辑仍共用。删除需经过确认弹窗，提交期间禁止重复提交及切换选择。失败时保留列表和选中项并显示错误；成功后清空选择，按当前条件重查首屏。界面“删除”对应服务端列表隐藏操作，不承诺物理删除，也不移除已有画布节点。

空间页选择真实 `assetId` 后，`ArchiveGallery mode="page"` 只传 ID 给 `MySpacePage.tsx`；后者调用 `createSpaceCanvas.ts` 创建“未命名”项目、批量转换、读取并保存默认画布，成功后进入 Studio。按钮不弹窗，提交时只显示共用 `Button` 的旋转图标并隐藏加号，清空、重新勾选和批量删除按钮暂时不可用；失败保留选择，重试不重复创建已确认的项目。选择集合与重试记录仅属浏览器运行态，保存后的画布节点按[素材与 Entity 入画布](canvas-resource-flow.md)持久化。`ArchiveGallery.test.tsx` 检查主色样式、加载图标与防重复提交；`createSpaceCanvas.test.ts` 检查请求顺序及失败重试，均使用隔离接口。

批量移除请求是 `POST /asset/v1/assets/batch-hide`，使用与分页相同的同源根路径及公共身份、菜单请求头。请求体是必填 JSON 对象，字段表如下；响应由现有 `requestEnvelope` 按业务 `code === 200` 判断，接口截图未给出更细的响应字段及部分成功语义，联调时需核对。

创作档案勾选数量不受转换上限限制。两处操作条数量均显示“已选 N 个”；悬停或键盘聚焦画布添加按钮时提示“单次最多添加 X 项”，按钮不额外显示信息图标，其中 `X` 来自 `VITE_CANVAS_CONVERT_MAX_IDS`，默认 30；超出时追加“请取消 N 项”并仅禁用调用 `convert` 的按钮。禁用态由可聚焦外层承载提示。取消勾选至上限后添加按钮恢复；批量删除和清空继续遵循原规则，画布添加不会把超限选择自动拆成多次请求。按钮实现见 `src/page/components/CanvasConvertButton.tsx`；`ArchiveGallery.test.tsx` 覆盖超过上限后继续勾选、删除可用、转换按钮禁用及取消一项后恢复；请求边界见[素材与 Entity 入画布](canvas-resource-flow.md)。

| 字段 | 类型与条件 | 含义与约束 |
| --- | --- | --- |
| `assetIdList` | 必填 string[] | 单项操作为当前卡片的一个真实资产 ID，批量操作为当前选中卡片的真实资产 ID；页面不传空数组，不使用列表序号或媒体路径代替 ID |

请求示例（完整请求体，示意 ID）：`{"assetIdList":["asset-001","asset-002"]}`。此数组不是浏览器持久化格式；选中集合只存在组件运行态。

`ArchiveGallery.test.tsx` 的页面用例检查未选中按钮不含内嵌图标、选中后显示勾号及 `aria-pressed` 切换，并检查整卡与勾选按钮切换、排序后清空选择、批量提交真实 ID、单项菜单不改变勾选且仅提交本卡 ID、成功后重查及失败时保留选择；两种模式还检查翻页失败、原游标重试与末页提示。page／canvas 两种模式的下载用例均检查 `publicUrl` 请求、保留完整名称、解码原链接补后缀、空名称时使用链接文件名、原始 Blob、无法取得必要后缀时不发请求、菜单收起、下载中加载图标、完成后恢复及缺少地址时禁用。页面用例在未提供画布转换回调时检查添加入口禁用，并检查图标删除按钮的可访问名称。该测试不加载浏览器样式，不验证实际渲染颜色或真实跨域资源。该测试文件符合 `*.test.tsx` 命名，当前受仓库 `.gitignore` 忽略，属于本地验证文件。

本次单项菜单实现后，`npm run typecheck` 退出 0，`ArchiveGallery.test.tsx` 定向测试 17 项通过，`npm run build` 退出 0（保留既有大分包提示），`git diff --check` 退出 0。测试和构建首次执行被沙箱的 esbuild 子进程权限阻止，在允许子进程的环境下重新执行并通过；测试文件仍受 `.gitignore` 忽略。隔离生产预览下的 `node scripts/canvas-toolbar-smoke.mjs` 退出 0，覆盖原有画布档案批量删除、筛选和响应式布局；新增单项菜单及下载由定向测试验证，未使用真实存储地址验证 CORS 或实际文件落盘。

历史卡片时间与下载状态调整时（底部文案区现已移除），`npm run typecheck`、17 项 `ArchiveGallery.test.tsx` 定向测试、`npm run build` 和 `git diff --check` 均退出 0；定向测试验证 `MM-DD HH:mm`、菜单收起、按钮加载及下载完成后恢复图标。隔离生产预览的 `canvas-toolbar-smoke.mjs` 退出 0，检查画布原有交互与响应式布局；已查看本次 `archive-390.png`、`archive-320.png`，日期、按钮和卡片边界没有重叠。脚本不模拟真实存储文件下载，跨域读取仍待真实服务验证。

画布浮层通过 `CanvasArchivePanel.tsx` 挂载 `ArchiveGallery mode="canvas"`，与空间页 `mode="page"` 渲染同一 `ArchiveMediaCard`；两处复用三点按钮和下载状态，生成时间只在空间页显示。此轮将下载交互定向用例扩展到 page／canvas 两种模式，逐项检查菜单关闭、按钮加载及恢复、文件名和缺少地址时禁用；`npm run typecheck` 与 `git diff --check` 退出 0，`ArchiveGallery.test.tsx` 的 18 项定向测试通过。画布真实浮层的两列窄屏卡片已由上述隔离浏览器截图核对；本轮未重新构建，因为运行组件未变化。

创作档案不提供手动刷新、批量持久化或全部资产 ZIP 导出；画布“创作档案”浮层同样没有刷新、持久化、画布 ZIP 与全部 ZIP 导出。操作容器、状态、回调、专用图标与样式选择器均不保留。资产卡片也不读取 `data.hosting.status` 展示批量持久化警告。

`ArchiveGallery.tsx` 维护分类、`getAssetPage` 请求、空态、加载态、`offset` 翻页与单项／批量删除确认，`ArchiveMediaCard.tsx` 独立负责图片／视频／音频展示、卡片菜单和前端下载，内部 `ArchiveMediaActions` 负责角落登记标记与菜单，替代原图片专用卡片及列表内的连续媒体 JSX。默认“全部时间”的首屏发送 `{ size: 18, sortOrder: 'desc' }`；媒体筛选增加 `fileType` 大写类型数组，时间筛选增加 `startTime/endTime` 日期字符串，后续页发送响应 `data.nextOffset` 作为 `offset`。请求不包含 `timezone`、`utc_start`、`utc_end`、`projectId`、`sessionId` 或旧 `limit/kind/cursor`。两处媒体分类复用 `ChoiceGroup`，时间筛选复用主体卡片同款 `DropdownMenu`；空间页保留“创作档案类型”导航名称，时间下拉具有“创作档案时间”可访问名称。列表只展示三类媒体，不保留旧文本展示分支；卡片不展示素材文案；下载时保留 `mediaDetail.metaData.fileName` 并按需从 `publicUrl` 补后缀，取值规则见[素材下载](#素材下载)。空间页使用响应式网格，画布浮层使用三列网格及共用勾选操作条；两处均不保留底部信息区。切换媒体、时间、排序或卸载后忽略旧首屏和翻页结果；翻页失败在底部显示错误与重试，已有卡片与游标保留。`data: null`、缺少 `items` 按空列表处理，空或缺少 `nextOffset` 结束翻页。

画布创作档案浮层与 Entity 浮层采用相同的外框投影；两者宽度统一为 `min(500px, 100vw - 24px)`（顶部 Entity 面板说明见 [Entity 说明](entity.md#画布顶部主体面板宽度筛选与卡片配色2026-12-17)）、`rounded-lg` 圆角、`bg-popover` 白底、无外边框和两层柔和投影（见“画布档案浮层外框投影”）；标题沿用 14px 中等字重，标题栏、筛选栏和列表分别使用 `px-4 py-3`、`px-4 pt-3`、`px-4 pt-3 pb-4`，只保留标题栏的 `border-b`，筛选行与列表之间统一间距 12px。关闭按钮保持 `ghost` 的 `icon-sm` 尺寸。内容高度随资产数量变化，`canvasPanels.less` 将上限设为视口底部预留 24px，超过上限时只滚动列表，标题和筛选保持可见。画布模式的加载与空状态居中使用 14px 次要文字；按 Escape 或点击关闭时，焦点回到右上角创作档案入口。我的空间页的筛选和空状态间距不随浮层调整。

画布创作档案浮层由固定容器定位于右侧，顶部 48px，桌面距右 16px、600px 及以下距右 12px；Skill 和 Entity 的 Popover 分别跟随左侧对应按钮，左边缘在空间允许时与按钮对齐。按钮仍分别控制打开与关闭；创作档案的内容自适应和列表滚动规则保持不变。

此前旧协议的生产预览覆盖图片卡片、游标、隐藏文本筛选和音频；本轮新协议的实际验证结果见文末。旧 `/assets` 页面仍进入 404，真实权限和媒体地址需联调。

前端资产服务已移除批量持久化与 ZIP 请求封装、专用类型、文件名解析与 Blob 兼容逻辑；ZIP 收集模块已删除。服务端实现不属于当前仓库的删除范围，上传与正常资产创建流程保持原职责。

验证重点是空间页与画布浮层均无上述操作和网络请求，列表自动加载、筛选、游标翻页、画布浮层无来源切换、关闭、勾选、清空及批量删除可用，画布添加按钮转换真实资产 ID 并创建节点、空间页入口创建未命名项目并保存选中节点；同时检查图片／视频不可拖拽、窄屏布局、滚动、旧地址 404 和页面异常。

本次目录整理通过 `npm run typecheck`、全量单测（14 个文件、110 项）、生产构建及 Edge 隔离接口检查。浏览器覆盖空间页与画布浮层的创作档案请求均不带 `projectId`、无“当前画布”来源切换、图片和视频不可拖拽、音频卡片可添加节点，以及旧 `/assets` 地址进入 404。Mock WAV 元数据与窄屏布局由既有 Mock 浏览器脚本覆盖；未验收真实资产服务，生产构建仍有大分包提示。

新增视频 Mock 后，`npm run typecheck`、`backend.test.ts` 的 9 项定向测试、Mock 构建和生产构建均通过。Edge Mock 页面检查视频筛选仅返回一条卡片，WebM 元数据可读取且播放时间推进，视频不可拖拽；390px 页面无横向溢出。Mock 构建产物中的 WebM 与源码资源字节一致。该检查不代表真实视频服务已联调。

## 服务端资产与画布资产

创作档案使用资产服务的原始协议，定义来源为[资产分页 OpenAPI](http://asset.docworld.top/openapi)中的 `AssetReq`、`AssetListResp`、`AssetDetailVO` 和 `MediaDetailVO`；媒体筛选枚举由接入约定确认；卡片元数据展示依据本次提供的真实响应样例。接口层原样返回正文，页面不转换成旧 `ServerAssetDto`。

### 分页请求

创作档案在空间页和画布浮层首屏加载时均复用 `src/page/components/ListPaginationFooter.tsx` 中的 `ListLoadingStatus`，居中显示旋转图标和“数据加载中...”并通过 `role="status"` 播报；翻页中的共用按钮使用同一图标和文案。

空间页与画布浮层的创作档案列表共用 `src/page/components/ListPaginationFooter.tsx` 展示分页底部。`nextOffset` 非空时显示“加载更多”，请求中显示“数据加载中...”并禁用；翻页失败保留原游标和素材，底部显示错误与“重试”，不再重复弹 toast。成功加载且有可见媒体、游标为空时显示“没有更多数据”；没有可见媒体时沿用原有空态，若仍有游标则继续允许加载。首屏失败仍通过 toast 提示。该组件不管理资产请求、筛选快照或游标。

请求为同域根路径 `POST /asset/v1/page`，`getAssetPage` 设置 `baseURL: ''` 并使用 `requestEnvelope`。公共拦截器发送当前 Bearer 和 `x-menu-path: window.location.pathname`：空间页通常为 `/design/spaces`，画布为实际当前路径，不写死某一个入口。开发复用已有 `/asset/` 代理；部署站点需要同源转发。鉴权与 401 恢复见[请求说明](../engineering/requests.md)。

请求体必须为 JSON 对象，以下前端类型字段均可选；除 sortOrder 外允许 null。除 size 和 sortOrder 外，前端未定义默认值。无对应筛选需求时省略字段；timezone、utc_start、utc_end 虽在后端 Schema 中出现，按接入约定不纳入前端请求类型或发送。

| 字段 | 类型 | 含义、默认与约束 |
| --- | --- | --- |
| `size` | integer 或 null | 每页数量，后端默认 50，当前两处固定传 18；Schema 未声明上下限 |
| `sortOrder` | string | 创建时间排序，枚举 asc / desc；后端默认 desc，前端显式传 desc（最近生成）或 asc（最早生成）；时间相同时按 Mongo 主键同向排序；不传 null |
| `offset` | string 或 null | 服务端游标，沿当前排序方向查询下一页；首屏省略，翻页原样传 data.nextOffset，不作为数字页码或偏移量 |
| `fileType` | string[] 或 null | 已确认 IMAGE / VIDEO / AUDIO；全部分类省略，单类只传包含对应大写值的数组 |
| `sessionId` | string 或 null | 可选会话筛选；当前两处创作档案不传 |
| `sourceType` | string[] 或 null | 可选来源类型，Schema 未定义枚举；当前两处不传 |
| `startTime` | string 或 null | 前端按浏览器本地日期计算并以 `YYYY-MM-DD` 格式发送；今天和近三天传起始日，全部时间和更早省略；无默认值 |
| `endTime` | string 或 null | 同样为日期字符串；今天／近三天传本轮今天，更早传本轮今天减 3 个自然日，全部时间省略；无默认值 |

首屏请求与音频续页请求示例，均为完整业务 JSON，不是持久化对象：

```json
{"size":18,"sortOrder":"desc"}
```

```json
{"size":18,"sortOrder":"desc","fileType":["AUDIO"],"offset":"previous-page-offset"}
```

### 创建时间排序

空间页与画布浮层共用 `ArchiveSortFilter.tsx`，复用现有 `DropdownMenu` 单选菜单与 secondary 按钮，放在时间筛选左侧。空间页按钮宽 92px，显示最近生成（默认 desc）或最早生成（asc），可访问名称为“创作档案排序”；菜单宽 160px，选中项显示紫色文字，选择后关闭，支持键盘操作。右侧排序／时间控件组合在空间不足时换行，不改变媒体网格列数或画幅。

排序状态由每个 `ArchiveGallery` 实例独立维护，只属于组件运行态，不写入 URL、全局 Store 或浏览器存储；重新挂载恢复 desc。改变排序保留媒体和时间选项，清空列表与旧游标并查询首屏；再次选择当前排序不触发新查询。首屏快照包含 sortOrder，后续页原样复用并追加 offset，迟到首屏与续页均由已有查询版本隔离。前端严格按响应顺序展示，创建时间和 Mongo 主键的同向排序由后端负责，不在浏览器内二次排序。

两处卡片均不展示 createdAt 或 updatedAt；创建时间排序与时间筛选继续作为请求条件。下面是最早生成的图片续页请求（完整业务 JSON）：

```json
{"size":18,"sortOrder":"asc","fileType":["IMAGE"],"offset":"previous-page-offset"}
```

### 自然日时间筛选

`ArchiveTimeFilter.tsx` 通过 `ArchiveFilterMenu` 复用 `src/components/ui/dropdown-menu.tsx`。入口使用项目 `Button` 的 secondary 外观，显示当前时间和向下箭头；菜单右对齐，由 `archiveFilters.less` 固定为 160px 宽。四个选项为全部时间（默认）、今天、近三天、更早，使用 `DropdownMenuRadioGroup/RadioItem` 保留单选语义，以紫色文字标记选中项，并显式设置 `closeOnClick`，选择后关闭。媒体类型保留在左、排序和时间组合在右，空间不足时换行。媒体分类组件只负责类型选项，筛选栏边界与间距由 `ArchiveGallery` 统一组合，避免画布出现两道重复边框。

日期换算由普通函数 `archiveTimeRange.ts#getArchiveDateRange` 完成，以浏览器／设备当前本地日期为准。克隆传入的 `Date` 后，用 `setHours(0, 0, 0, 0)` 和 `setDate()` 加减自然日；通过本地 `getFullYear/getMonth/getDate` 与月日补零拼接 `YYYY-MM-DD`。不指定或校验时区，不使用 `Intl.DateTimeFormat`、UTC 日期容器或 `toISOString()` 换算，也不修改传入的时间。四个选项来自固定菜单，不新增天数字符串解析或数字校验；接口仍只收到日期字符串，不发送 timezone 或 UTC 字段。

以浏览器本地今天为 2026-11-13 为例：

| 时间选项 | startTime | endTime | 范围 |
| --- | --- | --- | --- |
| 全部时间 | 省略 | 省略 | 不限日期 |
| 今天 | 2026-11-13 | 2026-11-13 | 今天全天 |
| 近三天 | 2026-11-11 | 2026-11-13 | 含今天的三个自然日，不是滚动 72 小时 |
| 更早 | 省略 | 2026-11-10 | 三天前及以前，与近三天不重叠 |

近三天图片查询示例，翻页时在相同正文上增加服务端返回的 offset：

```json
{"size":18,"sortOrder":"desc","fileType":["IMAGE"],"startTime":"2026-11-11","endTime":"2026-11-13"}
```

媒体、时间或排序变更时清空列表及游标，并在首屏统一组装本轮 `AssetPageRequest`：固定 `size: 18`、当前 `sortOrder`、可选 `fileType` 与日期范围。`querySnapshot` 保存这份完整查询条件，首屏直接提交，加载更多只展开同一快照并追加服务端 `offset`，不再重新拼装媒体与日期条件，也不在跨午夜后将新日期套到旧游标上。快照只属于组件运行态，不是新增接口字段或持久化格式。切回全部时间时省略两个日期字段；切换媒体继续保留时间选项。范围只作为服务端查询条件，前端不按卡片 updatedAt 或 createdAt 再筛一次；真实服务使用的时间字段和结束日解析仍需联调确认，不将隔离夹具通过当成后端验收。

首屏请求在 `queueMicrotask` 中发起，发送前先核对当前查询版本。开发入口保留 `React.StrictMode`，它首次挂载会重跑 Effect；被首次清理作废的版本因此跳过发送，空间页与画布浮层各自首次进入只发一次档案查询。响应后的版本校验继续隔离已发出的旧请求。分类／时间切换正常发起新查询，真正卸载后再次进入也重新读取；不使用永久已请求标记或跨页面结果缓存。网络面板还可能显示默认 Entity 页签的 `/asset/v1/entity/canvas/page`，虽然同样简称 `page`，它与创作档案 `/asset/v1/page` 是两个不同接口，应以完整 URL 区分。

### 分页响应及媒体字段

成功业务码为 200，message 为可选字符串；data 是必填的分页对象或 null。接口层保留完整正文，业务失败通过公共请求封装抛错，HTTP 参数校验失败为 422。

| 字段 | 类型与条件 | 含义与约束 |
| --- | --- | --- |
| `data.items` | 可选 AssetPageItem[] | 本页原始资产；缺少时视为空数组，不回退旧 items/cursor 协议 |
| `data.nextOffset` | 可选 string 或 null | 下一页游标；为空或缺少时结束翻页，与展示条数无关 |
| `items[].assetId` | 可选 string 或 null | 真实资产标识；勾选和批量隐藏按此值去重，不与旧资产表 id 等同；缺失时不可选，不伪造标识 |
| `items[].fileType` | 可选 string 或 null | 按已确认的大写三种类型展示；未知类型跳过，不自动回退图片 |
| `items[].mediaDetail` | 必填对象 | 媒体存储与访问字段 |
| `mediaDetail.storageProvider / bucketName / filePath` | 必填 string | 存储定位信息，不自行拼为播放地址；filePath 与列表序号只在缺少 assetId 时辅助生成 React key |
| `mediaDetail.publicUrl` | 可选 string 或 null | 图片原图、视频与音频播放的原媒体地址；非空时也用于单项下载，按需提取末段扩展名或完整文件名 |
| `mediaDetail.thumbnailUrl` | 可选 string 或 null | 图片预览或视频封面；只有缩略图的图片仍可展示，不作为音视频播放地址或原媒体地址 |
| `mediaDetail.width / height` | 可选 integer 或 null | 原始宽高；当前卡片不显示尺寸 |
| `mediaDetail.duration` | 可选 number 或 null | 响应样例为秒，无默认值；音视频角标只接受有限非负数，向下取整后显示 m:ss，缺失／非法值不显示角标时长，不回退 metaData.durationMs 或媒体文件。独立音频播放器仍在原生元数据未就绪时用它作为总时长，未知显示 --:-- |
| `mediaDetail.fileSize` | 可选 integer 或 null | 文件字节数；两处卡片均不展示大小 |
| `mediaDetail.contentType` | 可选 string 或 null | 媒体内容类型，当前分类使用 fileType |
| `mediaDetail.metaData` | 可选 Record<string, unknown> 或 null | 开放元数据，其中仅 `fileName` 参与下载命名 |
| `mediaDetail.metaData.fileName` | 开放元数据中的可选 string，无默认值 | 已有后缀时保留，无后缀时只补 `publicUrl` 的扩展名。缺失、空白或无字符串名称时使用链接中的完整文件名。卡片不展示名称 |
| `mediaDetail.metaData.durationMs` | 开放元数据中的可选 number 或 null | 响应样例中的毫秒时长，无默认值；卡片不读取或用作回退 |
| `items[].createdAt / updatedAt` | 必填日期时间 string | 接口创建／更新时间；卡片不展示日期或时间，排序仍使用 sortOrder 请求字段 |
| `items[].sessionId / traceId / sourceSystem / sourceType` | 可选 string 或 null | 会话、追踪及来源信息，当前卡片不展示，不据此推定请求存在同名筛选项 |
| `items[].viewRole` | 可选 string | 视图角色，Schema 未定义枚举或默认值 |
| `items[].parentAssetIds` | 可选 string[] 或 null | 父资产标识列表 |
| `items[].isAssetRegistered` | 可选 boolean | 登记状态，Schema 默认 false；仅明确为 `true` 时，在两处卡片媒体左下角显示主色实心 `shield-check-filled` 图标，悬停或键盘聚焦提示“人脸审核通过”；`false` 或字段缺失不显示 |

完整单项响应示例，所有地址和标识均为虚构值：

```json
{
  "code": 200,
  "message": "请求成功",
  "data": {
    "items": [{
      "assetId": "asset-demo",
      "fileType": "VIDEO",
      "isAssetRegistered": true,
      "mediaDetail": {
        "storageProvider": "URL",
        "bucketName": "demo",
        "filePath": "demo.mp4",
        "publicUrl": "https://example.com/demo.mp4",
        "thumbnailUrl": "https://example.com/demo.jpg",
        "duration": 118.556,
        "fileSize": 9885992,
        "metaData": { "fileName": "宣传片", "durationMs": 118556 }
      },
      "createdAt": "2026-11-13T00:00:00Z",
      "updatedAt": "2026-11-13T01:00:00Z"
    }],
    "nextOffset": null
  }
}
```

音频由 `ArchiveAudioPlayer.tsx` 使用隐藏的原生 audio 驱动自定义播放控件，仅在 publicUrl 非空且无媒体加载错误时可播放。视频保留悬停播放，并以 thumbnailUrl 作 poster；缩略图不作为视频 src。播放控件和登记标记不切换卡片选择；缺少 publicUrl 不影响按真实 assetId 选择与隐藏。名称仅使用响应中的 metaData.fileName，不从路径或 URL 推导。两处添加操作均未接入，画布浮层原有的单项节点创建处理已删除，不保留空回调或预留批量提交接口。

原 `CanvasNodeAsset` 仅存在于未使用的展示模型中，已随模型删除；当前列表直接使用创作档案分页响应。

### 旧项目资产查询移除

前端已删除 `GET /api/assets` 的 `listServerAssets` 封装，以及项目资料查看器、节点素材选择和项目级提示词资产联想。当前画布节点的 `@` 联想仍从图中现有节点的主结果读取；图片和视频生成时也只解析这些画布引用。已经写入提示词、但当前画布找不到的旧项目资产 `@` 引用会被记录为未找到，不再从项目列表补查。旧 `asset-picker` 字段若仍由节点配置下发，编辑区隐藏该控件，保留已有输入值，不将数组改写成文本。

`POST /api/assets` 仍用于将组工作流保存为个人资产，`GET /api/assets/proxy-video` 仍用于视频代理；这两条与已删除的列表查询分开。`ServerAssetDto` 仅为前者的返回类型：`id`、`name`、`userId`、`createdAt`、`updatedAt` 为必填字符串，`data` 为必填开放值（当前类型为 `any`），`projectId` 为可选字符串或 null；不作为创作档案分页响应。项目资料库及节点素材选择没有已确认的替代协议，本次直接移除对应入口与实现。

此次只移除旧列表引用，不改画布节点的字段、模板或保存格式。画布节点结构仍以此前提供的 `node-templates` 真实样例和[配置说明](canvas-config.md#画布节点结构核对依据)核对；当前登录环境未能重新取得模板响应。定向测试覆盖节点输入更新及普通控件渲染，未以真实后端验证已有 `@` 提示词的生成结果。

## 源码与验证重点

- [我的空间](../../src/page/spacepage/MySpacePage.tsx)、[共用创作档案列表](../../src/page/components/assets/ArchiveGallery.tsx)、[画布浮层](../../src/page/canvaspage/panels/CanvasArchivePanel.tsx)、[共用筛选](../../src/page/components/assets/AssetKindFilter.tsx)、[共用媒体卡片](../../src/page/components/assets/ArchiveMediaCard.tsx)、[共用媒体样式](../../src/page/components/assets/archiveGallery.less)、[原始资产接口与特殊上传](../../src/api/assets.ts)。
- [预览](../../src/page/assetpage/components/PreviewModal.tsx)、[视频裁剪](../../src/page/assetpage/components/WebCutVideoEditModal.tsx)、[FFmpeg 封装](../../src/page/assetpage/components/webcut/useFFmpegTrim.ts)。
- 画布浮层位于 `canvaspage/panels/`，预览保留在 `assetpage/components/`，共用分类、列表、图片卡片与媒体样式位于 `page/components/assets/`。媒体卡片接收新接口原始资产与媒体类型；两处显示素材信息，两处均支持右上角与整卡勾选，不再显示单项添加按钮。图片和视频设置 `draggable={false}`，不再有资产卡片的 `onDragStart`；节点图片和视频帧的其他拖拽入口不属于本组件。
- 验证候选结果选取、无效资产、项目筛选、分页、媒体预览和裁剪失败；上传生命周期变化时同步更新 [资源与上传](../engineering/resources.md)。

## 卡片共用样式

资产中心业务按钮由 `AppButton` 提供加载态，输入组合取自 `form-fields`，模式单选取自 `ChoiceGroup`；卡片本体改用官方 Card。媒体拖拽和上传运行态不依赖这些基础组件的内部实现。

`ArchiveGallery.tsx` 使用模块级固定 `ARCHIVE_MEDIA_KINDS` Map，将 `IMAGE / VIDEO / AUDIO` 直接映射为内部媒体类型，不再逐条执行 `Object.keys + find`。未知值、缺失值及 `toString` 等非媒体字符串均跳过；保留原始资产对象和列表序号，不生成新的接口 DTO。列表组合 `AssetKindFilter`、`ArchiveTimeFilter` 与 `ArchiveMediaCard`，媒体／时间选择和请求状态留在列表最低共同层级，媒体展示和勾选按钮归卡片，不新增全局 store。原 `AssetImageCard.tsx` 已由同目录 `ArchiveMediaCard.tsx` 替代，图片／视频／音频卡复用同一 Card 外壳。音频复用原生 `<audio>` 播放能力，由 `ArchiveAudioPlayer.tsx` 展示静态音波和播放控件，不引入播放器依赖。静态布局使用 Tailwind，`archiveGallery.less` 只负责媒体画幅、裁切和角标，已删除失去用途的旧文本媒体选择器；`spaceArchive.less` 处理空间筛选间距、浏览态光标和竖版画幅，`canvasPanels.less` 处理画布浮层定位、滚动。

创作档案三类媒体卡沿用 Card 的白底、圆角、视觉描边和无投影，移除名称、时长、大小、生成时间及其底部信息区。`ArchiveMediaActions` 单独管理下载状态与菜单，绝对定位在媒体右下角，距右侧和底部各 4px；28px 的 `icon-sm` 三点按钮使用半透明背景，保持图片上的可读性。已登记标记位于左下角，距左侧和底部各 4px；28px 透明容器承载 18px 主色实心盾牌及白色对勾，沿用 `FaceAuditIcon` 与 `Hint`，悬停或键盘聚焦提示“人脸审核通过”。仅 `isAssetRegistered === true` 显示标记；标记与菜单均阻止点击冒泡，不切换整卡选择。菜单保持下载／删除及下载中加载反馈，键盘焦点与提示保留。两个角落控件不撑高卡片，也不添加底部文字或空白条。

空间页与画布浮层媒体统一使用 3:4；图片／视频居中裁切，音频在固定媒体画幅内展示音波、时间与播放暂停，缺失地址保留界面并禁用播放。仅改变共用档案卡片展示，不修改节点、转换接口或持久化数据。卡片媒体与操作已有独立职责，本次沿用两个组件，不再额外拆分。

画布浮层的创作档案卡为三列，Entity 产品／场景卡为两列，列间距均为 12px，列表左右各有 16px 内边距。`ArchiveMediaCard.tsx` 在两种入口共用右上角勾选按钮，不再提供单项添加操作。空间页网格使用 `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6`：视口宽度小于 640px 时两列，640px 起三列、1024px 起四列、1280px 起六列。`ArchiveGallery.tsx` 和 `CatalogGridSkeleton.tsx` 的空间页创作档案网格使用 `gap-x-5 gap-y-4`，列间距与 Entity 库一致为 20px，行间距保持 16px。卡片无底部信息区，不显示单项添加按钮。卡片已有独立职责，因此列表不再包含连续的各类媒体 JSX。

视频裁剪使用 DialogPanel、InputField、SelectField、ChoiceGroup 等现有组合；Checkbox 使用布尔回调，Slider 使用数组回调。运行时裁剪位置、媒体尺寸和进度保留内联计算。检查资产筛选、预览/Esc、媒体操作和窄屏边界；外部媒体处理与真实上传需另行验收。PreviewModal 使用 shadcn Dialog 的标题／媒体／下载三行布局，媒体与下载按钮分别由独立组件承担，详见本页“媒体预览布局”。


## 导入维护

CanvasArchivePanel 移除未使用的 IconCopy，视频裁剪移除 UiAlertTitle/cn，上传展示、预览及资产页移除多余 cn 或默认 React 导入。媒体布局、预览和上传逻辑保持原正文。 JSX 使用项目 react-jsx 配置；导入的引用分析及验证边界见 [开发与维护](../engineering/development.md#未使用导入维护)。

## 媒体拖拽数据

创作档案的图片与视频卡片已删除拖拽逻辑，不写入浏览器 `DataTransfer`。节点图片及视频帧仍通过 `src/page/canvaspage/dnd/setAideaonImageDragData.ts` 写入浏览器拖拽数据，画布使用同一工具读取。图片类型为 `application/aideaon-image-url`；视频帧附加 `application/aideaon-frame-sample`。工具同时写入图片 URL 的 `text/plain` 回退。该数据仅用于其他画布拖拽入口，不是接口或持久化格式。

| 图片载荷字段 | 类型 | 条件及含义 | 默认与约束 |
| --- | --- | --- | --- |
| `url` | `string` | 必填，图片地址 | 去除首尾空白，不能为空 |
| `label`、`prompt`、`sourceKind`、`sourceNodeId` | `string` | 可选，标题、提示词、来源类型和来源节点 | 去除首尾空白，空值不写入 |
| `sourceIndex` | `number` | 可选，来源序号 | 有限数值取整且不小于 0，无默认值 |
| `shotNo` | `number` | 可选，镜头序号 | 有限数值取整且不小于 1，无默认值 |

视频帧附加载荷为 `{ url, remoteUrl, time }`：`url: string` 为当前帧地址，`remoteUrl: string | null` 为远程地址，`time: number` 为采样秒数，当前写入端使用帧对象的 `url`、`time`，`remoteUrl` 固定为 `null`。画布优先采用非空 `remoteUrl`，否则使用 `url`；HTTP(S) 或同源根路径直接引用，blob/data 帧必须上传成功后才写入托管素材。当前没有图片拖拽的定向测试文件；写入与读回、元数据保留及纯文本回退需在节点图片等仍支持拖拽的入口核对，创作档案两处不参与此流程。

## 删除遗漏复查

复查覆盖当前源码、隐藏及被忽略文件、公共资源、开发脚本、类型再导出、构建配置与生产产物。资产服务已清理随 ZIP 删除失去调用的 `throwApiError` 导入；资产面板同时移除既有未调用的 `handleCopy` 与 `kindIcons`，不提供复制操作或额外图标映射。创作档案自动列表加载改用 `getAssetPage`，没有手动刷新入口。

节点图片上传与任务提交分别调用真实接口。上传失败不按文件名、大小或时间查询列表猜测已上传资产，也不把本地 Blob 地址作为成功结果；临时预览只在上传期间存在，结束后释放。任务返回的图片和视频地址须为 HTTP(S) 或同源根路径，内嵌数据不自动转存；视频不能借用图片、旧 raw 地址或上一次结果的缩略图。

本机被忽略的 `temp/build-check`、`artifacts/code-recovery` 等历史构建、恢复快照和审计存档仍可能包含旧实现；这些不被当前 TypeScript include、Vite 入口或 npm 脚本加载，本次不覆盖或删除历史存档。当前 `src`、`public`、`scripts` 与生产 `dist` 中没有已删除功能的请求地址、专用类型、收集工具或操作选择器。

补充清理后再次通过类型检查和关闭内置 Mock 的 production 构建；对 349 个当前源码、公共资源、脚本及构建文件的专用标识断言通过，已删除模块不存在，文档本地文件链接与 UTF-8 检查通过。本次仅移除死代码和导入，生产 JS/CSS 文件名指纹与上一轮浏览器验收产物一致，未重复执行浏览器回归；历史存档残留与当前运行源码分开记录。

## 资产样式清理

`archiveGallery.less` 删除被两个展示入口覆盖的基础网格列数、80px 媒体高度与标签内边距；保留媒体宽度、裁切与类型徽章内边距；媒体块级显示由全局 preflight 提供。工作区和画布的媒体高度分别由各自 Less 控制，网格列数与间距统一沿用现有 Tailwind 类。

工作区不渲染空卡片操作容器，删除其绝对定位样式；名称右侧内边距从为按钮预留的 38px 调整为 6px。没有样式或脚本引用的表面、标题、筛选、日期类名与关闭按钮外层布局也已移除。

画布浮层清理被 Less 覆盖的内联坐标、宽度、层级、容器高度和列表内边距；相对／固定定位使用 Tailwind，外层溢出裁切保留。列表不再需要 `max-height: none !important` 或内边距的重要级覆盖，保留实际滚动、最小高度和内边距。复查需覆盖图片、视频、文本、空间页 360/600px 窄屏和 Tailwind 网格断点、列表滚动及窄屏浮层边界。

通过逐项禁用声明并完整还原 CSS 规则，在工作区 1440/1024/768/601/600/390/360px 与画布 1440/768/600/390/360px 复核计算样式，继续移除被 Tailwind 覆盖的 Less 网格、间距、文本卡片高度／内边距／正文颜色与行高、徽章坐标／圆角以及画布卡片背景／边框／圆角。原 360px 单列 Less 已被 `grid-cols-2` 覆盖，不再保留无效规则；当时窄屏实际为两列，后续画布已改为三列。文本容器没有定位子元素，移除无用途的相对定位；正文样式全部移除后同步删除其类名。Card、Tailwind 和全局 preflight 继续负责现有默认外观。

此前独立资产页的样式清理曾覆盖多个宽度的网格、媒体比例与浮层边界；独立页面和来源切换现已删除，历史检查不再作为当前入口的验证依据。当前空间页与画布浮层的验证结果见上文；未执行全量单测或真实媒体服务验收。

## 上传协议与资产列表的边界

新申请只发送 `sourceSystem: 'MUSE'`、可选项目／画布／会话上下文，以及文件名、后缀、byte 大小、尺寸和毫秒时长；不发送 prompt/modelKey/taskKind/vendor，不保留旧 FormData 或原始文件业务接口分支。`ownerNodeId` 只属于浏览器句柄，不提交给上传接口。

原始上传字段、`UploadedMedia` 及场景规则见[公共媒体上传](../engineering/media-upload.md)。新 `assetId` 写入节点 `assetId` 或 Entity 的 `asset_id`，不推定它等于旧资产表 ID，也不生成旧 `serverAssetId`。创作档案查询使用上述新资产分页协议；旧创建／更新暂保留原业务协议；不额外登记重复资产来模拟联动。签名方法、结果就绪机制和列表关联待真实服务联调。


## 新分页接入验证

`src/api/assets.test.ts` 核对同域根路径、POST JSON、完整响应保留、两种页面 pathname、Token、取消信号和业务失败；`ArchiveGallery.test.tsx` 覆盖三类大写筛选、原样 offset、空分页、未知类型空态、失败重试、首屏／翻页迟到结果隔离、无名称展示、缩略图与原地址边界，以及三种媒体添加时保留 assetId。测试统一使用 `.test.ts` 或 `.test.tsx` 命名，并遵循仓库现有忽略规则，具体约束见[开发与维护](../engineering/development.md)。

2026-11-13 首次接入实测：上述两项及公共请求测试共 3 个文件、43 项通过。生产构建通过，保留既有大分包提示。生产预览的空间专项（从路由脚本截取到进入画布前的检查）通过首屏、翻页、筛选、动态菜单头、无时区字段、无名称和不可拖拽；`canvas-toolbar-smoke.mjs` 通过非空画布档案、音频筛选与实际添加保存后的原地址／assetId、操作条和 768/390px 布局检查。音频持久化夹具使用本机 HTTP 地址，内嵌测试数据只用于播放展示，不能用它替代可持久化媒体地址。

本轮完整 `canvas-route-loading-smoke.mjs` 尝试在旧项目详情／画布延迟加载夹具处超时，未报告全脚本通过；相关资产断言已迁入新协议，未覆盖业务路径明确返回 503，避免穿透预览代理。默认样式和供应商脚本仅同步夹具并检查语法，没有重新完整运行。类型检查仍只报告未改动的 `useChatConflictRun.test.tsx:21` 中 `ChatApiTarget | AbortSignal` 赋值错误。未执行全量单测或真实后端联调；用户归属、媒体可访问性及上传后入库关联仍需联调。

### 接入复查（2026-11-13）

再次核对两处入口到接口层的完整调用链：空间页 `MySpacePage → ArchiveGallery`，画布 `CanvasApp → CanvasArchivePanel → ArchiveGallery`；首屏和翻页均只调用 `getAssetPage`，没有旧查询回退。其他旧调用仍属于上文已确认的迁移待办，不能将画布其他模块的旧请求误记为创作档案调用。

在 `ArchiveGallery.test.tsx` 增加空间页和画布浮层两项完整请求链路回归：保留真实 `getAssetPage`、Axios JSON 序列化和公共拦截器，只替换底层网络 adapter。依次验证全部首屏、音频筛选、音频续页和返回全部：筛选续页保留 `fileType: ['AUDIO']`，只使用当前分类返回的 `nextOffset`，返回全部时清除筛选与旧游标。每次请求必须为根路径 `POST /asset/v1/page`，正文仅包含实际所需的 `size/fileType/offset`，使用当前 `pathname` 菜单头、Bearer 及 JSON 内容类型；旧路径、时区字段、旧分页字段或多余请求都会使断言失败。现有三类筛选、失败重试、空页与迟到响应隔离测试继续保留。

本轮相关 3 个测试文件共 45 项通过；复跑空间页专项和 `canvas-toolbar-smoke.mjs` 均退出 0，新协议断言、实际媒体交互及页面异常检查通过。生产代码没有调整，浏览器使用此前最终生产产物，未重复构建；新增回归与本说明同步维护。`git diff --check`、UTF-8 和相关文档本地文件链接检查通过。类型检查仍只有上述既有聊天测试错误；本轮不以此宣称全量类型检查通过，也未执行真实后端联调。

### 每页数量调整为 20（2026-11-13）

后续按要求将空间页和画布浮层共用的首屏、分类筛选和后续页请求统一改为 `size: 20`，后端 Schema 的默认 50 不变，前端始终显式覆盖。同步更新请求示例、字段表、现有接口／列表回归及两个浏览器脚本的数量断言。相关 3 个定向测试文件共 45 项通过，两个脚本语法及文档检查通过；本次数量调整未重新执行生产构建或浏览器验收，前文浏览器结果属于调整前记录。

### 时间筛选接入（2026-11-13）

新增自然日计算与时间下拉组件，空间页和画布浮层共用日期查询及布局。新增 `archiveTimeRange.test.ts` 的 9 项日期边界回归，列表回归覆盖两处实际时间菜单选择、媒体与时间组合、跨午夜翻页保留原范围、切换时间后旧翻页作废；接口回归确认日期字符串原样发送，继续使用动态菜单头与新根路径。4 个定向文件共 57 项通过，生产构建通过并保留既有大分包提示。

浏览器日期固定为北京时间 2026-11-13，空间页专项和完整 `canvas-toolbar-smoke.mjs` 均退出 0，验证四种时间条件、媒体组合、空态、动态菜单头、媒体添加保存及关闭下拉不关闭画布浮层。空间页 1440/390px、画布 768/390px 时间控件边界检查通过，截图已目视复核：空间页宽屏右对齐，空间不足时两处均换行且控件不溢出；截图分别位于 `artifacts/archive-time/space-<width>.png` 和 `artifacts/canvas-action-bar/archive-<width>.png`。脚本语法、`git diff --check`、UTF-8 和文档本地文件链接检查通过。类型检查仍只有既有聊天测试的 `ChatApiTarget | AbortSignal` 错误，未执行全量单测、完整路由脚本或真实服务联调。

### 此前 SelectField 尝试（已替换）

此前曾改为 `SelectField`，现已按最新界面要求替换为主体卡片同款 `DropdownMenu`。专为时间筛选加入通用表单封装的临时 `aria-label` 扩展也已撤回；可访问名称直接设置在菜单按钮上，通用表单组件保持原有职责。时间范围、每页 20 条、分页快照和接口传参保持原定义。

本次 4 个定向测试文件共 57 项通过，生产构建通过并保留既有大分包提示。空间页专项及完整画布操作条浏览器脚本均退出 0，验证四个选项、日期请求、Escape 关闭边界、媒体添加及宽／窄屏布局，截图已复核。类型检查仍只有既有聊天测试错误；未执行全量测试或真实后端联调。相关源码中文说明、UTF-8 和文档链接已核对。

### 时间筛选改用卡片同款菜单（2026-11-13）

当前时间入口采用与主体卡片编辑／重命名操作相同的 DropdownMenu，保留受控单选、按钮显示当前值、选中勾选、点击关闭与 Escape 焦点恢复。Base UI 单选菜单项默认不关闭，因此业务组件显式传入 `closeOnClick`。列表测试和两个浏览器脚本按按钮／`menuitemradio` 语义操作真实组件，日期、筛选组合、分页与接口协议保持原样。此前 Select／SelectField 的记录仅作历史参考。

本轮 4 个定向测试文件共 57 项通过；生产构建通过，保留既有大分包提示。空间页专项与完整画布操作条脚本均退出 0，覆盖四个菜单选项、选中勾选、选择后关闭、Escape 保留画布浮层、日期／媒体组合、媒体添加及宽窄屏边界。展开状态截图已复核：空间页截图为 `artifacts/archive-time/space-menu-<width>.png`，菜单局部图为 `menu-<width>.png`；画布为 `artifacts/canvas-action-bar/archive-menu-<width>.png`。脚本语法、UTF-8、文档链接和 `git diff --check` 通过。类型检查仍仅报告既有聊天测试错误；未执行全量测试、完整路由脚本或真实后端联调。

### 时间菜单与按钮等宽（2026-11-13）

移除时间菜单的 `w-max min-w-0` 内容宽度覆盖，复用公共 DropdownMenuContent 默认的锚点宽度，空间页与画布浮层均与 144px 触发按钮等宽。日期、选中态与分页行为保持原样。两个浏览器脚本在入场缩放动画结束后测量按钮与菜单，避免将动画中的临时宽度误判为最终布局；实际宽度差小于 1px。

本次生产构建、空间页 1440/390px 专项和画布 768/390px 浏览器检查均通过，展开菜单截图已复核；脚本语法、UTF-8、文档链接及 `git diff --check` 通过。本次仅调整样式与对应浏览器断言，未重跑单元测试、类型检查或真实后端联调。

### 空间页竖版网格与每页 18 条（2026-11-13）

空间页创作档案改为 3:4 竖版媒体区，宽屏六列，随视口断点缩为四／三／两列；图片和视频继续居中裁切，保留日期、类型角标及现有等宽时间菜单。当时画布浮层为紧凑的两列和 16:9 媒体区，现行画幅见上文卡片共用样式。首屏、媒体／时间筛选与后续页共用 `size: 18`，后端默认 50 不变；Entity 列表仍使用自身的 `size: 20`，本次不改动其卡片。

两个浏览器脚本同步断言创作档案每次请求的 `size: 18`；空间夹具分页加载到六张图片，分别检查 1440／1024／768／390／320px 的六／四／三／两／两列、3:4 媒体比例及无网格横向溢出；当时画布在 768／390px 检查为两列、16:9。继续保留类型／日期组合、游标、动态请求头与菜单等宽检查。

本次 4 个定向测试文件共 57 项通过，production 构建通过并保留既有大分包提示。独占预览的空间专项及完整 `canvas-toolbar-smoke.mjs` 均退出 0，上述响应式布局、媒体比例、请求数量和页面异常检查通过；截图在 `artifacts/archive-time/space-grid-<width>.png`，用于查看窄屏导航下方的完整创作档案区域，菜单截图继续保留原路径。未重跑类型检查、全量测试或完整路由脚本；未进行真实后端联调，既有聊天测试类型错误与路由脚本旧项目夹具限制仍见前文。

### 登记素材标记（2026-11-13）

共用卡片根据响应中的 `isAssetRegistered === true` 显示主色盾牌标记，字段含义及位置见上文字段表和卡片样式说明。现有列表定向测试 19 项通过，production 构建通过并保留既有大分包提示；在两个现有浏览器脚本基础上生成临时隔离夹具，验证 true／false／缺失、实际主色和当时的右下角位置；当前标记位于媒体左下角。空间页覆盖 1440／1024／768／390／320px，画布覆盖 768／390px，日期与标记、添加按钮与标记均不重叠；截图位于 `artifacts/registered-assets/`。未执行类型检查、全量测试或真实后端联调。

上传结果的媒体展示取 data.items[] 顶层 http_url／thumbnail_http_url／url；画布和会话入口另读取 resultData.nodes。画布直接导入 true，其余托管 false；公共组件可配置 isCanva。详见[顶层上传协议](../engineering/media-upload.md#upload_result-顶层媒体响应)。

### 创建时间排序验证（2026-11-14）

本次 `npm run typecheck`、`npm run build` 及 `node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx` 均退出 0，定向用例共 4 项。测试分别挂载 page／canvas 模式，覆盖 StrictMode 默认 desc 单次查询、媒体与日期组合、切换排序重置列表和游标、续页保留完整条件、同项重选不请求、迟到首屏与续页作废，以及空间页显示 createdAt。单测以原生受控选择器替代菜单，只验证列表生命周期；真实菜单由浏览器检查覆盖。当前仓库缺少历史记录中的 assets.test.ts 和 archiveTimeRange.test.ts；本次补充的 ArchiveGallery.test.tsx 按现有 `.gitignore` 规则被忽略，未强制暂存。

在本机独占 production 预览上，完整 `canvas-toolbar-smoke.mjs` 通过，覆盖排序键盘选择、选中态、关闭后焦点、Escape 保留浮层、媒体条件保持、重新打开恢复 desc、媒体添加以及 768／390px 控件边界。完整 `canvas-route-loading-smoke.mjs` 在进入档案检查前因 Skill库未覆盖接口返回 503、标题等待超时而退出 1；随后从同一脚本抽取空间页档案段及原隔离夹具执行，排序、asc 游标续页、同项不重复查询、键盘选择、createdAt 日期，以及 1440／1024／768／390／320px 网格和控件边界均通过，临时执行文件已清理。目视复核空间页 320px 与画布 390px 截图，控件可换行且不溢出。

以上均使用隔离接口；未执行全量单测或真实后端联调，不验证 Mongo 主键排序及真实游标稳定性。production 构建仍有既有大分包提示。

## 素材信息卡片验证（历史）

以下为移除底部文案前的验证记录，当前断言与验证范围见[卡片纯媒体展示验证](#卡片纯媒体展示验证)。

`ArchiveGallery.test.tsx` 在 page／canvas 两种模式覆盖展示 metaData.fileName、page 展示直接返回的 duration／fileSize／createdAt，以及 canvas 隐藏这些字段；名称缺失／空白／类型非法时显示 --、长名称 title、忽略 durationMs、小数秒进位、累计分钟、零秒与零字节，以及缺失或非法值显示 -- 占位、图片无时长时隐藏该项而音频／视频保留时长占位，且两种模式均不显示单项添加按钮。保留既有选择、批量删除、排序和迟到响应检查。此测试不验证真实接口或浏览器样式。

本次 `npm run typecheck` 退出 0；`node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveGallery.test.tsx` 共 8 项通过。该测试文件当前仍被仓库忽略规则匹配，修改保留在本地，未执行暂存。Edge 开发服务隔离检查通过空间页 1440／390／320px 与单独挂载的 canvas 模式 180px 宽卡片，确认素材信息、长名称截断、无横向溢出及无页面异常，并目视复核窄屏截图；未验证完整画布浮层或真实后端，本次未运行生产构建。

原素材大小与时长展示逻辑现已随底部信息区移除，`ArchiveMediaCard.tsx` 不再依赖 `formatFileSize`；接口字段与下载命名规则保持原定义。

## 筛选按钮尺寸

空间页的两个筛选器通过 `mode="page"` 使用 `spaceArchive.less` 的局部外观：按钮 92×36px、10px 圆角、白底细描边和 12px 箭头；右对齐菜单为 160px 宽、6px 内边距、10px 圆角和轻阴影，条目最小高 33px。选中条目显示紫色文字并隐藏勾选图标，悬停与键盘聚焦使用浅灰底，保留 `menuitemradio`／`aria-checked` 单选语义。`mode` 为可选的 `'page' | 'canvas'`，默认 `'canvas'`；画布继续沿用原样式。组件保留原单选状态和回调，未新增拆分职责。浏览器用例 `scripts/entity-cards.browser.test.ts` 覆盖按钮与菜单宽度、选中文字、悬停底色、时间选择和 Escape 焦点恢复，使用隔离接口，不代表后端联调。

`ArchiveSortFilter.tsx` 与 `ArchiveTimeFilter.tsx` 的触发按钮统一使用现有 Button 的 `size="lg"`（36px），与类型 `ChoiceGroup` 的 28px 按钮加上下各 4px 内边距后的整体高度一致。空间页与画布浮层共用这两个组件；空间页排序与时间按钮使用 92px 宽的白底细边框样式，筛选栏保留换行规则。画布浮层由 `ArchiveGallery.tsx` 将类型筛选独占第一行，第二行以两列等宽网格排列排序（左）与时间（右），列间距 12px，按钮填满各自列宽；不新增组件或复制筛选状态。画布菜单后续已改为与空间页相同的 160px 固定宽度及选项样式，见本页“画布与空间共用排序、时间筛选样式”；两列按钮布局保持不变。

本次 Edge 开发服务隔离检查在 1440px／390px 下实测左侧分类组、右侧排序和时间按钮均为 36px，无页面横向溢出，两个菜单选择通过；`git diff --check` 通过。本次仅调整既有尺寸属性，未重跑类型检查、单测或生产构建，未验证真实后端。

2026-11-16 画布筛选两行布局验证：独占 Vite development 与隔离 Edge 加载实际 Studio 页面，在 1440／768／518／390／320px 下检查类型筛选位于首行，排序与时间在第二行等宽排列且不超出视口，两个菜单均与按钮等宽、Escape 后焦点返回；媒体、排序和日期切换请求正确，无页面异常或未覆盖业务请求。截图位于本地忽略产物 `artifacts/canvas-action-bar/archive-layout-<width>.png`，518px 截图已查看。`ArchiveGallery.test.tsx` 共 8 项通过，`git diff --check` 通过；未运行生产构建、类型检查或真实后端联调。本次只调整现有筛选栏布局，保留组件和状态划分。

按钮及菜单等宽调整后，Edge 隔离检查在 1440／390／320px 下确认两个按钮均为 144×36px，各自下拉菜单宽度均为 144px，选择交互正常且无横向溢出；`git diff --check` 通过。本次仅修改局部尺寸类，未重跑类型检查、单测或生产构建，未验证真实后端。

取消元数据读取后，本次 `npm run typecheck`、8 项 `ArchiveGallery.test.tsx` 定向测试及 `git diff --check` 均通过；测试覆盖直接字段展示、元数据不参与回退、缺失值不占位与独立添加按钮。未重新执行浏览器检查或生产构建，测试文件仍受现有忽略规则匹配。

缺失值占位调整后，本次类型检查、8 项卡片定向测试通过；时长、大小与生成时间均以 `--` 表示缺失或非法值，零秒和零字节仍展示实际值，不读取 metaData。本次未重跑浏览器检查或生产构建。

名称展示恢复后，本次类型检查、8 项卡片定向测试通过；覆盖两种模式的接口名称、长名称截断与 title、名称缺失／空白／类型非法时的 `--` 占位，时长仍不使用 durationMs 回退。本次未重跑浏览器检查或生产构建。

图片时长展示调整后，本次类型检查与 8 项卡片定向测试通过；两种模式均检查图片缺失或非法时长不占位，音频／视频仍保留 `时长 --`，其他字段占位和画布添加不变。本次未重跑浏览器检查或生产构建。

## 画布勾选与共用操作条（2026-11-17）

卡片单项添加已移除；两种 mode 共用现有选择集合、选择按钮、操作条与批量隐藏确认。画布模式通过浮层提供的回调执行批量转换，空间页“新建画布添加”仍禁用。列表仍不足 200 行，操作条没有独立状态或业务实现差异，继续保留一份短 JSX，避免额外包装组件。原有两列横版与空间页竖版网格保持各自布局。

当前定向测试覆盖两种模式的勾选、筛选清空、翻页保留、无 ID 不可选、禁用添加、删除成功刷新及失败保留，以及素材信息和排序异步隔离。浏览器脚本 canvas-toolbar-smoke.mjs 覆盖画布删除确认的 Escape、添加禁用、节点数量不变及窄屏操作条不遮挡滚动列表；canvas-route-loading-smoke.mjs 的旧单项添加断言同步改为勾选和禁用检查。历史章节中的媒体添加验证属于当时行为，不代表本次仍支持添加。本次 `npm run typecheck` 退出 0，14 项 `ArchiveGallery.test.tsx` 定向测试通过，`npm run build` 退出 0，保留既有大分包提示。定向测试首次被沙箱 esbuild 子进程权限阻止，放宽执行权限后通过；测试文件仍受仓库忽略规则匹配，未强制暂存。完整 `canvas-toolbar-smoke.mjs` 在独占 production 预览与隔离 Edge 中通过，覆盖删除 Escape 保留档案浮层、批量隐藏请求 `assetIdList`、添加禁用、节点数量不变及 768／390px 操作条边界，已查看 390px 截图。旧脚本排序菜单的退场动画曾导致多元素定位，限定排序菜单后通过。未执行全量单测或真实后端联调。

完整 `canvas-route-loading-smoke.mjs` 本次退出 1：到达 `/skills` 时隔离夹具返回 503，等待“Skill库”标题 15 秒超时，未执行后续画布段，与此前排序验证记录中的阻塞相同；不将该脚本记为通过。两个修改后脚本的 `node --check` 与 `git diff --check` 均退出 0，三份同步文档的 UTF-8 与本地文件链接已检查。

### 悬浮定位与分页避让补充（2026-11-17）

画布操作条改为相对 ArchiveGallery 的绝对定位，外层透明并使用 pointer-events-none，只有操作条本体接收点击，不再占用固定白色底栏。选中时列表增加 pb-16（64px）可滚动底部留白，视口不超过 360px 时使用 pb-24（96px）适配换行，取消全部选择后恢复 pb-4；操作条保留共用样式，添加仍禁用。组件继续共用原有短操作条 JSX，本次仅调整定位与留白，无需拆分。

本次 `npm run build`、`node --check scripts/canvas-toolbar-smoke.mjs` 和 `git diff --check` 退出 0；构建保留既有大分包提示。独占 production 预览的完整 `canvas-toolbar-smoke.mjs` 通过，768／390px 使用超过可视区的长列表，滚动到底后实测加载更多按钮与末页提示均位于操作条上方，点击加载更多发送原游标且保留勾选，同时确认外层背景透明；390px 截图已目视复核。未重跑类型检查、单测、完整路由脚本或真实后端联调，本次仅修改现有布局类及浏览器验收夹具。

### 缩小悬浮条底部留白（2026-11-17）

常规留白从 112px 缩小到 64px，仅视口不超过 360px 时保留 96px 适配操作条换行；操作条继续悬浮、透明定位，不占底栏。复用既有组件和 JSX，仅修改布局类并维护附近中文注释，没有新增组件或状态。

本次生产构建通过，保留既有大分包提示；完整 `canvas-toolbar-smoke.mjs` 在 768／390／320px 长列表中通过，验证加载更多完整位于操作条上方并可点击、翻页保留选择及末页提示避让。脚本语法和 `git diff --check` 通过。仅布局与验证宽度调整，未重跑类型检查、单测或真实后端联调。

### 画布档案添加入口待确认（2026-11-17）

画布创作档案沿用现有勾选与悬浮条位置；“添加到画布”将所选真实资产 ID 送入转换接口，校验后一次插入节点，失败保留选择。空间页“新建画布添加”仍禁用。`ArchiveGallery.tsx` 负责查询、勾选、批量隐藏与添加触发，`CanvasArchivePanel.tsx` 将画布转换回调接入。筛选清空选择、翻页保留选择和批量隐藏确认维持原行为。

本次 `npm run typecheck`、生产构建和 24 项定向 Vitest 测试通过；`scripts/canvas-toolbar-smoke.mjs` 在隔离生产预览中验证添加按钮禁用、勾选不增加节点、删除和 768／390／320px 滚动分页。脚本语法与 `git diff --check` 通过；真实后端未联调。


## 2026-11-21 档案加入会话

`CanvasArchivePanel` 点击加入会话后先按所选真实 assetId 批量 convert，校验节点后再写会话素材。已有画布引用不重复转换；返回前切换画布／会话或进入运行锁则放弃本次写入。`ArchiveGallery.onAddToChat` 现在允许返回 Promise<boolean>：仅 true 清理已提交选择，失败或 false 保留选择，等待期间禁用重复提交。此 Promise 为浏览器组件回调，不是后端响应格式。节点暂存与受理落图边界见[素材流转](canvas-resource-flow.md#上传结果与会话恢复)。

异步转换还按浮层生命周期隔离：关闭或卸载立即作废本次加入，重新打开不能接收上次转换的迟到回执。


## 2026-11-21 档案会话发送

创作档案加入会话仍由 CanvasArchivePanel 调用 convertChatResources，保留完整 convert.data.nodes[]，发送时不再次转换。useChatSend 将每个待落图档案的完整原节点直接放进 museAssets[]；museRefs/range、审核和受理后的完整节点快照落图不变。已有普通画布节点仅引用的行为不变。字段边界与验证见[聊天说明](chat.md#2026-11-21-创作档案完整节点发送)。

## 卡片纯媒体展示验证

`ArchiveGallery.test.tsx` 调整原详情展示断言，覆盖 page／canvas 三种媒体不显示底部文案、审核标记按登记状态显示及点击不改变勾选；下载命名、菜单、删除与列表分页沿用已有交互用例。本次只涉及素材列表展示，不涉及画布节点结构或接口字段变更。

本次 `npm run typecheck`、20 项 `ArchiveGallery.test.tsx` 和 `git diff --check` 通过。浏览器隔离挂载真实卡片及空间／画布样式，检查三类媒体占位的卡片高度等于媒体高度、两个角落控件均距边缘 4px、标记与菜单点击不勾选、菜单 Portal 可见且可点击，并目视复核。此检查不覆盖完整页面、真实资源下载或后端联调；未运行生产构建。测试文件仍受仓库忽略规则管理。

## 音频卡片播放器

音波统一引用 `public/sound-wave.svg`，通过 `import.meta.env.BASE_URL` 兼容部署前缀，按原比例完整显示。空间页与画布浮层共用 `ArchiveAudioPlayer.tsx`：媒体区域使用 `bg-white` 白色背景，静态音波始终显示文件中的 `#6366F1` 紫色，不再随播放状态应用 `grayscale`；默认、播放、暂停、结束、等待及错误状态均保持紫色音波。不绘制进度竖线；旧音波高度数组、进度计算和内联 SVG 已删除。播放时间、暂停与续播行为不变，本次复用现有播放器组件，无需拆分。

白底紫色音波调整验证（2026-12-05）：执行 `node node_modules/vitest/vitest.mjs run src/page/components/assets/ArchiveAudioPlayer.test.tsx src/page/components/assets/ArchiveGallery.test.tsx`，2 个文件共 26 项通过；同步更新既有音波灰度断言，测试文件仍受仓库忽略规则管理。`git diff --check` 通过；未进行浏览器视觉复核或生产构建。本次仅修改档案播放器展示，不涉及画布节点结构或接口数据。

静态音波替换验证：`ArchiveAudioPlayer.test.tsx` 5 项通过，覆盖两种入口的图片引用、播放中保持静态图片、无内联进度 SVG，以及原有播放暂停、错误和卸载行为。未进行浏览器视觉复核或生产构建；下方音波着色记录为替换前的历史验证。

空间页音频卡片的内部布局使用两行网格：上方音波占用剩余空间并居中，音波绘图区高度随卡片伸缩、最高 88px；下方固定显示已播放时间、播放／暂停按钮和总时长。内容底部保留 32px，避开审核与菜单按钮；窄卡自动压缩音波区，卡片画幅和外部网格不变。样式由 `archiveGallery.less` 的 `.space-archive` 规则限定，画布浮层保持原有布局。

空间页与画布浮层共用 `ArchiveAudioPlayer.tsx`。外层继续使用既有媒体类及网格：空间页与画布浮层均为 3:4，画布三列布局见本页顶部说明；音频内容在画幅内绝对定位，窄卡缩小音波高度及按钮，不撑大卡片。音波居中，下方依次显示已播放时长、无背景的播放／暂停图标按钮、总时长；按钮使用 ghost 变体，沿用 `#6366F1` 原色及 `grayscale` 滤镜：默认和暂停为灰色，仅播放中恢复紫色，悬停不单独变色；默认及悬停均保持透明背景，无投影，保留原点击区域、键盘焦点和加载状态。定向测试覆盖按钮灰度状态切换及音波始终不应用灰度。保留左上类型、右上勾选、左下审核及右下菜单，不恢复底部文案区。播放按钮阻止点击冒泡，其余非控件区域仍可勾选。

音波为静态 SVG 示意图；不是音频振幅采样，不为生成波形额外请求或解码整段文件，不提供拖动跳转。播放地址仅使用 mediaDetail.publicUrl；audio 的 preload 为 metadata。总时长优先取原生媒体 duration，未取得有限非负值时读取接口 mediaDetail.duration（秒）；均未知时显示 --:--，不以 metaData.durationMs 或缩略图回退。时间按累计分钟和秒向下取整，已播放时间来自原生 timeupdate；这些只属于浏览器播放状态，不回写资产或画布节点。

播放／暂停图标跟随原生 play、pause、ended 事件；播放请求期间按钮显示加载态并禁止重复提交，播放拒绝后恢复按钮并提示错误。缺少地址或媒体加载错误时禁用，加载错误的按钮具有可访问名称及悬停提示。按地址重挂载播放器，切换素材、关闭浮层或离开页面时暂停旧音频；旧播放 Promise 的失败不会影响新实例。按钮支持原生键盘操作，时间提供可访问名称且不逐秒发送 live 播报。播放状态留在独立播放器组件，不新增全局状态。

`ArchiveAudioPlayer.test.tsx` 覆盖两种模式的播放／暂停、元数据时长、静态音波引用及播放结束重播、缺失地址和媒体错误、播放拒绝与重复提交、资源切换后的旧 Promise 隔离；`ArchiveGallery.test.tsx` 保留原菜单、下载和勾选回归，音频时间作为媒体内部控件展示。新增测试按现有 *.test.tsx 命名，仍受仓库忽略规则管理。

本次 `npm run typecheck`、2 个文件共 25 项定向测试以及 `git diff --check` 通过。浏览器以本机 WAV 和真实组件／样式验证播放、时长推进、音波着色、空格键暂停、焦点保留、播放不勾选及卸载后全部暂停；190px／126px 卡宽下空间页高度分别为 253.325px／168px、画布分别为 152px／100.8px，与既有比例一致，播放器未撑高卡片。320px 视口无横向溢出，深色系统偏好下仍为项目浅色。已目视复核两种状态；未运行生产构建、完整页面端到端或真实后端音频验证。

## 批量加入会话的顺序

`ArchiveGallery` 的“加入会话”从 `selectedIds` 的插入顺序读取选中项，再映射到当前素材对象，不再按网格显示顺序筛选；取消后重选会排到该批末尾。`convertChatResources` 在请求前预留加入序号，按真实 `assetId` 匹配并重排回执，转换完成后由会话区与 Entity、上传及画布引用统一混排和校验模型。列表自身的日期排序、筛选和画布添加行为保持原状。字段与发送边界见[会话统一接收](chat.md#会话接收处统一混排与模式校验)。

本次仅调整既有加入回调的选中项顺序；检查了 `ArchiveGallery` 的连续 JSX，未新增独立界面职责，保留现有列表与操作条边界，未额外拆分组件。

顺序回归：`ArchiveGallery.test.tsx` 21 项通过，其中新增用例以 c → a → b 勾选、取消 a 后重选，断言加入会话提交 c → b → a，并在成功后清空选择。整体验证见[混排与统一接收验证](chat.md#混排与统一接收验证2026-11-25)。
