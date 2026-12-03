import { ImageIcon } from "lucide-react";
import type { Product } from "@/features/demo/store";

export function ProductPhoto({ product, className = "" }: { product: Product; className?: string }) {
  const slot = product.imageSlot;
  const imageUrl = product.imageUrl?.startsWith("https://") || product.imageUrl?.startsWith("data:image/") || /^\/api\/product-images\/[a-f0-9-]{36}$/.test(product.imageUrl ?? "")
    ? product.imageUrl
    : typeof slot === "number" ? "/images/products/coffee-catalog.png" : null;
  const sprite = !product.imageUrl && typeof slot === "number";
  const x = typeof slot === "number" ? ["0%", "50%", "100%"][slot % 3] : "50%";
  const y = typeof slot === "number" && slot > 2 ? "100%" : "0%";
  return <div aria-hidden="true" className={`flex items-center justify-center overflow-hidden bg-[#eee4d6] ${className}`}
    style={imageUrl ? {
      backgroundImage: `url("${imageUrl}")`,
      backgroundSize: sprite ? "300% 200%" : "cover",
      backgroundPosition: sprite ? `${x} ${y}` : "center",
      backgroundRepeat: "no-repeat",
    } : undefined}>
    {!imageUrl && <ImageIcon className="size-10 text-muted-foreground/45" />}
  </div>;
}
