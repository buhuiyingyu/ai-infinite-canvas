// 展示已上传媒体和在途条目，图片提供大图入口，每项独立移除或重试。
import { IconFileMusic, IconVideo, IconPhoto } from "@tabler/icons-react";
import type { HTMLAttributes } from "react";
import { Button } from "@/components/AppButton";
import {
  getMediaUploadStatusText,
  type UploadedMedia,
} from "@/lib/assets/mediaUploadService";
import type { UploadStatus } from "@/stores/uploadRuntimeStore";
import type { MediaKind } from "@/lib/assets/mediaValidation";

type PendingItem = {
  id: string;
  fileName: string;
  kind: MediaKind;
  status: UploadStatus;
  error: string | null;
};
type Props = {
  media: UploadedMedia[];
  pending: PendingItem[];
  disabled?: boolean;
  retryDisabled?: boolean;
  onPreview: (media: UploadedMedia, trigger: HTMLButtonElement) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
};

// 格式化文件大小用于展示，实际限制始终比较原始字节数。
function mediaSizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// 用同一图标风格标识媒体类别，旁边的文件名提供文字语义。
function MediaKindIcon({
  kind,
  ...props
}: { kind: MediaKind } & HTMLAttributes<SVGSVGElement>) {
  const Icon =
    kind === "audio" ? IconFileMusic : kind === "video" ? IconVideo : IconPhoto;
  return <Icon aria-hidden size={24} {...props} />;
}

// 分离列表职责，防止文件入口、预检和预览弹窗全部堆在同一组件中。
export function MediaUploadList({
  media,
  pending,
  disabled,
  retryDisabled,
  onPreview,
  onRemove,
  onRetry,
}: Props) {
  if (!media.length && !pending.length)
    return <p className="text-sm text-muted-foreground">尚未添加文件</p>;
  return (
    <ul className="grid gap-2" aria-label="上传文件列表">
      {media.map((item) => (
        <li
          key={item.id}
          className="flex min-w-0 items-center gap-3 rounded-lg border border-border p-3"
        >
          {item.kind === "image" ? (
            <button
              type="button"
              className="h-16 w-16 shrink-0 overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={`预览图片：${item.fileName}`}
              onClick={(event) => onPreview(item, event.currentTarget)}
            >
              <img
                src={item.thumbnailUrl || item.url}
                alt={item.fileName}
                loading="lazy"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <MediaKindIcon kind={item.kind} className="shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={item.fileName}>
              {item.fileName}
            </p>
            <p className="text-xs text-muted-foreground">
              {mediaSizeText(item.sizeBytes)}
              {item.durationMs !== undefined
                ? ` · ${(item.durationMs / 1000).toFixed(1)} 秒`
                : ""}{" "}
              · 上传完成
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            aria-label={`删除文件：${item.fileName}`}
            onClick={(event) => {
              event.stopPropagation();
              onRemove(item.id);
            }}
          >
            删除
          </Button>
        </li>
      ))}
      {pending.map((item) => (
        <li
          key={item.id}
          className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-border p-3"
        >
          <MediaKindIcon kind={item.kind} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={item.fileName}>
              {item.fileName}
            </p>
            <p
              className={
                item.error
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
              role={item.error ? "alert" : "status"}
            >
              {item.error || getMediaUploadStatusText(item.status)}
            </p>
          </div>
          {item.error && (
            <div className="flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || retryDisabled}
                onClick={() => onRetry(item.id)}
                aria-label={`重试上传：${item.fileName}`}
              >
                重试
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onRemove(item.id)}
                aria-label={`移除失败项：${item.fileName}`}
              >
                移除
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
