# 身份与会话

本文档说明当前用户查询、Token 刷新和登录失效处理。接口结构依据用户提供的响应样例；样例之外的字段可空性、枚举和服务端默认值尚未确认。

启动时当前用户信息加载失败，由 [CurrentUserErrorPage](../../src/page/errorpage/CurrentUserErrorPage.tsx) 直接渲染 [ErrorPageCard](../../src/page/errorpage/ErrorPageCard.tsx)，保留 `role="alert"` 和紧凑间距。此时无需读取菜单，不展示状态码或返回链接。

身份运行态定义位于 `src/stores/authStore.ts`。应用入口通过 `src/storeHooks/useAuthStatus.ts` 浅比较订阅 Token、用户、加载状态与会话版本；画布工作区仅订阅 `user` 字段，避免其他身份状态变化触发整页渲染。API 请求层仍直接从 `authStore.ts` 读取当前 Token 与操作，避免加载画布状态。此次目录调整不改变 `localStorage.access_token` 格式、`me` 来源及 401 时序；共享状态用法见[状态目录](../engineering/state-stores.md)。

公共请求拦截器对所有业务接口统一写入 `x-menu-path: window.location.pathname` 并覆盖调用方旧值，上传和 `muse_canvas` 不再使用固定菜单。Token 刷新请求也使用当前 pathname；查询参数和锚点不进入该头。签名文件直传仍独立于业务鉴权，不附加菜单头，详见[请求说明](../engineering/requests.md#输入身份和错误字段)。

## 接口

| 接口 | 源码入口 | 请求 | 返回与处理 |
| --- | --- | --- | --- |
| `GET /api/v1/func/users/me` | `getCurrentUser()`，`src/api/auth.ts`；`src/app/App.tsx` 启动时调用 | 无请求体；使用完整路径并覆盖默认 `baseURL`，共用拦截器添加当前 Bearer Token 和 `x-menu-path` | `code === 200` 且 `data.id` 为非空字符串时，仅将 `id/tenant_id/username` 保存为 `useAuth.user` |
| `POST /api/v1/auth/token/refresh` | `refreshAccessToken()`，`src/api/client.ts` 内部 | 无请求体；使用当前 Bearer Token，手动添加 `x-menu-path` | 仅当 HTTP 成功、`code === 200` 且 `data.access_token` 为非空字符串时保存新 Token |

`me` 使用后端指定的完整路径 `/api/v1/func/users/me`，该请求设置 `baseURL: ''`，避免与默认 `/api` 重复拼接。`src/api/auth.ts` 只定义原始三字段响应和请求，`requestEnvelope` 在公共请求层检查业务码；`App.tsx` 仅校验成功响应的 `data.id`；`authStore.setUser` 从完整响应中提取 `id/tenant_id/username`。应用首次挂载时，有 `access_token` 才调用一次；开发环境的 `StrictMode` 重复 effect 不会再发一次。无 Token 时直接以 `location.replace` 跳转站点 `/user/login`，不挂载业务页。请求期间显示加载界面；若当前是错误页，成功后返回 `from` 指定的站内页面。HTTP 401 交给共用拦截器刷新并重试一次，刷新失败清理 Token 后跳转登录页；清理会话后到达的旧 `me` 响应不会回写用户。刷新 URL 由 `API_BASE=/api` 和 `/v1/auth/token/refresh` 组成；刷新使用独立 Axios 请求，避免其 401 再次进入共用响应拦截器。

`me` 的其他失败（非 401 HTTP 错误、网络错误、业务码不是 `200`、缺少非空字符串 `data.id`）会以替换导航进入应用内 `/error`，浏览器地址为 `/design/error?from=...`。错误页只显示“用户信息加载失败”及说明，不提供重试按钮；`from` 记录原应用内路径、查询和锚点。刷新错误页会重新执行启动时的 `me` 查询，成功后返回 `from`；无效、站外或再次指向错误页的 `from` 回到 `/`。仅启动时 `me` 的错误使用此页面，其他业务请求保持原有错误处理。

`me` 成功后，应用另行请求[工作区菜单接口](menu-routing.md)；已实现业务页面缺少获准菜单入口时由 `MenuProvider` 显示 403。菜单加载失败显示独立的“菜单加载失败”及重试按钮，不走 `me` 的 `/error` 页面；菜单数据按用户 ID 与会话版本限定在当前运行态，不写入 `useAuth.user` 或 `localStorage`。Mock mode 返回新接口结构的本地示例，其他 mode 请求后端。

错误页组件位于 [CurrentUserErrorPage.tsx](../../src/page/errorpage/CurrentUserErrorPage.tsx)，`src/app/App.tsx` 保留原有 `me` 鉴权时序；`MenuProvider.tsx` 仅在 `me` 成功后挂载并加载菜单。

## 登录跳转参数

`src/lib/auth/loginRedirect.ts` 的 `buildLoginUrl()` 为启动无 Token 和 Axios 身份失效两种登录跳转构造同站点 `/user/login` 地址：启动时没有 Token 使用 `location.replace`；Axios 刷新失败或原请求重试仍为 HTTP 401 时，在清理身份前记录目标，再使用 `location.assign`。两者都将跳转前的 `window.location.href` 作为 `redirect`，包含协议、主机、`/design` 路径、查询参数和锚点；`URLSearchParams` 负责参数编码。侧栏用户菜单的主动退出不调用此函数：先调用 `useAuth.clear()` 删除 `localStorage.access_token`、清空运行态用户并使旧会话响应失效，再直接跳转 `/user/login`，不带 `redirect`。登录页如何消费自动跳转的参数仍需与站点联调。

浏览器导航地址示例（虚构域名）：`/user/login?redirect=https%3A%2F%2Fexample.com%2Fdesign%2Fstudio%3FprojectId%3D1%23node`。解码后的 `redirect` 为 `https://example.com/design/studio?projectId=1#node`。

| 登录页查询字段 | 类型 | 必填条件与含义 | 默认值 / 约束 |
| --- | --- | --- | --- |
| `redirect` | `string` | 启动无 Token 或 Axios 身份失效时必填；主动退出时不提供；登录前的完整页面 URL | 从当时的 `window.location.href` 取得，不单独设置默认值；由 `URLSearchParams` 编码 |

`me` 响应示例（接口数据节选；标识、地址和时间均为虚构值；角色中的菜单数据不参与当前侧栏，也不再由前端类型定义）：

```json
{
  "code": 200,
  "msg": "请求成功",
  "data": {
    "username": "demo.user",
    "id": "10001",
    "uuid": "00000000-0000-4000-8000-000000000001",
    "email": "demo@example.com",
    "status": 1,
    "identities": 1,
    "tenant_id": "20001",
    "is_multi_login": 1,
    "fake_password": 0,
    "join_time": "2026-01-01 10:00:00",
    "last_login_time": "2026-01-02 10:00:00",
    "roles": [{
      "name": "管理员", "status": 1, "remark": "示例角色", "id": "30001",
      "created_time": "2026-01-01 10:00:00", "updated_time": null
    }],
    "manager_tenant": {
      "id": "20001", "name": "示例租户", "address": "示例地址", "remark": "",
      "status": 1, "join_time": "2026-01-01 10:00:00",
      "created_time": "2026-01-01 10:00:00", "manager_id": "10001"
    }
  }
}
```

| 字段路径 | 类型 | 样例中的存在与含义 | 默认值 / 约束 |
| --- | --- | --- | --- |
| `code`、`msg` | `number`、`string` | 均存在；业务码与提示 | 成功样例为 `200`、`请求成功`；其他值与默认值未定义 |
| `data.username`、`id`、`uuid`、`email`、`tenant_id` | `string` | 均存在；用户名、用户 ID、UUID、邮箱和租户 ID | ID 为字符串以免大整数失真；默认值未定义 |
| `data.status`、`identities`、`is_multi_login`、`fake_password` | `number` | 均存在；状态、身份、多端登录和密码标记 | 样例值分别为 `1`、`1`、`1`、`0`；枚举与默认值未定义 |
| `data.join_time`、`last_login_time` | `string` | 均存在；加入及最近登录时间 | 样例格式 `YYYY-MM-DD HH:mm:ss`；时区和默认值未定义 |
| `data.roles` | `CurrentUserRole[]` | 存在；角色列表 | 是否可空及默认值未定义 |
| `roles[].name`、`id`、`remark` | `string`、`string`、`string \| null` | 均存在；角色名、ID、备注 | 默认值未定义 |
| `roles[].status`、`created_time`、`updated_time` | `number`、`string`、`string \| null` | 均存在；状态、创建和更新时间 | 更新时间可为 `null`；其他枚举和默认值未定义 |
| `data.manager_tenant` | 对象 | 存在；管理租户 | 是否可空及默认值未定义 |
| `manager_tenant.id`、`name`、`address`、`remark`、`manager_id` | `string` | 均存在；租户 ID、名称、地址、备注、管理员 ID | 默认值未定义 |
| `manager_tenant.status`、`join_time`、`created_time` | `number`、`string`、`string` | 均存在；状态、加入和创建时间 | 状态样例为 `1`；枚举、时区和默认值未定义 |

TypeScript 类型只描述当前身份与角色字段；服务端可能返回其他字段，前端未验证完整响应正文。

## 浏览器状态与持久化

`useAuth.user` 是浏览器运行态的 `Pick<CurrentUserResponse['data'], 'id' | 'tenant_id' | 'username'> | null`，只保留用户 ID、租户 ID 和用户名；完整接口响应仅在当前请求中使用；`code`、`msg` 是接口响应元信息，不属于用户对象。页面使用 `user.id` 作为用户标识。无 Token、查询失败或清理身份后为 `null`，此时只显示跳转过程或错误页面，不初始化工作区；不构造默认用户，也不从 Token 解码资料。刷新页面时重新调用 `me`，用户资料不单独持久化。

| 运行态字段 | 类型 | 初始值与含义 |
| --- | --- | --- |
| `token` | `string \| null` | 从 `localStorage.access_token` 读取；无值时为 `null` |
| `user` | `{ id: string; tenant_id: string; username: string } \| null` | 初始为 `null`；成功查询后从 `me.data` 取得三个字段，不保存角色、邮箱及时间等其余资料 |
| `userLoading` | `boolean` | 初始为是否有 Token；查询完成后为 `false`，避免用户信息未加载时初始化页面 |
| `sessionVersion` | `number` | 初始为 `0`；清理身份时递增，使旧会话的异步响应失效 |

唯一身份持久化格式为 `localStorage.access_token` 的原始字符串值，不带 `Bearer ` 前缀。身份摘要只存在于 Zustand；页面关闭后由 `me` 重新获取完整接口响应。后端 `roles` 尚无已确认的管理员判定规则，管理界面仅在有用户且开发开关启用时可见。

刷新响应示例（接口数据，Token 为占位值）：

```json
{ "code": 200, "data": { "access_token": "new-example-token" } }
```

| 字段路径 | 类型 | 成功条件与含义 | 默认值 / 约束 |
| --- | --- | --- | --- |
| `code` | `number` | 必须为 `200`；业务成功码 | 其他值与默认值未定义 |
| `data.access_token` | `string` | 必须为非空字符串；新的访问令牌 | 保存前去除首尾空白；默认值未定义 |

## HTTP 401 与存储

普通请求与经 `apiFetch` 发出的流式、上传请求收到 HTTP 401 后，并发请求共用一次刷新。成功时调用 store 的 `setToken`，将原始 Token 保存到 `localStorage.access_token` 并更新运行态，已获取的 `user` 保持不变；每个原请求最多因 401 重试一次。若其他请求已更新 Token，则直接用新 Token 重试。刷新期间主动退出或重新登录时，不用旧响应覆盖当前会话。

刷新失败、响应无有效 Token、或原请求重试后仍为 401 时，先构造包含 `redirect` 的登录地址，再调用 `clear` 删除 `access_token`，清空运行态用户，提示一次并跳转站点已有的 `/user/login`。Mock 命中的请求不经过真实 HTTP 拦截器。HTTP 401 的鉴权重试独立于 GET/HEAD 无 HTTP 响应时的网络重试；其他请求细节见[请求与接口](../engineering/requests.md)。

当前仓库没有 `src/app/App.auth.test.tsx` 和 `src/api/client.test.ts`；下述历史核查记录不能作为当前单测覆盖。`scripts/auth-startup-smoke.mjs` 可在隔离生产预览中检查浏览器导航、两处登录跳转的 `redirect` 与刷新流程；真实后端响应和站点登录页仍需联调。

历史核查（当时）：两份定向 Vitest 文件共 13 项、TypeScript 类型检查、production 构建、`auth-startup-smoke.mjs` 与 `canvas-route-loading-smoke.mjs` 均通过。`default-style-smoke.mjs` 已进入页面检查，但在等待资产网格时超时；该脚本的空资产夹具限制仍需单独处理。本次浏览器检查使用隔离响应，没有验收真实后端或站点登录页内容。

本次 `redirect` 调整重新运行两份定向 Vitest 文件（13 项）、TypeScript 类型检查、production 构建和 `auth-startup-smoke.mjs`，均通过；浏览器脚本分别检查无 Token 与刷新失败跳转时的完整 URL。登录页实际读取 `redirect` 并返回原页面的行为仍需站点联调。
