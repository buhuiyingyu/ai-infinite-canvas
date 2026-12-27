// Skill 选择面板的图文卡片与独立使用入口，封面、简介、使用说明和产出标签一起滚动。
import type { SkillItem } from '@/api/skills'
import { Button } from '@/components/AppButton'
import { Badge } from '@/components/ui/badge'
import { SkillCover } from './SkillElements'

type Props = { skill: SkillItem | undefined; loading?: boolean; disabled?: boolean; onUse: (skill: SkillItem) => void }

// 切换 Skill 时通过 key 将图文预览复位到顶部，使用按钮始终保留在滚动区下方。
export function SkillPreview({ skill, loading = false, disabled = false, onUse }: Props) {
  const howToUse = skill?.library?.howToUse
  const outputs = skill?.projectDisplay?.outputs

  return <aside className="skill-preview flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden" aria-label="Skill 效果预览" aria-busy={loading && !skill}>
    <div className="skill-preview-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-[#f6f8fb] p-2">
      {loading && !skill && <div aria-hidden className="grid gap-3 motion-safe:animate-pulse"><span className="aspect-4/3 w-full rounded-lg bg-background max-[680px]:max-h-24" /><span className="h-4 w-1/2 rounded bg-background" /><span className="h-3 rounded bg-background" /></div>}
      {!loading && !skill && <p className="flex flex-1 items-center justify-center text-xs text-muted-foreground">暂无技能预览</p>}
      {skill && <div key={skill.id} className="skill-preview-details flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain [overflow-wrap:anywhere] [scrollbar-width:none]" role="region" aria-label="Skill 详情" tabIndex={0}>
        <SkillCover skill={skill} className="skill-picker-cover aspect-4/3 h-auto shrink-0 rounded-lg max-[680px]:max-h-24" />
        <div className="flex shrink-0 flex-col gap-2">
          <strong className="text-[13px] font-semibold text-[#30333b]">{skill.name}</strong>
          <p className="text-xs leading-5 text-[#606879]">{skill.description}</p>
          {howToUse && <p className="text-xs leading-5 whitespace-pre-wrap text-[#606879]">{howToUse}</p>}
          {!!outputs?.length && <div className="skill-preview-tags flex min-w-0 shrink-0 flex-wrap gap-1">
            {outputs.map((output, index) => <Badge key={`${index}-${output}`} variant="outline" className="h-auto max-w-full rounded-md border-0 bg-white px-1.5 py-0.5 text-[11px] font-normal whitespace-normal text-[#606879]">{output}</Badge>)}
          </div>}
        </div>
      </div>}
    </div>
    <footer className="flex h-8 shrink-0 justify-end pr-2">
      {skill &&
        <Button variant="ghost" size="sm" className="shrink-0 px-1 text-xs font-semibold text-[#7851ed] hover:bg-[#efe9ff] hover:text-[#7851ed]"
          disabled={disabled || skill.disabled} title={disabled ? '输入框不可编辑，仅可预览 Skill' : skill.disabled ? '当前模式不可用' : undefined}
          onClick={() => { if (!disabled && !skill.disabled) onUse(skill) }}>使用技能</Button>
      }
    </footer>
  </aside>
}
