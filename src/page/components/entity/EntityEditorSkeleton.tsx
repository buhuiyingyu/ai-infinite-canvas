// 为主体详情加载预留图片、资料和底部操作区，保持编辑弹窗的响应式布局。

// 骨架不包含可交互控件，读屏只播报一次加载状态，减少动态效果时保持静止。
export default function EntityEditorSkeleton() {
  return <div role="status" className="flex min-h-0 flex-1 flex-col">
    <span className="sr-only">正在加载主体…</span>
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col motion-safe:animate-pulse">
      <div className="min-h-0 flex-1 overflow-hidden p-4">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="grid content-start gap-2.5">
            {/* 与共用表单保持相同外框比例和间距，详情返回时不因占位层叠加而跳动。 */}
            <div className="relative aspect-[6/5] rounded-2xl bg-[linear-gradient(150deg,#f3f0ff,#fdeef4)]">
              <div className="absolute top-3 left-3.5 h-6 w-24 rounded-full bg-white/72" />
              <div className="absolute inset-x-4 bottom-4 h-8 rounded-[10px] bg-violet-200/70" />
            </div>
            <div className="relative aspect-video overflow-hidden rounded-[12px] border border-dashed border-[#dcdce4] bg-[#f7f8fa]">
              <div className="absolute inset-0 bg-violet-50/70" />
              <div className="absolute top-3 left-3 h-6 w-32 rounded-full bg-white/72" />
              <div className="absolute inset-x-3 bottom-3 grid grid-cols-2 gap-2">
                <div className="h-8 rounded-[9px] bg-violet-100" />
                <div className="h-8 rounded-[9px] bg-violet-200/70" />
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <div className="grid gap-2">
              <div className="h-5 w-16 rounded bg-muted" />
              <div className="h-8 rounded-lg bg-muted" />
            </div>
            <div className="grid gap-2">
              <div className="h-5 w-16 rounded bg-muted" />
              <div className="h-9 rounded-lg bg-muted" />
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-5 w-10 rounded bg-muted" />
              <div className="min-h-48 flex-1 rounded-lg bg-muted" />
            </div>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
        <div className="h-8 w-14 rounded-lg bg-muted" />
        <div className="h-8 w-20 rounded-lg bg-violet-100" />
      </div>
    </div>
  </div>
}
