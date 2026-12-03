export function authErrorMessage(code: string) {
  const messages: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: "Неверный email или пароль",
    EMAIL_NOT_VERIFIED: "Подтвердите почту. Ниже можно запросить новую ссылку.",
    TOO_MANY_REQUESTS: "Слишком много попыток. Подождите минуту и повторите.",
    RATE_LIMITED: "Слишком много попыток. Подождите минуту и повторите.",
    INVALID_TOKEN: "Ссылка недействительна или уже использована. Запросите новую.",
    TOKEN_EXPIRED: "Срок действия ссылки истёк. Запросите новую.",
    PASSWORD_TOO_SHORT: "Пароль должен содержать минимум 8 символов",
  };
  return messages[code] ?? "Не удалось выполнить запрос. Попробуйте ещё раз.";
}
