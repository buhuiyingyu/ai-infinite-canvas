# 目录与文件归属

本表列出当前主要入口，不是要求创建同名模块的模板。页面文件按页面归属放置；跨页面且无单一业务归属的业务组件放 `src/page/components/`，通用 UI 组件放 `src/components/`。

| 路径 | 职责 |
| --- | --- |
| `src/main.tsx` | React 挂载、主题、通知、弹窗宿主和错误边界 |
| `src/app/App.tsx` | 页面路由选择与画布工作区懒加载 |
| `src/page/canvaspage/CanvasApp.tsx` | 画布装配、项目切换、保存、刷新及任务恢复 |
| `src/page/mainpage/` | 工作区首页及新建项目入口 |
| `src/page/components/` | 跨页面业务组件；`assets/` 放创作档案与画布浮层共用分类、服务端列表、图片卡片和媒体样式 |
| `src/page/projectpage/` | 项目管理、资产查看和项目画布入口；`components/` 放项目业务组件 |
| `src/page/assetpage/` | 资产事件与展示模型；`components/` 放上传展示、预览及裁剪组件，画布创作档案浮层位于 `canvaspage/panels/`，不再提供独立页面或共用列表 |
| `src/page/spacepage/` | 我的空间页面、Entity／创作档案页签与创作档案样式 |
| `src/page/canvaspage/` | 画布视图、节点、边、能力和序列化；图状态位于 `src/stores/canvasStore.ts` |
| `src/page/canvaspage/runner/` | DAG 调度、Mock/远程节点执行与资源引用处理 |
| `src/page/canvaspage/flows/` | 流程库、子流程编辑及模板 |
| `src/page/canvaspage/chat/` | 聊天界面、会话恢复及画布同步；标签和实时运行状态位于 `src/stores/` |
| `src/page/canvaspage/models/` | 模型选择面板 |
| `src/page/canvaspage/inspector/` | 节点检查和属性编辑 |
| `src/page/errorpage/` | 当前用户加载失败页，以及同层级的 403、404 页面 |
| `src/components/ui/` | shadcn/ui 基础组件和项目 UI 封装 |
| `src/components/` | 通用 UI 层的面板、Portal、Markdown 和消息组件 |
| `src/app/` | 应用编排、路由、导航和保存协调 |
| `src/api/` | 按业务命名的接口文件、请求封装、公共 DTO、SSE 解析、流程图适配与保存保护；`mock/` 放模拟后端、节点按钮和测试 |
| `src/lib/auth/` | 登录跳转和角色判断；身份状态位于 `src/stores/authStore.ts`，401 处理位于 `src/api/client.ts` |
| `src/lib/resources/` | 图片资源管理、缓存和释放服务；资源运行态位于 `src/stores/resourceRuntimeStore.ts` |
| `src/stores/`、`src/storeHooks/` | 九个 Zustand 状态定义及其对应的 React 组合选择器；上传句柄位于 `src/stores/uploadRuntimeStore.ts` |
| `src/page/canvaspage/chat/museCanvasMedia.ts` | 聊天生成结果按 taskId 补取、落图与保存 |
| `src/lib/models/` | 公共目录模型选项、模型标识及能力参数转换 |
| `src/types/` | 声明补充、兼容声明和画布智能类型 |
| `public/` | 静态资源 |
| `scripts/` | 画布测量和页面截图辅助脚本 |
| `src/styles/`、`src/lib/` | 全局样式、主题及共用能力 |
| `docs/` | `README.md` 为统一索引，`features/` 为功能、数据格式与字段说明，`engineering/` 为共用能力和工程说明 |
| `.cursor/` | AI 规则、事实说明和工作流 |

根配置包括 `package.json`、`tsconfig.json`、`vite.config.ts`、`components.json` 和 `.env.example`。环境配置核查使用示例与代码，不输出本地环境秘密。

当前工作区没有 `src/page/admin/` 与 `src/page/memory/` 目录；记忆面板源码已删除而 `CanvasApp.tsx` 仍导入，详见[记忆说明](../../docs/features/memory.md)。

完整归属规则见 `docs/source-structure.md`。工作区共享引用见 `.cursor/docs/architecture.md`。`dist/` 和依赖目录属于生成输出，不手动维护。

## 辅助脚本的前提

`scripts/design-key-route-capture.mjs` 和 `scripts/design-checklist-screenshots.mjs` 是依赖已有服务与浏览器的截图脚本，不是默认测试套件。其默认端口与当前 Vite 配置不同，前者还要求项目/章节标识；运行前读脚本和参数，不能直接把它们当作无副作用的离线检查。

最近的验证边界见 `.cursor/docs/project-audit.md`。
