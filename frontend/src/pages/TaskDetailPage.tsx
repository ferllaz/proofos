import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  History,
  Play,
  RotateCcw,
} from "lucide-react";
import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { fetchMe } from "@/api/auth";
import {
  fetchTaskDetail,
  reviewTask,
  startTask,
  submitTaskProof,
} from "@/api/tasks";
import {
  FileUploader,
  type UploadedProofItem,
} from "@/components/shared/FileUploader";
import { Lightbox } from "@/components/shared/Lightbox";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AUDIT_ACTION_LABELS } from "@/lib/constants";
import {
  extractApiErrorMessage,
  formatBytes,
  formatDate,
  formatDateTime,
} from "@/lib/utils";
import type { ChecklistItem } from "@/types";

export function TaskDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();

  const [uploadedItems, setUploadedItems] = React.useState<UploadedProofItem[]>(
    []
  );
  const [checklist, setChecklist] = React.useState<ChecklistItem[]>([]);
  const [workerComment, setWorkerComment] = React.useState("");
  const [reviewComment, setReviewComment] = React.useState("");
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = React.useState<string | null>(null);

  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  const isManager =
    meQuery.data?.user.role === "ADMIN" ||
    meQuery.data?.user.role === "MANAGER";

  const detailQuery = useQuery({
    queryKey: ["task-detail", id],
    queryFn: () => fetchTaskDetail(id),
    enabled: Boolean(id),
  });

  const task = detailQuery.data?.task;
  const submissions = detailQuery.data?.submissions ?? [];
  const auditLogs = detailQuery.data?.audit_logs ?? [];

  React.useEffect(() => {
    const template = task?.requirements?.checklist_template ?? [];
    setChecklist(
      template.map((label) => ({ label, checked: false, note: null }))
    );
  }, [task?.id]);

  const invalidateTask = () => {
    queryClient.invalidateQueries({ queryKey: ["task-detail", id] });
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const startMutation = useMutation({
    mutationFn: () => startTask(id),
    onSuccess: invalidateTask,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      submitTaskProof(id, {
        comment: workerComment || undefined,
        files: uploadedItems
          .filter((i) => i.status === "done")
          .map((i) => ({
            file_key: i.file_key,
            file_type: i.file_type,
            mime_type: i.mime_type,
            size_bytes: i.size_bytes,
          })),
        checklist_items: checklist,
      }),
    onSuccess: () => {
      setUploadedItems([]);
      setWorkerComment("");
      invalidateTask();
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (action: "APPROVE" | "REJECT") =>
      reviewTask(id, {
        action,
        reviewer_comment: reviewComment.trim() || undefined,
      }),
    onSuccess: () => {
      setReviewComment("");
      setReviewError(null);
      invalidateTask();
    },
  });

  const isUploading = uploadedItems.some((i) => i.status === "uploading");
  const doneFiles = uploadedItems.filter((i) => i.status === "done");
  const photoCount = doneFiles.filter((i) => i.file_type === "PHOTO").length;
  const docCount = doneFiles.filter((i) => i.file_type === "DOCUMENT").length;

  const minPhotos = task?.requirements?.min_photos ?? 0;
  const requireDoc = task?.requirements?.require_document ?? false;
  const allChecklistChecked =
    checklist.length === 0 || checklist.every((c) => c.checked);

  const requirementsMet =
    !isUploading &&
    photoCount >= minPhotos &&
    (!requireDoc || docCount >= 1) &&
    allChecklistChecked;

  const latestRejected = submissions.find((s) => s.status === "REJECTED");

  return (
    <div className="space-y-6">
      <Link
        to="/tasks"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />К списку задач
      </Link>

      <StateWrapper
        isLoading={detailQuery.isLoading}
        isError={detailQuery.isError}
        errorMessage={extractApiErrorMessage(detailQuery.error)}
        onRetry={() => detailQuery.refetch()}
      >
        {task && (
          <div className="space-y-6">
            {/* Header Card */}
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {task.project_title}
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold text-slate-900 md:text-2xl">
                      {task.title}
                    </h1>
                  </div>
                  <StatusBadge status={task.status} />
                </div>

                {task.description && (
                  <p className="whitespace-pre-line text-sm text-slate-700">
                    {task.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                  <span>
                    Исполнитель:{" "}
                    <strong className="text-slate-800">
                      {task.assignee_name || "Не назначен"}
                    </strong>
                  </span>
                  <span>
                    Дедлайн:{" "}
                    <strong className="text-slate-800">
                      {formatDate(task.deadline)}
                    </strong>
                  </span>
                </div>

                {/* Requirements Summary */}
                {task.requirements && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                    <p className="font-semibold text-slate-900">
                      Требования к подтверждению:
                    </p>
                    <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-slate-700">
                      <li>Минимум фото: {task.requirements.min_photos}</li>
                      <li>
                        Документ (PDF):{" "}
                        {task.requirements.require_document
                          ? "обязателен"
                          : "не требуется"}
                      </li>
                      <li>
                        Чек-лист:{" "}
                        {task.requirements.checklist_template.length > 0
                          ? `${task.requirements.checklist_template.length} пунктов`
                          : "без чек-листа"}
                      </li>
                    </ul>
                  </div>
                )}

                {task.status === "REWORK" && latestRejected?.reviewer_comment && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
                    <div>
                      <p className="font-semibold">Возвращено на доработку</p>
                      <p className="mt-0.5">{latestRejected.reviewer_comment}</p>
                    </div>
                  </div>
                )}

                {task.status === "TODO" && (
                  <Button
                    size="lg"
                    className="w-full sm:w-auto"
                    onClick={() => startMutation.mutate()}
                    disabled={startMutation.isPending}
                  >
                    <Play className="h-4 w-4" />
                    {startMutation.isPending ? "Запуск..." : "Начать работу"}
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Worker Proof Submission Form */}
            {(task.status === "IN_PROGRESS" || task.status === "REWORK") && (
              <Card>
                <CardHeader>
                  <CardTitle>Загрузка подтверждений</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <FileUploader
                    taskId={task.id}
                    items={uploadedItems}
                    onChange={setUploadedItems}
                  />

                  {checklist.length > 0 && (
                    <div className="space-y-2">
                      <Label>Чек-лист контроля качества</Label>
                      <div className="space-y-2">
                        {checklist.map((item, idx) => (
                          <label
                            key={`${item.label}-${idx}`}
                            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 hover:bg-slate-50"
                          >
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={(e) =>
                                setChecklist((prev) =>
                                  prev.map((c, i) =>
                                    i === idx
                                      ? { ...c, checked: e.target.checked }
                                      : c
                                  )
                                )
                              }
                              className="h-5 w-5 rounded border-slate-300"
                            />
                            <span className="text-sm text-slate-900">
                              {item.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <Label htmlFor="worker-comment">
                      Комментарий к выполненной работе
                    </Label>
                    <Textarea
                      id="worker-comment"
                      value={workerComment}
                      onChange={(e) => setWorkerComment(e.target.value)}
                      placeholder="Опишите выполненные работы..."
                    />
                  </div>

                  {!requirementsMet && (
                    <p className="text-xs text-amber-700">
                      Для отправки выполните все требования: фото {photoCount}/
                      {minPhotos}
                      {requireDoc ? `, PDF ${docCount}/1` : ""}
                      {checklist.length > 0 && !allChecklistChecked
                        ? ", отметьте все пункты чек-листа"
                        : ""}
                      {isUploading ? " (идёт загрузка файлов...)" : ""}
                    </p>
                  )}

                  {submitMutation.isError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {extractApiErrorMessage(submitMutation.error)}
                    </div>
                  )}

                  <Button
                    size="lg"
                    className="w-full"
                    disabled={!requirementsMet || submitMutation.isPending}
                    onClick={() => submitMutation.mutate()}
                  >
                    {submitMutation.isPending
                      ? "Отправка..."
                      : "Отправить на проверку"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Manager Review Panel */}
            {task.status === "IN_REVIEW" && isManager && (
              <Card className="border-amber-200 bg-amber-50/30">
                <CardHeader>
                  <CardTitle>Приёмка работы</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="review-comment">
                      Комментарий (обязателен при возврате на доработку)
                    </Label>
                    <Textarea
                      id="review-comment"
                      value={reviewComment}
                      onChange={(e) => {
                        setReviewComment(e.target.value);
                        setReviewError(null);
                      }}
                      placeholder="Укажите замечания или подтверждение..."
                    />
                    {reviewError && (
                      <p className="mt-1 text-xs text-red-600">{reviewError}</p>
                    )}
                  </div>

                  {reviewMutation.isError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {extractApiErrorMessage(reviewMutation.error)}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      variant="success"
                      className="flex-1"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate("APPROVE")}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Принять работу
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      disabled={reviewMutation.isPending}
                      onClick={() => {
                        if (!reviewComment.trim()) {
                          setReviewError(
                            "Укажите причину возврата на доработку"
                          );
                          return;
                        }
                        reviewMutation.mutate("REJECT");
                      }}
                    >
                      <RotateCcw className="h-4 w-4" />
                      На доработку
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Submissions History */}
            <Card>
              <CardHeader>
                <CardTitle>
                  Отправленные доказательства ({submissions.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {submissions.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Доказательства ещё не отправлялись
                  </p>
                ) : (
                  submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-lg border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          Отправил:{" "}
                          <strong className="text-slate-800">
                            {sub.submitted_by_name}
                          </strong>{" "}
                          • {formatDateTime(sub.created_at)}
                        </span>
                        <span className="font-semibold text-slate-700">
                          {sub.status === "PENDING"
                            ? "Ожидает проверки"
                            : sub.status === "APPROVED"
                              ? "Принято"
                              : "Отклонено"}
                        </span>
                      </div>

                      {sub.comment && (
                        <p className="text-sm text-slate-700">{sub.comment}</p>
                      )}

                      {sub.files.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {sub.files.map((file) =>
                            file.file_type === "PHOTO" ? (
                              <button
                                key={file.id}
                                type="button"
                                onClick={() => setLightboxUrl(file.file_url)}
                                className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                              >
                                <img
                                  src={file.file_url}
                                  alt="Фотоотчёт"
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                              </button>
                            ) : (
                              <a
                                key={file.id}
                                href={file.file_url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 hover:bg-slate-100"
                              >
                                <FileText className="h-5 w-5 shrink-0 text-slate-600" />
                                <span className="truncate">
                                  PDF ({formatBytes(file.size_bytes)})
                                </span>
                              </a>
                            )
                          )}
                        </div>
                      )}

                      {sub.checklist_result &&
                        sub.checklist_result.items.length > 0 && (
                          <div className="rounded-md bg-slate-50 p-3 text-xs space-y-1">
                            <p className="font-semibold text-slate-700">
                              Чек-лист:
                            </p>
                            {sub.checklist_result.items.map((item, idx) => (
                              <p key={idx} className="text-slate-700">
                                {item.checked ? "✅" : "⬜"} {item.label}
                              </p>
                            ))}
                          </div>
                        )}

                      {sub.reviewer_comment && (
                        <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                          <strong>Комментарий проверяющего:</strong>{" "}
                          {sub.reviewer_comment}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Audit Log */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <History className="h-4 w-4" />
                  История изменений
                </CardTitle>
              </CardHeader>
              <CardContent>
                {auditLogs.length === 0 ? (
                  <p className="text-sm text-slate-500">Записей пока нет</p>
                ) : (
                  <div className="space-y-2.5">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs last:border-none"
                      >
                        <div>
                          <span className="font-medium text-slate-900">
                            {AUDIT_ACTION_LABELS[log.action] || log.action}
                          </span>
                          {log.user_name && (
                            <span className="text-slate-500">
                              {" "}
                              — {log.user_name}
                            </span>
                          )}
                        </div>
                        <span className="text-slate-400">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </StateWrapper>

      <Lightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
