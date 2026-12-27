// 节点 Skill 使用 inputs.skill_refs 保存身份和正文范围，目录元数据只属于编辑器运行态。
import type { SkillRef } from '@/api/skillRef'

// 单选界面读取当前引用的首项；旧完整条目的迁移在图加载边界统一完成。
export function readNodeSkill(data: Record<string, unknown>): SkillRef | null {
  const inputs = data.inputs as { skill_refs?: SkillRef[] } | undefined
  if (inputs !== undefined && (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)
    || (Object.getPrototypeOf(inputs) !== Object.prototype && Object.getPrototypeOf(inputs) !== null))) return null
  return inputs?.skill_refs?.[0] ?? null
}

// 兼容入口仅更新唯一引用并剔除退役字段；内联正文与范围由提示词编辑器原子更新。
export function buildNodeSkillPatch(data: Record<string, unknown>, skill: SkillRef | null): Record<string, unknown> {
  if (!data.inputs || typeof data.inputs !== 'object' || Array.isArray(data.inputs)
    || (Object.getPrototypeOf(data.inputs) !== Object.prototype && Object.getPrototypeOf(data.inputs) !== null)) throw new Error('节点输入格式无效')
  const { skills: _skills, skill: _skill, requiredSkills: _requiredSkills, ...inputs } = data.inputs as Record<string, unknown>
  return { inputs: { ...inputs, skill_refs: skill ? [{ key: skill.key, name: skill.name, ...(skill.range ? { range: skill.range } : {}) }] : [] } }
}
