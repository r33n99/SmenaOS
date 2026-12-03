import Link from "next/link";
import { isDemoMode } from "@/features/demo/mode";
import { ProductsPreview } from "@/features/demo/preview";
import { requireWorkspace } from "@/features/workspace/queries";
import { money } from "@/features/workspace/schemas";
import { ProductPhoto } from "@/features/workspace/components/product-photo";
import { CatalogEditor,CatalogAvailability } from "@/features/workspace/components/catalog-editor";
import styles from "@/features/workspace/styles/management.module.scss";

export const metadata={title:"Товары"};
export default async function ProductsPage(){
 if(isDemoMode)return <ProductsPreview/>;
 const {store,business,member}=await requireWorkspace();
 const canEdit=member.role!=="EMPLOYEE";
 const products=await (canEdit?store.catalog(business.id):store.products(business.id));
 return <main className={styles.page}><h1>Товары</h1><div className={styles.layout}>
 {canEdit&&<section className={styles.panel}><h2>Добавить товар</h2><CatalogEditor/></section>}
 <section className={styles.panel}><h2>Каталог · {products.filter(p=>p.is_active).length} в продаже</h2>
 {products.length?products.map(product=><article className={styles.row} key={product.id}>
 <div className={styles.product}><ProductPhoto product={{...product,imageUrl:product.image_url}} className={styles.photo}/><div><p><strong>{product.name}</strong></p><small>{product.category}{!product.is_active?" · Снят с продажи":""}</small></div><strong>{money(product.price,business.currency)}</strong></div>
 {canEdit&&<><details><summary>Изменить {product.name}</summary><CatalogEditor product={product}/></details><CatalogAvailability product={product}/></>}
 </article>):<p className={styles.empty}>Товаров пока нет.{canEdit?" Добавьте первый товар и фото.":""}</p>}
 </section></div><Link href="/app/shifts">Перейти к сменам</Link></main>;
}