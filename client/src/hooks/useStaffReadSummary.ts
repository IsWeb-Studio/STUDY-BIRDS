import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './useAuth';
import type { ReadSummary, ReadChange } from '../lib/sharedReadState';

export function useStaffReadSummary() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<ReadSummary>({ resources: {} });
  useEffect(() => {
    setSummary({ resources: {} });
    if (!user || !['admin', 'employee'].includes(user.role)) return;
    let active = true, pending = false, again = false, epoch = 0;
    const acknowledged = new Set<string>(), batchAt = new Map<string, number>();
    const update = async () => {
      if (document.hidden) return;
      if (pending) {again = true; return;}
      pending = true;
      const stamp = epoch;
      try { const { data } = await api.get<ReadSummary>('/shared-read'); if (active && stamp === epoch) setSummary(previous => ({ ...data, resources: { ...Object.fromEntries(Object.entries(previous.resources).filter(([key]) => data.errors?.[key])), ...data.resources } })); }
      catch { /* Retain the last known counters; never turn an outage into zero unread. */ }
      finally { pending = false; if (again && active) {again = false; void update();} }
    };
    const changed = (event: Event) => {
      const change = (event as CustomEvent<ReadChange>).detail;
      epoch++;
      if (change?.resources) {
        for (const resource of Object.keys(change.resources)) batchAt.set(resource, Date.now());
        for (const state of Object.values(change.states || {})) acknowledged.add(JSON.stringify([state.resource, state.id, state.version]));
        setSummary(previous => ({...previous, resources: {...previous.resources, ...change.resources}}));
      }
      const ack = change?.ack;
      if (ack) {
        const key = JSON.stringify([ack.resource, ack.id, ack.version]);
        if (!acknowledged.has(key) && (change.startedAt || 0) > (batchAt.get(ack.resource) || 0)) setSummary(previous => {
          const item = previous.resources[ack.resource];
          return item ? {...previous, resources: {...previous.resources, [ack.resource]: {...item, unread: Math.max(0, item.unread - 1)}}} : previous;
        });
        acknowledged.add(key);
      }
      void update();
    };
    void update();
    const interval = window.setInterval(update, 15000);
    window.addEventListener('focus', update); window.addEventListener('shared-read-changed', changed); document.addEventListener('visibilitychange', update);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', update); window.removeEventListener('shared-read-changed', changed); document.removeEventListener('visibilitychange', update); };
  }, [user?._id, user?.role]);
  return summary;
}
