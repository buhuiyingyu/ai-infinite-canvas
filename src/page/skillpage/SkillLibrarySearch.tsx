// Skill 库搜索框：提供搜索图标、聚焦外观和可通过键盘操作的清空入口。
import React from 'react'
import { IconSearch, IconX } from '@tabler/icons-react'
import { Input } from '@/components/ui/input'

// 展示受控搜索值；清空后将焦点交回输入框，查询和防抖仍由页面负责。
export function SkillLibrarySearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  return <div className="group/search relative w-[280px] max-w-full min-w-0 max-[600px]:w-full">
    <IconSearch size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
    <Input ref={inputRef} type="search" autoComplete="off" maxLength={100} value={value} onChange={event => onChange(event.target.value)}
      placeholder="搜索 Skill 或用途" aria-label="搜索 Skill"
      className="h-9 w-full rounded-[10px] border-transparent bg-[#f7f8fa] pl-[34px] pr-9 text-[13px] group-focus-within/search:border-[#b7a0ff] group-focus-within/search:bg-background focus-visible:border-[#b7a0ff] focus-visible:ring-0 md:text-[13px] [&::-webkit-search-cancel-button]:appearance-none" />
    {/* 仅有内容时提供清空；保留键盘焦点和触屏入口，避免依赖鼠标悬停才能操作。 */}
    {value && <button type="button" aria-label="清空搜索" className="pointer-events-none absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-[#547db5] opacity-0 group-hover/search:pointer-events-auto group-hover/search:opacity-100 group-focus-within/search:pointer-events-auto group-focus-within/search:opacity-100 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"
      onClick={() => { onChange(''); inputRef.current?.focus() }}>
      <IconX size={14} stroke={2.5} aria-hidden />
    </button>}
  </div>
}
