// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({get:vi.fn()}));
vi.mock('../lib/api',()=>({api:{get:mocks.get}}));
vi.mock('./useAuth',()=>({useAuth:()=>({user:{_id:'admin',role:'admin'}})}));
import {useStaffReadSummary} from './useStaffReadSummary';
let current:ReturnType<typeof useStaffReadSummary>,root:ReturnType<typeof createRoot>;
function Probe(){current=useStaffReadSummary();return null;}
const snapshot={resource:'applications',canonical:'Application',id:'one',version:'v1',unread:true,readAt:null};
const summary=(unread:number)=>({data:{resources:{applications:{canonical:'Application',total:3,unread}}}});
beforeEach(()=>{vi.resetAllMocks();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;vi.spyOn(document,'hidden','get').mockReturnValue(false);});
afterEach(async()=>{if(root)await act(async()=>root.unmount());vi.restoreAllMocks();});
async function mount(){root=createRoot(document.createElement('div'));await act(async()=>root.render(<Probe/>));}
it('decrements immediately only once and ignores an older in-flight counter response',async()=>{
 mocks.get.mockResolvedValueOnce(summary(3));await mount();
 let resolveOld!:(value:unknown)=>void;
 mocks.get.mockReturnValueOnce(new Promise(resolve=>{resolveOld=resolve;})).mockResolvedValue(summary(2));
 await act(async()=>window.dispatchEvent(new Event('focus')));
 await act(async()=>window.dispatchEvent(new CustomEvent('shared-read-changed',{detail:{ack:snapshot,startedAt:Date.now()}})));
 expect(current.resources.applications.unread).toBe(2);
 await act(async()=>window.dispatchEvent(new CustomEvent('shared-read-changed',{detail:{ack:snapshot,startedAt:Date.now()}})));
 expect(current.resources.applications.unread).toBe(2);
 await act(async()=>resolveOld(summary(3)));
 expect(current.resources.applications.unread).toBe(2);
});
it('keeps newer server counts after batch read and retains counters during an outage',async()=>{
 mocks.get.mockResolvedValueOnce(summary(3));await mount();mocks.get.mockRejectedValue(new Error('offline'));
 await act(async()=>window.dispatchEvent(new CustomEvent('shared-read-changed',{detail:{resources:{applications:{canonical:'Application',total:3,unread:1}}}})));
 expect(current.resources.applications.unread).toBe(1);
 await act(async()=>window.dispatchEvent(new CustomEvent('shared-read-changed',{detail:{ack:snapshot,startedAt:1}})));
 expect(current.resources.applications.unread).toBe(1);
});
