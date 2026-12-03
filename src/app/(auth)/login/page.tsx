import Link from "next/link";
import { AuthForm } from "@/features/auth/components/auth-form";
import { LocalMailNotice } from "@/features/auth/components/local-mail-notice";
import { redirect } from "next/navigation";
import { isDemoMode } from "@/features/demo/mode";

export const metadata = { title: "Вход" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; verified?: string }> }) {
  if (isDemoMode) redirect("/app/dashboard");
  const { error, verified } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">С возвращением</h1>
      <p className="mt-2 text-muted-foreground">Войдите, чтобы продолжить работу со сменами.</p>
      <div className="mt-8"><AuthForm mode="login" /></div>
      {verified && !error && <p role="status" className="mt-4">Почта подтверждена. Теперь можно войти.</p>}
      {error && <p role="alert" className="mt-4">{error === "legacy_confirmation" ? "Старая ссылка подтверждения больше не используется. Запросите новую ссылку в форме входа." : "Ссылка недействительна или истекла. Запросите новую ссылку в форме входа."}</p>}
      <Link className="mt-4 block text-sm underline" href="/forgot-password">Забыли пароль?</Link>
      <LocalMailNotice />
      <p className="mt-6 text-center text-sm text-muted-foreground">Нет аккаунта? <Link className="font-medium text-primary hover:underline" href="/register">Зарегистрироваться</Link></p>
    </>
  );
}
