import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center"><p className="text-sm font-medium text-primary">404</p><h1 className="text-3xl font-semibold">Страница не найдена</h1><Button asChild><Link href="/">На главную</Link></Button></main>;
}
