import { apiClient, clearTokens, saveTokens } from "@/api/client";
import type { AuthMe, AuthSession, InviteInfo } from "@/types";

export async function registerCompany(payload: {
  company_name: string;
  name: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<AuthSession> {
  const { data } = await apiClient.post<AuthSession>("/auth/register", payload);
  saveTokens(data.tokens);
  return data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  const { data } = await apiClient.post<AuthSession>("/auth/login", payload);
  saveTokens(data.tokens);
  return data;
}

export async function fetchMe(): Promise<AuthMe> {
  const { data } = await apiClient.get<AuthMe>("/auth/me");
  return data;
}

export async function fetchInviteInfo(token: string): Promise<InviteInfo> {
  const { data } = await apiClient.get<InviteInfo>(`/auth/invites/${token}`);
  return data;
}

export async function acceptInvite(
  token: string,
  payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }
): Promise<AuthSession> {
  const { data } = await apiClient.post<AuthSession>(
    `/auth/invites/${token}/accept`,
    payload
  );
  saveTokens(data.tokens);
  return data;
}

export function logoutUser(): void {
  clearTokens();
}
