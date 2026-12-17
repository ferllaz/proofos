import { apiClient } from "@/api/client";
import type { DashboardStats, ReportRow, TaskStatus } from "@/types";

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const { data } = await apiClient.get<DashboardStats>("/reports/dashboard");
  return data;
}

export async function fetchReportRows(params?: {
  project_id?: string;
  assignee_id?: string;
  status?: TaskStatus;
  date_from?: string;
  date_to?: string;
}): Promise<ReportRow[]> {
  const { data } = await apiClient.get<ReportRow[]>("/reports/tasks", { params });
  return data;
}

export async function downloadReportCsv(params?: {
  project_id?: string;
  assignee_id?: string;
  status?: TaskStatus;
  date_from?: string;
  date_to?: string;
}): Promise<void> {
  const response = await apiClient.get<Blob>("/reports/export", {
    params,
    responseType: "blob",
  });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = "proofos-report.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
