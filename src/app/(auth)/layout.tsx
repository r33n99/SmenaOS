import { Brand } from "@/components/layout/brand";
import styles from "@/features/auth/components/auth-layout.module.scss";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.layout}>
      <section className={styles.section}>
        <div className={styles.content}>
          <Brand />
          <div className={styles.body}>{children}</div>
        </div>
      </section>
    </main>
  );
}
