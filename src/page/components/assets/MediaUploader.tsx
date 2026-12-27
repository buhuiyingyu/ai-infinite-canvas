// 提供可复用的媒体上传入口、整批错误提示和图片大图预览，不操作服务端删除或画布节点。
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/AppButton";
import { DialogPanel } from "@/components/ui/dialog-panel";
import { getMediaUploadAccept } from "@/lib/assets/mediaValidation";
import {
  useMediaUpload,
  type UseMediaUploadInput,
} from "@/storeHooks/useMediaUpload";
import { MediaUploadList } from "./MediaUploadList";

export type MediaUploaderProps = UseMediaUploadInput & {
  label?: string;
  className?: string;
};

// 文件选择、拖拽和粘贴共用预检；成功列表受控，图片预览在任意页面独立可用。
export function MediaUploader({
  label = "上传媒体",
  className,
  ...input
}: MediaUploaderProps) {
  const upload = useMediaUpload(input);
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const errors = useRef<HTMLDivElement>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = upload.media.find((item) => item.id === previewId);

  useEffect(() => {
    if (upload.errors.length) errors.current?.focus();
  }, [upload.errors]);

  useEffect(() => {
    if (previewId && !preview) closePreview();
  }, [previewId, preview]);

  // 关闭后返回原缩略图；原条目已被移除时返回文件选择入口。
  const closePreview = () => {
    setPreviewId(null);
    requestAnimationFrame(() =>
      (previewTrigger.current?.isConnected
        ? previewTrigger.current
        : chooseButton.current
      )?.focus(),
    );
  };

  return (
    <section
      aria-label={label}
      className={className}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        void upload.addFiles(Array.from(event.dataTransfer.files));
      }}
      onPaste={(event) => {
        if (event.clipboardData.files.length) {
          event.preventDefault();
          void upload.addFiles(Array.from(event.clipboardData.files));
        }
      }}
    >
      <div className="grid gap-3 rounded-lg border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">{label}</span>
          <Button
            ref={chooseButton}
            type="button"
            variant="outline"
            loading={upload.validating}
            disabled={input.disabled || upload.atLimit}
            onClick={() => fileInput.current?.click()}
          >
            {input.policy.mode === "single" ? "选择文件" : "选择多个文件"}
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="选择上传文件"
          multiple={input.policy.mode === "multiple"}
          accept={getMediaUploadAccept(input.policy)}
          disabled={input.disabled || upload.validating || upload.atLimit}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void upload.addFiles(files);
          }}
        />
        <p className="text-xs text-muted-foreground">
          支持选择、拖入或粘贴文件；整批校验通过后开始上传。
          {upload.limit === undefined
            ? `当前已添加或正在上传 ${upload.occupiedCount} 个。`
            : `当前已占用 ${upload.occupiedCount}/${upload.limit} 个名额。`}
        </p>
        {upload.validating && (
          <p role="status" className="text-sm text-muted-foreground">
            正在检查文件格式、大小和媒体信息…
          </p>
        )}
        {upload.errors.length > 0 && (
          <div
            ref={errors}
            role="alert"
            tabIndex={-1}
            className="rounded-md border border-destructive p-3 text-sm text-destructive"
          >
            <p className="font-medium">{upload.errorTitle}</p>
            <ul className="mt-1 list-disc pl-5">
              {upload.errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <MediaUploadList
          media={upload.media}
          pending={upload.pending}
          disabled={input.disabled}
          retryDisabled={upload.validating || upload.atLimit}
          onRemove={upload.removeItem}
          onRetry={upload.retryItem}
          onPreview={(media, trigger) => {
            previewTrigger.current = trigger;
            setPreviewId(media.id);
          }}
        />
      </div>
      <DialogPanel
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) closePreview();
        }}
        title={preview?.fileName || "图片预览"}
        className="sm:max-w-[min(960px,calc(100vw-2rem))]"
      >
        {preview && (
          <img
            src={preview.url}
            alt={preview.fileName}
            draggable={false}
            className="mx-auto max-h-[75dvh] max-w-full object-contain"
          />
        )}
      </DialogPanel>
    </section>
  );
}
