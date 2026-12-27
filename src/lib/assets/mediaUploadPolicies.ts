// 定义各上传入口的媒体规则：共用格式与单文件大小上限，数量限制由场景声明。
import type { MediaFileRule, MediaUploadPolicy } from './mediaValidation'

// 界面中的 M 按 1024 × 1024 字节计算，所有入口及导出上传复用同一限额。
export const MEDIA_UPLOAD_MAX_SIZE_BYTES = {
  image: 30 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  audio: 30 * 1024 * 1024,
} as const

const imageFormats: MediaFileRule['formats'] = [
  { extensions: ['jpg', 'jpeg'], mimeTypes: ['image/jpeg'] },
  { extensions: ['png'], mimeTypes: ['image/png'] },
  { extensions: ['webp'], mimeTypes: ['image/webp'] }
]
const videoFormats: MediaFileRule['formats'] = [
  { extensions: ['mp4'], mimeTypes: ['video/mp4'] }
]
const audioFormats: MediaFileRule['formats'] = [
  { extensions: ['mp3'], mimeTypes: ['audio/mpeg', 'audio/mp3'] },
  { extensions: ['wav'], mimeTypes: ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'] }
]

const imageRule: MediaFileRule = { formats: imageFormats, maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.image }
const videoRule: MediaFileRule = { formats: videoFormats, maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.video }
const audioRule: MediaFileRule = { formats: audioFormats, maxSizeBytes: MEDIA_UPLOAD_MAX_SIZE_BYTES.audio }

export const IMAGE_UPLOAD_POLICY: MediaUploadPolicy = { mode: 'single', rules: { image: imageRule } }
export const CANVAS_IMAGE_UPLOAD_POLICY: MediaUploadPolicy = {
  mode: 'multiple', rules: { image: imageRule },
}
export const CANVAS_MEDIA_UPLOAD_POLICY: MediaUploadPolicy = {
  mode: 'multiple', rules: { ...CANVAS_IMAGE_UPLOAD_POLICY.rules, audio: audioRule, video: videoRule },
}
export const CHAT_MEDIA_UPLOAD_POLICY: MediaUploadPolicy = {
  mode: 'multiple', rules: { image: imageRule, audio: audioRule, video: videoRule },
}
export const ENTITY_IMAGE_UPLOAD_POLICY: MediaUploadPolicy = {
  mode: 'single', rules: { image: { ...imageRule, formats: imageFormats.filter(format => ['jpg', 'png', 'webp', 'gif'].includes(format.extensions[0])) } },
}
export const ENTITY_REFERENCE_UPLOAD_POLICY: MediaUploadPolicy = { ...ENTITY_IMAGE_UPLOAD_POLICY, mode: 'multiple', maxCount: 10 }
export const VIDEO_CLIP_UPLOAD_POLICY: MediaUploadPolicy = { mode: 'single', rules: { video: videoRule } }
