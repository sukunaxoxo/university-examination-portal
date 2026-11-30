/**
 * URL / — public landing gateway: institution intro, portal entry points and latest announcements.
 */
import { useRef, type PointerEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, GraduationCap, Landmark, PenTool, Megaphone } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatusChip } from "@/components/app/data";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/app/feedback";
import { publicService } from "@/services/publicService";
import { institution } from "@/config/appConfig";
import { fmtDate } from "@/lib/format";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => seo("Examinations, in one place", "Official entry point for students, faculty and administrators of the university examination system."),
  component: Landing,
});

const PORTALS = [
  { to: "/login/student", label: "Student Portal", text: "Sit scheduled examinations, practise by topic, and view published results.", icon: GraduationCap, cls: "bg-cobalt text-ivory lg:row-span-2", num: "01" },
  { to: "/login/faculty", label: "Faculty Portal", text: "Build question banks, schedule examinations, review submissions and release results.", icon: PenTool, cls: "bg-coral text-ink", num: "02" },
  { to: "/login/admin", label: "Administrator Portal", text: "Manage the academic structure, accounts and institution-wide oversight.", icon: Landmark, cls: "bg-ink text-ivory", num: "03" },
] as const;

function Landing() {
  const q = useQuery({ queryKey: ["public", "announcements", "home"], queryFn: () => publicService.announcements({ page_size: 4 }) });
  const urgent = q.data?.results.find((a) => a.priority === "URGENT");
  const shapes = useRef<HTMLDivElement>(null);
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || !shapes.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    shapes.current.style.transform = `translate3d(${x * 14}px, ${y * 10}px, 0)`;
  };
  return (
    <PublicLayout>
      {urgent && (
        <div className="border-b border-coral/30 bg-coral/15">
          <Link to="/announcements/$id" params={{ id: urgent.id }} className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 text-sm sm:px-6">
            <StatusChip status="URGENT" /><span className="min-w-0 flex-1 truncate font-medium">{urgent.title}</span><ArrowUpRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      )}
      <section className="relative overflow-hidden" onPointerMove={onMove}>
        <div ref={shapes} className="pointer-events-none absolute inset-0 transition-transform duration-500 ease-out" aria-hidden="true">
          <div className="absolute -right-24 top-10 h-72 w-72 rounded-full border-[28px] border-lime/70" />
          <div className="grid-paper absolute bottom-0 left-0 h-48 w-1/2 opacity-60" />
        </div>
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-12 pt-14 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-20">
          <div>
            <p className="rise-in tnum text-xs font-semibold uppercase tracking-[0.2em] text-cobalt">{institution.unit} · AY {institution.academicYear}</p>
            <h1 className="mt-4 font-display text-5xl font-semibold leading-[0.98] sm:text-6xl lg:text-7xl">
              <span className="rise-in block" style={{ animationDelay: "60ms" }}>Examinations,</span>
              <span className="rise-in block italic text-cobalt" style={{ animationDelay: "140ms" }}>in one place.</span>
            </h1>
            <p className="rise-in mt-6 max-w-lg text-base text-muted-foreground" style={{ animationDelay: "220ms" }}>
              The official examination system of {institution.name}. Examinations are scheduled by faculty, timed by the university server, and results are released only after evaluation and approval.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-rows-2">
            {PORTALS.map((p, i) => (
              <Link key={p.to} to={p.to} className={cn("press group rise-in relative flex min-h-44 flex-col justify-between overflow-hidden rounded-lg p-5 shadow-panel transition-[transform,box-shadow] duration-200 hover:-translate-y-1 focus-visible:-translate-y-1", p.cls, i === 0 && "sm:row-span-2 sm:min-h-[22rem]")} style={{ animationDelay: `${260 + i * 60}ms` }}>
                <div className="flex items-start justify-between"><p.icon className="h-7 w-7 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:rotate-[-4deg]" aria-hidden="true" /><span className="tnum font-display text-sm opacity-70">{p.num}</span></div>
                <div>
                  <h2 className="font-display text-2xl font-semibold">{p.label}</h2>
                  <p className="mt-1.5 text-sm opacity-85">{p.text}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold">Sign in <ArrowUpRight className="h-4 w-4" /></span>
                  <span className="absolute inset-x-5 bottom-3 h-px origin-left scale-x-0 bg-current transition-transform duration-300 group-hover:scale-x-100" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 sm:px-6" aria-labelledby="ann-h">
        <div className="flex items-end justify-between border-b border-ink pb-3">
          <h2 id="ann-h" className="flex items-center gap-2 font-display text-2xl font-semibold"><Megaphone className="h-5 w-5 text-coral" /> Notices &amp; announcements</h2>
          <Link to="/announcements" className="text-sm font-semibold text-cobalt hover:underline">All announcements</Link>
        </div>
        {q.isError ? <div className="mt-4"><ErrorState error={q.error} onRetry={() => void q.refetch()} compact /></div> : (
          <ol className="divide-y divide-border">
            {(q.data?.results ?? Array.from({ length: 4 }, () => null)).map((a, i) => a ? (
              <li key={a.id}>
                <Link to="/announcements/$id" params={{ id: a.id }} className="group grid gap-1 py-4 sm:grid-cols-[9rem_1fr_auto] sm:items-baseline sm:gap-6">
                  <span className="tnum text-sm text-muted-foreground">{fmtDate(a.published_at)}</span>
                  <span className="min-w-0"><span className="font-medium group-hover:underline">{a.title}</span><span className="mt-0.5 block text-sm text-muted-foreground">{a.summary}</span></span>
                  <span className="flex gap-1.5"><StatusChip status={a.category} label={a.category.toLowerCase()} />{a.priority !== "NORMAL" && <StatusChip status={a.priority} />}</span>
                </Link>
              </li>
            ) : <li key={i} className="py-4"><Skeleton className="h-10 w-full" /></li>)}
          </ol>
        )}
      </section>
    </PublicLayout>
  );
}
