/**
 * Sidebar navigation items per role.
 */
import type { LucideIcon } from "lucide-react";
import {
  LayoutGrid, FileText, Dumbbell, Award, History, LineChart, Bell, UserRound, Library, ClipboardList, ListChecks, Megaphone, Users, GraduationCap,
  Briefcase, Building2, School, BookOpen, ScrollText, Settings, BarChart3,
} from "lucide-react";
import type { Role } from "@/types/api";

export interface NavItem { to: string; label: string; icon: LucideIcon }

export const NAVIGATION: Record<Role, NavItem[]> = {
  STUDENT: [
    { to: "/student/dashboard", label: "Overview", icon: LayoutGrid },
    { to: "/student/examinations", label: "Examinations", icon: FileText },
    { to: "/student/practice", label: "Practice", icon: Dumbbell },
    { to: "/student/results", label: "Results", icon: Award },
    { to: "/student/history", label: "History", icon: History },
    { to: "/student/analytics", label: "Performance", icon: LineChart },
    { to: "/student/notifications", label: "Notifications", icon: Bell },
    { to: "/student/profile", label: "Profile", icon: UserRound },
  ],
  FACULTY: [
    { to: "/faculty/dashboard", label: "Overview", icon: LayoutGrid },
    { to: "/faculty/questions", label: "Question Bank", icon: Library },
    { to: "/faculty/examinations", label: "Examinations", icon: ClipboardList },
    { to: "/faculty/quizzes", label: "Quizzes", icon: ListChecks },
    { to: "/faculty/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/faculty/announcements", label: "Announcements", icon: Megaphone },
    { to: "/faculty/notifications", label: "Notifications", icon: Bell },
    { to: "/faculty/profile", label: "Profile", icon: UserRound },
  ],
  ADMIN: [
    { to: "/admin/dashboard", label: "Overview", icon: LayoutGrid },
    { to: "/admin/users", label: "Users", icon: Users },
    { to: "/admin/users/students", label: "Students", icon: GraduationCap },
    { to: "/admin/users/faculty", label: "Faculty", icon: Briefcase },
    { to: "/admin/departments", label: "Departments", icon: Building2 },
    { to: "/admin/classes", label: "Classes", icon: School },
    { to: "/admin/subjects", label: "Subjects", icon: BookOpen },
    { to: "/admin/examinations", label: "Examinations", icon: ClipboardList },
    { to: "/admin/results", label: "Results", icon: Award },
    { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
    { to: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
    { to: "/admin/settings", label: "Settings", icon: Settings },
    { to: "/admin/profile", label: "Profile", icon: UserRound },
  ],
};
