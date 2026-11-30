// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Read authoritative university name from root university.config.json (if configured)
const uniConfigPath = path.resolve(__dirname, "..", "launcher", "university.config.json");
if (fs.existsSync(uniConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(uniConfigPath, "utf-8").replace(/^\uFEFF/, "")) as { university_name?: string };
    if (raw.university_name?.trim()) {
      process.env.VITE_UNIVERSITY_NAME = raw.university_name.trim();
    }
  } catch {
    // Ignore malformed config and fall back to appConfig default
  }
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
