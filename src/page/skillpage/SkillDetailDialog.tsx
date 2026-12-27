// Skill 详情使用项目 shadcn Dialog 展示操作栏、媒体轮播和完整使用说明。
import type React from 'react'
import { IconX } from '@tabler/icons-react'
import type { SkillItem } from '@/api/skills'
import { Button } from '@/components/AppButton'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SkillCollectButton } from '@/page/components/skills/SkillCollectButton'
import { SkillMediaCarousel } from './SkillMediaCarousel'

type Props = {
  skill: SkillItem
  onClose: () => void
  onUse: (skill: SkillItem) => void
  onCollect: (skill: SkillItem) => void
  collecting: boolean
  returnFocus: React.RefObject<HTMLElement | null>
}

// 标题与关闭按钮共用一行，业务操作放在轮播下方的简介标题右侧；关闭后恢复入口焦点。
// 标题行留在滚动区域之外；剩余高度交给 ScrollArea，正文保持自然高度且滚动条避开圆角。
export function SkillDetailDialog({ skill, onClose, onUse, onCollect, collecting, returnFocus }: Props) {
  const library = skill.library
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent showCloseButton={false} finalFocus={returnFocus} className="skill-detail max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[760px] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-[760px]" overlayClassName="bg-black/50 backdrop-blur-none">
      <header className="skill-detail-head flex items-center gap-3 p-4 pb-3 sm:p-6 sm:pb-3">
        <DialogTitle className="min-w-0 flex-1 wrap-anywhere">{skill.name}</DialogTitle>
        <DialogClose render={<Button variant="ghost" size="icon-sm" />}>
          <IconX aria-hidden /><span className="sr-only">关闭</span>
        </DialogClose>
      </header>
      <DialogDescription className="sr-only">Skill 效果预览与使用说明</DialogDescription>
      <ScrollArea className="min-h-0 [&_[data-slot=scroll-area-viewport]]:max-h-full [&_[data-slot=scroll-area-scrollbar]]:mt-1 [&_[data-slot=scroll-area-scrollbar]]:mb-6 [&_[data-slot=scroll-area-scrollbar]]:mr-1 [&_[data-slot=scroll-area-scrollbar]]:h-auto">
        <div className="grid auto-rows-max gap-3 px-4 pb-4 sm:px-6 sm:pb-6">
          <SkillMediaCarousel key={skill.id} covers={skill.covers} name={skill.name} credits={library?.credits} />
          <section className="skill-detail-copy grid gap-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold">简介</h3>
              <div className="skill-detail-actions flex items-center justify-end gap-2">
                <SkillCollectButton collected={skill.collect} loading={collecting} onClick={() => onCollect(skill)} />
                <Button size="sm" className="bg-[#7b5bff] py-0 text-center leading-4 text-white hover:bg-[#6b4bea]" disabled={skill.disabled} title={skill.disabled ? '当前模式不可用' : undefined} onClick={() => onUse(skill)}><span className="block">使用 Skill</span></Button>
              </div>
            </div>
            {library ? <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm leading-relaxed max-[400px]:grid-cols-[64px_minmax(0,1fr)] max-[400px]:gap-x-3">
              {[
                ['介绍', library.introduction], ['使用场景', library.useCases],
                ['如何使用', library.howToUse], ['输出内容', library.outputDescription],
              ].map(([title, content]) => <div key={title} className="contents"><dt className="text-muted-foreground">{title}</dt><dd className="min-w-0 whitespace-pre-wrap wrap-anywhere">{content || '暂无说明'}</dd></div>)}
            </dl> : <p className="py-6 text-sm text-muted-foreground">暂无 Skill 详情</p>}
          </section>
        </div>
      </ScrollArea>
    </DialogContent>
  </Dialog>
}
