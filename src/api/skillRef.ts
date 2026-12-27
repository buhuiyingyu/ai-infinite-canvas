// 会话与节点共用的技能引用协议；range 按正文 UTF-16 码元完整覆盖 /名称。
export type SkillRef = { key: string; name: string; range?: [number, number][] }
