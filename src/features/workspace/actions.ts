"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getMemberships, requireWorkspace } from "./queries";
import { databaseError } from "@/server/db/errors";
import { saveProductPhoto, PhotoError } from "@/server/workspace/photos";
import { AuthRateLimitError } from "@/server/auth/rate-limit-store";
import {
  closeShiftSchema,
  invitationSchema,
  openShiftSchema,
  productSaleSchema,
  productSchema,
  tokenSchema,
  transactionSchema,
  workspaceSchema,
} from "./schemas";

export type ActionState = {
  message: string;
  error?: boolean;
  key?: string;
  token?: string;
  uncertain?: boolean;
};

function failure(message: string, previous: ActionState): ActionState {
  return { message, error: true, key: previous.key };
}

function databaseMessage(error: { message: string; code?: string }) {
  const messages: Record<string, string> = {
    ACCESS_DENIED: "Нет доступа к этой операции",
    SHIFT_CLOSED: "Смена уже закрыта. Обновите страницу",
    INVALID_AMOUNT: "Проверьте сумму",
    INVALID_INPUT: "Проверьте заполненные поля",
    INSUFFICIENT_CASH: "В кассе недостаточно наличных для этой операции",
    DIFFERENCE_NOTE_REQUIRED:
      "При расхождении кассы укажите причину в комментарии",
    INVALID_INVITATION:
      "Приглашение недействительно, истекло или вы вошли с другим email",
    EMAIL_NOT_CONFIRMED: "Подтвердите email перед принятием приглашения",
    ALREADY_MEMBER: "Вы уже подключены к бизнесу. Перейдите в рабочий кабинет",
    MEMBER_HAS_OPEN_SHIFT:
      "Сначала закройте смену сотрудника, затем измените его доступ",
    IDEMPOTENCY_CONFLICT:
      "Эта операция уже записана с другими данными. Обновите страницу",
    INVALID_PRODUCT: "Товар больше не продаётся. Обновите страницу",
  };
  if (error.code === "23505")
    return "На этой точке или у вас уже есть открытая смена. Обновите страницу";
  return (
    messages[error.message] ?? "Не удалось сохранить данные. Попробуйте ещё раз"
  );
}

async function selectBusiness(id: string) {
  (await cookies()).set("smena-business", id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function switchBusiness(form: FormData) {
  const { memberships } = await getMemberships();
  const id = String(form.get("business_id"));
  if (!memberships.some((member) => member.business_id === id))
    throw new Error("Нет доступа к бизнесу");
  await selectBusiness(id);
  revalidatePath("/app", "layout");
  redirect("/app");
}

export async function createWorkspace(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store } = await getMemberships();
  const parsed = workspaceSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(parsed.error.issues[0].message, previous);
  let businessId: string;
  try {
    businessId = await store.createWorkspace(parsed.data.name, parsed.data.location, parsed.data.currency);
  } catch (error) {
    return failure(databaseMessage(databaseError(error)), previous);
  }
  await selectBusiness(businessId);
  revalidatePath("/app", "layout");
  redirect("/app");
}

async function command(
  action: "open" | "sale" | "expense" | "close",
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store, business } = await requireWorkspace();
  const schema =
    action === "open"
      ? openShiftSchema
      : action === "close"
        ? closeShiftSchema
        : transactionSchema;
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(parsed.error.issues[0].message, previous);
  if (
    action === "expense" &&
    (form.get("payment_method") === "OTHER" ||
      !String(form.get("notes") ?? "").trim() ||
      String(form.get("notes")).trim().length > 160)
  )
    return failure(
      "Укажите назначение расхода (до 160 символов) и способ оплаты",
      previous,
    );
  let id: string;
  try {
    id = await store.shiftCommand(business.id, action, { ...parsed.data, amount: parsed.data.amount.toFixed(2) });
  } catch (error) {
    return failure(
      databaseMessage(databaseError(error)),
      previous,
    );
  }
  revalidatePath("/app", "layout");
  if (action === "open") redirect(`/app/shifts/${id}`);
  return {
    message:
      action === "close"
        ? "Смена закрыта"
        : action === "sale"
          ? "Продажа записана"
          : "Расход записан",
    key: randomUUID(),
  };
}

export async function openShift(previous: ActionState, form: FormData) {
  return command("open", previous, form);
}
export async function addSale(previous: ActionState, form: FormData) {
  return command("sale", previous, form);
}
export async function addProductSale(previous: ActionState, form: FormData): Promise<ActionState> {
  let items: unknown;
  try { items = JSON.parse(String(form.get("items") ?? "")); }
  catch { return failure("Проверьте выбранные товары", previous); }
  const parsed = productSaleSchema.safeParse({
    shift_id: form.get("shift_id"),
    idempotency_key: form.get("idempotency_key"),
    payment_method: form.get("payment_method"),
    notes: String(form.get("notes") ?? ""),
    items,
  });
  if (!parsed.success) return failure(parsed.error.issues[0].message, previous);
  const { store, business } = await requireWorkspace();
  try {
    await store.recordSale(business.id, parsed.data.shift_id, parsed.data.items, parsed.data.payment_method, parsed.data.idempotency_key, parsed.data.notes);
  } catch (error) {
    const detail = databaseError(error);
    return { ...failure(detail.uncertain ? "Не удалось подтвердить запись. Повторите отправку этого чека" : databaseMessage(detail), previous), uncertain: detail.uncertain };
  }
  revalidatePath("/app", "layout");
  return { message: "Продажа записана", key: randomUUID() };
}
export async function addExpense(previous: ActionState, form: FormData) {
  return command("expense", previous, form);
}
export async function closeShift(previous: ActionState, form: FormData) {
  return command("close", previous, form);
}

export async function voidSale(previous: ActionState, form: FormData): Promise<ActionState> {
  const id = tokenSchema.safeParse(form.get("sale_id"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!id.success || reason.length < 2 || reason.length > 500)
    return failure("Укажите причину отмены: от 2 до 500 символов", previous);
  const { store, business } = await requireWorkspace();
  try { await store.voidSale(business.id, id.data, reason); }
  catch (error) { return failure(databaseMessage(databaseError(error)), previous); }
  revalidatePath("/app", "layout");
  return { message: "Продажа отменена" };
}

export async function deactivateMember(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store, business, member } = await requireWorkspace();
  if (member.role !== "OWNER") return failure("Нет доступа", previous);
  const parsed = tokenSchema.safeParse(form.get("member_id"));
  if (!parsed.success) return failure("Некорректный сотрудник", previous);
  try {
    await store.deactivate(business.id, parsed.data);
  } catch (error) {
    return failure(databaseMessage(databaseError(error)), previous);
  }
  revalidatePath("/app", "layout");
  return { message: "Доступ сотрудника отключён" };
}

export async function addLocation(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store, member, business } = await requireWorkspace();
  if (member.role !== "OWNER")
    return failure("Точки добавляет владелец", previous);
  const name = String(form.get("name") ?? "").trim();
  const address = String(form.get("address") ?? "").trim();
  if (name.length < 2 || name.length > 120 || address.length > 300)
    return failure("Название — от 2 до 120 символов, адрес — до 300", previous);
  try {
    await store.addLocation(business.id, name, address || null);
  } catch (error) {
    return failure(databaseMessage(databaseError(error)), previous);
  }
  revalidatePath("/app", "layout");
  return { message: "Точка добавлена", key: randomUUID() };
}

export async function createProduct(previous: ActionState, form: FormData): Promise<ActionState> {
  return saveCatalogProduct(previous,form);
}

export async function saveCatalogProduct(previous: ActionState, form: FormData): Promise<ActionState> {
  form.set("price",String(form.get("price")??"").trim().replace(",","."));
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure(parsed.error.issues[0].message, previous);
  const { store, business, member, userId } = await requireWorkspace();
  if (member.role === "EMPLOYEE") return failure("Товары добавляет владелец или менеджер", previous);
  const id=String(form.get("product_id")??"");
  if(id && (!tokenSchema.safeParse(id).success || !(await store.catalog(business.id)).some(product=>product.id===id)))return failure("Товар не найден",previous);
  let image=form.get("remove_photo")==="on" ? "" : parsed.data.image_url;
  try {
    const file=form.get("photo");
    if(file instanceof File && file.size) image=await saveProductPhoto(userId,business.id,file);
    if(id)await store.updateProduct(business.id,id,parsed.data.name,parsed.data.price,parsed.data.category,image || null);
    else await store.createProduct(business.id, parsed.data.name, parsed.data.price, parsed.data.category, image || null);
  } catch (error) {
    if(error instanceof PhotoError)return failure(error.message,previous);
    if(error instanceof AuthRateLimitError)return failure("Слишком много фото за минуту. Немного подождите",previous);
    return failure(databaseMessage(databaseError(error)), previous);
  }
  revalidatePath("/app", "layout");
  return { message: id ? "Товар сохранён" : "Товар добавлен", key: randomUUID() };
}

export async function setProductActive(previous:ActionState,form:FormData):Promise<ActionState> {
  const {store,business,member}=await requireWorkspace();
  if(member.role==="EMPLOYEE")return failure("Нет доступа",previous);
  const id=tokenSchema.safeParse(form.get("product_id"));
  if(!id.success || !["true","false"].includes(String(form.get("active"))))return failure("Проверьте товар",previous);
  const active=form.get("active")==="true";
  try{await store.setProductActive(business.id,id.data,active);}catch(error){return failure(databaseMessage(databaseError(error)),previous);}
  revalidatePath("/app","layout");
  return {message:active?"Товар снова продаётся":"Товар снят с продажи"};
}

export async function manageMember(previous:ActionState,form:FormData):Promise<ActionState> {
  const {store,business,member}=await requireWorkspace();
  if(member.role!=="OWNER")return failure("Нет доступа",previous);
  const id=tokenSchema.safeParse(form.get("member_id"));
  const locations=form.getAll("location_id").map(String);
  if(!id.success || !locations.length || locations.some(id=>!tokenSchema.safeParse(id).success))return failure("Выберите хотя бы одну точку",previous);
  try{await store.manageMember(business.id,id.data,form.get("active")==="on",locations);}catch(error){return failure(databaseMessage(databaseError(error)),previous);}
  revalidatePath("/app","layout");
  return {message:"Доступ сотрудника сохранён"};
}

export async function inviteEmployee(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store, business, member } = await requireWorkspace();
  if (member.role !== "OWNER")
    return failure("Сотрудников приглашает владелец", previous);
  const parsed = invitationSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Проверьте email и точку", previous);
  try {
    const data = await store.invite(business.id, parsed.data.email, parsed.data.location_id);
    revalidatePath("/app/team");
    return {
      message: "Приглашение создано. Передайте код сотруднику",
      token: data as string,
      key: randomUUID(),
    };
  } catch (error) {
    return failure(databaseMessage(databaseError(error)), previous);
  }
}

export async function acceptInvitation(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const { store } = await getMemberships();
  const parsed = tokenSchema.safeParse(String(form.get("token") ?? "").trim());
  if (!parsed.success)
    return failure("Введите корректный код приглашения", previous);
  let id: string;
  try {
    id = await store.acceptInvitation(parsed.data);
  } catch (error) {
    return failure(databaseMessage(databaseError(error)), previous);
  }
  await selectBusiness(id);
  revalidatePath("/app", "layout");
  redirect("/app");
}
