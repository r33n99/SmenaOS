import sharp from "sharp";
import { sql } from "drizzle-orm";
import { userQuery } from "../db";
import { consumeAuthCounter } from "../auth/rate-limit-store";
export class PhotoError extends Error {}

export async function saveProductPhoto(userId: string, businessId: string, file: File) {
  if (file.size > 1048576 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new PhotoError("Фото: JPG, PNG или WebP, до 1 МБ после сжатия");
  await consumeAuthCounter(`photo:${userId}`, 20);
  const input = Buffer.from(await file.arrayBuffer());
  let data: Buffer;
  try {
    const image = sharp(input, { limitInputPixels: 20000000, failOn: "warning", animated: false });
    const metadata = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) > 1) throw new Error();
    data = await image.rotate().resize(1024,1024,{fit:"inside",withoutEnlargement:true}).webp({quality:80}).toBuffer();
  } catch { throw new PhotoError("Не удалось прочитать фото. Выберите JPG, PNG или WebP"); }
  if (data.length > 1048576) throw new PhotoError("Фото слишком большое. Выберите другое");
  const [row] = await userQuery<{id:string}>(userId,sql`insert into public.product_images(business_id,data) values(${businessId}::uuid,decode(${data.toString("base64")},'base64')) returning id`);
  return `/api/product-images/${row.id}`;
}
