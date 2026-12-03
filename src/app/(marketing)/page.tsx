import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock3, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { isDemoMode } from "@/features/demo/mode";

const steps = [
  { icon: Clock3, title: "Откройте смену", text: "Выберите точку и укажите сумму в кассе." },
  { icon: ReceiptText, title: "Фиксируйте продажи", text: "Выбирайте товары по фото, указывайте количество и способ оплаты." },
  { icon: CheckCircle2, title: "Получите отчёт", text: "SmenaOS посчитает кассу и покажет расхождение." },
];

export default function HomePage() {
  return (
    <main>
      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-28">
        <div className="flex flex-col justify-center">
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Продажи и касса по сменам
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
            Продажи, расходы, касса и пересменка — в одной понятной системе для магазинов,
            кофеен и сервисных точек.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href={isDemoMode ? "/app/dashboard" : "/register"}>{isDemoMode ? "Посмотреть демо" : "Попробовать бесплатно"} <ArrowRight /></Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#how-it-works">Как это работает</Link>
            </Button>
          </div>
        </div>

        <Card aria-label="Пример экрана владельца с вымышленными данными" className="overflow-hidden border-primary/15 bg-card shadow-2xl shadow-primary/10">
          <CardContent className="p-0">
            <p className="border-b bg-muted/40 px-6 py-2 text-xs text-muted-foreground">Пример экрана · данные вымышленные</p>
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <p className="text-sm text-muted-foreground">Сегодня · Coffee Point</p>
                <p className="font-semibold">Обзор бизнеса</p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">2 смены открыты</span>
            </div>
            <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3">
              {[
                ["Выручка", "42 680 сом"],
                ["Продаж", "86"],
                ["Средний чек", "496 сом"],
              ].map(([label, value]) => (
                <div className="bg-card p-5" key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-2 text-xl font-semibold">{value}</p>
                </div>
              ))}
            </div>
            <div className="space-y-3 p-6">
              <p className="text-sm font-medium">Активные смены</p>
              {[["Алина", "Центр", "18 240 сом"], ["Данияр", "Asia Mall", "24 440 сом"]].map(([name, location, amount]) => (
                <div className="flex items-center justify-between rounded-lg border p-4" key={name}>
                  <div><p className="font-medium">{name}</p><p className="text-sm text-muted-foreground">{location}</p></div>
                  <p className="font-semibold tabular-nums">{amount}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="border-y bg-card" id="how-it-works">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
          <p className="text-sm font-semibold text-primary">Как это работает</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">От открытия до готового отчёта</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((step) => (
              <Card key={step.title}>
                <CardContent className="p-6">
                  <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary"><step.icon /></div>
                  <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
