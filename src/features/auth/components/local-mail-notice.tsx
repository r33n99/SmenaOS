import styles from "./auth-page.module.scss";

export function LocalMailNotice() {
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1"].includes(process.env.SMTP_HOST ?? "")) return null;
  return <aside className={styles.mailNotice}><p>Письма сейчас доступны в локальном ящике. На обычную почту они не отправляются.</p><a href="http://localhost:8025" target="_blank" rel="noreferrer">Открыть письма</a></aside>;
}
