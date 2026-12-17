import { Badge } from "@/components/ui/badge";
import { TASK_STATUS_CONFIG } from "@/lib/constants";
import type { TaskStatus } from "@/types";

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cfg = TASK_STATUS_CONFIG[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700 border-slate-300",
  };
  return <Badge className={cfg.className}>{cfg.label}</Badge>;
}
