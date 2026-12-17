import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchDashboardStats } from "@/api/reports";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { extractApiErrorMessage, formatDate } from "@/lib/utils";

export function DashboardPage() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboardStats,
  });

  const stats = query.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Дашборд руководителя</h1>
        <p className="text-sm text-slate-500">
          Сводка по статусам задач и очередь на приёмку
        </p>
      </div>

      <StateWrapper
        isLoading={query.isLoading}
        isError={query.isError}
        errorMessage={extractApiErrorMessage(query.error)}
        onRetry={() => query.refetch()}
      >
        {stats && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-slate-500">Всего задач</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {stats.total_tasks}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    В работе: {stats.in_progress_count} • К выполнению:{" "}
                    {stats.todo_count}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-amber-200 bg-amber-50/40">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-amber-800">
                      На проверке
                    </p>
                    <Clock className="h-4 w-4 text-amber-600" />
                  </div>
                  <p className="mt-1 text-2xl font-bold text-amber-900">
                    {stats.in_review_count}
                  </p>
                  <p className="mt-1 text-xs text-amber-700">
                    Ожидают вашего решения
                  </p>
                </CardContent>
              </Card>

              <Card className="border-red-200 bg-red-50/40">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-red-800">Просрочено</p>
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                  </div>
                  <p className="mt-1 text-2xl font-bold text-red-900">
                    {stats.overdue_count}
                  </p>
                  <p className="mt-1 text-xs text-red-700">
                    На доработке: {stats.rework_count}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-emerald-200 bg-emerald-50/40">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-emerald-800">
                      Принято
                    </p>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="mt-1 text-2xl font-bold text-emerald-900">
                    {stats.done_count}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    Успешно завершены
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Очередь на проверку ({stats.review_queue.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {stats.review_queue.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Нет задач, ожидающих проверки
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {stats.review_queue.map((task) => (
                      <Link
                        key={task.id}
                        to={`/tasks/${task.id}`}
                        className="flex items-center justify-between gap-4 py-3 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {task.title}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {task.project_title} • Исполнитель:{" "}
                            {task.assignee_name || "Не назначен"} • Дедлайн:{" "}
                            {formatDate(task.deadline)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusBadge status={task.status} />
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </StateWrapper>
    </div>
  );
}
