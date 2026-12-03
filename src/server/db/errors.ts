export function databaseError(value: unknown): { message: string; code?: string; uncertain: boolean } {
  let current = value;
  for (let i = 0; i < 5 && current && typeof current === "object"; i++) {
    const error = current as { code?: string; message?: string; cause?: unknown };
    if (error.code && /^[0-9A-Z]{5}$/.test(error.code)) return { code: error.code, message: error.message ?? "", uncertain: error.code.startsWith("08") || error.code === "40003" };
    current = error.cause;
  }
  return { message: "", uncertain: true };
}
