// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({post:vi.fn(),refresh:vi.fn(),logout:vi.fn(),navigate:vi.fn(),user:{} as any}));
vi.mock('../../lib/api',()=>({api:{post:mocks.post}}));
vi.mock('../../hooks/useAuth',()=>({useAuth:()=>({user:mocks.user,refreshSession:mocks.refresh,logout:mocks.logout,loading:false,sessionUnverified:false})}));
vi.mock('../../hooks/useLanguage',()=>({useLanguage:()=>({language:'en'})}));
vi.mock('react-router-dom',async()=>({...await vi.importActual<typeof import('react-router-dom')>('react-router-dom'),useNavigate:()=>mocks.navigate}));
import {VerifyRegistrationPage} from './VerifyRegistrationPage';
import {ProtectedRoute} from '../../components/ProtectedRoute';
let root:ReturnType<typeof createRoot>,host:HTMLDivElement;
beforeEach(()=>{vi.resetAllMocks();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.append(host);root=createRoot(host);mocks.user={_id:'new',role:'student',email:'new@example.test',emailVerified:false,registrationPending:true};mocks.post.mockResolvedValue({data:{message:'Sent'}});});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();});
async function click(text:string){const button=[...host.querySelectorAll('button')].find(item=>item.textContent?.includes(text))!;await act(async()=>button.dispatchEvent(new MouseEvent('click',{bubbles:true})));}
async function code(value:string){await act(async()=>{const input=host.querySelector('input')!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));});}
async function submit(){await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
it('automatically requests the new account code and waits for a real confirmation',async()=>{
 await act(async()=>root.render(<VerifyRegistrationPage/>));
 expect(mocks.post.mock.calls[0][0]).toBe('/mobile-security/email/request');
 await code('123');await submit();expect(mocks.post).toHaveBeenCalledTimes(1);
 await code('123456');mocks.post.mockResolvedValueOnce({data:{}});await submit();expect(mocks.refresh).not.toHaveBeenCalled();
 mocks.post.mockResolvedValueOnce({data:{emailVerified:true}});mocks.refresh.mockImplementation(async()=>{mocks.user={...mocks.user,emailVerified:true,registrationPending:false};});
 await submit();expect(mocks.refresh).toHaveBeenCalledOnce();expect(mocks.navigate).toHaveBeenCalled();
 expect(mocks.post.mock.calls.filter(([url])=>url.endsWith('/request'))).toHaveLength(1);
});
it('an old unverified login is not sent an email or put into signup verification',async()=>{
 mocks.user={...mocks.user,registrationPending:undefined};
 await act(async()=>root.render(<VerifyRegistrationPage/>));
 expect(mocks.post).not.toHaveBeenCalled();expect(mocks.navigate).toHaveBeenCalled();
});
it('keeps the code field available when another tab already sent the code',async()=>{
 mocks.post.mockRejectedValueOnce({response:{status:429,data:{message:'Wait'}}});
 await act(async()=>root.render(<VerifyRegistrationPage/>));
 expect(host.querySelector('input')).not.toBeNull();
 const resend=[...host.querySelectorAll('button')].find(item=>item.textContent?.includes('Resend in'))!;
 expect(resend.disabled).toBe(true);await click('Sign out');expect(mocks.logout).toHaveBeenCalledOnce();
});
it('guards only incomplete new registrations, preserving legacy access',async()=>{
 const tree=<MemoryRouter initialEntries={['/student']}><Routes><Route element={<ProtectedRoute/>}><Route path="/student" element={<p>Student home</p>}/><Route path="/account/verify-registration" element={<p>Finish signup</p>}/></Route></Routes></MemoryRouter>;
 await act(async()=>root.render(tree));expect(host.textContent).toContain('Finish signup');
 await act(async()=>root.unmount());root=createRoot(host);mocks.user={...mocks.user,registrationPending:false};
 await act(async()=>root.render(tree));expect(host.textContent).toContain('Student home');
});
