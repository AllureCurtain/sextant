import { state, wrangler } from "./local-paths.mjs";

wrangler([
  "d1",
  "migrations",
  "apply",
  "DB",
  "--local",
  "--persist-to",
  state,
  ...process.argv.slice(2),
]);
