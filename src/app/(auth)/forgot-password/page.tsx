import { RecoveryForm } from "@/features/auth/components/recovery-form";
import { LocalMailNotice } from "@/features/auth/components/local-mail-notice";
import styles from "@/features/auth/components/auth-page.module.scss";
export const metadata = { title: "Сброс пароля" };
export default function ForgotPassword() { return <><h1 className={styles.title}>Сброс пароля</h1><RecoveryForm /><LocalMailNotice /></>; }
