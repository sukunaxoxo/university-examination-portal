/**
 * URL /forgot-password — request a password-reset email (POST /auth/password/forgot/).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { authService } from "@/services/authService";
import { isApiError } from "@/lib/api/errors";
import { seo } from "@/lib/seo";

type Portal = "student" | "faculty" | "admin";
export const Route = createFileRoute("/forgot-password")({
  validateSearch: (s: Record<string, unknown>): { portal?: Portal } => (s["portal"] === "student" || s["portal"] === "faculty" || s["portal"] === "admin" ? { portal: s["portal"] } : {}),
  head: () => seo("Forgot password", "Request a password reset link for your university examination account."),
  component: Page,
});
const schema = z.object({ email: z.string().trim().email("Enter a valid email address.") });

function Page() {
  const { portal } = Route.useSearch();
  const m = useMutation({ mutationFn: (email: string) => authService.forgotPassword(email) });
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const back = portal === "faculty" ? "/login/faculty" : portal === "admin" ? "/login/admin" : "/login/student";
  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="font-display text-3xl font-semibold">Reset your password</h1>
        {m.isSuccess ? (
          <div className="rise-in mt-6 rounded-lg border border-border bg-card p-6">
            <MailCheck className="h-8 w-8 text-success" />
            <p className="mt-3 font-medium">Check your inbox</p>
            <p className="mt-1 text-sm text-muted-foreground">If an account exists for that address, we've sent a link to reset the password. The link expires in one hour.</p>
            <Button asChild variant="outline" className="mt-5"><Link to={back}>Back to sign-in</Link></Button>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit((v) => m.mutate(v.email))} className="mt-6 space-y-4">
            <p className="text-sm text-muted-foreground">Enter your university email. For security we won't confirm whether an account exists.</p>
            {m.isError && <AlertBanner tone={isApiError(m.error) && m.error.status === 429 ? "warning" : "danger"}>{isApiError(m.error) && m.error.status === 429 ? "Too many reset requests. Please wait a few minutes before trying again." : isApiError(m.error) ? m.error.message : "Request failed."}</AlertBanner>}
            <div className="space-y-1.5"><Label htmlFor="email">University email</Label><Input id="email" type="email" autoComplete="email" className="h-11 bg-card" aria-invalid={!!errors.email} {...register("email")} />{errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}</div>
            <Button type="submit" className="press h-11 w-full" disabled={m.isPending}>{m.isPending && <Spinner />}Send reset link</Button>
            <Link to={back} className="block text-center text-sm text-muted-foreground hover:text-foreground">Back to sign-in</Link>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
