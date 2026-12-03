import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/features/demo/mode";

export function MarketingHeader() {
  return (
    <header className="border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
        <Brand />
        <nav className="flex items-center gap-2" aria-label="Основная навигация">
          <Button asChild variant="ghost"><Link href="/pricing">Тарифы</Link></Button>
          <Button asChild variant="ghost"><Link href={isDemoMode ? "/app/dashboard" : "/login"}>{isDemoMode ? "Посмотреть демо" : "Войти"}</Link></Button>
          <Button asChild className="hidden sm:inline-flex"><Link href={isDemoMode ? "/app/dashboard" : "/register"}>{isDemoMode ? "Открыть кабинет" : "Попробовать"}</Link></Button>
        </nav>
      </div>
    </header>
  );
}
