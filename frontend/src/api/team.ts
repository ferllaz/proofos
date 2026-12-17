import { apiClient } from "@/api/client";
import type { Invite, User } from "@/types";

export async function fetchTeamMembers(): Promise<User[]> {
  const { data } = await apiClient.get<User[]>("/team/members");
  return data;
}

export async function updateMemberStatus(
  memberId: string,
  isActive: boolean
): Promise<User> {
  const { data } = await apiClient.patch<User>(`/team/members/${memberId}`, {
    is_active: isActive,
  });
  return data;
}

export async function fetchInvites(): Promise<Invite[]> {
  const { data } = await apiClient.get<Invite[]>("/team/invites");
  return data;
}

export async function createInvite(payload: {
  role: "MANAGER" | "WORKER";
  expires_hours?: number;
}): Promise<Invite> {
  const { data } = await apiClient.post<Invite>("/team/invites", payload);
  return data;
}
