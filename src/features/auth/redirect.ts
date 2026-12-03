export function safeNextPath(value: string | null) {
  if (!value?.startsWith("/") || value.includes("\\")) return "/onboarding";
  const base = "https://smenaos.invalid";
  try {
    const target = new URL(value, base);
    return target.origin === base && !target.pathname.startsWith("//")
      ? `${target.pathname}${target.search}${target.hash}`
      : "/onboarding";
  } catch {
    return "/onboarding";
  }
}
