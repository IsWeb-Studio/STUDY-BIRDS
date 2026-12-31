import { useEffect, useRef } from 'react';
import { markStaffRecord } from '../../lib/sharedReadState';

// Use on a full visible record, never on a summary row in a list.
export function StaffReadReceipt({ resource, record }: { resource: string; record: { _id: string; updatedAt?: string } }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = marker.current;
    if (!element) return;
    let visible = false, timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {clearTimeout(timer); if (visible && !document.hidden) timer = setTimeout(() => {void markStaffRecord(resource, record).catch(() => {});}, 600);};
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; read(); }, { threshold: 0 });
    observer.observe(element); document.addEventListener('visibilitychange', read);
    return () => {clearTimeout(timer); observer.disconnect(); document.removeEventListener('visibilitychange', read); };
  }, [resource, record._id, record.updatedAt]);
  return <span ref={marker} aria-hidden="true" style={{display:'block',width:1,height:1}} />;
}
