/**
 * Development-only panel: mock latency/failure toggles and session info. Not rendered in production.
 */
import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bug } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { appConfig } from "@/config/appConfig";
import { mockControl, resetDb } from "@/mocks/db";
import { toast } from "sonner";

/** Development-only diagnostics: shows the active data mode and lets testers simulate failures. */
export function DevDiagnostics() {
  const qc = useQueryClient();
  const [, force] = useState(0);
  const { pathname } = useLocation();
  if (!appConfig.isDev || pathname.endsWith("/attempt")) return null;
  const arm = (s: number) => { mockControl.failNext = s; force((x) => x + 1); toast.message(`Next request will fail with ${s === 0 ? "a network error" : s}`); };
  return (
    <Popover>
      <PopoverTrigger className="no-print fixed bottom-3 left-3 z-40 flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold shadow-panel hover:bg-accent" aria-label="Development diagnostics">
        <Bug className="h-3.5 w-3.5" /> {appConfig.useMockData ? "Mock data" : "Live API"}
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-72 text-sm">
        <div className="font-semibold">Development diagnostics</div>
        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
          <div><dt className="inline font-medium text-foreground">Mode: </dt><dd className="inline">{appConfig.useMockData ? "VITE_USE_MOCK_DATA=true (all services mocked)" : "Live Django API"}</dd></div>
          <div className="break-all"><dt className="inline font-medium text-foreground">API: </dt><dd className="inline">{appConfig.apiBaseUrl}</dd></div>
        </dl>
        {appConfig.useMockData && (
          <div className="mt-3 space-y-2">
            <div className="text-xs font-medium">Simulate next request</div>
            <div className="flex flex-wrap gap-1">{[0, 403, 404, 429, 500].map((s) => <Button key={s} size="sm" variant="outline" onClick={() => arm(s)}>{s === 0 ? "Offline" : s}</Button>)}</div>
            <Button size="sm" variant="ghost" className="w-full" onClick={() => { resetDb(); void qc.invalidateQueries(); toast.success("Mock data reset"); }}>Reset mock data</Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
