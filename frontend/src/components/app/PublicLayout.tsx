/**
 * Header/footer frame for public (signed-out) pages.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { institution } from "@/config/appConfig";
import { Brand } from "./Brand";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/announcements", label: "Announcements" },
  { to: "/portals", label: "Portals" },
  { to: "/portals", hash: "help", label: "Help" },
] as const;

export function PublicLayout({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const on = () => setScrolled(window.scrollY > 8); on(); window.addEventListener("scroll", on, { passive: true }); return () => window.removeEventListener("scroll", on); }, []);
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">Skip to content</a>
      <header className={cn("sticky top-0 z-30 border-b transition-[background-color,border-color] duration-200", scrolled ? "border-border bg-background/95 backdrop-blur" : "border-transparent bg-background")}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-1">
            <span className="tnum mr-3 hidden rounded-sm border border-border px-2 py-1 text-xs font-medium text-muted-foreground lg:inline">AY {institution.academicYear}</span>
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {NAV.map((n) => <Link key={n.label} to={n.to} {...("hash" in n ? { hash: n.hash } : {})} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground" activeProps={{ className: "text-foreground" }} activeOptions={{ exact: true, includeHash: true }}>{n.label}</Link>)}
            </nav>
            <Sheet>
              <SheetTrigger className="grid h-11 w-11 place-items-center rounded-md hover:bg-accent md:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></SheetTrigger>
              <SheetContent side="right" className="w-72 bg-background">
                <SheetTitle className="font-display">Menu</SheetTitle>
                <nav className="mt-6 grid gap-1" aria-label="Mobile">
                  <Link to="/" className="rounded-md px-3 py-3 font-medium hover:bg-accent">Home</Link>
                  {NAV.map((n) => <Link key={n.label} to={n.to} {...("hash" in n ? { hash: n.hash } : {})} className="rounded-md px-3 py-3 font-medium hover:bg-accent">{n.label}</Link>)}
                </nav>
                <p className="tnum mt-6 px-3 text-xs text-muted-foreground">Academic year {institution.academicYear}</p>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
      <main id="main" className="page-in flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-ink text-ivory">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="font-display text-xl font-semibold">{institution.name}</div>
          <div className="mt-1 text-sm text-ivory/70">{institution.unit}</div>
          <address className="mt-4 text-sm not-italic text-ivory/70">{institution.address}<br />{institution.email} · {institution.phone}</address>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-lime">Portals</h2>
          <ul className="mt-3 space-y-2 text-sm text-ivory/80">
            <li><Link to="/login/student" className="hover:text-ivory hover:underline">Student login</Link></li>
            <li><Link to="/login/faculty" className="hover:text-ivory hover:underline">Faculty login</Link></li>
            <li><Link to="/login/admin" className="hover:text-ivory hover:underline">Administrator login</Link></li>
            <li><Link to="/announcements" className="hover:text-ivory hover:underline">Announcements</Link></li>
          </ul>
        </div>
        <div id="support">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-lime">Support</h2>
          <ul className="mt-3 space-y-2 text-sm text-ivory/80">
            <li><Link to="/portals" hash="help" className="hover:text-ivory hover:underline">Examination helpdesk</Link></li>
            <li><Link to="/portals" hash="accessibility" className="hover:text-ivory hover:underline">Accessibility statement</Link></li>
            <li><Link to="/portals" hash="privacy" className="hover:text-ivory hover:underline">Privacy notice</Link></li>
            <li className="text-ivory/60">{institution.helpdeskHours}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ivory/10"><div className="tnum mx-auto max-w-7xl px-4 py-4 text-xs text-ivory/50 sm:px-6">© 2026 {institution.name}. Institution details are sample configuration.</div></div>
    </footer>
  );
}
