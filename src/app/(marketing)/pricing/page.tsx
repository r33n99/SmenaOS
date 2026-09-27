import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const metadata = { title: "Тарифы" };

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-20 text-center lg:px-8">
      <p className="text-sm font-semibold text-primary">Прозрачный старт</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Один простой тариф для MVP</h1>
      <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Начните бесплатно. Цена финального тарифа будет объявлена до публичного запуска.</p>
      <Card className="mx-auto mt-10 max-w-md text-left">
        <CardHeader><CardTitle>Ранний доступ</CardTitle><p className="text-3xl font-semibold">Бесплатно</p></CardHeader>
        <CardContent className="space-y-4">
          {["Точки и сотрудники", "Продажи и расходы", "Закрытие смены", "Отчёты владельца"].map((item) => (
            <div className="flex gap-3 text-sm" key={item}><Check className="h-5 w-5 text-primary" />{item}</div>
          ))}
          <Button asChild className="mt-4 w-full" size="lg"><Link href="/register">Создать аккаунт</Link></Button>
        </CardContent>
      </Card>
    </main>
  );
}
