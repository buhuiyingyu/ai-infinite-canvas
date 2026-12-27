---
name: documentation
description: 根据当前 Aideaon Web 代码编写或更新中文功能、工程、架构和接口说明时使用；函数注释、文件头和源码职责说明由 code-documentation 负责。
---

# 文档维护

遵循 `.cursor/rules/global.mdc`；验证统一参考 `.cursor/rules/testing.mdc` 和 `.cursor/docs/testing-validation.md`。

本技能维护独立说明文档；代码附近的中文注释与文件头使用 [code-documentation](../code-documentation/SKILL.md)。同一任务涉及两者时分别维护，注释与对应说明不能互相替代，不因局部修改生成全仓库文档。

## 工作步骤

1. 确定文档用途及受众，从 `docs/README.md` 定位已有说明，找到代码、配置和调用方证据。
2. 文档记录事实，规则记录约束，技能记录操作步骤；在已有位置更新，避免新增重复说明。
3. 使用准确文件路径、函数名和字段名，区分已确认事实、设计目标和待核查项。
4. 按任务补充功能入口、数据流、接口或风险说明，不要求每份短文档套用完整章节模板。
5. 保持中文和 UTF-8；检查引用存在、示例符合实现、命令不是占位脚本。
6. 发现业务实现问题时单独说明，不把文档任务扩成代码修复；不把未执行检查写成通过。

## 本项目核查重点

运行核查结果集中维护于 `.cursor/docs/project-audit.md`，注明命令、日期、失败边界及未执行业务；不要用设计约束描述尚未实现的行为。
