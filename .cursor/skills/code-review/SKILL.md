---
name: code-review
description: 审查代码或差异中的正确性、回归、契约、状态和验证缺口时使用；默认不修改实现。
---

# 代码审查

遵循 `.cursor/rules/global.mdc`；验证统一参考 `.cursor/rules/testing.mdc` 和 `.cursor/docs/testing-validation.md`。

## 工作步骤

1. 确定审查范围，读取差异及必要调用方，按涉及领域加载规则。
2. 优先检查可证实的问题：请求契约、身份处理、跨项目状态、运行取消/恢复、重复结果、画布保存版本和资源生命周期。
3. 再检查重复实现、不必要依赖以及可以复用的项目组件；不把个人偏好作为缺陷。
4. 每条发现给出位置、触发条件、影响和可执行建议，并按严重性排序。
5. 无可确认问题时明确说明，并指出尚未验证的边界；不因审查擅自修改业务代码。

## 本项目核查重点

区分测试通过、类型检查、构建及页面冒烟结果。身份检查以 `src/stores/authStore.ts`、`src/api/client.ts`、`src/app/App.tsx` 和当前菜单权限实现为入口：Token 来自 `localStorage.access_token`，用户资料由 `me` 接口提供，默认和清理后的用户状态为 `null`；菜单或页面可见性不能代替服务端授权。
