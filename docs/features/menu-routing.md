# 工作区菜单与业务路由

## 动态资源加载失败恢复

`main.tsx` 为根数据路由配置 `RouteErrorBoundary`，动态分包错误交给路由外的单例弹窗，普通渲染异常展示中文错误页。`App.tsx` 在工作区路由挂载、或 Studio／OAuth 的 `CanvasApp` 懒加载模块挂载后结束首次加载阶段，之后分包失败均由用户手动刷新。首次启动未交互时最多自动刷新一次，弹窗仅有刷新按钮；存储字段、边界和验证记录见[前端刷新说明](../engineering/design-deployment.md)。

## 用量统计入口（2026-12-08）

`App.tsx` 在 `WorkspaceLayout` 下注册应用内 `/usage`，由 `routes.ts` 的 `USAGE_PATH` 共用；`getPermissionPath` 将该地址及尾斜杠映射到 `/design/usage`，未知子路径仍进入 404。用户菜单仅在 `useMenu().paths` 包含该授权时展示用量入口，并通过 `useNavigate` 站内跳转，不再整页跳往 `/account/info`。

后端可通过隐藏页面菜单授权，无需在侧栏重复显示。缺少该路径或 `allowed: false` 时，账号菜单隐藏入口，直接访问由 `MenuProvider` 显示 403。没有本地授权回退或开发模式豁免。页面及未接入的业务接口边界见[用量统计](usage.md)，真实后端菜单需另行下发该路径。

## 菜单直接读取与授权保护（2026-12-07）

`parseWorkspaceMenuData` 按 `WorkspaceMenuResponse` 直接读取原菜单树，不递归检查名称、图标、actions 或其他字段的类型及必填条件。仅保留 design 产品归属与页面同域路径检查；`keepAllowedTree` 只允许 allowed === true 的页面进入授权树，避免字符串等值误放行。隐藏项授权和跨产品路径归属保持原逻辑。

响应结构不符合接口约定时可能在消费处报错，仍由现有加载失败／重试界面承接。接口数据、浏览器运行态及画布持久化彼此独立。验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 数据来源与加载

工作区菜单接口的产品路径段及响应 `data.product_code` 均为 `design`，类型与解析规则同步只接受 `"design"`，不请求旧地址或兼容旧产品标识。依据为用户于 2026-12-07 提供的完整接口响应：`code: 200`、`msg: "请求成功"`、`data.product_code: "design"`。此前只修改 URL 时仍要求 `"muse"`，导致成功响应在产品归属校验中抛错，并被 `MenuProvider` 统一显示为“菜单加载失败”。

接口路径调整验证（2026-12-07）：类型检查通过，现有 `src/api/client.test.ts` 与 `vitePageRedirect.test.ts` 共 46 项通过，覆盖请求鉴权及菜单路径头、接口路径放行。浏览器脚本的请求拦截与断言同步使用新接口，语法、UTF-8、文档本地链接及差异空白检查通过；未重跑生产构建或浏览器测试，也未核对真实接口响应。本次验证不替代前述部署基址迁移的浏览器记录。

产品标识补修验证（2026-12-07）：使用用户提供的完整 JSON 在修复前复现 `product_code` 的 `invalid_literal` 错误（期望 `muse`、收到 `design`）。修复后 `src/app/menu/menu.test.ts` 与 `src/api/client.test.ts` 共 34 项通过，类型检查通过。菜单测试核对新标识、拒绝旧标识、共用夹具、完整响应解析及实际授权入口；完整响应通过环境变量 `MENU_RESPONSE_SAMPLE` 指向本地 JSON 文件读取，未设置时仅该样例用例跳过。本轮已设置该变量，4 项菜单用例全部执行。样例中的隐藏工作台仍授权、跨产品链接不加入本站路由集合、缺失的 Skill库入口不补造，图标 URL 保留接口原值。同步更新响应字段表、示例及请求说明；未重跑生产构建、浏览器页面或在线接口联调。新增测试沿用现有 Git 忽略规则。

当前用户信息 `me` 成功后，`MenuProvider` 调用 `src/api/workspaceMenu.ts`，请求同域 `GET /sb-server/client/v1/products/design/workspace`。接口函数只定义路径和三字段响应类型，原样返回 `{ code, msg, data }`；`src/api/client.ts` 的 `requestEnvelope` 统一处理业务码、必填字符串 `msg`、Bearer、`x-menu-path` 与 401，业务失败且 `msg` 为空时沿用“菜单加载失败”，并设置 `baseURL: ''` 避免重复拼接 `/api`。`MenuProvider` 将 `data` 交给 `src/app/menu/menu.ts` 的 `parseWorkspaceMenuData` 校验产品归属、节点字段和链接路径后，再剪枝授权树；无效数据进入已有加载失败和重试界面。开发服务经 `/sb-server/` 代理请求真实服务，静态部署需要同源转发。旧 `data.items/data.hidden_menus` 响应、本地直接加载和兼容回退均已删除。

`MenuProvider` 在用户 ID、身份会话版本或重试变化时重新请求并取消旧请求；取消后的结果不能覆盖当前状态。菜单未就绪时不挂载业务页；加载失败提供重试。接口原始树由 `keepAllowedTree` 剪枝供侧栏与页面入口授权使用；`items` 保留授权树，`paths` 记录获准的 Muse 页面接口原始路径，`landingPath` 是可空的应用内返回入口。侧栏、403 与 404 返回链接使用对应运行态；没有获准的 Muse 页面时，403 与 404 隐藏返回按钮。这些值不写入浏览器存储。桌面侧栏收起偏好另见[工作区说明](workspace.md#功能与流程)。

## 权限、展示与路由

`children` 是唯一的父子关系，支持任意层级。`directory` 没有页面地址和权限字段，有可见后代时整行作为展开按钮；只要 `page.children` 非空，父页面整行就只展开子菜单，即使子项全部隐藏也不会退化为导航链接。只有 `children` 为空的可见页面才显示链接。各分组可独立展开，同级保持接口数组顺序。`page.allowed: false` 会删除当前页面及全部后代，侧栏和业务路由均不可访问；父页面权限优先于子页面权限。已实现页面若缺少获准的菜单路径，包括后端未返回该路径，直接访问时展示 403 并保留地址，详见[403 页面](forbidden.md)。`page.hidden_entry: true` 隐藏自身及全部后代的侧栏入口，但不撤销已获准页面及后代的直接地址访问。叶子页面的 `open_in_new_tab: true` 使用 `target="_blank"` 与 `rel="noopener noreferrer"`；带子节点的页面不执行跳转。`actions` 当前不用于侧栏或页面授权，接口字段仍在解析后保留；菜单权限不能替代后端业务接口授权。

前端不维护逐项菜单路径映射表。`src/app/menu/menu.ts` 按 `createBrowserRouter` 的 `BASE_URL` 基址判定路径是否属于 Muse：接口 `/design` 转为应用内 `/`，`/design/projects` 转为 `/projects`，其他同基址路径同样直接去掉基址。Muse 叶子页面使用 `NavLink`；`/generate-media/...` 等其他产品路径使用普通 `<a href>` 整页导航，是否新开页签由接口字段决定。`paths` 保留获准的 Muse 接口原始路径；`App.tsx` 静态声明已实现的页面组件，`MenuProvider` 按已实现路由的菜单归属核对 `paths`。后端若返回尚无本项目页面组件的 Muse 路径，其菜单链接会进入本应用 404；新增页面仍需在 `App.tsx` 挂载并声明菜单归属。页面 `code` 不保证唯一；示例中的三个视频入口均为 `geo_overview`，侧栏渲染 key 不只使用它。

`App.tsx` 固定声明已实现路由：`/design/projects` 授予 `/projects/:projectId` 和 `/projects/*`，`/design/studio` 授予画布与 `/oauth/github` 回调。`MenuProvider` 在页面挂载前拦截没有获准菜单路径的已实现入口；菜单未返回首页时，直接访问 `/` 也显示 403，不自动跳到其他页面。旧 `/workspace/*` 重定向已删除，访问时进入 `/404`。`/error` 和 `/404` 是不受菜单授权限制的本地系统入口，`/assets` 没有独立页面。未知应用内路径进入 404，即使菜单中没有任何获准的 Muse 页面；此时 404 不显示返回按钮。`landingPath` 优先选择获准首页，否则按接口顺序选择首个可见的获准 Muse 页面，最后选择隐藏但获准的入口，仅用于品牌及 403/404 返回链接。当前示例的 `/design/studio` 获准但隐藏，项目卡片和直接地址仍可进入画布。

`WorkspaceNavigation` 用项目本地的 Base UI 风格 `Collapsible` 递归显示目录与页面。侧栏在菜单或路径变化时一次遍历授权树，生成可见节点及当前路径标记；只有分组和带子节点的页面创建折叠状态，叶子页面直接渲染链接。分组初始收起；当前 Muse 路由命中自身或可见后代页面时自动展开祖先，用户可在当前路由下手动收起，路由变化进入该分组时再次展开。父级收起时保留子级展开状态；刷新后由当前路由重新初始化，不存储分组展开状态。折叠按钮默认及展开时均无背景色，仅悬停时显示浅灰底；叶子页面按当前路由展示选中态。触发按钮支持键盘操作和 `aria-expanded`；关闭的面板不可操作。深层链接缩进最多三级，窄屏竖向排列；桌面侧栏可在 234px 和 66px 间切换，图标态仍可展开分组并通过 `Hint` 查看名称，导航区独立滚动。目录和页面的 `icon` 为非空字符串时才渲染接口图片；字段为 `null` 或缺失时不显示图标，桌面收起态仍显示菜单文字和提示，避免空白入口。菜单名称提供可访问文本；图片地址存在但加载失败时保留图片元素，由浏览器决定失败图像的呈现。隔离浏览器测试夹具的所有节点 `icon` 指向同一图片，真实响应可为 `null`。品牌、产品切换和用户菜单仍由 `WorkspaceSidebar` 组合；产品切换使用[独立门户接口](product-switcher.md)，不从本菜单树生成卡片。

## 侧栏菜单基础样式

`WorkspaceNavigation.tsx` 局部维护按[参考站](https://muse-v31-xinyue-20261109.meetsocial-7670.chatgpt.site/)核对的菜单样式，复用现有行组件与 `buttonVariants`，不改变接口顺序、权限、链接或分组折叠行为。`active` 表示当前路由，分组展开仅加深文字，不绘制选中背景；焦点反馈保留基础按钮的焦点环，菜单按下不产生位移。

- 一级菜单高 40px、字号 14px、圆角 10px，常规字重 400；普通项左右内边距 12px，图标 18px、图文间距 12px。首页项左右内边距 10px，图标 20px、图文间距 10px，上下各 2px 外边距。
- 子菜单字号 13px、圆角 9px、上下内边距 8px，使用正常文字行高自适应高度，不再固定 36px；图标 16px、图文间距 10px，右内边距 10px。子级左缩进依次为 36／63／90px，最多三级；桌面收起时取消缩进并居中。
- 同级行间距及父子列表间距均为 2px。接口图标直接展示原色，不随文字状态着色，缺少图标时继续保留文字与可访问名称。英数优先使用 Geist、中文使用 Noto Sans SC。

| 菜单状态 | 背景 | 文字与字重 |
| --- | --- | --- |
| 普通一级默认 | 透明 | `#4a5160`，400 |
| 普通一级 hover | `rgba(17,24,39,.043)` | `#1a1d23`，400 |
| 普通一级选中及选中 hover | `rgba(17,24,39,.067)` | `#1a1d23`，600 |
| 子菜单默认 | 透明 | `#4a5160`，400 |
| 子菜单 hover | `#f7f9fc` | `#1a1d23`，400 |
| 子菜单选中及选中 hover | `#efe9ff` | `#7b5bff`，600 |
| 首页默认 | 90° 渐变 `#f3eeff → #ecf0ff` | `#4a35d8`，600 |
| 首页 hover | 90° 渐变 `#ebe3ff → #e3e9ff` | `#3b26c9`，600 |
| 首页选中及选中 hover | 90° 渐变 `#e5dbff → #dce4ff` | `#3b26c9`，600 |

首页通过 1px 内阴影描边，默认及 hover 为 `rgba(123,91,255,.2)`，选中为 `rgba(123,91,255,.45)`；不占用实际边框宽度，避免图文偏移。离开首页后恢复默认浅渐变，`aria-current` 仍由 `NavLink` 的真实路由命中控制。菜单颜色过渡为 140ms，右侧箭头为 14px、`#9aa3b2`，展开旋转保留 150ms 过渡。

桌面导航滚动容器通过两侧负外边距铺满侧栏内宽（展开时各 14px、收起时各 8px），滚动条仍贴右边框内沿。`workspaceNavigation.less` 使用 `scrollbar-gutter: stable both-edges` 对称预留滚动条空间，有无纵向溢出均保持菜单位置不变；展开时另加两侧各 2px 内边距，收起时不额外添加。在 8px 自定义滚动条下，菜单距侧栏内容边界展开时左右各 10px、收起时各 8px（不计右侧边框）。支持 `::-webkit-scrollbar` 的浏览器使用 8px 宽自定义外观，轨道、滑块以及滑块自身的 `:hover`／`:active` 均取 `--background`，移除边框、阴影及箭头按钮，避免鼠标直接移入滚动条后出现原生灰色高亮。该分支将 `scrollbar-color`／`scrollbar-width` 设为 `auto`，避免标准属性覆盖伪元素绘制；其他浏览器使用 `thin` 与同色标准属性，对称占位宽度由浏览器决定。只在 `lg` 及以上应用这些样式，窄屏继续使用页面滚动；保留原生滚轮和滑块拖动能力，不新增滚动状态或组件。

2026-12-16 样式同步验证：类型检查和 `git diff --check` 通过。Chrome 159 以隔离接口加载完整工作区，读取 17 组状态的实际样式，覆盖首页三种渐变、普通项默认／hover／选中／选中 hover、子菜单展开／hover／选中、产品按钮 hover／打开，以及侧栏收起占位。展开侧栏为 234px，收起为 66px，主内容与宽度变量一致；首页入口顶沿为 87px，菜单高 40px，Logo 为 30×30px／9px 圆角，品牌为 15px／800。1920／1440／1280／1024／768／390／320px 七种视口均无横向溢出；长菜单可滚动且末项避开账号栏，键盘焦点可见，按下无位移，刷新恢复收起偏好，未出现页面脚本异常。截图和样式记录位于本地 `artifacts/sidebar-reference-sync/`，已查看桌面与窄屏截图。菜单图片使用隔离本地资源，不代表真实接口图标的视觉验收。

同时执行现有 `scripts/home-decoration-drag.browser.test.ts`，1 项 Edge 综合回归通过，覆盖九种宽度、侧栏切换、鼠标／模拟触摸／键盘拖动、区域限位和复位生命周期。测试文件继续受 Git 忽略规则管理；未运行生产构建、全量单测、真实接口或 Firefox／Safari 验收。本次沿用既有分组、叶子、列表组件与状态，没有新增独立业务区域。

左右间距修复验证（2026-12-03）：加载真实 `WorkspaceNavigation`、Tailwind／Less 与现有菜单夹具，并复用 `WorkspaceSidebar` 源码中的布局 class 做隔离浏览器检查。桌面展开／收起分别在无溢出与长菜单溢出时测得左右各 10px／8px；390px 窄屏两种偏好均为左右各 8px，无横向溢出。键盘聚焦与滚动位置设置可用，深色系统偏好下仍为白底。类型检查及差异空白检查通过。本次仅调整既有导航容器与滚动条样式，沿用已有行组件；未验证完整首页、真实后端、Firefox／Safari 或滑块拖动，未运行全量测试及生产构建。

滚动条调整验证（2026-11-30）：`node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` 与相关文件的 `git diff --check` 通过；独立 Edge 隔离接口检查等待主导航挂载 60 秒超时，未完成位置、配色和滚动的浏览器验收，未运行全量单测或生产构建。

后续浏览器补验（2026-11-30）：独立 Edge 158 加载当前 `WorkspaceNavigation.tsx`、真实 Tailwind／Less 样式及现有菜单夹具，复用侧栏源码中的布局 class；默认、10 个可见菜单逐项鼠标悬停、键盘聚焦、滚动、收起及 DevTools 强制交互状态共 15 项颜色与外沿断言通过。滑块、轨道和侧栏背景计算值均为 `rgb(255, 255, 255)`，滚轮后 `scrollTop` 增大，滚动容器右沿距侧栏外沿为 1px 边框。悬停截图位于本地 `artifacts/sidebar-scrollbar/hover.png`，菜单显示灰色高亮，滚动条仍融入白色背景。完整首页在隔离接口下挂载后未稳定保留导航，因此本次为真实导航组件的隔离浏览器验证，不代表完整首页或真实接口验收；未改动运行代码。

滑块自身悬停修复验证（2026-11-30）：上述补验只覆盖菜单悬停和计算样式，且无头浏览器默认隐藏滚动条，不能证明滑块自身的原生悬停外观。此次独立 Edge 158 显式使用 `ignoreDefaultArgs: ['--hide-scrollbars']`，加载实际导航组件、样式和菜单夹具后，将鼠标直接移到 8px 滑块上、按下并拖动。滑块与轨道计算色均为白色，滚动条同一区域的默认／悬停／按下截图完全一致，拖动后 `scrollTop` 从 0 增至 150；截图保存在 `artifacts/sidebar-scrollbar/thumb-hover.png`。类型检查和差异空白检查通过。未新增界面职责，沿用现有组件拆分；未验证 Firefox、Safari、完整首页或真实后端，未运行全量测试及生产构建。

样式类通过项目现有 `cn` 合并，消除基础按钮与菜单局部字重、字号和状态配色的冲突。本轮类型检查、差异空白检查通过；隔离 Vite／Edge 页面加载超时，未完成浏览器默认、hover、选中与窄屏渲染验收，未验证真实菜单服务。

## 接口响应结构

以下为**接口响应节选**。示例同时展示 `icon: null` 与字段缺失；字符串和布尔值不是服务端默认值，实际响应须提供页面必填字段。隔离浏览器测试使用的完整菜单夹具见 [workspaceMenu.json](../../scripts/fixtures/workspaceMenu.json)，不参与运行时响应。

```json
{
  "code": 200,
  "msg": "请求成功",
  "data": {
    "product_code": "design",
    "menu_tree": [
      { "code": "studio", "type": "page", "name": "工作台", "icon": null, "path": "/design/studio", "hidden_entry": true, "open_in_new_tab": false, "allowed": true, "children": [], "actions": [] },
      { "code": "other", "type": "directory", "name": "AI工具", "children": [
        { "code": "image", "type": "directory", "name": "图片生成", "icon": "https://example.invalid/menu/image.png", "children": [
          { "code": "edit", "type": "page", "name": "多图参考", "icon": "https://example.invalid/menu/edit.png", "path": "/generate-media/image/img-edit", "hidden_entry": false, "open_in_new_tab": true, "allowed": true, "children": [], "actions": [] }
        ] }
      ] }
    ]
  }
}
```

| 字段 | 类型与必填条件 | 含义、默认值与约束 |
| --- | --- | --- |
| `code`、`msg` | 必填 `number`、`string` | 公共请求层要求 `code === 200`；失败由其用 `msg` 构造错误。默认值未定义。 |
| `data.product_code` | 必填字符串，枚举仅为 `design`，不可为 `null` | 校验响应属于 Design 工作区；默认值未定义，不兼容旧产品标识。 |
| `data.menu_tree` | 必填 `MenuNode[]` | 顶层节点，允许空数组；默认值未定义。 |
| `menu_tree[].code` | 必填 `string` | 业务代码，不保证全树唯一；不单独用作渲染 key。默认值未定义。 |
| `menu_tree[].type` | 必填 `"directory" \| "page"` | 决定目录与页面字段约束；默认值未定义。 |
| `menu_tree[].name` | 必填 `string` | 侧栏展示名称；默认值未定义。 |
| `menu_tree[].icon` | 目录和页面均可缺省；存在时为非空 `string \| null` | 图片地址为非空字符串时按原值加载；`null` 或缺省时不渲染图标，也不影响菜单和权限。默认值未定义；图片地址存在但加载失败时前端不主动隐藏图片。 |
| `menu_tree[].children` | 必填 `MenuNode[]` | 直接子节点，可为空，允许多级嵌套；默认值未定义。 |
| 页面 `.path` | `page` 必填 `string`；目录不要求 | 同域站点根路径，要求单 `/` 开头，拒绝查询、hash、反斜杠与控制字符；默认值未定义。 |
| 页面 `.hidden_entry` | `page` 必填 `boolean` | `true` 隐藏自身与全部后代的侧栏入口，不撤销获准页面的直接地址访问；默认值未定义。 |
| 页面 `.open_in_new_tab` | `page` 必填 `boolean` | `true` 在新页签打开；默认值未定义。 |
| 页面 `.allowed` | `page` 必填 `boolean` | `false` 禁止当前页面及全部后代访问；默认值未定义。 |
| 页面 `.actions` | `page` 必填 `unknown[]` | 示例为空数组，元素结构与业务含义未定义；当前不使用，不假定动作权限。 |

接口数据中的 `path` 保留完整站点根路径；React 运行态的 `paths` 只保留已获准的 Muse 接口原始路径，不是接口字段。`landingPath` 是去掉部署基址后的应用内路径，没有获准 Muse 页面时为 `null`。侧栏收起偏好是另一个浏览器持久化字段，不进入接口或菜单运行态。

## 源码与验证

- [接口与类型](../../src/api/workspaceMenu.ts)、[公共错误处理](../../src/api/client.ts)、[测试菜单夹具](../../scripts/fixtures/workspaceMenu.json)、[菜单数据校验、剪枝与路径转换](../../src/app/menu/menu.ts)、[会话加载](../../src/app/menu/MenuProvider.tsx)、[侧栏导航](../../src/app/menu/WorkspaceNavigation.tsx)、[折叠组件](../../src/components/ui/collapsible.tsx)、[路由装配](../../src/app/App.tsx)。
- 菜单协议、权限剪枝与导航状态可由[侧栏浏览器检查](../../scripts/canvas-route-loading-smoke.mjs)结合隔离菜单夹具核对；当前没有独立的菜单或 Provider 单测文件。
- [侧栏浏览器检查](../../scripts/canvas-route-loading-smoke.mjs)用隔离图片响应核对接口图标地址及居中位置，并覆盖目录层级、键盘展开、同级独立展开、父级收起与恢复、有子页面的整行按钮、隐藏父级遮住子级、隐藏后代不触发展开、旧工作区入口进入 404、其他根路径链接、图标态提示、窄屏无溢出、画布隐藏但可直达及 404 返回。Mock 与隔离浏览器验证不能证明真实服务端授权、图片服务或其他产品页面可用。


聊天合并后 `src/main.tsx` 使用 `createBrowserRouter` 与 `RouterProvider`，通配入口仍渲染现有 `App`／`Routes`，不改变菜单授权或业务 URL。画布聊天通过 `useBlocker` 等待当前会话中断再完成应用内离开；失败时 reset 保留原位置。画布首页按钮改用 `navigate('/')`，避免整页跳转绕过这一检查。刷新和浏览器关闭不调用 abort。
