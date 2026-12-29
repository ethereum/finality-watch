import Link from "next/link";

export type SitePage = "pq-orbit" | "bls-dc" | "pq-gasper" | "pq-dc";

export type SiteSection = {
  href: string;
  label: string;
};

const SITE_PAGES: readonly { id: SitePage; href: string; label: string }[] = [
  { id: "pq-orbit", href: "/pq-orbit", label: "PQ Orbit" },
  { id: "bls-dc", href: "/bls-dc", label: "BLS DC" },
  { id: "pq-gasper", href: "/pq-gasper", label: "PQ Gasper" },
  { id: "pq-dc", href: "/pq-dc", label: "PQ DC" },
];

const FEEDBACK_URL = "https://github.com/ethereum/finality-watch/issues/new/choose";

export function ExternalArrow() {
  return <span aria-hidden="true">↗</span>;
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function WipBanner() {
  return (
    <aside className="wip-banner" aria-label="Work in progress notice">
      <div>
        <strong>Work in progress</strong>
        <span>
          This research preview is under active development. {" "}
          <a
            aria-label="Share feedback on GitHub (opens in a new tab)"
            href={FEEDBACK_URL}
            rel="noreferrer"
            target="_blank"
          >
            Share feedback <ExternalArrow />
          </a>
        </span>
      </div>
    </aside>
  );
}

// The center links jump within the current page; the tabs switch pages and
// stay visible on phones, where the center links are hidden.
export function SiteHeader({
  current,
  sections,
}: {
  current: SitePage;
  sections?: readonly SiteSection[];
}) {
  return (
    <header className="site-header" id="top">
      <Link className="brand" href="/" aria-label="finality.watch home">
        <BrandMark />
        finality<span>.watch</span>
      </Link>
      {sections ? (
        <nav aria-label="Primary navigation" className="section-links">
          {sections.map((section) => (
            <a href={section.href} key={section.href}>
              {section.label}
            </a>
          ))}
        </nav>
      ) : null}
      <nav aria-label="Pages" className="page-tabs">
        {SITE_PAGES.map((page) => (
          <Link
            aria-current={page.id === current ? "page" : undefined}
            href={page.href}
            key={page.id}
          >
            {page.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter({ tagline }: { tagline: string }) {
  return (
    <footer>
      <a className="brand footer-brand" href="#top">
        <BrandMark />
        finality<span>.watch</span>
      </a>
      <p>{tagline}</p>
      <div className="footer-links">
        <a
          aria-label="Share feedback on GitHub (opens in a new tab)"
          href={FEEDBACK_URL}
          rel="noreferrer"
          target="_blank"
        >
          Share feedback <ExternalArrow />
        </a>
        <a
          aria-label="View finality.watch source on GitHub (opens in a new tab)"
          href="https://github.com/ethereum/finality-watch"
          rel="noreferrer"
          target="_blank"
        >
          View source <ExternalArrow />
        </a>
        <a href="#top">Back to top ↑</a>
      </div>
    </footer>
  );
}
