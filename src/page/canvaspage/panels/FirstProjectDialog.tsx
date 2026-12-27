// Studio 首次建项目表单，草稿与提交状态由画布入口持有。
import { DialogPanel as Modal } from "@/components/ui/dialog-panel";
import { InputField as TextInput } from "@/components/form-fields";
import { Button } from "@/components/AppButton";
import { useNavigate } from 'react-router'

type Props = {
  open: boolean
  name: string
  error: string
  creating: boolean
  onNameChange: (name: string) => void
  onCreate: () => Promise<void>
}

// 首建弹窗沿用通用背景和遮罩，自动聚焦项目名，仅允许通过创建项目或返回项目列表离开。
export default function FirstProjectDialog({ open, name, error, creating, onNameChange, onCreate }: Props) {
  const navigate = useNavigate()
  return (
    <Modal
      open={open}
      onOpenChange={() => undefined}
      showCloseButton={false}
      title="创建第一个画布项目"
      className="max-w-[min(400px,calc(100%-2rem))] gap-2 rounded-[10px] p-[22px] shadow-xl ring-0 sm:max-w-[400px]"
      headerClassName="[&_[data-slot=dialog-title]]:font-semibold [&_[data-slot=dialog-title]]:leading-6"
      dismissible={false}
    >
      <div className="flex flex-col gap-[18px] [--primary:var(--color-violet-600)] [--ring:var(--primary)] [--secondary:var(--color-violet-50)]">
        <TextInput
          aria-label="项目名"
          className="h-10 rounded-md px-2.5 focus-visible:border-primary focus-visible:ring-0"
          value={name}
          onChange={(event) => onNameChange(event.currentTarget.value)}
          disabled={creating}
          autoFocus
        />
        {error ? (
          <span className="text-sm text-destructive" role="alert">
            {error}
          </span>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            className="h-9 min-w-14 rounded-md text-xs font-semibold"
            disabled={creating}
            onClick={() => navigate('/projects', { replace: true })}
          >
            去项目入口
          </Button>
          <Button
            className="h-9 min-w-14 rounded-md bg-violet-500 text-xs font-semibold hover:bg-violet-600"
            loading={creating}
            disabled={creating || !name.trim()}
            onClick={() => void onCreate()}
          >
            创建项目
          </Button>
        </div>
      </div>
    </Modal>
  )
}
