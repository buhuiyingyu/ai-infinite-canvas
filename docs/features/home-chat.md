# 首页会话创作与画布交接

## 输入框工具栏文字

首页与画布 AI 对话共用[会话工具栏文字样式](chat.md#会话工具栏文字样式)。模式名称为 12.5px，模型名称和参数摘要为 12px，字重均为 600。仅模型名称使用系统字体。输入框占位文字、图标及参数内容不随此次字体调整改变。

## Chat 受理事件迁移（2026-12-17）

首页与画布统一读取 initial.data.request_id / run_id；只有 request_id 匹配冻结请求才完成受理和交接。homeChatEntryStore 与浏览器事务仍使用原有 requestId/runId，不改变其持久化格式。HTTP 200 不触发清空或导航，上传素材和首页重试边界沿用原实现。完整消息协议见 [Chat 三卡协议](chat-protocol-20261217.md)。

首页已有 Skill 胶囊后直接输入 `/` 即可打开三栏面板，无需空格；取消后从工具栏重开仍能正确替换该查询，行为与 AI 抽屉一致，见[胶囊边界查询](skills.md#紧贴-skill-胶囊的斜杠查询2026-12-17)。

首页 Skill 面板打开时独立保存本次替换范围；取消后回到正文、再从工具栏打开选择时，也会重新识别有效 `/查询`，确认后不残留触发斜杠。取消保留原文，焦点变化不覆盖已记录范围，原单选和撤销行为保留。实现与验证见[会话斜杠面板](chat.md#会话斜杠打开三栏-skill-面板2026-12-17)。

首页输入框已有 Skill 时，下方 Skill 按钮图标使用 `#7B5BFF`，hover 和展开面板后保持紫色，移除后恢复原色；仅由原 `selected` 控制图标颜色，其他交互不变，见[工具栏 Skill 选中颜色](skills.md#工具栏-skill-选中颜色2026-12-17)。

首页输入 `/` 与点击工具栏 Skill 按钮共用现有三栏选择面板，不再显示跟随字符的小菜单。`HomeChatComposer` 管理打开状态，`HomeSkillPicker` 接收受控的 `open`／`onOpenChange`；确认后替换本次查询并回焦正文，取消保留输入，原单选、模式联动、锁定和提交规则保留。AI 抽屉同步，节点保持原样；实现与验证见[会话斜杠打开三栏 Skill 面板](chat.md#会话斜杠打开三栏-skill-面板2026-12-17)。

首页 `HomeChatComposer` 的共用素材条、文档附件和正文素材标签均不再弹出内容预览或名称提示。图片、视频、音频及 Entity 的缩略图和原有样式保留，审核提示、单项移除、清空、输入锁、上传与画布交接流程保持不变。实现与验证范围统一见[引用区域关闭悬停展示](chat.md#引用区域关闭悬停展示2026-12-17)，画布历史消息同步关闭内容和名称浮层。

输入框上方 Entity 引用卡片的配色调整：首页 `ReferenceMediaStrip` 未传入 `auditByUrl`，实际使用 `ChatReferenceChip`，而非带审核详情的 `ChatEntityChip`。两条路径均为轻淡紫底 `#F7F5FF`、细边框 `#E9E3FA`、缩略图占位底 `#EEE9FC`；输入锁定时仍保持配色。当前所有引用区统一，包括历史消息及节点输入框：保持卡片 38px 高度，缩略图改为 36px 并去掉左侧内边距，贴合卡片边框内缘。名称和 Entity 文案、审核标记、移除行为不变；普通素材、正文胶囊和画布节点本体不受影响。

配色浏览器验证通过，范围与限制见[待发送 Entity 卡片淡紫配色](chat.md#待发送-entity-卡片淡紫配色2026-12-18)。

首页 `@` 候选同步采用[素材菜单紧凑间距](chat.md#-素材菜单紧凑间距2026-12-17)：Entity 为 20px 圆头像，图片和视频为 24px 圆角缩略图，普通单行候选分别为 32px／36px；媒体名称到右侧类型图标预留 12px。右侧显示 Entity 标签或素材类型图标，hover 与键盘高亮使用灰蓝底；分类间不显示横线，保留原有间距；保留原 240px 菜单宽度、下方优先定位及引用行为。

首页工具栏 `@` 打开的 `HomeEntityPicker` 与正文候选是不同入口。浮层宽 240px，采用白底无描边投影；列表行高 32px、圆头像 18px、图文间距 8px，名称为 13px 普通字重并展示 `@名称`，不显示描述及名称／描述 title 提示。标题保留“引用 Entity（角色 / 产品 / 场景）”，使用 11px 灰色；行悬停及键盘聚焦采用 `#F7F9FC`。列表最大高度 256px，保留请求取消、错误重试、空态及连续添加，描述字段不从接口或选择回调中删除。

首页 Entity 全来源查询（2026-12-18）：移除“我的资产／公共资产”切换，打开及重试仅发一次 `{ size: 20 }` 请求，不传 scope，由后端返回全部来源的结果，前端直接按返回顺序显示为一列。此省略来源的语义依据用户确认，`EntityPageRequest.scope` 同步改为可选，不扩展为 null 或新增枚举。`HomeEntityPicker.test.tsx` 的 4 项测试覆盖单次查询、无来源按钮、原序展示、连续添加、加载骨架、失败重试及卸载后的迟到结果隔离；`src/api/entity.test.ts` 同步检查请求封装不补 scope，显式 personal／system 仍正常传递。前者沿用既有 Git 忽略规则，后者已纳入版本控制。本次不涉及画布节点结构、转换或保存。

本轮验证：`node node_modules/vitest/vitest.mjs run src/page/mainpage/HomeEntityPicker.test.tsx src/api/entity.test.ts` 共 8 项通过；`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、UTF-8、相对链接和 `git diff --check` 检查通过。省略 scope 的后端行为依据本次用户确认，未运行浏览器验收、生产构建或真实接口联调。

加载骨架与悬停追加调整：`HomeEntityListSkeleton` 沿用现有 Skill 骨架的脉冲样式，按八行、每行 32px、18px 圆头像和单行名称条占位，替换可见“加载中”文案。初始即处于加载态，避免短暂出现空态；保留 `aria-busy` 和带中文名称的 `role="status"`，装饰占位不进入无障碍树，减少动态效果时禁用脉冲。首次打开及重试均使用同一加载状态，单次查询成功后直接展示返回结果；成功、失败后移除骨架。hover 与键盘聚焦背景改为截图中的浅灰 `#F7F9FC`，文字颜色不变。此前骨架调整的 4 项组件测试、类型检查和独立 Edge 检查通过，浏览器延迟目录响应核对八行 256px 骨架、减少动画、加载完成切换、浅灰 hover 与 320px 边界；加载截图为 `artifacts/home-entity-picker/loading.png`。未连接真实目录或重新运行生产构建。

紧凑列表验证：`HomeEntityPicker.test.tsx` 3 项通过，类型检查与差异空白检查通过。隔离 Edge 核对 240px 浮层、32px 行高、18px 圆头像、描述消失、灰蓝悬停、重复选择仍携带完整描述数据，以及 320px 视口边界；截图为 `artifacts/home-entity-picker/compact.png`。圆头像按浏览器实际半径检查，不依赖 `rounded-full` 被序列化为百分比。目录接口使用隔离数据，未进行真实目录或入画布联调；本次未修改节点协议或转换逻辑。

首页输入框的素材、Entity、Skill 胶囊统一采用[输入框引用胶囊样式](chat.md#输入框引用胶囊样式2026-12-17)，复用正文编辑器实现：素材白底小圆角、Entity 浅橙圆头像、Skill 浅紫及共用图标。Skill 完整展示名称，取消固定宽度省略，空间不足时自动换行；验证见[Skill 胶囊说明](skills.md#输入框-skill-胶囊2026-12-17)。仅调整行内引用展示，不修改上方附件条、正文内容、身份、范围、发送与画布交接。

进入或返回首页时不自动激活创作输入框。`HomeChatComposer` 为共用 `ChatReferenceEditor` 显式传入 `autoFocus={false}`，编辑器初始化后等待用户点击或通过 Tab 聚焦；主动使用 Skill 后回焦正文的行为保留。共用编辑器默认仍自动聚焦，画布 AI 对话沿用原行为，详见[共用正文编辑器](chat.md#共用正文编辑器)。

本次焦点调整验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`、UTF-8 编码检查和 `git diff --check` 通过。隔离 Edge 使用空目录接口夹具加载真实首页时，`page.goto` 等待 `domcontentloaded` 超时，未完成进入／刷新／返回首页及点击、Tab 的交互实测；未运行生产构建或真实后端联调。两处组件均约 55 行，仅调整既有初始化聚焦职责，无需拆分。

首页与 AI 对话工具栏左侧相邻按钮间距统一为 8px，取消模型与参数之间额外的左边距。间距与高亮背景见[工具栏等距与模型选项高亮](chat.md#工具栏等距与模型选项高亮2026-12-16)。

首页模型选择和生成参数弹层改为无外框、与模式菜单相同的两层投影，通过聊天共用组件同步至 AI 对话；内部控件保持原样；节点模型菜单、生成模式和参数弹层后续也同步无描边投影外框。实现与验证见[模型与参数弹层投影](chat.md#模型与参数弹层投影2026-12-16)。

首页素材与正文间距微调（2026-12-16）：仅在素材条出现时取消正文共用容器的 10px 顶部外边距，间距由 24px 缩为 14px。占位文案和光标一起上移，无素材状态、素材标签内部间距、正文高度和交互逻辑保持原样。验证为 Less 编译、作用域检查和 `git diff --check`；本次未另跑浏览器、类型检查或生产构建。

首页图片／视频／Agent 模式菜单与 AI 对话共用无外框、投影和文字样式，hover 为浅灰底，选中为浅紫底；隐藏勾选图标并保留统一右侧留白与选项间距；说明完整显示单行，弹层按内容撑宽，Agent 菜单项及模式按钮使用星芒图标。具体尺寸、色值、实现及验证见[模式菜单外观](chat.md#模式菜单外观2026-12-16)，不修改模式选择逻辑。

首页选中 `@` 素材后，若正文仍包含有效的 `/` 查询，交给三栏 Skill 面板；面板接管前的 Enter 不流入首页发送，具体规则见[会话斜杠打开三栏 Skill 面板](chat.md#会话斜杠打开三栏-skill-面板2026-12-17)。

输入框不可编辑时，内联素材标签及其名称、缩略图统一显示禁用鼠标，解锁后恢复原样式；共用规则见 [素材标签禁用鼠标](chat.md#素材标签禁用鼠标2026-12-14)。

@ 素材候选同步跟随本次触发字符，搜索时不跟随末尾光标；按用户最终要求只调整定位，保留内容高度与现有加载展示。实现与验证见 [@ 素材菜单跟随触发符](chat.md#-素材菜单跟随触发符2026-12-14)。

## 首页 Skill 内联选择（2026-12-14）

此前首页 `/` 使用锚定触发字符的 240px 小菜单；当前已改为工具栏现有的三栏选择面板，尺寸、定位与加载展示见[共用三栏面板](skills.md#首页与-ai-会话三栏选择面板2026-12-16)，节点原小菜单不变。

首页编辑器、底部轻量面板和目录／详情「使用」共用 `pickChatSkill`；已有选择删除后在当前光标插入，输入区无独立 Skill 行。工具栏应用后回焦正文，取消保持原文。首页提交沿用共用 `skillRefs` 构造器，提交和原请求重试保留同一范围快照，跳转画布不二次提交。

字段定义、交互、迁移边界及本轮验证统一见 [Skill 内联单选与范围](skills.md#skill-内联单选与范围2026-12-14)。

首页输入框上方使用独立创作标题，详见[首页创作标题](#首页创作标题)。

首页 Entity／Skill 入口图标调整（2026-12-16）：`HomeChatComposer` 将 Entity、Skill 依次放在模式按钮后、模型和参数按钮前；`HomeEntityPicker` 仅显示 16px Tabler `IconAt`，`HomeSkillPicker` 仅显示参考站同路径的分段括号与斜线 SVG。两处去掉可见文字，按钮为 32×32px、图标颜色 `#4A5160`，保留原有 `aria-label`（Entity／Skill）及 `title`（选择 Entity／选择 Skill）。只修改展示和排列，Popover、请求、选择回调、禁用条件、Skill 应用后回焦等逻辑保持原样，画布入口不受影响。两处现有入口职责独立，本次无新增状态或业务区域，不额外拆分组件。

本轮验证：类型检查、`git diff --check` 通过；隔离浏览器挂载实际首页组件，在 1440px／390px／320px 宽度下核对 Entity 在前、Skill 在后、无可见文字和 32px 按钮尺寸；鼠标可打开 Entity 列表，键盘 Enter 可打开 Skill 浮层，锁定后两者禁用。目录接口被隔离（Skill 使用错误态响应），未验证真实目录或选择后的业务提交，未运行生产构建。

## 首页输入框尺寸

`HomeChatComposer.tsx` 将首页创作区域居中并限制最大宽度为 880px，窄屏按父容器可用宽度收缩。`homeChatComposer.less` 将外框设为 181px 最小高度、18px 圆角，对齐用户截图和[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)的空白输入框；参考站实测最大宽 880px、圆角 18px，当前浏览器缩放下外框约 180.4px，按其 CSS 盒模型合计约 181px。

正文卡片通过 `flex: 1` 填满外框，并将工具栏置底；正文固定 86px、内部纵向滚动，长文本不改变外框高度。外框使用最小高度而非固定高度，素材条出现时仍可自然增高。正文卡片上下为 14px、左右为 18px 内边距，正文与占位文案的共用容器另有上 10px／下 6px 外边距及左右各 2px 内边距；正文滚动、素材扩展、上传及提交交互保留；首页专用底色、焦点及两个图标见下文，画布共用编辑器不增加首页尺寸或颜色规则。

两侧装饰在 `homeCreativeMaterials.less` 中按新的 880px 中央区域计算留白；创作区容器宽度达到 992px 时显示照片，达到 1038px 时显示色卡与胶片，仍分别保证侧翼至少 62px／85px、靠输入框一侧留出 19px。标题和输入框共用居中区域，侧栏切换由现有容器查询响应。

2026-12-15 历史验证（当时正文为 112px，当前改为 86px）：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与本次文件的 `git diff --check` 通过。独立 Vite／Edge 使用隔离接口检查 1669／1440／1280／1024／768／390／320px 七种视口：外框最大宽 880px、空白及 24 行正文时均高 181px、圆角 18px，正文保持 112px 并内部滚动，工具栏位置稳定且发送可用；标题间距仍为 24px，无横向溢出或装饰遮挡。1280px 侧栏收起／展开均保持居中及草稿；临时 DOM 占位验证素材区域加入后外框可增高，不代表真实上传或素材接口验收。报告与两种宽度截图位于本地 `artifacts/home-composer-geometry/`。首次检查等待开发服务 `networkidle` 超时，改按已有脚本等待编辑器就绪后通过，无页面脚本异常；未执行本轮生产构建、全量单测或真实后端提交。

### 首页输入框分割线

首页输入区与底部工具栏之间使用 1px 浅色分割线，颜色为参考站的 `rgb(26 29 35 / 5%)`。本轮按参考站实际 CSS 将线改为工具栏的上边框，设置 `margin-top: 4px`、`padding-top: 10px`，正文卡片底部内边距为 14px；移除原来紧贴按钮顶部的绝对定位伪元素。规则仅作用于 `homeChatComposer.less` 的首页范围。

正文区域按参考站设为 86px；上 10px／下 6px 外边距和左右额外各 2px 内边距统一放在正文与占位文案的共用容器上。正文卡片上下内边距 14px、左右 18px。正文距离顶部为 24px、文字距离左右为 20px（均不含外框边框）；分割线与工具栏左右留白为 18px。素材条左右同步 18px，原顶部 16px 保留。维持外框默认高度 181px，工具栏按钮之间的横向间距、颜色、图标及业务行为不变。长文本仍只在正文内部滚动，画布聊天样式不变。

本轮验证：参考站实测线下方至发送按钮为约 10.8px、按钮至外框底部为约 14.8px（分别含缩放后的 0.8px 边框），本地与其一致。隔离浏览器挂载实际首页组件，Agent／图片模式分别覆盖 1440px、390px、320px 视口：默认外框均高 181px，无横向溢出，发送按钮命中正常；24 行正文仍保持 181px 外框，正文 86px 高且内部滚动。顶部／左右留白实测与参考站一致（含缩放后边框：正文上方约 24.8px、文字左侧约 20.8px、工具栏左右约 18.8px）。Less 编译与 `git diff --check` 通过；未连接真实业务接口或另跑生产构建。

### 首页工具栏弹窗优先向下

首页模式、Entity、Skill、模型和参数弹窗均优先在按钮下方展示。前四个入口沿用通用 DropdownMenu／Popover 已有的 bottom 默认值；参数入口通过 `HomeChatComposer` 的 `parametersSide="bottom"`，经 `ChatComposerToolbar` 传入 `ChatComposerParameters.side`。参数组件默认仍为 top，画布聊天和节点调用方不传新属性时保持原方向。所有入口保留 Base UI 的碰撞避让，下方空间不足时允许自动翻转，不强制遮挡或移出视口。

本次仅增加既有展示组件的可选方向参数，菜单内容、选择、参数值、禁用、焦点及请求逻辑不变；没有新增独立业务区域，不额外拆分组件。验证：类型检查与 `git diff --check` 通过；隔离浏览器检查 1440×1000 下五个入口均为 bottom、距按钮约 4px；390×400 下参数弹窗仍可在有空间时向下。独立挂载未传 side 的参数组件仍为 top。窗口底部的临时夹具未复现 top 翻转，因此本轮不将极端边缘避让列为验证通过项；代码保留通用定位器原有碰撞处理，未增加强制方向或绕过避让。使用空目录／错误态夹具，未验证真实目录请求、未运行生产构建。

### 首页引用入口位置与模型参数背景

`HomeChatComposer` 通过 `ChatComposerToolbar.afterModeActions` 插入 Entity／Skill，首页顺序为上传、模式、Entity、Skill、模型、参数、发送；Agent 模式继续隐藏模型和参数。原 `extraActions` 仍位于模型参数之后，其他调用方不传新插槽，保持原顺序。按真实 JSX 顺序插入，键盘顺序与视觉顺序一致，不使用 CSS order，也不复制状态或事件。

模型参数所在 fieldset 添加 `data-composer-options` 展示标识，首页 Less 将其直接子按钮与模式按钮共用默认、hover、聚焦及圆角规则；不影响 Portal 中的模型选项、参数控件或画布入口。仅扩展既有工具栏展示插槽，无新增独立业务区域，不额外拆分组件。

此前首页模型与参数按钮之间的间距调整为 10px（历史记录，当前已统一为下述 8px）：在参数入口的 `margin-inline-start` 增加 8px，与工具栏原有 2px gap 相加；现由共用工具栏规则匹配 `data-composer-options` 下的参数按钮，首页与 AI 对话均生效，其余相邻间距和节点样式不变。沿用 `useChatToolbarOverflow` 根据实际 `scrollWidth` 收起文字的规则，不修改事件或菜单逻辑。本次间距微调通过 Less 编译和 `git diff --check`，未另跑浏览器检查、类型检查或生产构建。

本轮验证：类型检查、`git diff --check` 通过；隔离浏览器核对 Agent／图片／视频模式在 1440px／390px／320px 下的排列，Tab 依次进入 Entity、Skill、模型、参数。三个入口的默认白底、hover `#EEF0F4`、聚焦 `#F3F4F7`、聚焦 hover `#EBEDF2` 和 999px 圆角一致；参数浮层可打开，锁定后模型和参数均禁用。使用空模型目录展示夹具，不调用真实业务接口，未另跑生产构建或画布逐入口回归。

### 首页工具栏悬停和模式按钮背景

当前按钮规则已移至 `src/page/canvaspage/chat/chatComposerToolbar.less` 与 AI 对话共用，首页尺寸、正文间距和分割线仍留在 `homeChatComposer.less`。Skill SVG 提取为共用 `SkillIcon.tsx`。AI 对话仅同步现有按钮，不新增首页的 @ 入口；当前实现和验证见[AI 对话工具栏同步](chat.md#ai-对话工具栏与首页外观同步2026-12-16)。下段颜色及行为值继续适用，其中仅首页的作用域描述属于同步前记录。


`homeChatComposer.less` 仅在首页作用域同步参考站的工具栏效果：附件、Entity（@）、Skill 默认透明底，圆角 50%，可用时悬停背景为 `#E9EDF3`，图标保持 `#4A5160`。模式、模型和参数三个入口按钮采用相同的 999px 胶囊圆角，默认白底、悬停 `#EEF0F4`；输入框处于可编辑聚焦状态时，默认底色改为 `#F3F4F7`、悬停 `#EBEDF2`。发送按钮可用时悬停上移 1px，过渡 100ms，取消额外亮度滤镜，保留原渐变；禁用时不触发上移。未新增参考站中本项目 Agent 模式没有的模型／参数或灵感入口，也不调整图标、尺寸、间距、文案、事件及画布工具栏。

验证：从参考站实际 DOM、计算样式和 CSS 读取上述默认、悬停及聚焦值；隔离浏览器挂载首页工具栏，确认三个图标背景与圆角、模式按钮四种底色、发送位移及禁用不触发效果。Less 编译与 `git diff --check` 通过。本轮仅修改已有 Less 展示规则，未新增测试文件、未另跑类型检查或生产构建，未触发真实上传／发送请求。

### 首页光标与占位文案对齐

此前将 10px 顶部外边距单独加在 `.chat-reference-editor` 上，占位文案仍定位在外层顶部，造成空态光标比提示低 10px、左右起点也不一致。`ReferenceEditor.tsx` 仅为首页添加 `home-chat-reference-field` 类，将上下 10px／6px 外边距及左右 2px 内边距移到该共用容器；占位提示通过 `data-reference-placeholder` 定位到顶部 0、左右 2px，与正文首行共用起点。画布聊天与节点不添加首页类；不修改编辑器状态、输入、候选菜单或键盘逻辑。现有展示职责清楚，没有新增独立区域，无需拆分组件。

验证：类型检查和 `git diff --check` 通过。隔离浏览器覆盖 Agent／图片／视频三种模式、1440px／390px／320px 三种宽度，实测占位文案与正文首段的左侧、顶部坐标差均为 0；输入后提示隐藏，清空后重新出现且仍对齐。外框保持 181px、正文 86px，文字起点和工具栏位置保持原间距。本次未运行生产构建或真实业务接口联调。

### 首页输入框颜色与两个图标（2026-12-16）

对照参考站实际 DOM/CSS，首页最大宽度维持 880px、默认最小高度 181px、圆角 18px；默认背景改为 `#F7F9FC`，边框 `#E4E8EE`，阴影为 `0 1px 2px rgb(30 40 60 / 4%), 0 12px 32px rgb(30 40 60 / 6%)`。聚焦时变为白底、`#CFC3FF` 边框，以及 `0 0 0 3px rgb(123 91 255 / 8%), 0 10px 30px rgb(30 40 60 / 7%)` 光晕；内部卡片透明，不遮住底色。输入锁定时恢复默认外观。规则仅位于 `homeChatComposer.less` 的首页作用域。

首页附件图标使用参考站同路径的 Tabler `IconPaperclip`（16px、`#4A5160`），发送图标使用 `IconArrowUp`（18px）；对应按钮尺寸为 32px／34px。`ChatUploadButton.icon` 与 `ChatComposerToolbar.sendIcon` → `ChatSendButton.sendIcon` 是可选的展示插槽，由首页与 AI 对话展开态传入；未配置插槽的其他调用方继续使用上传和纸飞机图标，加载与停止图标不受替换影响。保留原按钮提示、禁用、点击回调和加载状态。没有新增独立界面职责或状态，沿用现有工具栏和按钮组件；不改其他图标、菜单内容、文字样式、工具栏间距或业务流程。

验证：类型检查通过。隔离浏览器直接挂载实际首页组件，1440px 宽时外框实测 880×181px，默认／聚焦／禁用颜色及阴影符合上述值；390px、320px 窄屏按父容器缩小，保持 181px 默认高度。检查附件和发送 SVG 路径与参考站一致，发送与文件选择各触发原回调一次，发送中仍显示旋转加载图标且按钮禁用。本次未真实上传或发送请求、未跑生产构建。

## 首页创作标题

`src/page/mainpage/HomeCreativeIntro.tsx` 独立负责输入框上方的创作标题及协作光标动效，由 `HomeChatComposer` 在原标题位置调用，不接收会话状态或事件回调。标题为“从一个想法，”“到一张无限画布。”“和 Aideaon Design 一起创作。”三行，前两行浅灰，末行深灰；蓝色细线选框包含四个圆形角标及 `Text · Display` 标签，两侧搭配 Tereza／AI 光标和绿色 `Ship it` 便签。参考图的红色外框是范围标注，不渲染；原 Logo 与单行标题被替换。

标题选框桌面宽 392px，受父容器宽度约束，与输入框水平居中，底部间隔 24px。字号随输入区容器宽度缩放，桌面最大 27px、行高 1.26；容器不足 800px 时隐藏便签并调整光标位置，不足 680px 时隐藏两侧光标，窄屏保持完整三行标题且不横向溢出。组件使用原生布局、参考站专用 SVG 光标与 Tailwind 工具类，独立导入 `homeCreativeIntro.less` 管理选框、标签、便签及动画。标题保留 `h2` 语义，选框角标、标签和协作光标使用 `aria-hidden` 与 `pointer-events-none`；便签是有中文可访问名称的按钮，独立支持拖动和键盘移动，详见[五个装饰模块区域内拖动](#五个装饰模块区域内拖动)。输入框、附件、工具栏、提交及 Skill 滚动定位仍由原组件负责。

动效与外观以用户提供的 [参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/) 当前页面 CSS／SVG 为依据：Tereza 为 11 秒 `ease-in-out` 循环，在 35%／68% 时分别位移 `(8px, -5px)`／`(-5px, -9px)`；AI 为 8 秒循环，在 44%／76% 时分别位移 `(-9px, 7px)`／`(4px, 3px)`，首尾均回到原位。动画只对光标和标签的整体应用 `transform`，标题、便签及输入框占位固定；仅在 `prefers-reduced-motion: no-preference` 下启用，减少动态效果时使用原静态位置。移动范围保持在已有留白内，沿用窄屏隐藏规则。

两个光标使用参考站 `viewBox="0 0 18 20"`、14×16px 的同一 SVG 路径，Tereza 为浅蓝填充深色描边，AI 为橙色填充白色描边；AI 标签保留原 `✦ AI` 字形。标签圆角 99px，内边距 3px 9px，字号 11px、行高 1.1。便签为 91×61px、3px 圆角、3° 倾斜、`0 6px 13px -5px #25442d32` 投影及原 `Ship it ✓` 字形；选框颜色为 `#087cc1`，标题前两行 500 字重、末行 600 字重，均采用原 .78 透明度。动画不改变圆角、颜色、图标尺寸或投影。便签支持区域内拖动，抓取时加深阴影并保持倾角。

### 两侧素材装饰

`HomeCreativeMaterials.tsx` 与 `homeCreativeMaterials.less` 独立负责街拍照片、VR 产品照、四色卡和双帧胶片。`WorkspaceHomePage` 在创作区容器内并列装配装饰层和 `HomeChatComposer`；创作区到最近项目标题的间距由外层容器统一设置为 52px，完整区域间距见[首页纵向间距](workspace.md#首页纵向间距)。编辑器的 ref、挂载顺序、输入及提交逻辑保持原样。容器查询以创作区实际宽度计算侧翼，兼顾侧栏展开与收起；侧翼至少 62px 时显示照片，至少 85px 时再显示色卡和胶片，低于阈值隐藏，不覆盖输入框或最近项目。

三张图片从参考站原路径保存到项目公开资源，按 `import.meta.env.BASE_URL` 加载，不依赖运行时跨站图片请求：

| 本地资源 | 参考站资源路径 | 用途 |
| --- | --- | --- |
| `public/home-creative/outfit.jpg` | `assets/fn-demo/outfit-out1.jpg` | 左上街拍照片，最大 115px 宽、-8° 倾斜 |
| `public/home-creative/vr.jpg` | `assets/demo/home-vr-silver.jpg` | 右上 VR 产品照，最大 142px 宽、7° 倾斜 |
| `public/home-creative/film.jpg` | `assets/skill-photos/st-film.jpg` | 右下双帧胶片，最大 115px 宽、-6° 倾斜，两格使用同图不同取景 |

左下色卡最大 97px 宽、7° 倾斜，使用原 `#687c93`／`#b8c6ce`／`#e6cdae`／`#a26750` 四色。照片比例、取景、纸片内边距、编号、3px 圆角、胶片 2px 圆角及齿孔均按参考站样式实现。普通纸片使用 `0 2px 3px #241c1412, 0 6px 12px -4px #382d2b33, 0 0 0 1px #40372a10` 投影，悬停上移 2px 并加深投影，过渡 160ms。四张纸片现为具备中文可访问名称和焦点提示的按钮，支持下述区域内拖动；图片仍使用空 `alt` 并禁止原生图片拖拽，其余留白不拦截输入操作。这些装饰不作为 Entity、业务素材或画布节点使用。


### 五个装饰模块区域内拖动

按用户确认的录屏交互，五个模块分属三个独立区域。`HomeCreativeMaterials.tsx` 管理左右区域，`HomeCreativeIntro.tsx` 管理便签区域；共同使用 `useHomeDecorationDrag.ts` 处理指针、键盘、位置和尺寸订阅，纯几何计算放在 `homeDecorationGeometry.ts`。沿用既有组件边界，不在首页页面堆叠拖动状态。

| 区域 | 模块 | 边界 |
| --- | --- | --- |
| 左侧留白 | 街拍样片、色卡 | 现有左侧翼；顶部为创作区顶部上方 8px，底部为输入区底部下方 14px，靠输入框一侧保留 19px |
| 右侧留白 | 产品摄影、胶片 | 现有右侧翼，与左侧区域共用上下边界及输入框安全间距 |
| 标题右侧 | Ship it 便签 | 左边界为标题选框右侧 8px，标题容器的上／右／下边各内缩 4px |

拖动使用主指针左键和 Pointer Capture；可移出按钮继续拖动，完整纸片到达区域边缘时限位。几何边界同时预留静止倾角、1.025 倍拖动放大和 2px 悬停上浮空间，以纸片本体为准，不把阴影或焦点环计入尺寸。相同区域允许重叠，按下或方向键移动时将当前项置顶，松手后保留叠放顺序。纸片拖动时转正、轻微放大并加深阴影，松手恢复原倾角；便签仅加深阴影。减少动态效果时取消纸片转正、放大、悬停位移及过渡，直接拖动仍可用。

五个按钮支持 Tab 聚焦，方向键移动 8px，Shift＋方向键移动 24px，同样限位和置顶。Escape 或 `pointercancel` 撤销当前拖动并回到该次起点；正常松手、捕获丢失、窗口失焦或页面进入后台时结束抓取并保留最后位置。尺寸变化使拖动边界改变时结束当前抓取并重新限位，避免继续使用旧边界。仅按钮设置 `touch-action: none`，空白区域仍可正常滚动；阻止装饰的原生 `dragstart`，不触发输入框文件上传。

以下状态仅属于当前组件挂载期间的浏览器运行态，不进入接口、画布、全局 Store 或浏览器存储。编辑正文、切换模式或 Skill 分类不会清除位置；刷新或通过路由离开首页再进入会恢复 CSS 默认排布。侧栏切换、附件增高及窗口变化由 `ResizeObserver` 重算边界，按区域内相对位置重排；窄屏隐藏时保留比例，恢复显示后重新限位。

| 运行态字段 | 类型与初值 | 用途 |
| --- | --- | --- |
| `position` | `{ x: number; y: number } \| null`，初始 `null` | 模块左上角相对所属区域的 CSS 像素坐标；可见时从 CSS 默认位置初始化 |
| `fraction` | `{ x: number; y: number } \| null`，初始 `null` | 可移动范围内的 0–1 比例，供容器尺寸变化后恢复位置 |
| `limits` | `{ minX: number; maxX: number; minY: number; maxY: number } \| null` | 容纳完整纸片的坐标范围；隐藏或区域不足时为 `null` |
| `active` | 当前模块、`pointerId`、抓取偏移及起点对象，初始 `null` | 单次拖动的临时上下文；结束或卸载时清理 |
| `topZ` | `number`，初始 `1` | 每个区域独立递增的局部叠放顺序，随组件卸载丢弃 |

2026-12-16 拖动验证：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与 `git diff --check` 通过；`node node_modules/vitest/vitest.mjs run src/page/mainpage/homeDecorationGeometry.test.ts scripts/home-decoration-drag.browser.test.ts` 共 2 个文件、5 项通过，其中 4 项验证完整外框限位、区域不足和比例恢复，1 项在隔离 Vite／Edge 中验证五个模块的四向越界拖动、旋转恢复、重叠命中与置顶、8／24px 键盘步长、Escape、捕获丢失、触摸移动、拖动中缩放窗口、正文和分类重渲染保留位置，以及 SPA 离开再返回和整页刷新复位。`pointercancel` 和窗口失焦以浏览器合成事件触发，触摸通过浏览器输入协议模拟，未验收触屏实机。

浏览器检查覆盖 1920／1669／1440／1366／1280／1024／768／390／320px 九种宽度、侧栏切换及隐藏后恢复，没有页面横向溢出或脚本异常；拖动未触发上传、素材转换或创建项目请求，正文仍可输入且发送按钮可启用。已检查重叠置顶及复位截图，记录位于本地 `artifacts/home-decoration-drag/`。测试文件遵循既有 Git 忽略规则；本轮未运行生产构建、全量单测、真实上传或后端提交。

2026-12-15 首轮静态标题验证：`npm run typecheck` 通过；独立 Vite 开发服务与 Edge 无头浏览器在 1669／1280／1024／768／390／320px 六种视口下检查三行标题完整、水平居中、24px 间距、装饰断点及无横向溢出，并验证正文可输入、发送按钮随正文启用，无页面脚本异常。现有本地 `homeChat.browser.test.ts` 的标题断言同步更新，但未执行该完整业务用例。

随后按参考站补齐动效与两侧素材后，`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 和 `git diff --check` 通过。独立 Edge 检查 1669／1440／1366／1280／1024／768／390／320px 八种视口，实际加载四张纸片中的三张原图，确认标签完整、页面不横向溢出、纸片不遮挡输入框；动画对象实测为 11000／8000ms，并在四个时间点检查标题、便签和输入框位置不变。悬停投影变化、减少动态效果时两光标无动画且纸片不位移、正文编辑及发送启用通过，页面脚本异常为零。另在 1280px 验证侧栏收起后四张纸片显示、展开后重新隐藏，标题继续居中，切换保留草稿。截图与测量记录在本地忽略目录 `artifacts/home-creative-intro/`，包含 `motion-materials-verification.json` 与 `sidebar-verification.json`。验证使用隔离业务接口，未执行真实后端提交或生产构建；本次未改动画布节点协议。

## 接收 Skill 库选择（2026-12-10）

`WorkspaceHomePage.tsx` 接收库页通过路由 state 传入的完整 `skillToUse`，等待 `useHomeChatComposer` 初始化运行态且解除输入锁后，调用现有 `useSkill` / `pickSkill` 选择并滚动输入区。每个导航 key 只处理一次，随后用 replace 清除该字段、保留其他 state；重复渲染及浏览器前进不会再次添加。普通首页导航不携带该字段，不改变现有输入。

选择保持单选替换、后端 disabled 禁选和媒体模式不兼容时切到 Agent 的既有规则，更新正文内联 Skill 和必要的模式，保留其他文字、素材且不自动发送；没有增加跨页草稿恢复。首页和库页均直接使用 `SkillList variant="home"`，共用封面缩放、阴影、按钮显隐、触屏和减少动态效果行为。首页按钮原地选择，库页按钮先跳转。范围页签、接口边界及路由字段表见[Skill 库交接说明](skills.md#库页两层导航与首页卡片交接2026-12-10)。

本轮类型检查、28 项 Skill 单测和 1 项独立 Edge 浏览器回归通过，覆盖实际首页接收、路由 state 清除、前进不重复添加、单选替换及正文保留；接口为隔离夹具，未验证真实后端或生产构建，完整范围见上述 Skill 库说明。

## 重试时间依据（2026-12-07）

`useHomeChatComposer.ts` 在持有原会话提交锁后、修改提交阶段或发送请求之前核对重试时间。浏览器待提交记录的 `createdAt` 是首次冻结请求时写入的数值毫秒时间戳，独立于接口消息时间；仅有限数值、不晚于当前时间且距当前不足 24 小时才能重试。等于 24 小时也视为超期，数值字符串不转换。

| 情况 | 行为 |
| --- | --- |
| 时间有效且未超期 | 沿用原 requestId、冻结载荷与创建时间重试 |
| 时间缺失、无效或晚于当前时间 | 提示“原请求时间无效，请进入项目核对对话记录”，不发送 |
| 记录不存在或距创建时间已满 24 小时 | 提示“原请求已超出重试窗口，请进入项目核对对话记录”，不发送 |

拒绝重试不修改或清除原请求、受理记录与时间，不补成当前时间、不生成新 requestId；继续保持受理不明时的交互锁。此处只保护业务重试窗口，不校验正文、展示字段或素材内容。`useHomeChatComposer.retry.test.tsx` 挂载真实 Hook，覆盖缺失、null、字符串、未来时间、期限边界、原事务保留及有效重试，网络与路由使用替身；验证记录见[恢复与重试保护](../engineering/development.md#恢复状态与重试期限保护2026-12-07)。

## 切换模型保留模式（2026-12-03）

首页继续复用 `useChatModelSelection`，与画布聊天、节点采用相同的手动切换规则：目标模型支持且可点时保留当前模式，否则按可见菜单顺序选首个可点模式，并同次替换目标层的 fixed/default 参数。重复选择不重置编辑值；素材变化仍沿用自动补选。完整规则、数据边界与验证见[模型切换说明](models.md#手动切换模型保留模式2026-12-03)。首页测试实际挂载 `useHomeChatComposer`，验证同模式保留、缺失回退及旧参数清理，不替换模型选择 Hook。

## 下划线协议迁移（2026-12-03）

首页上传 context 使用 project_id/canvas_id/canvas_name/session_id/is_canva，直接消费 result_data 中的下划线画布节点；首页选择与一次性交接直接使用目录 enable_audio。引用预览通过共用读函数处理两种审核标记，其他节点字段不回退驼峰。

当前字段表、结构示例、协议边界及验证依据见[画布 HTTP 下划线协议](canvas-http-protocol.md)。下方早期记录中的旧字段命名不再作为当前节点协议。

2026-11-30：画布 Entity 已切换为 `content.results`，同一主体每次转换得到新 node ID，可重复添加并独立引用；不匹配主体业务 ID、不兼容旧节点容器、不补字段或增加 Entity 业务校验。字段表、展示优先级、审核和验证边界统一见[Entity 新结果协议](canvas-entity-results.md)。主体库自身管理 DTO 与画布节点分开。

首页“引用素材”候选与节点、AI 对话统一以“Entity 主体”“添加参考”“音频”为分类标题，“添加参考”包含图片和视频；图片和视频在同一分类内按原顺序混排，空组隐藏，名称下不重复类型文字。搜索及键盘选择沿用同一分组顺序，真实素材类型与引用提交不变，详见[候选分类](chat.md#素材候选分类)。三入口共用灰蓝底、深色名称的悬停／键盘高亮及右侧类型标识，当前尺寸和配色见[素材菜单紧凑间距](chat.md#-素材菜单紧凑间距2026-12-17)。

首页图片、视频模式的模型按钮保留图标原色，图标本身无底色。展开菜单时入口也不变紫。列表与 AI 对话和画布节点共用系统字体、13px 模型名称和 11px 亮点标签，选中行使用浅紫背景，图标和名称变紫，详见[共用模型菜单](models.md#模型列表图标亮点与悬停描述)。

首页的模式、模型和参数触发按钮已恢复原有颜色和字重，复用 `ChatComposerToolbar`，不应用节点的灰蓝配色和正常字重覆盖；详见[模式、模型和参数入口配色](chat.md#模式模型和参数入口配色)。

首页通过 `ChatComposerToolbar` 复用参数弹层，参数标题与选项／时长滑块之间统一收紧为 8px，与节点、AI 对话同步；其余组间和选项间距不变，说明及验证见[生成参数线框按钮](chat.md#生成参数线框按钮)。

首页素材卡、正文引用及 @ 候选在缺缩略图时，统一读取节点类型图标配置，与 AI 对话和节点参考区一致；复用已有会话组件，不另建首页图标映射，详见[素材类型图标与节点一致](chat.md#素材类型图标与节点一致)。

首页工具栏为右侧发送按钮预留独立宽度，左侧上传、模式、模型、参数及扩展入口间距统一为 8px，空间不足时按实际宽度先收起参数摘要，再收起模型名称，最后处理其他放不下的按钮，始终保持单行；变宽时先恢复模型名称，再恢复参数摘要；Skill／Entity 触发器保留悬停提示与可访问名称，不改变列表内容；布局实现与验证边界见[输入工具栏发送按钮布局](chat.md#输入工具栏发送按钮布局2026-12-14)。

首页发送按钮经 `ChatComposerToolbar` 复用 `ChatSendButton` 的全圆外形、粉红到珊瑚红渐变及白色 `IconSend2` 纸飞机图标，与画布聊天、节点操作区一致；`homeChatComposer.less` 不再单独覆盖发送按钮圆角。首页仍传入 `sending=false`、`stopping=false`，由 `sendLoading` 控制禁用及加载圆环，不显示画布聊天运行中的方形停止图标。尺寸、发送锁定及加载反馈沿用原行为，配色与验证范围见[发送按钮统一外观](chat.md#发送按钮统一外观)。

首页发送加载期间沿用 `chat.locked` 锁定 `ChatReferenceEditor`：正文及引用名称置灰、不可编辑或删除引用，保留草稿直到原流程受理与交接；失败后的恢复和受理不明锁定沿用现有规则。与 AI 对话及节点共用的展示、交互与验证入口见[输入框加载时的统一锁定](chat.md#输入框加载时的统一锁定)。单独上传或 Entity 转换不扩大为正文锁定。

当前 Entity 请求统一发送完整节点，字段、来源、历史回显和验证边界见[Entity 完整节点链路](chat-request-payload.md#entity-完整节点链路2026-11-26)。

首页素材条的 Entity 名称与节点下方参考卡统一为 12px、600 字重、`#1A1D23`，下方 `Entity` 标识为 10px、400 字重、`#9AA3B2`。通过已有 `ChatEntityChip`／`ChatReferenceChip` 与 AI 对话共用，卡片尺寸、间距、缩略图、审核及移除交互保持原样；仅修改文字样式，不涉及节点数据和发送协议。

首页正文 @ 素材／Entity 标签与 AI 对话、节点输入框共用悬停样式：背景 `#F5F2FF`、边框 `#C9BFFF`，缩略图与名称间距 1px，图片及外框均为 4px 圆角，内部四向留白一致；默认外观和预览行为保留，详见[共用行内标签](chat.md#输入框--与引用素材同步审核显示)。

本文说明首页输入框、轻量 Skill／Entity 选择、即时上传、人脸审核图标，以及 Chat 受理后进入画布的单次交接。实现入口为 `src/page/mainpage/HomeChatComposer.tsx`、`useHomeChatComposer.ts`、`homeChatSubmission.ts`，恢复入口为 `src/page/canvaspage/chat/homeChatEntryRecovery.ts` 和 `useChatRunRecovery.ts`。

2026-11-25 素材发送复查：上传按钮和拖入共用 `upload`，图片／视频／音频的完整 `uploadResult` 与 Entity 的完整节点均在 `prepareHomeChatRequest` 进入 museAssets，保留加入顺序。`useHomeChatComposer.test.tsx` 新增三类媒体分别与 Entity 混合发送的回归，验证主图、多视图、扩展字段、未 @ 素材、网络失败保留、同 requestId 原样重试及受理导航前后载荷不变；首页该文件 13 项通过。未发现首页额外漏传，无业务改动。全入口清单及在线接口限制见 [Chat 素材路径复查](chat-request-payload.md#2026-11-25-全部素材进入会话路径复查)。

首页图片／视频模式复用[素材驱动的模型选择](models.md#素材驱动的自动选择)：素材数量或类型变化时优先当前模型的可用全能参考，再按同类型模型 list 查全能参考，最后按模型／模式 list 兜底；手动选择保持到下次素材变化。上传占位和成功引用按 key 只统计一次，失败上传仍阻止发送；每个 Entity 按一张图片同时计入图片数量和素材总数，主图／多视图不展开；文本、Skill 不计入媒体数量。模型与模式不适用时只置灰，保留既有素材限制说明；图片／视频类型没有可用组合时也不可切换，Agent 不参与模型限制。组合变化才重建目标层默认参数；发送按钮与 Enter 共用校验，原请求重试沿用已冻结载荷。

## 页面与交互

首页输入框的默认外框使用项目中性灰 `var(--border)`（当前为 `#e4e4e7`），线宽为 1px，保留原有 20px 圆角；聚焦时仍使用 `var(--ring)` 提示，提交锁定时保持灰色。样式仅在 `src/page/mainpage/homeChatComposer.less` 的首页外框生效。

首页通过 `ChatComposerToolbar` 复用参数弹层，与 AI 对话和画布节点共用字号、字重及配色。选项默认白底浅灰线框，选中后使用紫色文字、紫色线框和浅紫底。比例按钮高 54px，上方图标与下方文案同步变色。详细数值见[生成参数线框按钮](chat.md#生成参数线框按钮)。

首页输入框的空白提示随当前模式即时切换，富文本编辑器和备用文本域共用 `HomeChatComposer` 的同一份 `placeholder`。这些文案仅为空态提示，不写入草稿或发送正文，切换模式保留已输入内容；画布聊天文案沿用原规则。本次只在现有首页组件内按模式读取文案，没有新增独立界面职责。

| 模式 | 默认提示文案 |
| --- | --- |
| Agent | 说说你想做什么，比如：给这款智能手表做一支 15s TikTok 广告，突出续航和运动监测 |
| 图片 | 描述你想生成的图片画面，输入 @ 引用 Entity |
| 视频 | 描述你想生成的视频画面，输入 @ 引用 Entity |

2026-11-27 Entity 单列表验证：`npm run typecheck` 通过；`HomeEntityPicker.test.tsx`、`src/api/entity.test.ts`、`EntityCatalog.test.tsx` 共 18 项通过，覆盖首页按我的／公共资产切换传 `scope` 和 `size: 20`、移除主体分类及分页、跨来源保留选择与取消、旧请求取消与迟到响应隔离、失败重试、空态和卸载取消，以及共用主体目录原有查询行为。首页组件测试仍受仓库忽略规则管理，未强制纳入 Git；本轮未执行浏览器视觉检查、生产构建或真实后端联调。

首页在项目区域上方显示独立的 `HomeCreativeIntro` 创作标题。输入区直接复用画布的 `ChatComposer`、`ChatReferenceEditor`、`ChatComposerToolbar`、`ReferenceMediaStrip`、`ChatSkillToken` 和模型选择 Hook。首页新草稿默认 Agent；模型、能力、参数类型和 Skill 选择规则沿用画布；模式切换保留已选 Skill，业务适用性仍由 Chat 接口校验。`WorkspaceHomePage` 持有同一个 `useHomeChatComposer` 控制器，传给输入区并连接首页 Skill 卡片，避免建立第二份选择状态。

`HomeChatComposer` 通过 `ChatReferenceEditor` 使用[共用正文编辑器](chat.md#共用正文编辑器)，沿用 `belowCaret` 指定的 240px 下方优先菜单与简短空状态。首页的 `tabId` 仍隔离草稿和编辑历史，锁定、提交与受理后交接仍由首页控制。

- 首页输入区提供命名宽度容器 `chat-drawer`。模式按钮保留原有 680px 文字／图标切换；模型名称与参数摘要改由工具栏实际宽度决定，先收起参数、再收起模型，变宽先恢复模型，不再跟随同一 680px 断点。所有触发按钮保留可访问名称和点击菜单。Agent 模式沿用共享规则，不展示图片／视频专属模型参数。
- 首页输入区仅保留一层连续圆角外框，同时包住已加入素材条和下方正文、工具栏；内层正文卡片不显示线框，外框自身不设内边距，素材条与正文卡片之间不留容器间距。素材条顶部为 16px、左右为 18px 内边距，与工具栏左右对齐，底部为 0；有素材时，通过 `.tc-ai-chat__refs + .tc-ai-chat__composer .home-chat-reference-field` 将正文容器顶部外边距从 10px 改为 0，素材到正文的布局间距从 24px 缩小为 14px；无素材时仍保留原来的顶部间距。无素材时不渲染素材条，因此不额外增加顶部空白。正文卡片上下为 14px、左右为 18px 内边距，聚焦色及光晕见上文“首页输入框颜色与两个图标”。工具栏上边框下留 10px，正文固定为 86px 高度，共用容器上下外边距为 10px／6px、左右内边距各为 2px，内容超出时仅编辑器纵向滚动，不推移工具栏或下方最近项目；内容未溢出时无滚动条。滚动条直接沿用 [全局滚动条样式](../less-styles.md#全局滚动条)（8px 宽、浅灰滑块、透明轨道），首页不再覆盖宽度、颜色或悬停样式；连续长文本沿用共享编辑器的自动换行，不提供横向滚动。实现位于 `src/page/mainpage/homeChatComposer.less`，不新增滚动状态或组件。素材增多仍自动换行并撑高外框，画布聊天输入区仍沿用原有高度与滚动规则。文件拖入热区仍为内层输入卡片，不扩展到素材条。
- 首页与画布对话框共用 `ChatComposerModeMenu`，三项说明分别为图片“只用图片模型，生成单图 / 组图”、视频“只用视频模型，一句话或参考图出片”、Agent“拆解需求、规划分镜，自动跑完整条流程”。图片和视频仅在共用画布配置目录进入 `ready` 后可选；当前目录同时等待 `/canvas/config/models`、`/canvas/config` 和 `/canvas/config/node-templates` 三份成功响应，加载中或失败时媒体选项禁用，Agent 仍可选。模式值与请求结构不变。
- 输入框下方不展示上传、准备会话或发送中的进度文字；保留已有审核图标、上传状态、失败说明及重试入口。上传期间正文、模式、模型参数、Skill／Entity、素材移除、文件按钮与输入卡片拖入仍可操作，只有发送禁用；提交和受理不明期间继续锁定输入。
- 模式按钮后、模型和参数按钮前按 Entity、Skill 顺序显示两个纯图标按钮，分别使用 @ 与分段括号斜线图标，保留无障碍名称和提示。Skill 按钮优先向下展开与 AI 会话共用的三栏面板，桌面约 720×400px，顶部搜索、左侧接口分类、中间技能列表、右侧 16:9 封面与简介；鼠标移入、点按或键盘聚焦列表项立即切换预览，移到右侧保留当前内容，点击“使用技能”才加入会话、关闭并回焦正文。`HomeChatComposer` 将当前 `selectedSkills` 传给 `HomeSkillPicker`，以恢复当前技能预览。搜索、分类、分页及确认规则见[三栏选择面板](skills.md#首页与-ai-会话三栏选择面板2026-12-16)。
- 首页提交期间，`WorkspaceHomePage` 暂停向 `SkillList` 传入 `onSelect`，卡片不渲染“使用”或“已使用”按钮。其他时间按钮在桌面悬停或键盘聚焦时显示，触屏常显。服务端标记 `disabled` 的条目及输入锁定时不可点。点击后调用输入区现有 `pickSkill`，新 Skill 替换原 Skill，正文内只保留一个 `ChatSkillToken`，以 `/ Skill 名称` 展示且不带封面，长名称单行省略；已选卡片显示不可重复点击的“已使用”，标签的关闭按钮仍可清除。成功选择后把输入区滚入视野，系统要求减少动画时不平滑滚动。卡片列表使用完整目录查询条件，具体可选状态取该列表返回的 `disabled`；媒体模式不兼容时共享选择逻辑切至 Agent。
- 首页 Entity 浮层取消“我的资产／公共资产”切换，统一展示后端返回的主体列表。打开和重试只调用一次 `POST /asset/v1/entity/canvas/page`，请求体为 `{ size: 20 }`；省略 scope，由后端查询全部来源。直接展示 `data.items` 并保持服务端顺序，不按来源拆分请求、拼接或重排；空页允许省略 items。不发送 entity_type、query 或 cursor，不读取分页元数据、不提供续页入口，保留首批 20 条的分页大小；全部来源不等于加载全部分页。请求失败展示错误与重试；重试和卸载取消旧请求，迟到结果不覆盖当前列表。点击条目仍传递完整原始主体，浮层保持打开，允许连续添加同一主体。浮层为 240px，窄屏最多视口减 24px，列表最大高度 256px；具体样式见上文。继续由 `HomeEntityPicker` 管理浮层、`HomeEntityList` 管理查询和列表，无新增独立界面职责，不额外拆分。仅调整首页目录查询与分类展示，不改画布／空间页的显式来源筛选、主体转换或画布节点协议。
- 首页正文及占位行高统一为 24px，所有行内素材框含边框高 24px，缩略图与操作容器为 20px，无上下外边距、左右各 4px，与同一行普通文字垂直居中。Entity 引用标签不显示 `E` 角标，与 AI 对话及节点提示词共用 `src/page/components/reference-editor/ReferenceToken.tsx`；缩略图、名称、审核状态及引用范围保留；输入框内的 @ 标签取消 X，改由既有键盘或选区操作删除。名称复用 `ChatReferenceName` 的宽度限制，纯数字或长数字尾号超过可用空间时同样显示省略号，避免覆盖审核图标。当前 24px 对齐的桌面／窄屏及删除撤销验证见[共用行内标签](chat.md#输入框--与引用素材同步审核显示)。
- 首页 `@` 候选按触发字符定位、优先下方展开；`/` 候选锚定查询起始触发符，优先下方、空间不足时翻转并限制高度。两者使用 Portal。`@` 的“引用素材”和 `/` 的 Skill 候选浮层统一宽 240px，窄屏最多为视口宽度减 16px，顶部不再展示快捷键提示文案，实际键盘选择、确认、关闭与分页操作保留；Skill 名称和描述均单行显示，超出剩余宽度时用省略号截断，悬停可通过 title 查看完整文字。画布会话及节点的 `/` 菜单同样跟随触发符并优先上方展开；`@` 也按本次触发字符定位，继续使用内容高度，不增加骨架屏或延迟。`@` 没有可引用素材时仅显示“暂无可引用素材”，不展示“请上传或从画布添加到会话框”；已有素材但搜索无结果仍显示“无匹配素材”。`@` 只引用已成功加入本会话的素材；UTF-16 范围、键盘选择、输入法和原子标签沿用共享编辑器；同名素材按列表中的同名组顺序编号，仅正文标签和已 @ 的提交引用使用编号名，附件条及候选保留原名，规则见[聊天引用](chat.md#同名引用的展示与发送边界2026-11-26)。
- 选择文件立即上传，成功显示真实节点派生的引用。上传批次可以并行加入，项目／会话准备共用同一进行中的请求；准备失败后可重试，已创建项目沿用原身份。Entity 转换也可与上传并行，同一 Entity 在途时不重复转换。任一上传批次或 Entity 转换未结束、或存在上传失败项时禁止发送；上传中移除条目只影响当前草稿，迟到成功结果不再加入会话，也不隐式删除服务端资源。失败项保留在原位置，只显示感叹号图标，悬停或键盘聚焦时展示失败原因，可移除但没有会话内重传入口。失败原因不额外铺在卡片下方或作为上传操作的全局错误重复展示。上传占位、成功素材与 Entity 按用户加入时的顺序展示，异步成功或失败不改变位置；同一顺序用于素材编号和待发送引用。PNG／JPEG／WebP／MP4／MP3／WAV 复用 `CHAT_MEDIA_UPLOAD_POLICY`，单个图片 30M、视频 50M、音频 30M；任一文件超限则整批不发上传请求，单位与边界见[公共媒体上传](../engineering/media-upload.md#场景规则)。文本附件仍不支持，需粘贴正文。
- 文件可拖入首页输入卡片的整块外框（包括正文及下方工具栏），进入时显示“松开以上传素材”，离开或放下后隐藏；附件条、标题和页面其他区域不接收拖入。放下与左下角上传按钮共用 `chat.upload`，多文件、格式校验和上传失败反馈保持一致；正在上传仍接收下一批文件，提交锁定时不接收。上传按钮仍提供点击和键盘操作入口。
- 发送从开始准备项目／会话到等待 Chat 受理期间，正文和工具栏不可操作，“最近项目”标题与箭头组成的查看全部链接、新建入口和已有项目卡片均不可点击或聚焦。最近项目整区显示禁止光标，悬停无高亮或位移动效。发送按钮禁用并显示单个旋转图标（`aria-busy=true`）。`useHomeChatComposer.submitting: boolean` 默认 `false`，只属于组件内存状态，不进入接口、全局交接标识或持久化数据；原请求重试同样设置加载态，单独上传／转换 Entity 不触发发送加载态。加载结束后最近项目恢复交互。审核失败或明确拒绝后结束加载并恢复编辑；受理不明仍保留原有输入锁与“重试原请求”入口。

以下为首页 Hook 的浏览器运行态，不是接口字段或持久化格式：

| 字段 | 类型 | 默认值 | 用途与约束 |
| --- | --- | --- | --- |
| `uploadingCount` | `number` | `0` | 在途上传批次数，每批开始加一、结束减一；与附件条的单文件 `uploadStatus` 分开，未归零时禁止发送 |
| `preparingEntities` | `number` | `0` | 在途 Entity 转换数；转换不锁输入，未归零时禁止发送 |

同步的 `uploadsInFlight` 引用与 `entitiesInFlight` 集合在 React 状态提交前阻止同一事件轮次的发送竞态；后者按每次添加操作计数，同一主体的重复点击分别转换为新节点。上述运行态不进入 Chat 接口、画布节点或持久化数据。

页面、选择器及异步控制器分别承担明确职责。大体积画布主页面仍按路由懒加载；首页只引入共享输入和素材能力。

## 输入区素材卡

2026-12-17 当前验证：`scripts/home-chat-delete-lock.browser.test.ts` 单独运行通过（1 项）。真实首页在提交中和受理不明时保留两张素材卡，悬停不出现内容或名称浮层、无原生 `title`，移除和清空入口均未挂载；明确拒绝后恢复删除及清空，正文保留。并行 Vite 时首次导航超时，独占启动后通过；业务 API 与素材使用隔离夹具，未连接真实生成服务。共享编辑器及历史消息的验证见[引用区域关闭悬停展示](chat.md#引用区域关闭悬停展示2026-12-17)。

2026-12-14 历史首页 Edge 回归通过（其中预览断言已由本次关闭预览验证替代）。提交中和受理不明时，输入框均为只读，悬停仍可预览两张图中的素材，单项删除与清空按钮的 DOM 数量均为 0。重试收到明确拒绝后恢复编辑，实际点击单项删除、再点击清空，素材数量从 2 降至 1 再降至 0，正文保留。已查看 `artifacts/home-chat/` 下的 `delete-submitting.png`、`delete-uncertain.png` 和 `delete-unlocked.png`。本次使用隔离素材及接口，未调用真实生成服务。

首页删除入口的浏览器检查使用 `node node_modules/vitest/vitest.mjs run scripts/home-chat-delete-lock.browser.test.ts`。脚本启动本地 Vite 和无头 Edge，在首页草稿放入两张已就绪的参考图，点击发送并暂停隔离接口响应，再模拟受理不明、重试后明确拒绝。检查正文的 `contenteditable`、悬停无内容及名称浮层、单项移除和清空按钮的实际数量，并在恢复编辑后操作两个按钮，核对正文保留。测试脚本按仓库规则仅保留在本地，业务请求均由浏览器拦截。

素材末尾的 `×` 悬停提示「清空所有引用」，调用 `useHomeChatComposer.clearReferences`，清空当前首页的媒体、Entity、文档及正文引用绑定，保留正文文字、Skill 和项目／会话身份。输入锁定时隐藏单项移除和清空按钮，恢复编辑后重新显示，空列表不显示；不删除画布节点和服务端素材。清空同时移除上传排序身份并清空上传占位，迟到上传不能再加入；局部 `clearVersion` 引用为 number、初始 0，每次清空递增，使清空前启动的 Entity 转换结果失效。它只属于 Hook 内存，不是请求或持久化字段；在途计数仍由原异步 finally 收尾。素材减少触发原有模型计数联动，不新增模型选择规则。

输入框可编辑时，右上角单项移除按钮在桌面端仅悬停对应素材或卡内键盘聚焦时显示，隐藏时不响应鼠标命中；触屏常显，清空所有引用和 Skill 的关闭按钮保持原样。单项按钮同步使用 60% 不透明度黑色背景（按钮悬停为 80%）、无常态边框及 10px 白色删除图标，审核图形向右下移动 4px，具体尺寸及测试见[会话素材展示](chat.md#输入区素材卡与消息标签)。本次首页控制器 15 项测试通过，新增回归验证正文／Skill 保留、混合素材清空，以及迟到上传和 Entity 转换不重新出现。

Entity 图片本身与容器同时固定为 32×32px，居中裁切并限制溢出，竖图不会伸出卡片；审核标记保持原行为，内容和名称悬停浮层均关闭。横竖图的实际尺寸与边界已通过共享组件浏览器检查，详见[缩略图约束与验证](chat.md#输入区素材卡与消息标签)。

首页由 `HomeChatComposer` 向共享 `ReferenceMediaStrip` 传入 `card`，图片、视频、文本引用和音频以 38×38px 方卡展示；Entity 为高 38px 的左图右名称／`Entity` 卡片，缩略图 32×32px。审核标记定位在缩略图右下角，移除按钮位于卡片右上角；素材顺序、上传状态、锁定及删除逻辑保持原行为，悬停不弹内容或名称。此处文本指已有文本引用的展示能力，不新增首页文本文件上传入口。具体样式参数、验证及消息标签的范围区别见[输入区素材卡与消息标签](chat.md#输入区素材卡与消息标签)。本轮首页控制器 14 项测试通过；浏览器检查使用共享素材组件的隔离页面，没有连接首页真实上传或转换服务。

## 提交顺序

[useHomeChatComposer](../../src/page/mainpage/useHomeChatComposer.ts) 在每次发送、每批上传和每次主体转换开始时调用 `captureOperation`，分别记录当前页面的取消信号和登录版本。异步回写前同时核对取消状态、用户 ID 和 `sessionVersion`，同一账号重新登录也会让旧操作失效。上传仍按条目身份过滤已移除的素材，主体转换仍检查清空版本，发送独占锁与并发准备计数各自管理。

1. 首次上传或发送时创建项目、读取默认画布快照并准备绑定会话。成功的项目／会话身份在首页组件内存中复用；会话步骤失败不重新创建项目。选择 Entity 时先按真实业务 ID 转换，尚不修改画布。
2. 上传请求传 `is_canva: true`。[上传服务](../../src/lib/assets/mediaUploadService.ts) 将 `upload_result` 响应的 `data.items[].result_data` 交给浏览器运行态的 `media.canvasGraph`，首页读取其中的 `nodes`。Entity 读取转换响应的 `data.nodes`。两类素材均经 `projectUnplacedCanvasResourceNodes` 校验并准备引用，暂不安排画布位置。首页传入空节点集合，避免混入上次打开的画布布局。
3. 点击发送时冻结正文、Skill、模式参数、引用和完整节点。`planChatReferenceNodes` 将全部新增素材节点整批交给 `layoutCanvasBatch` 居中排布一次。首页没有 React Flow 视口时使用默认锚点，按双列、列最大宽／行最大高及 80 单位间距排列，避免逐项计算把图片及多个 Entity 放到同一坐标；已有画布引用仍复用原节点。布局仅进入待落图运行态的 `position`，服务端 `data.graphNode` 原坐标及素材字段保留。直接保存提交事务并调用 Chat，待落图节点沿用准备结果。
4. 首页冻结与提交持有和画布相同的会话原生锁，防止其他窗口同时改写恢复记录。HTTP 200 仅代表事件流已打开。只有 SSE `initial.data.request_id` 等于本次请求，才记录真实 `runId`，设置全局内存交接标识，并导航到 `/studio?projectId=…&flowId=…&sessionId=…`。
5. 画布快照和目标会话就绪后自动展开 AI 抽屉。原有 `useChatRunRecovery` 在同一串行恢复链路中轮询 context，不另起并发初始化查询。每次未找到后等待 1 秒，总截止时间 60 秒；请求异常立即停止并展示“重试同步”。
6. 查找 `role: user` 且 `id === runId` 的消息。用户消息 ID 是服务端 runId，不是客户端 requestId。必要时通过 `nextCursor` 翻页；活动运行始终取该次最新页的 `activeRun`，旧页不能覆盖。
7. 对照 context 中 `museRefs` 的节点 ID／类型与已冻结提交快照。通过后调用现有 `materializeChatReferenceNodes`，把完整服务端节点加入画布；不从正文、外层素材回执或空白模板拼造结果。等待 CanvasApp 的串行 `silentSaveProject` 完成并确认画布不再为脏状态，然后同步历史并消费标识。纯文字提交不需要素材保存。
8. 用户消息找到后停止该轮询。后续助手消息和生成任务继续由已有 SSE／Job 恢复处理，不继续轮询来等待整轮生成完成。

## 人脸审核

首页 Agent、图片和视频模式只展示已有审核标记。新发送及原请求重试都不创建或查询审核批次，不等待审核，也不将未知或未登记的素材标为通过。

`useHomeChatComposer` 的素材条与画布复用 [displayChatAttachment](../../src/page/canvaspage/chat/chatComposerMaterials.ts)，通过 `readChatAuditDisplay` 读取图片、视频和 Entity 各图片视图的登记状态。素材条、正文 `@` 标签和消息展示快照沿用已有图标及提示。只有主图及全部当前衍生图均已登记才展示 Entity 整体通过。详见[会话审核展示](chat.md#人脸审核图标)。

素材变化时，两处都用 `reconcileComposerMentions` 同步正文、素材引用和 Skill 范围。首页按素材列表变化触发同步，仍按原加入顺序混排已准备素材和上传占位。相同 key 只计数一次，上传中的素材仍阻止发送。

`prepareHomeChatRequest` 返回的 `referenceNodes` 直接写入提交记录。原始 `museAssets`、`museRefs`、配置快照和受理后的交接、落图、保存及失败重试规则不变。后续从节点发起生成时，仍按[节点生成前人脸审核](runner.md#节点生成前人脸审核)处理。

`useHomeChatComposer.audit.test.tsx` 验证三种模式均不调用批次接口、已有图标随模式切换保留、重试复用冻结载荷、未登记图片交接并保存后仍未登记。模板核对范围见[会话验证](chat.md#会话引用保存与验证)。

## 一次性标识与持久化边界

`src/stores/homeChatEntryStore.ts` 是独立全局 Zustand Store，无 `persist` 中间件，不读写 localStorage／sessionStorage，也不从 URL、Router state 或持久化提交重建。`entry` 默认 `null`，因此刷新后自然重置。

| 运行态字段 | 类型 | 条件／默认值／含义 |
| --- | --- | --- |
| `entry` | `HomeChatEntry \| null` | 默认 `null`；仅匹配 initial 后设值 |
| `entry.projectId` | `string` | 必填，创建接口返回的项目 ID，无默认值 |
| `entry.flowId` | `string` | 必填，默认画布 ID，无默认值 |
| `entry.sessionId` | `string` | 必填，已绑定会话 ID，无默认值 |
| `entry.requestId` | `string` | 必填，客户端 UUID，用于受理匹配和旧回调隔离 |
| `entry.runId` | `string` | 必填，initial 返回的真实运行 ID，匹配 context 用户消息 |
| `entry.composer` | `HomeChatComposerSnapshot`，可选对象 | 发送时冻结，匹配 initial 后交接；回填成功立即删除，不等历史同步。Agent 仅有 mode，图片／视频另带 selection |
| `entry.composer.mode` | `'agent'\|'image'\|'video'` | 快照存在时必填，取发送时的输入框类型，无额外默认值 |
| `entry.composer.selection.modelId` | `string` | 图片／视频快照必填，为发送时模型 ID；Agent 不带 selection |
| `entry.composer.selection.capabilityKey` | `string` | 图片／视频快照必填，有能力模式时为原始 key，无模式为 `''` |
| `entry.composer.selection.values` | `Record<string, CanvasModelParameterValue>` | 图片／视频快照必填，无参数为 `{}`；数字、布尔、null、数组及对象原样深复制，类型见 `src/api/canvasModels.ts` |

成功同步历史并保存素材后，`clearEntry(requestId)` 只消费本次标识。超时／落图／保存失败保留标识供明确重试；不会再次发送 Chat。导航离开目标项目／画布／会话或用户／租户／登录会话变化时清理，取消查询并丢弃迟到结果。StrictMode 模拟卸载只取消正在执行的查询，不消费标识。

### 模型配置的一次性回填

`prepareHomeChatRequest` 同时生成请求与独立的 `composer` 深复制快照，首页控制器按 requestId 暂存在组件引用中。图片请求本身不携带能力键，因此不能从 `generationOptions` 反推完整界面选择。提交后网络受理不明时重试仍使用原请求及原配置；匹配 initial 后先写入交接 Store，再导航，首页临时引用随即清空。快照不写入 Chat 请求、画布节点、URL、Router state 或提交事务的持久化结构；刷新不从已有事务重建它。

画布 [useChatComposerMaterials](../../src/page/canvaspage/chat/useChatComposerMaterials.ts) 在项目／画布／会话均匹配且运行态激活后调用 `applyComposer`，一次写入 `composerMode` 与当前类型的 `composerSelections` 并展开抽屉。内部恢复不调用受运行锁限制的用户选择函数，也不等待模型目录或历史请求。写入成功立即从 entry 删除 `composer`，保留原身份供历史同步、落图和保存使用；这些步骤失败不会重复回填，重试不覆盖用户后来选择。目标身份不匹配或运行态未创建时不消费。入口快照被消费后，当前会话选项继续显示；清理入口标识不会清空已回填选项。回填与模型自动匹配共用 `chatMaterialSignature`，依次比较图片、视频、音频和总数。

图片／视频运行态额外记录可选 `composerSelectionBaseline: { mode: 'image'|'video'; materialSignature: string }`，默认缺省。`materialSignature` 是回填时 `image:video:audio:total` 四项计数的冒号拼接；它只标记自动选型的素材基线，不保留模型参数快照，不持久化。素材计数不变时，目录加载、解除运行锁、默认配置、重复渲染及控制器重新挂载均不能覆盖回填选择。素材类型／数量变化或用户成功手选模型／能力、切换输入类型后解除保护，恢复原联动。缺少模型或素材不满足时保留原选择并由现有发送门禁阻止发送，不静默套用其他模型。Agent 不设置这项基线。

以下仅为前端交接字段的示例节选，不是接口请求或画布保存包：

```json
{
  "composer": {
    "mode": "video",
    "selection": {
      "modelId": "example-video-model",
      "capabilityKey": "multi_reference_to_video",
      "values": { "duration_seconds": 10, "resolution": "720p" }
    }
  }
}
```

原有 `chatRunRecovery` 待提交记录包含冻结的 payload、完整 `referenceNodes`、`inserted` 和 `acceptedRunId`，仍按画布事务机制持久化以避免不明请求重复发送。这些字段不是首页入口标识；刷新后不据此自动开启首页轮询或重建首页草稿。旧的 `homeSendScope`、`location.state.homeChatInput` 迁移及画布自动 `send()` 分支已移除。

Chat 受理等待超过 30 秒或网络错误时保留原请求，入口提供“重试原请求”，复用相同 requestId 和冻结载荷，仍受原有 24 小时幂等窗口限制。明确的非重试类 4xx 清除本次 pending 并保留可编辑输入；408／409／429 不当作未受理。

## 接口与字段

下表为本入口实际使用的字段；类型、可空性及完整枚举以链接的所属协议与 API 源码为准。场景请求不新增后端字段。

| 接口 | 请求字段 | 读取的响应字段／用途 |
| --- | --- | --- |
| `POST /asset/v1/projects` | `operationId: string`（UUID v7，同次创建重试不变）；`name: string`（首页默认“未命名项目”） | `data.id`、`data.flowData[0].flowId`、项目／画布版本；[项目协议](projects.md) |
| `GET /asset/v1/flows/{flowId}` | 路径 `flowId: string` | `flowId`、`projectData.{id,name,version}`、`name`、`version`、`sessionList[].sessionId`、`nodeList`；确认归属与会话目录 |
| `GET /agent-api/v1/agent/session` | 无请求体；仅明确空会话目录时调用 | 信封 `data.session_id: string`；必须为非空会话 ID |
| `POST /asset/v1/flows/{flowId}/sessions/bind` | `operationId: string`、`sessionId: string`；本入口不传可选 `name` | 回执 `operationId`、`flowId`、`sessionId` 必须对应；另含 `name`、`version: number \| null` |
| `GET /imagestudio/imgapi/v1/canvas/config/models` | 无请求体 | `data.models[]` 的 `id`、`node_type`、`capabilities`／根层参数，`require_face_audit` 不触发首页审核；[模型协议](models.md) |
| `GET /imagestudio/imgapi/v1/canvas/config` 及 `/node-templates` | 无请求体 | 共用目录加载；配置和空模板与上传／转换结果分属不同边界，见[画布配置](canvas-config.md) |
| `GET /agent-api/v1/agent/canvas/skills/tags` | 查询参数 `mode`；首页按钮省略 `canvas`，`/` 菜单传 `canvas:false` | `data.categories[].{value,label,kind,disabled}`，仅展示接口分类及原顺序，不补造固定入口 |
| `POST /agent-api/v1/agent/canvas/skills/list` | 首页按钮传 `mode`、`size:50`，省略 `source`／`canvas`；`/` 菜单传 `source:chat`、`canvas:false`；有分类时 `categoryId`，搜索仅传 `query`，续页 `cursor` | 按钮读取完整条目及 `projectDisplay.displayTags`，`/` 使用精简条目；分页字段和完整结构见[Skill 协议](skills.md#查询与接口数据)；发送仍用执行 `key`，不是目录 `id` |
| `POST /asset/v1/entity/canvas/page` | 仅 `{ scope, size: 20 }`；`scope` 为 `'personal'`（我的资产，初始值）或 `'system'`（公共资产），`size` 为 number；不传 entity_type／query／cursor／sessionId | `data.items[].{entity_id,name,main_view}`；`items` 可缺省；首页不消费分页元数据；[Entity 协议](entity.md) |
| `POST /asset/v1/nodes/convert` | `assetIds:[]`、`entityIds:string[]`（真实 entity_id，本入口每次选择一项） | `data.nodes` 完整节点，按响应顺序使用后端新 node ID，不映射主体业务 ID；[素材入画布](canvas-resource-flow.md) |
| `POST /imagestudio/imgapi/v1/image/async_upload` | 根级 `sourceSystem:'MUSE'`、`isCanva:true`、`projectId`、`canvasId`、`canvasName`、`sessionId`；`files:[{fileName,fileType,size,...}]` | `data.items[].{assetId,uploadUrl,contentType}`；图片／视频尺寸、媒体时长字段遵循[公共上传协议](../engineering/media-upload.md)，不由首页推测 |
| `PUT {uploadUrl}` | 原始文件二进制；Content-Type 使用签名回执 | 成功后查询结果；不携带业务 Token 或菜单头，沿用公共上传服务 |
| `POST /imagestudio/imgapi/v1/image/upload_result` | `assetIds:string[]` | `data.items[]` 完整回执；节点只读 `resultData.nodes`，普通媒体与 Entity 均从各自完整节点的 camelCase results 读取 |
| `POST /agent-api/v1/agent/canvas/public/agents/chat` | 见下表 | SSE initial 的 `request_id`、`run_id`；HTTP 200 不单独触发跳转 |
| `POST /agent-api/v1/agent/canvas/memory/context` | `sessionId:string`；默认 `size:20`；首次无 cursor，翻页传 `cursor:string` | `items`、`nextCursor:string\|null`、`hasMore:boolean`、`total:null`、`activeRun`；用户项的 `id/runId/role/content/skills/museRefs/museAssets`；[记忆协议](memory.md) |

Chat 字段来源与约束：

| 字段 | 类型／必填 | 取值规则 |
| --- | --- | --- |
| `prompt` | `string`，必填 | 编辑器正文原样发送，允许按共享协议只带素材／Skill |
| `sessionId`、`projectId`、`flowId` | `string`，必填 | 同一项目的绑定身份，无兜底伪造 ID |
| `requestId` | UUID `string`，必填 | 同一请求重试保持不变；与服务端 runId 分开 |
| `museMode` | `'agent'\|'image'\|'video'`，必填 | 当前模式 |
| `skillRefs` | `SkillRef[]` | 所选 Skill 的 key/name/range，最多一项，无选择为空数组；字段见 Skill 说明 |
| `generationOptions` | 对象 | Agent 为 `{}`；其他为 `{[mode]:{model,params}}`，由共享 `buildChatGenerationOptions` 恢复参数类型，视频能力位于 `params.capability` |
| `museRefs` | 引用数组 | 每项 `{type,id,name,range?}`；id 是真实节点 ID；range 是正文 UTF-16 `[start,end]` 数组，无正文引用则不带 range |
| `museAssets` | 对象数组 | 上传发送完整上传结果项；Entity 发送完整 convert 节点（含 `content.results`）；不发送列表项、不裁剪为 URL／业务 ID、不把 RF 运行态当接口对象 |

完整定义来源为 `src/api/museChatProtocol.ts`、`src/api/mediaUpload.ts`、`src/api/entity.ts`、`src/api/canvasResources.ts` 以及[Chat 入参说明](chat-request-payload.md)。画布保存复用已有[卡片包保存协议](flows.md)，不新增首页保存接口，不把模板外层作为保存请求。

## 验证依据与限制

2026-11-25 恢复全局滚动条样式复验（历史配色，现已统一为浅灰色）：移除首页的 `scrollbar-width`、`scrollbar-color` 及悬停覆盖，隔离 Edge 布局检查 1 项通过，确认全局 8px 滚动条、滑块颜色与白色卡片一致、悬停颜色不变；正文定高、溢出滚动和工具栏位置检查继续通过。未执行生产构建或真实后端验证。

2026-11-25 首页正文定高滚动历史记录（当前高度与间距以上文“首页输入框分割线”为准）：`homeChatComposer.less` 将正文最小／最大高度同时设为 112px，覆盖之前正文随内容撑高的规则；下述 2026-11-24 自然撑高记录仅为历史结果。隔离 Vite 开发服务与 Edge 的 `homeChatLayout.browser.test.ts` 1 项通过：16 行正文可纵向滚动、外框／发送按钮／最近项目不移位、连续数字无横向溢出、删回短文后高度不变且无溢出、以及素材加入后的外框布局。初版灰色滚动条已按用户要求移除，改为全局默认白色滑块；测试移除无头浏览器默认的 `--hide-scrollbars` 参数以检查真实外观。测试文件按现有规则被 Git 忽略。业务接口全部模拟；本次仅修改首页样式，未执行生产构建、类型检查、真实后端或移动端实机验证，未改动节点协议及共享编辑器行为。

2026-11-25 一次性模型配置回填：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 通过；Vitest 定向运行 `useHomeChatComposer.test.tsx`、`useAiChatDialogController.materials.test.tsx`、`useChatModelSelection.test.tsx`、`useChatRunRecovery.test.tsx`、`homeChatEntryRecovery.test.ts`，5 个文件共 78 项通过。新增用例使用真实首页／画布控制器及模型 Hook，覆盖图片／视频原请求重试冻结配置、Agent、无能力或参数、运行态未激活及错误身份不消费、运行锁和目录延迟期间立即回填消费、StrictMode 重挂载不重设、原始参数类型保留、素材不足阻止发送、素材变化恢复联动、手选后不重复回填，以及重置会话不重建快照。现有历史／素材保存失败重试回归保持通过。首次 Vitest 被沙箱 esbuild `spawn EPERM` 阻断，经执行权限流程重跑通过。

本轮 `git diff --check`、12 个涉及源码／测试／文档的 UTF-8 解码及 4 份说明的本地文件链接检查通过。测试按现有 `.gitignore` 留在本地；未执行生产构建、真实浏览器端到端或后端联调，未核对当前节点模板响应。本次只新增浏览器配置快照及回填保护，不修改节点字段、上传／转换协议、落图适配或保存格式。没有新增 JSX 业务区域，回填沿用既有控制器与状态职责。

2026-11-24 上传期间可继续操作：`useHomeChatComposer` 将上传批次、Entity 转换与提交门禁分开，上传／转换期间保持输入可编辑；多批上传共用单次项目与会话准备，移除的在途素材忽略迟到回执。完整类型检查通过；`useHomeChatComposer.test.tsx` 与 `ChatComposer.test.tsx` 共 11 项通过，覆盖并行批次、单次建项目／绑定会话、草稿与 Skill 修改、Entity 并发和去重、准备失败重试、移除后迟到结果、提交门禁及拖拽边界。生产构建通过，仍有既有大分包提示；隔离 Edge 的 `homeChatConcurrentUpload.browser.test.ts` 1 项通过，检查上传期间可编辑、再次拖入、上传／Skill／Entity 按钮可用、仅发送禁用及移除项不复现。浏览器业务接口均为模拟，测试文件按 `.gitignore` 留在本地；当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对登录态最新节点模板或真实上传服务。本次只调整任务并发和会话交互，成功节点仍由现有解析器核验，不变更节点协议。

2026-11-24 首页素材与正文共同外框：`HomeChatComposer` 为共享输入组件的 `SheetFooter` 设置首页专用外框、零容器间距和零外框内边距，移除素材条额外下边距；内层卡片仅保留内容内边距，隐藏自己的描边、圆角和阴影。外框裁切贴边卡片以保持圆角连贯，聚焦时加深同一条边框，不另加轮廓。首页覆盖富文本编辑器的最大高度及内部纵向滚动，布局由内容自然撑开。仅调整首页展示，不改变上传、引用或画布节点数据。本轮生产构建通过；隔离 Edge 的 `homeChatLayout.browser.test.ts` 1 项通过，确认 16 行正文撑高外框、最近项目下移、编辑区无内部滚动、Entity 素材位于外框内、内层卡片无阴影／描边、素材条与正文卡片贴合，以及聚焦时无第二圈轮廓；截图 `artifacts/home-chat/frame-rounded.png` 可见连续圆角。上一轮完整类型检查及输入／上传定向测试 8 项通过。浏览器用例使用模拟接口，测试文件按现有 `.gitignore` 留在本地。既有 `homeChat.browser.test.ts` 因模式菜单断言仍使用旧文案而在布局检查之前失败，未作为通过项；未连接真实后端。


[HomeChatComposer](../../src/page/mainpage/HomeChatComposer.tsx) 通过 [ChatComposer](../../src/page/canvaspage/chat/ChatComposer.tsx) 的 `handleChatSubmitKey` 复用回车判断。普通回车阻止换行，非重复按键且 `chat.canSend` 为真时才调用首页发送入口。带修饰键或正在确认输入法的回车留给编辑器。

首页卡片通过 [useChatFileDrop](../../src/page/canvaspage/chat/useChatFileDrop.ts) 跟踪嵌套拖入深度，禁用时禁止上传。放下文件后仍由 `ChatComposer` 转成文件数组交给首页上传回调。画布抽屉的传播边界和材料添加锁见[聊天输入与历史恢复](chat.md#输入与历史恢复的有效入口)。

2026-11-24 首页输入卡片拖拽上传：事件仅绑定共享 `ChatComposer` 的 `PanelCard`，首页传入 `chat.upload`，不更改接口字段、节点结果解析或画布落图。`ChatComposer.test.tsx` 与 `useHomeChatComposer.test.tsx` 共 8 项通过，覆盖卡片内外拖放、嵌套元素提示、锁定阻止上传及原有上传流程；完整类型检查、生产构建和 `git diff --check` 通过，构建仍有既有大分包提示。测试文件按仓库 `.gitignore` 保留在本地，未纳入版本控制。本机 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未取得当前登录态响应；节点适配仍依据既有[三接口对照](canvas-image-node-interface-comparison.md)与共享解析器。未执行真实后端上传或浏览器拖拽验收。

2026-11-24 附件失败态与顺序调整：`npm run typecheck` 通过；`useHomeChatComposer.test.tsx` 与 `chatMentionMaterials.test.ts` 共 13 项通过，覆盖上传回执乱序、失败条目的稳定位置、Entity 与上传素材的加入顺序、移除后重新加入以及图标的可访问失败原因。隔离 Edge 的 `chat-material-layout.browser.test.ts` 1 项通过，在 1280／390／320px 的展开与紧凑布局中检查失败卡片仍为 100px、操作区不重叠、悬停图标显示原始 502 原因；没有连接真实上传服务。`git diff --check` 通过。测试文件按现有 `.gitignore` 被忽略，运行通过不代表已纳入版本控制。本次请求当前 `node-templates` 返回 HTTP 401，未核对登录态最新模板；上传成功节点仍沿用既有解析器和[三接口对照](canvas-image-node-interface-comparison.md)中的真实样例，本次只改变附件显示顺序与失败反馈，不更改节点字段、来源或落图适配。

2026-11-23 多素材落图修复：复现“首页上传图片 + 两个 Entity”均取得相同 `(80, 80)` 运行态坐标、最后节点遮住前两项的问题。改为整批投影后，7 个文件共 93 项定向测试及完整 `npm run typecheck` 通过；用例覆盖从本轮 context 用户消息确认到三个节点全部添加、位置互不重叠、原始节点数据不变、保存失败后重试不重复插入且位置稳定、成功后消费一次性标识。共享引用、转换和恢复流程同时回归；`git diff --check` 通过。本次未执行生产构建或真实后端端到端验证。

本次修改前请求 `http://127.0.0.1:8888/imagestudio/imgapi/v1/canvas/config/node-templates` 返回 HTTP 401，未核对当前登录态响应。图片和 Entity 继续依据[三接口对照](canvas-image-node-interface-comparison.md)的已有上传／转换样例与共享解析器检查：节点身份、类型、source、groupId、position、size、status、connections、inputs、content 均保留接口数据；此处为当时验证记录；当前 Entity 改用 camelCase results，见 [Entity 结果协议](canvas-entity-results.md)。只调整 React Flow 运行态布局，不新增接口字段或重新构造素材结果。

首页 Skill 卡片按钮本次验证：`npm run typecheck` 通过；`SkillAvailability.test.tsx` 与 `useHomeChatComposer.test.tsx` 共 22 项通过，覆盖卡片按钮的可选／已选／禁选状态、库页隔离及同一会话连续选择时的单项替换和正文保留。`npm run build` 通过，保留现有大分包提示。生产预览的隔离 Edge 检查通过：桌面初始按钮透明、hover 后可点击，连续选择后输入区仍只有一个标签且显示后一项，卡片显示“已使用”，页面没有脚本异常。该检查使用固定 Skill 与登录夹具，未验证真实后端或触屏实机；测试文件仍受仓库 `.gitignore` 忽略。

本轮调用本机代理的节点模板接口返回 HTTP 401，直接测试网关连接不可达，未取得当前模板／上传／转换真实响应。实现与测试依照已有[三接口对照](canvas-image-node-interface-comparison.md)、`canvasConfig.ts` 和共享解析器；不声称已与当前后端逐字段联调一致。不新增节点业务字段，不补造结果、版本、状态、媒体尺寸或退役 `ports/ui`。

定向验证覆盖已有审核标记展示与未登记素材直接发送、即时上传与身份复用、initial 前不交接、runId 匹配、分页保留最新 activeRun、轮询取消／超时、保存失败重试幂等。新增测试使用 `*.test.ts(x)`，按仓库现有 `.gitignore` 保持本地测试文件，不强制纳入 Git。浏览器测试全部模拟接口，不能替代真实上传、BytePlus 审核和画布服务联调。

2026-11-23 最终验证：11 个文件共 73 项定向单测通过，另 1 项独立 Edge 生产预览检查通过；覆盖 360px Entity 浮层、正文下方的两类候选、Skill 即选即关、Entity 保持浮层、真实文件选择后立即调用模拟上传接口，以及 390px 视口无横向溢出。`npm run build` 通过，保留现有大 chunk 提示；最终预览无页面运行异常。`git diff --check`、本次修改文档的 UTF-8 与相对链接检查通过。

首次交付时源码类型检查通过，完整检查曾被三处失效测试阻塞。2026-11-23 后续修复已补齐 `ChatComposerToolbar.test.tsx` 的标题栏 `loading` 参数、更新 `useChatReferences.test.tsx` 的退役浮层引用与断言，并删除针对不存在模块的 `image-edit-references.test.ts`。当前直接运行 `npm run typecheck` 完整通过，未排除测试或调整项目配置；相关 4 个测试文件共 29 项通过。测试职责及现行图片编辑覆盖见[测试入口与退役模块核对](../engineering/development.md#测试入口与退役模块核对)。

新增界面职责已拆为首页输入区、两个轻量选择器和异步控制器。对现有大组件的修改限于工具栏扩展、抽屉交接提示和恢复入口；这些片段依赖现有状态所有者，没有再新建转发大量 props 的包装层。

2026-11-23 首页显示调整验证：完整 `npm run typecheck`、`npm run build` 通过；首页控制器、共享工具栏和参数组件 3 个测试文件共 12 项通过。独立 Edge 生产预览检查通过，验证默认 Agent、1280px 视口下视频模型名称／能力／参数摘要可见、390px 视口下模式／模型／参数收为图标，以及上传等待期间没有下方进度文案但发送仍禁用。检查使用模拟接口，不涉及节点协议或真实审核接口变更。

2026-11-23 按钮图标与发送加载态验证：完整 `npm run typecheck`、`npm run build` 通过（构建仍提示已有大 chunk）；上述 3 个测试文件共 14 项通过，覆盖准备项目与等待受理期间持续锁定、重复点击不解除加载、明确拒绝后保留草稿并恢复编辑，以及共享画布停止按钮回归。独立 Edge 生产预览 1 项通过，确认 Skill／Entity 图标可见、发送时正文 `contenteditable=false`、按钮禁用且只有一个旋转图标、模拟 HTTP 400 后恢复编辑和发送、390px 无横向溢出。截图位于 `artifacts/home-chat/sending.png`；业务接口全部模拟，不代表真实后端验收。本次沿用现有页面／选择器／控制器职责划分，无需再拆分组件。

## 素材联动复查（2026-11-25）

`useHomeChatComposer.test.tsx` 现使用真实 `useChatModelSelection`，只隔离网络和路由。验证连续上传时占位与成功结果各只计数一次；从第一张图起优先切到可用全能参考；上传中手选首尾帧后，成功结果替换占位不覆盖手选，新增第二张图重新优先全能参考；同一组合的自选参数保留；手动切模型重建目标参数，切 Agent 后回到视频保留有效选择，清空素材回到可用空素材模式。相关结果见[三处联动复查](models.md#三处联动复查2026-11-25)。

## 全能参考优先验证（2026-11-25）

首页沿用共享选择 Hook，不单独维护模式优先级。回归实际上传占位到结果的转换、自动跨模型选全能、手选模型不被重渲染覆盖、下次数量变化重新匹配、全能参数保留、无可用模型时禁止手选和清空素材恢复。规则、实现及本轮结果见[模型选择](models.md#素材驱动的自动选择)。

Entity 计数回归使用真实首页控制器：转换返回含多个视图的主体后，每个主体仍只增加一个图片名额；达到上限后禁止发送，移除超限主体恢复，全部移除回到空素材模式。计数与验证结果见[Entity 按图片计数](models.md#entity-按图片计数2026-11-25)。

## @ 引用一致性修复（2026-11-26）

`homeChatSubmission` 与画布共用[引用发送规则](chat.md#同名引用的展示与发送边界2026-11-26)。上传键仅在本轮草稿中用于定位转换结果，正式引用必须取得服务端节点 ID。映射失败直接报错，不发送临时键，也不按同名素材补齐。编号及重复 @ 的位置仍按最终正文计算。

首页与 AI 抽屉共用完整 name 判重：扩展名、大小写和空格都保留参与比较，同名按完整列表顺序编号；引用区和候选原名不改。图片、Entity 缺少缩略图时，候选和输入标签使用已有原图，视频不回退到原片作为图片。只有 prompt、已 @ 的 museRefs.name/range 使用编号名，museAssets 和原始节点不变；待处理请求、重试和历史消息沿用保存载荷。规则见[聊天引用边界](chat.md#同名引用的展示与发送边界2026-11-26)。

useHomeChatComposer 测试核对穿插素材、第二项编号、上传回执原值及请求范围；homeChatLayout.browser 检查只有主图的 Entity 在候选和正文中实际加载图片，保留原有定高滚动和布局断言。运行结果见[专项验证](../engineering/development.md#节点--缩略图专项验证)。

补充回归覆盖重复 @ 后删除前方同名素材、重命名与删除被引用素材：全部位置按 sourceKey 保持身份，发送前对应最终 prompt，未修改原上传回执。首页和 AI 抽屉共用的编辑器自动同步不写撤销历史、不清空重做，正文输入与 Skill 操作仍保留原历史语义。未发送首页草稿仍为运行态，不新增刷新持久化；已发送历史沿用冻结请求与 museRefs 恢复。

### 输入锁定展示

首页复用共享编辑器的禁用态：提交锁定时正文及行内引用保留、文字置灰，不能通过点击、Tab 或外部 focusRef 聚焦；已有焦点和候选菜单关闭。外框通过 data-input-disabled 恢复中性边框，工具栏获得焦点也不显示紫色聚焦边框。解锁不清空草稿，详情见[聊天输入禁用态](chat.md#输入禁用态)。

## 自动时长展示（2026-11-27）

首页、AI 对话与节点输入框共用参数组件：有效时长为数字 `-1` 或字符串 `"-1"` 时，整个时长区域及摘要、title、aria-label 中的时长均隐藏，接口提交仍保留原值，不触发参数变更。fixed 优先级、参数路径与验证边界见[模型参数统一规则](models.md#自动时长统一展示2026-11-27)。
