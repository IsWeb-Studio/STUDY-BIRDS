import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { markStaffMany, markStaffAll, readResourcesForPage, type ReadRecord } from '../../lib/sharedReadState';
import { StaffReadReceipt } from './StaffReadReceipt';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import { getErrorMessage } from '../../utils/errors';

const labels: Record<string, string> = { students:'الطلاب',applications:'طلبات الطلاب',documents:'المستندات',financials:'الفواتير',paymentProofs:'إثباتات الدفع',walletEntries:'حركات المحفظة',arrival:'الوصول',support:'تذاكر الدعم',universities:'الجامعات',programs:'البرامج',countries:'الدول',studyFields:'مجالات الدراسة',consultations:'الاستشارات',consultationSlots:'المواعيد',agents:'الوكلاء',agencies:'طلبات الوكالة',parents:'أولياء الأمور',employees:'الموظفون',websiteUsers:'المستخدمون',testimonials:'آراء الطلاب',recognitions:'الاعتمادات',contentServices:'الخدمات',faqs:'الأسئلة الشائعة',knowledge:'قاعدة المعرفة',ourStory:'من نحن',siteSettings:'الإعدادات',events:'تسجيلات الفعاليات',pastEvents:'الفعاليات السابقة',upcomingEvent:'الفعالية القادمة',exhibitions:'المقالات والمعارض',community:'البلاغات',communityPosts:'المنشورات',studentOffers:'العروض',studentOpportunities:'الفرص',name:'الاسم',email:'الإيميل',role:'الدور',employeeRole:'دور الموظف',isActive:'فعال',title:'العنوان',subject:'الموضوع',description:'الوصف',message:'الرسالة',body:'المحتوى',status:'الحالة',detailedStatus:'مرحلة الطلب',amount:'المبلغ',invoiceNumber:'رقم الفاتورة',currency:'العملة',dueDate:'الموعد',category:'التصنيف',notes:'ملاحظات',adminNote:'ملاحظة الإدارة',reviewNote:'ملاحظة المراجعة',university:'الجامعة',program:'البرنامج',country:'الدولة',language:'اللغة',degreeLevel:'الدرجة',fieldOfStudy:'مجال الدراسة',duration:'المدة',tuition:'الرسوم',partnerTuition:'رسوم الشريك',summary:'الملخص',overview:'نبذة',code:'الرمز',replies:'الردود',createdAt:'تاريخ الإنشاء',updatedAt:'آخر تحديث',profile:'بيانات الطالب',phone:'الهاتف',nationality:'الجنسية',displayName:'اسم المرسل',fromRole:'المرسل',user:'المستخدم',source:'المصدر',englishFullName:'الاسم بالإنجليزية',passportNumber:'رقم الجواز',gpa:'المعدل',bio:'نبذة',address:'العنوان' };
function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  if (Array.isArray(value)) return value.map(display).join('\n\n');
  if (typeof value === 'object') return Object.entries(value).filter(([key]) => !['_id','__v','crmActorId'].includes(key)).map(([key, item]) => `${labels[key] || key}: ${display(item)}`).join('\n');
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toLocaleString();
  return String(value);
}

export function StaffUnreadPanel() {
  const { user } = useAuth(); const { language } = useLanguage(); const { pathname } = useLocation();
  const [params,setParams] = useSearchParams();
  const [open, setOpen] = useState(false), [resource, setResource] = useState(''), [items, setItems] = useState<Array<{ _id: string; title: string; version: string }>>([]);
  const [record, setRecord] = useState<Record<string, unknown> | null>(null), [error, setError] = useState('');
  const [selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false);const request=useRef(0);
  const resources = readResourcesForPage[pathname.split('/')[2]] || [];
  const ar = language === 'ar';
  const load = async (key: string) => { const stamp=++request.current;setOpen(true); setResource(key); setRecord(null); setSelected([]);setError(''); try { const { data } = await api.get(`/shared-read/${key}/unread`); if(stamp===request.current)setItems(data.items); } catch (issue) {if(stamp===request.current)setError(getErrorMessage(issue, ar ? 'تعذر التحميل' : 'Unable to load')); } };
  const show = async (id: string) => {const stamp=++request.current; setError(''); try { const { data } = await api.get(`/shared-read/${resource}/${id}/detail`);if(stamp===request.current)setRecord(data.record); } catch (issue) {if(stamp===request.current)setError(getErrorMessage(issue, ar ? 'تعذر فتح السجل' : 'Unable to open record')); } };
  useEffect(()=>{request.current++;setOpen(false);setRecord(null);setItems([]);setSelected([]);setResource('');},[pathname,user?._id]);
  useEffect(()=>{if(user && ['admin','employee'].includes(user.role) && params.get('unread')==='1' && resources.length && (!open || !resource)){const key=params.get('readResource');void load(key && resources.includes(key)?key:resources[0]);}},[pathname,params.get('unread'),params.get('readResource'),open,resource,user?._id,user?.role]);
  useEffect(()=>{const failed=(event:Event)=>setError(getErrorMessage((event as CustomEvent).detail,ar?'تعذر حفظ علامة القراءة؛ حاول مجددًا.':'Unable to save read status. Please retry.'));window.addEventListener('shared-read-failed',failed);return()=>window.removeEventListener('shared-read-failed',failed);},[ar]);
  if (!user || !['admin', 'employee'].includes(user.role) || !resources.length) return null;
  function close(){setOpen(false);const next=new URLSearchParams(params);next.delete('unread');next.delete('readResource');setParams(next,{replace:true});}
  async function acknowledge(all:boolean){const stamp=request.current;setBusy(true);setError('');try{const result=all?await markStaffAll(resource):await markStaffMany(resource,items.filter(item=>selected.includes(item._id)).map(item=>({id:item._id,version:item.version})));if(stamp!==request.current)return;await load(resource);if(result.conflicts?.length && request.current===stamp+1)setError(ar?'بعض العناصر اتحدّثت؛ افتحها مجددًا.':'Some items changed. Open their latest details.');}catch(issue){if(stamp===request.current)setError(getErrorMessage(issue,ar?'تعذر حفظ القراءة.':'Unable to save read status.'));}finally{setBusy(false);}}
  const buttonClass='rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-50';
  return <section className="mb-4">
    <button type="button" onClick={() => open ? close() : void load(resources[0])} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700">{ar ? 'العناصر غير المقروءة' : 'Unread items'}</button>
    {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
    {open && <div className="panel mt-3 space-y-3 p-4">
      <p className="text-sm text-slate-500">{ar?'القراءة مشتركة بين الموظفين ولا تغيّر حالة الطلب. القائمة تعرض أول 100 عنصر، وتعليم الكل يشمل القسم كاملًا.':'Reading is shared by staff and preserves processing status. The list shows 100 items; mark all covers this resource.'}</p>
      <div className="flex flex-wrap gap-2">{resources.map(key=><button key={key} type="button" disabled={busy} onClick={()=>void load(key)} className={buttonClass}>{ar?labels[key] || key:key}</button>)}</div>
      {record?<>
        <StaffReadReceipt resource={resource} record={record as ReadRecord}/>
        <dl className="grid min-w-0 gap-3 sm:grid-cols-2">{Object.entries(record).filter(([key])=>!['_id','__v'].includes(key)).map(([key,value])=><div key={key} className="min-w-0 rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{ar?labels[key] || key:key}</dt><dd className="mt-2 whitespace-pre-wrap break-words text-sm">{display(value)}</dd></div>)}</dl>
        <button type="button" onClick={()=>void load(resource)} className={buttonClass}>{ar?'رجوع للقائمة':'Back to list'}</button>
      </>:<>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !selected.length} onClick={()=>void acknowledge(false)} className={buttonClass}>{ar?'تعليم المحدد كمقروء':'Mark selected read'} ({selected.length})</button><button type="button" disabled={busy || !items.length} onClick={()=>void acknowledge(true)} className={buttonClass}>{ar?'تعليم الكل كمقروء':'Mark all read'}</button></div>
        {items.map(item=><div key={item._id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm"><input type="checkbox" disabled={busy} checked={selected.includes(item._id)} aria-label={`${ar?'تحديد':'Select'} ${item.title}`} onChange={event=>setSelected(old=>event.target.checked?[...old,item._id]:old.filter(id=>id!==item._id))}/><button type="button" disabled={busy} onClick={()=>void show(item._id)} className="min-w-0 flex-1 text-start">{item.title}</button></div>)}
        {!items.length && <p role="status">{ar?'لا توجد عناصر غير مقروءة.':'No unread items.'}</p>}
      </>}
    </div>}
  </section>;
}
