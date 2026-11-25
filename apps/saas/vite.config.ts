import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { revision, state } from "../../scripts/local-paths.mjs";

const config = defineConfig({
  // Let Hono own preflights for the separately deployed content form.
  server: { cors: false },
  define: { __SEXTANT_REVISION__: JSON.stringify(revision()) },
  resolve: { tsconfigPaths: true },
  plugins: [
    cloudflare({
      configPath: process.env.SEXTANT_WRANGLER_CONFIG,
      // Both apps run Workers locally; choose a free debugger port for this app.
      inspectorPort: 0,
      // A new project must start without Cloudflare authentication or remote AI.
      remoteBindings: process.env.SEXTANT_REMOTE_BINDINGS === "true",
      persistState: { path: state },
      viteEnvironment: { name: "ssr" },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
});

export default config;
