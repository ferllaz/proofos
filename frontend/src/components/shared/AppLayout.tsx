import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { fetchMe, logoutUser } from "@/api/auth";
import { ROLE_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function AppLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["me"], queryFn: fetchMe });

  const user = data?.user;
  const company = data?.company;
  const isManager = user?.role === "ADMIN" || user?.role === "MANAGER";

  const navItems = isManager
    ? [
        { to: "/dashboard", label: "Дашборд", icon: LayoutDashboard },
        { to: "/projects", label: "Проекты", icon: FolderKanban },
        { to: "/tasks", label: "Задачи", icon: CheckSquare },
        { to: "/team", label: "Команда", icon: Users },
        { to: "/reports", label: "Отчёты", icon: BarChart3 },
      ]
    : [
        { to: "/tasks", label: "Мои задачи", icon: CheckSquare },
        { to: "/projects", label: "Проекты", icon: FolderKanban },
      ];

  const handleLogout = () => {
    logoutUser();
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <ShieldCheck className="h-6 w-6 text-slate-900" />
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900">ProofOS</p>
            <p className="truncate text-xs text-slate-500">{company?.name}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3">
            <p className="truncate text-sm font-medium text-slate-900">
              {user?.name}
            </p>
            <p className="text-xs text-slate-500">
              {user ? ROLE_LABELS[user.role] : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" />
            Выйти
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-slate-900" />
          <span className="font-bold text-slate-900">ProofOS</span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-slate-700 hover:bg-slate-100"
        >
          <LogOut className="h-4 w-4" />
          Выйти
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-8">
        <div className="mx-auto max-w-6xl p-4 md:p-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-slate-200 bg-white md:hidden">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                isActive ? "text-slate-900" : "text-slate-500"
              )
            }
          >
            <item.icon className="h-5 w-5" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
