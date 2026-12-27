# 产品切换浮层

## 产品数据直接读取（2026-12-07）

`productData.ts` 直接返回接口的 groups，不检查分组、产品名称、描述、图标等内部字段。不裁剪扩展值或添加默认数据。仅保留 entry_path 的同域路径限制与 allowed 的明确布尔授权，避免错误导航或权限误放行；请求取消、401 和菜单头不变。

本说明覆盖侧栏品牌区域的产品切换入口。组件位于 `src/app/menu/ProductSwitcher.tsx`，接口及类型位于 `src/api/portalProducts.ts`，导航与权限判断位于 `src/app/menu/productData.ts`。验证见[依赖移除说明](../engineering/development.md#移除-zod-与字段校验2026-12-07)。

## 入口与交互

当前产品的本地图标及颜色映射使用 `product_code: "design"`，对应 `IconPhoto` 和绿色样式；没有旧产品代码别名。产品名称仍直接展示接口 `name`，不在前端替换服务端文案。当前态继续按 `/design/` 与 `entry_path` 匹配。

产品浮层通过 `PopoverContent positionMethod="fixed"` 使用视口定位，由共用组件透传到 Base UI `Positioner`。桌面侧栏也是固定定位，避免使用文档绝对定位时在页面滚动中不断补偿坐标。保留 Portal、锚点跟踪及边缘避让，背景页面仍可滚动，浮层超高时继续内部滚动；窗口变化和侧栏收起后仍根据品牌行锚点更新位置。其他未指定定位策略的 Popover 继续使用 Base UI 默认的 `absolute`。本次仅调整定位参数，不新增界面职责或状态，无需拆分组件。

`WorkspaceSidebar` 在品牌右侧放置 `ProductSwitcher`，只负责布局。菜单加载成功后才挂载侧栏；菜单加载失败时产品浮层尚未挂载，因此不会请求产品门户接口。组件内部维护浮层开关、分组数据、错误和重试次数；用户每次打开或重试时请求一次产品列表，关闭、重试或卸载时取消旧请求，旧响应不能覆盖新状态。加载中、空列表和失败分别显示状态文案，失败时提供重试。浮层使用现有 `Popover`，可通过关闭按钮、点击外部和 Escape 关闭；紧凑的“欢迎页”链接指向站点根路径 `/`。产品按钮以 `aria-label` 提供可访问名称，不叠加会覆盖侧栏收起按钮的悬浮提示。浮层从侧栏品牌行左下角展开，桌面展开态距视口左侧约 14px、顶部约 43px，宽度 580px、高度最多 620px；窄屏按视口缩窄，内容超高时在浮层内部滚动。桌面侧栏收起时品牌和产品按钮上下排列，窄屏卡片单列，较宽视口双列。触发图标使用 16px 的 `IconGridDots`；按钮为 30px 方形、9px 圆角，位于品牌名称右侧 7px。默认背景透明、图标 `#9aa3b2`，hover 使用 `#f7f9fc` 背景与 `#4a5160` 图标；打开及打开后 hover 使用 `#efe9ff` 背景、`#7b5bff` 图标和 `#d9ccff` 边框，颜色过渡为 150ms。保留焦点提示、可访问名称与浮层开关行为。本次仅调整既有品牌行和按钮样式，不增加独立业务区域。

分组与组内产品都严格按接口数组原顺序展示。产品卡片固定高 68px：名称和 `description` 均单行省略，`description` 为 `null` 时仍预留一行空位，因此不同分组的卡片保持等高。当前产品使用选中图标替代“当前”文案，选中图标与锁图标位于名称行右侧并水平居中；当前产品同时被锁定时两枚图标并排显示，名称为它们预留空间。已知 `product_code` 使用本地图标和颜色，未知产品使用通用图标；图标不是接口字段。可进入的产品卡片显示小手光标，`allowed: false` 的卡片显示禁用光标。`allowed: false` 的卡片整体置灰、名称行右侧显示小锁且禁止点击；不在卡片上显示 `blocked_reason` 文案，包括“未订阅”。`allowed: true` 且不是当前产品的卡片使用白色背景，点击后用浏览器根路径跳转到 `entry_path`。卡片禁用只是界面反馈，服务端仍需检查产品权限。

“当前”以 `import.meta.env.BASE_URL` 的路径为准：本应用构建基址为 `/design/`，与接口 `entry_path: "/design"` 去除末尾斜杠后匹配。它不从 `allowed` 推断，也不要求接口增加当前产品字段。若接口返回 `allowed: false`，仍保留选中图标，但卡片置灰并显示小锁。产品门户列表独立于本应用的用户菜单树，不改变 `MenuProvider`、路由授权或菜单显隐。当前侧栏只挂载在首页、项目、我的空间和 Skill库；画布 `/studio` 不展示此入口。

分组标题仅展示接口的 `name`，不展示 `code`（例如 `Traffic_growth`、`_ungrouped`）；`code` 仍保留在接口数据中，用作分组列表的 React `key`。

## 接口响应

`GET /sb-server/client/v1/portal/products` 使用 `src/api/client.ts` 的 `requestEnvelope`，并对完整同域路径设置 `baseURL: ''`，沿用 Bearer、`x-menu-path`、401 刷新和网络错误处理；请求不带 body。开发服务经 `/sb-server/` 代理请求真实服务，静态部署需要同源转发。接口函数原样返回三字段响应，公共层检查 `code` 和必填字符串 `msg`；格式错误显示“产品列表响应格式错误”，业务失败且 `msg` 为空时显示“产品列表加载失败”。`ProductSwitcher` 再由 `productData.ts` 校验 `data.groups` 及可导航的 `entry_path`。下面是**接口响应示例节选**，不代表持久化格式：

```json
{
  "code": 200,
  "msg": "请求成功",
  "data": {
    "groups": [
      {
        "code": "production",
        "name": "创意生产",
        "products": [
          {
            "product_code": "design",
            "name": "素材 design Agent",
            "description": "生成品牌图片与营销素材",
            "entry_path": "/design",
            "allowed": true,
            "blocked_reason": null
          }
        ]
      }
    ]
  }
}
```

| 字段 | 类型及必填条件 | 含义、默认值与约束 |
| --- | --- | --- |
| `code` | 必填 `number` | 公共请求层只将 `200` 视为成功；非 200 用 `msg` 构造错误，浮层显示该错误。无默认值。 |
| `msg` | 必填 `string` | 接口消息；业务失败时用于错误提示。无默认值。 |
| `data` | 成功时必填 `object`；失败时可缺省 | 成功响应正文。无默认值。 |
| `data.groups` | 必填 `array` | 业务分组；可为空，按数组顺序展示。无默认值。 |
| `data.groups[].code` | 必填 `string` | 稳定分组编码，用作分组列表的 React `key`，不在界面展示；例如 `insight`、`growth`、`production`，前端不限定枚举。无默认值。 |
| `data.groups[].name` | 必填 `string` | 分组显示名称。无默认值。 |
| `data.groups[].products` | 必填 `array` | 当前分组的产品；可为空，按数组顺序展示。无默认值。 |
| `data.groups[].products[].product_code` | 必填 `string` | 稳定产品编码，已知值映射本地图标；未知值使用通用图标。无默认值。 |
| `data.groups[].products[].name` | 必填 `string` | 产品名称。无默认值。 |
| `data.groups[].products[].description` | 必填 `string \| null` | 卡片说明；`null` 时不展示文字，卡片仍预留一行说明高度。无默认值。 |
| `data.groups[].products[].entry_path` | 必填 `string` | 站点根路径，例如 `/design`；必须以单个 `/` 开头，不允许反斜杠或控制字符，避免站外跳转。无默认值。 |
| `data.groups[].products[].allowed` | 必填 `boolean` | 当前用户能否进入产品；`false` 时卡片禁用。无默认值。 |
| `data.groups[].products[].blocked_reason` | 必填 `string \| null` | 接口返回的锁定原因；已知值为 `NOT_SUBSCRIBED`、`SUBSCRIPTION_EXPIRED`、`SUBSCRIPTION_INACTIVE`、`MEMBER_FORBIDDEN`。前端保留原始接口字段并校验类型，卡片不展示原因文字；锁定状态仍由 `allowed` 决定。不限制服务端后续新增值，无默认值。 |

浏览器运行态仅有 `open`、`groups`、`error` 和 `retry`，关闭后数据不持久化；再打开重新请求。它们不是接口字段，也不写入 `localStorage`。现有侧栏收起偏好仍见[工作区说明](workspace.md#功能与流程)。静态构建不提供产品列表示例；无站点转发或后端不可用时显示请求错误与重试入口。

## 验证重点

2026-12-16 入口样式验证：类型检查通过；Chrome 159 加载完整工作区并隔离门户接口，实际按钮为 30×30px、9px 圆角，hover 和打开后的 hover 配色与上述规则一致。打开可显示空列表，Escape 关闭并恢复焦点；展开态浮层起点约为视口 `(14px, 43px)`。此次只修改触发按钮样式及品牌行几何，沿用既有浮层职责；未重测真实门户权限与产品跳转，也未运行生产构建。侧栏整体结果见[菜单基础样式](menu-routing.md#侧栏菜单基础样式)。

定位回归需检查：桌面快速上下滚动时浮层位置稳定，浮层内部可滚动，侧栏展开／收起及窗口缩放后正确对齐，窄屏不越界，点击外部和 Escape 关闭正常。类型检查和构建不能替代这些浏览器交互检查。

2026-11-26 定位调整验证：`npm run typecheck` 与 `npm run build` 通过，构建保留大分包提示。浏览器工具因配置目录被占用未能连接，本轮未完成滚动交互及生产预览验收，不能据此宣称抖动已实测消除。

产品数据转换位于[productData.ts](../../src/app/menu/productData.ts)，当前没有独立的产品数据单测文件。页面验证需核对等高卡片、说明单行省略及空位、无“未订阅”等锁定原因文字、选中与锁图标在名称行右侧对齐并在双状态时并排、请求加载、失败重试、不同 `blocked_reason` 值下统一禁用态、`/design` 当前选中图标、可进入产品跳转、关闭后的取消、Escape 与焦点、桌面侧栏收起和窄屏单列；隔离模拟接口不能代替真实后端权限验收。
