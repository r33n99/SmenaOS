"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/server/auth";
import { appUrl } from "@/server/config";
import { loginSchema, registerSchema } from "./schemas";
import { authErrorMessage } from "./errors";
import { limitAuthAction, AuthRateLimitError } from "@/server/auth/rate-limit";

export type AuthActionResult = { status: "error" | "success"; message: string };
function failure(error: unknown): AuthActionResult {
  if (error instanceof AuthRateLimitError) return { status: "error", message: "Слишком много попыток. Подождите минуту и повторите." };
  const code = error instanceof APIError ? error.body?.code ?? "" : "";
  return { status: "error", message: authErrorMessage(code) };
}
export async function login(input: unknown): Promise<AuthActionResult | never> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
  try { await limitAuthAction("login", parsed.data.email); await auth.api.signInEmail({ body: { ...parsed.data, callbackURL: appUrl("/login?verified=1").href }, headers: await headers() }); }
  catch (error) { return failure(error); }
  redirect("/app");
}
export async function register(input: unknown): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
  try {
    await limitAuthAction("register", parsed.data.email, 3);
    await auth.api.signUpEmail({ body: { name: parsed.data.fullName, email: parsed.data.email, password: parsed.data.password, callbackURL: appUrl("/login?verified=1").href }, headers: await headers() });
    return { status: "success", message: "Проверьте почту и подтвердите регистрацию." };
  } catch (error) { return failure(error); }
}
export async function resendConfirmation(email: string): Promise<AuthActionResult> {
  if (!z.email().safeParse(email).success) return { status: "error", message: "Укажите email в форме входа" };
  try { await limitAuthAction("confirm", email, 3); await auth.api.sendVerificationEmail({ body: { email, callbackURL: appUrl("/login?verified=1").href }, headers: await headers() }); }
  catch (error) { return failure(error); }
  return { status: "success", message: "Если адрес зарегистрирован, ссылка подтверждения отправлена." };
}
export async function requestPasswordReset(email: string): Promise<AuthActionResult> {
  if (!z.email().safeParse(email).success) return { status: "error", message: "Введите корректный email" };
  try { await limitAuthAction("request-reset", email, 3); await auth.api.requestPasswordReset({ body: { email, redirectTo: appUrl("/reset-password").href }, headers: await headers() }); }
  catch (error) { return failure(error); }
  return { status: "success", message: "Если адрес зарегистрирован, письмо для сброса пароля отправлено." };
}
export async function resetPassword(input: unknown): Promise<AuthActionResult> {
  const parsed = z.object({ token: z.string().min(1), password: z.string().min(8).max(72), confirmPassword: z.string() }).refine(value => value.password === value.confirmPassword, "Пароли не совпадают").safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
  try { await limitAuthAction("reset", parsed.data.token); await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password }, headers: await headers() }); }
  catch (error) { return failure(error); }
  return { status: "success", message: "Пароль изменён. Войдите с новым паролем." };
}
export async function logout() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
