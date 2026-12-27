# 项目概览

Aideaon Web 是工作区中的 `@Aideaon/web` 应用，提供项目与资产管理、无限画布、节点工作流、AI 聊天及管理界面。开发事实以 `package.json`、`vite.config.ts` 和当前代码为准。

对外品牌名称为 Aideaon，页面文案、提示词和新生成内容使用该名称。

## 技术与入口

- React 19、TypeScript 严格模式、Vite 5；入口为 `index.html` → `src/main.tsx` → `src/app/App.tsx`。
- UI 使用 shadcn/ui 基础组件、Base UI 和项目封装；配置在 `components.json`。
- 样式使用 Tailwind 4、CSS 变量和主题样式；界面只维护一套默认样式，具体入口见 `.cursor/docs/ui-patterns.md`。
- 画布使用 `@xyflow/react`，状态使用 Zustand；节点调度在 `src/page/canvaspage/runner/`。
- 业务请求在 `src/api/`，请求封装在 `src/api/client.ts`，聊天流在 `src/api/chat.ts`，底层 SSE 解析在 `src/api/sse.ts`。按功能拆分的数据格式与字段说明见 [项目文档索引](../../docs/README.md)。
- 富文本使用 Tiptap，视频裁剪使用 FFmpeg；以当前源码和 package 声明为准，不根据旧依赖清单推断功能。
- 项目声明 Vitest、jsdom 和 Playwright；`npm test` 执行当前 Vitest 单测，Playwright 辅助脚本仍需按各自前提单独运行。

## 工作区

对外品牌名称为 Aideaon，页面文案、提示词和新生成内容使用该名称。

开发、Mock、构建和验证命令统一见 `.cursor/docs/testing-validation.md`。不要直接编辑 `node_modules/`、`dist/` 等生成目录。

## 导航

- 文件归属：`.cursor/docs/directory-map.md`。
- 运行关系：`.cursor/docs/architecture.md`。
- 画布和执行：`.cursor/docs/canvas-runner.md`。
- 风险及待核查配置：`.cursor/docs/known-risks.md`。

## 当前运行形态

最新检查见 [2026-10-09 复查记录](project-audit.md#2026-10-09-代码与说明文档复查)：完整静态检查和构建通过，但生产预览在模块初始化阶段报错，不能据构建成功断言页面可用。下文带日期的结果保留为历史记录。

当前用户初始为 `null`；若存在 `access_token`，应用启动时请求 `me` 并只保存 `id/tenant_id/username`。无 Token 时带当前完整 URL 的 `redirect` 跳转 `/user/login`；`me` 非鉴权失败进入 `/error`。项目管理入口为 `/projects`，工作台为 `/studio`；详情见 `.cursor/docs/routes-permission.md`。

2026-09-29 完成源码目录及关键链路核查、全量现有单测、类型检查、生产构建和三个入口的隔离 Mock 页面检查。测试和 Mock 页面检查通过，类型检查与生产构建失败；具体范围、错误和限制只在 `.cursor/docs/project-audit.md` 维护，不将这些结果概括为“项目全部通过”。

2026-09-30 修正共享仓库路径并清理配置后，现有 9 项单测和生产构建通过；类型检查仍有既有错误。
