import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { registerCompany } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extractApiErrorMessage } from "@/lib/utils";

const registerSchema = z.object({
  company_name: z.string().min(2, "Минимум 2 символа"),
  name: z.string().min(2, "Минимум 2 символа"),
  email: z.string().email("Введите корректный email"),
  phone: z.string().optional(),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов"),
});

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const mutation = useMutation({
    mutationFn: registerCompany,
    onSuccess: (session) => {
      queryClient.setQueryData(["me"], {
        user: session.user,
        company: session.company,
      });
      navigate("/dashboard", { replace: true });
    },
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Регистрация компании</CardTitle>
          <p className="text-sm text-slate-500">
            Создайте рабочее пространство ProofOS
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => mutation.mutate(values))}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="company_name">Название компании</Label>
              <Input
                id="company_name"
                placeholder="ООО СтройСервис"
                {...register("company_name")}
              />
              {errors.company_name && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.company_name.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="name">Ваше имя</Label>
              <Input
                id="name"
                placeholder="Алексей Иванов"
                {...register("name")}
              />
              {errors.name && (
                <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@company.ru"
                {...register("email")}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="phone">Телефон (необязательно)</Label>
              <Input
                id="phone"
                placeholder="+7 999 123-45-67"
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
                {extractApiErrorMessage(mutation.error, "Ошибка регистрации")}
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Создаём..." : "Создать компанию"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-600">
            Уже зарегистрированы?{" "}
            <Link to="/login" className="font-medium text-slate-900 underline">
              Войти
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
