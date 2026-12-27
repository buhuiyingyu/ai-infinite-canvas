// 展示画布或用户资料加载状态，并用传入标题说明当前等待内容。
export default function CanvasLoading({ title = '正在进入画布…' }: { title?: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 font-sans" role="status" aria-live="polite" aria-atomic="true" aria-busy="true">
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="mb-6 flex size-16 items-center justify-center rounded-2xl border border-border/60 bg-card shadow-sm">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="size-10 rounded-lg object-contain" />
        </div>
        <div className="flex items-center gap-2.5 text-base font-medium text-foreground">
          <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-primary/20 border-t-primary motion-reduce:animate-none" />
          <h1>{title}</h1>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">即将就绪，请稍候</p>
      </div>
    </main>
  );
}
