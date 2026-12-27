// 处理无会话的主体详情、保存、删除、上传和图片 AI 数据。
import {
  createEntity as createEntityRequest,
  createEntityReferences as createEntityReferencesRequest,
  deleteEntity as deleteEntityRequest,
  getEntityDetail as getEntityDetailRequest,
  reasonEntityImage as reasonEntityImageRequest,
  updateEntity as updateEntityRequest,
  type EntityAssetRef, type EntityCollectState, type EntityCreateRequest, type EntityGeneratedMultiView,
  type EntityImageReasonResponse, type EntityItem, type EntityType, type EntityUpdateRequest,
} from '@/api/entity'
import type { UploadedMedia } from '@/lib/assets/mediaUploadService'

// 读取主体详情；缺少主体 ID 时保留原有错误状态。
export async function getEntityDetail(entityId: string, signal?: AbortSignal): Promise<EntityItem> {
  const { data } = await getEntityDetailRequest(entityId, signal)
  if (!data?.entity_id) throw new Error('主体详情响应无效')
  return data
}

// 创建主体后提取服务端生成的 ID。
export async function createEntity(input: EntityCreateRequest): Promise<string> {
  const { data } = await createEntityRequest(input)
  if (!data?.entity_id) throw new Error('主体创建响应缺少 ID')
  return data.entity_id
}

// 更新主体；成功时调用方只需要完成状态。
export async function updateEntity(input: EntityUpdateRequest): Promise<void> {
  await updateEntityRequest(input)
}

// 读取软删后的最终收藏态；缺失或不匹配时保留确认弹窗，避免误报删除成功。
export async function deleteEntity(entityId: string): Promise<EntityCollectState> {
  const { data } = await deleteEntityRequest(entityId)
  if (data?.entity_id !== entityId || typeof data.collected !== 'boolean') throw new Error('主体删除响应无效')
  if (data.collected) throw new Error('主体仍在库中，请重试')
  return data
}

// 将统一上传结果转换为主体保存协议，仅检查所需值存在，不重复校验响应地址或类型。
export function toEntityAssetRef(media: UploadedMedia): EntityAssetRef {
  if (!media.width || !media.height || !media.url) throw new Error('主体图片缺少尺寸或媒体地址')
  return {
    asset_id: media.assetId, url: media.storageUrl || media.url, width: media.width, height: media.height,
    http_url: media.url, thumbnail_url: null, thumbnail_http_url: media.thumbnailUrl,
  }
}

// 沿用图片反推接口，省略可选会话并按协议发送秒级操作时间。
export async function reasonEntityImage(view: EntityAssetRef): Promise<EntityImageReasonResponse> {
  const { data } = await reasonEntityImageRequest({
    main_view: { url: view.url, http_url: view.http_url }, meta: { client_ts: Math.floor(Date.now() / 1000) },
  })
  if (!data) throw new Error('图片反推响应无效')
  return data
}

// 沿用参考图生成接口，直接提交图片与分类，不申请或传入会话。
export async function createEntityReferences(mainView: EntityAssetRef, entityType: EntityType, references: EntityAssetRef[]): Promise<EntityGeneratedMultiView> {
  const { data } = await createEntityReferencesRequest({
    main_view: { url: mainView.url, http_url: mainView.http_url, logic_type: entityType },
    reference_view: references.map(({ url, http_url }) => ({ url, http_url })),
    meta: { client_ts: Math.floor(Date.now() / 1000) },
  })
  if (!data?.multi_view) throw new Error('参考图生成响应无效')
  return data.multi_view
}
