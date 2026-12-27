// 展示画布选区的模板创建与更新弹窗，保留外部管理的表单状态和提交回调。
import React from 'react'
import { IconPhoto, IconUpload } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { ChoiceGroup as SegmentedControl } from '@/components/ChoiceGroup'
import { InputField as TextInput, TextareaField as Textarea } from '@/components/form-fields'
import { Card as UiCard } from '@/components/ui/card'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { ScrollArea } from '@/components/ui/scroll-area'
import { TabsTrigger as UiTabsTrigger, TabsList as UiTabsList, Tabs as UiTabs } from '@/components/ui/tabs'
import type { ProjectDto } from '@/api/types'

export type TemplateSaveMode = 'create' | 'update'
export type TemplateVisibility = 'public' | 'private'

type GroupTemplateModalProps = {
  coverUploading: boolean
  previewUrl: string | null
  coverUrl: string
  saveMode: TemplateSaveMode
  visibility: TemplateVisibility
  name: string
  description: string
  templateProjects: ProjectDto[]
  selectedTemplateProjectId: string
  onClose: () => void
  onSubmit: () => void
  onSaveModeChange: (value: TemplateSaveMode) => void
  onVisibilityChange: (value: TemplateVisibility) => void
  onNameChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onSelectedTemplateProjectIdChange: (value: string) => void
  onTriggerCoverUpload: () => void
}

// 展示模板封面，图片加载失败时改用可读的占位内容。
function TemplatePreview({ previewUrl }: { previewUrl: string | null }) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null)
  const visibleUrl = previewUrl && failedUrl !== previewUrl ? previewUrl : null

  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border bg-muted/40 sm:aspect-[4/3]">
      {visibleUrl ? (
        <img src={visibleUrl} alt="模板封面预览" className="size-full object-cover" onError={() => setFailedUrl(visibleUrl)} />
      ) : (
        <div className="flex flex-col items-center gap-2 px-3 text-center text-sm text-muted-foreground">
          <IconPhoto size={24} aria-hidden />
          <span>{previewUrl ? '封面加载失败' : '暂无封面预览'}</span>
        </div>
      )}
    </div>
  )
}

// 在画布按模板模式挂载时展示设置弹窗，并将编辑和提交交还给画布页面。
export function GroupTemplateModal({
  coverUploading,
  previewUrl,
  coverUrl,
  saveMode,
  visibility,
  name,
  description,
  templateProjects,
  selectedTemplateProjectId,
  onClose,
  onSubmit,
  onSaveModeChange,
  onVisibilityChange,
  onNameChange,
  onDescriptionChange,
  onSelectedTemplateProjectIdChange,
  onTriggerCoverUpload,
}: GroupTemplateModalProps) {
  const resolvedPreviewUrl = coverUrl.trim() || previewUrl

  return (
    <Modal
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      title={saveMode === 'create' ? '创建模板' : '更新模板'}
      description="配置模板名称、可见范围与封面。"
      className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
      headerClassName="border-b px-5 py-4 sm:px-6"
      bodyClassName="flex min-h-0 flex-1 flex-col"
    >
      {/* 共用 Tabs 根节点不会自动纵向排列内容，明确堆叠标签与表单以避免窄屏挤压。 */}
      <UiTabs value={saveMode} onValueChange={(value) => {
        if (value === 'create' || value === 'update') onSaveModeChange(value)
      }} className="min-h-0 flex-1 flex-col gap-0">
        <div className="px-5 pt-4 sm:px-6">
          <UiTabsList className="w-full sm:w-auto">
            <UiTabsTrigger value="create">创建新模板</UiTabsTrigger>
            <UiTabsTrigger value="update">更新历史模板</UiTabsTrigger>
          </UiTabsList>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {saveMode === 'update' && (
            <UiCard size="sm" className="mb-5 gap-3 bg-muted/40 px-3">
              <p className="font-medium">选择历史模板</p>
              {templateProjects.length === 0 ? (
                <p className="text-sm text-muted-foreground">当前没有可更新的模板项目</p>
              ) : (
                <ScrollArea className="h-28">
                  <div className="grid gap-2 pr-3 sm:grid-cols-2">
                    {templateProjects.map((project) => {
                      const active = project.id === selectedTemplateProjectId
                      return (
                        <Button key={project.id} type="button" variant={active ? 'secondary' : 'outline'} aria-pressed={active}
                          className="min-w-0 justify-start" onClick={() => onSelectedTemplateProjectIdChange(project.id)}>
                          <span className="truncate">{project.name}</span>
                        </Button>
                      )
                    })}
                  </div>
                </ScrollArea>
              )}
            </UiCard>
          )}
          <div className="grid items-start gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
            <div className="grid min-w-0 gap-3">
              <p className="text-sm font-medium">模板封面</p>
              <TemplatePreview previewUrl={resolvedPreviewUrl} />
              <Button type="button" variant="outline" loading={coverUploading} onClick={onTriggerCoverUpload} className="w-full">
                <IconUpload size={16} aria-hidden />{resolvedPreviewUrl ? '更换封面' : '上传封面'}
              </Button>
              <p className="text-xs text-muted-foreground">可选，建议上传便于识别的封面。</p>
            </div>
            <div className="grid min-w-0 content-start gap-5">
              <TextInput label="名称" value={name} onChange={(event) => onNameChange(event.currentTarget.value)}
                placeholder="请输入模板名称" maxLength={200} className="h-10" />
              <fieldset className="grid gap-2">
                <legend className="text-sm font-medium">可见范围</legend>
                <SegmentedControl value={visibility} onValueChange={(value) => {
                  if (value === 'public' || value === 'private') onVisibilityChange(value)
                }} options={[
                  { label: '公共模板', value: 'public' },
                  { label: '私有模板', value: 'private' },
                ]} className="w-full sm:w-fit" />
              </fieldset>
              <Textarea label="备注" value={description} onChange={(event) => onDescriptionChange(event.currentTarget.value)}
                placeholder="请介绍模板的使用场景、操作步骤或独特价值" rows={4} maxLength={1000} className="min-h-28" />
            </div>
          </div>
        </div>
      </UiTabs>
      <div className="flex flex-col-reverse gap-2 border-t px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button type="button" variant="outline" onClick={onClose}>取消</Button>
        <Button type="button" onClick={onSubmit}>{saveMode === 'create' ? '创建模板' : '更新模板'}</Button>
      </div>
    </Modal>
  )
}
