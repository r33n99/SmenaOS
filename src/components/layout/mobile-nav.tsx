"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesCombined, House, Package, ShoppingBasket, UsersRound } from "lucide-react";

export function MobileNav({ showTeam, showProducts }: { showTeam: boolean; showProducts: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/app/dashboard", label: "Обзор", icon: House },
    { href: "/app/shifts", label: "Касса", icon: ShoppingBasket },
    ...(showProducts ? [{ href: "/app/products", label: "Товары", icon: Package }] : []),
    { href: "/app/reports", label: "Отчёты", icon: ChartNoAxesCombined },
    ...(showTeam ? [{ href: "/app/team", label: "Команда", icon: UsersRound }] : []),
  ];
  return <nav aria-label="Навигация по кабинету" className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card/95 px-1 pt-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
    {items.map((item) => {
      const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
      return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
        className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium ${active ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}>
        <item.icon className="size-5" strokeWidth={active ? 2.5 : 2} />{item.label}
      </Link>;
    })}
  </nav>;
}
