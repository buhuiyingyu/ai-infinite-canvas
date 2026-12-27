// 根据接口目录渲染会话区和节点共用的参数与素材限制控件。
import { countMediaKinds, getModelSelectionReason, type MaterialCounts } from '@/lib/models/canvasModelAvailability'
import { Button } from "@/components/AppButton";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { IconAdjustmentsHorizontal, IconArrowsMaximize, IconChevronDown, IconVolume2, IconVolumeOff } from "@tabler/icons-react";
import type { CanvasModel, CanvasModelCapability, CanvasModelParameter, CanvasModelParameterValue } from '@/api/canvasModels'
import { canvasParameterOptionValue, equalCanvasParameterValue, getCanvasModelCapabilities, getCanvasModelSettings, isHiddenCanvasParameterValue } from '@/lib/models/canvasModelCatalog'
import './chatComposerToolbar.less';

type ChatComposerParametersProps = {
  side?: 'top' | 'bottom';
  model: CanvasModel | undefined;
  capabilityKey: string;
  parameterValues: Record<string, CanvasModelParameterValue>;
  onCapabilityChange?: (value: string) => void;
  onParameterChange: (key: string, value: CanvasModelParameterValue) => void;
  separateCapability?: boolean;
  display?: 'chat' | 'node';
  disabled?: boolean;
  materialCounts?: MaterialCounts;
};

const materialLabels: Record<string, string> = {
  image: "图片",
  video: "视频",
  audio: "音频",
  total: "总计",
};
// 三个入口的模式和参数选项共用交互配色，比例按钮单独使用更小的字号。
const configurationChoiceClasses = "generation-parameter-choices gap-1.5 bg-transparent p-0 [&_button]:rounded-lg [&_button]:font-semibold";
// 模式、分辨率和音频等单行按钮统一高 32px，带图标的比例按钮保留独立高度。
const singleLineChoiceClasses = `${configurationChoiceClasses} [&_button]:h-8 [&_button]:min-w-0 [&_button]:text-xs`;
const parameterTitleClasses = "text-[11.5px] leading-4 font-semibold text-[#9AA3B2]";

// 在参数弹层底部用分割线隔开目录中的素材限制；没有限制时整段隐藏，节点模式菜单不展示逐项限制。
export function MaterialLimitHint({ materials }: { materials?: CanvasModelCapability['materials'] }) {
  const entries = Object.entries(materials ?? {});
  if (!entries.length) return null;
  return <p className="border-t border-border pt-3 text-[11px] leading-4 font-normal text-[#9AA3B2]">素材限制：{entries.map(([key, range]) => `${materialLabels[key] ?? key} ${range.min}～${range.max ?? '不限'}`).join("，")}</p>;
}

// 选项名称用于展示；时长由前端补秒单位，不改写参数原值。
function formatParameterName(parameter: CanvasModelParameter, name: string | number | boolean) {
  return parameter.key === 'duration_seconds' ? `${name}s` : String(name);
}

// 按选择原值匹配 name 生成摘要，时长补单位，adaptive 原样展示名称；保留原值供音频图标判断。
function formatSelectedParameter(parameter: CanvasModelParameter, value: CanvasModelParameterValue) {
  const option = parameter.options.find(option => equalCanvasParameterValue(option.value, value));
  if (!option) return null;
  const display = formatParameterName(parameter, option.name);
  return { key: parameter.key, value, display, description: `${parameter.name}${display}` };
}

// 用原始比例绘制线框、目录名称原样展示文字；adaptive 保留四角图标。
function renderAspectOption(value: string, name: string) {
  const [width, height] = value.split(":").map(Number);
  const shape = width && height
    ? { width: Math.min(16, 16 * width / height), height: Math.min(16, 16 * height / width) }
    : null;
  return (
    <span className="flex flex-col items-center gap-2 leading-none">
      {shape && (
        <span aria-hidden className="flex h-4 items-center justify-center">
          <span className="rounded-[2px] border border-current" style={shape} />
        </span>
      )}
      {value === "adaptive" && <IconArrowsMaximize aria-hidden className="size-4" />}
      <span>{name}</span>
    </span>
  );
}

// 选项及滑块共用参数标题，当前值展示目录 name，时长补 s；固定项只读，无匹配名称不补文案，自动时长仅隐藏展示。
function CatalogParameterControl({
  parameter,
  value,
  onChange,
  showAllOptions = false,
}: {
  parameter: CanvasModelParameter;
  value: CanvasModelParameterValue | undefined;
  onChange: (value: CanvasModelParameterValue) => void;
  showAllOptions?: boolean;
}) {
  const fixed = parameter.fixed !== undefined;
  // 固定值只展示目录中匹配的选项，不以 value 合成 name，也不改变固定值或选择状态。
  const options = (fixed ? parameter.options.filter(option => equalCanvasParameterValue(option.value, parameter.fixed)) : parameter.options)
    .filter(option => showAllOptions || !isHiddenCanvasParameterValue(parameter.key, option.value));
  const selectedValue = fixed ? parameter.fixed : value;
  // fixed 优先于运行态；仅停止渲染，不触发变更或清除提交值。
  if (parameter.key === 'duration_seconds' && isHiddenCanvasParameterValue(parameter.key, selectedValue)) return null;
  // 单选组内部只用索引定位；回调交还接口选项原值，避免数字、布尔与同文案字符串混用。
  const selectedIndex = options.findIndex(option => equalCanvasParameterValue(option.value, selectedValue));
  const label = parameter.name;
  if (!options.length) return null;
  if (parameter.key === "duration_seconds" && options.length > 1 && typeof value === 'number' && selectedIndex >= 0 && options.every(option => typeof option.value === 'number' && Number.isFinite(option.value))) {
    const numericOptions = options.map(option => option.value) as number[];
    return (
      <fieldset className="pt-2">
        <legend className={parameterTitleClasses}>{label}</legend>
        <div className="flex items-center gap-3">
          <Slider
            aria-label={label}
            thumbAriaLabel={label}
            min={Math.min(...numericOptions)}
            max={Math.max(...numericOptions)}
            step={1}
            value={[Number(value)]}
            className="min-w-0 flex-1 [--primary:#805afd] [--ring:var(--primary)]"
            onValueChange={(values) => {
              const next = typeof values === "number" ? values : values[0];
              onChange(numericOptions.reduce((closest, option) =>
                Math.abs(option - next) < Math.abs(closest - next) ? option : closest,
              numericOptions[0]));
            }}
          />
          <span className="max-w-28 shrink-0 break-words text-right text-xs font-medium">{formatParameterName(parameter, options[selectedIndex].name)}</span>
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className="pt-2">
      <legend className={parameterTitleClasses}>{label}</legend>
      <ChoiceGroup
        value={selectedIndex >= 0 ? String(selectedIndex) : undefined}
        onValueChange={(index) => onChange(options[Number(index)].value)}
        disabled={fixed || (options.length === 1 && selectedIndex === 0)}
        options={options.map((option, index) => ({
          value: String(index),
          label: parameter.key === "aspect_ratio" ? renderAspectOption(canvasParameterOptionValue(option.value), String(option.name))
            : formatParameterName(parameter, option.name),
        }))}
        className={parameter.key === "aspect_ratio"
          ? `grid w-full grid-cols-5 [&_button]:h-[54px] [&_button]:min-w-0 [&_button]:px-1 [&_button]:text-[11px] ${configurationChoiceClasses}`
          : `grid w-full ${parameter.key === "enable_audio" ? "grid-cols-2" : "grid-cols-4"} ${singleLineChoiceClasses}`}
      />
    </fieldset>
  );
}

// 按目录 name 展示参数选项与摘要，内嵌模式与普通参数等高。节点弹层外圆角与模型菜单一致，聊天入口沿用 Popover 默认圆角。
export function ChatComposerParameters({
  side = 'top',
  model,
  capabilityKey,
  parameterValues,
  onCapabilityChange,
  onParameterChange,
  separateCapability = false,
  display = 'chat',
  disabled = false,
  materialCounts = countMediaKinds([]),
}: ChatComposerParametersProps) {
  const modelCapabilities = getCanvasModelCapabilities(model);
  const capabilities = Object.entries(modelCapabilities).filter(([, item]) => display === 'node' || item.show_in_chat === true);
  const capability = capabilities.find(([key]) => key === capabilityKey)?.[1];
  const settings = display === 'chat' && Object.keys(modelCapabilities).length > 0 && !capability
    ? undefined : getCanvasModelSettings(model, capabilityKey);
  const selectedParameters = settings?.params?.flatMap((parameter) => {
    const value = parameter.fixed !== undefined ? parameter.fixed : parameterValues[parameter.key];
    if ((display === 'chat' || parameter.key === 'duration_seconds') && isHiddenCanvasParameterValue(parameter.key, value)) return [];
    const selected = value !== undefined ? formatSelectedParameter(parameter, value) : null;
    return selected ? [selected] : [];
  }) ?? [];
  const summary = [separateCapability ? null : capability?.name, ...selectedParameters.map((parameter) => parameter.description)].filter(Boolean).join("，");
  // 所有模式都不向 Chat 开放时，没有可展示的配置入口。
  if (display === 'chat' && Object.keys(modelCapabilities).length > 0 && capabilities.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            className={display === 'node' ? 'h-7 min-w-0 max-w-60 px-2.5' : 'h-7 px-2.5'}
            data-toolbar-collapse={display === 'chat' ? 'parameters' : undefined}
            aria-label={`生成参数，${summary || "未选择"}`}
            title={`生成参数：${summary || "未选择"}`}
          >
            <IconAdjustmentsHorizontal aria-hidden size={16} />
            <span className="inline-flex min-w-0 items-center gap-1">
              {!separateCapability && (capability || selectedParameters.length === 0) && <span>{capability?.name ?? "生成参数"}</span>}
              {separateCapability && selectedParameters.length === 0 && <span>生成参数</span>}
              {selectedParameters.map((parameter, index) => (
                <span key={parameter.key} className="inline-flex items-center gap-1">
                  {/* 无前置模式名称时，首个参数直接显示；后续参数仍用分隔点。 */}
                  {(index > 0 || (!separateCapability && capability)) && <span aria-hidden>·</span>}
                  {/* 音频是参数值，继承摘要文字色，覆盖节点操作区对装饰图标的统一浅色。 */}
                  {parameter.key === 'enable_audio' && typeof parameter.value === 'boolean'
                    ? parameter.value ? <IconVolume2 aria-hidden size={14} style={{ color: 'inherit' }} /> : <IconVolumeOff aria-hidden size={14} style={{ color: 'inherit' }} />
                    : parameter.display}
                </span>
              ))}
              <IconChevronDown aria-hidden size={14} />
            </span>
          </Button>
        }
      />
      <PopoverContent
        side={side}
        align="start"
        className={`w-[min(22rem,calc(100vw-1.5rem))] max-h-[min(34rem,calc(100vh-1rem))] gap-3 overflow-y-auto p-3 ${display === 'chat' ? 'chat-composer-toolbar-popup' : 'canvas-controls-popup rounded-2xl'}`}
      >
        <PopoverTitle className="sr-only">生成参数</PopoverTitle>
        {!separateCapability && capabilities.length > 0 && <fieldset className="space-y-2">
          <legend className="sr-only">能力模式</legend>
          <ChoiceGroup
            value={capabilityKey}
            disabled={disabled}
            onValueChange={key => { if (!getModelSelectionReason(model, key, materialCounts, display)) onCapabilityChange?.(key); }}
            options={capabilities.map(([key, item]) => ({ value: key, label: item.name, disabled: Boolean(getModelSelectionReason(model, key, materialCounts, display)) }))}
            className={`grid w-full grid-cols-3 [&_button]:px-1 ${singleLineChoiceClasses}`}
          />
        </fieldset>}
        {settings?.params?.map((parameter) => (
          <CatalogParameterControl
            key={parameter.key}
            parameter={parameter}
            value={parameterValues[parameter.key]}
            onChange={(value) => onParameterChange(parameter.key, value)}
            showAllOptions={display === 'node'}
          />
        ))}
        {settings?.params?.length === 0 && <p className="text-xs text-muted-foreground">当前模型没有可配置参数</p>}
        {!settings && <p className="text-xs text-muted-foreground">暂无可配置参数</p>}
        <MaterialLimitHint materials={settings?.materials} />
      </PopoverContent>
    </Popover>
  );
}
