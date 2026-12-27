# Aideaon Web AI 工作区

本目录适用于当前 Web 仓库。项目事实以当前代码和配置为准；发现文档与代码不符时，核查并修正相关说明，不根据旧文档创建不存在的目录或接口。

## 核心约定

- UI 组件优先使用 shadcn/ui（https://ui.shadcn.com），复用 `src/components/ui/` 中的组件。
- 本项目不使用 Ant Design（antd）、Ant Design Pro、ProComponents 或其配套图标、样式依赖。
- 注释、备注、文档、用户可见文案统一使用中文和 UTF-8；技术标识符、命令、路径及产品专名保留原文。
- 每次修改代码必须在同一次任务中同步更新对应功能或工程说明，包含修复、重构、样式、测试、脚本、配置及依赖调整；完整完成要求见根目录 `AGENTS.md`。
- [AI 开发补充规范](rules/ai-development.mdc) 规定后端数据直接使用、特殊规则保护、每次涉及 Entity 图片时必须核对的统一展示规则与确认流程、TSX 500 行强制拆分，以及开发和修复必须使用 `systematic-debugging`；它与全局规则共同适用，不代表存量业务已整改。
- [特殊业务逻辑补充规范](rules/business-special-cases.mdc) 集中维护模型、Entity、Skill、审核、画布、聊天、素材列表和异步保护规则；时长仅接受数值 `-1`，人脸审核双字段及错误文案多来源属于限定兼容例外，Entity 列表与画布分别遵循所属协议。

## 读取方式

1. 先读本文件；存在适用的 `AGENTS.md` 时遵循其约束。
2. 不清楚模块归属时读 `.cursor/docs/project-overview.md` 和 `.cursor/docs/directory-map.md`。
3. 按任务选择下面的规则、文档及一个主要技能，不默认加载整个目录。
4. 修改前从 `docs/README.md` 定位对应说明并检查当前实现；修改代码时同步更新说明，验证方法统一查阅 `.cursor/docs/testing-validation.md`。
5. 接手验证失败时先读 `.cursor/docs/project-audit.md` 的最近基线，区分环境、存量代码问题和本次新增问题。

| 任务 | 规则 | 事实与入口 |
| --- | --- | --- |
| 通用要求 | `.cursor/rules/global.mdc` | `.cursor/docs/project-overview.md` |
| 数据消费、特殊业务、组件行数与调试流程 | `.cursor/rules/ai-development.mdc` | 下文“技能与维护”；`docs/engineering/development.md` 的“AI 开发补充规范” |
| 具体业务保护与兼容例外 | `.cursor/rules/business-special-cases.mdc` | `docs/engineering/development.md` 的“特殊业务逻辑补充规范”；按 `docs/README.md` 定位功能实现说明 |
| UI、组件、主题 | `.cursor/rules/frontend.mdc` | `.cursor/docs/ui-patterns.md` |
| API、代理、鉴权请求 | `.cursor/rules/api.mdc` | `.cursor/docs/request-proxy.md` |
| 页面入口、登录与角色 | `.cursor/rules/security.mdc` | `.cursor/docs/routes-permission.md` |
| 聊天流、运行恢复 | `.cursor/rules/sse-agent-chat.mdc` | `.cursor/docs/sse-streaming.md` |
| 状态、浏览器存储 | `.cursor/rules/state-storage.mdc` | `.cursor/docs/state-storage.md` |
| 画布、节点执行、保存 | `.cursor/rules/canvas-runner.mdc` | `.cursor/docs/canvas-runner.md` |
| 验证与结果汇报 | `.cursor/rules/testing.mdc` | `.cursor/docs/testing-validation.md` |

## 技能与维护

功能开发、API 开发、聊天开发和问题修复还必须读取并使用当前宿主提供的 `systematic-debugging` 技能，按 [AI 开发补充规范](rules/ai-development.mdc) 区分新功能调查和问题根因排查。该技能不是本仓库八个工作流之一，本次不复制用户级技能、不新增插件或固定机器路径；更换环境时需核实可用性，不可用时如实说明。技能通用建议不得覆盖用户要求和项目约束。

`.cursor/skills/` 保留功能开发、API 开发、聊天开发、修复、审查、文档、代码注释与说明、重构八类工作流；`.cursor/skills/manifest.json` 只提供辅助索引，发现入口以各 `SKILL.md` 的名称和描述为准。由 DeerFlow 适配的 `code-documentation` 负责中文函数注释、文件头及源码职责说明；`documentation` 负责独立的功能、工程、架构和接口说明。同一任务涉及两者时分别维护，不默认生成全仓库文档。技能提供方法，具体注释范围、中文要求、文件头、文档归属及不改变代码逻辑和写法的约束以根目录 `AGENTS.md` 和 `docs/README.md` 为准；读取当前仓库并使用当前可用工具，输出写回源码或所属说明，不依赖其他宿主的固定路径和展示工具。

规则写必须遵守的约束，文档记录可从代码核查的事实，技能描述任务步骤。公共命令只维护在验证文档中；每次修改代码同步更新受影响的说明，外部行为不变时更新实现、源码入口、约束或验证依据，不复制完整实现或协议清单。

按功能拆分的说明、数据格式和字段表统一从 [项目文档索引](../docs/README.md) 查找；`.cursor/docs/` 保留跨功能架构、开发规则背景和历史核查记录。优先维护所属功能文档，同一份字段定义通过链接复用。

架构关系见 `.cursor/docs/architecture.md`；高风险入口及待核查配置见 `.cursor/docs/known-risks.md`。已有专题文档 `docs/node-capability-config.md` 和 `docs/infinite-canvas-uiux-spec.md` 按需读取，避免重复维护。
