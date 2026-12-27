// 聊天输入区的模式菜单，展示图片、视频和 Agent 的选择说明。
import { countMediaKinds, findAvailableModelSelection, type MaterialCounts } from '@/lib/models/canvasModelAvailability';
import { Button } from "@/components/AppButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconChevronDown, IconPhoto, IconSparkles, IconVideo } from "@tabler/icons-react";
import { useCanvasModelCatalogStore } from "@/stores/canvasModelCatalogStore";
import type { ChatComposerMode } from "./chatRequestPayload";
import "./chatComposerModeMenu.less";

const modeOptions = [
  { value: "image", label: "图片", description: "只用图片模型，生成单图 / 组图", Icon: IconPhoto },
  { value: "video", label: "视频", description: "只用视频模型，一句话或参考图出片", Icon: IconVideo },
  { value: "agent", label: "Agent", description: "拆解需求、规划分镜，自动跑完整条流程", Icon: IconSparkles },
] as const;

// 首页和 AI 对话共用模式菜单外观；媒体类型须有适用组合，Agent 不参与媒体模型限制。
export function ChatComposerModeMenu({
  value,
  onValueChange,
  materialCounts = countMediaKinds([]),
}: {
  value: ChatComposerMode;
  materialCounts?: MaterialCounts;
  onValueChange: (value: ChatComposerMode) => void;
}) {
  const mediaModesReady = useCanvasModelCatalogStore((state) => state.status === "ready");
  const response = useCanvasModelCatalogStore(state => state.response);
  // 跨生成类型只控制可选状态，不替用户自动改变图片／视频／Agent 意图。
  const canSelect = (mode: ChatComposerMode) => mode === 'agent' || (mediaModesReady && Boolean(findAvailableModelSelection(
    response?.data.models.filter(model => model.node_type === mode) ?? [], { modelId: '', capabilityKey: '' }, materialCounts, 'chat')));
  const selectedOption = modeOptions.find((option) => option.value === value)!;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="sm" className="tc-ai-chat__mode" aria-label={`切换对话模式，当前${selectedOption.label}`} title={`切换对话模式：${selectedOption.label}`}>
            <selectedOption.Icon aria-hidden size={16} />
            <span className="tc-ai-chat__mode-label">{selectedOption.label}</span>
            <IconChevronDown aria-hidden size={14} className="tc-ai-chat__mode-label" />
          </Button>
        }
      />
      <DropdownMenuContent className="chat-composer-mode-menu">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) => {
            if (nextValue === "image" || nextValue === "video" || nextValue === "agent") {
              if (canSelect(nextValue)) onValueChange(nextValue);
            }
          }}
        >
          {modeOptions.map(({ value: optionValue, label, description, Icon }) => (
            <DropdownMenuRadioItem
              key={optionValue}
              value={optionValue}
              disabled={!canSelect(optionValue)}
              closeOnClick
              className="chat-composer-mode-menu__item"
              data-mode={optionValue}
            >
              <span className="chat-composer-mode-menu__icon"><Icon aria-hidden size={16} /></span>
              <span className="chat-composer-mode-menu__text">
                <span className="chat-composer-mode-menu__title">{label}</span>
                <span className="chat-composer-mode-menu__description">{description}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
