# 项目说明文档

本文档是功能、数据格式和工程说明的统一入口。每次代码修改都必须在同一次任务中更新对应说明；具体开发约定见 [AGENTS.md](../AGENTS.md)。

当前前端部署基址为 `/design/`，不兼容旧页面基址；配置、脚本执行地址及协议标识边界见[部署基址切换](engineering/development.md#部署基址切换2026-12-07)。历史验证记录中的旧地址仅表示当时的执行环境，重跑脚本时使用当前基址。

业务源码按页面放在 `src/page/`：`mainpage/`、`projectpage/`、`spacepage/`、`skillpage/`、`usagepage/`、`canvaspage/` 和 `errorpage/`；`assetpage/` 保留画布等入口共用的资产能力，不再提供独立页面。`page/components/` 是跨页面业务组件层，`src/components/` 是通用 UI 层；功能说明继续放在 `docs/features/`。
业务接口按功能命名放在 `src/api/<功能>.ts`，共用请求与 DTO 也归属 `src/api/`；接口实现与页面文件分开，目录说明见[源码目录归属](source-structure.md)。
共享 Zustand 状态集中在 `src/stores/`，React 组合读取位于 `src/storeHooks/`；导入及性能约束见[状态目录说明](engineering/state-stores.md)。

## 按功能查找

| 功能 | 说明文档 | 主要源码 |
| --- | --- | --- |
| 工作区首页、导航、新建入口 | [工作区](features/workspace.md) | `src/page/mainpage/`、`src/app/WorkspaceLayout.tsx`、`src/app/menu/`、`src/app/routes.ts` |
| 用量统计、日期／任务筛选、模型多选、分页和 CSV 下载 | [用量统计](features/usage.md) | `src/page/usagepage/`、`src/api/usage.ts`、`src/app/menu/WorkspaceUserMenu.tsx` |
| 首页会话、共用 Skill 面板／轻量 Entity、即时上传与一次性画布交接 | [首页会话创作](features/home-chat.md) | `src/page/mainpage/`、`src/stores/homeChatEntryStore.ts`、`src/page/canvaspage/chat/homeChatEntryRecovery.ts` |
| 侧栏产品切换、产品门户接口与权限展示 | [产品切换](features/product-switcher.md) | `src/app/menu/ProductSwitcher.tsx`、`src/api/portalProducts.ts` |
| 我的空间 Entity／创作档案与 Skill库入口 | [空间与 Skill库](features/space-skill-pages.md) | `src/page/spacepage/`、`src/page/components/assets/`、`src/page/skillpage/`、`src/app/App.tsx` |
| Skill 库、详情与画布／聊天／节点共用选择 | [Skill 功能](features/skills.md) | `src/page/components/skills/`、`src/page/skillpage/`、`src/api/skills.ts` |
| 用户菜单树、权限与路由入口 | [菜单与路由](features/menu-routing.md) | `src/api/workspaceMenu.ts`、`src/app/menu/`、`src/app/App.tsx` |
| 菜单拒绝页面与 403 提示 | [403 页面](features/forbidden.md) | `src/app/menu/menu.ts`、`src/app/menu/MenuProvider.tsx`、`src/page/errorpage/ForbiddenPage.tsx` |
| 未知页面路径与 404 页面 | [404 页面](features/not-found.md) | `src/app/App.tsx`、`src/page/errorpage/NotFoundPage.tsx`、`vitePageRedirect.ts` |
| 项目管理、默认画布、项目保存 | [项目](features/projects.md) | `src/page/projectpage/`、`src/api/projects.ts`、`src/api/projectChat.ts`、`src/lib/projects/projectService.ts` |
| 画布、节点、端口、连接与图格式 | [画布](features/canvas.md) | `src/page/canvaspage/`、`src/lib/flows/flowGraphAdapter.ts` |
| AI 抽帧图片自动接入视频、已有连线回读与手动连线限制 | [视频抽帧的自动连线](features/canvas.md#视频抽帧的自动连线) | `src/stores/canvasStore.ts`、`src/page/canvaspage/chat/chatChecklistCanvas.ts` |
| 视频节点悬停播放、播放器缓存、进度与音量 | [视频节点封面与悬停播放](features/canvas.md#视频节点封面与悬停播放) | `src/page/canvaspage/nodes/taskNode/` 下的 `components/VideoContent.tsx`、`components/VideoPlaybackControls.tsx`、`useVideoPreview.ts`、`videoPreviewCache.ts` |
| 多选统一加号、批量连接已有节点或新建下游 | [选区批量连线](features/canvas.md#选区批量连线) | `components/CanvasSelectionConnectHandle.tsx`、`canvasBatchConnections.ts`、`src/stores/canvasStore.ts` |
| 按方向断开选中节点或组的外部连线 | [断开上下游连线快捷键](features/canvas.md#断开上下游连线快捷键) | `KeyboardShortcuts.tsx`、`canvasConnections.ts`、`src/stores/canvasStore.ts` |
| 各类新增节点的锚点、批次布局、异步回写与镜头 | [新增节点放置](features/canvas-node-placement.md) | `canvasPlacement.ts`、`canvasViewport.ts`、`canvasNodeFocus.ts`、`canvasFocusViewport.ts`、`useNewNodeFocus.ts` |
| 创作档案、Entity 与上传素材的画布流转 | [素材与 Entity 入画布](features/canvas-resource-flow.md) | `src/api/canvasResources.ts`、`src/page/canvaspage/import/canvasResourceNodes.ts` |
| 图片节点转换、空白模板与上传结果的返回字段对照 | [图片节点三接口对照](features/canvas-image-node-interface-comparison.md) | `src/api/canvasResources.ts`、`src/api/canvasConfig.ts`、`src/lib/assets/mediaUploadService.ts` |
| 空白模板与图片、视频、音频上传样例的逐字段对照 | [上传节点字段对照](features/canvas-upload-template-field-comparison.md) | `src/api/canvasConfig.ts`、`src/lib/assets/mediaUploadService.ts` |
| 画布 HTTP 字段、音频参数与人脸审核兼容 | [画布 HTTP 下划线协议](features/canvas-http-protocol.md) | `src/api/canvasGeneration.ts`、`canvasConfigRuntime.ts`、`canvasContent.ts` |
| 画布配置、模型与空白模板三接口 | [画布配置接口](features/canvas-config.md) | `src/api/canvasConfig.ts`、`src/api/canvasModels.ts`、`src/stores/canvasModelCatalogStore.ts` |
| 节点按钮配置、独立实现与下方操作区 | [节点按钮](features/node-actions.md) | `src/page/canvaspage/nodes/action/action.ts`、`src/page/canvaspage/nodes/function/`、`src/page/canvaspage/nodes/SchemaNodeControls.tsx`、`src/page/canvaspage/nodes/taskNode/components/TaskNodeBottomPanel.tsx`、`src/page/canvaspage/nodes/CanvasNodeModelControls.tsx` |
| 节点发送前积分预估、上游入线计数与文本拼接 | [节点预估积分](features/node-credit-estimate.md) | `src/api/modelCredits.ts`、`src/page/canvaspage/nodes/NodeCreditEstimate.tsx`、`creditEstimate.ts`、`useNodeCreditEstimate.ts` |
| 节点顶部按钮协议与组节点按钮 | [节点顶部按钮协议](features/node-toolbar-schema.md) | `src/page/canvaspage/graphDocument.ts`、`src/page/canvaspage/nodes/GraphActionToolbar.tsx`、`src/page/canvaspage/nodes/action/action.ts` |
| 节点调度、远程任务、卡片进度与生成结果 | [执行](features/runner.md)、[画布节点生成进度](features/canvas.md#画布节点生成进度) | `src/page/canvaspage/runner/`、`src/api/tasks.ts`、`src/api/canvasGeneration.ts` |
| AI 对话、SSE、会话恢复、画布同步与画布 Skill | [聊天](features/chat.md)、[正文与思考详情连续渐显](features/chat.md#流式正文连续渐显)、[断网续接与手动重试](features/chat.md#断网续接与手动重试)、[本轮末尾的生成提示](features/chat.md#本轮末尾的生成提示)、[画布独立发送与任务卡上推](features/chat.md#画布独立发送与任务卡上推)、[继续发送后的生成任务卡片](features/chat.md#继续发送后的生成任务卡片)、[继续发送或取消后的问询记录](features/chat.md#继续发送或取消后的问询记录)、[问询卡逐题跳过](features/chat.md#问询卡逐题跳过)、[三处输入框共用逻辑](features/chat.md#共用正文编辑器) | `src/page/canvaspage/chat/`、`src/page/components/reference-editor/`、`src/page/canvaspage/panels/CanvasSkillMenu.tsx`、`src/api/chat.ts`、`src/api/museChatProtocol.ts` |
| 聊天停止、取消提示、本轮请求终止与 Job 隔离 | [聊天停止与取消回执](features/chat-cancellation.md) | `chatCancellation.ts`、`chatCancellationState.ts`、`ChatCancellationNotice.tsx`、`runner/canvasJobs.ts` |
| 会话素材审核 SSE、通过／失败图标、图片通过后回写画布、多任务与恢复 | [会话素材审核回执与图标](features/chat-asset-audit.md) | `chatAssetAuditParts.ts`、`chatAssetAuditDisplay.ts`、`chatAssetAuditCanvas.ts`、`museMessageParts.ts`、`ChatUserMessageContent.tsx` |
| Chat 独立三卡、最新 SSE、正式任务节点和原节点重试 | [当前三卡协议与联动](features/chat.md#当前三卡协议2026-12-17) | museChatProtocol.ts、museMessageParts.ts、GenerationChecklistCard.tsx、chatChecklistCanvas.ts |
| Chat 实际请求体、上传／@ 引用、审核图标与受理落图核查 | [Chat 入参核查](features/chat-request-payload.md) | `useChatSend.ts`、`chatReferencePreparation.ts`、`chatAuditMaterials.ts`；含完整上传结果／档案转换节点／Entity 主体对象的 `museAssets`、引用及审核边界 |
| 共用创作档案列表、类型／时间筛选、画布浮层、上传与媒体操作 | [资产](features/assets.md) | `src/page/components/assets/ArchiveGallery.tsx`、`src/page/canvaspage/panels/CanvasArchivePanel.tsx`、`src/page/assetpage/`、`src/api/assets.ts` |
| Entity 主体列表与增删改查 | [Entity 主体](features/entity.md) | `src/page/components/entity/`、`src/api/entity.ts`、`src/page/canvaspage/panels/FloatingNav.tsx` |
| Entity 新结果协议、重复添加、会话及图片展示 | [Entity 画布结果协议](features/canvas-entity-results.md) | `src/page/canvaspage/canvasContent.ts`、`src/page/canvaspage/components/EntityImages.tsx` |
| 画布卡片包保存、打组解组与子流程 | [流程](features/flows.md) | `src/api/flows.ts`、`src/lib/flows/cardBundleSave.ts`、`src/page/canvaspage/flows/SubflowEditor.tsx` |
| 画布模型目录、模型选择与节点能力 | [模型配置](features/models.md) | `src/lib/models/`、`src/stores/canvasModelCatalogStore.ts`、`src/api/canvasModels.ts`、`src/api/canvasConfig.ts` |
| 聊天历史恢复与记忆上下文 | [记忆](features/memory.md) | `src/page/canvaspage/chat/AiChatDialog.tsx`、`src/api/memory.ts` |
| Dreamina 账号、登录导入、项目绑定 | [Dreamina](features/dreamina.md) | `src/page/projectpage/components/ProjectPanel.tsx`、`src/api/dreamina.ts` |
| 当前用户信息、Token 刷新、主动退出与登录失效 | [身份与会话](features/auth.md) | `src/app/App.tsx`、`src/app/menu/WorkspaceUserMenu.tsx`、`src/page/errorpage/CurrentUserErrorPage.tsx`、`src/api/auth.ts`、`src/api/client.ts`、`src/lib/auth/loginRedirect.ts`、`src/stores/authStore.ts` |
| 提示词样例、草稿建议与生成 | [提示词](features/prompts.md) | `src/api/prompts.ts`、`src/page/canvaspage/components/PromptSampleDrawer.tsx` |

当前没有 `src/page/admin/` 实现，不据此虚构独立管理页面。画布不加载独立记忆面板；聊天历史恢复与记忆上下文仍使用记忆接口，现状见对应说明。模型、记忆和账号配置分别在所属功能文档维护；新增管理功能时再建立相应说明。

## 共用能力与工程说明

| 范围 | 说明 |
| --- | --- |
| 画布 AI Chat 最新协议改造计划、实施顺序、删除清单与验收 | [前端改造实施方案](engineering/canvas-chat-upgrade-plan.md)（保留旧方案；2026-12-17 实施现状见当前三卡协议） |
| 画布 AI Chat 后端待确认问题、功能影响与所需接口样例 | [后端待确认清单](engineering/canvas-chat-backend-confirmation.md)（保留旧问题；最新状态与 IMG 联调边界已在文首更新） |
| 普通请求、鉴权封装与 SSE 分层 | [请求与接口](engineering/requests.md) |
| 图片资源、缓存、所有权及上传运行态 | [资源与上传](engineering/resources.md) |
| 场景化媒体预检、可空上传元数据、mediainfo.js 视频解析与单个／批量上传 | [公共媒体上传](engineering/media-upload.md) |
| Zustand 状态入口、订阅及生命周期 | [状态目录](engineering/state-stores.md) |
| 构建、配置、测试、辅助脚本及接口数据直接消费（移除 Zod 与字段校验） | [开发与维护](engineering/development.md) |
| 部署与 Nginx、首次加载失败单次刷新和编辑阶段强制确认弹窗 | [网站发布与前端刷新说明](engineering/design-deployment.md) |
| 源码目录归属 | [目录说明](source-structure.md) |
| shadcn/ui、共用操作条、Tailwind、Less、Geist／Noto Sans SC 与样式入口 | [样式说明](less-styles.md) |
| 共享源码别名、跨项目协议来源 | [架构关系](../.cursor/docs/architecture.md) |
| 当前验证命令与执行边界 | [开发与验证](../.cursor/docs/testing-validation.md) |
| 历史核查结果 | [项目审计](../.cursor/docs/project-audit.md) |

## 文档内容与维护方式

1. 修改前按实际功能找到说明并追踪源码、类型和调用方；功能代码与对应说明在同一次任务更新。
2. 每份说明按需记录功能入口、操作流程、数据流、数据格式、字段含义、错误与兼容边界、源码来源及验证重点，不创建空章节。
3. 字段表标明字段路径、类型、必填或可空条件、含义、默认值、枚举和约束。没有源码依据的默认值写“未定义”；TypeScript 必填不等于服务端已经做运行时校验。
4. 示例区分输入、响应、运行态和持久化数据。使用虚构标识和地址，标明是否完整；不使用真实凭据或本地私密配置。
5. 行为不变的重构、样式或测试调整也必须更新相关实现说明、源码入口、约束或验证依据。只改日期、空格或无关文字不能满足要求。
6. 新增功能同时新增对应说明并补索引；删除、移动或共享代码变更时检查受影响说明与链接。现有专题和共享协议通过链接引用，同一字段定义只维护一个归属。
7. 完成前检查文档与代码一致，报告修改的代码、对应文档及实际验证结果。审计记录记录当次运行结果，不能替代功能说明。

这些说明基于仓库当前源码核对，不代表真实后端或所有页面已经完成运行验收。具体行为变更时应重新检查文档列出的来源与验证重点。

最新导入清理验证见 [清理记录](../.cursor/docs/project-audit.md#2026-10-13-清理未使用导入)；此前代码恢复验证见 [恢复记录](../.cursor/docs/project-audit.md#2026-10-13-恢复被还原的样式优化代码)；此前恢复 Less 的实测见 [恢复记录](../.cursor/docs/project-audit.md#2026-10-13-恢复-less-样式来源)；此前样式统一实测见 [2026-10-13 shadcn 与 Tailwind 统一迁移](../.cursor/docs/project-audit.md#2026-10-13-shadcn-与-tailwind-统一迁移)，生产分包修复见 [2026-10-09 记录](../.cursor/docs/project-audit.md#2026-10-09-生产分包修复验证)；此前完整检查、原始冒烟失败、示例核对和生产启动阻塞保留在 [初次复查](../.cursor/docs/project-audit.md#2026-10-09-代码与说明文档复查)。阅读带日期的历史结果时，区分修复前后与真实服务的验证边界。
