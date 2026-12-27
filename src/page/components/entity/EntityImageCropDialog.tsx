// 使用 react-image-crop 在固定图片上选择主体主图区域，并导出上传文件。
import React from 'react'
import ReactCrop, { convertToPercentCrop, convertToPixelCrop, type PercentCrop } from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'
import { Button } from '@/components/AppButton'
import { ChoiceGroup } from '@/components/ChoiceGroup'
import { DialogPanel } from '@/components/ui/dialog-panel'
import { changeCropRatio, CROP_RATIOS, initialCrop, toPixelCrop, type CropRatio, type CropSize } from './entityCropGeometry'
import { cropEntityImage } from './entityMedia'
import './EntityImageCropDialog.less'

type Props = {
  file: File
  aspect: number
  onCancel: () => void
  onConfirm: (file: File) => void
}

// 仅调整比例选项的展示顺序和短文案，自由模式仍沿用原有 free 值。
const RATIO_OPTIONS = [
  { label: '自由', value: 'free' },
  { label: '16:9', value: '16:9' },
  { label: '4:3', value: '4:3' },
  { label: '1:1', value: '1:1' },
  { label: '3:4', value: '3:4' },
  { label: '9:16', value: '9:16' },
]
const CROP_ARIA_LABELS = {
  cropArea: '主图裁剪框',
  nwDragHandle: '调整裁剪框左上角',
  nDragHandle: '调整裁剪框上边',
  neDragHandle: '调整裁剪框右上角',
  eDragHandle: '调整裁剪框右边',
  seDragHandle: '调整裁剪框右下角',
  sDragHandle: '调整裁剪框下边',
  swDragHandle: '调整裁剪框左下角',
  wDragHandle: '调整裁剪框左边',
}

// 图片只在预览区等比缩小；插件负责裁剪框交互，百分比选区在窄屏重排后保持不变。
export default function EntityImageCropDialog({ file, aspect, onCancel, onConfirm }: Props) {
  const [previewUrl, setPreviewUrl] = React.useState('')
  const [viewportElement, setViewportElement] = React.useState<HTMLDivElement | null>(null)
  const [viewport, setViewport] = React.useState<CropSize | null>(null)
  const [naturalSize, setNaturalSize] = React.useState<CropSize | null>(null)
  const [ratio, setRatio] = React.useState<CropRatio>(aspect === 9 / 16 ? '9:16' : '16:9')
  const [crop, setCrop] = React.useState<PercentCrop | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const cropReady = Boolean(crop)

  React.useEffect(() => {
    // StrictMode 重跑 Effect 时必须重新创建 URL，不能沿用已撤销的预览地址。
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    setNaturalSize(null)
    setCrop(null)
    return () => URL.revokeObjectURL(url)
  }, [file])

  React.useEffect(() => {
    // 弹窗经 Portal 挂载，按真实预览尺寸限制图片，窗口变化不重置百分比选区。
    if (!viewportElement) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setViewport({ width, height })
    })
    observer.observe(viewportElement)
    return () => observer.disconnect()
  }, [viewportElement])

  React.useEffect(() => {
    // 插件没有关闭键盘调整的属性；选区就绪或忙碌状态变化后移出 Tab 顺序。
    if (!viewportElement || !cropReady || busy) return
    viewportElement.querySelectorAll<HTMLElement>('.ReactCrop__crop-selection, .ReactCrop__drag-handle')
      .forEach((element) => { element.tabIndex = -1 })
  }, [viewportElement, cropReady, busy])

  // 拦截插件内置的方向键操作，保留弹窗其余控件的正常键盘导航。
  const stopCropKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!event.key.startsWith('Arrow')) return
    event.preventDefault()
    event.stopPropagation()
  }

  // 图片加载后才创建最大居中选区，裁剪插件以图片显示区域为交互边界。
  const loadImage = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget
    const size = { width: image.naturalWidth, height: image.naturalHeight }
    if (!size.width || !size.height) { setError('主图预览失败'); return }
    setNaturalSize(size)
    setCrop(convertToPercentCrop({ unit: 'px', ...initialCrop(size, ratio) }, size.width, size.height))
  }

  // 比例切换保留当前选区的中心；自由裁剪只解除插件的宽高比约束。
  const selectRatio = (value: string) => {
    const next = value as CropRatio
    setRatio(next)
    if (naturalSize && next !== 'free') {
      setCrop((current) => {
        if (!current) return current
        const pixel = convertToPixelCrop(current, naturalSize.width, naturalSize.height)
        const nextCrop = changeCropRatio(pixel, naturalSize, next)
        return convertToPercentCrop({ unit: 'px', ...nextCrop }, naturalSize.width, naturalSize.height)
      })
    }
  }

  // 将插件百分比选区还原成原图像素，继续沿用现有 Canvas 文件导出和上传流程。
  const confirm = async () => {
    if (busy || !crop || !naturalSize) return
    setBusy(true)
    setError('')
    try {
      const pixels = convertToPixelCrop(crop, naturalSize.width, naturalSize.height)
      onConfirm(await cropEntityImage(file, toPixelCrop(pixels, naturalSize)))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图片裁剪失败')
    } finally {
      setBusy(false)
    }
  }

  return <DialogPanel
    open
    onOpenChange={(open) => { if (!open && !busy) onCancel() }}
    dismissible={!busy}
    title="裁剪主体主图"
    // 插件在打开时测量尺寸，只保留淡入，避免弹窗缩放动画影响坐标。
    style={{ width: 'min(520px, calc(100vw - 2rem))', maxWidth: 520, padding: 24, rowGap: 8, '--tw-enter-scale': 1, '--tw-exit-scale': 1 } as React.CSSProperties}
  >
    <div className="grid gap-3">
      <div
        ref={setViewportElement}
        data-testid="entity-crop-viewport"
        onKeyDownCapture={stopCropKeyboard}
        className="relative mx-auto flex w-full max-w-[472px] items-center justify-center overflow-hidden rounded-lg bg-muted"
        style={{ aspectRatio: '472 / 365' }}
      >
        {previewUrl && viewport && <ReactCrop
          crop={crop || undefined}
          onChange={(_, percentage) => setCrop(percentage)}
          aspect={ratio === 'free' ? undefined : CROP_RATIOS[ratio]}
          ruleOfThirds
          keepSelection
          disabled={busy}
          minWidth={16}
          minHeight={16}
          ariaLabels={CROP_ARIA_LABELS}
          className="entity-image-crop"
        >
          <img
            src={previewUrl}
            alt="待裁剪主图"
            draggable={false}
            onLoad={loadImage}
            onError={() => setError('主图预览失败')}
            style={{ maxWidth: viewport.width, maxHeight: viewport.height }}
          />
        </ReactCrop>}
      </div>
      <div className="grid gap-1.5 text-sm">
        <span>裁剪比例</span>
        <ChoiceGroup options={RATIO_OPTIONS} value={ratio} onValueChange={selectRatio} disabled={busy} className="grid w-full grid-cols-3 gap-2 rounded-none bg-transparent p-0 min-[480px]:grid-cols-6 [&>button]:h-[34px] [&>button]:min-w-0 [&>button]:rounded-[9px] [&>button]:border-[#dfe1eb] [&>button]:bg-white [&>button]:px-2 [&>button]:text-[13px] [&>button]:font-semibold [&>button]:text-[#4a4a5e] [&>button:hover]:bg-[#f7f7f9] [&>button[data-pressed]]:border-[#17172b] [&>button[data-pressed]]:bg-[#17172b] [&>button[data-pressed]]:text-white [&>button[data-pressed]:hover]:bg-[#17172b]" />
      </div>
      <p className="text-xs text-muted-foreground">拖动裁剪框定位，拖动四角调整大小。</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={onCancel}>取消</Button>
        <Button className="h-[34px] rounded-[10px] bg-[#17172b] px-4 text-[13px] font-semibold text-white hover:bg-[#25253b]" loading={busy} disabled={!crop || Boolean(error)} onClick={() => void confirm()}>应用裁剪</Button>
      </div>
    </div>
  </DialogPanel>
}
