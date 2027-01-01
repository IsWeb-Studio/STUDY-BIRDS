import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {ProgramsPage} from './ProgramsPage';
import {programService} from '../services/programService';
vi.mock('../hooks/useLanguage',()=>({useLanguage:()=>({language:'ar',t:(v:string)=>v,tv:(v:string)=>v})}));
vi.mock('../hooks/useContentTranslation',()=>({useContentTranslation:()=>((v:string)=>v)}));
vi.mock('../components/seo/Seo',()=>({Seo:()=>null}));
vi.mock('../components/site/SkyHeader',()=>({SkyHeader:()=>null}));
vi.mock('../services/programService',()=>({programService:{getAll:vi.fn(),getFilterOptions:vi.fn()}}));
vi.mock('../services/universityService',()=>({universityService:{getAll:async()=>[]}}));
vi.mock('../services/contentService',()=>({contentService:{getCountries:async()=>[],getStudyFields:async()=>[]}}));
let root:Root,host:HTMLDivElement;
afterEach(()=>{act(()=>root?.unmount());host?.remove();vi.useRealTimers();vi.clearAllMocks();});
it('selects existing program offers, searches without changing selection, and clears dependent choices on main field change',async()=>{
  (globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  vi.useFakeTimers();
  vi.mocked(programService.getAll).mockResolvedValue([]);
  vi.mocked(programService.getFilterOptions).mockResolvedValue({
    categories:[{key:'engineering',ar:'الهندسة',en:'Engineering'},{key:'social',ar:'العلوم الاجتماعية',en:'Social sciences'}],
    categoryChoices:[],
    fields:[{name:'الهندسة المدنية',aliases:['الهندسة المدنية'],categoryKey:'engineering'},{name:'علم النفس',aliases:['علم النفس'],categoryKey:'social'}],
    programTitles:['Civil Engineering','Psychology'],
  });
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
  await act(async()=>{root.render(<MemoryRouter initialEntries={['/programs?mainCategory=engineering&fieldOfStudy=الهندسة المدنية&programTitle=Civil%20Engineering']}><ProgramsPage/></MemoryRouter>);});
  await act(async()=>{vi.advanceTimersByTime(250);});
  const button=(name:string)=>host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  expect(button('كل البرامج').textContent).toContain('Civil Engineering');
  await act(async()=>button('كل البرامج').click());
  const input=host.querySelector<HTMLInputElement>('input[aria-label="البحث في الخيارات"]')!;
  await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'Civil');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(vi.mocked(programService.getAll).mock.calls.slice(-1)[0]?.[0]?.programTitle).toBe('Civil Engineering');
  expect([...host.querySelectorAll('button')].some(row=>row.textContent==='Psychology')).toBe(false);
  const category=host.querySelector<HTMLSelectElement>('select[aria-label="المجال الرئيسي"]')!;
  await act(async()=>{category.value='social';category.dispatchEvent(new Event('change',{bubbles:true}));});
  const params=vi.mocked(programService.getAll).mock.calls.slice(-1)[0]?.[0];
  expect(params?.mainCategory).toBe('social');expect(params?.fieldOfStudy).toBe('');expect(params?.programTitle).toBe('');
  await act(async()=>button('كل التخصصات').click());
  const psychology=[...host.querySelectorAll('button')].find(row=>row.textContent==='علم النفس')!;
  await act(async()=>psychology.click());
  expect(vi.mocked(programService.getAll).mock.calls.slice(-1)[0]?.[0]?.fieldOfStudy).toBe('علم النفس');
});

