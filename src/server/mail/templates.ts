import juice from "juice";
import { emailStyle } from "./email-style";

function escape(value: string) { return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!); }
export function accountEmail(kind: "verify" | "reset", url: string) {
  const verify = kind === "verify";
  const title = verify ? "Подтвердите почту" : "Сброс пароля";
  const action = verify ? "Подтвердить почту" : "Задать новый пароль";
  const message = verify ? "Подтвердите адрес, чтобы войти и настроить свой бизнес в SmenaOS. Ссылка действует сутки." : "Вы запросили смену пароля в SmenaOS. Ссылка действует один час.";
  const safeUrl = escape(url);
  return {
    subject: `${title} — SmenaOS`,
    text: `SmenaOS\n\n${title}\n${message}\n\n${action}: ${url}\n\nЕсли вы не отправляли запрос, проигнорируйте это письмо.`,
    html: juice(`<!doctype html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} — SmenaOS</title><style>${emailStyle}</style></head><body><table class="outer" role="presentation"><tr><td class="gutter"><table class="letter" role="presentation"><tr><td class="brand">SmenaOS</td></tr><tr><td class="content"><h1>${title}</h1><p class="message">${message}</p><a class="action" target="_top" href="${safeUrl}">${action}</a><p class="notice">Если вы не отправляли запрос, проигнорируйте это письмо.</p></td></tr><tr><td class="fallback">Если кнопка не открывается, скопируйте ссылку:<br><a target="_top" href="${safeUrl}">${safeUrl}</a></td></tr></table></td></tr></table></body></html>`),
  };
}
