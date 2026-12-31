// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({google:vi.fn(),navigate:vi.fn(),register:vi.fn(),post:vi.fn()}));
vi.mock('../../lib/api',()=>({api:{post:mocks.post}}));
vi.mock('../../hooks/useAuth',()=>({useAuth:()=>({user:null,googleLogin:mocks.google,register:mocks.register})}));
vi.mock('../../hooks/useLanguage',()=>({useLanguage:()=>({language:'en',t:(key:string)=>key})}));
vi.mock('../../components/seo/Seo',()=>({Seo:()=>null}));
vi.mock('../../components/auth/GoogleSignInButton',()=>({GoogleSignInButton:({onCredential}:any)=><button onClick={()=>onCredential('google-fixture')}>Google signup</button>}));
vi.mock('react-router-dom',async()=>({...await vi.importActual<typeof import('react-router-dom')>('react-router-dom'),useNavigate:()=>mocks.navigate}));
import {RegisterPage} from './RegisterPage';
let root:ReturnType<typeof createRoot>,host:HTMLDivElement;
beforeEach(()=>{vi.resetAllMocks();(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
it('new Google signup exposes the existing server email challenge and confirms before navigation',async()=>{
 mocks.google.mockRejectedValueOnce({isAxiosError:true,response:{status:428,data:{requiresEmailVerification:true}}});
 await act(async()=>root.render(<MemoryRouter><RegisterPage/></MemoryRouter>));
 await act(async()=>[...host.querySelectorAll('button')].find(item=>item.textContent==='Google signup')!.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 expect(mocks.navigate).not.toHaveBeenCalled();
 const input=host.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]')!;
 expect(input).not.toBeNull();
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'123456');input.dispatchEvent(new Event('input',{bubbles:true}));});
 mocks.google.mockResolvedValueOnce({_id:'new',role:'student',emailVerified:true,registrationPending:false});
 await act(async()=>host.querySelectorAll('form')[1].dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(mocks.google).toHaveBeenLastCalledWith('google-fixture','123456',undefined);
 expect(mocks.navigate).toHaveBeenCalled();
});

const input = async (host: HTMLElement, selector: string, value: string) => {
 const element=host.querySelector<HTMLInputElement>(selector)!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));});
};
const submit = async (host:HTMLElement) => {
 await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
};
const startSignup = async () => {
 mocks.register.mockRejectedValueOnce({isAxiosError:true,response:{status:428,data:{requiresRegistrationVerification:true,registrationId:'pending-fixture'}}});
 await act(async()=>root.render(<MemoryRouter><RegisterPage/></MemoryRouter>));
 await input(host,'input[name="name"]','New Student');
 await input(host,'input[name="email"]','student@example.test');
 await input(host,'input[name="password"]','Sparrow!Secure2026');
 await submit(host);
};
it('keeps signup on the code screen and navigates only after a correct confirmation',async()=>{
 await startSignup();
 expect(mocks.register).toHaveBeenCalledTimes(1);
 expect(mocks.navigate).not.toHaveBeenCalled();
 expect(host.textContent).toContain('No account has been created yet');
 await input(host,'input[autocomplete="one-time-code"]','111111');
 mocks.register.mockRejectedValueOnce({isAxiosError:true,response:{status:400,data:{message:'Invalid code'}}});
 await submit(host);
 expect(mocks.navigate).not.toHaveBeenCalled();
 expect(host.textContent).toContain('Invalid code');
 await input(host,'input[autocomplete="one-time-code"]','123456');
 mocks.register.mockResolvedValueOnce({_id:'verified',role:'student',emailVerified:true});
 await submit(host);
 expect(mocks.register).toHaveBeenLastCalledWith(expect.objectContaining({email:'student@example.test',password:'Sparrow!Secure2026',registrationId:'pending-fixture',registrationCode:'123456'}));
 expect(mocks.navigate).toHaveBeenCalledTimes(1);
});
it('cancels a pending signup without logging in or submitting account creation',async()=>{
 await startSignup();
 mocks.post.mockResolvedValueOnce({data:{}});
 await act(async()=>[...host.querySelectorAll('button')].find(item=>item.textContent==='Cancel signup')!.click());
 expect(mocks.post).toHaveBeenCalledWith('/auth/register-web/cancel',{registrationId:'pending-fixture'});
 expect(mocks.register).toHaveBeenCalledTimes(1);
 expect(mocks.navigate).not.toHaveBeenCalled();
 expect(host.querySelector('input[autocomplete="one-time-code"]')).toBeNull();
});
