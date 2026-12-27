// 端口、SVG 连线和网格的固定数据类型色；页面外观使用 shadcn 语义变量。
export const canvasColors = {
  primary: '#4953f8', audio: '#20c997', subtitle: '#fab005', video: '#845ef7',
  edge: '#71717a', foreground: '#18181b', muted: '#71717a', grid: '#e4e4e7',
} as const
export function canvasRgba(input: string, alpha: number): string {
  if (input.startsWith('#') && (input.length === 7 || input.length === 4)) {
    const hex = input.length === 4 ? input.slice(1).split('').map(value => value + value).join('') : input.slice(1)
    const value = Number.parseInt(hex, 16)
    return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
  }
  return input
}
