import { Button, Button as UiButton } from '@/components/AppButton'
import React from 'react'

import { setAideaonImageDragData } from '@/page/canvaspage/dnd/setAideaonImageDragData'
import { ManagedImage } from '@/lib/resources'
import type { CanvasResult } from '../../../canvasContent'
import { toggleImageVariants } from '../../function/image-variants'
import { EmptyNodeContent } from './EmptyNodeContent'
import { useMediaPreviewFrame } from '../useMediaPreviewFrame'
import { GenerationOverlay } from './GenerationOverlay'

type ImageContentProps = {
  nodeId: string
  nodeKind?: string
  nodeLabel?: string
  sequenceNo?: number | null
  selected: boolean
  nodeWidth: number
  placeholderHeight: number
  fixedFrame?: boolean
  variantsOpen: boolean
  results: CanvasResult[]
  selectedResultId?: string | null
  onSelectPrimary: (resultId: string) => void
  showStateOverlay: boolean
  stateLabel: string | null
  onUpdateNodeData: (patch: Record<string, unknown>) => void
  mediaCardShadow: string
  mediaOverlayText: string
}

function formatSequenceBadge(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return ''
  return String(Math.trunc(value)).padStart(2, '0')
}

// 已解码的服务端缩略图直接按原比例撑高，避免外扩铺边裁掉画面。候选仍在节点外侧展示。
// 背景和高光随父层圆角贴边，不能靠裁切外壳遮挡四角，否则会截断外置候选。
export function ImageContent(props: ImageContentProps) {
  const {
    nodeId,
    nodeKind,
    nodeLabel,
    sequenceNo,
    selected,
    nodeWidth,
    placeholderHeight,
    fixedFrame = false,
    variantsOpen,
    results,
    selectedResultId,
    onSelectPrimary,
    showStateOverlay,
    stateLabel,
    onUpdateNodeData,
    mediaCardShadow,
    mediaOverlayText,
  } = props

  const active = results.find(result => result.id === selectedResultId)
  const mainImageSrc = active?.thumbnail_url
  const hasPrimaryImage = Boolean(mainImageSrc)
  const { frameRef, imageRef, previewKey, frameHeight, locked, pending: shouldShowRuntimeImagePending, failed: imageError } = useMediaPreviewFrame({
    src: mainImageSrc, resultId: selectedResultId, fixedFrame, placeholderHeight,
  })
  const variantEntries = React.useMemo(
    () => results.flatMap((result, index) =>
      result.id !== selectedResultId && result.thumbnail_url ? [{ result, index, thumbnail: result.thumbnail_url }] : []),
    [results, selectedResultId],
  )
  const hasVariants = variantEntries.length > 0
  const isExpanded = hasVariants && !!variantsOpen
  const normalizedNodeLabel = String(nodeLabel || '').trim()
  const sequenceBadge = formatSequenceBadge(sequenceNo)
  const showIdentityOverlay = !isExpanded && Boolean(normalizedNodeLabel || sequenceBadge)

  const frameRadius = 12
  const imageDecoding: 'async' = 'async'
  const previewLoading: 'eager' = 'eager'
  const previewFetchPriority: 'high' | 'low' = selected ? 'high' : 'low'
  const frameBorderColor = 'var(--border)'
  // 加载／失败层通过容器继承节点默认背景；已就绪媒体及外置候选保留原有底色。
  const frameBackground = hasPrimaryImage ? 'var(--card)' : 'transparent'
  const showMediaOverlay = showStateOverlay || imageError || shouldShowRuntimeImagePending

  const variantColumnCount = React.useMemo(
    () => Math.max(1, Math.ceil(Math.sqrt(variantEntries.length))),
    [variantEntries.length],
  )

  const toggleVariants = React.useCallback(() => {
    toggleImageVariants({ hasVariants, variantsOpen, onUpdateNodeData })
  }, [hasVariants, onUpdateNodeData, variantsOpen])

  return (
    <div className="relative shrink-0 rounded-[inherit] bg-inherit" style={{width: '100%', overflow: hasVariants ? 'visible' : 'hidden', userSelect: 'none', WebkitUserSelect: 'none'}}><div ref={frameRef} className="task-node-image__frame relative w-full" style={{borderRadius: hasPrimaryImage ? 8 : frameRadius, overflow: !isExpanded && hasVariants ? 'visible' : 'hidden', border: 0, height: frameHeight, background: showMediaOverlay ? 'inherit' : frameBackground, backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)'}}>{hasPrimaryImage && <div aria-hidden="true" className="task-node-image__glass-sheen absolute inset-0 rounded-[inherit] bg-card opacity-12 pointer-events-none" />}{hasPrimaryImage ? (
          <>
            {!isExpanded && hasVariants && (
              <div aria-hidden="true" className="task-node-image__collapsed-blur-underlay absolute inset-0 bg-card opacity-70 pointer-events-none" style={{transform: 'translate(8px, 8px)', borderRadius: frameRadius, filter: 'blur(10px)'}} />
            )}
            {mainImageSrc ? (
              <img key={previewKey} ref={imageRef} src={mainImageSrc} alt={normalizedNodeLabel || '主图'} draggable={false} loading={previewLoading} decoding={imageDecoding} fetchPriority={previewFetchPriority} referrerPolicy="no-referrer" className={`relative w-full max-w-full block ${locked ? 'h-full object-contain' : 'h-auto'}`} style={{opacity: imageError || shouldShowRuntimeImagePending ? 0 : 1, borderRadius: 8}} />
            ) : null}
          </>
        ) : (
          <div className="absolute inset-0 border-0" style={{borderRadius: frameRadius, background: frameBackground}}><EmptyNodeContent kind="image" /></div>
        )}{showIdentityOverlay && sequenceBadge && (
          <div title={`第 ${Math.trunc(sequenceNo || 0)} 张`} className="absolute top-2.5 z-[9] min-w-7.5 h-6 rounded-lg bg-muted text-primary-foreground inline-flex items-center justify-center text-xs shadow-sm pointer-events-none" style={{left: 10, padding: '0 8px', fontWeight: 800, letterSpacing: 0}}>{sequenceBadge}</div>
        )}{isExpanded && hasPrimaryImage && (
          <div className="absolute top-2.5 left-2.5 z-[8]"><div className="task-node-image__badge rounded-full bg-muted text-primary-foreground text-xs font-bold shadow-sm" style={{padding: '4px 10px', letterSpacing: 0.2}}>主图
            </div></div>
        )}{hasVariants && (
          <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
              <Button size="xs" variant="ghost" onMouseDown={(event) => event.stopPropagation()} onClick={(event) => {
                  event.stopPropagation()
                  toggleVariants()
                }} title={variantsOpen ? '收起候选' : '展开候选'} className="task-node-image__variants-toggle nodrag min-w-6.5 h-6.5 rounded-full bg-muted text-xs font-bold cursor-pointer" style={{padding: '0 8px', border: `1px solid ${frameBorderColor}`, backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', color: mediaOverlayText, boxShadow: variantsOpen ? '0 0 0 2px rgba(59,130,246,0.35)' : undefined}}>{variantEntries.length}</Button>
            </div>
        )}
        {/* 生成阶段由外壳显示共用提示，预览等待不重复覆盖生成文案。 */}
        <GenerationOverlay visible={!imageError && (showStateOverlay || (!fixedFrame && shouldShowRuntimeImagePending))} label={stateLabel || '加载中'} />
        {imageError && (
          <div aria-hidden="true" className="task-node-image__overlay absolute inset-0 bg-inherit flex items-center justify-center pointer-events-none" style={{borderRadius: frameRadius, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)'}}><div className="text-xs opacity-85" style={{color: mediaOverlayText, letterSpacing: 0.2}}>资源不可用</div></div>
        )}</div>{isExpanded && hasVariants && (
        <div className="absolute top-0 z-20 grid items-start gap-3 pointer-events-none" style={{left: nodeWidth + 12, gridTemplateColumns: `repeat(${variantColumnCount}, ${nodeWidth}px)`}}>{variantEntries.map(({ result: r, index, thumbnail }) => (
              // 转换后的结果缺少原图地址时仍展示缩略图，但不允许拖出空素材。
              <UiButton variant="ghost" key={r.id} type="button" draggable={Boolean(r.http_url)} onDragStart={(evt) => {
                  evt.stopPropagation()
                  if (!r.http_url) { evt.preventDefault(); return }
                  setAideaonImageDragData(evt, r.http_url, {
                    ...(r.name ? { label: r.name } : null),
                    sourceKind: nodeKind,
                    sourceNodeId: nodeId,
                    sourceIndex: index,
                  })
                }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => {
                  e.stopPropagation()
                  onSelectPrimary(r.id)
                  onUpdateNodeData({ variantsOpen: false })
                }} title={r.http_url ? '设为主图 / 拖拽生成新节点' : '设为主图'} className="task-node-image__variant nodrag relative overflow-hidden pointer-events-auto" style={{width: nodeWidth, height: 'auto', display: 'block', padding: 0, borderRadius: frameRadius, border: `1px solid ${frameBorderColor}`, background: frameBackground, boxShadow: mediaCardShadow, cursor: r.http_url ? 'grab' : 'default'}}><ManagedImage src={thumbnail} alt="候选" kind="thumbnail" variantKey="thumbnail" priority={selected ? 'prefetch' : 'background'} ownerNodeId={nodeId} ownerSurface="task-node-candidate" ownerRequestKey={`task-node-candidate:${nodeId}:${index}`} draggable={false} loading="lazy" decoding={imageDecoding} fetchPriority="low" referrerPolicy="no-referrer" className="w-full h-auto max-w-full block" /></UiButton>
          ))}</div>
      )}</div>
  )
}
