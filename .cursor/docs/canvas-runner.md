# 画布、执行与保存

## 主要入口

- 视图与状态：`src/page/canvaspage/Canvas.tsx`、`src/stores/canvasStore.ts`。
- 节点类型：`src/page/canvaspage/nodes/taskNodeSchema.ts`；能力适配：`src/page/canvaspage/canvasConfigRuntime.ts`。
- 节点渲染：`src/page/canvaspage/nodes/TaskNode.tsx` 与 `src/page/canvaspage/nodes/taskNode/featureRenderers.tsx`。
- 图协调见 `src/page/canvaspage/graphReconcile.ts`，参考图锚点读取见 `src/shared/aideaon/flow.anchor-bindings.ts`。
- 执行：`src/page/canvaspage/runner/dag.ts`、`src/page/canvaspage/runner/remoteRunner.ts`。
- 引用准备：`src/page/canvaspage/runner/nodeReferenceInputs.ts`、`src/page/canvaspage/runner/assetReference.ts`。
- 项目目标与保存：`src/page/projectpage/projectCanvasEntry.ts`、`src/lib/projects/projectService.ts`、`src/lib/flows/cardBundleSave.ts`。

## 节点改动链路

新增或修改能力需追踪 schema → 能力与参数 → 渲染 → 连接/引用 → 执行 → 结果回写 → 序列化。并非每个改动都要编辑所有层，但必须确认相关层如何解释节点类型。

DAG 有自己的可执行节点判断，不能仅按可创建节点列表推断执行能力。任务统一进入远程执行器；图片、视频使用真实任务接口，音频尚未接入时记录错误并阻塞下游。文本只提供输入内容，不作为任务执行。

能力配置专题见 `docs/node-capability-config.md`，不要复制其完整配置结构到规则中。

## 保存与并发

项目画布归属由项目 ID 与快照中的 `projectData.id` 核对；画布元数据、节点和组均以已读版本为基线，变更内容按产品约定发送加一后的版本，删除仍发送已读版本。保存入口见 [项目](../../docs/features/projects.md) 和 [流程](../../docs/features/flows.md)。

卡片包保存遇到 409 保留本地 dirty，不覆盖其他窗口修改；空画布按节点删除接口处理。

保存前的清理、节点关系和布局应沿用既有实现。服务端生成结果尚在回写时，不能用旧本地快照覆盖新数据。

## 按改动选择核查场景

- 节点增删、连线、组合和父子坐标是否保持图结构一致。
- 上游资产引用、执行顺序、取消及失败是否正确收尾。
- 聊天结果重复到达时是否重复插入节点。
- 项目/章节/镜头切换后旧请求是否写入错误画布。
- 保存冲突是否保留服务端保护；当前加载仅支持 `canvas-graph` v1，旧 React Flow 根级 nodes/edges 格式会被拒绝，应核对导入边界及错误反馈。

验证方法见 `.cursor/docs/testing-validation.md`。

## 模型与资源选择

`src/lib/models/useModelOptions.ts` 从共享公共目录派生模型选项并精确匹配模型 ID；不再请求供应商目录或维护别名／缓存刷新链路。现有任务 modelKey/modelAlias 字段值都使用新目录 ID。节点能力和执行参数变化需同时检查模型目录配置与 runner。

资源的下载、解码、缓存和释放经 `src/lib/resources/` 管理；上传句柄在 `src/stores/uploadRuntimeStore.ts`，不能将可显示的临时 URL 当成已持久化资产。

节点能力、富文本和图文档测试的历史结果见 `.cursor/docs/project-audit.md`；单测与隔离接口页面不覆盖真实远程生成、完整 DAG 取消和服务端保存冲突。
