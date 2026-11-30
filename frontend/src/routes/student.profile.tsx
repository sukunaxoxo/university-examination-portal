/**
 * URL /student/profile — profile details and password change.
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
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Panel, QueryView } from "@/components/app/data";
import { Spinner } from "@/components/app/feedback";
import { ChangePasswordCard, ProfileSummary } from "@/components/app/shared";
import { useSession } from "@/hooks/useSession";
import { studentService } from "@/services/studentService";
import { errorMessage } from "@/lib/api/errors";

export const Route = createFileRoute("/student/profile")({ component: Page });
const schema = z.object({ phone: z.string().trim().regex(/^\+?[0-9 ]{10,15}$/, "Enter a valid phone number (10–15 digits)."), address: z.string().trim().min(5, "Enter a contact address.").max(200) });

function Page() {
  const qc = useQueryClient();
  const session = useSession();
  const q = useQuery({ queryKey: ["student", "profile"], queryFn: () => studentService.profile() });
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  useEffect(() => { if (q.data) reset({ phone: q.data.phone, address: q.data.address }); }, [q.data, reset]);
  const m = useMutation({ mutationFn: studentService.updateProfile, onSuccess: (p) => { qc.setQueryData(["student", "profile"], p); toast.success("Profile updated"); }, onError: (e) => toast.error(errorMessage(e)) });
  return (
    <>
      <PageHeader title="Profile" subtitle="Your enrolment record and contact details." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "Profile" }]} />
      <QueryView query={q}>{(p) => (
        <div className="space-y-4">
          <ProfileSummary name={p.user.full_name} email={p.user.email} role="STUDENT" status={session.data?.status ?? "ACTIVE"} lines={[["Roll number", p.roll_number], ["Department", p.department.name], ["Course", p.course], ["Class", p.academic_class.name], ["Semester", String(p.academic_class.semester)], ["Academic year", p.academic_year]]} />
          <Panel title="Contact details">
            <form noValidate onSubmit={handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="phone">Phone</Label><Input id="phone" className="h-10" {...register("phone")} />{errors.phone && <p className="rise-in text-xs text-destructive">{errors.phone.message}</p>}</div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="address">Contact address</Label><Textarea id="address" rows={2} {...register("address")} />{errors.address && <p className="rise-in text-xs text-destructive">{errors.address.message}</p>}</div>
              <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={!isDirty || m.isPending}>{m.isPending && <Spinner />}Save changes</Button><Button type="button" variant="ghost" disabled={!isDirty} onClick={() => reset({ phone: p.phone, address: p.address })}>Cancel</Button></div>
            </form>
          </Panel>
          <ChangePasswordCard />
        </div>
      )}</QueryView>
    </>
  );
}
