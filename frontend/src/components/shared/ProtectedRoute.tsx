import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { fetchMe } from "@/api/auth";
import { getStoredTokens } from "@/api/client";
import { Skeleton } from "@/components/ui/skeleton";
import type { UserRole } from "@/types";

export function ProtectedRoute({
  allowedRoles,
}: {
  allowedRoles?: UserRole[];
}) {
  const location = useLocation();
  const { access } = getStoredTokens();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    enabled: Boolean(access),
    retry: false,
  });

  if (!access || isError) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(data.user.role)) {
    const fallback = data.user.role === "WORKER" ? "/tasks" : "/dashboard";
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
}
