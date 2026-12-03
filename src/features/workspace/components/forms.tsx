"use client";

import { useActionState, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  acceptInvitation,
  addExpense,
  addLocation,
  addSale,
  closeShift,
  createProduct,
  createWorkspace,
  deactivateMember,
  inviteEmployee,
  openShift,
  type ActionState,
} from "../actions";

const selectClass = "h-11 w-full rounded-md border bg-background px-3 text-sm";
type Location = { id: string; name: string };
type FormAction = (
  previous: ActionState,
  form: FormData,
) => Promise<ActionState>;

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="min-h-11 w-full" disabled={pending}>
      {pending ? "Сохраняем…" : children}
    </Button>
  );
}

function ActionForm({
  action,
  children,
  label,
  initialKey = "",
}: {
  action: FormAction;
  children: React.ReactNode;
  label: string;
  initialKey?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {
    message: "",
    key: initialKey,
  });
  return (
    <div className="space-y-4">
      <form action={formAction} key={state.key} className="space-y-4">
        <fieldset disabled={pending} className="space-y-4 disabled:opacity-70">
          {initialKey && (
            <input
              type="hidden"
              name="idempotency_key"
              value={state.key || initialKey}
            />
          )}
          {children}
        </fieldset>
        <Submit>{label}</Submit>
      </form>
      {state.message && (
        <p
          role={state.error ? "alert" : "status"}
          className={`rounded-lg p-3 text-sm ${state.error ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
        >
          {state.message}
        </p>
      )}
      {state.token && (
        <div className="rounded-lg border p-3 text-sm">
          <p>
            Код действует 7 дней. Сотруднику нужно зарегистрироваться с
            указанным email и ввести код на странице «Подключиться».
          </p>
          <code className="mt-3 block break-all select-all rounded bg-muted p-2">
            {state.token}
          </code>
        </div>
      )}
    </div>
  );
}

function Field({
  name,
  label,
  type = "text",
  required = true,
  maxLength,
  placeholder,
  step,
  min,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  step?: string;
  min?: string;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        className="h-11"
        id={id}
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        step={step}
        min={min}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}

function Amount({ label }: { label: string }) {
  const id = useId();
  const [value, setValue] = useState("");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        className="h-12 text-lg"
        id={id}
        name="amount"
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        max="9999999999.99"
        required
        placeholder="0.00"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}

function LocationSelect({ locations }: { locations: Location[] }) {
  const id = useId();
  const [value, setValue] = useState(locations[0]?.id ?? "");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Точка</Label>
      <select
        className={selectClass}
        id={id}
        name="location_id"
        required
        value={value}
        onChange={(event) => setValue(event.target.value)}
      >
        {locations.map((location) => (
          <option value={location.id} key={location.id}>
            {location.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function WorkspaceForm() {
  return (
    <ActionForm action={createWorkspace} label="Создать бизнес">
      <Field
        name="name"
        label="Название бизнеса"
        maxLength={120}
        placeholder="Например, кофейня Утро"
      />
      <Field
        name="location"
        label="Первая точка"
        maxLength={120}
        placeholder="Например, Центр"
      />
      <div className="space-y-2">
        <Label htmlFor="currency">Валюта</Label>
        <select id="currency" name="currency" className={selectClass}>
          <option value="KGS">KGS — кыргызский сом</option>
          <option value="KZT">KZT — тенге</option>
          <option value="USD">USD — доллар</option>
          <option value="RUB">RUB — рубль</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground">
        Время отчётов: Бишкек (UTC+6). Валюта применяется ко всем операциям
        бизнеса.
      </p>
    </ActionForm>
  );
}

export function JoinForm() {
  return (
    <ActionForm action={acceptInvitation} label="Подключиться">
      <Field
        name="token"
        label="Код приглашения"
        placeholder="Код от владельца"
        maxLength={36}
      />
    </ActionForm>
  );
}

export function OpenShiftForm({ locations }: { locations: Location[] }) {
  return (
    <ActionForm action={openShift} label="Открыть смену">
      <LocationSelect locations={locations} />
      <Amount label="Наличные в кассе на начало" />
    </ActionForm>
  );
}

export function TransactionForm({
  shiftId,
  kind,
  initialKey,
}: {
  shiftId: string;
  kind: "sale" | "expense";
  initialKey: string;
}) {
  const expense = kind === "expense";
  return (
    <ActionForm
      action={expense ? addExpense : addSale}
      label={expense ? "Записать расход" : "Записать продажу"}
      initialKey={initialKey}
    >
      <input type="hidden" name="shift_id" value={shiftId} />
      <Amount label={expense ? "Сумма расхода" : "Сумма продажи"} />
      <PaymentSelect expense={expense} />
      <Field
        name="notes"
        label={expense ? "Назначение расхода" : "Комментарий (необязательно)"}
        required={expense}
        maxLength={expense ? 160 : 500}
      />
    </ActionForm>
  );
}

function PaymentSelect({ expense }: { expense: boolean }) {
  const id = useId();
  const [value, setValue] = useState("CASH");
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Способ оплаты</Label>
      <select
        className={selectClass}
        id={id}
        name="payment_method"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      >
        <option value="CASH">Наличные</option>
        <option value="CARD">Карта</option>
        {!expense && <option value="OTHER">Перевод / другое</option>}
      </select>
    </div>
  );
}

export function CloseShiftForm({ shiftId }: { shiftId: string }) {
  return (
    <ActionForm action={closeShift} label="Закрыть смену">
      <input type="hidden" name="shift_id" value={shiftId} />
      <Amount label="Наличные в кассе по факту" />
      <Field
        name="notes"
        label="Комментарий / причина расхождения"
        required={false}
        maxLength={500}
      />
      <p className="text-xs text-muted-foreground">
        Пересчитайте наличные. При расхождении нужен комментарий. После закрытия
        операции изменить нельзя.
      </p>
    </ActionForm>
  );
}

export function LocationForm() {
  return (
    <ActionForm action={addLocation} label="Добавить точку">
      <Field name="name" label="Название точки" maxLength={120} />
      <Field
        name="address"
        label="Адрес (необязательно)"
        required={false}
        maxLength={300}
      />
    </ActionForm>
  );
}

export function ProductForm() {
  return <ActionForm action={createProduct} label="Добавить товар">
    <Field name="name" label="Название товара" maxLength={160} />
    <Field name="price" label="Цена" type="number" step="0.01" min="0.01" />
    <div className="space-y-2"><Label htmlFor="product-category">Категория</Label><select id="product-category" name="category" className="h-11 w-full rounded-md border bg-background px-3 text-sm"><option>Кофе</option><option>Еда</option><option>Напитки</option><option>Другое</option></select></div>
    <Field name="image_url" label="Ссылка на фото (необязательно)" type="url" required={false} placeholder="https://…" />
  </ActionForm>;
}

export function InvitationForm({ locations }: { locations: Location[] }) {
  return (
    <ActionForm action={inviteEmployee} label="Создать приглашение">
      <Field
        name="email"
        label="Email сотрудника"
        type="email"
        maxLength={254}
      />
      <LocationSelect locations={locations} />
    </ActionForm>
  );
}

export function DeactivateForm({ memberId }: { memberId: string }) {
  return (
    <ActionForm action={deactivateMember} label="Отключить доступ">
      <input type="hidden" name="member_id" value={memberId} />
    </ActionForm>
  );
}
