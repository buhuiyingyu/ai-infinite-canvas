import { DialogPanel as Drawer } from '@/components/ui/dialog-panel'
import { ScrollArea } from '@/components/ui/scroll-area'
import { IconLoader2 as Loader } from '@tabler/icons-react'
import { TabsTrigger as UiTabsTrigger, TabsList as UiTabsList, TabsContent as UiTabsContent, Tabs as UiTabs } from '@/components/ui/tabs'
import { Button, Button as ActionIcon } from '@/components/AppButton'
import { InputField as TextInput, TextareaField as Textarea, SelectField as Select } from '@/components/form-fields'
import { Badge } from '@/components/ui/badge'
import React from 'react'

import { IconSearch, IconTrash, IconWand } from '@tabler/icons-react'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { InlinePanel } from '@/components/InlinePanel'
import { PanelCard } from '@/components/PanelCard'
import { type PromptSampleDto, type PromptSampleInput } from '@/api/types'
import { createPromptSample, deletePromptSample, fetchPromptSamples, parsePromptSample } from '@/api/prompts'

export type PromptSampleDrawerProps = {
  opened: boolean
  nodeKind?: string
  onClose: () => void
  onApplySample: (sample: PromptSampleDto) => void
}

const nodeKindLabel: Record<PromptSampleDto['nodeKind'], string> = {
  image: '图像节点',
  composeVideo: '视频节点',
}

const normalizeKindForRequest = (kind?: string) => {
  if (!kind) return undefined
  if (kind === 'image') return 'image'
  if (kind === 'video') return 'composeVideo'
  return undefined
}

const nodeKindOptions = [
  { value: 'composeVideo', label: '视频节点' },
  { value: 'image', label: '图像节点' },
]

type PromptSampleCardProps = {
  sample: PromptSampleDto
  onApplySample: PromptSampleDrawerProps['onApplySample']
  onRequestDelete?: (id: string) => void
  deleting?: boolean
}

// 公共和自定义案例共用正文与应用操作，只有自定义列表传入删除确认入口。
function PromptSampleCard({ sample, onApplySample, onRequestDelete, deleting }: PromptSampleCardProps) {
  const title = <span className="font-semibold text-sm">{sample.title}</span>
  const kind = <Badge variant="secondary">{nodeKindLabel[sample.nodeKind]}</Badge>
  return (
    <PanelCard>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap gap-3 justify-between items-start">
          <div>
            {onRequestDelete ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {title}
                <Badge variant="secondary">自定义</Badge>
              </div>
            ) : title}
            <span className="text-xs text-muted-foreground">{sample.scene}｜ {sample.commandType}</span>
          </div>
          {onRequestDelete ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {kind}
              <ActionIcon size="icon-sm" variant="destructive" onClick={() => onRequestDelete(sample.id)} disabled={deleting}>
                {deleting ? <Loader size={16} className="animate-spin" aria-label="加载中" /> : <IconTrash size={14} />}
              </ActionIcon>
            </div>
          ) : kind}
        </div>
        {sample.description && <span className="text-sm text-muted-foreground">{sample.description}</span>}
        <span className="text-sm" style={{ whiteSpace: 'pre-line' }}>{sample.prompt}</span>
        {sample.outputNote && <span className="text-xs text-muted-foreground">效果：{sample.outputNote}</span>}
        {sample.inputHint && <span className="text-xs text-muted-foreground">输入建议：{sample.inputHint}</span>}
        <div className="flex flex-wrap items-center gap-3 justify-between mt-3">
          <div className="flex flex-wrap items-center gap-1">
            {sample.keywords.slice(0, 3).map(keyword => <Badge key={keyword} variant="outline">{keyword}</Badge>)}
          </div>
          <Button size="xs" onClick={() => onApplySample(sample)}>应用</Button>
        </div>
      </div>
    </PanelCard>
  )
}

/** 展示提示词样例并按服务端 q 参数查询与应用样例。 */
export function PromptSampleDrawer({ opened, nodeKind, onClose, onApplySample }: PromptSampleDrawerProps) {
  const effectiveKind = React.useMemo(() => normalizeKindForRequest(nodeKind), [nodeKind])
  const [queryInput, setQueryInput] = React.useState('')
  const [query, setQuery] = React.useState('')
  const [officialSamples, setOfficialSamples] = React.useState<PromptSampleDto[]>([])
  const [customSamples, setCustomSamples] = React.useState<PromptSampleDto[]>([])
  const [officialLoading, setOfficialLoading] = React.useState(false)
  const [customLoading, setCustomLoading] = React.useState(false)
  const [officialError, setOfficialError] = React.useState<string | null>(null)
  const [customError, setCustomError] = React.useState<string | null>(null)
  const [formError, setFormError] = React.useState<string | null>(null)
  const [formSuccess, setFormSuccess] = React.useState<string | null>(null)
  const [activeTab, setActiveTab] = React.useState<'official' | 'custom'>('official')
  const [saving, setSaving] = React.useState(false)
  const [parsing, setParsing] = React.useState(false)
  const [rawPrompt, setRawPrompt] = React.useState('')
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null)
  const [customForm, setCustomForm] = React.useState({
    title: '',
    scene: '',
    commandType: '',
    prompt: '',
    keywords: '',
    description: '',
    inputHint: '',
    outputNote: '',
    nodeKind: (effectiveKind as PromptSampleDto['nodeKind']) || 'composeVideo',
  })

  const resetForm = React.useCallback(() => {
    setCustomForm((prev) => ({
      ...prev,
      title: '',
      scene: '',
      commandType: '',
      prompt: '',
      keywords: '',
      description: '',
      inputHint: '',
      outputNote: '',
      nodeKind: (effectiveKind as PromptSampleDto['nodeKind']) || 'composeVideo',
    }))
    setRawPrompt('')
    setFormError(null)
    setFormSuccess(null)
  }, [effectiveKind])

  React.useEffect(() => {
    if (!opened) {
      setQueryInput('')
      setQuery('')
      resetForm()
      setActiveTab('official')
    }
  }, [opened, resetForm])

  const loadOfficialSamples = React.useCallback(() => {
    if (!opened) return
    setOfficialLoading(true)
    setOfficialError(null)
    fetchPromptSamples({ q: query || undefined, nodeKind: effectiveKind, source: 'official' })
      .then((res) => setOfficialSamples(res.samples || []))
      .catch((err: any) => {
        console.error('fetch official prompt samples failed', err)
        setOfficialError(err?.message || '加载提示词案例失败')
      })
      .finally(() => setOfficialLoading(false))
  }, [opened, query, effectiveKind])

  const loadCustomSamples = React.useCallback(() => {
    if (!opened) return
    setCustomLoading(true)
    setCustomError(null)
    fetchPromptSamples({ q: query || undefined, nodeKind: effectiveKind, source: 'custom' })
      .then((res) => setCustomSamples(res.samples || []))
      .catch((err: any) => {
        console.error('fetch custom prompt samples failed', err)
        setCustomError(err?.message || '加载自定义案例失败')
      })
      .finally(() => setCustomLoading(false))
  }, [opened, query, effectiveKind])

  React.useEffect(() => {
    if (!opened) return
    loadOfficialSamples()
    loadCustomSamples()
  }, [opened, loadOfficialSamples, loadCustomSamples])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = queryInput.trim()
    setQuery(trimmed)
  }

  const handleCustomFieldChange = (field: keyof typeof customForm, value: string) => {
    setCustomForm((prev) => ({ ...prev, [field]: value }))
  }

  const applyParsedResult = (result: PromptSampleInput) => {
    setCustomForm((prev) => ({
      ...prev,
      nodeKind: result.nodeKind,
      scene: result.scene || '',
      commandType: result.commandType || '',
      title: result.title || '',
      prompt: result.prompt || '',
      description: result.description || '',
      inputHint: result.inputHint || '',
      outputNote: result.outputNote || '',
      keywords: (result.keywords || []).join(', '),
    }))
  }

  const handleParse = async () => {
    if (!rawPrompt.trim()) {
      setFormError('请先粘贴原始提示词')
      setFormSuccess(null)
      return
    }
    setParsing(true)
    setFormError(null)
    setFormSuccess(null)
    try {
      const parsed = await parsePromptSample({ rawPrompt: rawPrompt.trim(), nodeKind: customForm.nodeKind })
      applyParsedResult(parsed)
      setFormSuccess('已自动提取字段，可根据需要修改后保存')
    } catch (err: any) {
      setFormError(err?.message || '解析失败，请稍后再试')
    } finally {
      setParsing(false)
    }
  }

  const handleSave = async () => {
    if (!customForm.title.trim() || !customForm.prompt.trim() || !customForm.scene.trim()) {
      setFormError('标题、场景和提示词不能为空')
      setFormSuccess(null)
      return
    }
    setSaving(true)
    setFormError(null)
    setFormSuccess(null)
    const keywords = customForm.keywords
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean)
    const payload: PromptSampleInput = {
      title: customForm.title.trim(),
      scene: customForm.scene.trim(),
      commandType: customForm.commandType.trim() || '自定义模块',
      nodeKind: (customForm.nodeKind as PromptSampleDto['nodeKind']) || 'composeVideo',
      prompt: customForm.prompt.trim(),
      description: customForm.description.trim() || undefined,
      inputHint: customForm.inputHint.trim() || undefined,
      outputNote: customForm.outputNote.trim() || undefined,
      keywords,
    }
    try {
      await createPromptSample(payload)
      setFormSuccess('已保存到支持共享配置')
      setFormError(null)
      loadCustomSamples()
    } catch (err: any) {
      setFormError(err?.message || '保存失败，请稍后再试')
      setFormSuccess(null)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeleteConfirmId(null)
    setDeletingId(id)
    try {
      await deletePromptSample(id)
      loadCustomSamples()
    } catch (err: any) {
      setCustomError(err?.message || '删除失败')
    } finally {
      setDeletingId(null)
    }
  }

  const kindBadge = effectiveKind ? (
    <Badge variant="secondary">{nodeKindLabel[effectiveKind]}</Badge>
  ) : null

  return (
    <>
    <Drawer open={opened} onOpenChange={(open) => { if (!open) (onClose)(); }} title="提示词支持共享配置"  className="top-0 right-0 left-auto h-dvh max-h-dvh w-full translate-x-0 translate-y-0 rounded-none sm:max-w-lg"><div className="flex flex-col gap-3"><form onSubmit={handleSubmit}>
          <div className="flex flex-wrap items-end gap-2"><TextInput label="搜索场景或关键字" placeholder="例如：水墨风、海报、文字修改" value={queryInput} onChange={(e) => setQueryInput(e.currentTarget.value)} leading={<IconSearch size={14} />} className="flex-1" /><Button variant="secondary">搜索
            </Button><Button variant="ghost" onClick={() => {
                setQueryInput('')
                setQuery('')
              }}>重置
            </Button></div>
        </form>{kindBadge}<UiTabs value={activeTab} onValueChange={(value) => setActiveTab((value as 'official' | 'custom') || 'official')}><UiTabsList><UiTabsTrigger value="official">公共案例
            </UiTabsTrigger><UiTabsTrigger value="custom">自定义案例
            </UiTabsTrigger></UiTabsList><UiTabsContent value="official" className="pt-3">{officialLoading && (
              <div className="flex flex-wrap items-center gap-3 justify-center py-4"><Loader size={20} className="animate-spin" aria-label="加载中" /><span className="text-sm text-muted-foreground">正在加载案例...
                </span></div>
            )}{!officialLoading && officialError && (
              <InlinePanel>
                <span className="text-sm">{officialError}</span>
              </InlinePanel>
            )}{!officialLoading && !officialError && (
              <ScrollArea style={{height: "70vh"}}><div className="flex flex-col gap-3">{officialSamples.length === 0 && (
                    <InlinePanel>
                      <span className="text-sm text-muted-foreground">暂无匹配的案例，可以尝试其他关键字。
                      </span>
                    </InlinePanel>
                  )}{officialSamples.map((sample) => (
                    <PromptSampleCard key={sample.id} sample={sample} onApplySample={onApplySample} />
                  ))}</div></ScrollArea>
            )}</UiTabsContent><UiTabsContent value="custom" className="pt-3"><ScrollArea style={{height: "70vh"}}><div className="flex flex-col gap-3"><PanelCard>
                  <div className="flex flex-col gap-2"><div className="flex flex-wrap gap-3 justify-between items-center"><span className="text-sm font-semibold">自定义案例
                      </span><span className="text-xs text-muted-foreground">存储在服务器，可跨设备复用
                      </span></div><Textarea label="原始提示词" placeholder="粘贴长提示词，AI 将自动提取字段" rows={4} value={rawPrompt} onChange={(e) => setRawPrompt(e.currentTarget.value)} /><div className="flex flex-wrap items-center gap-3 justify-end"><Button size="xs" variant="secondary" onClick={handleParse} loading={parsing}>{<IconWand size={14} />}AI 自动提取
                      </Button></div><Select label="节点类型" options={nodeKindOptions} value={customForm.nodeKind} onValueChange={(value) => handleCustomFieldChange('nodeKind', value || 'composeVideo')} /><div className="flex flex-wrap items-center gap-3 [&>*]:flex-1 [&>*]:min-w-0"><TextInput label="标题" placeholder="例如：山雨破庙开场" value={customForm.title} onChange={(e) => handleCustomFieldChange('title', e.currentTarget.value)} /><TextInput label="场景" placeholder="用于分类，如“视频真实感”" value={customForm.scene} onChange={(e) => handleCustomFieldChange('scene', e.currentTarget.value)} /></div><TextInput label="指令类型（可选）" placeholder="例如：微剧情、风格改写" value={customForm.commandType} onChange={(e) => handleCustomFieldChange('commandType', e.currentTarget.value)} /><Textarea label="提示词" rows={4} placeholder="完整英文/中文提示词" value={customForm.prompt} onChange={(e) => handleCustomFieldChange('prompt', e.currentTarget.value)} /><Textarea label="描述（可选）" rows={2} value={customForm.description} onChange={(e) => handleCustomFieldChange('description', e.currentTarget.value)} /><div className="flex flex-wrap items-center gap-3 [&>*]:flex-1 [&>*]:min-w-0"><TextInput label="输入建议（可选）" value={customForm.inputHint} onChange={(e) => handleCustomFieldChange('inputHint', e.currentTarget.value)} /><TextInput label="预期效果（可选）" value={customForm.outputNote} onChange={(e) => handleCustomFieldChange('outputNote', e.currentTarget.value)} /></div><TextInput label="关键词（逗号分隔，可选）" value={customForm.keywords} onChange={(e) => handleCustomFieldChange('keywords', e.currentTarget.value)} />{formError && (
                      <span className="text-xs">{formError}</span>
                    )}{formSuccess && (
                      <span className="text-xs">{formSuccess}</span>
                    )}<div className="flex flex-wrap items-center gap-3 justify-end"><Button size="xs" variant="ghost" onClick={resetForm}>重置表单
                      </Button><Button size="xs" onClick={handleSave} loading={saving}>保存案例
                      </Button></div></div>
                </PanelCard>{customLoading && (
                  <div className="flex flex-wrap items-center gap-3 justify-center py-4"><Loader size={20} className="animate-spin" aria-label="加载中" /><span className="text-sm text-muted-foreground">正在加载自定义案例...
                    </span></div>
                )}{!customLoading && customError && (
                  <InlinePanel>
                    <span className="text-sm">{customError}</span>
                  </InlinePanel>
                )}{!customLoading && !customError && customSamples.length === 0 && (
                  <InlinePanel>
                    <span className="text-sm text-muted-foreground">暂无自定义案例，填写上方表单即可创建。
                    </span>
                  </InlinePanel>
                )}{!customLoading && !customError && customSamples.map((sample) => (
                  <PromptSampleCard
                    key={sample.id}
                    sample={sample}
                    onApplySample={onApplySample}
                    onRequestDelete={setDeleteConfirmId}
                    deleting={deletingId === sample.id}
                  />
                ))}</div></ScrollArea></UiTabsContent></UiTabs></div></Drawer>
    <AlertDialog open={Boolean(deleteConfirmId)} onOpenChange={(open) => { if (!open) setDeleteConfirmId(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>删除自定义案例？</AlertDialogTitle>
          <AlertDialogDescription>删除后无法恢复。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => { if (deleteConfirmId) void handleDelete(deleteConfirmId) }}
          >
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  )
}
