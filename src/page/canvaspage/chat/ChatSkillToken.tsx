// 展示聊天能力标记，并为聊天控件提供提示包装。
import React from "react";
import { Button as UiButton } from "@/components/AppButton";
import { Hint as Tooltip } from "@/components/ui/hint";
import { IconX } from "@tabler/icons-react";
import { cn } from "cn";
import type { SelectedSkill } from "@/page/components/skills/skillSelection";
import { SkillIcon } from '@/page/components/skills/SkillIcon';

type ChatTooltipProps = React.ComponentPropsWithRef<typeof Tooltip>;

// 为聊天控件透传 ref 并统一提示组件样式。
export function ChatTooltip({ className, ref, ...props }: ChatTooltipProps) {
  return (
    <Tooltip
      ref={ref}
      {...props}
      className={cn(["", className].filter(Boolean).join(" "))}
    />
  );
}

type ChatSkillTokenProps = {
  skill: SelectedSkill;
  onClear?: () => void;
  disabled?: boolean;
  inline?: boolean;
  className?: string;
};

// 输入框与历史共用完整名称的浅紫 Skill 胶囊，空间不足时换行；仅可编辑入口提供删除，锁定时隐藏。
export function ChatSkillToken({ skill, onClear, disabled, inline = false, className }: ChatSkillTokenProps) {
  if (!skill.name) return null;
  const Wrapper = inline ? "span" : "div";
  return (
    <Wrapper className={cn("items-center min-w-0 max-w-full text-foreground", inline ? "inline-flex align-middle" : "flex", className)}>
      <Wrapper
        className={cn("group/skill inline-flex min-w-0 cursor-default items-center",
          "mr-1.5 min-h-[21px] max-w-[calc(100%_-_6px)] -translate-y-px gap-1 rounded-full border-0 bg-[#f1eeff] py-[2.5px] pl-[7px] pr-[5px] text-xs font-medium leading-4 text-[#6549b5] hover:bg-[#e7e1ff]",
          disabled && "cursor-not-allowed opacity-70")}
      >
        <span aria-hidden="true" className="flex h-4 w-3.5 shrink-0 items-center justify-center [&>svg]:size-[13px]"><SkillIcon /></span>
        <span className="min-w-0 whitespace-normal wrap-anywhere">
          {skill.name}
        </span>
        {/* 与参考胶囊一致常显移除图标；沿用原删除回调及输入锁。 */}
        {onClear && !disabled && <UiButton
          variant="ghost"
          size="icon-xs"
          type="button"
          className="size-3.5 shrink-0 rounded-full border-0 bg-transparent p-0 text-inherit opacity-65 hover:bg-black/[0.06] hover:text-inherit hover:opacity-100"
          disabled={disabled}
          onClick={onClear}
          aria-label={`移除 ${skill.name}`}
        >
          <IconX aria-hidden="true" className="size-2.5" />
        </UiButton>}
      </Wrapper>
    </Wrapper>
  );
}
