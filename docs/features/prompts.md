# 提示词样例、草稿建议与生成

## 功能与来源

[PromptSampleDrawer](../../src/page/canvaspage/components/PromptSampleDrawer.tsx) 的公共列表与自定义列表共用 `PromptSampleCard`。两处均保留提示词换行和前三个关键词，点击“应用”传回原样例。只有自定义列表提供标识和删除入口，确认弹窗、删除中的禁用状态与刷新仍由抽屉管理。两处滚动区保持 `70vh` 高度。

[节点提示词草稿](../../src/page/canvaspage/nodes/taskNode/useNodePromptDraft.ts) 持有样例抽屉开关。工具栏动作通过 `openPromptSamples` 打开，节点仍在打开时才加载抽屉。应用样例复用 [useApplyPromptSample](../../src/page/canvaspage/nodes/function/prompt-samples.ts)，同步当前提示词与节点更新，随后关闭抽屉。

提示词样例抽屉通过 `fetchPromptSamples` 查询样例；服务还提供原始提示词解析、样例创建和删除、草稿建议与使用标记。各服务封装是否有界面入口需按调用方核查，不能将存在 API 封装等同于所有管理界面已实现。

节点运行提示词的引用与组装见 [执行](runner.md)，不将样例格式直接替代任务请求。

## 样例字段

`PromptSampleInput` 创建请求示例：

```json
{
  "scene": "场景示例",
  "commandType": "示例命令",
  "title": "示例提示词",
  "nodeKind": "image",
  "prompt": "绘制一张场景图片",
  "keywords": ["场景"]
}
```

| 字段 | 类型 / 条件 | 含义 |
| --- | --- | --- |
| `scene`、`commandType` | 必填 `string` | 场景和命令类别，前端 DTO 未枚举取值 |
| `title`、`prompt` | 必填 `string` | 标题和正文 |
| `nodeKind` | 必填 `image / composeVideo` | 当前样例 API 的目标种类，视频查询按此接口值提交；画布节点仍使用 `video`，不注册或兼容 `composeVideo` 节点 |
| `description`、`inputHint`、`outputNote` | 可选 `string` | 说明、输入提示和输出备注 |
| `keywords` | 输入可选 `string[]`，DTO 响应必填 | 检索关键词，服务未设置固定默认 |
| 响应 `id`、`source` | `id` 必填；`source` 可选 `official / custom` | 样例标识和来源 |

样例查询接口直接接收 URL 参数 `q?: string`，另可带 `nodeKind?: string`、`source?: official / custom / all`；样例抽屉将其搜索词作为 `q` 传入。解析请求必填 `rawPrompt`，`nodeKind` 可选。

## 结构化生成

未使用的 `/prompt/generate` 前端请求封装已移除；画布实际节点生成仍走执行模块接口，见 [执行](runner.md)。

草稿建议接口接收 `{ q: string, mode?: "semantic" }`，使用标记接口接收 `{ prompt: string }` 作为查询参数；provider 筛选已移除。q/prompt 为必填 string，无默认值；mode 可选，仅语义检索时传 semantic，历史模式省略。节点文本改写模型选项来自公共画布 text 目录，原任务 extras.modelAlias 字段值直接采用模型 ID，不再解析旧供应商别名。接口路径和搜索／标记时序保持原实现，服务端无 provider 筛选的实际结果仍需联调。

## 源码与验证重点

提示词样例抽屉的保存与解析按钮从 `AppButton` 获取加载态，输入组合从 `form-fields` 获取标签和错误提示；提示词解析与保存流程不变。

- [服务封装](../../src/api/prompts.ts)、[类型](../../src/api/types.ts)、[样例抽屉](../../src/page/canvaspage/components/PromptSampleDrawer.tsx)、[节点菜单](../../src/page/canvaspage/panels/NodeCreationMenu.tsx)。
- 验证查询参数、样例种类与实际节点映射、结构化生成返回字段；接口字段变化时同步核对 [画布](canvas.md) 和 [执行](runner.md)。


## 统一组件实现

PromptSampleDrawer 与节点提示词表单统一使用 InputField、TextareaField、SelectField、Button 和 Card/InlinePanel。抽屉布局及运行时尺寸保留，搜索、样例应用和生成回调沿用原逻辑；键盘焦点与窄屏浮层需验证。

共享规则见 [样式说明](../less-styles.md)。类型检查和 Mock 界面检查不代表真实后端或外部服务验收。


## 导入维护

PromptSampleDrawer 移除未使用的 IconPlus/cn；PromptSection 移除没有调用点的 cn（结构化编辑器现已删除）。提示词搜索、文本编辑和生成回调正文不变。 JSX 使用项目 react-jsx 配置；导入的引用分析及验证边界见 [开发与维护](../engineering/development.md#未使用导入维护)。

## 节点 JSON 编辑能力移除

图片节点提示词统一用普通文本编辑；JSON 开关、结构化编辑器、切换生成和该编辑器专属 AI 润色已删除，相关组件与 `structuredPromptRefine.ts` 不再存在。不再从此入口发送 `prompt_refine` 任务。普通提示词润色、样例及服务层独立的 `PromptGeneratePayload` 结构化生成接口不属于该开关。

旧结构化提示词转换器、解析共享包及迁移测试已删除，不再解析或清理旧节点字段。当前提示词直接编辑并保存普通文本，字段与约束见 [画布说明](canvas.md#普通文本提示词)；节点能力与图往返测试覆盖当前正文编辑和清空。

生成结果类型移除排除内容字段，创建节点时直接使用正文、建议比例和备注，不提供旧字段兼容映射。

## 节点提示词输入框

四类任务节点的下方操作区统一由 [TaskNodeBottomPanel](../../src/page/canvaspage/nodes/taskNode/components/TaskNodeBottomPanel.tsx) 挂载 [PromptSection](../../src/page/canvaspage/nodes/taskNode/components/PromptSection.tsx)。已移除该入口无法启用的普通文本域、预设、锚点和旧工具栏分支，以及未生效的 `minRows`、`maxRows` 传参。高度仍由编辑器样式与 `ExpandableNodePanel` 控制。普通 Schema 控件继续使用 `SkillTextarea`。

[NodePromptReferenceEditor](../../src/page/canvaspage/nodes/taskNode/components/NodePromptReferenceEditor.tsx) 通过共用编辑器处理正文、素材候选和 Skill。面板只跟踪素材菜单开合，以便菜单越过面板边界，不再为旧菜单过滤第二份候选。保留原输入容器和组合输入监听、30px 首行行高、只读占位及无正文范围的 Skill 标签。正文与绑定仍一起交给原草稿回调，建议采纳仍经 `acceptPromptSuggestion` 更新、清空候选并记录使用。

本次对齐调整通过 `npm run typecheck` 和 `mediaToolbar.test.tsx` 24 项定向测试；浏览器视觉效果尚未实测。

验证：生产构建通过；独立 Edge 的本机模拟接口检查确认默认/聚焦均为 0px 边框、无可见外圈，普通文字输入正常，无页面异常，截图已查看。仅局部样式调整，未新增单测；构建仍提示大分包，未验收真实后端。

## 旧节点预设移除

`/api/ai/node-presets?type=text` 不属于当前画布接口，旧节点预设的查询、创建、选择、自动加载、弹窗、DTO 和两份专用 Hook 已移除；文本、图片、视频节点均不再请求 `/ai/node-presets`。历史节点若含 `llmPresetId` 等原始数据，图文档仍原样保留，`TaskNode` 不再消费或主动写入这些字段。提示词样例抽屉与节点正文编辑仍可使用，界面边界见[节点按钮说明](node-actions.md#媒体节点高级设置入口移除)。

本轮验证：`npm run typecheck`、`npm run build`、两份节点定向测试（37 项）通过；生产预览的 8 个隔离浏览器场景均未请求旧预设接口，包含挂载文本节点的项目画布。两个旧烟测脚本删除了该接口的模拟响应，若再次请求会进入未定义接口分支。当前 `GET /imagestudio/imgapi/v1/canvas/config/node-templates` 因环境连接失败未取得响应；本轮只删除预设职责，不调整节点字段或模板适配，不能据此声称已与当前模板联调。
