import { forwardRef, useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLanguage } from "../../../hooks/useLanguage";

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & { label: string; error?: string };

/** The one text field of the account pages. Password fields get a button that shows what was typed. */
export const GlassField = forwardRef<HTMLInputElement, FieldProps>(function GlassField({ label, error, type, ...props }, ref) {
  const { language } = useLanguage(), ar = language === "ar", made = useId(), id = props.id ?? made, [shown, setShown] = useState(false), secret = type === "password";
  return (
    <div>
      <label htmlFor={id} className="glass-label">{label}</label>
      <div className="glass-box" data-glass-box="">
        <input ref={ref} {...props} id={id} type={secret && shown ? "text" : type} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className="glass-input" />
        {secret ? <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? (ar ? "إخفاء كلمة المرور" : "Hide password") : (ar ? "إظهار كلمة المرور" : "Show password")} className="glass-eye">{shown ? <EyeOff size={19} /> : <Eye size={19} />}</button> : null}
      </div>
      {error ? <p id={`${id}-error`} role="alert" className="glass-error">{error}</p> : null}
    </div>
  );
});

type CodeProps = { label: string; value: string; onChange: (code: string) => void; onEnter?: () => void; error?: string; hint?: string; autoFocus?: boolean; length?: number };

/** One real field drawn as separate cells, so pasting and the phone's code suggestion keep working. */
export const GlassCode = ({ label, value, onChange, onEnter, error, hint, autoFocus, length = 6 }: CodeProps) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="glass-label">{label}</label>
      <div dir="ltr" className="glass-box glass-code" data-glass-box="">
        <input id={id} type="text" inputMode="numeric" autoComplete="one-time-code" pattern={`[0-9]{${length}}`} maxLength={length} value={value} autoFocus={autoFocus} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))} onKeyDown={(e) => { if (e.key === "Enter" && onEnter) { e.preventDefault(); onEnter(); } }} />
        <div aria-hidden="true">{Array.from({ length }, (_, i) => <span key={i} data-next={i === Math.min(value.length, length - 1) || undefined}>{value[i] ?? ""}</span>)}</div>
      </div>
      {hint ? <p role="status" className="glass-hint">{hint}</p> : null}
      {error ? <p id={`${id}-error`} role="alert" className="glass-error">{error}</p> : null}
    </div>
  );
};
