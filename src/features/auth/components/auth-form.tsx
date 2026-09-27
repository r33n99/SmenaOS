"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, register, type AuthActionResult } from "@/features/auth/actions";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@/features/auth/schemas";

type Props = { mode: "login" | "register" };

export function AuthForm({ mode }: Props) {
  const isRegister = mode === "register";
  const [result, setResult] = useState<AuthActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const form = useForm<LoginInput | RegisterInput>({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: isRegister
      ? { fullName: "", email: "", password: "", confirmPassword: "" }
      : { email: "", password: "" },
  });

  const onSubmit = (values: LoginInput | RegisterInput) => {
    setResult(null);
    startTransition(async () => {
      const actionResult = isRegister ? await register(values) : await login(values);
      setResult(actionResult);
    });
  };

  return (
    <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      {isRegister && (
        <Field id="fullName" label="Имя" error={"fullName" in form.formState.errors ? form.formState.errors.fullName?.message : undefined}>
          <Input autoComplete="name" id="fullName" {...form.register("fullName" as const)} />
        </Field>
      )}
      <Field id="email" label="Email" error={form.formState.errors.email?.message}>
        <Input autoComplete="email" id="email" inputMode="email" type="email" {...form.register("email")} />
      </Field>
      <Field id="password" label="Пароль" error={form.formState.errors.password?.message}>
        <Input autoComplete={isRegister ? "new-password" : "current-password"} id="password" type="password" {...form.register("password")} />
      </Field>
      {isRegister && (
        <Field id="confirmPassword" label="Повторите пароль" error={"confirmPassword" in form.formState.errors ? form.formState.errors.confirmPassword?.message : undefined}>
          <Input autoComplete="new-password" id="confirmPassword" type="password" {...form.register("confirmPassword" as const)} />
        </Field>
      )}

      {result && (
        <Alert variant={result.status === "error" ? "destructive" : "default"}>
          {result.status === "error" ? <AlertCircle /> : <CheckCircle2 />}
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      )}

      <Button className="w-full" disabled={isPending} size="lg" type="submit">
        {isPending && <Loader2 className="animate-spin" />}
        {isRegister ? "Создать аккаунт" : "Войти"}
      </Button>
    </form>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
