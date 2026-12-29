import type { ReactNode } from "react";
import { SiteFooter, SiteHeader, WipBanner, type SitePage } from "./SiteChrome";

export function UnderConstruction({
  children,
  current,
  kicker,
  title,
}: {
  children: ReactNode;
  current: SitePage;
  kicker: string;
  title: string;
}) {
  return (
    <main>
      <WipBanner />
      <SiteHeader current={current} />
      <section className="under-construction">
        <p className="section-kicker">{kicker}</p>
        <h1>{title}</h1>
        <div className="network-status is-snapshot">
          <span aria-hidden="true" className="status-dot" />
          Under construction
        </div>
        {children}
      </section>
      <SiteFooter tagline="How a post-quantum Ethereum would finalize." />
    </main>
  );
}
