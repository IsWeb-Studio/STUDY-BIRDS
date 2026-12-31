import { ChevronDown } from "lucide-react";
import type { Faq } from "../../types";

/** Questions on plain lines; one is open at a time. */
export const Questions = ({ faqs, openId, onToggle }: { faqs: Faq[]; openId: string | null; onToggle: (id: string) => void }) => (
  <div className="questions">
    {faqs.map((faq) => {
      const open = openId === faq._id;
      return (
        <div key={faq._id}>
          <h3 className="text-lg font-semibold">
            <button type="button" aria-expanded={open} aria-controls={`faq-${faq._id}`} onClick={() => onToggle(faq._id)} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-start">
              {faq.question}
              <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 transition ${open ? "rotate-180" : ""}`} />
            </button>
          </h3>
          {open ? <p id={`faq-${faq._id}`} className="whitespace-pre-line pb-6 text-lg leading-9 text-slate-700">{faq.answer}</p> : null}
        </div>
      );
    })}
  </div>
);
