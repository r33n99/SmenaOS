export function appOrigin() {
  const value = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) throw new Error("BETTER_AUTH_URL не настроен");
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || ["0.0.0.0", "::", "[::]"].includes(url.hostname) || url.username || url.password) throw new Error("Укажите доступный адрес приложения вместо адреса привязки сервера");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("Для production требуется HTTPS");
  return url.origin;
}
export function appUrl(path: string) { return new URL(path, appOrigin()); }
