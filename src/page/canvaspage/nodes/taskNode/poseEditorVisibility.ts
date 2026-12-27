// 普通图片节点保留图片编辑器入口。
export function isPoseEditorEligibleKind(kind: string | null | undefined): boolean {
  return kind === 'image'
}
