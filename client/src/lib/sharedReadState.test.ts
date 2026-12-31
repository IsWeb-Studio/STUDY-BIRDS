// @vitest-environment jsdom
import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({post:vi.fn()}));
vi.mock('./api',()=>({api:{post:mocks.post,interceptors:{response:{use:vi.fn()}}}}));
import {configureStaffReadTracking,markStaffRecord} from './sharedReadState';
const record={_id:'a'.repeat(24),updatedAt:'2026-12-31T00:00:00.000Z'};
const snapshot={id:record._id,resource:'students',canonical:'User',version:record.updatedAt+':0000000000',unread:true,readAt:null};
beforeEach(()=>{vi.resetAllMocks();vi.spyOn(document,'hidden','get').mockReturnValue(false);configureStaffReadTracking(true);});
it('deduplicates concurrent detail acknowledgements and publishes a single confirmed read',async()=>{
 const event=vi.fn();window.addEventListener('shared-read-changed',event);
 mocks.post.mockResolvedValueOnce({data:{[record._id]:snapshot}}).mockResolvedValueOnce({data:{}});
 try{await Promise.all([markStaffRecord('students',record),markStaffRecord('students',record)]);expect(mocks.post).toHaveBeenCalledTimes(2);expect(event).toHaveBeenCalledTimes(1);}finally{window.removeEventListener('shared-read-changed',event);}
});
it('never acknowledges a newer version than the displayed details and reports the failure',async()=>{
 const failed=vi.fn();window.addEventListener('shared-read-failed',failed);
 mocks.post.mockResolvedValueOnce({data:{[record._id]:{...snapshot,version:'2027-01-01T00:00:00.000Z:0000000001'}}});
 try{await expect(markStaffRecord('students',record)).rejects.toThrow();expect(mocks.post).toHaveBeenCalledTimes(1);expect(failed).toHaveBeenCalledTimes(1);}finally{window.removeEventListener('shared-read-failed',failed);}
});
it('a session switch during the state fetch cannot acknowledge using a different account',async()=>{
 let resolve!:(value:unknown)=>void;mocks.post.mockReturnValueOnce(new Promise(done=>{resolve=done;}));
 const pending=markStaffRecord('students',record);configureStaffReadTracking(false);resolve({data:{[record._id]:snapshot}});await pending;
 expect(mocks.post).toHaveBeenCalledTimes(1);
});
