/**
 * Session query (GET /auth/me/) plus login/logout mutations.
 */
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { authService, type LoginInput } from "@/services/authService";
import { isApiError } from "@/lib/api/errors";

export const sessionKey = ["auth", "me"] as const;

/** GET /auth/me/ is the authoritative identity; never trust stored role flags. */
export function useSession() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: sessionKey,
    queryFn: async () => {
      try { return await authService.me(); } catch (e) { if (isApiError(e) && e.status === 401) return null; throw e; }
    },
    staleTime: 60_000,
    retry: false,
  });
  useEffect(() => {
    const onExpired = () => qc.setQueryData(sessionKey, null);
    window.addEventListener("uep:session-expired", onExpired);
    return () => window.removeEventListener("uep:session-expired", onExpired);
  }, [qc]);
  return q;
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => authService.login(input),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: sessionKey }); await qc.fetchQuery({ queryKey: sessionKey, queryFn: () => authService.me() }); },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => authService.logout(),
    onSettled: () => { qc.clear(); qc.setQueryData(sessionKey, null); },
  });
}
