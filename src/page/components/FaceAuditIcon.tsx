// 为全站人脸审核通过标记显示主题色盾牌和白色对勾，不绘制盾牌外轮廓。
import type { ComponentProps } from 'react'
import { IconShieldCheckFilled } from '@tabler/icons-react'

// 保留调用方传入的尺寸、位置和无障碍属性，只补上实心盾牌内的白色对勾。
export function FaceAuditIcon(props: ComponentProps<typeof IconShieldCheckFilled>) {
  return <IconShieldCheckFilled {...props}>
    <path d="m8.8 12 2.2 2.2 4.2-4.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </IconShieldCheckFilled>
}
