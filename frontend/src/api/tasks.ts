import { apiClient } from "@/api/client";
import type {
  ChecklistItem,
  ProofFileType,
  ProofSubmission,
  Task,
  TaskDetail,
  TaskStatus,
} from "@/types";

export async function fetchTasks(params?: {
  project_id?: string;
  status?: TaskStatus;
  assignee_id?: string;
}): Promise<Task[]> {
  const { data } = await apiClient.get<Task[]>("/tasks", { params });
  return data;
}

export async function fetchTaskDetail(taskId: string): Promise<TaskDetail> {
  const { data } = await apiClient.get<TaskDetail>(`/tasks/${taskId}`);
  return data;
}

export async function createTask(payload: {
  project_id: string;
  assignee_id?: string | null;
  title: string;
  description?: string;
  deadline?: string | null;
  requirements: {
    min_photos: number;
    require_document: boolean;
    checklist_template: string[];
  };
}): Promise<Task> {
  const { data } = await apiClient.post<Task>("/tasks", payload);
  return data;
}

export async function startTask(taskId: string): Promise<Task> {
  const { data } = await apiClient.post<Task>(`/tasks/${taskId}/start`, {
    status: "IN_PROGRESS",
  });
  return data;
}

export async function submitTaskProof(
  taskId: string,
  payload: {
    comment?: string;
    files: Array<{
      file_key: string;
      file_type: ProofFileType;
      mime_type: string;
      size_bytes: number;
    }>;
    checklist_items: ChecklistItem[];
  }
): Promise<ProofSubmission> {
  const { data } = await apiClient.post<ProofSubmission>(
    `/tasks/${taskId}/submissions`,
    payload
  );
  return data;
}

export async function reviewTask(
  taskId: string,
  payload: {
    action: "APPROVE" | "REJECT";
    reviewer_comment?: string;
  }
): Promise<ProofSubmission> {
  const { data } = await apiClient.post<ProofSubmission>(
    `/tasks/${taskId}/review`,
    payload
  );
  return data;
}
