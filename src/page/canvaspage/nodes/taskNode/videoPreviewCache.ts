// 按 React Flow 实例管理视频节点的原生播放器，只保留最近预览的三个，不订阅画布数据。
const LIMIT = 3
const IDLE_MS = 60_000
const LOADING_GRACE_MS = 1_000

type Entry = {
  video: HTMLVideoElement
  surface: HTMLElement
  leave: () => void
  evict: () => void
  visible: boolean
  expiresAt: number
  timer?: number
}

// 已经播放过的原片在跳回开头时 readyState 可能短暂下降，不能按首次加载未完成回收。
function awaitingFirstFrame(video: HTMLVideoElement) {
  return video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && video.played.length === 0
}

// Map 的插入顺序就是最近使用顺序。活动播放器也占用一个名额，但不受空闲计时影响。
class VideoPreviewCache {
  private entries = new Map<HTMLVideoElement, Entry>()
  private active?: Entry
  private observer?: IntersectionObserver

  // 画布移出视口时暂停播放，保留可复用的缓冲，容量不足时优先淘汰屏外节点。
  private observe(entry: Entry) {
    if (typeof IntersectionObserver === 'undefined') return
    this.observer ??= new IntersectionObserver(changes => {
      for (const change of changes) {
        for (const item of this.entries.values()) {
          if (item.surface !== change.target) continue
          item.visible = change.isIntersecting
          if (!item.visible && this.active === item) this.park(item.video)
        }
      }
    })
    // 观察始终可见的封面容器，避免隐藏 video 本身导致所有空闲项都被标记为屏外。
    this.observer.observe(entry.surface)
  }

  // 页面隐藏时停止出声，恢复时补清理后台被浏览器推迟的超时任务。
  private handleVisibility = () => {
    if (document.hidden && this.active) this.park(this.active.video)
    for (const item of this.entries.values()) {
      if (item !== this.active && item.expiresAt <= Date.now()) this.evict(item)
    }
  }

  // 命中时仅调整顺序，绝不重设 src 或执行 load，否则浏览器会丢掉已缓冲的片段。
  activate(video: HTMLVideoElement, src: string, leave: () => void, evict: () => void) {
    if (this.active && this.active.video !== video) this.park(this.active.video)
    let cached = this.entries.get(video)
    // 后台节流可能使超时任务晚于鼠标事件，过期实例不得继续使用原缓存。
    if (cached && cached !== this.active && cached.expiresAt <= Date.now()) {
      this.release(video)
      cached = undefined
    }
    // 切换预览后不让之前尚未拿到首帧的下载与新视频竞争带宽。
    // 暂时保留命中项，避免清理最后一个未就绪项时误拆整张画布的可见性监听。
    for (const item of this.entries.values()) {
      if (item === cached) continue
      if (awaitingFirstFrame(item.video) || item.expiresAt <= Date.now()) this.evict(item)
    }
    if (cached) {
      window.clearTimeout(cached.timer)
      this.entries.delete(video)
    } else if (this.entries.size >= LIMIT) {
      const oldest = [...this.entries.values()]
      this.evict(oldest.find(item => !item.visible) ?? oldest[0])
    }
    const entry = cached ?? { video, surface: video.parentElement!, leave, evict, visible: true, expiresAt: 0 }
    this.active = entry
    this.entries.set(video, entry)
    if (!cached) {
      document.addEventListener('visibilitychange', this.handleVisibility)
      this.observe(entry)
      video.src = src
    }
    video.muted = true
    // 开头已被浏览器回收时，等真正再次悬停才允许跳转产生网络请求。
    if (video.currentTime > 0 && video.seekable.length && video.seekable.start(0) === 0) video.currentTime = 0
  }

  // 移出立即暂停并静音。只有开头仍在缓冲区时才提前定位，空闲期间不主动下载原片。
  park(video: HTMLVideoElement) {
    const item = this.active
    if (!item || item.video !== video) return
    this.active = undefined
    video.muted = true
    video.pause()
    if (video.currentTime > 0 && video.buffered.length && video.buffered.start(0) === 0 &&
        video.seekable.length && video.seekable.start(0) === 0) video.currentTime = 0
    item.leave()
    item.expiresAt = Date.now() + IDLE_MS
    // 尚未拿到首帧时只短暂等待，期间已就绪则仍按原移出时间计算 60 秒。
    // 清理只作用于本轮停放的播放器，防止快速移回后误删正在播放的实例。
    const expire = () => {
      if (this.entries.get(video) !== item || this.active === item) return
      const remaining = item.expiresAt - Date.now()
      if (remaining > 0 && !awaitingFirstFrame(video)) item.timer = window.setTimeout(expire, remaining)
      else this.evict(item)
    }
    item.timer = window.setTimeout(expire, awaitingFirstFrame(video) ? LOADING_GRACE_MS : IDLE_MS)
  }

  // 超时或容量淘汰时先解除媒体资源，再通知所属节点卸载展示层。
  private evict(item: Entry) {
    this.release(item.video)
    item.evict()
  }

  // 节点删除、切换结果或离开画布时同步解绑，重复清理不会影响其他实例。
  release(video: HTMLVideoElement) {
    const item = this.entries.get(video)
    if (!item) return
    window.clearTimeout(item.timer)
    this.entries.delete(video)
    this.observer?.unobserve(item.surface)
    if (this.active === item) {
      this.active = undefined
      video.pause()
    }
    video.removeAttribute('src')
    video.load()
    if (!this.entries.size) {
      this.observer?.disconnect()
      this.observer = undefined
      document.removeEventListener('visibilitychange', this.handleVisibility)
    }
  }
}

const caches = new WeakMap<object, VideoPreviewCache>()

// useStoreApi 的 getState 引用在同一 React Flow 实例中稳定，不会随缩放和节点变动而变化。
export function getVideoPreviewCache(scope: object) {
  let cache = caches.get(scope)
  if (!cache) {
    cache = new VideoPreviewCache()
    caches.set(scope, cache)
  }
  return cache
}
