"use client";
import {useId,useRef,useState,type KeyboardEvent,type FormEvent} from "react";
import {Dialog} from "radix-ui";
import {CalendarDays,ChevronLeft,ChevronRight,X} from "lucide-react";
import {dateToText,textToDate,addDays} from "../date-input";
import styles from "../styles/date-filter.module.scss";

function DateField({label,value,onChange,today}:{label:string;value:string;onChange:(value:string)=>void;today:string}){
 const id=useId(),[open,setOpen]=useState(false),[focus,setFocus]=useState(textToDate(value)||today),[month,setMonth]=useState((textToDate(value)||today).slice(0,7));
 const buttons=useRef(new Map<string,HTMLButtonElement>());
 const first=month+"-01",offset=(new Date(first+"T12:00:00Z").getUTCDay()+6)%7;
 const days=Array.from({length:42},(_,i)=>addDays(first,i-offset));
 function moveMonth(delta:number){const date=new Date(first+"T12:00:00Z");date.setUTCMonth(date.getUTCMonth()+delta);const next=date.toISOString().slice(0,10);setMonth(next.slice(0,7));setFocus(next);}
 function keyboard(event:KeyboardEvent<HTMLButtonElement>,day:string){
  const shifts:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-((new Date(day+"T12:00:00Z").getUTCDay()+6)%7),End:6-((new Date(day+"T12:00:00Z").getUTCDay()+6)%7)};
  let next="";
  if(event.key in shifts)next=addDays(day,shifts[event.key]);
  else if(event.key==="PageUp"||event.key==="PageDown"){const date=new Date(day+"T12:00:00Z");date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+(event.key==="PageUp"?-1:1));next=date.toISOString().slice(0,10);}
  if(next){event.preventDefault();setFocus(next);setMonth(next.slice(0,7));}
 }
 return <div className={styles.dateField}><label htmlFor={id}>{label}</label><div className={styles.inputRow}><input id={id} value={value} onChange={event=>onChange(event.target.value)} placeholder="ДД.ММ.ГГГГ" aria-describedby={id+"format"} required pattern="[0-9]{2}[.][0-9]{2}[.][0-9]{4}" maxLength={10} inputMode="decimal"/><span id={id+"format"} className={styles.srOnly}>Формат: день, месяц и год, например 22.10.2026</span>
 <Dialog.Root open={open} onOpenChange={isOpen=>{if(isOpen){const selected=textToDate(value)||today;setMonth(selected.slice(0,7));setFocus(selected);}setOpen(isOpen);}}>
 <Dialog.Trigger asChild><button type="button" aria-label={`Выбрать дату: ${label}`}><CalendarDays size={20}/></button></Dialog.Trigger>
 <Dialog.Portal><Dialog.Overlay className={styles.overlay}/><Dialog.Content className={styles.calendar} onOpenAutoFocus={event=>{event.preventDefault();buttons.current.get(focus)?.focus();}} aria-describedby={id+"help"}>
 <div className={styles.calendarHeader}><Dialog.Title>Дата: {label}</Dialog.Title><Dialog.Close asChild><button type="button" aria-label="Закрыть календарь"><X size={20}/></button></Dialog.Close></div>
 <div className={styles.month}><button type="button" aria-label="Предыдущий месяц" onClick={()=>moveMonth(-1)}><ChevronLeft size={20}/></button><h3 aria-live="polite">{new Intl.DateTimeFormat("ru-RU",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(first+"T12:00:00Z"))}</h3><button type="button" aria-label="Следующий месяц" onClick={()=>moveMonth(1)}><ChevronRight size={20}/></button></div>
 <div role="grid" aria-label="Календарь" className={styles.grid}><div role="row">{["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(day=><span role="columnheader" key={day}>{day}</span>)}</div>{Array.from({length:6},(_,row)=><div role="row" key={row}>{days.slice(row*7,row*7+7).map(day=><button type="button" role="gridcell" key={day} ref={element=>{if(element){buttons.current.set(day,element);if(open&&focus===day)element.focus();}else buttons.current.delete(day);}} tabIndex={day===focus?0:-1} aria-selected={day===textToDate(value)} aria-current={day===today?"date":undefined} data-other={day.slice(0,7)!==month} aria-label={dateToText(day)} onKeyDown={event=>keyboard(event,day)} onClick={()=>{onChange(dateToText(day));setOpen(false);}}>{Number(day.slice(-2))}</button>)}</div>)}</div>
 <p id={id+"help"}>Стрелки — дни, Page Up и Page Down — месяцы.</p>
 </Dialog.Content></Dialog.Portal></Dialog.Root></div></div>;
}

export function ReportFilters({from,to,location,locations,today}:{from:string;to:string;location:string;locations:{id:string;name:string}[];today:string}){
 const [start,setStart]=useState(dateToText(from)),[end,setEnd]=useState(dateToText(to)),[error,setError]=useState(""),[selectedLocation,setLocation]=useState(location);
 const isoStart=textToDate(start),isoEnd=textToDate(end);
 function submit(event:FormEvent){if(!isoStart||!isoEnd||isoStart>isoEnd){event.preventDefault();setError("Проверьте даты: начало не позже окончания");}}
 function preset(days:number){setStart(dateToText(addDays(today,-days)));setEnd(dateToText(today));setError("");}
 const query=new URLSearchParams({from:isoStart,to:isoEnd,location:selectedLocation});
 return <form className={styles.filters} onSubmit={submit}><div className={styles.presets} aria-label="Быстрый выбор периода"><button type="button" onClick={()=>preset(0)}>Сегодня</button><button type="button" onClick={()=>preset(6)}>7 дней</button><button type="button" onClick={()=>{setStart(dateToText(today.slice(0,7)+"-01"));setEnd(dateToText(today));}}>Этот месяц</button></div><div className={styles.fields}><DateField label="С" value={start} onChange={setStart} today={today}/><DateField label="По" value={end} onChange={setEnd} today={today}/><input type="hidden" name="from" value={isoStart}/><input type="hidden" name="to" value={isoEnd}/><label className={styles.location}>Точка<select name="location" value={selectedLocation} onChange={event=>setLocation(event.target.value)}>{locations.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}<option value="">Все доступные точки</option></select></label><button type="submit" className={styles.apply}>Показать</button><a href={`/app/reports/export?${query}`}>Скачать CSV</a></div>{error&&<p role="alert">{error}</p>}</form>;
}
