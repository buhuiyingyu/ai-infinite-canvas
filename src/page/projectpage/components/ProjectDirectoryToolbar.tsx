// 项目目录工具栏，三个页签共用搜索框和视图切换按钮。
import { InputField as TextInput } from "@/components/form-fields";
import { Button as ViewButton } from "@/components/ui/button";
import {
  IconLayoutGrid,
  IconList,
  IconSearch,
} from "@tabler/icons-react";

type Props = {
  query: string
  searchLabel: string
  viewMode: 'grid' | 'list'
  onQueryChange: (value: string) => void
  onViewChange: (mode: 'grid' | 'list') => void
}

// 事件内读取输入值再交给父级更新当前页签，避免异步更新时 currentTarget 已清空。
export default function ProjectDirectoryToolbar({ query, searchLabel, viewMode, onQueryChange, onViewChange }: Props) {
  return (
    <div className="tc-pm__toolbar mb-5 flex min-h-10 items-center gap-3">
      <div className="min-w-0 flex-1">
        <TextInput
          value={query}
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          leading={<IconSearch size={14} />}
          placeholder="搜索项目名称"
          aria-label={searchLabel}
          className="w-full"
        />
      </div>
      {/* 搜索框与视图组垂直居中；具体尺寸仅在项目页样式中调整。 */}
      <div className="tc-pm__view-switch flex h-8 shrink-0 rounded-lg bg-muted p-0.5" role="group" aria-label="项目视图">
        <ViewButton variant="ghost" size="icon" aria-label="卡片视图" aria-pressed={viewMode === "grid"}
          className="size-7 aria-pressed:bg-background aria-pressed:shadow-sm"
          onClick={() => onViewChange("grid")}>
          <IconLayoutGrid size={16} aria-hidden />
        </ViewButton>
        <ViewButton variant="ghost" size="icon" aria-label="列表视图" aria-pressed={viewMode === "list"}
          className="size-7 aria-pressed:bg-background aria-pressed:shadow-sm"
          onClick={() => onViewChange("list")}>
          <IconList size={16} aria-hidden />
        </ViewButton>
      </div>
    </div>
  )
}
