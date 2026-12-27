// 提供节点拼图预览的图片加载、排版绘制和资源释放，不承担节点任务执行或上传。
import { loadBatchImageSource, type BatchImageSource } from '@/lib/resources/services/batchImageSourceLoader'
import { runBatchProcessingJob } from '@/lib/resources/services/batchProcessingQueue'
const BG_COLOR = '#0b1224'

type MosaicRenderOptions = {
  cellSize?: number
  dividerWidth?: number
  dividerColor?: string
  layoutMode?: 'square' | 'columns'
  columns?: number
  backgroundColor?: string
  title?: string
  subtitle?: string
  titleColor?: string
  subtitleColor?: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

// 按词测量已去除首尾空白的文本，保留中间空行供排版和绘制共用。
function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const rawLines = text.split(/\r?\n/)
  const output: string[] = []

  rawLines.forEach((rawLine) => {
    const words = rawLine.split(/\s+/).filter(Boolean)
    if (!words.length) {
      output.push('')
      return
    }

    let current = ''
    words.forEach((word) => {
      const next = current ? `${current} ${word}` : word
      if (ctx.measureText(next).width <= maxWidth) {
        current = next
        return
      }
      if (current) output.push(current)
      current = word
    })
    if (current) output.push(current)
  })

  return output
}

// 按测量时的字体和分行结果绘制，保证占用高度与布局计算一致。
function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  options: { x: number; y: number; font: string; lineHeight: number; color: string },
) {
  ctx.save()
  ctx.font = options.font
  ctx.fillStyle = options.color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, options.x, options.y + index * options.lineHeight)
  })
  ctx.restore()
}

// 按网格和文字区域计算画布大小，等比裁剪图片并绘制分隔线。
function drawMosaic(images: BatchImageSource[], grid: number, options?: MosaicRenderOptions) {
  const count = images.length
  const safeGrid = grid && grid >= 1 && grid <= 3 ? grid : Math.min(3, Math.max(1, Math.ceil(Math.sqrt(count))))
  const layoutMode = options?.layoutMode === 'columns' ? 'columns' : 'square'
  const safeColumnsRaw = Number(options?.columns)
  const safeColumns = Number.isFinite(safeColumnsRaw) ? clamp(Math.trunc(safeColumnsRaw), 1, 6) : 3
  const cols = layoutMode === 'columns' ? safeColumns : safeGrid
  const rows = layoutMode === 'columns' ? Math.max(1, Math.ceil(count / cols)) : safeGrid
  const cellSizeRaw = Number(options?.cellSize)
  const cellSize = Number.isFinite(cellSizeRaw) && cellSizeRaw >= 256 && cellSizeRaw <= 2048 ? Math.trunc(cellSizeRaw) : 480
  const dividerWidthRaw = Number(options?.dividerWidth)
  const dividerWidth = Number.isFinite(dividerWidthRaw) && dividerWidthRaw >= 0 && dividerWidthRaw <= 24 ? dividerWidthRaw : 0
  const dividerColor = normalizeText(options?.dividerColor) || '#ffffff'
  const backgroundColor = normalizeText(options?.backgroundColor) || BG_COLOR
  const title = normalizeText(options?.title)
  const subtitle = normalizeText(options?.subtitle)
  const titleColor = normalizeText(options?.titleColor) || '#f8fafc'
  const subtitleColor = normalizeText(options?.subtitleColor) || '#cbd5e1'
  const textPadding = Math.max(24, Math.round(cellSize * 0.14))
  const textBlockWidth = Math.max(cellSize, cellSize * cols - textPadding * 2)
  const titleFontSize = clamp(Math.round(cellSize * 0.15), 28, 72)
  const subtitleFontSize = clamp(Math.round(cellSize * 0.075), 16, 32)
  const titleLineHeight = Math.round(titleFontSize * 1.24)
  const subtitleLineHeight = Math.round(subtitleFontSize * 1.45)
  const titleFont = `700 ${titleFontSize}px Inter, ui-sans-serif, system-ui, sans-serif`
  const subtitleFont = `500 ${subtitleFontSize}px Inter, ui-sans-serif, system-ui, sans-serif`
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布上下文')
  ctx.font = titleFont
  const titleLines = title ? wrapTextLines(ctx, title, textBlockWidth) : []
  ctx.font = subtitleFont
  const subtitleLines = subtitle ? wrapTextLines(ctx, subtitle, textBlockWidth) : []
  const headerHeight = titleLines.length ? textPadding + titleLines.length * titleLineHeight : 0
  const footerHeight = subtitleLines.length ? textPadding + subtitleLines.length * subtitleLineHeight : 0
  const width = cellSize * cols
  const imageAreaHeight = cellSize * rows
  const height = headerHeight + imageAreaHeight + footerHeight
  // 设置画布尺寸会重置绘图状态，绘制文字时须重新应用测量时的字体。
  canvas.width = width
  canvas.height = height
  ctx.fillStyle = backgroundColor
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'

  if (titleLines.length) {
    drawTextBlock(ctx, titleLines, {
      x: textPadding,
      y: textPadding,
      font: titleFont,
      lineHeight: titleLineHeight,
      color: titleColor,
    })
  }

  const imageAreaTop = headerHeight

  images.forEach((img, idx) => {
    if (idx >= cols * rows) return
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const x = col * cellSize
    const y = imageAreaTop + row * cellSize
    const scale = Math.max(cellSize / img.width, cellSize / img.height)
    const dw = img.width * scale
    const dh = img.height * scale
    const dx = x + (cellSize - dw) / 2
    const dy = y + (cellSize - dh) / 2

    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, cellSize, cellSize)
    ctx.clip()
    ctx.drawImage(img.source, dx, dy, dw, dh)
    ctx.restore()
  })

  if (dividerWidth > 0) {
    ctx.save()
    ctx.strokeStyle = dividerColor
    ctx.lineWidth = dividerWidth
    for (let c = 1; c < cols; c += 1) {
      const x = c * cellSize
      ctx.beginPath()
      ctx.moveTo(x, imageAreaTop)
      ctx.lineTo(x, imageAreaTop + imageAreaHeight)
      ctx.stroke()
    }
    for (let r = 1; r < rows; r += 1) {
      const y = imageAreaTop + r * cellSize
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
    ctx.restore()
  }

  if (subtitleLines.length) {
    drawTextBlock(ctx, subtitleLines, {
      x: textPadding,
      y: headerHeight + imageAreaHeight + Math.round(textPadding * 0.65),
      font: subtitleFont,
      lineHeight: subtitleLineHeight,
      color: subtitleColor,
    })
  }

  return canvas
}

// 按输入顺序拼接加载成功的图片，记录失败地址，并在绘制结束或异常时释放资源。
export async function buildMosaicCanvas(urls: string[], grid: number, options?: MosaicRenderOptions) {
  return runBatchProcessingJob(async () => {
    const settled = await Promise.allSettled(urls.map((url) => loadBatchImageSource(url)))
    const loaded: BatchImageSource[] = []
    const failedUrls: string[] = []
    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        loaded.push(result.value)
        return
      }
      console.warn('mosaic load error', result.reason)
      const failedUrl = urls[index]
      if (failedUrl) failedUrls.push(failedUrl)
    })
    if (!loaded.length) {
      const error = new Error('图片已过期或无法加载，请重新选择可访问的图片') as Error & { failedUrls?: string[] }
      error.failedUrls = failedUrls
      throw error
    }
    try {
      return { canvas: drawMosaic(loaded, grid, options), failedUrls }
    } finally {
      loaded.forEach((item) => item.release())
    }
  })
}
