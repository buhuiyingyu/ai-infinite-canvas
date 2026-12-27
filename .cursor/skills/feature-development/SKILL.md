---
name: feature-development
description: 新增或修改 Aideaon Web 页面、组件、主题、节点界面或交互时使用。
---

# 功能开发

遵循 `.cursor/rules/global.mdc`；验证统一参考 `.cursor/rules/testing.mdc` 和 `.cursor/docs/testing-validation.md`。

开发前必须读取并使用当前宿主提供的 `systematic-debugging` 技能，按 [AI 开发补充规范](../../rules/ai-development.mdc) 核实需求、协议、现有实现及验收场景，出现异常后进入根因排查；技能不可用时如实说明。涉及 Entity 展示先确认尚未明确的要求，本次涉及的 TSX 超过 500 行必须按职责拆分。

## 相关上下文

- `.cursor/rules/frontend.mdc`。
- `.cursor/docs/ui-patterns.md`：涉及该领域时按需读取。
- `.cursor/docs/directory-map.md`：涉及该领域时按需读取。
- `.cursor/docs/routes-permission.md`：涉及该领域时按需读取。

## 工作步骤

1. 从当前功能入口及相似实现确定归属，不按通用模板新建页面目录。
2. 检查已有基础组件、业务封装、状态和接口，复用能满足需求的实现。
3. 涉及组件时遵循 frontend 规则；涉及节点能力时同时读取 `.cursor/rules/canvas-runner.mdc` 和 `.cursor/docs/canvas-runner.md`。
4. 页面跳转需追踪 App 与项目目标上下文；样式改动需检查默认样式及画布、浮层的共同影响，不添加颜色模式切换或兼容逻辑。
5. 按任务实现加载、错误、空状态、取消与键盘行为，所有新增用户文案使用中文。
6. 更新受影响的事实说明，并按验证文档选择检查；不为局部界面修改扩大到整体 UI 重构。

## 本项目核查重点

页面入口变更需检查项目列表、项目默认入口与工作台的实际 pathname 分支；基础组件改动需关注调用方事件参数推断。
