# 404 页面与未知页面路径

本文档说明未知页面路径如何进入 404 页面。这里的 404 是页面导航状态；接口返回 HTTP 404 时保持原请求处理，不触发页面跳转。

## 页面行为

[NotFoundPage](../../src/page/errorpage/NotFoundPage.tsx) 通过 `useMenu` 读取可用入口，再将 404 文案和链接交给 [ErrorPageCard](../../src/page/errorpage/ErrorPageCard.tsx)。无可用入口时同时隐藏返回链接和文案中的返回提示。

应用使用 `/design/` 基址。当前用户信息与[菜单](menu-routing.md)加载成功后，`src/app/App.tsx` 的末尾 `*` 路由将本应用未实现的路径以替换导航转到 `/404`，浏览器地址为 `/design/404`。已实现业务路由缺少获准菜单路径时由[公共 403 判断](forbidden.md)直接渲染，浏览器地址保持原样。404 页面通过 `src/app/menu/MenuProvider.tsx` 的 `useMenu()` 读取可空的返回入口；存在获准 Muse 页面时提供“返回工作区”链接，返回地址取决于真实菜单授予的落地页。菜单没有任何获准 Muse 页面时仍显示 404，但隐藏返回链接，说明文案只提示检查链接。替换导航避免浏览器返回键再次落到未知页面路径；后端返回尚无前端页面组件的 Muse 路径时也会进入 404。

示例：已登录用户访问 `/design/unknown-page`，进入 `/design/404`；点击“返回工作区”进入 `/design/`。无 Token 及 `me` 查询失败继续按[身份与会话](auth.md)处理：先进入登录流程或 `/error`，身份与菜单就绪后才展示 404 页面。

`/projects/*` 与 `/studio/*` 是现有前缀路由；分别需要新菜单树中获准的 `/design/projects` 或 `/design/studio` 页面才可进入。后端未返回所属路径或返回 `allowed: false` 时，其子路径显示 403 并保留地址。旧 `/workspace/*` 不再重定向，进入 `/404`。`allowed: false` 会拒绝页面及全部后代；`hidden_entry: true` 不撤销直接地址访问。项目、画布或接口资源不存在仍由业务请求处理，不由本页判断。

## 未带 `/design/` 的路径

旧页面基址不再提供兼容：本地开发与预览中的旧地址按普通未知页面处理，统一进入 `/design/404`，不会把旧业务子路径迁移到新页面。

Vite 开发服务与本地预览服务在内置基址检查前，使用 `vitePageRedirect.ts` 规范化应用入口并处理应用基址外的未知页面导航。仅 `GET`、接受 HTML 且目标为浏览器文档的请求会被考虑；`/design` 返回 302 到 `/design/`，查询参数保持不变，例如 `/design?from=portal` 跳到 `/design/?from=portal`；未知根路径如 `/543543543` 返回 302，目标为 `/design/404`。`/`、`/design/*`、`/user`、`/user/*` 和 `createDevProxy()` 提供的接口前缀继续交给原处理器。接口路径包含前缀自身及其子路径；接口返回 404、非页面请求与静态资源请求均不被该中间件重定向。

正式部署不运行 Vite 中间件。部署站点需在实际站点配置中设置 `/design` 到 `/design/` 的重定向并保留查询参数；若也要让未知根路径跳到 `/design/404`，还需为页面导航设置兜底，同时保留登录、接口和资源的原有路由及响应状态。本仓库没有可修改的实际站点配置，本次未发布部署规则。前端路由和 302 跳转也不保证最终页面的 HTTP 状态码为 404。

## 源码与验证重点

- [路由装配](../../src/app/App.tsx)、[菜单上下文](../../src/app/menu/MenuProvider.tsx)、[404 页面](../../src/page/errorpage/NotFoundPage.tsx)。404 与 [403 页面](../../src/page/errorpage/ForbiddenPage.tsx) 同位于 `src/page/errorpage/`。
- [Vite 配置](../../vite.config.ts)、[根路径页面中间件](../../vitePageRedirect.ts)。本地定向测试为 `vitePageRedirect.test.ts`，执行 `node node_modules/vitest/vitest.mjs run vitePageRedirect.test.ts`，覆盖入口补斜杠、查询参数保留和既有请求放行规则；测试文件受仓库 `.gitignore` 规则忽略。
- 核对未知应用内路径、未知根路径、已实现页面缺少获准菜单路径时保持原地址并显示 403、空菜单时 404 隐藏返回链接、无 Token 时的登录优先级，以及所有开发代理前缀与资源请求仍由原处理器处理。部署时另核对实际站点的页面回退和 API 404 响应。
