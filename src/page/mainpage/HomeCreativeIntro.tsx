// 首页输入框上方的创作标题、协作光标及限定在标题右侧的可拖动便签。
import type { DecorationBounds } from './homeDecorationGeometry'
import { useHomeDecorationDrag } from './useHomeDecorationDrag'
import './homeCreativeIntro.less'

// 便签始终位于标题右侧 8px 以外，其他三边留出 4px，避免覆盖标题或下方输入框。
function getNoteBounds(area: HTMLElement): DecorationBounds {
  const rect = area.getBoundingClientRect()
  const title = area.querySelector('.home-creative-intro__selection')!.getBoundingClientRect()
  return { left: title.right - rect.left + 8, top: 4, right: rect.width - 4, bottom: rect.height - 4 }
}

// 标题和协作光标保持原布局；便签独立支持区域内拖动和键盘移动，位置只在本次挂载内保留。
export function HomeCreativeIntro() {
  const introRef = useHomeDecorationDrag(getNoteBounds)
  return (
    <div ref={introRef} data-decoration-region="note" className="home-creative-intro @container/creative-intro relative mb-6">
      <div className="home-creative-intro__selection relative mx-auto w-[392px] max-w-[calc(100%-16px)]">
        <h2 className="home-creative-intro__title text-center">
          <span className="block">从一个想法，</span>
          <span className="block">到一张无限画布。</span>
          <strong className="block whitespace-nowrap">和 Aideaon Design 一起创作。</strong>
        </h2>
        {/* 选框和标签模拟设计稿的视觉语言，不是可编辑文本或拖拽控件。 */}
        <div className="pointer-events-none select-none" aria-hidden="true">
          <span className="home-creative-intro__label">Text · Display</span>
          <span className="home-creative-intro__corner top-0 left-0 -translate-x-[55%] -translate-y-[55%]" />
          <span className="home-creative-intro__corner top-0 right-0 translate-x-[55%] -translate-y-[55%]" />
          <span className="home-creative-intro__corner bottom-0 left-0 -translate-x-[55%] translate-y-[55%]" />
          <span className="home-creative-intro__corner right-0 bottom-0 translate-x-[55%] translate-y-[55%]" />
        </div>
      </div>
      <div className="pointer-events-none select-none" aria-hidden="true">
        <div className="home-creative-intro__cursor home-creative-intro__cursor--tereza hidden @min-[680px]/creative-intro:flex">
          {/* 参考站使用这条专用光标路径，两种配色共用轮廓，避免替换为带尾柄的指针。 */}
          <svg width="14" height="16" viewBox="0 0 18 20" fill="none">
            <path d="M2 2l13 7-6 1.3-2.4 6.1Z" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <b>Tereza</b>
        </div>
        <div className="home-creative-intro__cursor home-creative-intro__cursor--ai hidden @min-[680px]/creative-intro:flex">
          <svg width="14" height="16" viewBox="0 0 18 20" fill="none">
            <path d="M2 2l13 7-6 1.3-2.4 6.1Z" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <b>✦ AI</b>
        </div>
      </div>
      <button type="button" data-home-decoration="note" aria-label="Ship it 便签，可拖动或用方向键移动" draggable={false} className="home-creative-intro__note hidden @min-[800px]/creative-intro:block">
        <span className="home-creative-intro__note-paper">Ship it ✓</span>
      </button>
    </div>
  )
}
