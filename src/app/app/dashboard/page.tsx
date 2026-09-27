import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Обзор" };

export default function DashboardPage() {
  return (
    <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
      <p className="text-sm font-medium text-primary">SmenaOS</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Рабочее пространство готово</h1>
      <p className="mt-2 text-muted-foreground">Создайте бизнес и первую точку на следующем этапе onboarding.</p>
      <Card className="mt-8 max-w-xl">
        <CardHeader><CardTitle>Phase 1 завершает фундамент</CardTitle></CardHeader>
        <CardContent className="text-sm leading-6 text-muted-foreground">Авторизация, защищённые маршруты, UI-токены и multi-tenant схема готовы к подключению onboarding.</CardContent>
      </Card>
    </main>
  );
}
