// 待确认清单的选择统计和原卡动作区；随任务列表自然排在卡片底部。
import { IconCircleCheck } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'

type Props = {
  selectedCount: number
  total: number
  deletedCount?: number
  dirty: boolean
  locked: boolean
  submitting?: boolean
  cancelling?: boolean
  accepted?: boolean
  pendingAction?: 'submit' | 'cancel'
  onConfirm?: () => void
  onCancel?: () => void
}

// 展示清单准备、动作提交和受理状态，受理后随清单回到原消息并移除操作区。
export function GenerationChecklistFooter({ selectedCount, total, deletedCount = 0, dirty, locked, submitting, cancelling, accepted, pendingAction, onConfirm, onCancel }: Props) {
  // 清单可能先于本轮结束到达。只在有可用动作且会话仍锁定时一起加载，点击后仅对应按钮加载。
  const preparing = locked && !submitting && !cancelling && !accepted && Boolean(onConfirm || onCancel)
  return <footer>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2 text-xs leading-5 text-[#758095]">
      <span className="inline-flex items-center gap-1"><IconCircleCheck aria-hidden size={14} />已选 {selectedCount} / {total} 项{deletedCount > 0 && `，另有 ${deletedCount} 项已删除`}</span>
      {dirty ? <span>画布有未保存修改，确认时将核对所选任务和引用素材</span> : null}
      {selectedCount > 100 ? <span className="text-orange-600">每次最多确认 100 项</span> : null}
      {preparing ? <span role="status" className="ml-auto text-right">正在准备任务，请稍候…</span> : null}
      {accepted ? <span role="status">{pendingAction === 'cancel' ? '取消已受理，等待状态更新' : '确认已受理，等待任务更新'}</span> : null}
    </div>
    {!accepted ? <div className="flex justify-end gap-2 border-t border-[#e3e5ed] px-3.5 py-2.5">
      {onCancel ? <Button size="sm" variant="outline" disabled={locked} loading={preparing || cancelling} onClick={onCancel} className="bg-white text-xs text-[#596174]">取消</Button> : null}
      {onConfirm ? <Button size="sm" disabled={locked || selectedCount === 0 || selectedCount > 100} loading={preparing || submitting} onClick={onConfirm}
        className="bg-linear-to-r from-[#ff4f87] to-[#ff876e] text-xs font-semibold text-white">确认生成 {selectedCount} 项</Button> : null}
    </div> : null}
  </footer>
}
