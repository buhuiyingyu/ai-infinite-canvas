// 展示工作区侧栏的品牌标识与平台名称入口。
import { Link } from 'react-router'
import { Hint } from '@/components/ui/hint'

// 以 30px 圆角 Logo 和 15px 粗体展示 Aideaon Design，桌面收起时用 Hint 提示完整名称。
export default function WorkspaceBrand({ to, collapsed }: { to: string; collapsed: boolean }) {
  const link = <Link className="flex shrink-0 items-center gap-[7px] text-[15px] font-extrabold leading-[normal] tracking-[-0.025em] text-[#1a1d23] lg:group-data-[collapsed=true]/sidebar:justify-center" to={to} aria-label="Aideaon Design 工作区"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="size-[30px] rounded-[9px] shadow-[0_2px_6px_rgba(40,60,255,0.28)]" /><span className="lg:group-data-[collapsed=true]/sidebar:sr-only">Aideaon Design</span></Link>
  return collapsed ? <Hint content="Aideaon Design 工作区" side="right" className="pointer-events-none max-lg:hidden">{link}</Hint> : link
}
