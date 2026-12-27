// 统一聊天输入区的发送、停止及请求处理中按钮展示。
import { Button } from '@/components/ui/button';
import type { ReactNode } from 'react';
import { IconLoader2, IconPlayerStopFilled, IconSend2 } from '@tabler/icons-react';
import { cn } from 'cn';
import { ChatTooltip } from './ChatSkillToken';

type ChatSendButtonProps = {
  sendIcon?: ReactNode;
  sending: boolean;
  stopping: boolean;
  canSend: boolean;
  sendDisabledReason?: string;
  sendLoading?: boolean;
  onSend: () => void;
  onStop: () => void;
};

// 两种输入模式共享发送和停止。一次连续点击只能执行第一击对应的动作。
export function ChatSendButton({
  sending,
  stopping,
  canSend,
  sendDisabledReason,
  sendLoading = false,
  sendIcon,
  onSend,
  onStop,
}: ChatSendButtonProps) {
  const busy = sendLoading || (sending && stopping);
  const label = sending ? (stopping ? '正在停止' : '停止生成') : sendLoading ? '正在发送' : '发送';

  return (
    <ChatTooltip content={sending ? label : sendDisabledReason || label}>
      <Button
        variant="default"
        aria-label={label}
        onClick={event => {
          // 原位切换后第二击可能命中停止。键盘激活为 0，独立点击为 1，均立即响应。
          if (event.detail > 1) return;
          if (sending) onStop();
          else onSend();
        }}
        disabled={sendLoading || (sending ? stopping : !canSend)}
        aria-busy={busy || undefined}
        size="icon"
        className={cn(
          'tc-ai-chat__send grid place-items-center rounded-full p-0 leading-none',
          sending
            ? 'border-[#dfe3e9] bg-[#eef0f4] text-black hover:bg-[#e9edf3] disabled:hover:bg-[#eef0f4]'
            : 'bg-linear-to-br from-[#ff4f87] to-[#ff876e] text-white enabled:hover:brightness-95',
        )}
      >
        {/* 运行中保持停止图标可见；圆环仅表达请求处理中，并固定旋转中心避免偏移。 */}
        {busy ? (
          <IconLoader2 aria-hidden className="block size-4 origin-center animate-spin motion-reduce:animate-none [transform-box:border-box]">
            <circle cx="12" cy="12" r="9" opacity="0.25" />
          </IconLoader2>
        ) : sending ? (
          <IconPlayerStopFilled aria-hidden className="size-4" />
        ) : (
          sendIcon ?? <IconSend2 aria-hidden className="opacity-90" size={18} />
        )}
      </Button>
    </ChatTooltip>
  );
}
