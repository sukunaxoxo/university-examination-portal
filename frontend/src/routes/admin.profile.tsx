/**
 * URL /admin/profile — profile details and password change.
 */
import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, Panel, QueryView } from "@/components/app/data";
import { Spinner } from "@/components/app/feedback";
import { ChangePasswordCard, ProfileSummary } from "@/components/app/shared";
import { adminService } from "@/services/adminService";
import { errorMessage } from "@/lib/api/errors";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/admin/profile")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "profile"], queryFn: () => adminService.profile() });
  const { register, handleSubmit, reset, formState: { isDirty } } = useForm<{ phone: string }>();
  useEffect(() => { if (q.data) reset({ phone: q.data.phone }); }, [q.data, reset]);
  const m = useMutation({ mutationFn: adminService.updateProfile, onSuccess: (p) => { qc.setQueryData(["admin", "profile"], p); toast.success("Profile updated"); }, onError: (e) => toast.error(errorMessage(e)) });
  return (
    <>
      <PageHeader title="Profile" subtitle="Your administrator identity. Roles can only be changed through the controlled provisioning process." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Profile" }]} />
      <QueryView query={q}>{(p) => (
        <div className="space-y-4">
          <ProfileSummary name={p.user.full_name} email={p.user.email} role="ADMIN" status="ACTIVE" lines={[["Admin ID", p.admin_id], ["Role", "Administrator (read-only)"], ["Last sign-in", fmtDateTime(p.last_login)], ["Session renews by", fmtDateTime(p.session_expires_at)]]} />
          <Panel title="Contact"><form onSubmit={handleSubmit((v) => m.mutate(v))} className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="space-y-1.5"><Label htmlFor="phone">Phone</Label><Input id="phone" className="h-10 sm:w-64" {...register("phone", { required: true })} /></div><Button type="submit" disabled={!isDirty || m.isPending}>{m.isPending && <Spinner />}Save</Button></form></Panel>
          <Panel title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Session &amp; security</span>}><ul className="space-y-1 text-sm text-muted-foreground"><li>Sessions use short-lived access tokens renewed with a rotating refresh token in a secure cookie.</li><li>Signing out revokes the refresh token on the server.</li><li>All administrative actions are recorded in the audit log.</li></ul></Panel>
          <ChangePasswordCard />
        </div>
      )}</QueryView>
    </>
  );
}
