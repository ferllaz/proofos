import * as React from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface StateWrapperProps {
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  children: React.ReactNode;
}

export function StateWrapper({
  isLoading,
  isError,
  errorMessage = "Не удалось загрузить данные",
  onRetry,
  isEmpty = false,
  emptyTitle = "Пока пусто",
  emptyDescription = "Нет данных для отображения",
  emptyAction,
  children,
}: StateWrapperProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 p-8 text-center">
        <AlertCircle className="mb-3 h-10 w-10 text-red-500" />
        <p className="mb-4 text-sm font-medium text-red-800">{errorMessage}</p>
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Повторить
          </Button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <Inbox className="mb-3 h-10 w-10 text-slate-400" />
        <h3 className="text-base font-semibold text-slate-900">{emptyTitle}</h3>
        <p className="mt-1 text-sm text-slate-500">{emptyDescription}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  return <>{children}</>;
}
