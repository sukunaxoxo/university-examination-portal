/**
 * URL /faculty/profile — profile details and password change.
 */
import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, Panel, QueryView } from "@/components/app/data";
import { Spinner } from "@/components/app/feedback";
import { ChangePasswordCard, ProfileSummary } from "@/components/app/shared";
import { facultyService } from "@/services/facultyService";
import { errorMessage } from "@/lib/api/errors";

export const Route = createFileRoute("/faculty/profile")({ component: Page });
const schema = z.object({ phone: z.string().trim().regex(/^\+?[0-9 ]{10,15}$/, "Enter a valid phone number."), office: z.string().trim().min(2, "Enter your office location.").max(80) });

function Page() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["faculty", "profile"], queryFn: () => facultyService.profile() });
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  useEffect(() => { if (q.data) reset({ phone: q.data.phone, office: q.data.office }); }, [q.data, reset]);
  const m = useMutation({ mutationFn: facultyService.updateProfile, onSuccess: (p) => { qc.setQueryData(["faculty", "profile"], p); toast.success("Profile updated"); }, onError: (e) => toast.error(errorMessage(e)) });
  return (
    <>
      <PageHeader title="Profile" subtitle="Your faculty record and teaching assignments." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Profile" }]} />
      <QueryView query={q}>{(p) => (
        <div className="space-y-4">
          <ProfileSummary name={p.user.full_name} email={p.user.email} role="FACULTY" status="ACTIVE" lines={[["Employee ID", p.employee_id], ["Department", p.department.name], ["Designation", p.designation ?? "Not provided"], ["Assignments", String(p.assignments.length)]]} />
          <Panel title="Teaching assignments (managed by administration)" bodyClassName="p-0">
            <ul className="divide-y divide-border">{p.assignments.map((a) => <li key={a.subject.id + a.academic_class.id} className="flex justify-between gap-3 px-4 py-2.5 text-sm"><span>{a.subject.code} · {a.subject.name}</span><span className="text-muted-foreground">{a.academic_class.name}</span></li>)}</ul>
          </Panel>
          <Panel title="Contact details">
            <form noValidate onSubmit={handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="phone">Phone</Label><Input id="phone" className="h-10" {...register("phone")} />{errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}</div>
              <div className="space-y-1.5"><Label htmlFor="office">Office</Label><Input id="office" className="h-10" {...register("office")} />{errors.office && <p className="text-xs text-destructive">{errors.office.message}</p>}</div>
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={!isDirty || m.isPending}>{m.isPending && <Spinner />}Save changes</Button><Button type="button" variant="ghost" disabled={!isDirty} onClick={() => reset({ phone: p.phone, office: p.office })}>Cancel</Button></div>
            </form>
          </Panel>
          <ChangePasswordCard />
        </div>
      )}</QueryView>
    </>
  );
}
