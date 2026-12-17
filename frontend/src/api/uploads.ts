import axios from "axios";
import { apiClient } from "@/api/client";
import type { PresignResponse } from "@/types";

export async function requestPresignedUpload(payload: {
  task_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
}): Promise<PresignResponse> {
  const { data } = await apiClient.post<PresignResponse>("/uploads/presign", payload);
  return data;
}

export async function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<void> {
  await axios.put(uploadUrl, file, {
    headers: {
      "Content-Type": file.type,
    },
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });
}
