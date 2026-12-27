// 首页创作区两侧可在独立区域内拖动的街拍、产品照片、色卡和胶片装饰。
import { useHomeDecorationDrag } from './useHomeDecorationDrag'
import './homeCreativeMaterials.less'

// 左右区域分别维护拖动位置及叠放顺序；窄屏按留白收起，离开首页时随组件清理位置。
export function HomeCreativeMaterials() {
  const leftRef = useHomeDecorationDrag()
  const rightRef = useHomeDecorationDrag()
  const assetBase = `${import.meta.env.BASE_URL}home-creative/`
  return (
    <div className="home-creative-materials pointer-events-none select-none">
      <div ref={leftRef} data-decoration-region="left" className="home-creative-materials__wing home-creative-materials__wing--left">
        <button type="button" data-home-decoration="street" aria-label="街拍样片，可拖动或用方向键移动" draggable={false} className="home-creative-materials__piece home-creative-materials__print">
          <span className="home-creative-materials__paper">
            <img src={`${assetBase}outfit.jpg`} alt="" draggable={false} loading="lazy" />
            <span className="home-creative-materials__caption">街拍样片<b>01</b></span>
          </span>
        </button>
        <button type="button" data-home-decoration="palette" aria-label="色卡，可拖动或用方向键移动" draggable={false} className="home-creative-materials__piece home-creative-materials__palette">
          <span className="home-creative-materials__paper">
            <span className="home-creative-materials__swatches">
              <i className="bg-[#687c93]" /><i className="bg-[#b8c6ce]" />
              <i className="bg-[#e6cdae]" /><i className="bg-[#a26750]" />
            </span>
            <span className="home-creative-materials__caption">PALETTE<b>04</b></span>
          </span>
        </button>
      </div>
      <div ref={rightRef} data-decoration-region="right" className="home-creative-materials__wing home-creative-materials__wing--right">
        <button type="button" data-home-decoration="product" aria-label="产品摄影，可拖动或用方向键移动" draggable={false} className="home-creative-materials__piece home-creative-materials__proof">
          <span className="home-creative-materials__paper">
            <img src={`${assetBase}vr.jpg`} alt="" draggable={false} loading="lazy" />
            <span className="home-creative-materials__caption">产品摄影<b>02</b></span>
          </span>
        </button>
        <button type="button" data-home-decoration="film" aria-label="胶片，可拖动或用方向键移动" draggable={false} className="home-creative-materials__piece home-creative-materials__film">
          <span className="home-creative-materials__paper">
            <span className="home-creative-materials__frames">
              <img src={`${assetBase}film.jpg`} alt="" draggable={false} loading="lazy" />
              <img src={`${assetBase}film.jpg`} alt="" draggable={false} loading="lazy" />
            </span>
          </span>
        </button>
      </div>
    </div>
  )
}
