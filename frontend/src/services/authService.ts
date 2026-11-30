/**
 * Auth API: login, logout, /auth/me/, password forgot/reset/change. Exports mock + live implementations.
 */
import { api } from "@/lib/api/client";
import { mock, fail, mockSession, getDb, saveDb } from "@/mocks/db";
import { appConfig } from "@/config/appConfig";
import type { AuthUser, Role } from "@/types/api";
import { audit, toAuthUser } from "./_mockHelpers";

export interface LoginInput { username_or_email: string; password: string; portal: Role }
let failedLogins = 0;

const mockAuth = {
  login: (input: LoginInput) => mock((db) => {
    if (failedLogins >= 5) fail(429, "RATE_LIMITED", "Too many sign-in attempts. Please wait a minute and try again.");
    const key = input.username_or_email.trim().toLowerCase();
    const acc = db.accounts.find((a) => a.email.toLowerCase() === key || a.username.toLowerCase() === key);
    if (!acc || acc.password !== input.password) { failedLogins++; audit(db, null, "auth.login", "User", key, "FAILED"); saveDb(); fail(400, "INVALID_CREDENTIALS", "The username or password is incorrect."); }
    failedLogins = 0;
    const u = db.users.find((x) => x.id === acc.user_id)!;
    if (u.role !== input.portal) { audit(db, u, "auth.login", "Portal", input.portal, "DENIED"); saveDb(); fail(403, "PORTAL_ROLE_MISMATCH", "This account is not authorized to access this portal."); }
    if (u.status === "PENDING") fail(403, "ACCOUNT_PENDING", "This account is awaiting approval.");
    if (u.status === "SUSPENDED") fail(403, "ACCOUNT_SUSPENDED", "This account has been suspended.");
    if (u.status === "DEACTIVATED") fail(403, "ACCOUNT_DEACTIVATED", "This account has been deactivated.");
    mockSession.set(u.id);
    u.last_login = new Date().toISOString();
    audit(db, u, "auth.login", "User", u.full_name);
    return { user: toAuthUser(u) };
  }, { mutate: true }),
  me: () => mock((db) => {
    const id = mockSession.get();
    const u = id ? db.users.find((x) => x.id === id) : undefined;
    if (!u) fail(401, "NOT_AUTHENTICATED");
    return toAuthUser(u);
  }),
  logout: async () => { mockSession.clear(); return { detail: "Signed out." }; },
  forgotPassword: (_email: string) => mock(() => ({ detail: "If an account exists for this address, a reset link has been sent." })),
  resetPassword: (input: { uid: string; token: string; new_password: string }) => mock(() => {
    if (input.token === "expired") fail(400, "TOKEN_EXPIRED", "This reset link has expired.");
    if (!input.token || !input.uid || input.token === "invalid") fail(400, "TOKEN_INVALID", "This reset link is invalid.");
    return { detail: "Password updated." };
  }),
  changePassword: (input: { current_password: string; new_password: string }) => mock((db) => {
    const id = mockSession.get();
    const acc = db.accounts.find((a) => a.user_id === id);
    if (!acc) fail(401, "NOT_AUTHENTICATED");
    if (acc.password !== input.current_password) fail(400, "VALIDATION_ERROR", "The request could not be processed.", { current_password: ["Current password is incorrect."] });
    acc.password = input.new_password;
    return { detail: "Password changed." };
  }, { mutate: true }),
  /** Mock-only helper to reset demo data. */
  resetDemoData: () => { void getDb; },
};

const liveAuth: typeof mockAuth = {
  login: (input) => api.post("/auth/login/", input),
  me: () => api.get("/auth/me/"),
  logout: () => api.post("/auth/logout/"),
  forgotPassword: (email) => api.post("/auth/password/forgot/", { email }),
  resetPassword: (input) => api.post("/auth/password/reset/", input),
  changePassword: (input) => api.post("/auth/password/change/", input),
  resetDemoData: () => undefined,
};

export const authService = appConfig.useMockData ? mockAuth : liveAuth;
export type { AuthUser };
