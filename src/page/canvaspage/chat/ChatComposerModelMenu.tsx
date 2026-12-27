// 首页、AI 对话和画布节点共用模型目录单选菜单。
import { countMediaKinds, findAvailableModelSelection, type MaterialCounts } from '@/lib/models/canvasModelAvailability'
import { Button } from "@/components/AppButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { IconChevronDown, IconCube } from "@tabler/icons-react";
import type { CanvasModel } from '@/api/canvasModels'
import { ModelIcon } from './ModelIcon'
import './chatComposerToolbar.less';

// 展示模型图标、名称、标签、亮点和说明。标签与亮点使用不同字号，展开说明时保持相邻选项位置不变。
function ModelOptionContent({ model }: { model: CanvasModel }) {
  return (
    <>
      <span className="model-option__icon grid size-8 shrink-0 place-items-center rounded-[9px]">
        <ModelIcon key={model.icon} src={model.icon} className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1 overflow-hidden">
        <span className="model-option__line flex h-5 items-center gap-1.5">
          <span className="model-option__name truncate text-[13px] leading-5 font-semibold">{model.name}</span>
          {model.tag && (
            <span className="shrink-0 rounded-full bg-[#12B76A]/12 px-1.5 py-px text-[10px] leading-4 font-semibold text-[#0E9F5E]!">{model.tag}</span>
          )}
          {model.highlights && (
            <span className="ml-auto max-w-2/5 shrink-0 truncate rounded-full bg-[#F7F9FC] px-2 py-0.5 text-[11px] leading-4 font-medium text-[#9AA3B2]!">{model.highlights}</span>
          )}
        </span>
        <span className="model-option__description block truncate text-[11.5px] leading-4 font-normal text-[#9AA3B2]!">{model.description}</span>
      </span>
    </>
  );
}

// 首页、会话区和节点共用无底框的模型入口，仅节点在展开时着色，可用性按各入口的素材限制判断。
export function ChatComposerModelMenu({
  models,
  value,
  onValueChange,
  loading = false,
  error = null,
  display = 'chat',
  disabled = false,
  materialCounts = countMediaKinds([]),
}: {
  models: CanvasModel[];
  value: string;
  onValueChange: (value: string) => void;
  loading?: boolean;
  error?: string | null;
  display?: 'chat' | 'node';
  disabled?: boolean;
  materialCounts?: MaterialCounts;
}) {
  const selectedModel = models.find((model) => model.id === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            className={display === 'node' ? 'h-7 min-w-0 max-w-55 px-2.5' : 'h-7 px-2.5'}
            data-toolbar-collapse={display === 'chat' ? 'model' : undefined}
            aria-label={`选择模型，当前${selectedModel?.name ?? "未选择"}`}
            title={`选择模型：${selectedModel?.name ?? "未选择"}`}
          >
            {selectedModel
              ? <ModelIcon key={selectedModel.icon} src={selectedModel.icon} className="model-trigger__icon size-3.5 shrink-0" />
              : <IconCube aria-hidden size={14} />}
            <span className="inline-flex min-w-0 items-center gap-1">
              <span className="truncate">{selectedModel?.name ?? (loading ? '加载模型中' : '选择模型')}</span>
              <IconChevronDown aria-hidden size={14} />
            </span>
          </Button>
        }
      />
      <DropdownMenuContent className="chat-composer-toolbar-popup w-[min(340px,calc(100vw-1.5rem))] overflow-y-hidden rounded-2xl p-1.5">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={id => {
            if (!disabled && findAvailableModelSelection(models.filter(model => model.id === id), { modelId: id, capabilityKey: '' }, materialCounts, display)) onValueChange(id);
          }}
          className="max-h-[min(360px,calc(var(--available-height)_-_0.75rem))] space-y-0.5 overflow-y-auto overscroll-contain"
        >
          {models.map(model => (
            <DropdownMenuRadioItem
              key={model.id}
              value={model.id}
              disabled={disabled || !findAvailableModelSelection([model], { modelId: model.id, capabilityKey: '' }, materialCounts, display)}
              closeOnClick
              className="model-option h-[52px] gap-2.5 rounded-xl p-2 [&_[data-slot=dropdown-menu-radio-item-indicator]]:hidden"
            >
              <ModelOptionContent model={model} />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {loading && <DropdownMenuItem disabled>加载模型中…</DropdownMenuItem>}
        {error && <DropdownMenuItem disabled>{error}</DropdownMenuItem>}
        {!loading && !error && models.length === 0 && <DropdownMenuItem disabled>暂无可用模型</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
