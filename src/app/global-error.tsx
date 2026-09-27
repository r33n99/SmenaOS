"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ru">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="text-2xl font-semibold">SmenaOS временно недоступна</h1>
        <button className="rounded-lg bg-black px-4 py-2 text-white" onClick={reset}>Повторить</button>
      </body>
    </html>
  );
}
