import { run } from "./local-paths.mjs";

// Fixtures intercept every provider script; this never sends real telemetry.
for (const provider of ["none", "cloudflare", "google", "umami", "plausible", "clarity"]) {
  run(["test:e2e", "--analytics", provider]);
}
