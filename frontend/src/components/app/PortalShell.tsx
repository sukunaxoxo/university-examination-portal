/**
 * Signed-in portal frame: sidebar nav (from config/navigation), top bar, mobile drawer, role accent.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { LogOut, Menu, UserRound } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NAVIGATION } from "@/config/navigation";
import { ROLE_META } from "@/config/roles";
import { institution } from "@/config/appConfig";
import { useLogout, useSession } from "@/hooks/useSession";
import type { AuthUser, Role } from "@/types/api";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BrandMark } from "./Brand";
import { NotificationBell } from "./NotificationBell";
import { PageSkeleton, StatePanel, ErrorState } from "./feedback";
import { Button } from "@/components/ui/button";

function NavList({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const items = NAVIGATION[role];
  // Longest matching prefix wins, so /admin/users/students highlights "Students", not "Users".
  const active = items.filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
  return (
    <ul className="space-y-0.5">
      {items.map((i) => {
        const on = active === i.to;
        return (
          <li key={i.to}>
            <Link to={i.to} onClick={onNavigate} aria-current={on ? "page" : undefined} className={cn("relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-150", on ? "bg-role-soft text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
              <span className={cn("absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-role transition-transform duration-200", on ? "scale-y-100" : "scale-y-0")} aria-hidden="true" />
              <i.icon className={cn("h-4 w-4 shrink-0", on && "text-role")} aria-hidden="true" />{i.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarBody({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-4">
        <BrandMark />
        <div className="min-w-0 leading-tight"><div className="truncate font-display text-sm font-semibold">{institution.name}</div><div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-role">{ROLE_META[role].portal}</div></div>
      </div>
      <nav aria-label={`${ROLE_META[role].portal} navigation`} className="flex-1 overflow-y-auto p-3"><NavList role={role} {...(onNavigate ? { onNavigate } : {})} /></nav>
      <div className="tnum border-t border-border px-4 py-3 text-xs text-muted-foreground">Academic year {institution.academicYear}</div>
    </div>
  );
}

function UserMenu({ user }: { user: AuthUser }) {
  const logout = useLogout();
  const navigate = useNavigate();
  const meta = ROLE_META[user.role];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex min-h-10 items-center gap-2 rounded-md px-1.5 hover:bg-accent" aria-label="Account menu">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-role text-xs font-bold text-role-foreground">{initials(user.full_name)}</span>
        <span className="hidden text-left leading-tight sm:block"><span className="block max-w-40 truncate text-sm font-medium">{user.full_name}</span><span className="block text-[11px] text-muted-foreground">{meta.label}</span></span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal"><div className="truncate font-medium">{user.full_name}</div><div className="truncate text-xs text-muted-foreground">{user.email}</div></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link to={`/${meta.slug}/profile`}><UserRound /> Profile</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={() => logout.mutate(undefined, { onSettled: () => void navigate({ to: meta.login }) })}><LogOut /> Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Guarded portal layout. Identity comes from GET /auth/me/; the role it returns decides access.
 * Frontend guards are UX only — Django permissions are the real boundary.
 */
export function PortalLayout({ role }: { role: Role }) {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const meta = ROLE_META[role];
  const user = session.data;
  const bare = location.pathname.endsWith("/attempt"); // distraction-minimised exam screen

  useEffect(() => {
    if (session.isSuccess && !user) void navigate({ to: meta.login, search: { redirect: location.pathname }, replace: true });
    if (user && user.status === "SUSPENDED") void navigate({ to: "/account-suspended", replace: true });
    if (user && user.status === "PENDING") void navigate({ to: "/account-pending", replace: true });
  }, [session.isSuccess, user, navigate, meta.login, location.pathname]);

  if (session.isPending || (session.isSuccess && !user)) return <div data-role={meta.slug} className="mx-auto max-w-6xl p-6"><PageSkeleton /></div>;
  if (session.isError) return <div className="mx-auto max-w-xl p-6"><ErrorState error={session.error} onRetry={() => void session.refetch()} /></div>;
  if (!user) return null;
  if (user.role !== role) {
    const own = ROLE_META[user.role];
    return <div data-role={own.slug}><StatePanel code="403" tone="danger" title="Access denied" description={`You are signed in as ${own.label.toLowerCase()} and cannot open the ${meta.portal}. Access is decided by your university account, not the page address.`} actions={<><Button asChild><Link to={own.home}>Go to {own.portal}</Link></Button><Button asChild variant="outline"><Link to="/">Portal home</Link></Button></>} /></div>;
  }
  if (bare) return <div data-role={meta.slug} className="min-h-screen bg-background"><Outlet /></div>;

  return (
    <div data-role={meta.slug} className="min-h-screen bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">Skip to content</a>
      <aside className="no-print sticky top-0 hidden h-screen border-r border-border bg-sidebar lg:block"><SidebarBody role={role} /></aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-0" data-role={meta.slug}><SheetTitle className="sr-only">Navigation</SheetTitle><SidebarBody role={role} onNavigate={() => setOpen(false)} /></SheetContent>
      </Sheet>
      <div className="min-w-0">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur sm:px-6">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-md hover:bg-accent lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1 truncate text-sm text-muted-foreground lg:hidden"><span className="font-semibold text-role">{meta.portal}</span></div>
          <div className="hidden flex-1 lg:block" />
          <NotificationBell role={role} />
          <UserMenu user={user} />
        </header>
        <main id="portal-main" key={location.pathname} className="page-in print-full mx-auto max-w-7xl px-3 py-6 sm:px-6 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}

export function PortalPage({ children }: { children: ReactNode }) { return <>{children}</>; }
