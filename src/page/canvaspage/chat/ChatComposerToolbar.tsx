// 展示展开态输入区的模式、模型、参数与发送操作。
import type { MaterialCounts } from '@/lib/models/canvasModelAvailability';
import React from "react";
import type { ChatComposerMode } from "./chatRequestPayload";
import { ChatComposerModeMenu } from "./ChatComposerModeMenu";
import { ChatComposerModelMenu } from "./ChatComposerModelMenu";
import { ChatComposerParameters } from "./ChatComposerParameters";
import { ChatSendButton } from "./ChatSendButton";
import { useChatToolbarOverflow } from './useChatToolbarOverflow';
import './chatComposerToolbar.less';
import type { CanvasModel, CanvasModelParameterValue } from '@/api/canvasModels'

type ChatComposerToolbarProps = {
  parametersSide?: 'top' | 'bottom';
  sendIcon?: React.ReactNode;
  extraActions?: React.ReactNode;
  afterModeActions?: React.ReactNode;
  uploadButton: React.ReactNode;
  mode: ChatComposerMode;
  onModeChange: (value: ChatComposerMode) => void;
  modeDisabled?: boolean;
  model: string;
  models: CanvasModel[];
  materialCounts: MaterialCounts;
  modelsLoading: boolean;
  onModelChange: (value: string) => void;
  capabilityKey: string;
  onCapabilityChange: (value: string) => void;
  parameterValues: Record<string, CanvasModelParameterValue>;
  onParameterChange: (key: string, value: CanvasModelParameterValue) => void;
  sending: boolean;
  stopping: boolean;
  canSend: boolean;
  sendDisabledReason?: string;
  sendLoading?: boolean;
  onSend: () => void;
  onStop: () => void;
};

// 组合首页和画布工具栏，左侧按钮统一间距；透传参数弹层方向与引用入口，保留原有顺序和收起规则。
export function ChatComposerToolbar({
  parametersSide,
  extraActions,
  afterModeActions,
  uploadButton,
  mode,
  onModeChange,
  modeDisabled = false,
  model,
  models,
  materialCounts,
  modelsLoading,
  onModelChange,
  capabilityKey,
  onCapabilityChange,
  parameterValues,
  onParameterChange,
  sending,
  stopping,
  canSend,
  sendDisabledReason,
  sendLoading = false,
  sendIcon,
  onSend,
  onStop,
}: ChatComposerToolbarProps) {
  const actionsRef = useChatToolbarOverflow();
  return (
    <div className="chat-composer-toolbar flex items-center justify-between gap-2 [&_button]:transition-colors">
      <div ref={actionsRef} className="flex min-w-0 flex-1 items-center gap-2">
        {uploadButton}
        <fieldset className="contents" disabled={modeDisabled}>
          <ChatComposerModeMenu materialCounts={materialCounts} value={mode} onValueChange={onModeChange} />
        </fieldset>
        {afterModeActions}
        {mode !== "agent" && (
          <fieldset data-composer-options className="contents" disabled={modeDisabled}>
            <ChatComposerModelMenu materialCounts={materialCounts} disabled={modeDisabled} models={models} value={model} onValueChange={onModelChange} loading={modelsLoading} />
            <ChatComposerParameters
              side={parametersSide}
              materialCounts={materialCounts}
              disabled={modeDisabled}
              model={models.find((item) => item.id === model)}
              capabilityKey={capabilityKey}
              onCapabilityChange={onCapabilityChange}
              parameterValues={parameterValues}
              onParameterChange={onParameterChange}
            />
          </fieldset>
        )}
        {extraActions}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <ChatSendButton
          sendIcon={sendIcon}
          sending={sending}
          stopping={stopping}
          canSend={canSend}
          sendDisabledReason={sendDisabledReason}
          sendLoading={sendLoading}
          onSend={onSend}
          onStop={onStop}
        />
      </div>
    </div>
  );
}
