# 架构与运行关系

## 启动和界面

`index.html` 加载 `src/main.tsx`，后者挂载主题、弹窗、通知、错误边界与 `src/app/App.tsx`。当前入口不再安装旧 window.fetch 鉴权拦截器，Axios 鉴权和 401 处理在 `src/api/client.ts`。App 通过动态导入加载 `src/page/canvaspage/CanvasApp.tsx`，其内部保存、刷新、任务恢复与面板挂载逻辑整体迁移；应用入口及项目/画布切换需要同时查看 App、CanvasApp、路由工具和项目入口逻辑，不能假定单一配置文件决定所有导航。

UI 基础层在 `src/components/ui/`；业务面板按职责放在 `src/page/` 各模块；画布视图和状态在 `src/page/canvaspage/`。状态按领域分布，具体见 `.cursor/docs/state-storage.md`。

生产构建采用 Vite/Rollup 自动分包，不再按功能目录配置 `manualChunks`。静态调用关系横跨 API、画布、执行与公共 UI，目录归属不等于可独立初始化的分包边界。源码动态导入保留独立编辑器等模块；实现、包体影响和验证依据见 [构建说明](../../docs/engineering/development.md#生产分包与按需加载)。

## 请求、聊天与执行

- 业务接口分布在 `src/api/`，普通请求及流请求封装在 `src/api/client.ts`。数据格式与字段说明从 `docs/README.md` 按功能查找。
- 聊天流复用 `src/api/sse.ts`，运行恢复和结果展示由 `src/page/canvaspage/chat/` 编排。
- 画布结果通过现有聊天同步、图状态和资源管理链路落地，节点执行由 `src/page/canvaspage/runner/dag.ts` 选择对应执行器。
- 项目业务服务经 `src/lib/flows/cardBundleSave.ts` 按画布和节点已读版本保存完整卡片包；持久化清理逻辑在画布工具中。

对应说明：[请求与接口](../../docs/engineering/requests.md)、[聊天](../../docs/features/chat.md)、[画布](../../docs/features/canvas.md)、[执行](../../docs/features/runner.md)。跨功能核查入口保留在 `.cursor/docs/request-proxy.md`、`.cursor/docs/sse-streaming.md` 和 `.cursor/docs/canvas-runner.md`。

## 共享协议来源

下列路径相对 Web 根目录，当前使用的共享源码已迁入项目并使用 Aideaon 名称，来源可在 `vite.config.ts` 与 `tsconfig.json` 核查：

| 别名 | 实际来源 |
| --- | --- |
| `@` | `src/` |
| `@aideaon/canvas-layout` | `src/shared/aideaon/canvas-layout/index.ts` |
| `@aideaon/flow-anchor-bindings` | `src/shared/aideaon/flow.anchor-bindings.ts` |
| `@aideaon/flow-production-metadata` | `src/shared/aideaon/flow.production-metadata.ts` |
| `@aideaon/image-view-controls` | `src/shared/aideaon/image-view-controls/` |

修改契约时先定位上述本地源文件和调用方，保持运行时与 TypeScript 别名一致。视角控制运行时为 `index.mjs`，类型入口为 `index.d.ts`；源码入口、许可证和实现说明见 [工程说明](../../docs/engineering/development.md#aideaon-共享源码)。

## 导航、开放工作区与依赖解析

`src/main.tsx` 挂载 React Router v7 `BrowserRouter`，以 Vite `BASE_URL` 作为 `/design/` 基址；`src/app/App.tsx` 集中声明页面路由。站内链接和程序跳转使用路由器，画布与项目查询参数也由路由器同步；已删除手写 `src/app/navigate.ts`。`src/app/routes.ts` 的 URL 构造只返回应用内路径，页面前缀由路由器处理。API 基址独立，生产默认仍为 `/api`。

身份初始值为本地开放工作区用户，清理身份后也恢复该用户；Token 存储和请求头行为见 `.cursor/docs/request-proxy.md`。

共享根现在指向项目内 `src/shared/aideaon/`，不再要求相邻外部仓库。旧聊天画布计划协议已随无调用模块删除；迁入源码的相对导入均限定在本地共享目录内。
