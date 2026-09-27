import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";

export const metadata = { title: "Настройка бизнеса" };

export default async function OnboardingPage() {
  await requireUser();
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <Card className="w-full max-w-xl">
        <CardHeader><p className="text-sm font-medium text-primary">Шаг 1 из 4</p><CardTitle className="text-2xl">Настройка бизнеса</CardTitle></CardHeader>
        <CardContent className="text-muted-foreground">Мастер создания бизнеса, точки и валюты будет реализован в Phase 2.</CardContent>
      </Card>
    </main>
  );
}
