"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, resetPassword, type AuthActionResult } from "../actions";
import styles from "./recovery-form.module.scss";

export function RecoveryForm({ token }: { token?: string }) {
  const [result, setResult] = useState<AuthActionResult | null>(null);
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    start(async () => setResult(token ? await resetPassword({ ...fields, token }) : await requestPasswordReset(String(fields.email))));
  }
  return <form onSubmit={submit} className={styles.form}><fieldset disabled={pending}>
    {token ? <><div><Label htmlFor="new-password">Новый пароль</Label><Input id="new-password" name="password" type="password" minLength={8} maxLength={72} autoComplete="new-password" required /></div><div><Label htmlFor="repeat-password">Повторите пароль</Label><Input id="repeat-password" name="confirmPassword" type="password" minLength={8} maxLength={72} autoComplete="new-password" required /></div></> : <div><Label htmlFor="reset-email">Email</Label><Input id="reset-email" name="email" type="email" autoComplete="email" required /></div>}
    <Button type="submit">{pending ? "Отправляем…" : token ? "Сохранить пароль" : "Отправить ссылку"}</Button>
  </fieldset>{result && <p role={result.status === "error" ? "alert" : "status"}>{result.message}</p>}<Link href="/login">Войти</Link></form>;
}
