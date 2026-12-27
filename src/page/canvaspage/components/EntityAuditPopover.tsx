// 为会话和节点参考卡共用 Entity 主图、衍生图的审核详情弹层。
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { FaceAuditIcon } from '@/page/components/FaceAuditIcon'
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import type { AuditMaterial } from '../chat/chatAuditMaterials'
import type { ChatAuditResult } from '../chat/chatAssetRegistration'

// 按各自的 GCS 地址读取主图和衍生图的审核状态，单图通过不能代表整个主体通过。
export function EntityAuditPopover({ name, views, byUrl, className }: {
  name: string
  views: AuditMaterial['auditViews']
  byUrl: Record<string, ChatAuditResult>
  className?: string
}) {
  return <Popover><PopoverTrigger className={className} aria-label={`查看主体审核：${name}`}
    onClick={event => event.stopPropagation()}>{name}</PopoverTrigger>
    <PopoverContent className="nodrag nopan nowheel w-64 text-xs" align="start" onClick={event => event.stopPropagation()}>
      <p className="mb-2 font-medium">{name} · 人脸审核</p>
      {views?.map((view, index) => {
        const result = readAssetRegistered(view) === true ? { status: 'SUCCESS' as const } : view.url ? byUrl[view.url] : undefined
        return <div key={index} className="flex items-center gap-2 py-1">
          <span>{view.type === 'main' ? '主图' : '衍生图'}</span>
          {result?.status === 'SUCCESS' ? <><FaceAuditIcon /><span>已通过</span></> : <span className={result?.status === 'FAILED' ? 'text-destructive' : ''}>
            {result?.status === 'PROCESSING' ? '审核中' : result?.status === 'FAILED' ? result.error : '未通过审核'}</span>}
        </div>
      })}
    </PopoverContent>
  </Popover>
}
