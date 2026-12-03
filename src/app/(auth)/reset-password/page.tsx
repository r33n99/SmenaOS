import Link from "next/link";
import { RecoveryForm } from "@/features/auth/components/recovery-form";
import styles from "@/features/auth/components/auth-page.module.scss";
export const metadata = { title: "Новый пароль" };
export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  if (!token || error) return <><h1 className={styles.title}>Ссылка недействительна</h1><Link href="/forgot-password" className={styles.link}>Запросить новую ссылку</Link></>;
  return <><h1 className={styles.title}>Новый пароль</h1><RecoveryForm token={token} /></>;
}
