"use client";
import {useActionState} from "react";
import {manageMember} from "../actions";
import styles from "../styles/management.module.scss";
export function MemberAccess({memberId,active,assigned,locations}:{memberId:string;active:boolean;assigned:string[];locations:{id:string;name:string}[]}){
 const [state,action,pending]=useActionState(manageMember,{message:""});
 return <details className={styles.memberAccess}><summary>Изменить доступ</summary><form action={action} className={styles.form}><input type="hidden" name="member_id" value={memberId}/><fieldset disabled={pending}><legend>Доступ сотрудника</legend><label className={styles.check}><input type="checkbox" name="active" defaultChecked={active}/>Доступ включён</label><p>Доступные точки</p>{locations.map(location=><label className={styles.check} key={location.id}><input type="checkbox" name="location_id" value={location.id} defaultChecked={assigned.includes(location.id)}/>{location.name}</label>)}<button type="submit">{pending?"Сохраняем…":"Сохранить доступ"}</button></fieldset>{state.message&&<p role={state.error?"alert":"status"}>{state.message}</p>}</form></details>;
}
