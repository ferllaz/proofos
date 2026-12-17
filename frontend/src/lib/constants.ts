import type { TaskStatus, UserRole } from "@/types";

export const TASK_STATUS_CONFIG: Record<
  TaskStatus,
  { label: string; className: string }
> = {
  TODO: {
    label: "К выполнению",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
  IN_PROGRESS: {
    label: "В работе",
    className: "bg-blue-100 text-blue-800 border-blue-300",
  },
  IN_REVIEW: {
    label: "На проверке",
    className: "bg-amber-100 text-amber-800 border-amber-300",
  },
  REWORK: {
    label: "На доработке",
    className: "bg-orange-100 text-orange-800 border-orange-300",
  },
  DONE: {
    label: "Принято",
    className: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Администратор",
  MANAGER: "Руководитель",
  WORKER: "Исполнитель",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  TASK_CREATED: "Задача создана",
  TASK_ASSIGNED: "Назначен исполнитель",
  TASK_STATUS_CHANGED: "Изменён статус",
  PROOF_SUBMITTED: "Отправлены доказательства",
  PROOF_APPROVED: "Работа принята",
  PROOF_REJECTED: "Отправлено на доработку",
};
