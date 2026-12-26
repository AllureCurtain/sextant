/** Product CI exercises the configured catalog/modules; demo-only suites remain in the template. */
export function productWorkflow(
  source: string,
  database: "d1" | "postgres" | "both" = "both",
): string {
  const deploy = source.indexOf("  deploy:\n");
  const jobs = source.indexOf("  checks:\n");
  if (jobs < 0 || deploy < jobs) return source;
  const steps = (postgres: boolean) => `    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Format, lint and types
        run: pnpm format:check && pnpm lint && pnpm typecheck
      - name: Dependency license declarations
        run: pnpm check:licenses

      - name: Architecture import boundaries
        run: pnpm check:boundaries
      - name: Dual-database schema parity
        run: pnpm check:schema
      - name: Design system tokens and typography
        run: pnpm check:design
      - name: Unit contracts
        run: pnpm test
      - name: Build both applications
        run: pnpm build
      - name: Configured product contracts
        run: pnpm ${postgres ? "test:postgres" : "test:integration"} --suite capabilities
      - name: Install browser
        run: pnpm exec playwright install --with-deps chromium
      - name: Product signup, recovery, navigation and checkout
        run: pnpm test:capabilities${postgres ? " --postgres" : ""}
      - name: Missing AI provider behavior
        run: pnpm test:capabilities --missing-ai${postgres ? " --postgres" : ""}
      - name: Email verification and credential lifecycle
        run: pnpm ${postgres ? "test:postgres:email" : "test:auth:email"}
      - name: Preserve failure summaries
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: product-${postgres ? "postgres" : "d1"}-evidence
          path: .sextant.local/test-runs/*/result.json
          include-hidden-files: true
          retention-days: 7
`;
  const needs = database === "d1" ? "needs: [checks]" : "needs: [checks, postgres]";
  const tail = source.slice(deploy).replace(/^(\s+)needs:\s*\[[^\]]*\]/gm, `$1${needs}`);
  if (database === "d1") {
    return `${source.slice(0, jobs)}  checks:
    runs-on: ubuntu-latest
${steps(false)}
${tail}`;
  }
  return `${source.slice(0, jobs)}  checks:
    runs-on: ubuntu-latest
${steps(false)}
  postgres:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: sextant_test
          POSTGRES_PASSWORD: isolated_ci_only
          POSTGRES_DB: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U sextant_test -d postgres"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 10
    env:
      SEXTANT_TEST_POSTGRES_URL: postgresql://sextant_test:isolated_ci_only@127.0.0.1:5432/postgres
${steps(true)}
${tail}`;
}
