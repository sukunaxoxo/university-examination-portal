/**
 * URL /admin/settings — academic year, timezone and result defaults.
 */
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog, PageHeader, Panel, QueryView } from "@/components/app/data";
import { AlertBanner } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import { appConfig } from "@/config/appConfig";
import type { InstitutionSettings } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/admin/settings")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<InstitutionSettings | null>(null);
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: () => adminService.settings() });
  const { register, control, handleSubmit, reset, formState: { isDirty, dirtyFields } } = useForm<InstitutionSettings>();
  useEffect(() => { if (q.data) reset(q.data); }, [q.data, reset]);
  const save = useMutation({ mutationFn: (v: InstitutionSettings) => adminService.updateSettings(Object.fromEntries(Object.keys(dirtyFields).map((k) => [k, v[k as keyof InstitutionSettings]]))), onSuccess: (s) => { qc.setQueryData(["admin", "settings"], s); reset(s); setConfirm(null); toast.success("Settings saved and logged"); }, onError: (e) => { toast.error(errorMessage(e)); setConfirm(null); } });
  const sw = (name: keyof InstitutionSettings, label: string, hint?: string) => <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"><span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span><Controller control={control} name={name} render={({ field }) => <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} />} /></label>;
  return (
    <>
      <PageHeader title="Settings" subtitle="Institution-wide defaults. Every change requires confirmation and is written to the audit log." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Settings" }]} />
      <QueryView query={q}>{(s) => (
        <form noValidate onSubmit={handleSubmit((v) => setConfirm(v))} className="space-y-4">
          {!appConfig.useMockData && <AlertBanner>Only settings supported by the connected backend are saved. Unsupported fields return a validation error.</AlertBanner>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Institution identity"><div className="space-y-3"><div className="space-y-1.5"><Label htmlFor="in">Institution name</Label><Input id="in" className="h-10" {...register("institution_name", { required: true })} /></div><div className="space-y-1.5"><Label htmlFor="dn">Portal display name</Label><Input id="dn" className="h-10" {...register("display_name", { required: true })} /></div></div></Panel>
            <Panel title="Academic year & timezone"><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="ay">Academic year</Label><Input id="ay" className="tnum h-10" {...register("academic_year", { pattern: /^\d{4}-\d{4}$/ })} /></div><div className="space-y-1.5"><Label>Display timezone</Label><Controller control={control} name="timezone" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Timezone"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem></SelectContent></Select>} /></div></div></Panel>
            <Panel title="Examination defaults"><div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="dd">Default duration (min)</Label><Input id="dd" type="number" className="tnum h-10" {...register("default_duration_minutes", { valueAsNumber: true, min: 5 })} /></div><div className="space-y-1.5"><Label htmlFor="da">Default attempt limit</Label><Input id="da" type="number" className="tnum h-10" {...register("default_attempt_limit", { valueAsNumber: true, min: 1 })} /></div></div>{sw("default_shuffle_questions", "Shuffle questions by default")}{sw("default_negative_marking", "Negative marking by default")}</div></Panel>
            <Panel title="Result publication defaults"><div className="space-y-3"><div className="space-y-1.5"><Label>Result release</Label><Controller control={control} name="default_result_release" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Result release"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="MANUAL">Manual publication by faculty</SelectItem><SelectItem value="AFTER_EVALUATION">Automatically after evaluation</SelectItem></SelectContent></Select>} /></div><div className="space-y-1.5"><Label>Answer review</Label><Controller control={control} name="default_answer_review" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Answer review"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="NONE">No review</SelectItem><SelectItem value="AFTER_PUBLICATION">After publication</SelectItem></SelectContent></Select>} /></div></div></Panel>
            <Panel title="Password & session policy (read-only)"><dl className="tnum grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs uppercase text-muted-foreground">Minimum length</dt><dd>{s.password_min_length} characters</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Symbol required</dt><dd>{s.password_requires_symbol ? "Yes" : "No"}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Access token</dt><dd>{s.session_access_minutes} minutes</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Refresh token</dt><dd>{s.session_refresh_days} days, rotating</dd></div></dl><p className="mt-3 text-xs text-muted-foreground">Security policy is set in backend configuration and can't be changed from the browser.</p></Panel>
            <Panel title="Notifications"><div className="space-y-3">{sw("notify_on_result_publish", "Notify students when results are published")}{sw("notify_on_schedule_change", "Notify on examination schedule changes")}</div></Panel>
            <Panel title="Maintenance banner" className="lg:col-span-2"><div className="space-y-3">{sw("maintenance_banner_enabled", "Show maintenance banner", "Displays a notice to all users. Does not block access.")}<div className="space-y-1.5"><Label htmlFor="mm">Banner message</Label><Textarea id="mm" rows={2} {...register("maintenance_message")} /></div></div></Panel>
          </div>
          <div className="sticky bottom-0 -mx-3 flex items-center gap-2 border-t border-border bg-background/95 px-3 py-3 backdrop-blur sm:mx-0 sm:rounded-md sm:border">
            <span className="tnum flex-1 text-xs text-muted-foreground">Last updated {fmtDateTime(s.updated_at)}</span>
            <Button type="button" variant="ghost" disabled={!isDirty} onClick={() => reset(s)}>Discard</Button>
            <Button type="submit" disabled={!isDirty} className="bg-ink text-lime hover:bg-ink/90">Save changes</Button>
          </div>
        </form>
      )}</QueryView>
      <ConfirmDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title="Save institution settings?" confirmLabel="Save settings" pending={save.isPending} onConfirm={() => confirm && save.mutate(confirm)} description={<>You're changing: <strong>{Object.keys(dirtyFields).join(", ").replace(/_/g, " ")}</strong>. The change is recorded in the audit log.</>} />
    </>
  );
}
