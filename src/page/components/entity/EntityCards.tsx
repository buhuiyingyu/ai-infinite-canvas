// 共用主体信息卡片和创建入口，两处均提供浏览与个人主体管理。
import { useEffect, useState } from "react";
import {
  IconAdjustmentsHorizontal,
  IconCheck,
  IconDots,
  IconEdit,
  IconPencil,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type { EntityPageItem, EntityType } from "@/api/entity";
import { Button } from "@/components/AppButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getEntityImageUrl } from "./entityMedia";

const TYPE_LABELS: Record<EntityType, string> = {
  character: "角色",
  prop: "产品与道具",
  scene: "场景",
};

type CreateCardProps = {
  type: EntityType;
  mode: "canvas" | "browse";
  onCreate: () => void;
};

// 画布创建入口拉伸至整卡等高，顶部入口使用浅灰默认色和浅紫悬停色；空间页尺寸及配色保持原样。
export function EntityCreateCard({ type, mode, onCreate }: CreateCardProps) {
  const coverAspect = type === "character" ? "aspect-[9/16]" : "aspect-video";
  return (
    <button
      type="button"
      aria-label={`添加${TYPE_LABELS[type]}主体`}
      onClick={onCreate}
      className={`entity-create group relative w-full overflow-hidden rounded-xl border border-dashed transition-colors hover:border-primary hover:bg-muted/80 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring in-[.canvas-entity-menu]:border-[#dcdce4] in-[.canvas-entity-menu]:bg-[#fafafb] in-[.canvas-entity-menu]:text-[#a8a8b4] in-[.canvas-entity-menu]:hover:border-[#b8adf5] in-[.canvas-entity-menu]:hover:bg-[#f7f6ff] in-[.canvas-entity-menu]:hover:text-[#6d5cf0] ${mode === "canvas" ? "self-stretch border-muted-foreground/20 bg-muted/30 text-muted-foreground" : "self-start border-muted-foreground/40 bg-muted text-foreground"} ${coverAspect}`}
    >
      <span
        className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center ${mode === "canvas" ? "gap-2 text-xs font-normal" : "gap-3 text-sm font-semibold"}`}
      >
        <span
          className={`flex items-center justify-center rounded-full bg-background transition-transform motion-reduce:transition-none group-hover:scale-105 in-[.canvas-entity-menu]:border-[#e7e7ee] in-[.canvas-entity-menu]:bg-white ${mode === "canvas" ? "size-7 border border-muted-foreground/20" : "size-12"}`}
        >
          <IconPlus aria-hidden className={mode === "canvas" ? "size-3.5" : undefined} />
        </span>
        <span>{mode === "browse" ? `添加${TYPE_LABELS[type]}` : "添加主体"}</span>
      </span>
    </button>
  );
}

type CardProps = {
  item: EntityPageItem;
  mode: "canvas" | "browse";
  menuBoundary?: HTMLElement;
  onEdit: () => void;
  onRename: () => void;
  onDelete: () => void;
  selected?: boolean;
  hideSelection?: boolean;
  onToggle?: () => void;
  onSend?: () => void;
  sendBusy?: boolean;
  sendDisabled?: boolean;
  sendLabel?: string;
};

// 名称带 @ 前缀，左上角圆形按钮切换选择，选中时整卡描边；隐藏选择入口时不响应整卡勾选或展示描边，保留发送与管理。
// 画布白底卡片悬停时整体上浮，顶部入口的选中描边使用参考紫色；管理菜单以列表为边界，空间页保留分离图文布局。
export function EntityCard({
  item,
  mode,
  menuBoundary,
  onEdit,
  onRename,
  onDelete,
  selected = false,
  hideSelection = false,
  onToggle,
  onSend,
  sendBusy = false,
  sendDisabled = false,
  sendLabel = "发送到画布",
}: CardProps) {
  return (
    <article onClick={hideSelection ? undefined : onToggle}
      className={`entity-card group relative min-w-0 rounded-xl text-foreground ${mode === "canvas" ? "bg-white shadow-sm transition-[translate,box-shadow] duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-md motion-reduce:transition-none" : ""} ${hideSelection ? "" : "cursor-pointer"} ${selected && !hideSelection ? "outline outline-1 outline-primary in-[.canvas-entity-menu]:outline-[#6d5cf0]/50" : ""}`}>
      <div
        className={`entity-cover @container relative overflow-hidden ${mode === "canvas" ? "rounded-t-xl" : "rounded-xl"} bg-muted ${item.entity_type === "character" ? "aspect-[9/16]" : "aspect-video"}`}
      >
        <img
          src={getEntityImageUrl(item.main_view)}
          alt=""
          loading="lazy"
          className="size-full object-contain"
        />
        <EntityCardActions item={item} mode={mode} menuBoundary={menuBoundary} onEdit={onEdit} onRename={onRename} onDelete={onDelete}
          onSend={onSend} sendBusy={sendBusy} sendDisabled={sendDisabled} sendLabel={sendLabel} />
      </div>
      <span
        className={mode === "canvas" ? "grid overflow-hidden rounded-b-xl px-2 py-2" : "mt-2 grid gap-1 overflow-hidden"}
      >
        <strong
          className={`entity-name truncate font-semibold text-foreground ${mode === "canvas" ? "text-xs leading-4" : "text-sm leading-5"}`}
          title={item.name}
        >
          <span className="font-normal text-muted-foreground">@</span>{item.name}
        </strong>
        <span
          className={`truncate leading-4 text-muted-foreground ${mode === "canvas" ? "text-[11px]" : "text-xs"}`}
          title={item.description || "暂无描述"}
        >
          {item.description || "暂无描述"}
        </span>
      </span>
      <Button hidden={hideSelection} type="button" variant="ghost" size="icon-xs"
        aria-label={selected ? `取消选择${item.name}` : `选择${item.name}`} aria-pressed={selected}
        onClick={(event) => { event.stopPropagation(); onToggle?.() }}
        className={`absolute left-2 top-2 z-10 h-6 w-6 rounded-full bg-white text-primary shadow-sm hover:bg-white hover:text-primary aria-pressed:bg-white aria-pressed:text-primary transition-opacity ${selected ? "border-transparent opacity-100" : "border-primary/40 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100 group-has-[[data-entity-card-actions]:hover]:not-focus-visible:opacity-0!"}`}>
        {selected && <IconCheck size={14} className="size-3.5" aria-hidden />}
      </Button>
    </article>
  );
}

// 空间页底部显示发送与管理，画布右上角仅显示个人管理；公共主体无操作时不渲染操作区，避免阻挡整卡选择。
// 画布菜单采用无描边投影，通过 Portal 渲染并在列表滚动时关闭，避免遮住筛选栏。
function EntityCardActions({ item, mode, menuBoundary, onEdit, onRename, onDelete, onSend, sendBusy, sendDisabled, sendLabel }: Pick<CardProps,
  "item" | "mode" | "menuBoundary" | "onEdit" | "onRename" | "onDelete" | "onSend" | "sendBusy" | "sendDisabled" | "sendLabel"
>) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen || !menuBoundary) return;
    // 只监听当前菜单所在的列表，不干扰弹窗表单或菜单自身的滚动。
    const closeMenu = () => setMenuOpen(false);
    menuBoundary.addEventListener("scroll", closeMenu);
    return () => menuBoundary.removeEventListener("scroll", closeMenu);
  }, [menuOpen, menuBoundary]);

  if (mode === "canvas" && item.scope !== "personal") return null;
  return (
    <div data-entity-card-actions onClick={(event) => event.stopPropagation()}
      className={`absolute right-2 flex gap-1 ${mode === "browse" ? "bottom-2 left-2" : "top-2"} opacity-0 pointer-events-none transition-opacity duration-150 motion-reduce:transition-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto has-[[data-popup-open]]:opacity-100 has-[[data-popup-open]]:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto ${sendBusy ? "opacity-100 pointer-events-auto" : ""}`}>
      {mode === "browse" && <Button type="button" variant="ghost" onClick={onSend} disabled={!onSend || sendDisabled} loading={sendBusy}
        aria-label={`${sendLabel}：${item.name}`}
        className="h-7 min-w-0 flex-1 gap-1 border-0 bg-white px-0 text-xs text-black shadow-sm hover:bg-white/90 @max-[128px]:text-[11px]">
        {sendBusy ? (sendLabel === "添加并连接" ? "添加中" : "发送中") : sendLabel}
      </Button>}
      {item.scope === "personal" && (
          <DropdownMenu {...(mode === "canvas" ? { open: menuOpen, onOpenChange: setMenuOpen, modal: false } : {})}>
            <DropdownMenuTrigger
              openOnHover
              render={
                <Button
                  size={mode === "canvas" ? "icon-xs" : "icon-sm"}
                  variant="ghost"
                  aria-label={`管理${item.name}`}
                  className="ml-auto bg-white text-black shadow-sm hover:bg-white/90 aria-expanded:bg-white"
                >
                  <IconDots size={16} aria-hidden />
                </Button>
              }
            />
            <DropdownMenuContent align="end" collisionBoundary={menuBoundary} className={mode === "browse" ? "space-entity-menu" : "w-max min-w-0 border-0 ring-0 shadow-[0_12px_28px_rgba(34,39,60,0.16)] data-closed:hidden!"}>
              {/* 空间页按参考稿排序，DOM 顺序与键盘导航保持一致；画布保留原顺序。 */}
              {(mode === "browse" ? ["rename", "edit"] : ["edit", "rename"]).map((action) => (
                <DropdownMenuItem key={action} onClick={action === "rename" ? onRename : onEdit}>
                  {action === "rename" ? <IconPencil aria-hidden /> : mode === "browse" ? <IconAdjustmentsHorizontal aria-hidden /> : <IconEdit aria-hidden />}
                  {action === "rename" ? "重命名" : "编辑"}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <IconTrash aria-hidden />
                {mode === "browse" ? "删除主体" : "删除"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
      )}
    </div>
  );
}
