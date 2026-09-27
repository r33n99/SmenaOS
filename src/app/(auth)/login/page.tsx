import Link from "next/link";
import { AuthForm } from "@/features/auth/components/auth-form";

export const metadata = { title: "Вход" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">С возвращением</h1>
      <p className="mt-2 text-muted-foreground">Войдите, чтобы продолжить работу со сменами.</p>
      <div className="mt-8"><AuthForm mode="login" /></div>
      <p className="mt-6 text-center text-sm text-muted-foreground">Нет аккаунта? <Link className="font-medium text-primary hover:underline" href="/register">Зарегистрироваться</Link></p>
    </>
  );
}
