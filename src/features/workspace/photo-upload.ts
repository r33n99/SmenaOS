export async function prepareProductPhoto(file:File) {
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Выберите фото JPG, PNG или WebP");
  if(file.size>20*1024*1024)throw new Error("Исходное фото должно быть меньше 20 МБ");
  const bitmap=await createImageBitmap(file);
  try {
    const scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext("2d");if(!context)throw new Error("Не удалось подготовить фото");
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Не удалось сжать фото")),"image/webp",.8));
    if(blob.size>1048576)throw new Error("Фото слишком большое. Выберите другое");
    return new File([blob],"product.webp",{type:"image/webp"});
  } finally{bitmap.close();}
}
