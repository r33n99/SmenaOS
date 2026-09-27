import Link from "next/link";
import { Brand } from "@/components/layout/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <Brand />
          <div className="mt-10">{children}</div>
          <p className="mt-8 text-center text-xs leading-5 text-muted-foreground">
            Продолжая, вы соглашаетесь с условиями использования SmenaOS.
          </p>
        </div>
      </section>
      <aside className="hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <p className="text-sm font-medium">SmenaOS для команды</p>
        <blockquote className="max-w-xl text-3xl font-medium leading-tight">
          «В конце дня цифры уже готовы. Не нужно сводить тетради и искать расхождения вручную»
        </blockquote>
        <Link className="text-sm underline underline-offset-4" href="/">Вернуться на главную</Link>
      </aside>
    </main>
  );
}
