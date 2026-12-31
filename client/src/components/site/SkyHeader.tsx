import type { ReactNode } from "react";

type SkyHeaderProps = {
  title: ReactNode;
  /** The text under the title. */
  body?: ReactNode;
  /** Filters, links or buttons that belong to the header. */
  children?: ReactNode;
  /** A picture or a ticket beside the title on wide screens. */
  aside?: ReactNode;
};

/** The top of every public page: the same clouds as the home ticket, melting into the page. */
export const SkyHeader = ({ title, body, children, aside }: SkyHeaderProps) => (
  <header className="sky-header">
    <div aria-hidden="true" className="sky-clouds" />
    <div className={`container-shell relative ${aside ? "grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]" : ""}`}>
      <div className="min-w-0">
        <h1>{title}</h1>
        {body ? <div className="sky-body">{body}</div> : null}
        {children ? <div className="mt-7">{children}</div> : null}
      </div>
      {aside ? <div className="min-w-0">{aside}</div> : null}
    </div>
  </header>
);

/** A strip of the same sky that closes a page with one thing to do. */
export const SkyBand = ({ title, body, children }: { title: ReactNode; body?: ReactNode; children: ReactNode }) => (
  <section className="sky-band">
    <div aria-hidden="true" className="sky-clouds" />
    <div className="container-shell relative text-center">
      <h2>{title}</h2>
      {body ? <p className="sky-body mx-auto">{body}</p> : null}
      <div className="mt-7 flex justify-center">{children}</div>
    </div>
  </section>
);
