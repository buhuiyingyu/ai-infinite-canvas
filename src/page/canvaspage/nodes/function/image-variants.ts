export function toggleImageVariants({ hasVariants, variantsOpen, onUpdateNodeData }: {
  hasVariants: boolean
  variantsOpen: boolean
  onUpdateNodeData: (patch: Record<string, unknown>) => void
}): void {
  if (!hasVariants) return
  onUpdateNodeData({ variantsOpen: !variantsOpen })
}
