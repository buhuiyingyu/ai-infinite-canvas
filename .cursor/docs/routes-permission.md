# 页面入口与权限

## 定位顺序

1. `src/main.tsx`：`BrowserRouter` 使用 Vite `BASE_URL` 作为 `/design/` 部署基址。
2. `src/app/App.tsx`：在 `me` 成功后挂载菜单 Provider，固定声明已实现的业务路由；Provider 在业务页挂载前核对后端菜单授权。工作台及 GitHub 回调路由懒加载 `src/page/canvaspage/CanvasApp.tsx`，后者负责项目切换与画布编排。
3. `src/app/routes.ts`：工作台 `/studio`、错误页 `/error`、GitHub 回调 `/oauth/github` 及工作台 URL 构造；这些路径是应用内部路径，由路由器添加部署前缀。
4. `src/page/projectpage/projectCanvasEntry.ts`：项目和画布目标的归属判断。
5. `src/page/projectpage/ProjectDefaultEntryRedirectPage.tsx`：项目默认入口跳转。
6. `src/api/workspaceMenu.ts` 校验并请求 Muse 工作区菜单。`src/app/menu/menu.ts` 剪掉无权页面的整棵子树、收集接口原始路径，并按 `BASE_URL` 转换应用内路径；`MenuProvider.tsx` 负责会话加载、取消、重试及公共 403 判断。字段说明见[菜单与路由](../../docs/features/menu-routing.md)，页面反馈见[403 页面](../../docs/features/forbidden.md)。

工作台 URL 涉及 projectId、ownerType、ownerId、flowId、chapter、shotId；修改跳转时复用 URL 工具并保留目标上下文，不能只更改显示页面而丢失归属。

## 实际入口分支

- `/workspace` 及子路径：旧入口已删除，进入 `/404`。
- `/projects/:projectId`：由 ProjectDefaultEntryRedirectPage 定位默认画布。
- `/projects` 及其余 `/projects/` 前缀：项目管理页面。
- `/oauth/github`、`/studio` 及工作台子路径：CanvasApp。
- `/assets` 与 `/assets/`：无独立路由，进入 `/404`，不重定向到我的空间。
- `/spaces`：MySpacePage，展示 Entity 与当前用户服务端资产的创作档案页签。
- `/skills`：SkillLibraryPage，仅展示标题。
- `/error`：启动时 `me` 查询的非 401 错误页，只显示错误说明；`from` 保存原应用内路径，刷新后 `me` 成功则返回原页。
- `/404`：当前用户资料加载成功后显示独立 404 页面，可返回工作区首页。
- 其他未匹配路径：当前用户资料与菜单加载成功后以替换导航进入 `/404`。工作区首页流程与 URL 字段见 [工作区说明](../../docs/features/workspace.md)，404 行为见 [404 页面](../../docs/features/not-found.md)。

上述业务入口还需工作区菜单中获准的 `/design`、`/design/projects`、`/design/spaces`、`/design/skills` 或 `/design/studio` 页面。接口原始路径保留在权限集合中，站内链接按 `/design/` 基址转换为应用内路径；不维护逐项菜单路径映射。`/projects/:projectId` 归 `/design/projects`，画布与 GitHub 回调归 `/design/studio`；已实现页面的所属菜单路径未返回或未获准时显示 403 并保留当前地址，旧 `/workspace/*` 进入 `/404`。所有运行模式的权限均由真实菜单决定；`/design/studio` 的 `hidden_entry: true` 只隐藏侧栏入口，不撤销直接地址访问。`allowed: false` 拒绝当前页面及全部后代。`/assets` 没有页面节点或页面路由。菜单缺少获准首页时根路径显示 403，不自动跳转；没有任何获准 Muse 入口时，未知路径仍进入没有返回按钮的 404。`/error`、`/404` 是本地系统入口；其他产品根路径通过普通链接整页导航，不在本应用挂载路由。

路由器的 `Link`、`useNavigate` 和 `useSearchParams` 处理 Muse 站内导航与项目／画布查询参数。新增 Muse 页面需在 `App.tsx` 加路由，后端菜单返回同基址的完整站点路径，并在公共权限路径归属逻辑中声明该页面；特殊子路径或回调入口归到对应菜单节点。其他产品根路径使用普通链接整页导航。不要在路由器的 `to` 中手写 `/design` 或直接派发 `popstate`。已实现路由缺少获准菜单路径时在业务页挂载前显示 403；未匹配路径通过末尾 `*` 路由进入 `/404`，已获准的前缀通配路由仍按各自页面处理。Vite 开发和预览服务在基址检查前将未知根路径的页面导航送往 `/design/404`，接口请求不受影响；正式部署仍需站点配置提供根路径规则。生产部署需要 `/design/*` 的页面回退，同时保留根 `/api/*` 给后端；详见 [404 页面](../../docs/features/not-found.md)与[开发与维护](../../docs/engineering/development.md#配置与源码关系)。

## 身份和角色

- `src/stores/authStore.ts` 初始和 clear 后的 `user` 均为 `null`；持久化 Token 从 `localStorage.access_token` 读取，用户资料只由 `me` 填充。
- 原 `useIsAdmin` 开发开关 Hook 无调用方，已移除；`me.roles` 尚无已确认的管理员判定规则。
- `src/api/client.ts` 的 Axios 拦截器处理适用请求的身份失效；当前主入口不安装旧 window.fetch 拦截器。
- `src/app/App.tsx` 在首次挂载且存在 `access_token` 时请求一次当前用户信息；加载期间暂不渲染业务路由，成功后将完整 `me.data` 写入 `useAuth.user`。无 Token 时跳转站点 `/user/login`；`me` 的 HTTP 401 由请求封装刷新或跳转；其他 `me` 失败进入 `/error`。详见 [身份与会话](../../docs/features/auth.md)。
- `me` 成功后才请求 `GET /sb-server/client/v1/products/design/workspace`，开发服务走真实代理，静态部署需转发同源接口。加载失败可重试；没有获准 Muse 入口时，已实现业务页显示 403，未知路径显示没有返回按钮的 404。菜单页面可见性不代替服务端授权，真实接口联调还需核对 `x-menu-path` 当前发送的 `/design` 前缀。
- 无 Token 和 Axios 失效两处登录跳转都携带 `redirect`，值为跳转前的完整 URL；字段格式见[登录跳转参数](../../docs/features/auth.md#登录跳转参数)。

前端角色判断不是服务端授权。变更入口时追踪实际调用链，分别检查未登录、身份失效、普通用户、管理用户及开发模式；不要假定后端动态菜单决定全部页面权限。

前端开发开关仅控制管理界面显示，不代表服务端授权。真实后端权限未在本轮验证，不能从页面可见性推断服务端访问权限。运行记录见 `.cursor/docs/project-audit.md`。
