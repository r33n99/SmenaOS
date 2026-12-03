export function dateToText(iso:string){return iso.split("-").reverse().join(".");}
export function textToDate(text:string){
 const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
 if(!match)return "";
 const iso=`${match[3]}-${match[2]}-${match[1]}`;
 const date=new Date(iso+"T12:00:00Z");
 return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===iso?iso:"";
}
export function addDays(iso:string,days:number){const date=new Date(iso+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);}
