"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./workspace-chrome.module.scss";

export function WorkspaceChrome({ children }: { children: ReactNode }) {
  const cashier = /^\/app\/shifts\/[^/]+$/.test(usePathname());
  return <div className={`${styles.workspace} ${cashier ? styles.cashier : ""}`}>{children}</div>;
}

