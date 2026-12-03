import { NextResponse } from "next/server";
import { appUrl } from "@/server/config";

export async function GET() {
  return NextResponse.redirect(appUrl("/login?error=legacy_confirmation"));
}
