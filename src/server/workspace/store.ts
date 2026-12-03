import { sql } from "drizzle-orm";
import { userQuery } from "../db";
import type { ShiftReport } from "@/features/workspace/schemas";

type Method = "CASH" | "CARD" | "OTHER";
export type Membership = { id: string; business_id: string; role: "OWNER" | "MANAGER" | "EMPLOYEE"; businesses: { id: string; name: string; currency: string; timezone: string } };
type Location = { id: string; name: string; address: string | null };
type OpenShift = { id: string; location_id: string; employee_member_id: string; opened_at: string };
export type CatalogProduct = { id: string; name: string; price: number; category: string; image_url: string | null; is_active: boolean };
type Sale = { id: string; total_amount: number; payment_method: Method; created_at: string; notes: string | null; voided_at: string | null; void_reason: string | null };
type Expense = { id: string; amount: number; payment_method: Method; title: string; created_at: string };
type Item = { sale_id: string; product_id: string; quantity: number; product_name: string };
export type Summary = { revenue: number; expenses: number; difference: number; shift_count: number; open_count: number };

export function workspaceStore(userId: string) {
  async function scalar<T>(query: Parameters<typeof userQuery>[1]) { return (await userQuery<{ value: T }>(userId, query))[0].value; }
  return {
    memberships: () => userQuery<Membership>(userId, sql`select m.id,m.business_id,m.role,jsonb_build_object('id',b.id,'name',b.name,'currency',b.currency,'timezone',b.timezone) businesses from public.business_members m join public.businesses b on b.id=m.business_id where m.user_id=${userId} and m.is_active order by m.created_at`),
    locations: (business: string) => userQuery<Location>(userId, sql`select id,name,address from public.locations where business_id=${business} and is_active order by created_at`),
    openShifts: (business: string) => userQuery<OpenShift>(userId, sql`select id,location_id,employee_member_id,opened_at from public.shifts where business_id=${business} and status='OPEN' order by opened_at`),
    products: (business: string) => userQuery<CatalogProduct>(userId, sql`select id,name,price::float8,category,image_url,is_active from public.products where business_id=${business} and is_active order by name`),
    catalog: (business: string) => userQuery<CatalogProduct>(userId, sql`select id,name,price::float8,category,image_url,is_active from public.products where business_id=${business} order by is_active desc,name`),
    shift: async (business: string, id: string) => (await userQuery<{ id: string; opened_at: string }>(userId, sql`select id,opened_at from public.shifts where business_id=${business} and id=${id}`))[0] ?? null,
    sales: (business: string, shift: string) => userQuery<Sale>(userId, sql`select id,total_amount::float8,payment_method,created_at,notes,voided_at,void_reason from public.sales where business_id=${business} and shift_id=${shift} order by created_at desc limit 30`),
    expenses: (business: string, shift: string) => userQuery<Expense>(userId, sql`select id,amount::float8,payment_method,title,created_at from public.expenses where business_id=${business} and shift_id=${shift} order by created_at desc limit 30`),
    items: (business: string, sales: string[]) => sales.length ? userQuery<Item>(userId, sql`select sale_id,product_id,quantity::float8,product_name from public.sale_items where business_id=${business} and sale_id in (${sql.join(sales.map(id => sql`${id}::uuid`), sql`,`)})`) : Promise.resolve([] as Item[]),
    report: async (business: string, from: string, to: string, location: string | null, offset: number, limit: number) => {
      const rows = await userQuery<ShiftReport>(userId, sql`select * from public.shift_report(${business}::uuid,${from}::timestamptz,${to}::timestamptz,${location}::uuid) limit ${limit} offset ${offset}`);
      return rows.map(row => Object.fromEntries(Object.entries(row).map(([key,value]) => [key, ["opening_cash","expected_cash","actual_cash","difference","revenue","cash_sales","card_sales","other_sales","expenses","cash_expenses","sale_count"].includes(key) && value !== null ? Number(value) : value])) as ShiftReport);
    },
    summary: (business: string, from: string, to: string, location: string | null = null) => scalar<Summary>(sql`select public.business_summary(${business}::uuid,${from}::timestamptz,${to}::timestamptz,${location}::uuid) value`),
    productReport: (business: string, from: string, to: string, location: string | null) => userQuery<{ product_id: string; product_name: string; quantity: number; revenue: number }>(userId, sql`select product_id,product_name,quantity::float8,revenue::float8 from public.product_sales_report(${business}::uuid,${from}::timestamptz,${to}::timestamptz,${location}::uuid)`),
    team: (business: string) => userQuery<{ id: string; full_name: string; email: string; role: string; is_active: boolean }>(userId, sql`select * from public.team_directory(${business}::uuid)`),
    invitations: (business: string) => userQuery<{ id: string; email: string; expires_at: string; accepted_at: string | null }>(userId, sql`select id,email,expires_at,accepted_at from public.business_invitations where business_id=${business} and accepted_at is null and expires_at>now() order by created_at desc limit 20`),
    createWorkspace: (name: string, location: string, currency: string) => scalar<string>(sql`select public.create_workspace(${name},${location},${currency}::public.currency_code) value`),
    shiftCommand: (business: string, action: string, payload: object) => scalar<string>(sql`select public.shift_command(${business}::uuid,${action},${JSON.stringify(payload)}::jsonb) value`),
    recordSale: (business: string, shift: string, items: object[], method: Method, key: string, notes: string) => scalar<string>(sql`select public.record_product_sale(${business}::uuid,${shift}::uuid,${JSON.stringify(items)}::jsonb,${method}::public.payment_method,${key}::uuid,${notes}) value`),
    deactivate: (business: string, member: string) => scalar<null>(sql`select public.deactivate_member(${business}::uuid,${member}::uuid) value`),
    voidSale: (business: string, sale: string, reason: string) => scalar<null>(sql`select public.void_sale(${business}::uuid,${sale}::uuid,${reason}) value`),
    addLocation: (business: string, name: string, address: string | null) => userQuery(userId, sql`insert into public.locations(business_id,name,address) values(${business}::uuid,${name},${address}) returning id`),
    createProduct: (business: string, name: string, price: number, category: string, image: string | null) => scalar<string>(sql`select public.create_product(${business}::uuid,${name},${price}::numeric,${category},${image}) value`),
    updateProduct: (business: string, id: string, name: string, price: number, category: string, image: string | null) => scalar<string>(sql`select public.update_product(${business}::uuid,${id}::uuid,${name},${price}::numeric,${category},${image}) value`),
    setProductActive: (business: string, id: string, active: boolean) => scalar<null>(sql`select public.set_product_active(${business}::uuid,${id}::uuid,${active}) value`),
    manageMember: (business: string, id: string, active: boolean, locations: string[]) => scalar<null>(sql`select public.manage_member_locations(${business}::uuid,${id}::uuid,${active},array[${sql.join(locations.map(id=>sql`${id}::uuid`),sql`, `)}]) value`),
    assignments: (business: string) => userQuery<{member_id:string;location_id:string}>(userId,sql`select member_id,location_id from public.member_locations where business_id=${business}`),
    invite: (business: string, email: string, location: string) => scalar<string>(sql`select public.invite_employee(${business}::uuid,${email},${location}::uuid) value`),
    acceptInvitation: (token: string) => scalar<string>(sql`select public.accept_invitation(${token}::uuid) value`),
  };
}
