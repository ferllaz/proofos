import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { Link, useParams } from "react-router-dom";
import { z } from "zod";
import { fetchMe } from "@/api/auth";
import { fetchProject } from "@/api/projects";
import { createTask, fetchTasks } from "@/api/tasks";
import { fetchTeamMembers } from "@/api/team";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { extractApiErrorMessage, formatDate } from "@/lib/utils";
import type { TaskStatus } from "@/types";

const createTaskSchema = z.object({
  title: z.string().min(2, "Минимум 2 символа"),
  description: z.string().optional(),
  assignee_id: z.string().optional(),
  deadline: z.string().optional(),
  min_photos: z.coerce.number().int().min(0).max(50),
  require_document: z.boolean(),
});

type CreateTaskForm = z.infer<typeof createTaskSchema>;

export function ProjectDetailPage() {
  const { id = "" } = useParams();
  const [open, setOpen] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>("");
  const [checklistInput, setChecklistInput] = React.useState("");
  const [checklistItems, setChecklistItems] = React.useState<string[]>([]);
  const queryClient = useQueryClient();

  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const isManager =
    meQuery.data?.user.role === "ADMIN" ||
    meQuery.data?.user.role === "MANAGER";

  const projectQuery = useQuery({
    queryKey: ["project", id],
    queryFn: () => fetchProject(id),
    enabled: Boolean(id),
  });

  const tasksQuery = useQuery({
    queryKey: ["tasks", { project_id: id, status: statusFilter }],
    queryFn: () =>
      fetchTasks({
        project_id: id,
        status: (statusFilter || undefined) as TaskStatus | undefined,
      }),
    enabled: Boolean(id),
  });

  const membersQuery = useQuery({
    queryKey: ["team-members"],
    queryFn: fetchTeamMembers,
    enabled: isManager,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTaskForm>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      min_photos: 1,
      require_document: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateTaskForm) =>
      createTask({
        project_id: id,
        assignee_id: values.assignee_id || null,
        title: values.title,
        description: values.description || undefined,
        deadline: values.deadline
          ? new Date(values.deadline).toISOString()
          : null,
        requirements: {
          min_photos: values.min_photos,
          require_document: values.require_document,
          checklist_template: checklistItems,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      reset({ min_photos: 1, require_document: false });
      setChecklistItems([]);
      setChecklistInput("");
      setOpen(false);
    },
  });

  const addChecklistItem = () => {
    const trimmed = checklistInput.trim();
    if (!trimmed) return;
    setChecklistItems((prev) => [...prev, trimmed]);
    setChecklistInput("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/projects"
            className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />К проектам
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            {projectQuery.data?.title || "Проект"}
          </h1>
          {projectQuery.data?.address && (
            <p className="text-sm text-slate-500">{projectQuery.data.address}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
          >
            <option value="">Все статусы</option>
            <option value="TODO">К выполнению</option>
            <option value="IN_PROGRESS">В работе</option>
            <option value="IN_REVIEW">На проверке</option>
            <option value="REWORK">На доработке</option>
            <option value="DONE">Принято</option>
          </Select>

          {isManager && projectQuery.data?.status === "ACTIVE" && (
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Новая задача
            </Button>
          )}
        </div>
      </div>

      <StateWrapper
        isLoading={tasksQuery.isLoading}
        isError={tasksQuery.isError}
        errorMessage={extractApiErrorMessage(tasksQuery.error)}
        onRetry={() => tasksQuery.refetch()}
        isEmpty={(tasksQuery.data?.length ?? 0) === 0}
        emptyTitle="Задач в проекте пока нет"
        emptyDescription="Создайте задачу и задайте требования к подтверждению"
      >
        <div className="space-y-3">
          {tasksQuery.data?.map((task) => (
            <Link key={task.id} to={`/tasks/${task.id}`} className="block">
              <Card className="transition-colors hover:border-slate-300">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{task.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Исполнитель: {task.assignee_name || "Не назначен"} •
                      Дедлайн: {formatDate(task.deadline)} • Фото: от{" "}
                      {task.requirements?.min_photos ?? 0}
                    </p>
                  </div>
                  <StatusBadge status={task.status} />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </StateWrapper>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Новая задача"
        className="max-w-xl"
      >
        <form
          onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="title">Название задачи</Label>
            <Input
              id="title"
              placeholder="Монтаж электрощита на 3 этаже"
              {...register("title")}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="description">Описание</Label>
            <Textarea
              id="description"
              placeholder="Подробности и критерии качества..."
              {...register("description")}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="assignee_id">Исполнитель</Label>
              <Select id="assignee_id" {...register("assignee_id")}>
                <option value="">Не назначен</option>
                {membersQuery.data
                  ?.filter((m) => m.is_active)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="deadline">Дедлайн</Label>
              <Input id="deadline" type="date" {...register("deadline")} />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              Требования к подтверждению
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="min_photos">Минимум фото</Label>
                <Input
                  id="min_photos"
                  type="number"
                  min={0}
                  max={50}
                  {...register("min_photos")}
                />
              </div>

              <label className="flex min-h-[44px] items-center gap-2 pt-5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  className="h-5 w-5 rounded border-slate-300"
                  {...register("require_document")}
                />
                Требуется PDF-документ
              </label>
            </div>

            <div>
              <Label>Пункты чек-листа</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  value={checklistInput}
                  onChange={(e) => setChecklistInput(e.target.value)}
                  placeholder="Например: Проверена маркировка"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addChecklistItem();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addChecklistItem}
                >
                  Добавить
                </Button>
              </div>
              {checklistItems.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {checklistItems.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="flex items-center justify-between rounded-md bg-white px-3 py-1.5 text-sm border border-slate-200"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setChecklistItems((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {createMutation.isError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {extractApiErrorMessage(createMutation.error)}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Создание..." : "Создать задачу"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
