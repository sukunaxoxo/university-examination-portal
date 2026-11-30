/**
 * URL /portals — choose Student, Faculty or Admin sign-in.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { GraduationCap, Landmark, PenTool, ShieldCheck } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { institution } from "@/config/appConfig";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/portals")({
  head: () => seo("Choose your portal", "Sign in to the student, faculty or administrator examination portal."),
  component: Portals,
});

const ITEMS = [
  { to: "/login/student", role: "student", title: "Student Portal", text: "For enrolled students. View your examination schedule, sit online examinations, practise and see published results.", icon: GraduationCap },
  { to: "/login/faculty", role: "faculty", title: "Faculty Portal", text: "For teaching staff assigned to subjects and classes. Prepare questions, schedule examinations and manage evaluation.", icon: PenTool },
  { to: "/login/admin", role: "admin", title: "Administrator Portal", text: "For authorised examination office staff. Manage accounts, departments, classes, subjects and institutional settings.", icon: Landmark },
] as const;

function Portals() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">Choose your portal</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Selecting a portal only chooses where you sign in. What you can see is decided by your university account.</p>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {ITEMS.map((p) => (
            <div key={p.to} data-role={p.role} className="grid gap-4 py-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
              <div className="grid h-12 w-12 place-items-center rounded-md bg-role text-role-foreground"><p.icon className="h-6 w-6" /></div>
              <div><h2 className="font-display text-xl font-semibold">{p.title}</h2><p className="mt-1 text-sm text-muted-foreground">{p.text}</p></div>
              <Link to={p.to} className="press inline-flex h-11 items-center justify-center rounded-md bg-role px-5 text-sm font-semibold text-role-foreground hover:opacity-90">Sign in</Link>
            </div>
          ))}
        </div>
        <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> Access is limited to authorised university accounts. Student and faculty accounts are created by the examination office; there is no self-registration.</p>
        <section id="help" className="mt-14 grid gap-8 md:grid-cols-3">
          <div><h2 className="font-display text-xl font-semibold">Helpdesk</h2><p className="mt-2 text-sm text-muted-foreground">{institution.email}<br />{institution.phone}<br />{institution.helpdeskHours}</p></div>
          <div id="accessibility"><h2 className="font-display text-xl font-semibold">Accessibility</h2><p className="mt-2 text-sm text-muted-foreground">The portal supports keyboard navigation, screen readers and reduced-motion settings. Contact the helpdesk to request examination accommodations.</p></div>
          <div id="privacy"><h2 className="font-display text-xl font-semibold">Privacy</h2><p className="mt-2 text-sm text-muted-foreground">Examination records are processed by the university for assessment purposes only. Results are visible to you only after official publication.</p></div>
        </section>
      </div>
    </PublicLayout>
  );
}
