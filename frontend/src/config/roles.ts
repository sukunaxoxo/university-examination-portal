/**
 * Per-role metadata: labels, login path, dashboard path, accent.
 */
import type { Role } from "@/types/api";

export const ROLE_META: Record<Role, { label: string; portal: string; slug: "student" | "faculty" | "admin"; home: string; login: string }> = {
  STUDENT: { label: "Student", portal: "Student Portal", slug: "student", home: "/student/dashboard", login: "/login/student" },
  FACULTY: { label: "Faculty", portal: "Faculty Portal", slug: "faculty", home: "/faculty/dashboard", login: "/login/faculty" },
  ADMIN: { label: "Administrator", portal: "Administrator Portal", slug: "admin", home: "/admin/dashboard", login: "/login/admin" },
};
