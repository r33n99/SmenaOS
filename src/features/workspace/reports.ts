import { z } from "zod";

const dateSchema = z.iso.date();

export function reportFilters(
  params: Record<string, string | string[] | undefined>,
) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bishkek",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const from =
    typeof params.from === "string" ? params.from : `${today.slice(0, 7)}-01`;
  const to = typeof params.to === "string" ? params.to : today;
  if (!dateSchema.safeParse(from).success || !dateSchema.safeParse(to).success)
    return { error: "Укажите корректные даты" } as const;
  const fromTime = new Date(`${from}T00:00:00+06:00`);
  const toTime = new Date(
    new Date(`${to}T00:00:00+06:00`).getTime() + 86400000,
  );
  if (
    fromTime >= toTime ||
    toTime.getTime() - fromTime.getTime() > 366 * 86400000
  )
    return {
      error: "Выберите период до 366 дней, начало не позже окончания",
    } as const;
  const location = typeof params.location === "string" ? params.location : "";
  if (location && !z.uuid().safeParse(location).success)
    return { error: "Некорректная точка" } as const;
  const page =
    typeof params.page === "string" && /^\d{1,4}$/.test(params.page)
      ? Math.max(1, Number(params.page))
      : 1;
  return {
    from,
    to,
    fromTime: fromTime.toISOString(),
    toTime: toTime.toISOString(),
    location,
    page,
    error: undefined,
  };
}

export function csvCell(value: string | number | null) {
  let content = value === null ? "" : String(value);
  if (typeof value === "string" && /^[\s]*[=+\-@]/.test(value))
    content = `'${content}`;
  return `"${content.replaceAll('"', '""')}"`;
}
