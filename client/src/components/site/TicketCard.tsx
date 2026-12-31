import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type TicketCardProps = {
  to: string;
  title: ReactNode;
  image?: string;
  imageAlt?: string;
  /** Logos and certificates are shown whole on white; photos fill the paper. */
  whole?: boolean;
  /** One short line above the title, such as a place or a date. */
  note?: ReactNode;
  children?: ReactNode;
  /** The most important fact, printed on the stub. */
  figure?: ReactNode;
  figureLabel?: ReactNode;
  action: ReactNode;
};

/** Something that can be opened or booked, drawn as a ticket with its stub below. */
export const TicketCard = ({ to, title, image, imageAlt = "", whole, note, children, figure, figureLabel, action }: TicketCardProps) => (
  <Link to={to} className="tile tile-tall">
    <span className="tile-main">
      <span aria-hidden="true" className="pass-paper" />
      <span className={`tile-image ${image ? (whole ? "!bg-white" : "") : "tile-image-empty"}`}>
        {image ? <img src={image} alt={imageAlt} loading="lazy" decoding="async" className={whole ? "object-contain p-5" : "object-cover"} /> : null}
      </span>
      <span className="block px-5 pb-5 pt-4">
        {note ? <span className="block text-base text-slate-600">{note}</span> : null}
        <span className="ticket-font mt-0.5 block text-xl font-bold leading-8 text-brand-900">{title}</span>
        {children ? <span className="mt-2.5 block text-base leading-7 text-slate-700">{children}</span> : null}
      </span>
    </span>
    <span className="tile-stub">
      <span aria-hidden="true" className="pass-paper" />
      {figure ? (
        <span className="min-w-0">
          {figureLabel ? <span className="block text-sm text-slate-600">{figureLabel}</span> : null}
          <span className="ticket-font block whitespace-nowrap text-lg font-bold tabular-nums">{figure}</span>
        </span>
      ) : <span aria-hidden="true" className="ticket-barcode h-8 w-20" />}
      <span className="button-ticket shrink-0">{action}</span>
    </span>
  </Link>
);
