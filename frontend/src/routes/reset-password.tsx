/**
 * URL /reset-password?uid=&token= — set a new password from the emailed link.
 */
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Check, X } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertBanner, Spinner, StatePanel } from "@/components/app/feedback";
import { authService } from "@/services/authService";
import { isApiError } from "@/lib/api/errors";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { uid?: string; token?: string } => ({ ...(typeof s["uid"] === "string" ? { uid: s["uid"] } : {}), ...(typeof s["token"] === "string" ? { token: s["token"] } : {}) }),
  head: () => seo("Set a new password", "Choose a new password for your university examination account.", { noindex: true }),
  component: Page,
});

const RULES = [
  { test: (p: string) => p.length >= 10, label: "At least 10 characters" },
  { test: (p: string) => /[A-Z]/.test(p) && /[a-z]/.test(p), label: "Upper- and lower-case letters" },
  { test: (p: string) => /\d/.test(p), label: "At least one number" },
  { test: (p: string) => /[^A-Za-z0-9]/.test(p), label: "At least one symbol" },
];
const schema = z.object({ password: z.string().refine((p) => RULES.every((r) => r.test(p)), "Password does not meet the requirements."), confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });

function Page() {
  const search = Route.useSearch();
  // Read the token once, then remove it from the address bar so it is never displayed.
  const [creds] = useState(search);
  useEffect(() => { if (search.token) window.history.replaceState(null, "", "/reset-password"); }, [search.token]);
  const m = useMutation({ mutationFn: (pw: string) => authService.resetPassword({ uid: creds.uid ?? "", token: creds.token ?? "", new_password: pw }) });
  const { register, handleSubmit, watch, formState: { errors } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });
  const pw = watch("password");
  const code = isApiError(m.error) ? m.error.code : null;

  if (!creds.token || !creds.uid || code === "TOKEN_INVALID") return <PublicLayout><StatePanel code="!" tone="warning" title="This reset link is invalid" description="The link is incomplete or has already been used. Request a new link to continue." actions={<Button asChild><Link to="/forgot-password">Request a new link</Link></Button>} /></PublicLayout>;
  if (code === "TOKEN_EXPIRED") return <PublicLayout><StatePanel code="!" tone="warning" title="This reset link has expired" description="Reset links are valid for one hour. Request a new one to choose a password." actions={<Button asChild><Link to="/forgot-password">Request a new link</Link></Button>} /></PublicLayout>;
  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="font-display text-3xl font-semibold">Set a new password</h1>
        {m.isSuccess ? (
          <div className="rise-in mt-6 rounded-lg border border-border bg-card p-6"><CheckCircle2 className="h-8 w-8 text-success" /><p className="mt-3 font-medium">Password updated</p><p className="mt-1 text-sm text-muted-foreground">You can now sign in with your new password.</p><Button asChild className="mt-5"><Link to="/portals">Go to sign-in</Link></Button></div>
        ) : (
          <form noValidate onSubmit={handleSubmit((v) => m.mutate(v.password))} className="mt-6 space-y-4">
            {m.isError && <AlertBanner tone="danger">{isApiError(m.error) ? m.error.message : "Request failed."}</AlertBanner>}
            <div className="space-y-1.5"><Label htmlFor="password">New password</Label><Input id="password" type="password" autoComplete="new-password" className="h-11 bg-card" aria-describedby="pw-rules" {...register("password")} />{errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}</div>
            <ul id="pw-rules" className="grid gap-1 text-xs">{RULES.map((r) => { const ok = r.test(pw); return <li key={r.label} className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted-foreground")}>{ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}{r.label}</li>; })}</ul>
            <div className="space-y-1.5"><Label htmlFor="confirm">Confirm new password</Label><Input id="confirm" type="password" autoComplete="new-password" className="h-11 bg-card" {...register("confirm")} />{errors.confirm && <p className="text-xs text-destructive">{errors.confirm.message}</p>}</div>
            <Button type="submit" className="press h-11 w-full" disabled={m.isPending}>{m.isPending && <Spinner />}Update password</Button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
