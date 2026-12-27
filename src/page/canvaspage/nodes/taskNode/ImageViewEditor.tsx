import { Card as UiCard } from '@/components/ui/card'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { InputField as TextInput } from '@/components/form-fields'
import { ChoiceGroup as SegmentedControl } from '@/components/ChoiceGroup'
import { Slider } from '@/components/ui/slider'
import { Button } from '@/components/AppButton'
import { Switch } from '@/components/ui/switch'
import React from 'react'

import { IconBulb, IconCamera } from '@tabler/icons-react'
import imageViewControlsModule, {
    type ImageCameraControlConfig,
    type ImageLightingRigConfig,
} from '@aideaon/image-view-controls'

import { toast } from '@/components/toast'
import { isRemoteUrl } from './utils'

type ImageViewEditMode = 'inPlace' | 'newNode'

const {
  IMAGE_CAMERA_PRESETS,
  IMAGE_LIGHT_PRESETS,
  normalizeImageCameraControl,
  normalizeImageLightingRig,
} = imageViewControlsModule

type ViewEditorMode = 'camera' | 'lighting'
type ActiveLightSlot = 'main' | 'fill'

export type ImageViewEditorApplyPayload = {
  mode: ViewEditorMode
  cameraControl: ImageCameraControlConfig
  lightingRig: ImageLightingRigConfig
  applyTarget: ImageViewEditMode
}

type UseImageViewEditorOptions = {
  baseImageUrl: string
  cameraControl?: unknown
  lightingRig?: unknown
  hasImages: boolean
  inlineDividerColor: string
  onApply: (payload: ImageViewEditorApplyPayload) => void
}

function updateLightSlot(
  rig: ImageLightingRigConfig,
  slot: ActiveLightSlot,
  patch: Partial<ImageLightingRigConfig[ActiveLightSlot]>,
): ImageLightingRigConfig {
  return {
    ...rig,
    [slot]: {
      ...rig[slot],
      ...patch,
    },
  }
}

function formatAngle(value: number): string {
  return `${Math.round(value)}°`
}

function formatDistance(value: number): string {
  return value.toFixed(2)
}

function normalizeSignedAngle(value: number): number {
  const normalized = ((value % 360) + 360) % 360
  return normalized > 180 ? normalized - 360 : normalized
}

function computePreviewMarker(input: { azimuthDeg: number; elevationDeg: number }): { left: string; top: string } {
  const orbit = normalizeSignedAngle(input.azimuthDeg)
  const x = Math.sin((orbit * Math.PI) / 180) * 26
  const y = (-input.elevationDeg * 0.45) - Math.cos((orbit * Math.PI) / 180) * 6
  return {
    left: `${50 + x}%`,
    top: `${50 + y}%`,
  }
}

function buildCameraPreviewStyle(control: ImageCameraControlConfig): React.CSSProperties {
  const orbit = normalizeSignedAngle(control.azimuthDeg)
  const rotateY = orbit * 0.42
  const rotateX = -control.elevationDeg * 0.55
  const zoom = 1.08 - ((control.distance - 0.7) / (3.8 - 0.7)) * 0.42
  const offsetX = Math.sin((orbit * Math.PI) / 180) * 10
  const offsetY = (-control.elevationDeg * 0.24) - Math.cos((orbit * Math.PI) / 180) * 3
  return {
    transformStyle: 'preserve-3d',
    transform: `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px)) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(${zoom})`,
    transition: 'transform 140ms ease-out',
  }
}

function buildLightOverlayStyle(
  light: ImageLightingRigConfig[ActiveLightSlot],
): React.CSSProperties {
  const marker = computePreviewMarker({
    azimuthDeg: light.azimuthDeg,
    elevationDeg: light.elevationDeg,
  })
  const intensity = Math.max(0.12, Math.min(0.72, light.intensity / 100))
  return {
    position: 'absolute',
    inset: 0,
    background: `radial-gradient(circle at ${marker.left} ${marker.top}, ${light.colorHex}${Math.round(intensity * 255).toString(16).padStart(2, '0')} 0%, transparent 42%)`,
    mixBlendMode: 'multiply',
    pointerEvents: 'none',
  }
}

// 展示图片预览并处理相机视角与灯光拖动。
function ImageViewPreviewLite(input: {
  mode: ViewEditorMode
  baseImageUrl: string
  cameraControl: ImageCameraControlConfig
  lightingRig: ImageLightingRigConfig
  activeLightSlot: ActiveLightSlot
  inlineDividerColor: string
  onCameraControlChange: React.Dispatch<React.SetStateAction<ImageCameraControlConfig>>
  onLightingRigChange: React.Dispatch<React.SetStateAction<ImageLightingRigConfig>>
}) {
  const dragRef = React.useRef<{
    pointerId: number
    startX: number
    startY: number
    startAzimuthDeg: number
    startElevationDeg: number
  } | null>(null)
  const [isDragging, setIsDragging] = React.useState(false)
  const activeLight = input.activeLightSlot === 'fill' ? input.lightingRig.fill : input.lightingRig.main
  const cameraMarker = computePreviewMarker({
    azimuthDeg: input.cameraControl.azimuthDeg,
    elevationDeg: input.cameraControl.elevationDeg,
  })
  const lightMarker = computePreviewMarker({
    azimuthDeg: activeLight.azimuthDeg,
    elevationDeg: activeLight.elevationDeg,
  })

  const updatePreviewDrag = React.useCallback((deltaX: number, deltaY: number) => {
    if (input.mode === 'camera') {
      input.onCameraControlChange((current) => ({
        ...current,
        enabled: true,
        azimuthDeg: ((dragRef.current?.startAzimuthDeg ?? current.azimuthDeg) + deltaX * 0.45 + 360) % 360,
        elevationDeg: Math.max(-45, Math.min(45, (dragRef.current?.startElevationDeg ?? current.elevationDeg) - deltaY * 0.24)),
      }))
      return
    }
    input.onLightingRigChange((current) =>
      updateLightSlot(current, input.activeLightSlot, {
        enabled: true,
        azimuthDeg: ((dragRef.current?.startAzimuthDeg ?? current[input.activeLightSlot].azimuthDeg) + deltaX * 0.45 + 360) % 360,
        elevationDeg: Math.max(-45, Math.min(60, (dragRef.current?.startElevationDeg ?? current[input.activeLightSlot].elevationDeg) - deltaY * 0.24)),
      }),
    )
  }, [input])

  const handlePointerDown = React.useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // ignore
    }
    const startControl = input.mode === 'camera' ? input.cameraControl : activeLight
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startAzimuthDeg: startControl.azimuthDeg,
      startElevationDeg: startControl.elevationDeg,
    }
    setIsDragging(true)
  }, [activeLight, input.cameraControl, input.mode])

  const handlePointerMove = React.useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    updatePreviewDrag(event.clientX - drag.startX, event.clientY - drag.startY)
  }, [updatePreviewDrag])

  const handlePointerUp = React.useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setIsDragging(false)
  }, [])

  const handleWheel = React.useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (input.mode === 'camera') {
      input.onCameraControlChange((current) => ({
        ...current,
        enabled: true,
        distance: Math.max(0.7, Math.min(3.8, current.distance + (event.deltaY > 0 ? 0.14 : -0.14))),
      }))
      return
    }
    input.onLightingRigChange((current) =>
      updateLightSlot(current, input.activeLightSlot, {
        enabled: true,
        intensity: Math.max(0, Math.min(100, current[input.activeLightSlot].intensity + (event.deltaY > 0 ? -4 : 4))),
      }),
    )
  }, [input])

  return (
    <div onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onWheel={handleWheel} className="relative aspect-square overflow-hidden bg-card" style={{cursor: isDragging ? 'grabbing' : 'grab'}}><div className="absolute inset-0 opacity-28 pointer-events-none" style={{backgroundImage: [
            'repeating-linear-gradient(0deg, transparent 0, transparent 23px, rgba(255,255,255,0.08) 23px, rgba(255,255,255,0.08) 24px)',
            'repeating-linear-gradient(90deg, transparent 0, transparent 23px, rgba(255,255,255,0.08) 23px, rgba(255,255,255,0.08) 24px)',
          ].join(', '), backgroundPosition: '0.5px 0.5px, 0.5px 0.5px'}} /><div className="absolute inset-0 bg-card pointer-events-none" /><div className="absolute inset-0 pointer-events-none"><div className="absolute left-[50%] top-[50%] w-[62%] aspect-square rounded-full shadow-sm" style={{transform: 'translate(-50%, -50%)', border: `1px solid ${'rgba(15,23,42,0.12)'}`}} /><div className="absolute left-[50%] top-[50%] w-[31%] h-[62%] rounded-full" style={{transform: 'translate(-50%, -50%)', border: `1px solid ${'rgba(15,23,42,0.1)'}`}} /><div className="absolute left-[50%] top-[50%] w-[62%] h-[31%] rounded-full" style={{transform: 'translate(-50%, -50%)', border: `1px solid ${'rgba(15,23,42,0.1)'}`}} /><div className="absolute left-[50%] top-[50%] w-[22%] aspect-square rounded-full" style={{transform: 'translate(-50%, -50%)', border: `1px dashed ${'rgba(15,23,42,0.14)'}`}} /></div><div className="absolute inset-0 p-7"><div className="absolute left-[50%] top-[50%] w-[62%] aspect-[4/5] overflow-hidden bg-muted shadow-sm" style={{border: `1px solid ${input.inlineDividerColor}`, ...buildCameraPreviewStyle(input.cameraControl)}}><img src={input.baseImageUrl} alt="当前图片" className="w-full h-full object-cover block" /><div className="absolute inset-0 bg-card" />{input.lightingRig.main.enabled ? (
            <div

              style={buildLightOverlayStyle(input.lightingRig.main)}
            />
          ) : null}{input.lightingRig.fill.enabled ? (
            <div

              style={buildLightOverlayStyle(input.lightingRig.fill)}
            />
          ) : null}</div></div><div className="absolute left-3 top-3 bg-muted text-xs font-bold" style={{padding: '5px 8px', border: `1px solid ${'rgba(15,23,42,0.08)'}`}}>{input.mode === 'camera' ? '机位预览' : `${input.activeLightSlot === 'main' ? '主光' : '辅光'}预览`}</div><div className="absolute right-3 top-3 bg-muted text-xs opacity-76" style={{padding: '5px 8px', border: `1px solid ${'rgba(15,23,42,0.08)'}`}}>拖动{input.mode === 'camera' ? '旋转机位' : '调整灯位'}/ 滚轮{input.mode === 'camera' ? '推拉远近' : '改强度'}</div><div className="absolute left-3 right-3 bottom-3 flex gap-2 flex-wrap"><LiteChip label="环绕" value={formatAngle(input.cameraControl.azimuthDeg)} /><LiteChip label="垂直" value={formatAngle(input.cameraControl.elevationDeg)} /><LiteChip label="远近" value={formatDistance(input.cameraControl.distance)} /></div>{input.mode === 'camera' ? (
        <div className="absolute w-4.5 h-4.5 rounded-full bg-muted shadow-sm" style={{left: cameraMarker.left, top: cameraMarker.top, transform: 'translate(-50%, -50%)'}} />
      ) : (
        <div className="absolute w-4.5 h-4.5 rounded-full" style={{left: lightMarker.left, top: lightMarker.top, transform: 'translate(-50%, -50%)', background: activeLight.colorHex, boxShadow: `0 0 0 6px ${activeLight.colorHex}22`}} />
      )}</div>
  )
}

// 展示图片预览中的简要参数标签。
function LiteChip(input: { label: string; value: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 bg-muted text-xs" style={{padding: '4px 8px', border: `1px solid ${'rgba(15,23,42,0.08)'}`}}><span className="font-bold">{input.label}</span><span className="opacity-72">{input.value}</span></div>
  )
}

type ViewParameterSliderProps = {
  label: string
  value: number
  unit?: '°' | '%'
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}

// 摄像机和灯光各参数只使用单个滑块，未设置数值时沿用各自的最小值。
function ViewParameterSlider({ label, value, unit, min, max, step = 1, onChange }: ViewParameterSliderProps) {
  // 距离保留两位小数。整数和单位分开渲染，保持原来的字距与对齐。
  const displayValue = unit ? Math.round(value) : formatDistance(value)
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold">{label}</span>
        <span className="text-xs text-muted-foreground">{displayValue}{unit}</span>
      </div>
      <Slider
        value={value == null ? undefined : [value]}
        defaultValue={[min]}
        min={min}
        max={max}
        step={step}
        onValueChange={values => onChange(typeof values === 'number' ? values : values[0])}
      />
    </div>
  )
}

// 管理普通图片的视角与灯光编辑；每次打开默认创建后继图片节点。
export function useImageViewEditor(options: UseImageViewEditorOptions) {
  const [mode, setMode] = React.useState<ViewEditorMode | null>(null)
  const [activeLightSlot, setActiveLightSlot] = React.useState<ActiveLightSlot>('main')
  const [cameraControl, setCameraControl] = React.useState<ImageCameraControlConfig>(() =>
    normalizeImageCameraControl(options.cameraControl),
  )
  const [lightingRig, setLightingRig] = React.useState<ImageLightingRigConfig>(() =>
    normalizeImageLightingRig(options.lightingRig),
  )
  const [applyTarget, setApplyTarget] = React.useState<ImageViewEditMode>('newNode')

  const openEditor = React.useCallback((nextMode: ViewEditorMode) => {
    if (!options.hasImages || !isRemoteUrl(options.baseImageUrl)) {
      toast('请先上传或生成图片', 'warning')
      return
    }
    const normalizedCamera = normalizeImageCameraControl(options.cameraControl)
    const normalizedLighting = normalizeImageLightingRig(options.lightingRig)
    setCameraControl(
      nextMode === 'camera'
        ? { ...normalizedCamera, enabled: true }
        : normalizedCamera,
    )
    setLightingRig(
      nextMode === 'lighting' && !normalizedLighting.main.enabled && !normalizedLighting.fill.enabled
        ? {
            ...normalizedLighting,
            main: {
              ...normalizedLighting.main,
              enabled: true,
            },
          }
        : normalizedLighting,
    )
    setActiveLightSlot('main')
    setApplyTarget('newNode')
    setMode(nextMode)
  }, [options.baseImageUrl, options.cameraControl, options.hasImages, options.lightingRig])

  const openCameraEditor = React.useCallback(() => {
    openEditor('camera')
  }, [openEditor])

  const openLightingEditor = React.useCallback(() => {
    openEditor('lighting')
  }, [openEditor])

  const closeEditor = React.useCallback(() => {
    setMode(null)
  }, [])

  const activeLight = activeLightSlot === 'fill' ? lightingRig.fill : lightingRig.main

  const handleApply = React.useCallback(() => {
    if (!mode) return
    options.onApply({
      mode,
      cameraControl,
      lightingRig,
      applyTarget,
    })
    setMode(null)
  }, [applyTarget, cameraControl, lightingRig, mode, options])

  const modal = mode ? (
    <Modal open={true} onOpenChange={(open) => { if (!open) (closeEditor)(); }} title={mode === 'camera' ? '调整角度' : '调整灯光'} className="sm:max-w-5xl bg-muted"><div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(360px,1fr)_minmax(320px,0.9fr)]">
        <UiCard className="rounded-lg p-0 border border-border bg-muted overflow-hidden" style={{borderColor: options.inlineDividerColor}}><ImageViewPreviewLite
            mode={mode}
            baseImageUrl={options.baseImageUrl}
            cameraControl={cameraControl}
            lightingRig={lightingRig}
            activeLightSlot={activeLightSlot}
            inlineDividerColor={options.inlineDividerColor}
            onCameraControlChange={setCameraControl}
            onLightingRigChange={setLightingRig}
          /></UiCard>

        <UiCard className="rounded-lg p-4 border border-border bg-muted" style={{borderColor: options.inlineDividerColor}}><div className="flex flex-col gap-4">{mode === 'camera' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><IconCamera size={16} /><span className="text-sm font-bold">摄像机
                    </span></div><label className="inline-flex items-center gap-2 text-sm"><Switch checked={cameraControl.enabled} onCheckedChange={(checked) => {
                      setCameraControl((current) => ({
                        ...current,
                        enabled: checked,
                      }))
                    }}  /><span>{"启用角度控制"}</span></label></div>
                <div className="flex items-center gap-2 flex-wrap">{IMAGE_CAMERA_PRESETS.map((preset) => (
                    <Button key={preset.id} size="default" variant={cameraControl.presetId === preset.id ? 'secondary' : 'default'} onClick={() => {
                        setCameraControl((current) => ({
                          ...current,
                          enabled: true,
                          presetId: preset.id,
                          azimuthDeg: preset.azimuthDeg,
                          elevationDeg: preset.elevationDeg,
                        }))
                      }} >{preset.label}</Button>
                  ))}</div>
                <ViewParameterSlider
                  label="环绕" value={cameraControl.azimuthDeg} unit="°"
                  min={0} max={360}
                  onChange={azimuthDeg => setCameraControl(current => ({ ...current, enabled: true, azimuthDeg }))}
                />
                <ViewParameterSlider
                  label="垂直" value={cameraControl.elevationDeg} unit="°"
                  min={-45} max={45}
                  onChange={elevationDeg => setCameraControl(current => ({ ...current, enabled: true, elevationDeg }))}
                />
                <ViewParameterSlider
                  label="远近" value={cameraControl.distance}
                  min={0.7} max={3.8} step={0.05}
                  onChange={distance => setCameraControl(current => ({ ...current, enabled: true, distance }))}
                />
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><IconBulb size={16} /><span className="text-sm font-bold">灯光
                    </span></div><SegmentedControl value={activeLightSlot} onValueChange={(value) => setActiveLightSlot(value as ActiveLightSlot)} options={[
                      { value: 'main', label: '主光' },
                      { value: 'fill', label: '辅光' },
                    ]}  /></div>
                <label className="inline-flex items-center gap-2 text-sm"><Switch checked={activeLight.enabled} onCheckedChange={(checked) => {
                    setLightingRig((current) =>
                      updateLightSlot(current, activeLightSlot, { enabled: checked }),
                    )
                  }}  /><span>{`启用${activeLightSlot === 'main' ? '主光' : '辅光'}`}</span></label>
                <div className="flex items-center gap-2 flex-wrap">{IMAGE_LIGHT_PRESETS.map((preset) => (
                    <Button key={preset.id} size="default" variant={activeLight.presetId === preset.id ? 'secondary' : 'default'} onClick={() => {
                        setLightingRig((current) =>
                          updateLightSlot(current, activeLightSlot, {
                            enabled: true,
                            presetId: preset.id,
                            azimuthDeg: preset.azimuthDeg,
                            elevationDeg: preset.elevationDeg,
                          }),
                        )
                      }} >{preset.label}</Button>
                  ))}</div>
                <ViewParameterSlider
                  label="水平环绕" value={activeLight.azimuthDeg} unit="°"
                  min={0} max={360}
                  onChange={azimuthDeg => setLightingRig(current => updateLightSlot(current, activeLightSlot, { enabled: true, azimuthDeg }))}
                />
                <ViewParameterSlider
                  label="高度" value={activeLight.elevationDeg} unit="°"
                  min={-45} max={60}
                  onChange={elevationDeg => setLightingRig(current => updateLightSlot(current, activeLightSlot, { enabled: true, elevationDeg }))}
                />
                <ViewParameterSlider
                  label="强度" value={activeLight.intensity} unit="%"
                  min={0} max={100}
                  onChange={intensity => setLightingRig(current => updateLightSlot(current, activeLightSlot, { enabled: true, intensity }))}
                />
                <TextInput label="灯光颜色" value={activeLight.colorHex} onChange={(event) => {
                    setLightingRig((current) =>
                      updateLightSlot(current, activeLightSlot, {
                        enabled: true,
                        colorHex: event.currentTarget.value.toUpperCase(),
                      }),
                    )
                  }} trailing={<span className="inline-block w-4 h-4" style={{background: activeLight.colorHex, border: `1px solid ${options.inlineDividerColor}`}} />}  />
              </>
            )}<div className="flex items-center justify-between gap-2 flex-nowrap"><SegmentedControl value={applyTarget} onValueChange={(value) => setApplyTarget(value === 'inPlace' ? 'inPlace' : 'newNode')} options={[
                  { value: 'newNode', label: '生成新节点' },
                  { value: 'inPlace', label: '原地替换' },
                ]}  /><div className="flex flex-wrap items-center gap-2"><Button variant="ghost" onClick={closeEditor} >取消
                </Button><Button onClick={handleApply} >应用
                </Button></div></div></div></UiCard>
      </div></Modal>
  ) : null

  return {
    openCameraEditor,
    openLightingEditor,
    modal,
  }
}
