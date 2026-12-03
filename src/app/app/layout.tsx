import Link from "next/link";
import { LogOut } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { requireWorkspace } from "@/features/workspace/queries";
import { switchBusiness } from "@/features/workspace/actions";
import { isDemoMode } from "@/features/demo/mode";
import { DemoProvider } from "@/features/demo/store";
import { MobileNav } from "@/components/layout/mobile-nav";
import { WorkspaceChrome } from "@/components/layout/workspace-chrome";
import chrome from "@/components/layout/workspace-chrome.module.scss";

export default async function ProductLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { business, memberships, member } = isDemoMode
    ? { business: { id: "demo", name: "Coffee Point", currency: "KGS" }, memberships: [], member: { role: "OWNER" } }
    : await requireWorkspace();

  return (
    <WorkspaceChrome>
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 lg:px-8">
          <Brand />
          {!isDemoMode && <form action={logout} className="sm:hidden"><Button aria-label="Выйти" size="icon" type="submit" variant="ghost" className="size-11"><LogOut /></Button></form>}
          <nav
            aria-label="Основная навигация"
            className="hidden flex-wrap items-center gap-1 sm:flex"
          >
            <Button asChild variant="ghost">
              <Link href="/app/dashboard">Обзор</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/app/shifts">Смены</Link>
            </Button>
            {member.role !== "EMPLOYEE" && (
              <Button asChild variant="ghost">
                <Link href="/app/products">Товары</Link>
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link href="/app/reports">Отчёты</Link>
            </Button>
            {member.role === "OWNER" && (
              <Button asChild variant="ghost">
                <Link href="/app/team">Команда и точки</Link>
              </Button>
            )}
            {!isDemoMode && <form action={logout}>
              <Button
                aria-label="Выйти"
                size="icon"
                type="submit"
                variant="ghost"
              >
                <LogOut />
              </Button>
            </form>}
          </nav>
        </div>
      </header>
      <div className={chrome.context}>
        <p className="text-sm text-muted-foreground">
          {isDemoMode && "Демо-режим · "}{business.name} ·{" "}
          {member.role === "OWNER"
            ? "Владелец"
            : member.role === "MANAGER"
              ? "Менеджер"
              : "Сотрудник"}{" "}
          · {business.currency}
        </p>
        {memberships.length > 1 && (
          <form action={switchBusiness} className="flex max-w-full gap-2">
            <select
              aria-label="Бизнес"
              className="min-w-0 rounded-md border bg-background px-2 text-sm"
              name="business_id"
              defaultValue={business.id}
            >
              {memberships.map((item) => (
                <option key={item.id} value={item.business_id}>
                  {item.businesses.name}
                </option>
              ))}
            </select>
            <Button size="sm">Перейти</Button>
          </form>
        )}
      </div>
      {isDemoMode ? <DemoProvider>{children}</DemoProvider> : children}
      <div className={chrome.mobileNavigation}><MobileNav showTeam={member.role === "OWNER"} showProducts={member.role !== "EMPLOYEE"} /></div>
    </WorkspaceChrome>
  );
}
