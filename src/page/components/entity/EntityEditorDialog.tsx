// 跨页面共用的主体创建／编辑弹窗，负责上传、图片反推与参考图生成。
import React from 'react'
import { IconBoltFilled, IconInfoCircle, IconRefresh, IconSparkles, IconUpload } from '@tabler/icons-react'
import {
  type EntityAssetRef, type EntityGeneratedMultiView, type EntityItem, type EntityType,
} from '@/api/entity'
import { Button } from '@/components/AppButton'
import { ChoiceGroup } from '@/components/ChoiceGroup'
import { Field } from '@/components/form-fields'
import { DialogPanel } from '@/components/ui/dialog-panel'
import { Hint } from '@/components/ui/hint'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/toast'
import type { EntityEditorIntent } from './EntityEditorProvider'
import EntityEditorSkeleton from './EntityEditorSkeleton'
import EntityImageCropDialog from './EntityImageCropDialog'
import EntityImagePreviewDialog from './EntityImagePreviewDialog'
import EntityMainImagePanel from './EntityMainImagePanel'
import EntityReferenceFileList, { type EntityReferenceFile } from './EntityReferenceFileList'
import { generatedViewToAssetRef, getEntityImageUrl, getEntityMainImageAspect, getEntityPreviewUrl } from './entityMedia'
import { createEntity, createEntityReferences, getEntityDetail, reasonEntityImage, updateEntity, toEntityAssetRef } from './entityService'
import { uploadMediaFile, uploadMediaFiles } from '@/lib/assets/mediaUploadService'
import { getMediaUploadAccept, validateMediaBatch } from '@/lib/assets/mediaValidation'
import { ENTITY_IMAGE_UPLOAD_POLICY, ENTITY_REFERENCE_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'

type Props = {
  intent: EntityEditorIntent
  onClose: () => void
  onSaved: () => void
}

type FormValues = { name: string; entityType: EntityType; description: string; prompt: string }
type CropCandidate = { file: File }

// 圆点与短标签只用于分类展示，提交值和共用单选组件的交互契约保持不变。
const TYPE_OPTIONS = [
  { label: <><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#a78bfa]" />角色</>, value: 'character' },
  { label: <><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#f8607f]" />道具/产品</>, value: 'prop' },
  { label: <><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#57cf9b]" />场景</>, value: 'scene' },
]
const MAX_REFERENCE_COUNT = ENTITY_REFERENCE_UPLOAD_POLICY.maxCount!

// 创建／编辑主体，编辑时在同一弹窗内切换骨架与表单，协调主图裁剪、参考图生成及保存。
export default function EntityEditorDialog({ intent, onClose, onSaved }: Props) {
  const [form, setForm] = React.useState<FormValues>({
    name: '', entityType: intent.mode === 'create' ? intent.initialType : 'character', description: '', prompt: '',
  })
  const [mainView, setMainView] = React.useState<EntityAssetRef | null>(null)
  // 仅保留当前弹窗中成功上传主图的原文件；历史主图不从远程地址恢复裁剪来源。
  const [mainSourceFile, setMainSourceFile] = React.useState<File | null>(null)
  const [uploadedReferences, setUploadedReferences] = React.useState<EntityReferenceFile[]>([])
  const [generatedReferences, setGeneratedReferences] = React.useState<EntityGeneratedMultiView[]>([])
  const [cropCandidate, setCropCandidate] = React.useState<CropCandidate | null>(null)
  const [loading, setLoading] = React.useState(intent.mode === 'edit')
  const [mainUploading, setMainUploading] = React.useState(false)
  const [referencesUploading, setReferencesUploading] = React.useState(false)
  const [reasoning, setReasoning] = React.useState(false)
  const [generating, setGenerating] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const [preview, setPreview] = React.useState<{ url: string; title: string; aspect: '9/16' | '16/9' } | null>(null)
  const previewTriggerRef = React.useRef<HTMLButtonElement | null>(null)
  const referenceInputRef = React.useRef<HTMLInputElement>(null)
  const activeRef = React.useRef(true)
  const mainRequestRef = React.useRef(0)
  const reasonRequestRef = React.useRef(0)
  const generateRequestRef = React.useRef(0)
  const originalDetailRef = React.useRef<EntityItem | null>(null)
  const referenceUploadBusy = React.useRef(false)
  const uploadControllers = React.useRef(new Set<AbortController>())

  React.useEffect(() => {
    activeRef.current = true
    const controller = new AbortController()
    // 编辑保留原详情以计算变更字段，关闭后忽略已取消的请求。
    if (intent.mode === 'edit') {
      void getEntityDetail(intent.entityId, controller.signal).then((detail) => {
        if (!activeRef.current || controller.signal.aborted) return
        originalDetailRef.current = detail
        setForm({
          name: detail.name,
          entityType: detail.entity_type,
          description: detail.description || '',
          prompt: detail.prompt || '',
        })
        setMainView(detail.main_view)
        setGeneratedReferences(detail.multi_views || [])
      }).catch((cause) => {
        if (!controller.signal.aborted && activeRef.current) setError(cause instanceof Error ? cause.message : '主体详情加载失败')
      }).finally(() => {
        if (!controller.signal.aborted && activeRef.current) setLoading(false)
      })
    }
    return () => {
      activeRef.current = false
      controller.abort()
      uploadControllers.current.forEach(upload => upload.abort())
      uploadControllers.current.clear()
      mainRequestRef.current += 1
      reasonRequestRef.current += 1
      generateRequestRef.current += 1
    }
  }, [intent])

  const busy = loading || mainUploading || referencesUploading || reasoning || generating || saving

  // 共用场景预检确认格式、大小和可解码性后，打开本地编辑用途的裁剪弹窗。
  const chooseMainImage = async (file?: File) => {
    if (!file) return
    try {
      setError('')
      const checked = await validateMediaBatch([file], { policy: ENTITY_IMAGE_UPLOAD_POLICY })
      if (!checked.ok) { setError(checked.errors.map(issue => issue.message).join('；')); return }
      setCropCandidate({ file })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '主图读取失败')
    }
  }

  // 上传裁剪结果；成功后同时替换主图及其原文件，失败保留上一主图和裁剪来源。
  const uploadMainImage = async (file: File, sourceFile: File) => {
    setCropCandidate(null)
    const requestId = ++mainRequestRef.current
    const controller = new AbortController()
    uploadControllers.current.add(controller)
    reasonRequestRef.current += 1
    generateRequestRef.current += 1
    setReasoning(false)
    setGenerating(false)
    setMainUploading(true)
    setError('')
    try {
      const asset = toEntityAssetRef(await uploadMediaFile(file, { policy: ENTITY_IMAGE_UPLOAD_POLICY, context: { is_canva: false }, signal: controller.signal }))
      if (!activeRef.current || requestId !== mainRequestRef.current) return
      setMainView(asset)
      setMainSourceFile(sourceFile)
      setGeneratedReferences([])
      const reasonId = ++reasonRequestRef.current
      setReasoning(true)
      try {
        const result = await reasonEntityImage(asset)
        if (!activeRef.current || reasonId !== reasonRequestRef.current) return
        setForm((current) => ({
          ...current,
          description: result.description || current.description,
          prompt: result.prompt || current.prompt,
          entityType: result.logic_type || current.entityType,
        }))
      } catch (cause) {
        if (activeRef.current && reasonId === reasonRequestRef.current) {
          toast(cause instanceof Error ? cause.message : '图片反推失败', 'error')
        }
      } finally {
        if (activeRef.current && reasonId === reasonRequestRef.current) setReasoning(false)
      }
    } catch (cause) {
      if (activeRef.current && requestId === mainRequestRef.current) {
        setError(cause instanceof Error ? cause.message : '主图上传失败')
      }
    } finally {
      uploadControllers.current.delete(controller)
      if (activeRef.current && requestId === mainRequestRef.current) setMainUploading(false)
    }
  }

  // 参考图整批预检数量与文件，成功后保留原文件名供列表展示；传输与错误处理沿用原流程。
  const uploadReferenceImages = async (files: FileList | null) => {
    if (!files?.length || referenceUploadBusy.current) return
    const selected = Array.from(files)
    const version = mainRequestRef.current
    const controller = new AbortController()
    uploadControllers.current.add(controller)
    referenceUploadBusy.current = true
    setReferencesUploading(true)
    setError('')
    const completed: EntityReferenceFile[] = []
    const failures: string[] = []
    try {
      const outcomes = await uploadMediaFiles(selected, { policy: ENTITY_REFERENCE_UPLOAD_POLICY, context: { is_canva: false }, occupiedCount: uploadedReferences.length, signal: controller.signal })
      for (const [index, outcome] of outcomes.entries()) {
        if (outcome.ok) completed.push({ ...toEntityAssetRef(outcome.media), fileName: selected[index].name })
        else failures.push(`${selected[index].name}：${outcome.error.message}`)
      }
      if (!activeRef.current || version !== mainRequestRef.current) return
      if (completed.length) {
        setUploadedReferences((current) => [...current, ...completed])
        setGeneratedReferences([])
      }
      if (failures.length) setError(failures.join('；'))
    } catch (cause) {
      if (activeRef.current && version === mainRequestRef.current) setError(cause instanceof Error ? cause.message : '参考图上传失败')
    } finally {
      uploadControllers.current.delete(controller)
      referenceUploadBusy.current = false
      if (activeRef.current && version === mainRequestRef.current) setReferencesUploading(false)
    }
  }

  // AI 生成结果只属于发起时的主图；主图变化后忽略旧结果。
  const generateReferences = async () => {
    if (!mainView || generating) return
    const requestId = ++generateRequestRef.current
    setGenerating(true)
    setError('')
    try {
      const result = await createEntityReferences(mainView, form.entityType, uploadedReferences)
      if (!activeRef.current || requestId !== generateRequestRef.current) return
      if (!generatedViewToAssetRef(result)) throw new Error('生成结果缺少可保存的资产信息')
      setGeneratedReferences([result])
      setUploadedReferences([])
      toast('参考图已生成', 'success')
    } catch (cause) {
      if (activeRef.current && requestId === generateRequestRef.current) {
        setError(cause instanceof Error ? cause.message : '参考图生成失败')
      }
    } finally {
      if (activeRef.current && requestId === generateRequestRef.current) setGenerating(false)
    }
  }

  // 新建提交完整资料，编辑只提交变更字段；仅换主图时由后端标记旧多视角失效。
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const name = form.name.trim()
    const multiViews = generatedReferences.map(generatedViewToAssetRef).filter((value): value is EntityAssetRef => Boolean(value))
    if (!name) { setError('请输入名称'); return }
    if (!mainView) { setError('请上传主视图'); return }
    // 新上传的参考图只是 AI 输入，不能在编辑保存时被静默丢弃。
    if ((intent.mode === 'create' || uploadedReferences.length > 0) && !multiViews.length) { setError('请先 AI 生成参考图后再保存'); return }
    setSaving(true)
    setError('')
    try {
      const common = {
        entity_type: form.entityType,
        name,
        description: form.description || null,
        prompt: form.prompt || null,
        main_view: mainView,
        multi_views: multiViews,
      }
      if (intent.mode === 'edit') {
        const original = originalDetailRef.current
        if (!original) throw new Error('主体详情尚未加载，请重新打开后重试')
        // 图片状态保留原响应引用，仅在用户换图或重新生成后才发送替换字段。
        await updateEntity({
          entity_id: intent.entityId,
          ...(name !== original.name ? { name } : {}),
          ...(form.entityType !== original.entity_type ? { entity_type: form.entityType } : {}),
          ...(form.description !== (original.description || '') ? { description: common.description } : {}),
          ...(form.prompt !== (original.prompt || '') ? { prompt: common.prompt } : {}),
          ...(mainView !== original.main_view ? { main_view: mainView } : {}),
          ...(generatedReferences !== original.multi_views && multiViews.length ? { multi_views: multiViews } : {}),
        })
      } else {
        await createEntity({ ...common, source: 'upload' })
      }
      if (!activeRef.current) return
      toast(intent.mode === 'edit' ? '主体已更新' : '主体已创建', 'success')
      onSaved()
    } catch (cause) {
      if (activeRef.current) setError(cause instanceof Error ? cause.message : '主体保存失败')
    } finally {
      if (activeRef.current) setSaving(false)
    }
  }

  // 先读取名称输入值，避免 React 延后执行状态更新时事件的 currentTarget 已失效。
  const changeName = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.currentTarget.value
    setForm((current) => ({ ...current, name: value }))
  }

  // 先读取描述输入值，再更新表单状态，供开发模式与生产模式共用。
  const changeDescription = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.currentTarget.value
    setForm((current) => ({ ...current, description: value }))
  }

  // 仅保存展示所需的图片地址、标题与固定比例，打开大图不修改主体表单或图片资产。
  const openPreview = (view: EntityAssetRef | EntityGeneratedMultiView, title: string, aspect: '9/16' | '16/9', trigger: HTMLButtonElement) => {
    previewTriggerRef.current = trigger
    setPreview({ url: getEntityPreviewUrl(view), title, aspect })
  }

  // 关闭大图后将焦点交还给原图片按钮，便于键盘继续操作编辑器。
  const closePreview = () => {
    setPreview(null)
    requestAnimationFrame(() => previewTriggerRef.current?.isConnected && previewTriggerRef.current.focus())
  }

  return <>
    {/* 新建与编辑均由内容撑高，超过视口可用高度后仅中段滚动，不为编辑态预留空白。 */}
    <DialogPanel
      open
      onOpenChange={(open) => { if (!open && !busy && !cropCandidate) onClose() }}
      dismissible={!busy && !cropCandidate}
      title={intent.mode === 'edit' ? '编辑主体' : '添加新主体'}
      className="flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px]"
      headerClassName="shrink-0 border-b px-4 py-4 pr-12"
      bodyClassName="flex min-h-0 flex-1 flex-col"
    >
      {loading ? <EntityEditorSkeleton /> : <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => void save(event)}>
        {/* 固定弹窗头尾，仅让表单中段滚动，窄屏时操作按钮始终可见。 */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4" data-testid="entity-editor-scroll">
          {/* 桌面左右列按 55:45 分配，保留最小宽度约束，窄屏仍上下排列。 */}
          <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="grid min-w-0 grid-cols-1 content-start gap-2.5">
              <EntityMainImagePanel
                view={mainView}
                entityType={form.entityType}
                busy={busy}
                uploading={mainUploading}
                canRecrop={Boolean(mainSourceFile)}
                onChoose={(file) => { void chooseMainImage(file) }}
                onRecrop={() => { if (mainSourceFile && !busy) setCropCandidate({ file: mainSourceFile }) }}
                onPreview={(trigger) => { if (mainView) openPreview(mainView, '主视图预览', getEntityMainImageAspect(form.entityType), trigger) }}
              />
              <section className="relative aspect-video w-full overflow-hidden rounded-[12px] border border-dashed border-[#dcdce4] bg-[#f7f8fa]">
                <div className="absolute top-3 right-3 left-3 z-10 flex items-center gap-1 text-[11px] leading-[14px] font-medium text-[#8a84a8]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/72 px-[11px] py-[5px] backdrop-blur-sm">衍生参考图 · 16:9
                    <Hint side="bottom" className="w-[306px] max-w-[calc(100vw-2rem)] rounded-[8px] bg-[#2a2a38] px-3 py-[9px] text-[11.5px] leading-normal text-white shadow-[0_8px_22px_#00000038] [&>[data-side]]:bg-[#2a2a38]" content="上传主图后，可直接点击「AI 生成」生成衍生参考图；上传参考图后，也可据此生成。最多上传 10 张参考图；新建或上传新参考图后需先生成，编辑时可仅更新主图或资料。"><button type="button" aria-label="参考图说明" className="rounded-full text-[#7965ff] focus-visible:outline-2 focus-visible:outline-primary"><IconInfoCircle size={13} aria-hidden /></button></Hint>
                  </span>
                  {uploadedReferences.length > 0 && <span className="ml-auto rounded-full bg-white/80 px-2 py-0.5">{uploadedReferences.length}/{MAX_REFERENCE_COUNT}</span>}
                </div>
                {/* 生成图铺满 16:9 外框并隐藏占高滚动条，仍支持横向滚动；空态和文件列表避开叠放控件。 */}
                <div className={`absolute flex items-stretch gap-2 overflow-x-auto rounded-none ${generatedReferences.length ? 'inset-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'inset-x-3 top-[44px] bottom-[52px]'}`} role="group" aria-label="衍生参考图预览" tabIndex={Math.max(generatedReferences.length, uploadedReferences.length) > 1 ? 0 : undefined}>
                  {generatedReferences.length ? generatedReferences.map((view, index) => <button key={`${view.asset_id || view.asset_detail?.asset_id || index}`} type="button" aria-label={`放大预览衍生参考图 ${index + 1}`} className="h-full w-full shrink-0 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-[-2px]" onClick={(event) => openPreview(view, `衍生参考图 ${index + 1} 预览`, '16/9', event.currentTarget)}><img src={getEntityImageUrl(view)} alt={`生成参考图 ${index + 1}`} draggable={false} className="h-full w-full object-contain" /></button>)
                    : uploadedReferences.length ? <EntityReferenceFileList files={uploadedReferences} disabled={busy} onRemove={(assetId) => setUploadedReferences((current) => current.filter((item) => item.asset_id !== assetId))} />
                      : <span className="m-auto px-1 text-center text-[11px] whitespace-nowrap text-muted-foreground max-[360px]:text-[10px]">暂无参考图，可通过下方按钮上传或 AI 生成</span>}
                </div>
                <input ref={referenceInputRef} className="sr-only" type="file" multiple accept={getMediaUploadAccept(ENTITY_REFERENCE_UPLOAD_POLICY)} onChange={(event) => { void uploadReferenceImages(event.currentTarget.files); event.currentTarget.value = '' }} />
                <div className="absolute inset-x-3 bottom-3 z-10 flex gap-2">
                  <Button type="button" variant="outline" className="h-8 min-w-0 flex-1 rounded-[9px] max-[360px]:gap-1 max-[360px]:px-0.5 max-[360px]:text-[10px] border-0 bg-[#6d5cf0]/92 px-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-[#5e4ee0]/96 hover:text-white disabled:opacity-100" loading={generating} disabled={!mainView || busy} onClick={() => void generateReferences()}>
                    {/* AppButton 在加载时提供前置图标，末尾的积分提示始终保留。 */}
                    {!generating && (generatedReferences.length ? <IconRefresh aria-hidden /> : <IconSparkles aria-hidden />)}
                    {generatedReferences.length ? '重新生成' : 'AI 生成'}
                    <span className="inline-flex items-center gap-1"><IconBoltFilled className="size-3" aria-hidden />10</span>
                  </Button>
                  <Button type="button" className="h-8 min-w-0 flex-1 rounded-[9px] max-[360px]:gap-1 max-[360px]:px-0.5 max-[360px]:text-[10px] border-0 bg-[#17172a]/82 px-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-[#17172a]/92" loading={referencesUploading} disabled={busy || uploadedReferences.length >= MAX_REFERENCE_COUNT} onClick={() => referenceInputRef.current?.click()}>
                    {!referencesUploading && <IconUpload className="size-4 max-[360px]:size-3.5" aria-hidden />}上传四视图/参考
                  </Button>
                </div>
              </section>
            </div>
            <div className="flex min-h-0 min-w-0 flex-col gap-4">
              <Field label={<>名称 <span className="inline-flex items-center rounded-[4px] bg-[#fdeef1] px-1 py-px text-[9px] leading-3 font-semibold text-[#f8607f]">必填</span></>}>
                <Input className="rounded-[10px] focus:border-[#b7a0ff] focus-visible:border-[#b7a0ff] focus-visible:ring-0" value={form.name} maxLength={50} disabled={busy} onChange={changeName} placeholder="例如：金色项链、达人 Ava" />
              </Field>
              <Field className="[&>span]:font-semibold [&>span]:text-[#8a8a99]" label={<>分类 <span className="inline-flex items-center rounded-[4px] bg-[#fdeef1] px-1 py-px text-[9px] leading-3 font-semibold text-[#f8607f]">必填</span></>}>
                {/* 标签内首个控件可能同步进入 :active；仅在本组关闭位移和过渡，保留单选、焦点与键盘行为。 */}
                <ChoiceGroup className="gap-2 rounded-none bg-transparent p-0 [&>button]:h-8 [&>button]:transition-none! [&>button]:translate-none! [&>button]:animate-none! [&>button]:gap-1.5 [&>button]:rounded-[9px] [&>button]:border [&>button]:border-[#e6e6ec] [&>button]:bg-white [&>button]:px-3 [&>button]:text-[12.5px] [&>button]:font-normal [&>button]:text-[#6b6b7b] [&>button:hover]:border-[#b7a8ff] [&>button:hover]:bg-[#faf9ff] [&>button[data-pressed]]:border-[#7965ff] [&>button[data-pressed]]:bg-[#f2effe] [&>button[data-pressed]]:text-[#7965ff] [&>button[data-pressed]:hover]:border-[#7965ff] [&>button[data-pressed]:hover]:bg-[#f2effe]" options={TYPE_OPTIONS} value={form.entityType} disabled={busy} onValueChange={(entityType) => setForm((current) => ({ ...current, entityType: entityType as EntityType }))} />
              </Field>
              <Field label="描述" className="flex min-h-0 flex-1 flex-col">
                <Textarea rows={4} className="min-h-48 flex-1 resize-none focus:border-[#b7a0ff] focus-visible:border-[#b7a0ff] focus-visible:ring-0 md:min-h-0" value={form.description} disabled={busy} onChange={changeDescription} placeholder={'即将根据您上传图片进行提示词反推\n描述稳定特征、材质、颜色或使用场景。'} />
              </Field>
            </div>
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t bg-popover px-4 py-3">
          {/* 保存按钮悬停时保留粉色渐变，仅略微降低亮度；禁用及加载条件仍沿用原逻辑。 */}
          <Button type="button" variant="outline" className="h-8 not-hover:border-[#e0e0e6] not-hover:bg-white not-hover:text-[#4a4a5e]" disabled={busy} onClick={onClose}>取消</Button>
          <Button type="submit" className="h-8 bg-[linear-gradient(135deg,#fb7fa0,#f8607f)] text-white hover:brightness-[0.97]" loading={saving} disabled={busy || !mainView || ((intent.mode === 'create' || uploadedReferences.length > 0) && !generatedReferences.length)}>保存主体</Button>
        </div>
      </form>}
    </DialogPanel>
    {cropCandidate && <EntityImageCropDialog
      file={cropCandidate.file}
      aspect={form.entityType === 'character' ? 9 / 16 : 16 / 9}
      onCancel={() => setCropCandidate(null)}
      onConfirm={(file) => { void uploadMainImage(file, cropCandidate.file) }}
    />}
    {preview && <EntityImagePreviewDialog key={preview.url} url={preview.url} title={preview.title} aspect={preview.aspect} onClose={closePreview} />}
  </>
}
