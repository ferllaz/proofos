import { apiClient } from "@/api/client";
import type { Project, ProjectStatus } from "@/types";

export async function fetchProjects(status?: ProjectStatus): Promise<Project[]> {
  const { data } = await apiClient.get<Project[]>("/projects", {
    params: status ? { status } : undefined,
  });
  return data;
}

export async function fetchProject(projectId: string): Promise<Project> {
  const { data } = await apiClient.get<Project>(`/projects/${projectId}`);
  return data;
}

export async function createProject(payload: {
  title: string;
  address?: string;
}): Promise<Project> {
  const { data } = await apiClient.post<Project>("/projects", payload);
  return data;
}

export async function updateProject(
  projectId: string,
  payload: {
    title?: string;
    address?: string;
    status?: ProjectStatus;
  }
): Promise<Project> {
  const { data } = await apiClient.patch<Project>(`/projects/${projectId}`, payload);
  return data;
}
