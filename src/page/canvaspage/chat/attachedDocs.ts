// 定义聊天文本附件并识别上传文件类型。
export type AttachedDocKind = 'text' | 'markdown'

export type AttachedDoc = {
  id: string
  name: string
  kind: AttachedDocKind
  sizeBytes: number
  contentText: string
}

const TEXT_EXTENSIONS = new Set(['txt', 'log', 'csv', 'tsv', 'json', 'yaml', 'yml'])
const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdown', 'mkd'])

export type ClassifiedFile =
  | { kind: 'image' | 'video' | 'audio'; file: File }
  | { kind: 'doc'; file: File; docKind: AttachedDocKind }
  | { kind: 'unsupported'; file: File }

// 按 MIME 识别媒体，文本扩展名保留现有支持范围。
export function classifyUploadedFile(file: File): ClassifiedFile {
  const mime = String(file.type || '').toLowerCase()
  const name = String(file.name || '')
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : ''

  if (mime.startsWith('image/')) return { kind: 'image', file }
  if (mime.startsWith('video/')) return { kind: 'video', file }
  if (mime.startsWith('audio/')) return { kind: 'audio', file }

  if (mime === 'text/markdown' || MARKDOWN_EXTENSIONS.has(ext)) {
    return { kind: 'doc', file, docKind: 'markdown' }
  }
  if (mime.startsWith('text/') || TEXT_EXTENSIONS.has(ext)) {
    return { kind: 'doc', file, docKind: 'text' }
  }

  return { kind: 'unsupported', file }
}
