"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard", short: "Home", ico: "⌂" },
  { href: "/templates", label: "Templates", short: "Templates", ico: "▦" },
  { href: "/editor", label: "Editor", short: "Editor", ico: "✎" },
  { href: "/library", label: "My Carousels", short: "Library", ico: "▤" },
];

export default function Shell({ children }) {
  const path = usePathname();
  const isActive = (href) =>
    href === "/" ? path === "/" : path?.startsWith(href);
  // The Editor is a focused full-screen workspace (Canva pattern):
  // no app sidebar / bottom nav there — its own top bar is the only chrome.
  if (path?.startsWith("/editor")) {
    return <div className="main bare">{children}</div>;
  }
  return (
    <>
      <aside className="side">
        <div className="logo-row">
          <div className="logo">C</div>
          <div>
            <b>Carousel Studio</b>
            <small>@thealgorithm.ai</small>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={isActive(n.href) ? "active" : ""}>
              <span className="ico">{n.ico}</span> {n.label}
            </Link>
          ))}
          <a href="/slide-templates.html">
            <span className="ico">▨</span> Slide Templates
          </a>
          <a href="https://newsletter.thealgorithmai.com/panel.html" target="_blank" rel="noreferrer">
            <span className="ico">✉</span> Newsletter Settings
          </a>
          <a href="#">
            <span className="ico">⚙</span> Settings
          </a>
        </nav>
        <Link className="newbtn" href="/templates">
          + Notun Carousel
        </Link>
        <div className="foot">1080 × 1350 · IG ready</div>
      </aside>
      <div className="main">{children}</div>
      <nav className="bottomnav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={isActive(n.href) ? "active" : ""}>
            <span className="ico">{n.ico}</span>
            {n.short}
          </Link>
        ))}
        <a href="/slide-templates.html">
          <span className="ico">▨</span>
          Slides
        </a>
        <a href="https://newsletter.thealgorithmai.com/panel.html" target="_blank" rel="noreferrer">
          <span className="ico">✉</span>
          Newsletter
        </a>
      </nav>
    </>
  );
}
