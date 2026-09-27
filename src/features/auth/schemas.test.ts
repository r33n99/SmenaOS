import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/features/auth/schemas";

describe("auth schemas", () => {
  it("accepts a valid login", () => {
    expect(loginSchema.safeParse({ email: "owner@example.com", password: "secret" }).success).toBe(true);
  });

  it("rejects an invalid email", () => {
    expect(loginSchema.safeParse({ email: "owner", password: "secret" }).success).toBe(false);
  });

  it("requires a strong enough matching password", () => {
    const input = { fullName: "Алина", email: "alina@example.com", password: "password123", confirmPassword: "password123" };
    expect(registerSchema.safeParse(input).success).toBe(true);
    expect(registerSchema.safeParse({ ...input, confirmPassword: "different" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, password: "short", confirmPassword: "short" }).success).toBe(false);
  });
});
