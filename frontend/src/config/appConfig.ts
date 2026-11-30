// Central, replaceable configuration. Values come from Vite env vars (public, never secret).
const env = import.meta.env;

function readBool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return String(value).toLowerCase() === "true";
}

export const appConfig = {
  appName: (env["VITE_APP_NAME"] as string | undefined) ?? "University Examination Portal",
  apiBaseUrl: ((env["VITE_API_BASE_URL"] as string | undefined) ?? "/api/v1").replace(/\/$/, ""),
  useMockData: readBool(env["VITE_USE_MOCK_DATA"], Boolean(env.DEV)),
  timezone: (env["VITE_DEFAULT_TIMEZONE"] as string | undefined) ?? "Asia/Kolkata",
  isDev: Boolean(env.DEV),
  mockLatencyMs: 280,
} as const;

function deriveShortName(fullName: string): string {
  const words = fullName
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
    .filter((w) => w.length > 0 && !["of", "the", "and", "for"].includes(w.toLowerCase()));
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0]!.toUpperCase())
      .join("");
  }
  return (words[0] ?? "UNI").slice(0, 4).toUpperCase();
}

const configuredUniversityName =
  (env["VITE_UNIVERSITY_NAME"] as string | undefined)?.trim() || "University Examination Portal";

/** Authoritative institutional identity sourced from university.config.json via Vite env. */
export const institution = {
  name: configuredUniversityName,
  shortName: deriveShortName(configuredUniversityName),
  unit: "Office of the Controller of Examinations",
  academicYear: "2026-2027",
  address: "University Road, Sector 12, Pune 411007, Maharashtra",
  email: "examinations@university.example.edu",
  phone: "+91 20 0000 0000",
  helpdeskHours: "Mon–Sat, 09:30–17:30 IST",
};
