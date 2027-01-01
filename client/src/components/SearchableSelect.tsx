import {useEffect,useRef,useState} from "react";
import {ChevronDown,Search} from "lucide-react";
import {useLanguage} from "../hooks/useLanguage";
export const SearchableSelect = ({
  value, onChange, options, placeholder, required,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  required?: boolean;
}) => {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const filtered = options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()));
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={placeholder}
        onClick={() => { setOpen((o) => !o); setSearch(""); }}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-start outline-none focus:ring"
      >
        <span className={selected ? "text-slate-900" : "text-slate-400"}>{selected?.label || placeholder}</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={language === "ar" ? "البحث في الخيارات" : "Search options"}
                onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                placeholder={language === "ar" ? "بحث..." : "Search..."}
                className="w-full rounded-xl border border-slate-200 py-2 ps-9 pe-4 text-sm outline-none focus:ring"
              />
            </div>
          </div>
          <div className="max-h-52 overflow-y-auto pb-2">
            {!required && (
              <button type="button" onClick={() => { onChange(""); setOpen(false); }}
                className="w-full px-4 py-2 text-start text-sm text-slate-400 hover:bg-slate-50">
                {placeholder}
              </button>
            )}
            {filtered.map((o) => (
              <button key={o.value} type="button"
                onClick={() => { onChange(o.value); setOpen(false); }}
                className={`w-full px-4 py-2 text-start text-sm hover:bg-slate-50 ${o.value === value ? "font-semibold text-slate-900 bg-slate-50" : "text-slate-700"}`}>
                {o.label}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-4 py-3 text-center text-sm text-slate-400">{language === "ar" ? "لا توجد نتائج" : "No results"}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

