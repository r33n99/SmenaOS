import Link from "next/link";
import { AuthForm } from "@/features/auth/components/auth-form";

export const metadata = { title: "Регистрация" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Создайте SmenaOS</h1>
      <p className="mt-2 text-muted-foreground">Первую точку настроим вместе за несколько минут.</p>
      <div className="mt-8"><AuthForm mode="register" /></div>
      <p className="mt-6 text-center text-sm text-muted-foreground">Уже есть аккаунт? <Link className="font-medium text-primary hover:underline" href="/login">Войти</Link></p>
    </>
  );
}
