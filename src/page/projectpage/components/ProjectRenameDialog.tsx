// 项目改名表单，列表页负责目标版本、提交和刷新后的状态。
import { Button } from "@/components/AppButton";
import { InputField as TextInput } from "@/components/form-fields";
import { DialogPanel as Modal } from "@/components/ui/dialog-panel";

type Props = {
  open: boolean
  draft: string
  busy: boolean
  onChange: (value: string) => void
  onClose: () => void
  onConfirm: () => Promise<void>
}

// 回车和确认按钮均交给同一提交回调，关闭时沿用项目页原有的草稿处理。
export default function ProjectRenameDialog({ open, draft, busy, onChange, onClose, onConfirm }: Props) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => { if (!next) onClose() }}
      title="重命名项目"
      className="max-w-[min(400px,calc(100%-2rem))] gap-2 rounded-[10px] p-[22px] shadow-xl ring-0 sm:max-w-[400px]"
      headerClassName="[&_[data-slot=dialog-title]]:font-semibold [&_[data-slot=dialog-title]]:leading-6"
      overlayClassName="bg-black/40"
      showCloseButton={false}
    >
      <div className="flex flex-col gap-[18px]">
        <TextInput
          aria-label="项目名称"
          className="h-10 rounded-lg px-2.5 focus-visible:border-primary focus-visible:ring-0"
          value={draft}
          onChange={(e) => onChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void onConfirm();
          }}
        />
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="secondary" className="h-9 min-w-14 rounded-lg text-xs font-semibold" onClick={onClose}>
            取消
          </Button>
          <Button
            className="h-9 min-w-14 rounded-lg text-xs font-semibold"
            onClick={() => void onConfirm()}
            loading={busy}
            disabled={!draft.trim() || busy}
          >
            确认
          </Button>
        </div>
      </div>
    </Modal>
  )
}
