# 403 页面与菜单权限拦截

本文说明已实现的 Muse 页面缺少获准菜单路径时的页面反馈、地址保持和授权边界。菜单接口字段定义见[菜单与路由](menu-routing.md#接口响应结构)。

## 页面行为

[ForbiddenPage](../../src/page/errorpage/ForbiddenPage.tsx) 将 403 提示和菜单提供的返回路径交给 [ErrorPageCard](../../src/page/errorpage/ErrorPageCard.tsx) 展示。卡片不查询权限，也不发起重定向。

当前用户信息与工作区菜单加载成功后，`MenuProvider` 从 `allowed: true` 的菜单树收集获准 Muse 页面路径。`allowed: false` 的父页面连同后代一起剪掉；`hidden_entry: true` 只影响侧栏展示，获准路径仍保留。已实现的业务路由没有对应获准路径时，包括后端完全未返回该页面节点，Provider 在业务页面挂载前显示全屏 403 页面，不执行导航，因此浏览器路径、查询参数和 hash 保持原样。例如未获准的 `/design/projects` 仍停留在该地址并显示 403。

`/projects/:projectId`、`/projects/*` 沿用 `/design/projects` 的权限；`/studio/*` 和 `/oauth/github` 沿用 `/design/studio`。首页 `/design/` 缺少获准菜单节点时显示 403，不再跳到其他获准页面。`/spaces` 和 `/skills` 各自要求同名 Muse 菜单路径。`/error`、`/404` 及本应用未实现的地址不参与菜单授权；未知地址继续进入 `/design/404`。后端返回了尚无前端页面组件的 Muse 路径也仍进入 404。

403 页面沿用[404 页面](not-found.md)的居中卡片、字号、间距和按钮样式，只显示 403 状态码、“暂无权限”标题与无权访问说明；存在其他获准的 Muse 页面时，“返回工作区”链接指向 `landingPath`。首页可能无权，因此按钮不固定指向首页。没有获准 Muse 页面时隐藏按钮。403 页面不挂载业务页面或工作区侧栏。菜单加载失败仍显示原有重试状态；`me` 或 Token 失败仍按[身份与会话](auth.md)处理。

这里的 403 是浏览器应用内的页面状态，不代表 HTML 导航响应的 HTTP 状态码为 403，也不能替代服务端对业务接口的授权校验。

## 数据与实现

接口仍使用 `page.allowed: boolean` 与 `page.hidden_entry: boolean`，字段定义见[菜单协议](menu-routing.md#接口响应结构)。React 运行态的 `items` 是剪枝后的授权树，`paths` 是其中获准 Muse 页面的接口原始路径集合；不再派生 `deniedPaths`。两者按当前用户和会话隔离，不写入浏览器存储。`getPermissionPath` 只为已实现业务路由返回所属接口路径；返回路径不在 `paths` 中时显示 403，返回 `null` 时由现有系统页或 404 路由处理。

源码入口：[菜单派生与路径归属](../../src/app/menu/menu.ts)、[公共权限判断](../../src/app/menu/MenuProvider.tsx)、[403 页面](../../src/page/errorpage/ForbiddenPage.tsx)。当前本地 [部署基址浏览器检查](../../scripts/design-base.browser.test.ts) 验证 `/design/projects` 的菜单授权与刷新；[菜单定向测试](../../src/app/menu/menu.test.ts)核对 design 产品标识、首页与隐藏画布授权，以及用户提供的完整响应；早期记录中的 `MenuProvider.test.tsx` 当前不存在，不作为可执行入口。父页面拒绝、缺少获准路径、隐藏入口、空菜单、URL 查询与 hash 保留、菜单加载失败和无 Token 优先级仍是完整权限回归的检查项。Mock 检查不代表真实后端授权验收。
