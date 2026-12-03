import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { hash } from "bcryptjs";
import { workspaceStore } from "../../src/server/workspace/store";
import { userQuery, connection } from "../../src/server/db";
import { databaseError } from "../../src/server/db/errors";
import { consumeAuthCounter, AuthRateLimitError } from "../../src/server/auth/rate-limit-store";
import {saveProductPhoto} from "../../src/server/workspace/photos";
import {queueAccountEmail,flushMailOutbox} from "../../src/server/mail/outbox";
import sharp from "sharp";
import { shiftHistory } from "../../src/server/workspace/history";
import { defaultHistoryFilters } from "../../src/features/workspace/history";

const origin = "http://localhost:3010";
const password = "SmenaLocal123!";
const adminUrl = new URL(process.env.DATABASE_ADMIN_URL!);
if (adminUrl.hostname !== "127.0.0.1" || adminUrl.port !== "55432" || adminUrl.pathname !== "/smenaos")
  throw new Error("Integration tests may only use the local SmenaOS database");
const admin = postgres(adminUrl.href, { max: 1, prepare: false });
const users: string[] = [];
const businesses: string[] = [];
const emails = new Set<string>();
test.describe.configure({ mode: "serial" });

async function cleanup() {
  for (const id of businesses) {
    for (const table of ["sale_items","sales","expenses","inventory_movements","shifts","member_locations","location_products","products","business_invitations","locations","business_members"])
      await admin.unsafe('delete from public.' + table + ' where business_id=$1', [id]);
    await admin`delete from public.businesses where id=${id}`;
  }
  for (const id of users) await admin`delete from identity.users where id=${id}`;
  // Only reset records belonging to disposable test addresses, never real accounts.
  for (const email of emails) await admin`delete from identity.verifications where identifier like ${"%" + email + "%"}`;
}
test.afterAll(async () => { try { await cleanup(); } finally { await admin.end(); await connection.end(); } });

async function mail(request: import("@playwright/test").APIRequestContext, email: string, subject: string) {
  let found: { id: string } | undefined;
  await expect.poll(async () => {
    const response = await request.get("http://localhost:8025/api/messages");
    const messages = await response.json();
    found = messages.find((item: {to: string; subject: string}) => item.to.includes(email) && item.subject.includes(subject));
    return Boolean(found);
  }, { timeout: 10000 }).toBeTruthy();
  return (await request.get("http://localhost:8025/api/messages/" + found!.id)).json();
}
async function rejects(promise: Promise<unknown>, message: string) {
  try { await promise; throw new Error("Expected rejection: " + message); }
  catch (error) { expect(databaseError(error).message).toBe(message); }
}

test("proxy redirects anonymous visitors away from the workspace before rendering", async ({ request }) => {
  for (const path of ["/app", "/app/dashboard", "/app/shifts", "/onboarding"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(new URL(response.headers().location, origin).href, path).toBe(origin + "/login");
  }
  expect((await request.get("/", { maxRedirects: 0 })).status()).toBe(200);
});

test("persistent action limiter rejects concurrent excess and resets after its window", async () => {
  const key="test:"+randomUUID(), now=Date.now();
  try {
    const results=await Promise.allSettled(Array.from({length:10},()=>consumeAuthCounter(key,3,now)));
    expect(results.filter(result=>result.status==="fulfilled")).toHaveLength(3);
    const rejected=results.filter(result=>result.status==="rejected");
    expect(rejected).toHaveLength(7);
    expect(rejected.every(result=>result.reason instanceof AuthRateLimitError)).toBe(true);
    await expect(consumeAuthCounter(key,3,now+60001)).resolves.toBeUndefined();
  } finally { await admin`delete from identity.rate_limits where key=${key}`; }
});

test("own auth: confirmation, canonical redirect, sessions, reset and revocation", async ({ request }) => {
  const email = "smena-test-" + randomUUID() + "@example.test"; emails.add(email);
  const signup = await request.post("/api/auth/sign-up/email", { data: { name: "Проверка почты", email, password, callbackURL: origin + "/login?verified=1" }, headers: { Origin: origin } });
  expect(signup.status(), await signup.text()).toBe(200);
  const registered = await signup.json(); users.push(registered.user.id);
  expect(registered.user.emailVerified).toBe(false);
  const unverified = await request.post("/api/auth/sign-in/email", { data: { email,password }, headers: { Origin: origin } });
  expect(unverified.status()).toBe(403);
  const letter = await mail(request,email,"Подтвердите");
  expect(letter.from).toContain("SmenaOS");
  expect(letter.html).not.toMatch(/supabase|0\.0\.0\.0/i);
  const verify = letter.text.match(/http:\/\/localhost:3010\/api\/auth\/verify-email[^\s]+/)[0];
  const verified = await request.get(verify, { maxRedirects: 0 });
  expect(verified.status()).toBe(302);
  expect(verified.headers().location).toBe(origin + "/login?verified=1");
  const invalid = await request.get("/api/auth/verify-email?token=bad&callbackURL=" + encodeURIComponent(origin + "/login"), { maxRedirects: 0 });
  expect(invalid.headers().location).toContain("error=");
  expect((await request.post("/api/auth/sign-in/email", { data: { email,password }, headers: { Origin: origin } })).status()).toBe(200);
  expect((await (await request.get("/api/auth/get-session")).json()).user.id).toBe(registered.user.id);
  const reset = await request.post("/api/auth/request-password-reset", { data: { email, redirectTo: origin + "/reset-password" }, headers: { Origin: origin } });
  expect(reset.status()).toBe(200);
  const resetMail = await mail(request,email,"Сброс");
  const resetUrl = resetMail.text.match(/http:\/\/localhost:3010\/api\/auth\/reset-password\/[^\s]+/)[0];
  const landing = await request.get(resetUrl, { maxRedirects: 0 });
  const token = new URL(landing.headers().location).searchParams.get("token");
  expect(token).toBeTruthy();
  const changed = await request.post("/api/auth/reset-password", { data: { token, newPassword: password + "2" }, headers: { Origin: origin } });
  expect(changed.status()).toBe(200);
  expect(await (await request.get("/api/auth/get-session")).json()).toBeNull();
  expect((await request.post("/api/auth/reset-password", { data: { token,newPassword: password }, headers: { Origin: origin } })).status()).toBe(400);
  const unknown = await request.post("/api/auth/request-password-reset", { data: { email: "missing-" + randomUUID() + "@example.test",redirectTo:origin + "/reset-password" }, headers:{Origin:origin} });
  expect(unknown.status()).toBe(200);
  const forged = await request.post("/api/auth/sign-in/email", { data:{email,password},headers:{Origin:"https://evil.example"} });
  expect(forged.status()).toBe(403);
});

test("imported bcrypt password works without resetting the account", async ({ request }) => {
  const id=randomUUID(), email="smena-bcrypt-" + randomUUID() + "@example.test"; users.push(id);emails.add(email);
  await admin`insert into identity.users(id,name,email,email_verified) values(${id},'Legacy',${email},true)`;
  await admin`insert into identity.accounts(id,account_id,provider_id,user_id,password) values(${randomUUID()},${id},'credential',${id},${await hash(password,10)})`;
  let response=await request.post("/api/auth/sign-in/email",{data:{email,password},headers:{Origin:origin}});
  if(response.status()===429) {
    await new Promise(resolve=>setTimeout(resolve,(Number(response.headers()["retry-after"] || 10)+1)*1000));
    response=await request.post("/api/auth/sign-in/email",{data:{email,password},headers:{Origin:origin}});
  }
  expect(response.status()).toBe(200);
  expect((await response.json()).user.id).toBe(id);
});

test("native SQL: tenant isolation, employee access, concurrent retries and cash reconciliation", async ({ request }) => {
  const ids=[randomUUID(),randomUUID(),randomUUID()];users.push(...ids);
  const addresses=ids.map(id=>"smena-sql-"+id+"@example.test");addresses.forEach(email=>emails.add(email));
  for(let i=0;i<ids.length;i++)await admin`insert into identity.users(id,name,email,email_verified) values(${ids[i]},'SQL check',${addresses[i]},true)`;
  const owner=workspaceStore(ids[0]),other=workspaceStore(ids[1]),worker=workspaceStore(ids[2]);
  const business=await owner.createWorkspace("Кофейня проверки","Центр","KGS"); businesses.push(business);
  const foreign=await other.createWorkspace("Другой бизнес","Другая точка","KGS"); businesses.push(foreign);
  const location=(await owner.locations(business))[0].id;
  expect(await other.locations(business)).toEqual([]);
  expect(await other.products(business)).toEqual([]);
  const invite=await owner.invite(business,addresses[2],location);
  await rejects(other.acceptInvitation(invite),"INVALID_INVITATION");
  expect(await worker.acceptInvitation(invite)).toBe(business);
  await rejects(worker.acceptInvitation(invite),"INVALID_INVITATION");
  await rejects(worker.createProduct(business,"Нельзя",1,"",null),"ACCESS_DENIED");
  const product=await owner.createProduct(business,"Кофе",125.25,"Напитки",null);
  const shift=await worker.shiftCommand(business,"open",{location_id:location,amount:"1000.00"});
  const key=randomUUID(), items=[{productId:product,quantity:2}];
  const [first,replay]=await Promise.all([worker.recordSale(business,shift,items,"CASH",key,""),worker.recordSale(business,shift,items,"CASH",key,"")]);
  expect(first).toBe(replay);
  expect(await worker.sales(business,shift)).toHaveLength(1);
  expect((await worker.sales(business,shift))[0].total_amount).toBe(250.5);
  const photoFile=new File([await sharp({create:{width:8,height:8,channels:3,background:"#423320"}}).png().toBuffer()],"test.png",{type:"image/png"});
  const photo=await saveProductPhoto(ids[0],business,photoFile);
  await expect(saveProductPhoto(ids[1],business,photoFile)).rejects.toBeTruthy();
  await owner.updateProduct(business,product,"Кофе новый",999,"Напитки",photo);
  expect((await worker.items(business,[first]))[0].product_name).toBe("Кофе");
  expect((await worker.sales(business,shift))[0].total_amount).toBe(250.5);
  await owner.setProductActive(business,product,false);
  expect(await worker.products(business)).toEqual([]);
  await rejects(worker.recordSale(business,shift,items,"CASH",randomUUID(),""),"INVALID_PRODUCT");
  expect(await worker.recordSale(business,shift,items,"CASH",key,"")).toBe(first);
  await owner.setProductActive(business,product,true);
  const erroneous=await worker.recordSale(business,shift,[{productId:product,quantity:1}],"CASH",randomUUID(),"");
  await rejects(other.voidSale(business,erroneous,"Ошибка"),"ACCESS_DENIED");
  await expect(userQuery(ids[2],sql`update public.sales set voided_at=now() where id=${erroneous}::uuid`)).rejects.toBeTruthy();
  await Promise.all([worker.voidSale(business,erroneous,"Дважды нажал товар"),worker.voidSale(business,erroneous,"Дважды нажал товар")]);
  const canceled=(await worker.sales(business,shift)).find(sale=>sale.id===erroneous)!;
  expect(canceled.voided_at).toBeTruthy();expect(canceled.void_reason).toBe("Дважды нажал товар");
  expect((await worker.items(business,[erroneous]))[0].product_name).toBe("Кофе новый");
  expect((await owner.summary(business,"2020-01-01","2100-01-01")).revenue).toBe(250.5);
  const currentReport=await owner.report(business,"2020-01-01","2100-01-01",null,0,20);
  expect(currentReport[0].cash_sales).toBe(250.5);expect(currentReport[0].sale_count).toBe(1);
  await rejects(other.updateProduct(business,product,"Чужой",1,"Другое",null),"ACCESS_DENIED");
  const workerMember=(await worker.memberships())[0].id;
  await rejects(owner.manageMember(business,workerMember,false,[location]),"MEMBER_HAS_OPEN_SHIFT");
  await rejects(worker.recordSale(business,shift,[{productId:product,quantity:3}],"CASH",key,""),"IDEMPOTENCY_CONFLICT");
  await rejects(other.recordSale(business,shift,items,"CASH",randomUUID(),""),"ACCESS_DENIED");
  await expect(userQuery(ids[2],sql`insert into public.sales(business_id,shift_id,total_amount) values(${business},${shift},1)`)).rejects.toBeTruthy();
  await rejects(worker.shiftCommand(business,"expense",{shift_id:shift,amount:"2000.00",payment_method:"CASH",idempotency_key:randomUUID(),notes:"Расход"}),"INSUFFICIENT_CASH");
  await worker.shiftCommand(business,"expense",{shift_id:shift,amount:"50.25",payment_method:"CASH",idempotency_key:randomUUID(),notes:"Молоко"});
  await rejects(owner.shiftCommand(business,"close",{shift_id:shift,amount:"1199.00"}),"DIFFERENCE_NOTE_REQUIRED");
  await owner.shiftCommand(business,"close",{shift_id:shift,amount:"1200.25"});
  await rejects(owner.voidSale(business,first,"Поздняя отмена"),"SHIFT_CLOSED");
  const report=await owner.report(business,"2020-01-01","2100-01-01",null,0,20);
  expect(report[0].expected_cash).toBe(1200.25);expect(report[0].difference).toBe(0);
  expect((await owner.summary(business,"2020-01-01","2100-01-01")).revenue).toBe(250.5);
  expect((await owner.productReport(business,"2020-01-01","2100-01-01",null))[0].quantity).toBe(2);
  await admin`insert into identity.accounts(id,account_id,provider_id,user_id,password) values(${randomUUID()},${ids[0]},'credential',${ids[0]},${await hash(password,10)})`;
  const signedIn=await request.post("/api/auth/sign-in/email",{data:{email:addresses[0],password},headers:{Origin:origin}});
  expect(signedIn.status()).toBe(200);
  const photoResponse=await request.get(photo);
  expect(photoResponse.status()).toBe(200);expect(photoResponse.headers()["content-type"]).toBe("image/webp");
  const photoId=photo.split("/").at(-1)!;
  expect(await userQuery(ids[1],sql`select id from public.product_images where id=${photoId}::uuid`)).toEqual([]);
  for(const path of ["/app/dashboard","/app/products","/app/shifts","/app/shifts/"+shift,"/app/reports","/app/team"]) {
    const response=await request.get(path);
    expect(response.status(),path).toBe(200);
    expect(await response.text(),path).toContain("Кофейня проверки");
  }
  const csv=await request.get("/app/reports/export");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("Центр");
  await rejects(worker.recordSale(business,shift,items,"CARD",randomUUID(),""),"SHIFT_CLOSED");
  expect(await worker.recordSale(business,shift,items,"CASH",key,"")).toBe(first);
  await owner.deactivate(business,(await worker.memberships())[0].id);
  expect(await worker.products(business)).toEqual([]);
  await rejects(worker.shiftCommand(business,"open",{location_id:location,amount:"0.00"}),"ACCESS_DENIED");
  const otherLocation=(await owner.addLocation(business,"Вторая точка",null))[0] as {id:string};
  await rejects(owner.manageMember(business,workerMember,true,[(await other.locations(foreign))[0].id]),"INVALID_INPUT");
  await owner.manageMember(business,workerMember,true,[otherLocation.id]);
  expect((await worker.locations(business)).map(item=>item.id)).toEqual([otherLocation.id]);
  await rejects(worker.manageMember(business,workerMember,false,[otherLocation.id]),"ACCESS_DENIED");
  const emptyShift=await worker.shiftCommand(business,"open",{location_id:otherLocation.id,amount:"0.00"});
  const cashReceipt=await worker.recordSale(business,emptyShift,[{productId:product,quantity:1}],"CASH",randomUUID(),"");
  await worker.shiftCommand(business,"expense",{shift_id:emptyShift,amount:"900.00",payment_method:"CASH",idempotency_key:randomUUID(),notes:"Поставщик"});
  await rejects(worker.voidSale(business,cashReceipt,"Ошибка"),"INSUFFICIENT_CASH");
  expect((await worker.sales(business,emptyShift))[0].voided_at).toBeNull();
  await worker.shiftCommand(business,"close",{shift_id:emptyShift,amount:"99.00"});
  const [role]=await admin`select rolbypassrls,rolsuper from pg_roles where rolname='smena_backend'`;
  expect(role).toEqual({rolbypassrls:false,rolsuper:false});
});

test("mail queue retains encrypted failed delivery and retries through SMTP",async()=>{
 const to="smena-outbox-"+randomUUID()+"@example.test",url=origin+"/login?test="+randomUUID();emails.add(to);
 const before=await admin`select id from identity.mail_outbox`;
 const previousPort=process.env.SMTP_PORT;
 let mailId:string|undefined;
 try{
  await queueAccountEmail(to,url,"verify");
  await queueAccountEmail(to,url,"verify");
  const rows=await admin`select id,payload from identity.mail_outbox where id not in (select unnest(${before.map(row=>row.id)}::uuid[]))`;
  expect(rows).toHaveLength(1);mailId=rows[0].id;
  if(!mailId)throw new Error("Queue did not return an ID");
  expect(rows[0].payload).not.toContain(to);expect(rows[0].payload).not.toContain(url);
  process.env.SMTP_PORT="1";
  expect((await flushMailOutbox()).failed).toBeGreaterThan(0);
  const [failed]=await admin`select attempts,sent_at,last_error from identity.mail_outbox where id=${mailId}`;
  expect(failed.attempts).toBe(1);expect(failed.sent_at).toBeNull();expect(failed.last_error).toBeTruthy();
  process.env.SMTP_PORT=previousPort;
  await admin`update identity.mail_outbox set next_attempt_at=now() where id=${mailId}`;
  expect((await flushMailOutbox()).sent).toBeGreaterThan(0);
  const [sent]=await admin`select sent_at,payload from identity.mail_outbox where id=${mailId}`;
  expect(sent.sent_at).toBeTruthy();expect(sent.payload).toBe("");
 }finally{process.env.SMTP_PORT=previousPort;if(mailId)await admin`delete from identity.mail_outbox where id=${mailId}`;}
});

test("shift history: complete stable pages, literal search, receipt snapshots and point isolation", async ({ request }) => {
  const ownerId=randomUUID(),foreignId=randomUUID(),workerId=randomUUID();users.push(ownerId,foreignId,workerId);
  const ownerEmail="smena-history-"+ownerId+"@example.test",workerEmail="smena-history-"+workerId+"@example.test";
  for(const [id,email] of [[ownerId,ownerEmail],[foreignId,"smena-history-"+foreignId+"@example.test"],[workerId,workerEmail]]) {
    emails.add(email);await admin`insert into identity.users(id,name,email,email_verified) values(${id},'История',${email},true)`;
  }
  const owner=workspaceStore(ownerId),foreign=workspaceStore(foreignId),worker=workspaceStore(workerId);
  const business=await owner.createWorkspace("История проверки","Центр","KGS");businesses.push(business);
  const foreignBusiness=await foreign.createWorkspace("Чужая история","Точка","KGS");businesses.push(foreignBusiness);
  const location=(await owner.locations(business))[0].id;
  const shift=await owner.shiftCommand(business,"open",{location_id:location,amount:"1000.00"});
  const foreignShift=await foreign.shiftCommand(foreignBusiness,"open",{location_id:(await foreign.locations(foreignBusiness))[0].id,amount:"0.00"});
  const product=await owner.createProduct(business,"Кофе исходный",125.25,"Кофе",null);
  const special=await owner.createProduct(business,"Сироп 100% _",10,"Другое",null);
  const ids=[];
  for(let i=0;i<31;i++)ids.push(await owner.recordSale(business,shift,[{productId:product,quantity:1}],i%2?"CARD":"CASH",randomUUID(),i===0?"Особый комментарий":""));
  const specialSale=await owner.recordSale(business,shift,[{productId:special,quantity:2}],"OTHER",randomUUID(),"");ids.push(specialSale);
  ids.push(await owner.shiftCommand(business,"expense",{shift_id:shift,amount:"5.25",payment_method:"CASH",idempotency_key:randomUUID(),notes:"Молоко"}));
  await admin`update public.sales set created_at='2026-10-23T09:10:11.123456Z'::timestamptz where business_id=${business}`;
  await admin`update public.expenses set created_at='2026-10-23T09:10:11.123456Z'::timestamptz where business_id=${business}`;
  await owner.updateProduct(business,product,"Новое название",999,"Кофе",null);
  const first=await shiftHistory(ownerId,business,shift,defaultHistoryFilters);
  expect(first.operations).toHaveLength(20);expect(first.nextCursor).toBeTruthy();
  expect(first.operations[0].date).toBe("2026-10-23T09:10:11.123456Z");
  const newSale=await owner.recordSale(business,shift,[{productId:product,quantity:1}],"CARD",randomUUID(),"Новая запись");
  await admin`update public.sales set created_at='2026-10-23T09:10:11.123457Z'::timestamptz where id=${newSale}`;
  const second=await shiftHistory(ownerId,business,shift,defaultHistoryFilters,first.nextCursor);
  expect(second.operations).toHaveLength(13);expect(second.nextCursor).toBeNull();
  const combined=[...first.operations,...second.operations];
  expect(new Set(combined.map(row=>row.id)).size).toBe(33);
  expect(combined.map(row=>row.id).sort()).toEqual(ids.sort());
  expect((await shiftHistory(ownerId,business,shift,defaultHistoryFilters)).operations[0].id).toBe(newSale);
  const old=combined.find(row=>row.items.some(item=>item.productId===product))!.items[0];
  expect(old.name).toBe("Кофе исходный");expect(old.unitPrice).toBe(125.25);expect(old.amount).toBe(125.25);
  for(const q of ["%","_","100% _"])expect((await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,q})).operations.map(row=>row.id)).toEqual([specialSale]);
  expect((await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,q:"особый"})).operations.map(row=>row.id)).toEqual([ids.find(id=>combined.find(row=>row.id===id)?.notes==="Особый комментарий")]);
  expect((await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,q:specialSale.slice(0,8)})).operations[0].id).toBe(specialSale);
  const expenses=await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,type:"expense",method:"CASH"});
  expect(expenses.operations).toHaveLength(1);expect(expenses.operations[0].title).toBe("Молоко");
  await owner.voidSale(business,specialSale,"Ошибка ввода");
  expect((await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,type:"voided"})).operations.map(row=>row.id)).toEqual([specialSale]);
  expect((await shiftHistory(ownerId,business,shift,{...defaultHistoryFilters,type:"sale",q:"100% _"})).operations).toEqual([]);
  expect((await shiftHistory(foreignId,business,shift,defaultHistoryFilters)).operations).toEqual([]);
  await worker.acceptInvitation(await owner.invite(business,workerEmail,location));
  const secondLocation=(await owner.addLocation(business,"Другая точка",null))[0] as {id:string};
  await owner.manageMember(business,(await worker.memberships())[0].id,true,[secondLocation.id]);
  expect((await shiftHistory(workerId,business,shift,defaultHistoryFilters)).operations).toEqual([]);
  expect(await worker.items(business,[specialSale])).toEqual([]);
  expect((await request.get('/api/shifts/'+shift+'/history')).status()).toBe(401);
  await admin`insert into identity.accounts(id,account_id,provider_id,user_id,password) values(${randomUUID()},${ownerId},'credential',${ownerId},${await hash(password,10)})`;
  expect((await request.post('/api/auth/sign-in/email',{data:{email:ownerEmail,password},headers:{Origin:origin}})).status()).toBe(200);
  const historyResponse=await request.get('/api/shifts/'+shift+'/history');expect(historyResponse.status()).toBe(200);
  expect(historyResponse.headers()['cache-control']).toContain('no-store');expect((await historyResponse.json()).operations).toHaveLength(20);
  expect((await request.get('/api/shifts/'+foreignShift+'/history?business_id='+foreignBusiness)).status()).toBe(404);
  for(const query of ['cursor=bad','cursor='+"x".repeat(513),'type=unknown','q='+"x".repeat(121)])expect((await request.get('/api/shifts/'+shift+'/history?'+query)).status()).toBe(400);
});
