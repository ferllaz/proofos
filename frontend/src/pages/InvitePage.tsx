import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { acceptInvite, fetchInviteInfo } from "@/api/auth";
import { StateWrapper } from "@/components/shared/StateWrapper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS } from "@/lib/constants";
import { extractApiErrorMessage } from "@/lib/utils";

const inviteSchema = z.object({
  name: z.string().min(2, "Минимум 2 символа"),
  email: z.string().email("Введите корректный email"),
  phone: z.string().optional(),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов"),
});

type InviteForm = z.infer<typeof inviteSchema>;

export function InvitePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const inviteQuery = useQuery({
    queryKey: ["invite", token],
    queryFn: () => fetchInviteInfo(token),
    enabled: Boolean(token),
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
  });

  const mutation = useMutation({
    mutationFn: (values: InviteForm) => acceptInvite(token, values),
    onSuccess: (session) => {
      queryClient.setQueryData(["me"], {
        user: session.user,
        company: session.company,
      });
      navigate(session.user.role === "WORKER" ? "/tasks" : "/dashboard", {
        replace: true,
      });
    },
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md">
        <StateWrapper
          isLoading={inviteQuery.isLoading}
          isError={inviteQuery.isError}
          errorMessage={extractApiErrorMessage(
            inviteQuery.error,
            "Приглашение недействительно или истекло"
          )}
          onRetry={() => inviteQuery.refetch()}
        >
          {inviteQuery.data && (
            <Card>
              <CardHeader className="text-center">
                <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl">
                  Приглашение в {inviteQuery.data.company_name}
                </CardTitle>
                <p className="text-sm text-slate-500">
                  Роль: {ROLE_LABELS[inviteQuery.data.role]}
                </p>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSubmit((values) => mutation.mutate(values))}
                  className="space-y-4"
                >
                  <div>
                    <Label htmlFor="name">Имя</Label>
                    <Input
                      id="name"
                      placeholder="Иван Петров"
                      {...register("name")}
                    />
                    {errors.name && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.name.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="worker@company.ru"
                      {...register("email")}
                    />
                    {errors.email && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.email.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="phone">Телефон</Label>
                    <Input
                      id="phone"
                      placeholder="+7 999 000-00-00"
                      {...register("phone")}
                    />
                  </div>

                  <div>
                    <Label htmlFor="password">Пароль</Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Минимум 8 символов"
                      {...register("password")}
                    />
                    {errors.password && (
                      <p className="mt-1 text-xs text-red-600">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  {mutation.isError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {extractApiErrorMessage(mutation.error)}
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={mutation.isPending}
                  >
                    {mutation.isPending
                      ? "Регистрация..."
                      : "Присоединиться к команде"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </StateWrapper>
      </div>
    </div>
  );
}
