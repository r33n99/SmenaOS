"use client";
import { useActionState, useId } from "react";
import { saveCatalogProduct,setProductActive,type ActionState } from "../actions";
import { prepareProductPhoto } from "../photo-upload";
import type { CatalogProduct } from "@/server/workspace/store";
import styles from "../styles/management.module.scss";

export function CatalogEditor({product}:{product?:CatalogProduct}) {
  const id=useId();
  const [state,action,pending]=useActionState(async(previous:ActionState,form:FormData)=>{
    const file=form.get("photo");
    if(file instanceof File && file.size) {
      try{form.set("photo",await prepareProductPhoto(file));}
      catch(error){return {error:true,message:error instanceof Error?error.message:"Не удалось подготовить фото"};}
    }
    return saveCatalogProduct(previous,form);
  },{message:""});
  return <form action={action} className={styles.form} key={state.key}>
    <fieldset disabled={pending}>
      {product && <input type="hidden" name="product_id" value={product.id}/>}
      <label htmlFor={id+"name"}>Название товара<input id={id+"name"} name="name" defaultValue={product?.name} required maxLength={160}/></label>
      <label htmlFor={id+"price"}>Цена<input id={id+"price"} name="price" inputMode="decimal" defaultValue={product?.price.toFixed(2)} placeholder="0.00" required pattern="[0-9]+([.,][0-9]{1,2})?"/></label>
      <label htmlFor={id+"category"}>Категория<input id={id+"category"} name="category" defaultValue={product?.category??"Кофе"} maxLength={60} required list={id+"categories"}/><datalist id={id+"categories"}><option>Кофе</option><option>Еда</option><option>Напитки</option><option>Другое</option></datalist></label>
      <label htmlFor={id+"photo"}>Фото товара<input id={id+"photo"} name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label>
      {product?.image_url && <label className={styles.check}><input type="checkbox" name="remove_photo"/>Убрать фото</label>}
      <input type="hidden" name="image_url" value={product?.image_url??""}/>
      <button type="submit">{pending?"Сохраняем…":product?"Сохранить товар":"Добавить товар"}</button>
    </fieldset>
    {state.message && <p role={state.error?"alert":"status"}>{state.message}</p>}
  </form>;
}

export function CatalogAvailability({product}:{product:CatalogProduct}) {
  const [state,action,pending]=useActionState(setProductActive,{message:""});
  return <form action={action} className={styles.availability}><input type="hidden" name="product_id" value={product.id}/><input type="hidden" name="active" value={String(!product.is_active)}/><button disabled={pending} type="submit">{pending?"Сохраняем…":product.is_active?"Снять с продажи":"Вернуть в продажу"}</button>{state.message&&<p role={state.error?"alert":"status"}>{state.message}</p>}</form>;
}
