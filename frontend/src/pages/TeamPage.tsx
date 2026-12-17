import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, UserPlus } from "lucide-react";
import * as React from "react";
import { fetchMe } from "@/api/auth";
import {
  createInvite,
  fetchInvites,
  fetchTeamMembers,
  updateMemberStatus,
} from "@/api/team";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { ROLE_LABELS } from "@/lib/constants";
import { extractApiErrorMessage, formatDateTime } from "@/lib/utils";

export function TeamPage() {
  const [inviteRole, setInviteRole] = React.useState<"WORKER" | "MANAGER">(
    "WORKER"
  );
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const queryClient = useQueryClient();

  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const membersQuery = useQuery({
    queryKey: ["team-members"],
    queryFn: fetchTeamMembers,
  });
  const invitesQuery = useQuery({
    queryKey: ["team-invites"],
    queryFn: fetchInvites,
  });

  const inviteMutation = useMutation({
    mutationFn: () => createInvite({ role: inviteRole }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-invites"] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateMemberStatus(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
    },
  });

  const copyInviteLink = async (id: string, token: string) => {
    const url = `${window.location.origin}/invite/${token}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Команда</h1>
        <p className="text-sm text-slate-500">
          Сотрудники, подрядчики и инвайт-ссылки
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Пригласить сотрудника</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as "WORKER" | "MANAGER")
              }
              className="w-52"
            >
              <option value="WORKER">Исполнитель (WORKER)</option>
              <option value="MANAGER">Руководитель (MANAGER)</option>
            </Select>
            <Button
              onClick={() => inviteMutation.mutate()}
              disabled={inviteMutation.isPending}
            >
              <UserPlus className="h-4 w-4" />
              {inviteMutation.isPending
                ? "Генерация..."
                : "Создать инвайт-ссылку"}
            </Button>
          </div>

          {invitesQuery.data && invitesQuery.data.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {invitesQuery.data.slice(0, 5).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                  <div>
                    <span className="font-medium">
                      {ROLE_LABELS[inv.role]}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      до {formatDateTime(inv.expires_at)}
                    </span>
                    {inv.used_at && (
                      <Badge className="ml-2 border-slate-200 bg-slate-100 text-slate-600">
                        Использовано
                      </Badge>
                    )}
                  </div>
                  {!inv.used_at && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyInviteLink(inv.id, inv.token)}
                    >
                      {copiedId === inv.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Скопировано
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Копировать ссылку
                        </>
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <StateWrapper
        isLoading={membersQuery.isLoading}
        isError={membersQuery.isError}
        errorMessage={extractApiErrorMessage(membersQuery.error)}
        onRetry={() => membersQuery.refetch()}
        isEmpty={(membersQuery.data?.length ?? 0) === 0}
      >
        <Card>
          <CardHeader>
            <CardTitle>Участники ({membersQuery.data?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-200">
              {membersQuery.data?.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">{member.name}</p>
                    <p className="text-xs text-slate-500">
                      {member.email} {member.phone ? `• ${member.phone}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge className="border-slate-200 bg-slate-100 text-slate-700">
                      {ROLE_LABELS[member.role]}
                    </Badge>
                    {member.id !== meQuery.data?.user.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          toggleMutation.mutate({
                            id: member.id,
                            isActive: !member.is_active,
                          })
                        }
                      >
                        {member.is_active ? "Деактивировать" : "Активировать"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </StateWrapper>
    </div>
  );
}
