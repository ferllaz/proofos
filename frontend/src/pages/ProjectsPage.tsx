import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, MapPin, Plus } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { fetchMe } from "@/api/auth";
import { createProject, fetchProjects, updateProject } from "@/api/projects";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiErrorMessage } from "@/lib/utils";

const projectSchema = z.object({
  title: z.string().min(2, "Минимум 2 символа"),
  address: z.string().optional(),
});

type ProjectForm = z.infer<typeof projectSchema>;

export function ProjectsPage() {
  const [open, setOpen] = React.useState(false);
  const queryClient = useQueryClient();

  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const isManager =
    meQuery.data?.user.role === "ADMIN" ||
    meQuery.data?.user.role === "MANAGER";

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => fetchProjects(),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProjectForm>({
    resolver: zodResolver(projectSchema),
  });

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      reset();
      setOpen(false);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ACTIVE" | "ARCHIVED" }) =>
      updateProject(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Проекты и объекты</h1>
          <p className="text-sm text-slate-500">
            Управление объектами и задачами компании
          </p>
        </div>

        {isManager && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Новый проект
          </Button>
        )}
      </div>

      <StateWrapper
        isLoading={projectsQuery.isLoading}
        isError={projectsQuery.isError}
        errorMessage={extractApiErrorMessage(projectsQuery.error)}
        onRetry={() => projectsQuery.refetch()}
        isEmpty={(projectsQuery.data?.length ?? 0) === 0}
        emptyTitle="Проектов пока нет"
        emptyDescription="Создайте первый проект или объект для постановки задач"
        emptyAction={
          isManager ? (
            <Button onClick={() => setOpen(true)}>Создать проект</Button>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projectsQuery.data?.map((project) => (
            <Card key={project.id} className="flex flex-col justify-between">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    to={`/projects/${project.id}`}
                    className="text-lg font-semibold text-slate-900 hover:underline"
                  >
                    {project.title}
                  </Link>
                  <Badge
                    className={
                      project.status === "ACTIVE"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-100 text-slate-600"
                    }
                  >
                    {project.status === "ACTIVE" ? "Активен" : "В архиве"}
                  </Badge>
                </div>

                {project.address && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
                    <MapPin className="h-4 w-4 shrink-0" />
                    {project.address}
                  </p>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                  <span className="text-slate-600">
                    Задач: <strong>{project.tasks_count}</strong> (принято:{" "}
                    <strong>{project.done_count}</strong>)
                  </span>

                  <div className="flex items-center gap-2">
                    {isManager && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          archiveMutation.mutate({
                            id: project.id,
                            status:
                              project.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                          })
                        }
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {project.status === "ACTIVE" ? "В архив" : "Вернуть"}
                      </Button>
                    )}
                    <Link to={`/projects/${project.id}`}>
                      <Button size="sm" variant="outline">
                        Открыть
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </StateWrapper>

      <Dialog open={open} onClose={() => setOpen(false)} title="Новый проект">
        <form
          onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="title">Название объекта / проекта</Label>
            <Input
              id="title"
              placeholder="ЖК Северный, корпус 2"
              {...register("title")}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="address">Адрес (необязательно)</Label>
            <Input
              id="address"
              placeholder="ул. Ленина, д. 15"
              {...register("address")}
            />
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
              {createMutation.isPending ? "Сохранение..." : "Создать"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
