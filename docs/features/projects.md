# 项目管理与项目画布

[ProjectCard](../../src/page/projectpage/components/ProjectCard.tsx) 在网格和列表中共用 `.tc-pm__project-link` 与 `.tc-pm__details`。清理未被样式或脚本读取的标题、副标题类后，整卡链接范围、键盘焦点、名称截断和更新时间的响应式布局仍由原有规则控制。

## 项目目录加载骨架屏（2026-12-18）

无限画布首屏或搜索请求失败时，`ProjectManagerPage.tsx` 结束加载并在控制台记录错误，页面不展示列表错误面板。卡片视图保留可点击的“新建项目”卡片，列表视图沿用原有列标题。创建项目失败的提示与续页失败时的重试入口保留。Image 和 Reel 页签仍各自处理加载状态。

[ProjectManagerPage](../../src/page/projectpage/ProjectManagerPage.tsx) 分别保存三个页签的搜索词，交给 [ProjectDirectoryToolbar](../../src/page/projectpage/components/ProjectDirectoryToolbar.tsx) 展示。项目改名使用受控的 [ProjectRenameDialog](../../src/page/projectpage/components/ProjectRenameDialog.tsx)，回车和确认按钮使用相同的提交逻辑。项目、画布入口和面板共用 [projectError](../../src/lib/projects/projectError.ts) 提取非空错误消息。

[useProjectDirectory](../../src/page/projectpage/useProjectDirectory.ts) 管理搜索定时器、请求取消、迟到响应隔离及续页。项目读取 `nextCursor`，会话仅在 `has_more` 为真时读取 `next_cursor`。续页按项目 `id` 或会话 `session_id` 过滤已展示的条目，保留服务端顺序和游标未推进时的重试入口。项目写操作后用回查结果替换首屏，会话写操作继续重查当前关键词。

“全部项目”的无限画布、Image 和 Reel 三个页签，在首次加载、关键词搜索等待及加载更多时，共用 `components/ProjectLoadingSkeleton.tsx` 替代原加载图标与文字。[ProjectDirectory](../../src/page/projectpage/components/ProjectDirectory.tsx) 按 `loading/loadingMore` 统一挂载列头、网格、骨架及分页入口；请求参数、800ms 搜索防抖、取消／版本隔离、游标、重命名、删除及跳转行为不变。服务端没有封面的已加载项目仍显示原缺省图标，不持续显示骨架，也不修改图片资源加载逻辑。

网格首屏保留第一张新建卡并显示 5 张骨架，宽屏共两行；占位为 16:9 封面、80px 信息区、14px 圆角与名称／标签／日期灰条，复用原网格容器的三／两／一列断点及 18px 间距。列表显示 6 行骨架，保留列表列标题，44px 封面、最小 72px 行高；窄屏日期占位随原布局移到名称下方，新建卡继续按原规则隐藏。切换视图无需重新查询，等待展示随视图同步。

追加加载在已有项目之后显示 3 张卡片或 3 行骨架，原有卡片保持可用；等待期间隐藏分页按钮，完成或失败后恢复原分页／重试提示。骨架是无交互装饰，`role="status"` 播报加载，卡片本身 `aria-hidden`；使用 `motion-safe` 脉冲动画，减少动态效果时静止。存量页面达到拆分检查阈值，新增的完整占位职责已抽为专用组件，未迁移其他业务状态或回调。

验证：类型检查、差异空白检查通过。隔离 Edge 挂载真实 `ProjectManagerPage` 并暂缓模拟列表响应，核对三个页签的首屏、搜索和分页骨架、完成后的替换、已有项目保留、空结果、新建入口及网格／列表切换；1400／768／390px 下网格为三／两／一列，窄屏无横向溢出，减少动态效果生效。截图为 `artifacts/project-skeleton/grid-wide.png`、`list-wide.png`、`grid-mobile.png`、`list-mobile.png`。本轮仅改变加载展示，未运行完整构建、业务单测或真实服务联调，也未调用创建、删除等真实写接口。

## 无限画布标签文案（2026-12-16）

“全部项目”中 `ProjectManagerPage.tsx` 的画布页签显示“无限画布”，`components/ProjectCard.tsx` 的网格标签显示“∞ 无限画布”，均移除原来的 `Design` 前缀。页签值仍为 `canvas`，卡片图标、样式、内容、搜索、切换与跳转逻辑保持不变。本次仅调整两处静态文案，无新增界面职责或状态，保留现有页面与卡片组件边界，既有职责注释仍适用。

验证：检查两处 JSX 与全项目文案搜索，确认不再存在 `Design 无限画布`；`git diff --check` 通过。纯文案修改未另跑类型检查、浏览器或业务测试。

## API 调用链收敛（2026-12-03）

删除已无业务调用的 `projects.ts/fetchProjectFlows` 及专用导入；项目目录继续由 `getAcProjectDetail` 读取，当前画布快照仍使用已有单画布请求。`ensureProjectChatSession` 在校验绑定目录并找到画布后，直接返回该画布第一个会话（服务端按 Mongo `_id` 倒序）；不再调用重复校验、重复查找的 `resolveCanvasChatSession`，后者已删除。

项目／画布／会话身份、重复身份和绑定回执校验保持；空目录申请、并发复用、失败后复用会话和操作 ID、退出登录清理均保持原逻辑。验证覆盖默认／指定画布的已有会话、未知画布和重复身份拒绝，测试结果与存量失败见 [API 清理验证](../engineering/requests.md#验证范围)。

## 无调用的项目适配清理（2026-12-02）

`projectService.ts` 删除无调用的 `listProjectFlows` 及专用导入，保留创建项目、完整项目分页与卡片包保存；底层接口 `fetchProjectFlows` 在当时保留，现已于 2026-12-03 删除；共用图适配器仍保留。`routes.ts` 只保留实际使用的路径常量与 `buildStudioUrl`，移除无人使用的项目详情／目录 URL 构造函数，不改路由装配或导航参数。

离开页面仍由 `confirmLeaveForProjectChange` 直接读取上传计数并检查未保存修改；仅删除重复且无调用的 `hasPendingUploads` 包装。验证见[第二轮函数级清理](../engineering/development.md#第二轮函数级冗余清理2026-12-02)。

## 项目加载冗余分支清理（2026-12-02）

删除无写入方的 `skipProjectFlowLoad.ts`：原 `pendingProjectId` 始终为 null，消费函数始终返回 false，`CanvasApp` 中对应跳过加载的分支不可达。页面继续使用 `loadedProjectEntry` 与当前画布 ID 避免重复读取；原 Effect 依赖、请求序号、加载和保存时序保持不变。`projectCanvasEntry.ts` 移除无调用的 `isCurrentFlowScopedToProjectTarget`、专用归属计算及类型，保留当前项目选择和归属类型归一化。

项目定位、画布加载与会话补齐现在由 [useCanvasProjectSession](../../src/page/canvaspage/useCanvasProjectSession.ts) 协调。验证及节点模板核对限制见[函数级冗余清理](../engineering/development.md#函数级冗余清理2026-12-02)。

## 项目列表声明清理（2026-11-27）

`ProjectPanel` 按项目 ID 渲染 [ProjectPanelItem](../../src/page/projectpage/components/ProjectPanelItem.tsx)，统一控制打开的删除确认浮层。选择与克隆成功后共用项目身份和版本切换，原有上传与聊天离开检查仍由各入口按原顺序执行。账号管理见 [Dreamina](dreamina.md)。验证范围见[安全清理验证](../engineering/development.md#安全清理未使用声明2026-11-27)。

项目浮动面板使用 30 层，面板内菜单与账号弹窗遵循统一 Portal 层级。统一规则与验证入口见[浮层层级](../less-styles.md#浮层层级与堆叠边界)。

项目名称和项目网格已移除教程定位属性。画布顶部名称可点击编辑；网格仍使用 tc-pm__grid。当前画布工具栏不显示自动保存状态文案。

“全部项目”的页面根容器在工作区主内容区内居中，最大宽度为 1200px，与我的空间和用量统计一致；视口较窄时占满主内容区可用宽度。无限画布、Reel 和 Image 三个页签及其工具行、卡片或列表共用这一宽度，工作区原有的侧栏和主内容区内边距继续生效。此次仅调整根容器宽度，已检查组件拆分机会，未新增独立界面职责，保留既有组件边界。

## 项目目录参考图样式

项目重命名弹窗继续在 `ProjectManagerPage.tsx` 使用共用 DialogPanel 与 InputField：桌面宽 400px、窄屏两侧至少留 16px，10px 圆角、22px 内边距、加深蒙版及投影。标题为加粗的“重命名项目”，隐藏右上角关闭图标；输入框高 40px，使用紫色聚焦边框并提供“项目名称”无障碍名称。底部浅灰“取消”和紫色“确认”按钮高 36px、靠右排列；取消、Escape、外部点击关闭及 Enter 提交、加载和空值禁用规则保持原实现。此区域仍为页面管理的短表单，仅调整展示，不新增状态或拆分组件。

`ProjectManagerPage.tsx` 通过 [DeleteConfirmDialog](../../src/page/components/DeleteConfirmDialog.tsx) 的紧凑布局展示项目删除确认框，保持“删除项目”“确定删除「项目名称」吗？”及“取消／删除”文案。弹窗桌面宽 400px，窄屏两侧至少留 16px，使用 10px 圆角、22px 内边距和投影；标题加粗，说明左对齐并支持长名称换行。底部无分隔线与灰色底板，浅灰取消按钮及红底白字删除按钮均为 36px 高，靠右排列。保留取消按钮初始焦点、请求期间禁用与原删除回调，不涉及项目或画布协议。`AgentConversationPanel.tsx` 删除会话使用同一组件的默认布局，也将初始焦点放在取消按钮上。两个入口各自持有待删对象、请求和刷新逻辑。

样式入口为 `src/page/projectpage/projectManager.less`：项目主内容背景为浅灰白，页签使用紫色文字及下划线；桌面目录三列、18px 间距，按容器宽度在 740px 以下变两列、480px 以下变一列。卡片为 14px 圆角、16:9 封面和最小 80px 信息区，悬停抬升并加深阴影。真实封面仍读取原有字段；网格无封面时沿用原有浅灰背景和图片图标，列表缺省图标按下文产品类型展示，不生成封面或添加渐变、圆形装饰。网格信息区添加产品标签，日期格式保持原逻辑。减少动态效果偏好下关闭位移及过渡。

三类目录的列表行在悬停前后均保持透明背景，不添加悬停底色、位移或阴影；网格卡片与菜单项的悬停效果保留。本轮 Less 编译及 `git diff --check` 通过；Edge 隔离 DOM 使用当前编译样式和通用工具类，检查三类列表行悬停前后透明背景、无位移、尺寸稳定均通过。未重跑生产构建或整页业务回归。列表使用浅色底线、44px 图标区及对齐的时间和操作列，新增共用展示组件 `components/ProjectListHeader.tsx` 提供列标题。窄屏时间移到名称下方。三类目录仅在网格显示“新建项目”和辅助文案；列表视图通过页面样式 `display: none` 隐藏新建入口，不占据行高，也不进入键盘 Tab 顺序，切回网格恢复。菜单使用独立 `tc-pm__menu` 类兼容 Portal，只调整圆角、间距和阴影。菜单项采用 6px 圆角、8px × 10px 内边距，鼠标悬停与 Base UI 键盘高亮统一使用浅灰紫色 `#f4f3f9` 背景，删除项文字及图标保留红色；禁用项不新增高亮。菜单样式调整不改变封面取值；Image/Reel 默认封面的后续接入见下节。

本次只改展示结构、文字及样式；状态、请求、搜索防抖、分页、跳转、重命名、删除确认和节点协议未改。已检查大型页面的拆分边界：列标题抽为共用展示组件，现有 `ProjectCard`、`ProjectCreateCard`、`ConversationCard` 保留各自职责，未移动数据和事件生命周期。用户已有的其他设计文档未修改。

### 菜单 hover 跟进验证（2026-11-26）

本轮仅修改项目页 Less 和本文档。`npm run build`、`git diff --check` 通过；Edge 隔离页面验证鼠标与键盘高亮背景、6px 圆角、删除文字红色、Escape 关闭，以及封面没有渐变背景与伪元素装饰，截图已查看。复用项目脚本夹具并在内存中替换为定向断言，未修改测试文件；未重复类型检查或真实接口联调。封面取值代码未修改。

### 本次样式验证（2026-11-26）

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；构建保留既有大分包提示，首次沙箱构建被 `spawn EPERM` 阻止，授权运行后通过。
- 使用两个现有浏览器脚本的内存适配版本：`project-agent-tabs-smoke.mjs` 将旧等高、25px 图标断言换成 42px 输入、垂直居中和 16px 图标，验证三类 Tab、Reel/Image 搜索、分页、新页签、重命名与删除；`project-mutations-smoke.mjs` 将列表旧 4px 间距／无边框断言换成 0px 间距／1px 底线，并限定项目目录范围，验证改名失败重试、取消删除、删除及版本正文。原脚本文件未修改，不能将此次结果描述为原脚本原样通过。
- Edge 隔离页面实测 1440／768／390／320px 对应三／两／一／一列且无横向溢出，深色系统偏好下仍为浅色；键盘聚焦显示卡片菜单和新建卡焦点描边。首次减少动态效果检查暴露悬停位移优先级问题，修正后目录操作回归通过。
- 已查看网格与列表截图；浏览器使用模拟接口，不代表真实后端或目标创作应用联调。未执行画布内部回归，本次没有修改节点创建、转换或保存代码。

## 列表缺省图标

“全部项目”的列表缺省封面与卡片产品标签保持一致：Design 使用同一个 `∞` 字符，Image 使用 `IconPhoto`，Reel 使用 `IconVideo`。列表图标为 16px、居中显示在原有 44px 图标区，并保留 `aria-hidden`；`projectManager.less` 中的列表封面规则通过 `var(--primary)` 使用项目页紫色 `#7955ff`，与卡片标签颜色一致，字符与 SVG 均继承该颜色。产品标签仍只在网格显示；网格缺省封面继续使用原有灰色的 28px `IconPhoto`，真实封面图片保持原色。

实现位于 `src/page/projectpage/components/ProjectCard.tsx` 与 `src/page/projectpage/components/AgentConversationPanel.tsx` 的 `ConversationCard`，后者复用标签的 `ProductIcon` 选择列表缺省图标。封面取值、加载失败后隐藏图片、链接、菜单、搜索与分页均沿用现有行为。仅替换现有封面区域的装饰标识，没有新增状态或独立交互职责，保留现有组件边界；不涉及画布节点协议。

紫色跟进验证（2026-12-15）：仅修改项目页 Less 与本文。Less 编译、`git diff --check` 及 Edge 隔离 DOM 的计算颜色检查通过：三类列表缺省标识均为 `#7955ff`，与卡片标签一致，两个 SVG 图标的描边继承紫色，网格缺省颜色仍为 `#8590a2`。检查使用当前编译样式和实际 Tabler 图标；未重跑整页回归、类型检查或生产构建。

本次验证（2026-12-15）：`npm run typecheck` 与 `git diff --check` 通过。独占 Vite 开发服务上的 Edge 检查复用 `tmp/tabler-icons.browser.test.ts` 的内存适配版本，未修改测试文件；1 项会话用例通过，包含 Design 两视图 6 组及 Image/Reel 两视图 24 组展示检查，覆盖空封面、封面优先、接口 SVG 链接、加载失败、图标尺寸与装饰语义、列表隐藏标签，并检查 390px 网格。浏览器页面无异常，已查看 Design 列表截图，产物位于 `artifacts/project-list-icons/`。接口均为隔离夹具，未验证真实后端，也未重复生产构建或画布内部回归。

## Image / Reel 会话图标与封面

Reel 标签本次由胶片改为摄像机 `IconVideo`，其余标签样式、Image 图标和封面逻辑不变。类型检查与 `git diff --check` 通过，既有浏览器用例的图标选择器已同步；此次未重跑浏览器或生产构建。

卡片信息区的产品标签是纯前端展示：Image 文字前固定使用 Tabler `IconPhoto`，Reel 使用当前依赖中的 `IconVideo` 摄像机图标，均为 12px、与文字间隔 4px，并用 `aria-hidden` 避免重复朗读。仅静态导入这两个具名组件，不读取接口 `icon`、不新增字段或请求、不走动态名称加载器。标签颜色与原布局不变，列表视图仍按原规则隐藏产品标签。此次仅在现有标签内补图标，无独立状态或新增业务区，不拆分组件。 前轮添加标签图标时，`npm run typecheck`、`git diff --check` 通过；复用会话浏览器用例检查两类产品在网格中显示对应 12px 装饰图标、列表仍隐藏标签，并回归封面优先级和 SVG 链接，1 项通过（未涉及的画布用例跳过），已查看 390px 截图。验证使用隔离接口，本次未运行生产构建或真实后端联调。

Image、Reel 会话接口的 `icon` 是服务端提供的图片链接（包括 SVG 的 HTTP／HTTPS 地址），不是 Tabler 名称。`ConversationCard` 在网格和列表中统一使用 `cover_url || icon` 作为 `<img src>`：真实封面优先，`cover_url` 为 null 或空串时原样使用 `icon`，不转换、不替换、不经过 Tabler 加载器，也不硬编码图片地址。两字段均无值时，网格显示 `IconPhoto`，列表显示对应产品图标（见[列表缺省图标](#列表缺省图标)）；图片加载失败沿用隐藏图片的处理，露出同一缺省图标，不自动改用另一地址或重试。

本次恢复两个列表的图片协议，撤销前轮将此字段纳入 Tabler 的错误处理。其他位置的 Tabler 按需加载、工作区菜单图片协议和无限画布项目封面保持不变。修改只涉及现有卡片的封面取值、图标与中文职责注释，未增加状态或完整业务区，无需进一步拆分组件；链接、菜单、布局和交互仍沿用原结构。

验证入口为本地忽略文件 `tmp/tabler-icons.browser.test.ts` 的会话用例，覆盖 Image/Reel × 网格/列表、真实封面优先、null／空串回退 SVG 链接、两字段为空及加载失败。本轮 `npm run typecheck`、`git diff --check` 和独占开发服务上的该会话用例通过（1 项通过，未涉及的画布用例跳过），覆盖两产品、两视图共 24 组封面断言，并检查 390px 截图与菜单图片。带查询参数的 SVG 地址原样请求且实际解码成功，未请求旧会话夹具的 Tabler 图标模块。业务接口与 SVG 均为隔离夹具，未验证真实后端；本轮未重复生产构建或画布专项。前轮使用 Tabler 名称夹具的会话检查不代表当前图片协议验收。

## 搜索输入事件修复

`ProjectManagerPage.tsx` 的搜索 `onChange` 先同步读取 `e.currentTarget.value`，再将字符串传入状态更新函数。React 事件回调结束后 `currentTarget` 会清空，原来在 `setAgentQueries` 的函数式更新中再次读取事件对象，会在延迟执行时导致页面报错。此次仅提前读取值，保留画布搜索、Reel/Image 独立关键词、800ms 防抖、清空立即查询、分页和请求取消逻辑；未新增界面职责或拆分组件。

验证：`npm run typecheck`、`npm run build`、`git diff --check` 通过。复用 `project-agent-tabs-smoke.mjs` 的内存适配版本（仅调整此前样式对应的尺寸断言），原有 Tab、搜索、分页、新页签、改名和删除检查通过；追加 Image/Reel 连续输入、清空、带首尾空格请求、切换画布后恢复各自输入的检查通过，未出现页面异常。浏览器业务接口全部隔离，未验证真实后端；未改动测试脚本或其他业务逻辑。

## 项目页的产品目录

“全部项目”下方使用共用 Tabs 的 `TabsList variant="line"` 切换“design 无限画布”、“Image”、“Reel”，选中项文字与下划线使用主题色；列表外侧的全宽容器绘制浅灰底线，选中下划线叠在底线上。无限画布沿用 `POST /asset/v1/projects/page` 的项目列表、服务端名称搜索、创建、重命名、删除及 Studio 入口。Reel 和 Image 切换到各自的会话目录，首批使用 `GET /agent-api/v1/agent/conversations?page_size=17&agent_family=Muse&agent=Reel` 或 `agent=Image`；首次只请求当前 Tab，切离时取消该列表请求，返回时重读首批。共用卡片／列表视图按钮影响当前目录；三个 Tab 均显示搜索框：无限画布发送项目名称，Reel/Image 对各自会话目录发送关键词 `keyword`。会话卡片优先展示 `cover_url` 图片，其为 null 或空字符串时直接使用接口 `icon` 图片链接；同时展示 `title` 和 `updated_at` 的日期部分；`title` 若是 `{"parts":[{"type":"text","text":"..."}]}` 字符串，则显示文本部分。Reel/Image 卡片按产品进入对应创作会话页面，会话三点菜单仍独立提供重命名与删除。

项目页的 `Tabs` 根容器显式使用纵向布局和全宽：Tab 栏、当前工具行、项目网格依次上下排列并左对齐。共用 Tabs 的默认 `data-horizontal:flex-col` 在此处未生效时会变成横排，因此项目页自行固定 `flex-col`；卡片内容和列数仍由原网格规则决定。隔离浏览器脚本检查这三处的实际位置，避免只验证 Tab 能点击却漏掉横向挤压。

项目页搜索框使用共用 `Input`，页面内设为 42px；右侧视图组同为 42px，内部按钮为 38×36px，上下各留 3px，外框与输入框顶底对齐。占位文案统一为“搜索项目名称”，无障碍名称和搜索请求逻辑保留。尺寸只作用于项目页，不修改通用组件。搜索框鼠标点击或键盘聚焦时使用 1px 浅紫色边框 `#b5a3ff` 和 3px 淡紫色外圈（`#7955ff0d`），白底、42px 高度、9px 圆角保持不变；空输入和已输入内容使用相同聚焦效果，失焦恢复默认边框及无阴影。已输入文字使用参考图的浅灰蓝色 `#929bad`，聚焦与失焦一致；占位文字、其他输入框以及搜索逻辑不变。文字颜色跟进已通过 Less 编译、隔离 DOM 的 Edge 聚焦前后计算颜色检查及 `git diff --check`；此单条颜色修改未重跑整页回归或生产构建。规则仅作用于项目搜索工具行，且排除 `aria-invalid=true`，不改弹窗输入框、通用 Input 或搜索逻辑。本轮 `npm run build` 与 `git diff --check` 通过；Edge 隔离检查三个页签的空输入／有文字聚焦、失焦恢复、键盘聚焦及尺寸稳定均通过，并查看实际截图。此次仅改 Less 与说明，未重复类型检查或真实接口联调。

2026-12-15 视图切换高度调整仅修改 `projectManager.less` 与本文：外框从 34px 调为 42px，内部按钮从 28px 调为 36px。Less 编译及 `git diff --check` 通过；独占开发服务的 Edge 隔离检查覆盖三类页签、两种视图和 1280／390／320px，共 18 组，实测搜索框与视图组均为 42px、顶底对齐，按钮为 36px、上下留白各 3px，视图切换正常且页面无异常。已查看桌面工具行截图，截图位于 `artifacts/project-view-switch/`。业务接口使用隔离夹具；本次为局部样式调整，未重复类型检查、生产构建或真实接口联调。

2026-11-24 本次高度修复后，`npm run typecheck`、`npm run build` 和 `node scripts/project-agent-tabs-smoke.mjs` 通过；隔离生产预览实测搜索框与视图组外框等高且顶部位置一致，脚本同时回归 Reel/Image 搜索及会话操作。浏览器检查仍使用模拟接口。

Reel/Image 的关键词分别保存在浏览器运行态，切换 Tab 后恢复各自输入。搜索变化清空旧会话、取消旧首批请求，并用请求版本阻止旧响应覆盖；续页保持同一 `keyword`。卡片菜单与画布项目一致，在卡片右下角提供“重命名”和红色“删除”；鼠标设备上网格菜单随悬停或键盘焦点显示，列表与触屏常显。重命名弹窗以卡片可读标题初始化草稿，提交去首尾空格的纯文本，空标题不发送；确认删除后才发送请求。成功后重读当前搜索的首批以填补或移除卡片；失败时保留重命名草稿或删除确认弹窗以便重试。这些操作只使用 `session_id`，不调用画布项目改名、删除接口。

Image 会话卡片进入 `/generate-media/chat-image?session_id={session_id}`，Reel 会话卡片进入 `/generate-media/chat-reel?session_id={session_id}`。路径位于 `/design/` 之外，卡片使用原生站内链接在新浏览器页签打开，不经本仓库 React Router 的 `/design/` 基址改写；`session_id` 取列表项原值并按查询参数编码，不替换为项目 ID 或画布 ID。整卡可点击且键盘可聚焦；现有会话卡片与新建卡片均使用 `target="_blank"` 和 `rel="noopener noreferrer"`，原项目页保持打开。三点菜单保持在链接覆盖层上方，打开菜单不会触发导航。目标页面由站点其他路由承载，本仓库不在 `App.tsx` 重建 Reel/Image 页面。

无限画布、Reel/Image 的新建入口统一使用页面组件 `src/page/projectpage/components/ProjectCreateCard.tsx`，共用网格与列表样式、标题、间距和 Hover／焦点行为；网格辅助文案按入口展示“创建一张空白画布”或“开始新的创作”。网格新建卡片按参考动图在悬停时上浮 4px，虚线边框变紫并加深下方阴影；位移、边框及阴影以 180ms ease 过渡，移开平滑恢复，不改变网格占位。创建中的禁用按钮不响应此悬停动效；系统开启减少动态效果时取消位移及过渡。本轮 Less 编译和 `git diff --check` 通过；Edge 隔离 DOM 验证按钮／链接的新建卡片上浮与恢复、邻卡占位稳定、减少动态效果和禁用态通过，未重复生产构建或整页业务回归。网格采用 16:9 浅灰封面与最小 80px 的信息区，16px 加号放在 54px 圆形描边内；组件保留列表分支，但项目页列表视图由页面样式隐藏，不显示该分支。图标显式使用 size 工具类，避免 Button 默认 SVG 规则将图标缩为 16px。无限画布创建期间将封面内加号替换为旋转图标，保留“正在创建项目…”文案并禁用重复点击，不在卡片外层插入加载图标而改变尺寸。

Reel/Image 网格目录首位展示“创建新的项目”卡片，卡片视图沿用无限画布的 16:9 浅灰加号封面、浅白信息区与虚线边框；列表视图隐藏新建卡片。Reel 新建卡片打开 `/generate-media/chat-reel`，Image 新建卡片打开 `/generate-media/chat-image`，均不带 `session_id` 或其他查询参数；它们只是新页签链接，不调用本仓库的创建、绑定或会话接口。无限画布的新建卡片直接提交名称「未命名项目」，成功后进入画布，不再打开命名弹窗。搜索结果为空时 Reel/Image 新建卡片仍在网格首位，列表中不显示。

列表隐藏规则统一放在 `projectManager.less` 的 `.workspace-projects .tc-pm__grid--list .tc-pm__create-card`，同时覆盖无限画布按钮与 Reel/Image 链接。不改 JSX、创建请求、跳转、加载态或列表数据，也不改变普通项目行、表头与菜单。本轮 Less 编译及 `git diff --check` 通过；使用编译后的真实样式在 Edge 隔离 DOM 检查三种入口的网格显示、列表隐藏、零高度占位、键盘跳过和切回恢复均通过。未重新执行整页回归、类型检查或生产构建。

2026-11-24 本次新页签改动后，`npm run typecheck`、`npm run build` 和 `node scripts/project-agent-tabs-smoke.mjs` 通过。隔离浏览器检查 Reel 新建卡片与无限画布卡片的网格尺寸一致、Image 新建卡片的紧凑列表样式、两类新建入口位于列表首位且不带会话参数；点击新建卡片或已有会话卡片均弹出正确目标页签，原项目页保留。目标页由测试桩响应，未验证外部应用的创作或会话加载。

2026-11-24 会话链接接入后，`npm run typecheck`、`npm run build` 和 `node scripts/project-agent-tabs-smoke.mjs` 通过。隔离浏览器实际点击了 Reel 卡片封面和 Image 卡片标题，分别核对目标路径及 `session_id`；目标页由测试桩响应，未验收目标应用的会话加载或真实站点路由配置。

会话写接口由本次用户提供：`PUT /agent-api/v1/agent/conversations/{session_id}/title` 的 JSON 正文为 `{"title":"动物园群像1"}`；`DELETE /agent-api/v1/agent/conversations/{session_id}` 无请求正文。`session_id` 是必填非空字符串并按路径段编码；`title` 是必填非空字符串，没有默认值，前端只去首尾空格。写接口沿用公共请求层校验业务 `code`，失败时使用 `msg` 提示；用户未提供成功回执的 `data` 结构，页面不从回执推断新字段，而在成功后重读列表。

会话列表使用 `baseURL: ''` 的公共请求层，继承 Bearer、当前 `x-menu-path`、401 恢复与信封业务码检查。首次查询参数固定为 `page_size=17`、`agent_family=Muse` 和精确大小写的 `agent`；非空搜索词去掉首尾空格并稳定 800ms 后添加 `keyword`，清空时省略该参数并立即重读；点击“加载更多”保留同一关键词及产品筛选，将 `page_size` 改为 `18` 并带回服务端给出的 `cursor`。例如 `GET /agent-api/v1/agent/conversations?page_size=18&keyword=demo&agent_family=Muse&agent=Image&cursor=next-demo`。同一产品续页按 `session_id` 去重；切换产品或身份后旧请求结果不得覆盖新目录。`has_more` 为 false 时不再请求，true 时要求非空 `next_cursor`。接口样例由本次用户提供，尚未以当前服务响应或 Reel 样例核对；下表中没有样例可证实的枚举和空值范围不作推断。

以下沿用用户提供的 Image 响应结构，`icon` 按用户确认的 SVG 图片链接展示；名称、图片地址和游标仅作占位，不表示默认值或重新获取的在线响应：

```json
{
  "code": 200,
  "msg": "请求成功",
  "data": {
    "items": [{
      "session_id": "91c5df05-744a-46b3-a24f-f866b3ff830a",
      "title": "{\"parts\":[{\"type\":\"text\",\"text\":\"111\"}]}",
      "agent_family": "muse",
      "agent": "image",
      "cover_url": "https://example.test/cover.png",
      "execution_status": "completed",
      "read_status": "read",
      "latest_stream_id": "1792570473739-0",
      "icon": "https://example.test/image-chip.svg",
      "agent_label": "Image",
      "created_at": null,
      "updated_at": "2026-10-21T08:14:33.740000"
    }],
    "total": 20,
    "next_cursor": "opaque-cursor",
    "has_more": true
  }
}
```

| 边界与字段 | 样例类型、条件和用途 |
| --- | --- |
| 请求 `page_size` | 必填查询字符串，首批为 `17`，续页及续页重试为 `18`，由项目页指定，接口封装不设默认值 |
| 请求 `agent_family` | 固定字符串 `Muse`；产品族筛选 |
| 请求 `agent` | 字符串枚举 `Reel`／`Image`；由 Tab 选择 |
| 请求 `keyword` | 可选字符串；搜索词非空时发送去首尾空格的值，清空时省略；无接口默认值 |
| 请求 `cursor` | 后续页才带的字符串；首批省略，不设本地默认值 |
| 响应 `code`、`msg` | 数字 200 表示成功、字符串提示；公共信封层校验业务码 |
| `data.items` | 必填数组；会话原始列表 |
| `data.total` | 样例为数字 20；当前仅保留，不作为页码或项目总数 |
| `data.next_cursor` | 样例为字符串；末页预期可为 null，具体空值契约尚未核对；用于续页 |
| `data.has_more` | 必填布尔值；是否继续分页 |
| `items[].session_id` | 样例为非空字符串；会话身份及列表去重键，不是项目 ID |
| `items[].title` | 字符串；普通标题或 JSON 字符串化的文本 `parts`；空标题仅显示“未命名会话” |
| `items[].agent_family`、`items[].agent` | 字符串；样例分别为 `muse`、`image`，与请求参数的大小写不一致；不用于画布路由 |
| `items[].cover_url` | 图片 URL，DTO 为 `string \| null`，无默认值；null 或空串时使用 `icon` 图片链接，真实封面优先；加载失败仅隐藏图片 |
| `items[].execution_status`、`items[].read_status` | 字符串；样例为 `completed`、`read`；当前不驱动按钮或状态徽章，其他枚举未核对 |
| `items[].icon` | DTO 必填 `string \| null`；接口图片链接（包括 HTTP／HTTPS SVG），无默认值或前端枚举；仅在 `cover_url` 为空时直接作为图片地址，null／空串不生成图片 |
| `items[].latest_stream_id`、`items[].agent_label` | 样例为字符串；列表保留，不用来猜测详情 URL 或打开行为；可空性尚未核对 |
| `items[].created_at` | 样例为 null；当前不展示，字符串时间是否出现尚未核对 |
| `items[].updated_at` | 样例为无时区后缀的时间字符串；卡片只取原文的日期部分，不做时区换算；可空性尚未核对 |

该信封是接口数据；Tab、视图、加载、错误和已加载条目只是浏览器运行态，不进入画布持久化卡片包。画布项目列表和节点协议仍分别以本页后文及[画布卡片包](flows.md)为准。

新增隔离浏览器检查入口为 `scripts/project-agent-tabs-smoke.mjs`：在 production 预览上核对首屏仅请求画布接口、Reel/Image Tab 的精确查询参数、`parts` 标题、视图切换、普通及关键词游标续页、两类会话的重命名与删除、取消删除以及产品间列表隔离，并断言 Tab 栏、搜索框、网格上下排列及左对齐。2026-11-24 本次执行时，`npm run typecheck`、`npm run build`、该脚本和既有 `scripts/project-mutations-smoke.mjs` 均通过；构建仍有既有大分包提示。浏览器脚本使用模拟数据，不证明真实服务返回格式或会话详情可打开。

## 功能与流程

项目网格卡片的三点菜单位于底部信息区右下角，鼠标设备上悬停或键盘聚焦时显示，触屏保持可见，按钮使用透明背景、无阴影的 `ghost` 样式；名称和日期区域预留右侧空间，避免文字被按钮遮挡。列表视图仍保持菜单在行末垂直居中，菜单项、整卡链接及键盘焦点行为不变。

项目面板卡片、悬停与删除按钮统一使用原有浅色颜色；`ProjectPanel.tsx` 不再读取颜色模式。项目管理 Less 规则直接生效，遵循 [仅浅色样式约定](../less-styles.md)。

`ProjectIdentityCell.tsx` 接收当前名称、项目可编辑状态与异步重命名回调。展示态使用 shadcn `Button` 的 `ghost` 变体，span 截断超长文字，完整名称保留在按钮无障碍名称中；可编辑时悬停显示浅灰底，`title` 提示“点击修改项目名称”，不可编辑时 `title` 保留完整名称，最大宽度为 192px、sm 以下为 96px；有项目 ID 时点击进入内联输入框；挂载后显式聚焦并全选原名称，可以直接键入替换。编辑框为白底、32px 高、8px 圆角、180px 宽（sm 以下 96px），聚焦时显示主题蓝紫色描边与浅色外环，右侧入口随输入框宽度自然排列。Enter 或失焦提交去掉首尾空格的新名称，Escape 取消；输入法组合输入期间不处理 Enter／Escape；空名称报错且不请求，同名直接退出；请求期间阻止重复提交，写请求失败时保留草稿并提示。`CanvasApp.tsx` 使用 `renameCanvasProject.ts` 调用项目改名接口，成功后回读当前 `GET /asset/v1/flows/{flowId}`，只同步项目名称与版本，不刷新项目列表，也不重新加载画布。编辑态、草稿和保存状态仅为浏览器运行态，不新增接口字段或持久化格式。画布右上角由 `FloatingNav.tsx` 将名称放在共用 ActionBar 最前面，后接分隔线、获准时的首页与资产图标按钮、分隔线及 Skill／Entity 按钮；资产按钮控制画布内面板。

首次画布加载将接口的 `projectData.id/name/version` 同步到 `currentProject.id/name/version`，覆盖卡片带入的旧名称和版本，直接打开画布链接也能改名。`src/api/flows.ts` 的 `fetchAcCanvasSnapshot` 只读取原始快照并校验项目基础信息；`fetchServerFlow` 在其上继续校验节点并构造图。适配后的 `FlowResponseDto/FlowDto` 直接保留可选 `projectData: { id, name, version }` 和顶层画布 `version`，不再拆出项目版本别名；AC 查询提供这两个字段；节点写入后重新 GET 获取权威版本。初始图外壳的 `data.revision` 取快照顶层画布 `version`，与项目版本独立，改名回读不更新图版本或图缓存。

改名提交 `{ operationId, version, name }`，版本取当前项目，零有效，不自行递增。每次提交前统一回读当前画布接口，读取失败不写入。PUT 成功后立即显示已提交名称，服务端版本仍只由回读更新，随后以回读的 `projectData.name/version` 为准；回读失败提示“项目已重命名，信息刷新失败；下次改名前将重新读取版本”，不报改名未保存、不自动重发 PUT。下次提交前先重新获取版本，若服务端已经是目标名称则仅完成回读。异步结果只应用于发起时的项目对象及画布，切换项目后再返回也不接收旧结果。

回读不调用 `loadLatestProjectFlow`、图投影或图缓存写入，不修改节点、连线、视口、撤销栈、会话、`isDirty`、`currentFlow.updatedAt` 或已加载快照；项目名称／版本变化不触发画布加载效应。改名流程已从大型 `CanvasApp` 移到页面专用普通函数，原有标题组件继续负责局部输入，无新增界面区域或包装组件。

当前画布没有手动保存或刷新画布按钮。`CanvasApp.tsx` 不向底部工具栏传递保存状态，[useCanvasAutoSave](../../src/page/canvaspage/useCanvasAutoSave.ts) 管理保存队列，失败通过错误提示通知。节点、连线和画布名变化在 600ms 防抖后由自动保存提交，单纯平移或缩放视角不触发保存。加载失败仍提供“重试加载画布”，这属于首次读取失败恢复，不是手动刷新已加载画布。组包、版本和接口字段见[画布卡片包](flows.md)。

历史顶部重命名删除验证（发生于本次恢复之前）：`npm run typecheck`、关闭内置 Mock 的 `npm run build` 与 `git diff --check` 通过，构建仍有超过 500 kB 的分包提示。当时生产预览使用独立 Edge 上下文、隔离模拟接口，检查名称静态展示和保存/刷新渲染；该结果不代表当前内联重命名行为已验收。未验证真实后端保存或项目管理页重命名。

本次恢复后验证：`npm run typecheck` 与 `git diff --check` 通过。本机 Mock 开发服务及独立 Edge 上下文实际检查了 Escape 取消、Enter 与失焦保存、刷新后名称持久化，以及已有未保存画布状态在改名后仍保留；该检查使用 Mock 项目接口，未验收真实后端。

### 画布项目改名验证

定向命令：`node node_modules/vitest/vitest.mjs run src/page/canvaspage/renameCanvasProject.test.ts src/lib/projects/projectService.test.ts src/lib/flows/flowGraphAdapter.test.ts`。改名单测在公共请求边界隔离网络，保留真实 API 封装和 UI／画布 store，覆盖零版本、连续改名、UUIDv7、精确请求顺序、PUT 失败、回读失败及下次补读、无效版本、错误项目归属、离开后再进入的旧响应隔离，并核对节点、视口、dirty、保存基线及图缓存不变。该测试文件按现有 `.gitignore` 属于本地验证文件。

浏览器入口为 `scripts/project-card-studio-smoke.mjs`，第八个场景检查画布内联改名和未保存节点拖动；改名流程只使用项目 PUT 与画布 GET，不刷新项目列表或项目详情。生产预览、隔离范围及脚本使用见[开发与维护](../engineering/development.md)。真实后端联调仍需独立验收。

2026-11-14 本次验证：`npm run typecheck` 通过；上述 3 个定向测试文件共 13 项通过，其中改名 10 项；`npm run build` 通过，仍提示部分分包超过 500 kB。独立 production 预览与 Edge 下，`project-card-studio-smoke.mjs` 八个场景全部通过，无页面异常；改名场景项目列表和项目详情请求均为 0，连续改名和失败恢复使用回读版本，实际拖动的节点及视口在改名后保留，刷新才恢复服务端节点位置。首次浏览器检查因展开对话遮挡节点、后续检查因已验证的 toast 遮挡导航而停止，脚本改用收起对话及真实关闭按钮后通过，未强制点击。脚本语法、UTF-8、本地文档链接和 `git diff --check` 通过。Vitest 首次因沙箱 esbuild `spawn EPERM` 未启动，按权限流程在沙箱外执行后通过；本地测试新增时发现的一处 mock 返回值类型错误已修正，最终类型检查通过。未执行全量测试或真实后端联调。

项目页提供项目列表和管理入口；项目服务支持查询、创建或更新、复制及删除。项目画布通过 `projectId`、`ownerType`、`ownerId` 关联项目。`/projects/:projectId` 进入默认画布跳转组件。

项目入口的生产预览验证使用 `scripts/project-card-studio-smoke.mjs` 的独立接口夹具；直接创建与失败重试另由 `scripts/project-creation-smoke.mjs` 检查。历史的 `project-default-session-smoke.mjs` 使用旧详情和画布接口，不能用于当前入口验收。

项目页使用 React Router 的查询参数同步 `projectId` 焦点；服务端游标不支持随机页码，旧 `page` 参数进入时被移除，其他查询参数保留。全部项目页的名称搜索由 `ProjectManagerPage.tsx` 使用定时器防抖：非空搜索词（去除首尾空格）稳定 800ms 后重读首批，期间继续输入会取消上一次定时器；首次进入及清空搜索词时使用 0ms 定时器查询全部项目。切换搜索或登录身份时清空旧列表，取消旧请求并忽略过期响应；卸载时清理定时器及请求。“加载更多”追加后续项目。侧栏导航、项目卡片及创建后跳转均使用路由器导航，浏览器地址由 `/design/` 基址补全；卡片直接进入带项目和画布 ID 的 Studio，创建成功同样只携带项目和画布 ID。旧 `/projects?create=1` 不再打开弹窗或自动创建；用户点击新建卡片才提交。页面内容由 `WorkspaceLayout.tsx` 的 `<main>` 承载，项目页自身不重复挂载侧栏或主内容区；顶部间距与“我的空间”一致，为默认 24px、`lg` 起 40px，左右间距继续由共用主内容区提供。

项目列表中的单张卡片由 `projectpage/components/ProjectCard.tsx` 展示接口封面、项目入口、日期和操作菜单。`ProjectManagerPage.tsx` 持有已加载项目、游标、重命名和单项删除操作；卡片通过属性接收项目，并通过回调交还单项操作。项目管理不提供多选、全选、Shift 范围选择或批量操作，不保留对应选择状态、回调和弹窗。卡片与首页共用 `ProjectStudioLink.tsx`，按列表中的首张画布直接进入 Studio；旧 `/projects/:projectId` 中转路由仍可供既有链接访问。项目菜单只显示“重命名”和“删除”；旧项目资料查看器、隐藏菜单项和回调已随旧资产查询移除。“删除”与 Entity 菜单一致使用 `DropdownMenuItem` 的 `destructive` 变体，文字和图标为红色。卡片保留整卡链接、菜单事件传播、键盘入口和无障碍名称。验证重点为卡片进入画布、封面加载、菜单项及颜色、无选择控件以及项目页焦点样式。

单个项目的“删除”菜单项打开现有 shadcn `AlertDialog` 二次确认，显示项目名、取消和红色删除按钮，不再调用浏览器 `window.confirm`。取消不发送删除请求；确认后通过共用写操作携带项目版本和 UUIDv7 调用新 `deleteProject`，请求期间按钮显示加载状态，弹窗不可关闭或重复提交。成功后刷新项目列表并移除对应卡片，必要时从该项目焦点地址返回 `/projects`；失败时使用原有 toast 报错并保留弹窗供再次提交。删除弹窗状态只在浏览器运行态保存，不新增接口或持久化字段。验证取消、确认、失败再次提交和键盘焦点。

当前[菜单路由](menu-routing.md)要求 `/projects` 入口才挂载项目管理及 `/projects/:projectId` 默认画布跳转，画布页面另要求 `/studio` 入口。侧栏用 `NavLink` 根据当前地址选择项目项，不再提供创建按钮；项目页与首页的其他画布入口目前沿用原导航逻辑，接入真实可分离权限的后端菜单时需逐一核对。

项目页顶部使用与“我的空间”相同的 24px 半粗 `h1` 标题与标题下 16px 留白，显示“全部项目”及产品 Tabs。无限画布 Tab 下的工具行左侧是搜索框，右侧是“卡片视图”和“列表视图”图标按钮；窄屏时搜索框占满按钮之外的可用宽度。默认卡片视图的第一格始终保留 `ProjectCreateCard`，点击直接创建「未命名项目」。列表视图保留列标题，按原规则隐藏新建入口。视图选择仅存于 `ProjectManagerPage.tsx` 的浏览器运行态，`ProjectCard.tsx` 根据 `viewMode` 调整布局；切换不改变搜索条件、已加载项目、游标或接口格式。两个按钮以 `aria-pressed` 表达当前选择，并支持键盘操作。`scripts/project-mutations-smoke.mjs` 使用隔离接口检查默认选中、两种排列、紧凑列表尺寸及原有单项操作。`nextCursor` 非空时显示“加载更多”，接口不返回总数，因此不展示“共 N 项”或页码。返回首页使用侧栏主导航。列表成功返回空数组时（包括搜索无匹配），网格仅显示新建卡片。卡片的 `focused` 只表达 URL 中 `projectId` 指定的焦点，浏览器运行态没有项目多选集合或批量操作进度。验证标题、搜索、视图切换及切换后的项目入口和菜单、游标追加、侧栏返回、空列表与搜索无匹配时的展示，以及新建卡片的可用性。

首页和全部项目页的卡片只读取列表项 `id`、首张 `flowData[].flowId`。项目或画布 ID 缺失时阻止点击并提示；有效卡片统一进入 `/studio?projectId=project-demo&flowId=canvas-a`，不在卡片阶段读取、申请或拼接 `sessionId`。列表项的名称与 `version` 只作为 Router state 传递，刷新后按 URL 定位。旧 `/projects/:projectId` 中转页只读取详情中的默认画布 ID，再进入 Studio；会话处理统一留在 Studio。

Studio 要求非空且无首尾空白的 `projectId`、`flowId`，缺失时显示可返回项目列表的错误页。两个 ID 已足以读取 `/asset/v1/flows/{flowId}` 并校验返回的项目归属；快照的 `sessionList` 明确为空时由现有绑定服务申请并绑定会话，存在会话时复用首项，目录缺失时报错。绑定成功后以 `replace` 补齐当前 URL 的 `sessionId`，保留原查询参数及 Router state；画布加载键仅使用项目和画布 ID，因此补齐会话不重新加载节点。URL 已有会话 ID 时直接激活该会话并恢复历史。创建弹窗成功后不在导航前读取画布；进入 Studio 后由 `getServerFlow` 加载默认画布。

画布读取的接口数据是 `/asset/v1/flows/{flowId}` 返回的 AC 快照（项目基础信息位于 `projectData`），浏览器运行态 `FlowDto` 由 `fetchServerFlow` 和 `normalizeGraphFlowDto` 投影得到；它不是分页列表项，也不是持久化 `CanvasGraph`。会话补齐只读取快照的 `sessionList`，不会把列表页缓存当作会话绑定事实。相关字段示例：

```json
{
  "code": 200,
  "data": {
    "flowId": "flow-demo", "projectData": { "id": "project-demo", "name": "示例项目", "version": 4 },
    "name": "画布 1", "version": 0,
    "flowList": [{ "flowId": "flow-demo", "name": "画布 1", "version": 0 }],
    "sessionList": [{ "sessionId": "session-demo", "name": "新会话", "version": 0 }],
    "nodeList": [],
    "createdAt": "2026-11-12T00:00:00Z", "updatedAt": "2026-11-12T00:00:00Z"
  }
}
```

| 快照字段 | 类型 / 条件 | 当前入口用途与约束 |
| --- | --- | --- |
| `data.flowId`、`data.projectData.id` | 必填非空 `string`，无默认值 | 必须分别匹配 URL 的 `flowId`、`projectId`，否则停止加载 |
| `data.projectData.name`、`data.name` | 必填 `string`，无默认值 | 项目名称与画布名称；首次读取以 `projectData.name` 覆盖卡片临时名称，改名回读只更新项目名称 |
| `data.projectData.version` | 必填非负整数，无默认值，0 有效 | 项目改名版本；直接写入 `currentProject.version`，改名后回读获取新值 |
| `data.version` | 必填非负整数，无默认值，0 有效 | 当前画布版本；在 FlowDto 顶层原名保留，既有图外壳 revision 赋值保持不变，不能用作项目改名版本 |
| `data.flowList[].version`、`data.sessionList[].version` | 每项必填非负整数，无默认值 | 画布与会话目录版本；卡片包外层没有 `version`，节点版本在 `nodeList[].data.groupData/nodes[]` 内 |
| `data.flowList` | 画布目录数组，默认值未定义 | 当前入口不据此改写 URL 指定的画布 |
| `data.sessionList` | 必填数组，默认值未定义 | 首项已有 `sessionId` 时复用；明确空数组才申请并绑定；缺失或非数组时报错 |
| `data.sessionList[].sessionId` | 每项必填非空 `string`，无默认值 | 画布绑定的后端会话 ID，补齐 URL 后才能启动聊天历史 |
| `data.viewport` | 当前前端不要求；接口若额外返回亦忽略 | 浏览器图外壳使用结构默认值；页面按节点自适应显示，不保存平移和缩放 |
| `data.nodeList` | 卡片包数组，默认值未定义 | 图投影与加载；每个卡片包须属于当前 `flowId` |
| `data.createdAt`、`data.updatedAt` | `string`，无默认值 | 展示时间；保存 CAS 使用数字 `version`，不使用时间字符串 |

`sessionId` 补齐调用 React Router 的 `replace`，只改地址和会话运行态，不重挂载 `CanvasApp`；图加载效果的依赖与已加载键均不包含 `sessionId`。刷新完整 URL 时只重读一次图，不再次调用会话申请或绑定接口。空会话场景的绑定正文与回执约束仍由 `ensureProjectChatSession` 和 `bindFlowSession` 定义。


项目业务服务把 React Flow 运行态转换为图节点，清理不能持久化的值后交给 `src/lib/flows/cardBundleSave.ts` 做差量保存。节点按普通卡和组合卡写入 `POST /asset/v1/flows/{flow_id}/nodes/save`，删除用同路径下 `nodes/delete`，画布名称与视口用 `PUT .../metadata`；写后重新 GET 快照更新版本基线。完整字段、组版本约定及已知联调边界见[画布卡片包](flows.md)。

并发调用 `silentSaveProject` 等待当前和排队中的保存。请求期间若图或视口再次变化，旧请求不得清除 dirty，下一轮继续保存。画布或项目切换后，旧请求结果不回写新工作区。409 冲突保留本地编辑，不自动覆盖其他窗口；普通网络失败保留 dirty 和错误提示，仅下一次编辑或业务显式等待保存时再请求，不按时间轮询或重试。

## 项目数据

`ProjectDto` 是页面项目基础类型，以下示例表示页面使用的数据，不是资产服务原始响应：

```json
{
  "id": "project-demo",
  "name": "示例项目",
  "createdAt": "2026-10-09T00:00:00.000Z",
  "updatedAt": "2026-10-09T01:00:00.000Z"
}
```

| 字段 | 类型 / 条件 | 含义与默认值 |
| --- | --- | --- |
| `id` | 必填 `string` | 项目标识；创建请求可省略，由响应获得；DTO 未定义默认值 |
| `name` | 必填 `string` | 项目名称；首页创建时去首尾空格，输入框最多 100 字符 |
| `version` | 页面基础类型可选 `number` | 项目版本；旧详情或复制可能不提供，写操作直接传入对象版本，不设默认值 |
| `createdAt` | 必填 `string` | 创建时间字符串；示例采用 ISO 时间 |
| `updatedAt` | 必填 `string` | 更新时间字符串；卡片日期来源，列表顺序由服务端决定 |

基础 `ProjectDto.version` 为可选数字，供可能尚未读取项目版本的页面及旧复制入口使用；资产服务的列表和创建要求 `version`。`getProjectPage` 直接返回列表数据，创建和绑定服务直接传递 `version`，不读取旧字段、不生成旧属性。项目写操作直接使用传入对象的版本，协议见下方。复制请求仍通过路径携带项目 ID，并可提供新 `name`。

## 项目改名与软删除

项目改名和删除只使用下列资产服务接口，不保留旧写接口定义或调用。`src/api/projects.ts` 使用同域根路径、`baseURL: ''` 和公共 `requestEnvelope`，只组装以下契约字段，不增加重复字段校验或旧接口回退：

| 操作 | 请求 | JSON 正文示例 |
| --- | --- | --- |
| 改名 | `PUT /asset/v1/projects/{project_id}` | `{ "operationId": "019a6b7c-4d2e-7a91-8b35-c4d8e9a2f017", "version": 0, "name": "示例项目" }` |
| 软删除 | `DELETE /asset/v1/projects/{project_id}` | `{ "operationId": "019a6b7c-4d2e-7a91-8b35-c4d8e9a2f018", "version": 0 }` |

| 接口字段 | 类型 / 条件 | 含义、默认值与约束 |
| --- | --- | --- |
| 路径 `project_id` | 必填 `string` | 后端要求 1～200 字符的 UTF-8 安全单段，不含斜杠和首尾空白；前端路径编码，不另建一套校验规则 |
| 正文 `operationId` | 必填 UUIDv7 字符串 | 本次操作的幂等身份；由 `createUuidV7()` 生成，每次触发时生成，无默认值 |
| 正文 `version` | 必填非负整数 | 来自最近读取项目的 `version`，0 有效；由服务端校验，客户端不递增。接口只发送 `version`，旧字段或新旧混传返回 422 |
| 改名正文 `name` | 必填 `string` | 使用现有输入框去首尾空格后的非空名称；其他长度限制由后端处理，无额外前端默认值 |
| 响应 `code/message` | `number/string` | 沿用资产服务包裹响应，公共层检查 `code: 200`；写接口 `data` 结构未提供，业务不读取或猜测其中字段 |

删除通过 Axios `data` 发送 JSON，不放入查询参数；它只软删除项目，不级联删除资产或 Chat。项目管理的单项删除和旧项目面板共用新删除接口，确认文案不声称删除全部画布数据或不可恢复。

项目页和旧项目面板共用 `src/lib/projects/useProjectMutations.ts`。两处直接读取传入的项目 ID、version 和名称，生成本次操作的 UUIDv7，调用改名或删除接口。成功后，项目页按当前名称筛选条件重新请求首批 17 项并更新游标，旧项目面板沿用每批 20 项。画布名称使用独立的 `src/page/canvaspage/renameCanvasProject.ts`，共用 `renameProject` API，但成功后只回读当前画布接口，具体状态和异常处理见上方功能流程。

项目页和旧项目面板的写操作不进行版本补查、字段判断、用户判断、冲突分支处理或自动重试，不缓存操作 ID、请求快照或已受理标记。接口错误直接交给页面现有错误提示；再次触发时重新提交，成功后再刷新列表。version 原样取自传入对象，不设默认值或自行递增。画布每次提交前统一从画布接口读取项目对象，也不自动重试写请求。

`scripts/project-mutations-smoke.mjs` 使用隔离接口检查新写接口路径与请求正文、页面没有复选框和批量入口、搜索常驻、页面改名、单项删除取消与确认，以及卡片版本传递。此前的逐页版本定位模块已移除。

## 项目分页列表

全部项目页的无限画布、Image、Reel 共用 `useProjectDirectory.ts` 中的 `getProjectPageSize`。首次进入、切换页签、搜索和写操作后刷新都从首批开始，请求 17 项。点击“加载更多”或重试续页时，带游标请求 18 项。卡片和列表视图使用相同的分页参数。三列网格首批加上新建卡片共 18 格，每个满页正好排 6 行。末页不足或去重后按实际数量展示，允许最后一行不满。无限画布首屏和搜索首批均省略游标，首屏请求示例为 `{ "size": 17 }`，按名称搜索后继续加载的请求示例为 `{ "size": 18, "name": "示例", "cursor": "next-demo" }`。实际游标取自上一批的 `nextCursor`。

首屏和翻页请求期间，`ProjectDirectory` 展示骨架占位。列表底部复用 `src/page/components/ListPaginationFooter.tsx`，有 `nextCursor` 时展示[“加载更多”](space-skill-pages.md#共用加载更多按钮)。翻页时保留已有卡片，按 ID 去重并检查游标是否推进。翻页失败保留原游标，底部显示错误及“重试”。成功加载且存在项目、游标为空时展示[“没有更多数据”](space-skill-pages.md#共用列表末页提示)。空列表沿用原有空态。

`POST /asset/v1/projects/page` 走同域 `/asset/` 代理，`src/api/projects.ts` 使用 `baseURL: ''` 和 `requestEnvelope` 校验业务码，再校验 `data.items` 数组与 `data.nextCursor` 类型。以下为首页首批请求与响应示例，属于接口数据，不是浏览器运行态或持久化格式：

```json
{ "size": 3 }
```

```json
{
  "code": 200,
  "message": "请求成功",
  "data": {
    "items": [{
      "id": "project-demo", "name": "示例项目", "version": 0,
      "coverView": { "assetId": "asset-demo", "url": "https://example.com/cover.jpg", "thumbnailUrl": "https://example.com/thumbnail.jpg", "availability": { "state": "pending", "reason": "处理中" } },
      "createdAt": "2026-11-12T00:00:00Z", "updatedAt": "2026-11-12T01:00:00Z",
      "flowData": [{ "flowId": "flow-demo", "flowName": "画布 1", "version": 0, "sessionList": [] }]
    }],
    "nextCursor": null
  }
}
```

| 字段 | 类型 / 条件 | 含义、默认值与约束 |
| --- | --- | --- |
| 请求 `name` | 可选 `string`，无本地默认值 | 服务端名称筛选；全部项目页搜索词非空时发送去首尾空格的值，未搜索时省略；是否支持 ID 搜索未给出 |
| 请求 `cursor` | 可选 `string`，无本地默认值 | 首批省略，后续页原样发送上页的非空 `nextCursor` |
| 请求 `size` | 必填 `number`，无接口层默认值 | 单次最多 20 项。首页最近项目固定 3，全部项目页的无限画布列表首批 17、续页 18，其他完整项目选择固定 20 |
| 响应 `code`、`message` | 必填 `number`、`string` | `code: 200` 表示成功；接口层不为 `message` 设置默认值 |
| `data.items` | 必填 `ProjectPageItem[]` | 当前批项目；列表顺序直接使用服务端顺序，不从画布时间重新排序 |
| `data.items[].id/name/createdAt/updatedAt` | 必填 `string` | 基础项目字段，含义见上方 `ProjectDto` 表；接口层不提供默认值 |
| `data.items[].version` | 必填 `number` | 项目版本；完整枚举或范围未给出，不用于画布保存基线 |
| `data.items[].coverView` | 必填对象或 `null` | 封面视图；非空时包含 `assetId`、`url`、`thumbnailUrl` 字符串及 `availability` 对象，字段含义参见下方创建响应表 |
| `data.items[].coverView.availability.state/reason` | 非空 `coverView` 中必填 `string` | 可用状态和原因；完整状态枚举未给出，不以示例 `pending` 作为唯一值 |
| `data.items[].flowData` | 必填对象数组，默认值未定义 | 列表项的画布目录；卡片选择数组首项，空数组不能进入 Studio |
| `data.items[].flowData[].flowId/flowName` | 每项必填 `string`，默认值未定义 | 画布 ID 和名称；首项 `flowId` 必须非空且无首尾空白 |
| `data.items[].flowData[].version` | 每项必填 `number`，默认值未定义 | 画布目录版本；不能代替画布快照顶层 `version` 保存基线 |
| `data.items[].flowData[].sessionList` | 每项必填数组，默认值未定义 | 列表中的会话目录；卡片入口不读取它，Studio 以当前画布快照为准 |
| `data.items[].flowData[].sessionList[].sessionId` | 每项必填 `string`，默认值未定义 | 列表中的会话 ID；卡片不拼入 URL |
| `data.items[].flowData[].sessionList[].name` | 每项可选 `string`，默认值未定义 | 会话名称；列表入口不使用 |
| `data.nextCursor` | 必填 `string \| null` | 非空时可继续请求；末页使用 `null` 的处理约定待真实服务确认，不推定总数 |

首页只请求首批三项，封面优先 `coverView.thumbnailUrl`，其次 `coverView.url`，失败显示占位；项目卡片按首画布直接进入 Studio。全部项目页搜索使用服务端 `name`，加载更多按 ID 去重后追加，重命名和删除更新当前已加载列表。画布旧入口、模板项目选择和旧项目面板需要完整集合，由 `listAllProjectPages` 逐页读取，离开时取消尚未完成的请求；旧的 `GET /api/projects` 列表调用已删除。项目详情和复制仍沿用现有接口；改名与删除已迁到上述资产服务新接口。当前可执行的项目写操作和卡片验证入口为上方所述的 `scripts/project-mutations-smoke.mjs`；首页三项、游标分页及服务端搜索仍需分别验证，不以写操作脚本代替。新分页接口尚未与真实资产服务联调，首批省略 `name/cursor` 和末页 `nextCursor: null` 需按服务端契约确认。

## 项目画布保存输入

`saveProjectFlow` 只接收已有画布身份和浏览器运行态，不创建第二张画布；项目创建接口已提供默认画布 ID，首次保存前必须加载其快照。

```json
{"id":"flow-demo","projectId":"project-demo","name":"画布","nodes":[],"edges":[]}
```

| 字段 | 类型、条件 | 作用 |
| --- | --- | --- |
| `id`、`projectId`、`name` | 必填字符串，ID 非空 | 默认画布、项目和当前画布名；`id` 缺失时拒绝保存 |
| `nodes`、`edges` | 必填 React Flow `Node[]`、`Edge[]` | 本地运行态，转换为独立版本的卡片包节点；空数组表示可删除全部节点 |

`baseUpdatedAt`、`allowEmptyGraphOverwrite` 和整图 `data: CanvasGraph` 不再进入资产服务写请求。`sceneCreationProgress` 不在四接口持久化范围，当前仅为页面运行态。具体请求示例见[画布卡片包](flows.md)。

当前浏览器回归 `scripts/project-card-studio-smoke.mjs` 使用组合后的 `nodeList[].data.nodes` 夹具和新的 `nodes/save` 回执：已有文本节点初次加载、打开关闭新建节点面板以及缩放视角后，均不发画布写请求；拖动结束后核对服务端夹具位置更新及工具栏没有保存状态元素，再进行项目改名与浏览器重新加载，确认节点位置恢复。项目改名写入前后各读一次快照；保存后的读取与改名读取分别计数，不混用项目版本和画布版本。

本次隔离生产预览的 8 个入口场景均通过；其节点与保存回执为浏览器脚本提供的夹具，真实资产服务版本语义仍需联调，尤其是节点与画布元数据写入前端 `+1` 与 Swagger 描述的差异。

## 源码与验证重点

- [项目页面](../../src/page/projectpage/ProjectManagerPage.tsx)、[项目卡片](../../src/page/projectpage/components/ProjectCard.tsx)、[默认入口](../../src/page/projectpage/ProjectDefaultEntryRedirectPage.tsx)、[画布选择](../../src/page/projectpage/projectCanvasEntry.ts)。
- [项目业务组件](../../src/page/projectpage/components/ProjectPanel.tsx) 保留在项目页目录，供画布工作区调用；项目页创建成功后仍按原时序重置画布 store 再导航。
- [项目原始接口](../../src/api/projects.ts)、[项目业务服务](../../src/lib/projects/projectService.ts)、[卡片包保存](../../src/lib/flows/cardBundleSave.ts)、[自动保存协调](../../src/page/canvaspage/CanvasApp.tsx)。
- 验证指定画布、空画布、归属切换、版本冲突、普通卡和组卡差量保存；四接口请求字段见[流程](flows.md)。

## 展示样式归属

项目卡片使用 16px 的横向三点图标，网格菜单位于信息区右下角，列表菜单位于行末中部。弹层右边缘与触发按钮对齐，最小宽度 132px。`ProjectCard.tsx` 与 `AgentConversationPanel.tsx` 继续组合现有 DropdownMenu，页面专用 `tc-pm__menu` 类不影响其他菜单。

网格、列表、断点与信息区尺寸统一见本文[项目目录参考图样式](#项目目录参考图样式)。项目封面优先读取 `coverView.thumbnailUrl`，其次 `coverView.url`；无图时网格展示原有浅灰占位与图片图标，列表展示 Design 的 `∞` 标识。URL 指定的焦点项目和键盘聚焦链接保留描边，卡片不新增多选或批量操作。项目资料库查看器及旧资产查询仍已移除。

## 统一组件实现

项目页的加载按钮使用 `AppButton`，带标签的输入和选择从 `src/components/form-fields.tsx` 取得；`ProjectCard` 的基础容器使用官方 Card。请求和忙碌关闭限制仍由原页面状态控制。

ProjectCard 直接组合 Card、Button 和 DropdownMenu；ProjectManagerPage 组合新建入口、弹窗和项目卡片，ProjectPanel 继续使用所需的 shadcn 组件。首页卡片保留官方 Card 的默认 ring 边界和圆角；项目网格卡片使用 Card 外壳，由页面样式设置边框、圆角与阴影，项目页焦点使用描边表达，浮层当前项目名称使用 text-primary / font-semibold；新建、重命名和单项删除保留各自请求及忙碌关闭限制。projectManager.less 限定项目页的控件尺寸与视觉外观，不修改共用组件源码。

共享规则见 [样式说明](../less-styles.md)。类型检查和 Mock 界面检查不代表真实后端或外部服务验收。


## 导入维护

ProjectDefaultEntryRedirectPage 移除未使用的 cn；Canvas 中无调用的项目服务导入删除，App 中未引用的 FlowDto 导入删除。项目服务实现、保存保护和路由正文不变。JSX 使用项目 react-jsx 配置；导入的引用分析及验证边界见 [开发与维护](../engineering/development.md#未使用导入维护)。


## 项目画布绑定契约

创建接口使用真实资产服务，响应结构以 `data.flowData[]` 下的画布和会话列表为准。首页、项目页和首次创建入口成功后调用 `uiStore.initializeCreatedProject`，从创建响应初始化项目和首画布运行态；完整回执不进入全局 Store，只用项目、画布 ID 进入 Studio；`createProjectForStudio` 校验这两个 ID，不在跳转前申请或绑定会话。Studio 自动保存只作用于已加载的默认画布；缺少项目或画布身份时不另建项目。项目卡片使用分页列表接口，Studio 画布读取使用 `/asset/v1/flows/{flowId}`；旧详情结构定义在 `src/api/projectChat.ts`。

“我的空间”的 Entity 与创作档案两处新建画布入口共用 `createSpaceCanvas.ts`，调用 `createProjectForStudio` 时显式提交 `name: "未命名项目"`，与首页及全部项目的无限画布入口一致；创建成功后使用回执中的首画布 ID，不打开命名弹窗，也不另建画布。该入口还会转换所选主体或创作档案、读取默认画布并按已读保存基线保存节点，全部成功后才进入 Studio。项目名称由创建请求指定，画布保存名称仍使用读取结果的 `flow.name`。转换或保存失败不删除已创建的项目，重试复用同一操作 ID 和已取得的项目身份；具体节点流转见[素材与 Entity 入画布](canvas-resource-flow.md)。

该入口的画布获取与保存目前属于前端预接入，所依赖的接口尚未就绪；创建、转换后的持久化与进入 Studio 后的真实回读不能视为已验收。后续契约确认和联调见[“新建画布添加”接口待办](space-skill-pages.md#新建画布添加接口待办)。

- 创建：`POST /asset/v1/projects`，请求 `{ "operationId": "019a6b7c-4d2e-7a91-8b35-c4d8e9a2f017", "name": "示例项目" }`，响应为 `{ code, message, data }`；接口层只组装这两个字段，不透传浏览器运行态。`operationId` 由 `src/lib/uuid.ts` 的 `createUuidV7` 按一次创建操作生成，同一次创建失败重试复用原值，新操作生成新值；其他业务的 `createUuid` 仍生成 UUIDv4。首页与全部项目的无限画布入口、我的空间的 Entity 与创作档案新建画布入口均显式提交“未命名项目”。
- 详情：`GET /asset/v1/projects/{projectId}`，返回项目及 `flows.items[].sessions.items[]` 目录，各级版本均为 `version`；`getProjectChatDetail` 再投影为页面 `canvases` 结构；查询返回稳定的画布与会话归属，不创建 Chat 会话。

创建响应示例（接口数据，不是浏览器运行态或持久化项目记录）：

```json
{
  "code": 200,
  "message": "请求成功",
  "data": {
    "id": "project-demo", "name": "示例项目", "version": 0,
    "coverAssetId": null, "coverUrl": null, "coverView": null,
    "createdAt": "2026-11-11T00:00:00Z", "updatedAt": "2026-11-11T00:00:00Z",
    "operationId": "019a6b7c-4d2e-7a91-8b35-c4d8e9a2f017",
    "flowData": [{
      "flowId": "flow-demo", "flowName": "画布 1", "version": 0,
      "sessionList": [{ "sessionId": "session-demo", "name": "新会话" }]
    }]
  }
}
```

有关联封面时，`data.coverView` 的非空结构示例：

```json
{
  "assetId": "asset-demo",
  "url": "https://example.invalid/cover.png",
  "thumbnailUrl": "https://example.invalid/cover-thumb.png",
  "availability": { "state": "pending", "reason": "处理中" }
}
```

| 字段 | 类型 / 条件 | 含义、默认值与约束 |
| --- | --- | --- |
| 请求 `operationId` | 必填 UUIDv7 字符串 | 本次创建的幂等身份；每次新操作新建，同名重试复用，无服务端默认值 |
| 请求 `name` | 必填非空字符串 | 项目名；首页与全部项目的无限画布入口、我的空间的 Entity 与创作档案新建画布入口固定提交“未命名项目”；服务端默认值未定义 |
| 响应 `code`、`message` | 必填 `number`、`string` | `code: 200` 为成功；错误文案来自 `message`，无前端默认值 |
| `data.id`、`data.name` | 必填 `string` | 项目唯一 ID 和当前展示名，无默认值 |
| `data.version` | 必填 `integer` | 项目版本；由服务端提供，不能替代画布版本 |
| `data.coverAssetId`、`data.coverUrl` | 必填 `string \| null` | 最新有效封面资产 ID 与可访问地址；没有关联资产时为 `null` |
| `data.coverView` | 必填对象或 `null` | 封面视图；无关联资产时为 `null`。对象包含 `assetId`、`url`、`thumbnailUrl` 字符串和 `availability: { state: string, reason: string }`；`state` 完整枚举未给出，不按示例 `pending` 限定 |
| `data.createdAt`、`data.updatedAt` | 必填 `string` | UTC ISO 8601 时间，分别为创建与最后更新时间 |
| `data.operationId` | 必填 `string` | 对应创建操作 UUID；重复请求可返回成功时冻结的响应，前端不校验回显 |
| `data.flowData` | 必填对象数组 | 本次创建的画布列表；当前只取 `[0]`，不检查数量 |
| `data.flowData[].flowId`、`data.flowData[].flowName` | 必填 `string` | 画布 ID 与创建时名称；`flowId` 与图标识一致 |
| `data.flowData[].version` | `number`，无默认值 | 创建回执中的画布目录版本；不代替读取快照后的保存基线 |
| `data.flowData[].sessionList` | 必填对象数组 | 每项包含 `sessionId`、`name` 字符串；当前只取第一张画布的第一条会话，不检查数量 |

接口层仅处理公共 `code/message` 成功或失败状态，成功后的完整 `CreatedProjectResponse` 交给调用方保存；不增加字段、数组、归属或操作 ID 一致性校验。TypeScript 只描述响应结构。

创建响应只在当前调用链消费，不作为浏览器运行态或持久化格式。画布自动保存不再包含创建项目和绑定会话路径；`pendingBindings` 继续保留会话绑定正文和结果。`currentProject` 直接使用回执的 `id/name/version`，`currentFlow` 从首画布的 `flowId/flowName` 初始化；其保存基线必须等画布读取接口返回，不能使用项目 `updatedAt`、`version` 替代。状态更新、改名同步和清理边界见[状态目录](../engineering/state-stores.md#项目创建响应与画布运行态)。

自动保存使用 `currentFlow.name`；首次创建项目后先进入画布读取默认画布，不以项目名覆盖画布名。创建响应中的 `flowName` 只用于初始化首画布名称；实际画布名称和保存基线由 `currentFlow` 承担。

旧详情响应示例（DTO 保留数组；旧中转入口使用此结构）：

```json
{
  "id": "project-demo", "name": "示例项目",
  "createdAt": "2026-11-09T00:00:00Z", "updatedAt": "2026-11-09T00:00:00Z",
  "canvases": [
    { "id": "canvas-a", "sessions": [{ "id": "session-a" }] }
  ]
}
```

| 新字段 | 类型与必填条件 | 含义、默认值及约束 |
| --- | --- | --- |
| `canvases` | 自动保存映射／详情必填数组 | 结构校验接受数组，已有项目入口要求唯一项；空数组禁止进入画布并返回项目页，多项报告绑定异常；字段缺失不能当作空数组 |
| `canvases[].id` | 必填非空 string | 后端画布 ID；不可带首尾空白，同项目不可重复，无默认值 |
| `canvases[].sessions` | 必填数组 | 后端会话绑定；当前页面要求恰好一项，不回退到创建接口 |
| `canvases[].sessions[].id` | 必填非空 string | 后端会话 ID；不可带首尾空白，同画布不可重复，无默认值 |

首页和项目页的已有项目卡片、新建项目入口以及旧项目链接都只携带项目与画布 ID 进入 Studio。Studio 以 URL 的两个 ID 读取当前快照，名称从 Router state 或快照恢复。URL 缺少会话 ID 时使用快照 `sessionList` 的首项；明确为空才申请并绑定新会话，随后用 `replace` 补齐地址。刷新已有完整 URL 直接使用原会话；URL 不再使用 `ownerType/ownerId/chapter/shotId`，已有画布保存继续使用原 ID 和画布版本。

Chat 不提供新建、关闭、重开标签；旧目录不读写、不迁移。项目面板显式切换、克隆后进入、删除当前项目之前只取消未发出的聊天准备，不等待聊天接口或中断服务端任务；项目操作失败时原 SSE 保持连接，成功切换后才按画布作用域拆除。删除项目自身仍由项目接口决定结果。路由导航不受聊天任务阻挡，刷新浏览器不会主动中断服务端任务；刷新保留 URL 中的后端会话 ID，缺少时按当前画布快照目录恢复；本轮不承诺跨设备运行恢复已验收。

## 创建与绑定异常处理

首页和全部项目的无限画布入口共用 [useCreateStudioProject](../../src/lib/projects/useCreateStudioProject.ts) 直接创建「未命名项目」，请求期间禁用入口并展示忙碌状态；成功后使用回执的项目和首画布 ID 进入 `/studio`。创建失败时两处均停留在原页面并恢复按钮。首页“最近项目”下方不展示错误文案，全部项目页仍显示接口错误。失败重试复用同一 UUIDv7；重试身份仅保存在组件 ref，刷新或重新进入页面后不会恢复。两处命名弹窗与名称草稿均已删除；Reel/Image 新页签入口、项目重命名与删除弹窗不变。Hook 按页面实例保存同步锁和请求参数，调用 `createProjectForStudio` 校验回执后再导航。项目页每次开始创建时清空上次错误，首页在导航前收起面板。

Studio 原有的[首建表单](../../src/page/canvaspage/panels/FirstProjectDialog.tsx) 也复用该 Hook，按去除首尾空格后的表单名称区分操作。相同名称的失败重试复用操作 ID，改名再提交会分配新 ID。成功后用 `replace` 导航，首页与项目列表仍使用普通导航。

首建弹窗沿用[项目重命名弹窗](../../src/page/projectpage/components/ProjectRenameDialog.tsx)的紧凑布局。桌面宽 400px，窄屏两侧至少留 16px，面板圆角 10px、内边距 22px，保留投影。面板背景和遮罩直接沿用[通用弹窗](../../src/components/ui/dialog.tsx)的默认样式，当前为白色面板和 10% 黑色遮罩。标题下直接显示 40px 高的输入框，移除说明段落和可见标签，通过 `aria-label="项目名"` 保留读屏名称。输入框默认显示「我的第一个项目」并自动聚焦，创建失败时在下方提示错误。

「创建项目」与[画布工具栏](../../src/page/canvaspage/components/CanvasToolbar.tsx)的「添加」按钮使用相同的背景色，默认 `violet-500`，悬停时为 `violet-600`。「去项目入口」保留 `violet-50` 浅紫背景，文字沿用次按钮默认深色。输入框聚焦边框和按钮焦点环仍使用 `violet-600`，错误提示保留原有警示色。

正常状态下，输入框与操作区间距 18px。两个按钮高 36px，间距 10px，靠右排列。输入框与按钮均使用 8px 圆角。项目名为空或仅含空白时禁用创建，提交时禁用输入框和两个按钮。弹窗无关闭图标，按 Escape 或点击遮罩均保留弹窗。

`validateProjectChatDetail` 校验项目 ID 与查询 ID 相符、各级数组确实存在、画布 ID 唯一；标识不可为空或带首尾空白。同时校验 sessions 数组和会话 ID；resolveCanvasChatSession 再校验唯一数量约束。无默认身份，无缺字段兼容回退。创建接口原始响应是 `CreatedProjectDto`，自动保存路径转换为 `ProjectChatDetail`；详情本身为 `ProjectChatDetail`，更新／改名仅为基础 `ProjectDto`。

已有项目详情的 `canvases: []` 仍是旧 `/projects/:projectId` 中转入口的异常绑定。首页和项目列表卡片使用分页列表：缺少 `projectId`、首画布 `flowId` 或会话目录无效时留在列表并提示；明确的空 `sessionList` 可进入 Studio。直达 Studio 缺少项目或画布 ID 时显示错误入口；快照归属不匹配或会话目录缺失时停止会话准备并提示。直接创建入口不处理旧详情绑定异常；画布节点编辑与执行协议保持不变。

验证入口：`src/api/acCanvas.test.ts` 和 `src/api/projectVersion.test.ts` 检查项目目录与快照协议；`scripts/project-creation-smoke.mjs` 使用统一 `version` 创建回执及 `projectData` 快照，隔离验证创建入口；当前会话申请时序由 `project-card-studio-smoke.mjs` 检查。端口可用 `WEB_BASE` 覆盖，不以隔离结果代替真实服务联调。



聊天会话入口优先使用 URL 中的后端会话 ID；未提供时读取当前画布快照的会话目录。浏览器隔离测试需拦截网络请求，不能把夹具身份当作真实服务已认可的身份。


## 单会话入口实现

`CanvasApp` 挂载 `useCanvasChatSession`。画布加载键只包含 URL 中的 `projectId/flowId`；先读取 `/asset/v1/flows/{flowId}`，要求快照归属与 URL 一致。URL 已带 `sessionId` 时，快照就绪后激活该会话并恢复历史；缺少时，快照目录首项直接复用，空目录调用 `ensureProjectChatSession`，目录缺失时报错。绑定完成后 `replace` 补齐 `sessionId`，不改变画布加载键，也不重新请求图。项目、画布、会话或登录身份变化清理当前窗口会话运行态；旧请求的迟到结果不得覆盖新身份。

不使用独立会话 GET 或浏览器目录。创建响应直接取数组首项；旧详情入口保留其目录校验。画布保存、历史分页和正在运行的任务保持原协议。

验证入口：`useCanvasChatSession.test.tsx` 覆盖缺少 URL 会话的准备、地址补齐后的激活、刷新复用、目录缺失和旧响应隔离；`project-card-studio-smoke.mjs` 在 production 预览检查首页及项目卡片跳转、刷新不重复申请会话、补齐 URL 后不重读图。`project-creation-smoke.mjs` 的创建回执夹具已更新为 `version` 和 `projectData`；实际运行边界见下方复查记录。

## 统一业务版本接口边界

资产服务的创建、分页、项目详情、会话绑定响应统一使用 `version`；类型为 `CreatedProjectDto`、`ProjectPageItem`、`ProjectPageResponse`、`AcProjectDetail` 和 `FlowSessionBindReceipt`。接口、Store、Router state、项目卡片及改删调用链均直接读取和传递 `version`。删除仅为版本改名而存在的两份 DTO／响应类型；分页直接返回 `response.data`，项目详情只投影目录。业务对象不再生成 `revision`、`projectRevision`，不做旧响应或旧路由字段回退。图格式和无关刷新计数不变。

会话绑定请求仍为 `{ operationId, sessionId, name? }`，回执 `version: number | null`；当前只消费身份字段。项目详情的 `version`、`flows.items[].version` 和 `flows.items[].sessions.items[].version` 均为必填 `number`，无前端默认值；目录投影只取 ID。项目改删响应的业务版本暂未被页面消费，不猜测回执内部结构。

画布读取只接受卡片包快照；画布元数据和节点改删已接入四个资产服务接口。旧 `/api/flows` 列表、整图保存、版本回滚与流程库已移除；Session 改删／分页、changes 和 operation 查询仍未接入。

定向验证入口：`src/api/projectVersion.test.ts` 检查真实 Axios 序列化的改删正文、零版本、新旧字段不混传、分页与目录的 version 直传、项目和画布版本隔离、无效及旧结构拒绝、改名回读保留 dirty 与画布保存基线；`src/lib/projects/projectService.test.ts` 检查创建时只初始化 version。浏览器验证使用更新后的 `scripts/project-card-studio-smoke.mjs` 检查卡片、新建、会话补齐与改名回读。均不代表真实后端联调。


### 业务版本只保留 version

本轮将项目基础类型、项目列表、创建绑定服务、UI Store、项目菜单操作、卡片 Router state、默认项目跳转、项目面板及 `CanvasApp` 的业务版本统一为 `version`。画布适配直接保留 `projectData` 及顶层画布 `version`，不再生成 `projectName/projectRevision` 适配字段；项目改名始终使用 `projectData.version`。每次写入前统一读取项目对象，成功写入后回读 `version`，不按版本有无分支，不自行递增。

Store 与路由只写新字段，不读取旧字段、不迁移旧 Router state。旧复制接口不在本轮迁移，复制结果没有 `version` 时保留未知状态，由原有快照加载／改名前补读取得版本，不从旧字段回退。`CanvasGraph.version` 不再创建或校验，已有服务端值原样保留；图外壳 `revision` 和所有无关刷新计数保持原义。旧 `/api/flows` 列表、整图保存、删除和版本入口已从当前画布调用链移除，卡片包写入见[流程](flows.md)。

本次涉及的大型 TSX 仅替换既有项目数据读取和传递，未新增状态源或独立界面职责，检查后不拆分原有组件，也不改变 DOM、事件、挂载和异步清理时序。

本轮验证（2026-11-14）：

- `npm run typecheck` 通过。
- `node node_modules/vitest/vitest.mjs run src/api/projectVersion.test.ts src/api/acCanvas.test.ts src/page/canvaspage/renameCanvasProject.test.ts src/lib/projects/projectService.test.ts src/api/client.test.ts`：5 个文件／54 项通过。断言分页、详情及 Store 只保留 `version`，画布对象直接保留项目与画布各自的版本；旧字段只在拒绝／不混传的负向样本中出现。
- `npm run build` 通过，仍有超过 500 kB 的分包提示。
- 在独占 `127.0.0.1:8917` 的 production 预览上设置 `WEB_BASE=http://127.0.0.1:8917/muse`，执行 `project-card-studio-smoke.mjs`：8 个场景通过，额外断言首页／项目卡片进入 Studio 的 `history.state.usr.project` 包含 `version` 且没有旧业务版本属性。
- 同一预览执行 `project-mutations-smoke.mjs` 通过，覆盖零版本改名、刷新后新版本删除、取消删除和改名失败重试；执行 `project-creation-smoke.mjs` 通过，覆盖首页／项目页创建重试、刷新恢复及无标识 Studio 错误入口。改名场景继续检查失败后补读版本、项目／画布版本隔离、未保存节点和视口保留。
- 脚本语法、`git diff --check` 通过；图文档、画布模板协议和无关刷新计数源码无改动。旧 `/api/flows` 未迁移。测试遵循原有忽略规则，不强制加入 Git；浏览器业务请求全部隔离，未联调真实后端；结束后关闭本轮预览。

## 项目改名中的版本透传

画布改名每次提交前统一读取 AC 项目对象，随后原样转交 projectData.version；不按版本有无或大小决定是否回读，也不校验、累加或清空版本。PUT 成功立即更新名称，再回读服务端对象；回读失败保留已保存名称，下次提交仍先读取。页面切换继续使用对象身份阻止迟到结果覆盖新页面，与版本无关。对应实现 renameCanvasProject.ts，回归覆盖 opaque／缺失版本透传、读取失败和页面切换。该读取不会加载节点或覆盖未保存画布。

### 无弹窗新建入口验证（2026-11-25）

首页与全部项目的无限画布入口固定提交「未命名项目」。`npm run typecheck`、`npm run build`、`node --check scripts/project-creation-smoke.mjs` 和 `git diff --check` 通过；构建仍提示部分分包超过 500 kB。独立 production 预览中运行 `node scripts/project-creation-smoke.mjs`，首页、项目页及无标识 Studio 共三个场景通过，覆盖无命名弹窗、精确请求名称、请求期间禁用且不提前导航、失败原地提示、复用 UUIDv7 重试、成功跳转及刷新恢复。脚本显式展开当前默认收起的 AI 对话后检查会话；首次运行停在旧的默认展开假设，修正后通过。构建和浏览器最初受沙箱 `spawn EPERM` 限制，获准在沙箱外执行后完成。

浏览器使用隔离模拟接口，未验收真实创建服务；本次未改变画布节点、转换或持久化协议，因此未执行节点模板接口核对。


## 2026-11-25 新建卡片统一

从 ProjectManagerPage 抽出新建区域，并删除 AgentConversationPanel 内重复的 CreateConversationCard。页面仍负责请求、创建状态和路由，ProjectCreateCard 只负责新建入口展示；按钮使用现有 shadcn Button，Reel/Image 原生 a 链接通过 buttonVariants 与 cn 按 Button 相同顺序合并样式，避免默认 padding／gap 覆盖卡片布局，保留 href、target、rel 与原生键盘行为。没有改动项目创建、会话接口或画布数据结构。

以下为新组件的浏览器属性，不属于服务端或持久化协议：

| 属性 | 类型 | 必填、默认与用途 |
| --- | --- | --- |
| viewMode | `'grid' \| 'list'` | 必填，跟随页面共用视图模式 |
| href | `string` | 可选；提供时渲染新页签原生链接，省略时为创建按钮 |
| label | `string` | 可选；链接提供产品专属无障碍名称，省略时使用可见文案 |
| busy | `boolean` | 可选，默认 false；创建期间禁用并展示加载图标与文案 |
| onCreate | `() => void` | 可选；按钮入口提供现有创建回调，链接入口不传 |

组件拆分检查：项目页面原有大组件中，本次只抽取职责明确的新建卡片，保留请求和弹窗协调；不重构其他区域或新建全局状态。scripts/project-agent-tabs-smoke.mjs 增加新建卡片及内部图标、文案的实际样式比对，并检查默认与悬停外观一致，原有新页签、搜索、分页及菜单回归保留。


本次实际验证：npm run typecheck、npm run build、node --check scripts/project-agent-tabs-smoke.mjs 与 git diff --check 通过。独立生产预览（WEB_BASE=http://127.0.0.1:8899/muse）运行 node scripts/project-agent-tabs-smoke.mjs 通过，逐项对比新建卡片及内部元素的尺寸、字体、颜色、间距和默认／Hover 外观，并回归新页签、搜索、重命名、删除及游标。开发服务执行时曾停在既有搜索回调检查，最终按脚本要求在生产预览完成回归；未修改搜索逻辑。构建保留既有超过 500 kB 的分包提示。浏览器请求使用隔离模拟接口，未验证真实服务创建或外部产品页面。
