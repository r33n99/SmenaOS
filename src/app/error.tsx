"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center"><h1 className="text-2xl font-semibold">Что-то пошло не так</h1><p className="text-muted-foreground">Попробуйте повторить запрос.</p><Button onClick={reset}>Повторить</Button></main>;
}
