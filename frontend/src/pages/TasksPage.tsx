import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Link } from "react-router-dom";
import { fetchMe } from "@/api/auth";
import { fetchTasks } from "@/api/tasks";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { extractApiErrorMessage, formatDate } from "@/lib/utils";
import type { TaskStatus } from "@/types";

export function TasksPage() {
  const [statusFilter, setStatusFilter] = React.useState("");
  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const isWorker = meQuery.data?.user.role === "WORKER";

  const tasksQuery = useQuery({
    queryKey: ["tasks", { status: statusFilter }],
    queryFn: () =>
      fetchTasks({
        status: (statusFilter || undefined) as TaskStatus | undefined,
      }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isWorker ? "Мои задачи" : "Все задачи"}
          </h1>
          <p className="text-sm text-slate-500">
            {isWorker
              ? "Назначенные вам задачи на объектах"
              : "Список всех задач компании"}
          </p>
        </div>

        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-48"
        >
          <option value="">Все статусы</option>
          <option value="TODO">К выполнению</option>
          <option value="IN_PROGRESS">В работе</option>
          <option value="IN_REVIEW">На проверке</option>
          <option value="REWORK">На доработке</option>
          <option value="DONE">Принято</option>
        </Select>
      </div>

      <StateWrapper
        isLoading={tasksQuery.isLoading}
        isError={tasksQuery.isError}
        errorMessage={extractApiErrorMessage(tasksQuery.error)}
        onRetry={() => tasksQuery.refetch()}
        isEmpty={(tasksQuery.data?.length ?? 0) === 0}
        emptyTitle="Задач не найдено"
        emptyDescription="Попробуйте изменить фильтр или дождитесь назначения задачи"
      >
        <div className="space-y-3">
          {tasksQuery.data?.map((task) => (
            <Link key={task.id} to={`/tasks/${task.id}`} className="block">
              <Card className="transition-colors hover:border-slate-300">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{task.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {task.project_title} • Дедлайн: {formatDate(task.deadline)}
                      {!isWorker &&
                        ` • Исполнитель: ${task.assignee_name || "Не назначен"}`}
                    </p>
                  </div>
                  <StatusBadge status={task.status} />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </StateWrapper>
    </div>
  );
}
