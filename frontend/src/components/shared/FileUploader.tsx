import * as React from "react";
import { Camera, FileText, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import {
  requestPresignedUpload,
  uploadFileToPresignedUrl,
} from "@/api/uploads";
import { Button } from "@/components/ui/button";
import { compressImageIfNeeded } from "@/lib/imageCompression";
import { extractApiErrorMessage, formatBytes } from "@/lib/utils";
import type { ProofFileType } from "@/types";

export interface UploadedProofItem {
  localId: string;
  file_key: string;
  file_type: ProofFileType;
  mime_type: string;
  size_bytes: number;
  name: string;
  previewUrl?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
}

interface FileUploaderProps {
  taskId: string;
  items: UploadedProofItem[];
  onChange: React.Dispatch<React.SetStateAction<UploadedProofItem[]>>;
  allowDocument?: boolean;
}

export function FileUploader({
  taskId,
  items,
  onChange,
  allowDocument = true,
}: FileUploaderProps) {
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const galleryInputRef = React.useRef<HTMLInputElement>(null);
  const docInputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    for (const rawFile of files) {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const isImage = rawFile.type.startsWith("image/");
      const previewUrl = isImage ? URL.createObjectURL(rawFile) : undefined;

      onChange((prev) => [
        ...prev,
        {
          localId,
          file_key: "",
          file_type: isImage ? "PHOTO" : "DOCUMENT",
          mime_type: rawFile.type || "application/octet-stream",
          size_bytes: rawFile.size,
          name: rawFile.name,
          previewUrl,
          progress: 0,
          status: "uploading",
        },
      ]);

      try {
        const processedFile = isImage
          ? await compressImageIfNeeded(rawFile)
          : rawFile;

        const presign = await requestPresignedUpload({
          task_id: taskId,
          filename: processedFile.name,
          mime_type: processedFile.type,
          size_bytes: processedFile.size,
        });

        await uploadFileToPresignedUrl(
          presign.upload_url,
          processedFile,
          (percent) => {
            onChange((prev) =>
              prev.map((item) =>
                item.localId === localId ? { ...item, progress: percent } : item
              )
            );
          }
        );

        onChange((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? {
                  ...item,
                  file_key: presign.file_key,
                  file_type: presign.file_type,
                  mime_type: processedFile.type,
                  size_bytes: processedFile.size,
                  progress: 100,
                  status: "done",
                }
              : item
          )
        );
      } catch (err) {
        onChange((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? {
                  ...item,
                  status: "error",
                  error: extractApiErrorMessage(err, "Ошибка загрузки файла"),
                }
              : item
          )
        );
      }
    }
  };

  const removeItem = (localId: string) => {
    onChange((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((i) => i.localId !== localId);
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => cameraInputRef.current?.click()}
        >
          <Camera className="h-4 w-4" />
          Сделать фото
        </Button>

        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => galleryInputRef.current?.click()}
        >
          <ImageIcon className="h-4 w-4" />
          Выбрать фото
        </Button>

        {allowDocument && (
          <>
            <input
              ref={docInputRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => docInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Загрузить PDF
            </Button>
          </>
        )}
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.localId}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5"
            >
              {item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className="h-14 w-14 shrink-0 rounded-md object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-slate-200 text-slate-600">
                  <FileText className="h-6 w-6" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">
                  {item.name}
                </p>
                <p className="text-xs text-slate-500">
                  {formatBytes(item.size_bytes)}
                </p>
                {item.status === "uploading" && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
                {item.status === "done" && (
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    Загружено
                  </p>
                )}
                {item.status === "error" && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {item.error}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => removeItem(item.localId)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-red-600"
                aria-label="Удалить файл"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
