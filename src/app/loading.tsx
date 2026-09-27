import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <main className="mx-auto max-w-7xl space-y-4 px-5 py-16"><Skeleton className="h-8 w-52" /><Skeleton className="h-32 w-full" /></main>;
}
