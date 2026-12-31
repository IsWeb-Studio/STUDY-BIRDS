// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({google:vi.fn(),navigate:vi.fn(),register:vi.fn()}));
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
