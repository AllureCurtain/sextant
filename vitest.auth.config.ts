import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [`tests/auth/${process.env.SEXTANT_AUTH_TEST}.test.ts`],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
