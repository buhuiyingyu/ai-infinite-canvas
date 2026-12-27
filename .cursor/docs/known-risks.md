# 高风险入口与待核查项

这里记录修改时需要核查的边界，不表示以下各项均存在缺陷。

| 范围 | 核查入口与影响 |
| --- | --- |
| 旧快照覆盖新图 | `src/lib/flows/cardBundleSave.ts`、`src/page/projectpage/projectCanvasEntry.ts`；版本或归属丢失可能覆盖其他目标或新结果 |
| 聊天恢复与重复回写 | `src/page/canvaspage/chat/chatRunRecovery.ts`、`src/page/canvaspage/chat/museCanvasMedia.ts`；运行恢复必须配合 taskId 结果去重 |
| 异步跨项目回写 | `src/page/canvaspage/chat/chatSessionKey.ts`、`src/stores/canvasStore.ts`；不要以当前页面替代任务原归属 |
| 登录失效与任务业务错误混淆 | `src/api/client.ts` 的 Axios 拦截器；HTTP 401 使用共用身份恢复流程，任务业务错误不能直接触发退出 |
| 开发权限与生产权限混淆 | 原开发权限 Hook 已移除；管理功能仍需核对实际服务端授权 |
| 生成内容与预览 | `src/page/canvaspage/nodes/taskNode/richTextDocument.tsx` 和聊天渲染；旧网页节点桥接文件已不在当前源码中 |
| 媒体资源生命周期 | `src/lib/resources/`、`src/stores/uploadRuntimeStore.ts`；释放、取消和持久化必须遵循所属模块 |
| 共用类型漂移 | `vite.config.ts`、`tsconfig.json`；本地共享协议与运行时类型入口保持同一来源 |
| 生产分包与初始包体 | `vite.config.ts` 已移除导致循环与初始化失败的 manualChunks；四入口恢复渲染，主包增至约 2.16 MB，后续分包优化需验证初始化和动态编辑器 |
| 公共模型配置与任务契约 | `src/api/canvasModels.ts`、`src/api/canvasConfig.ts` 与现有任务接口；旧供应商目录和 Mock 模型已移除，仍需联调公共模型 ID、能力参数及任务结果 |

## 已确认的配置和验证限制

- `components.json` 的 utils 别名与现有按钮使用的 cn 导入不一致；新增组件前核对，未在本次规则适配中修改配置。
- package 的 test、test:watch 和 test:coverage 脚本直接调用本地 Vitest；当前没有完整端到端测试入口。
- 项目统一使用 npm 与 `package-lock.json`。
- Vite 代理使用 api 主机名，默认开发 API_BASE 使用 localhost，两条路径依赖不同环境条件。
- 配置文件中的注释可能落后于实现，例如构建输出位置应以 outDir 表达式为准。

验证入口及最近核查结果见 `.cursor/docs/testing-validation.md`。

## 最新检查与历史发现

最新结果见 [2026-10-09 分包修复](project-audit.md#2026-10-09-生产分包修复验证)。生产初始化阻塞已修复，仍有包体警告；原始首页和工具栏冒烟分别存在旧 Mock 键与动画时序问题。下列 2026-09-29 结果是历史快照，不作为当前错误基线。

2026-09-29 核查结果统一记录于 `.cursor/docs/project-audit.md`：

- 类型检查未通过，涉及应用、UI 封装调用方、画布、声明与共享后端协议；不要以静态检查全绿为当前基线。
- 默认本地用户角色为 admin，clear 后仍恢复该用户；这是代码现状，不能当成生产权限验证结论。
- Mock 未命中会回退真实请求；离线页面检查必须单独隔离网络。
- 当时 taskProgress 仍有独立帧解析；该前端订阅已于 2026-11-14 删除，当前只保留聊天 SSE 和普通任务结果查询，见[执行说明](../../docs/features/runner.md#任务进度与恢复)。
- Playwright 默认浏览器二进制缺失，本轮改用已安装 Edge 完成基础页面检查；没有自动下载依赖。
## Muse Chat v2 待接入边界

BFF 与前端需同步启用 v2，不兼容旧历史、追问和 SSE。Entity 整组卡身份、上游自动连线 DTO、按 agent 禁用 Skill 的契约尚未确认；保留待办，不推测。真实服务的整轮分页、完整消息补齐、Todo 事件适配、并发保存冲突仍需联调。原后端材料后段的 answer/answers 二选一及 aborted 事件旧描述与 v2 定稿冲突，前端按 v2 questions/answers 与 done 处理，不添加回退。整张画布多人协同合并明确不需要。
