import nodemailer from "nodemailer";
import { accountEmail } from "./templates";

export async function sendAccountEmail(to: string, url: string, kind: "verify" | "reset", id?:string) {
  const host = process.env.SMTP_HOST;
  const from = process.env.MAIL_FROM;
  if (!host || !from) throw new Error("Почтовая отправка не настроена");
  const port = Number(process.env.SMTP_PORT ?? "587");
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  if (process.env.NODE_ENV === "production" && local && process.env.ALLOW_LOCAL_MAIL !== "1") throw new Error("Локальная почта разрешена только для разработки");
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: !local && port !== 465, connectionTimeout:10000,socketTimeout:20000, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined });
  const message = accountEmail(kind, url);
  try{await transport.sendMail({ from, to, ...message, ...(id?{messageId:`<${id}@smenaos>`}:{}) });}finally{transport.close();}
}
