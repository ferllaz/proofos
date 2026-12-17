import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";
import { fetchProjects } from "@/api/projects";
import { downloadReportCsv, fetchReportRows } from "@/api/reports";
import { fetchTeamMembers } from "@/api/team";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { extractApiErrorMessage, formatDate } from "@/lib/utils";
import type { TaskStatus } from "@/types";

export function ReportsPage() {
  const [projectId, setProjectId] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => fetchProjects(),
  });
  const membersQuery = useQuery({
    queryKey: ["team-members"],
    queryFn: fetchTeamMembers,
  });

  const filterParams = {
    project_id: projectId || undefined,
    assignee_id: assigneeId || undefined,
    status: (status || undefined) as TaskStatus | undefined,
    date_from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
    date_to: dateTo ? new Date(`${dateTo}T23:59:59`).toISOString() : undefined,
  };

  const reportQuery = useQuery({
    queryKey: ["reports-tasks", filterParams],
    queryFn: () => fetchReportRows(filterParams),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Отчёты</h1>
          <p className="text-sm text-slate-500">
            Фильтрация задач и экспорт отчётов в CSV
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => void downloadReportCsv(filterParams)}
        >
          <Download className="h-4 w-4" />
          Экспорт CSV
        </Button>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label>Проект</Label>
            <Select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">Все проекты</option>
              {projectsQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label>Исполнитель</Label>
            <Select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              <option value="">Все</option>
              {membersQuery.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label>Статус</Label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Все</option>
              <option value="TODO">К выполнению</option>
              <option value="IN_PROGRESS">В работе</option>
              <option value="IN_REVIEW">На проверке</option>
              <option value="REWORK">На доработке</option>
              <option value="DONE">Принято</option>
            </Select>
          </div>

          <div>
            <Label>С даты</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>

          <div>
            <Label>По дату</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <StateWrapper
        isLoading={reportQuery.isLoading}
        isError={reportQuery.isError}
        errorMessage={extractApiErrorMessage(reportQuery.error)}
        onRetry={() => reportQuery.refetch()}
        isEmpty={(reportQuery.data?.length ?? 0) === 0}
        emptyTitle="Нет данных по выбранным фильтрам"
        emptyDescription="Измените параметры фильтрации"
      >
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Задача</th>
                  <th className="px-4 py-3">Проект</th>
                  <th className="px-4 py-3">Исполнитель</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3">Дедлайн</th>
                  <th className="px-4 py-3">Отправок</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reportQuery.data?.map((row) => (
                  <tr key={row.task_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">
                      <Link
                        to={`/tasks/${row.task_id}`}
                        className="text-slate-900 hover:underline"
                      >
                        {row.task_title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.project_title}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.assignee_name || "Не назначен"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDate(row.deadline)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.submissions_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </StateWrapper>
    </div>
  );
}
