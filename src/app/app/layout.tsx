import Link from "next/link";
import { LogOut } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { requireUser } from "@/lib/auth/require-user";

export default async function ProductLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <div className="min-h-screen bg-muted/35">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
          <Brand />
          <nav className="flex items-center gap-1">
            <Button asChild variant="ghost"><Link href="/app/dashboard">Обзор</Link></Button>
            <form action={logout}><Button aria-label="Выйти" size="icon" type="submit" variant="ghost"><LogOut /></Button></form>
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
