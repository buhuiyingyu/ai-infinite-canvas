// 为当前 Tabler 包缺少类型声明的官方按名称加载入口补充模块类型。
declare module '@tabler/icons-react/dist/esm/dynamic-imports.mjs' {
  const dynamicImports: Record<string, () => Promise<{ default: import('@tabler/icons-react').TablerIcon }>>
  export default dynamicImports
}
