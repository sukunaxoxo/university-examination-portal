/**
 * URL /student — redirects to /student/dashboard.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/student/")({
  beforeLoad: () => { throw redirect({ to: "/student/dashboard" }); },
});
