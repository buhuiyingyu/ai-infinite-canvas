// 统一解析素材下载文件名，并提供素材与报表共用的浏览器下载操作。
type DownloadOptions = {
  url: string
  filename: string
  /**
   * 优先获取 Blob，避免跨域媒体下载打开新页面；获取失败时尝试直接链接。
   */
  preferBlob?: boolean
  /**
   * 直接链接的打开目标，默认新标签页，避免离开尚未保存的工作区。
   */
  fallbackTarget?: '_blank' | '_self'
}

export type MediaDownloadSource = {
  url: string
  name?: string | null
  fileFormat?: string | null
  // 仅创作档案启用，已有名称时只能从原链接取扩展名。
  useUrlExtension?: boolean
}

// 文件名必须同时有主体和扩展名，解码出的路径分隔符不能成为文件名的一部分。
function hasExtension(name: string): boolean {
  return /^[^/\\]+\.[a-z0-9]+$/i.test(name)
}

// 从原链接读取有效的完整文件名，供整名回退和档案补后缀共用。
function filenameFromUrl(url: string): string | null {
  try {
    // 先分离路径再解码一次，签名与片段不参与命名，原始下载地址保持不变。
    const { pathname } = new URL(url, globalThis.location?.href)
    const filename = decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1)).trim()
    return hasExtension(filename) ? filename : null
  } catch {
    // 无效 URL 或损坏的百分号编码不能作为下载名称。
    return null
  }
}

// 保留完整文件名；档案有名称时仅取链接后缀，画布继续按结果格式补齐或回退到链接文件名。
export function resolveMediaFilename({ url, name, fileFormat, useUrlExtension = false }: MediaDownloadSource): string | null {
  const title = name?.trim() ?? ''
  if (hasExtension(title)) return title
  if (!title) return filenameFromUrl(url)

  const base = title.replace(/\.+$/, '')
  const extension = useUrlExtension
    ? filenameFromUrl(url)?.split('.').pop()
    : fileFormat?.trim().replace(/^\./, '')
  if (base && !/[/\\]/.test(base) && extension && /^[a-z0-9]+$/i.test(extension) && !/^(image|video|audio)$/i.test(extension)) {
    return `${base}.${extension}`
  }

  // 档案已有名称却无法补齐时阻止下载，不能用存储文件名覆盖用户的名称。
  return useUrlExtension ? null : filenameFromUrl(url)
}

function clickDownload(href: string, filename: string, target: '_blank' | '_self' = '_self') {
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  a.rel = 'noopener noreferrer'
  a.target = target
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// 使用调用方确定的文件名发起下载；返回值仅表示已触发浏览器操作，不保证文件落盘。
export async function downloadUrl({
  url,
  filename,
  preferBlob = true,
  fallbackTarget = '_blank',
}: DownloadOptions): Promise<'blob' | 'direct'> {
  if (!preferBlob) {
    clickDownload(url, filename, fallbackTarget)
    return 'direct'
  }

  try {
    const res = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit' })
    if (!res.ok) throw new Error(`下载失败: ${res.status}`)
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    try {
      clickDownload(objectUrl, filename, '_self')
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
    return 'blob'
  } catch {
    // 跨域链接可能被浏览器打开为页面；交由调用方提示核查下载列表，不误报保存成功。
    clickDownload(url, filename, fallbackTarget)
    return 'direct'
  }
}
