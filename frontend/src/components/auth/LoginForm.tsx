/**
 * Role-specific sign-in form; on success routes to the role's dashboard or a status page.
 */
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Eye, EyeOff, LifeBuoy, ShieldCheck, GraduationCap, PenTool, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brand } from "@/components/app/Brand";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { useLogin } from "@/hooks/useSession";
import { ROLE_META } from "@/config/roles";
import { appConfig, institution } from "@/config/appConfig";
import { DEMO_PASSWORD } from "@/mocks/data";
import { isApiError } from "@/lib/api/errors";
import type { Role } from "@/types/api";
import { cn } from "@/lib/utils";

const schema = z.object({
  username_or_email: z.string().trim().min(1, "Enter your university email or username."),
  password: z.string().min(1, "Enter your password."),
});
type Values = z.infer<typeof schema>;

const COPY: Record<Role, { title: string; text: string; icon: typeof GraduationCap }> = {
  STUDENT: { title: "Sign in to sit your examinations", text: "Use the university account issued with your enrolment. Your roll number and class come from the registrar's records.", icon: GraduationCap },
  FACULTY: { title: "Sign in to prepare and conduct examinations", text: "Faculty accounts are provisioned and approved by the examination office.", icon: PenTool },
  ADMIN: { title: "Administrator sign-in", text: "Restricted to authorised examination office staff. All actions are recorded in the audit log.", icon: Landmark },
};
const DEMO: Record<Role, string[]> = { STUDENT: ["student.demo@university.test", "pending.demo@university.test", "suspended.demo@university.test"], FACULTY: ["faculty.demo@university.test"], ADMIN: ["admin.demo@university.test"] };

export function LoginForm({ role, redirect }: { role: Role; redirect?: string | undefined }) {
  const meta = ROLE_META[role];
  const copy = COPY[role];
  const navigate = useNavigate();
  const login = useLogin();
  const [show, setShow] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { username_or_email: "", password: "" } });

  const onSubmit = handleSubmit((v) => login.mutate({ ...v, portal: role }, {
    onSuccess: () => { const safe = redirect && redirect.startsWith(`/${meta.slug}/`) ? redirect : meta.home; void navigate({ to: safe }); },
    onError: (e) => {
      if (isApiError(e) && e.code === "ACCOUNT_PENDING") void navigate({ to: "/account-pending" });
      if (isApiError(e) && e.code === "ACCOUNT_SUSPENDED") void navigate({ to: "/account-suspended" });
    },
  }));
  const err = login.error;
  const Icon = copy.icon;

  return (
    <div data-role={meta.slug} className="grid min-h-screen bg-background lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className={cn("relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between", role === "ADMIN" ? "bg-ink text-ivory" : role === "FACULTY" ? "bg-coral text-ink" : "bg-cobalt text-ivory")}>
        <div className="grid-paper pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative text-xs font-semibold uppercase tracking-[0.2em] opacity-80">{institution.name} · {institution.academicYear}</div>
        <div className="relative">
          <Icon className="mb-6 h-10 w-10" aria-hidden="true" />
          <p className="font-display text-5xl font-semibold leading-[1.05]">{meta.portal}</p>
          <p className="mt-4 max-w-md text-sm opacity-80">{institution.unit}</p>
        </div>
        <svg className="relative h-16 w-full opacity-60" viewBox="0 0 400 60" aria-hidden="true"><path d="M0 50 H400 M0 35 H260 M0 20 H140" stroke="currentColor" strokeWidth="1.5" /><circle cx="260" cy="35" r="4" fill={role === "ADMIN" ? "var(--lime)" : "currentColor"} /></svg>
      </aside>
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between"><Brand /><Link to="/portals" className="flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Portals</Link></div>
        <div className="page-in mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-sm bg-role px-2 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-role-foreground">{meta.portal}</div>
          <h1 className="font-display text-3xl font-semibold leading-tight">{copy.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{copy.text}</p>
          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
            {err && (
              <AlertBanner tone="danger">
                {isApiError(err) && err.code === "PORTAL_ROLE_MISMATCH" ? <><strong>This account is not authorized to access this portal.</strong> Use the portal that matches your university role.</> : isApiError(err) ? err.message : "Sign-in failed. Please try again."}
              </AlertBanner>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="username_or_email">University email or username</Label>
              <Input id="username_or_email" autoComplete="username" className="h-11 bg-card" aria-invalid={!!errors.username_or_email} aria-describedby={errors.username_or_email ? "u-err" : undefined} {...register("username_or_email")} />
              {errors.username_or_email && <p id="u-err" className="rise-in text-xs text-destructive">{errors.username_or_email.message}</p>}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between"><Label htmlFor="password">Password</Label><Link to="/forgot-password" search={{ portal: meta.slug }} className="text-xs font-medium text-role hover:underline">Forgot password?</Link></div>
              <div className="relative">
                <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="h-11 bg-card pr-11" aria-invalid={!!errors.password} aria-describedby={errors.password ? "p-err" : undefined} {...register("password")} />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
              {errors.password && <p id="p-err" className="rise-in text-xs text-destructive">{errors.password.message}</p>}
            </div>
            <Button type="submit" disabled={login.isPending} className="press h-11 w-full bg-role text-role-foreground hover:bg-role/90">{login.isPending && <Spinner />}{login.isPending ? "Signing in…" : "Sign in"}</Button>
          </form>
          <div className="mt-6 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" /> Accounts are issued by the university. There is no public registration.</div>
          <Link to="/portals" hash="help" className="mt-2 flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><LifeBuoy className="h-4 w-4" /> Need help signing in? Contact the examination helpdesk.</Link>
          {appConfig.isDev && appConfig.useMockData && (
            <div className="mt-8 rounded-md border border-dashed border-border bg-card p-3 text-xs">
              <div className="font-semibold">Development only · mock accounts</div>
              <p className="mt-1 text-muted-foreground">Password for all: <code className="tnum">{DEMO_PASSWORD}</code>. Try another role's account here to see wrong-portal rejection.</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {[...DEMO[role], ...(Object.keys(DEMO) as Role[]).filter((r) => r !== role).map((r) => DEMO[r][0]!)].map((email) => (
                  <button key={email} type="button" className="rounded border border-border px-2 py-1 hover:bg-accent" onClick={() => { setValue("username_or_email", email); setValue("password", DEMO_PASSWORD); }}>{email.split("@")[0]}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
