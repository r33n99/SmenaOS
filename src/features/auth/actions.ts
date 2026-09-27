"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loginSchema, registerSchema } from "@/features/auth/schemas";

export type AuthActionResult =
  | { status: "error"; message: string }
  | { status: "success"; message: string };

function authErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("invalid login")) return "Неверный email или пароль";
  if (normalized.includes("already registered")) return "Аккаунт с этим email уже существует";
  if (normalized.includes("rate limit")) return "Слишком много попыток. Попробуйте позже";
  return "Не удалось выполнить вход. Попробуйте ещё раз";
}

export async function login(input: unknown): Promise<AuthActionResult | never> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) return { status: "error", message: authErrorMessage(error.message) };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "Не удалось выполнить вход" };
  }

  redirect("/app/dashboard");
}

export async function register(input: unknown): Promise<AuthActionResult | never> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };

  try {
    const headerStore = await headers();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? headerStore.get("origin") ?? "http://localhost:3000";
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { full_name: parsed.data.fullName },
        emailRedirectTo: `${siteUrl}/auth/callback?next=/onboarding`,
      },
    });

    if (error) return { status: "error", message: authErrorMessage(error.message) };
    if (!data.session) {
      return { status: "success", message: "Проверьте почту и подтвердите регистрацию" };
    }
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "Не удалось создать аккаунт" };
  }

  redirect("/onboarding");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
