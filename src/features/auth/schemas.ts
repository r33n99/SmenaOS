import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Введите корректный email"),
  password: z.string().min(1, "Введите пароль"),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Укажите имя").max(100, "Имя слишком длинное"),
    email: z.email("Введите корректный email"),
    password: z.string().min(8, "Минимум 8 символов").max(72, "Максимум 72 символа"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Пароли не совпадают",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
