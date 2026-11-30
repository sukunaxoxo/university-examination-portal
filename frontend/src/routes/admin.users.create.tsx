/**
 * URL /admin/users/create — create student/faculty/admin account.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel } from "@/components/app/data";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import type { ManagedUser } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

type R = "STUDENT" | "FACULTY";
export const Route = createFileRoute("/admin/users/create")({
  validateSearch: (s: Record<string, unknown>): { role?: R } => (s["role"] === "FACULTY" || s["role"] === "STUDENT" ? { role: s["role"] } : {}),
  component: Page,
});

const schema = z.object({
  role: z.enum(["STUDENT", "FACULTY"]), first_name: z.string().trim().min(1, "Required."), last_name: z.string().trim().min(1, "Required."), email: z.string().trim().email("Enter a valid email."),
  username: z.string().trim().min(3, "At least 3 characters.").regex(/^[a-z0-9._-]+$/, "Lowercase letters, numbers, dot, dash or underscore."), identifier: z.string().trim().min(3, "Required."), department_id: z.string().min(1, "Select a department."),
  class_id: z.string(), academic_year: z.string(), designation: z.string(), assignments: z.array(z.object({ subject_id: z.string().min(1, "Subject"), class_id: z.string().min(1, "Class") })),
}).superRefine((v, ctx) => { if (v.role === "STUDENT" && !v.class_id) ctx.addIssue({ code: "custom", path: ["class_id"], message: "Select a class." }); if (v.role === "STUDENT" && !/^\d{4}-\d{4}$/.test(v.academic_year)) ctx.addIssue({ code: "custom", path: ["academic_year"], message: "Use the format 2026-2027." }); });
type Values = z.infer<typeof schema>;

function Page() {
  const { role: initialRole } = Route.useSearch();
  const qc = useQueryClient();
  const [created, setCreated] = useState<ManagedUser | null>(null);
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const { register, control, handleSubmit, watch, setValue, setError, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { role: initialRole ?? "STUDENT", first_name: "", last_name: "", email: "", username: "", identifier: "", department_id: "", class_id: "", academic_year: "2026-2027", designation: "Assistant Professor", assignments: [] } });
  const v = watch();
  const m = useMutation({
    mutationFn: (x: Values) => { const cls = look.data?.classes.find((c) => c.id === x.class_id); return adminService.createUser({ role: x.role, first_name: x.first_name, last_name: x.last_name, email: x.email, username: x.username, identifier: x.identifier, department_id: x.department_id, ...(x.role === "STUDENT" ? { class_id: x.class_id, academic_year: x.academic_year, course: cls?.course ?? "B.Tech", semester: cls?.semester ?? 1 } : { designation: x.designation, assignments: x.assignments }) }); },
    onSuccess: (r) => { setCreated(r.user); void qc.invalidateQueries({ queryKey: ["admin"] }); },
    onError: (e) => { if (isApiError(e)) for (const [k, msg] of Object.entries(e.details)) setError(k as keyof Values, { message: msg[0] ?? "" }); },
  });
  const deps = look.data?.departments.filter((d) => d.is_active) ?? [];
  const classes = (look.data?.classes ?? []).filter((c) => c.is_active && (!v.department_id || c.department.id === v.department_id));
  const err = (msg?: string) => (msg ? <p className="rise-in text-xs text-destructive">{msg}</p> : null);

  if (created) return (
    <>
      <PageHeader title="Account created" crumbs={[{ label: "Users", to: "/admin/users" }, { label: "Created" }]} />
      <Panel className="max-w-xl">
        <CheckCircle2 className="h-8 w-8 text-success" />
        <h2 className="mt-2 font-display text-2xl font-semibold">{created.full_name}</h2>
        <dl className="tnum mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs uppercase text-muted-foreground">Role</dt><dd>{created.role}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Identifier</dt><dd>{created.identifier}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Email</dt><dd className="break-all">{created.email}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Username</dt><dd>{created.username}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Department</dt><dd>{created.department?.name}</dd></div>{created.academic_class && <div><dt className="text-xs uppercase text-muted-foreground">Class</dt><dd>{created.academic_class.name}</dd></div>}</dl>
        <p className="mt-4 text-sm text-muted-foreground">An invitation to set a password is sent by the backend. Passwords are never displayed here.</p>
        <div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link to="/admin/users/$id" params={{ id: created.id }}>View account</Link></Button><Button variant="outline" onClick={() => { setCreated(null); reset(); }}>Create another</Button></div>
      </Panel>
    </>
  );
  return (
    <>
      <PageHeader title="Create user" subtitle="Provision a student or faculty account. Administrator accounts are created only through the secure management command." crumbs={[{ label: "Users", to: "/admin/users" }, { label: "Create" }]} />
      <form noValidate onSubmit={handleSubmit((x) => m.mutate(x))} className="max-w-3xl space-y-4">
        {m.isError && <AlertBanner tone="danger">{errorMessage(m.error)}</AlertBanner>}
        <Panel title="Role">
          <div role="radiogroup" aria-label="Role" className="grid gap-2 sm:grid-cols-2">{(["STUDENT", "FACULTY"] as const).map((r) => <button key={r} type="button" role="radio" aria-checked={v.role === r} onClick={() => setValue("role", r)} className={cn("min-h-14 rounded-md border p-3 text-left text-sm", v.role === r ? "border-ink bg-ink text-ivory" : "border-border bg-card")}><span className="font-semibold">{r === "STUDENT" ? "Student" : "Faculty"}</span><span className="block text-xs opacity-75">{r === "STUDENT" ? "Enrolled in a class for an academic year" : "Assigned to subjects and classes"}</span></button>)}</div>
        </Panel>
        <Panel title="Identity">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="fn">First name</Label><Input id="fn" className="h-10" {...register("first_name")} />{err(errors.first_name?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="ln">Last name</Label><Input id="ln" className="h-10" {...register("last_name")} />{err(errors.last_name?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="em">University email</Label><Input id="em" type="email" className="h-10" {...register("email")} />{err(errors.email?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="un">Username</Label><Input id="un" className="h-10" {...register("username")} />{err(errors.username?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="id">{v.role === "STUDENT" ? "Roll number" : "Employee ID"}</Label><Input id="id" className="tnum h-10" {...register("identifier")} />{err(errors.identifier?.message)}</div>
            <div className="space-y-1.5"><Label>Department</Label><Controller control={control} name="department_id" render={({ field }) => <Select value={field.value ?? ""} onValueChange={(x) => { field.onChange(x); setValue("class_id", ""); }}><SelectTrigger className="h-10" aria-label="Department"><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{deps.map((d) => <SelectItem key={d.id} value={d.id}>{d.code} · {d.name}</SelectItem>)}</SelectContent></Select>} />{err(errors.department_id?.message)}</div>
          </div>
        </Panel>
        {v.role === "STUDENT" ? (
          <Panel title="Enrolment">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Class</Label><Controller control={control} name="class_id" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Class"><SelectValue placeholder={v.department_id ? "Select class" : "Select a department first"} /></SelectTrigger><SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {c.course} · Sem {c.semester}</SelectItem>)}</SelectContent></Select>} />{err(errors.class_id?.message)}</div>
              <div className="space-y-1.5"><Label htmlFor="ay">Academic year</Label><Input id="ay" className="tnum h-10" {...register("academic_year")} />{err(errors.academic_year?.message)}</div>
            </div>
          </Panel>
        ) : (
          <Panel title="Faculty details & assignments">
            <div className="space-y-1.5 sm:w-1/2"><Label>Designation</Label><Controller control={control} name="designation" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Designation"><SelectValue /></SelectTrigger><SelectContent>{["Professor", "Associate Professor", "Assistant Professor", "Visiting Faculty"].map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select>} /></div>
            <div className="mt-4 space-y-2">
              {v.assignments.map((a, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                  <Select value={a.subject_id} onValueChange={(x) => setValue(`assignments.${i}.subject_id`, x)}><SelectTrigger className="h-10" aria-label="Subject"><SelectValue placeholder="Subject" /></SelectTrigger><SelectContent>{(look.data?.subjects ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}</SelectContent></Select>
                  <Select value={a.class_id} onValueChange={(x) => setValue(`assignments.${i}.class_id`, x)}><SelectTrigger className="h-10" aria-label="Class"><SelectValue placeholder="Class" /></SelectTrigger><SelectContent>{(look.data?.classes ?? []).filter((c) => !a.subject_id || look.data?.subjects.find((s) => s.id === a.subject_id)?.class_ids.includes(c.id)).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                  <Button type="button" size="icon" variant="ghost" className="h-10 w-10" aria-label="Remove assignment" onClick={() => setValue("assignments", v.assignments.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
              ))}
              {err(errors.assignments?.message)}
              <Button type="button" size="sm" variant="outline" onClick={() => setValue("assignments", [...v.assignments, { subject_id: "", class_id: "" }])}><Plus /> Add subject / class assignment</Button>
            </div>
          </Panel>
        )}
        <div className="flex gap-2"><Button type="submit" disabled={m.isPending} className="bg-ink text-lime hover:bg-ink/90">{m.isPending && <Spinner />}Create account</Button><Button asChild variant="ghost"><Link to="/admin/users">Cancel</Link></Button></div>
      </form>
    </>
  );
}
