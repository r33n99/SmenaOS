import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { Providers } from "@/app/providers";

const geist = Geist({ subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: {
    default: "SmenaOS — закрывайте смену за минуты",
    template: "%s — SmenaOS",
  },
  description:
    "Продажи, расходы, касса и пересменка в одной простой системе для малого бизнеса.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body className={`${geist.className} min-h-screen antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
