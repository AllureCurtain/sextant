import { writeFileSync } from "node:fs";
import { Command, CommanderError } from "commander";
import {
  CliError,
  createAdminClient,
  EXIT_CODES,
  type AdminClient,
  type ExitCode,
  type QueryValue,
} from "./client.ts";
import { formatOutput, type OutputFormat } from "./format.ts";
import { listProfiles, resolveConfig, type ResolvedAdminConfig } from "./profiles.ts";

const ALLOWED_EXPORT_FORMATS = new Set(["csv", "json"]);
const ALLOWED_OVERVIEW_DAYS = new Set([7, 30, 90]);
const ALLOWED_NOTIFICATION_TYPES = new Set(["info", "success", "warning", "billing", "system"]);

export interface OutputStream {
  write(chunk: string): unknown;
}

export interface RunCliDeps {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  stdout?: OutputStream;
  stderr?: OutputStream;
  isTTY?: boolean;
  configPath?: string;
}

interface GlobalOptions {
  format?: string;
  profile?: string;
  dryRun?: boolean;
  idempotencyKey?: string;
  reason?: string;
  limit?: string;
  cursor?: string;
}

interface ReportFilterOptions extends GlobalOptions {
  q?: string;
  id?: string;
  status?: string;
  kind?: string;
  currency?: string;
  from?: string;
  to?: string;
  projection?: string;
}

interface ReportFilterFlags {
  includeStatus?: boolean;
  includeKind?: boolean;
  includeCurrency?: boolean;
}

interface RegisterReportGroupOptions {
  listSubcommand?: string;
  listDescription?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseInteger(
  raw: string,
  label: string,
  {
    allowNegative = false,
    allowZero = true,
  }: { allowNegative?: boolean; allowZero?: boolean } = {},
): number {
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new CliError(`${label} must be an integer`, EXIT_CODES.VALIDATION);
  }
  if (!allowNegative && value < 0) {
    throw new CliError(`${label} must be non-negative`, EXIT_CODES.VALIDATION);
  }
  if (!allowZero && value === 0) {
    throw new CliError(`${label} must be non-zero`, EXIT_CODES.VALIDATION);
  }
  return value;
}

function requireReason(opts: GlobalOptions): string {
  const reason = typeof opts.reason === "string" ? opts.reason.trim() : "";
  if (!reason) {
    throw new CliError("--reason is required for this operation", EXIT_CODES.VALIDATION);
  }
  return reason;
}

function buildReportQuery(opts: ReportFilterOptions): Record<string, QueryValue> {
  const query: Record<string, QueryValue> = {};
  const q = opts.q ?? opts.id;
  if (q) query.q = q;
  if (opts.status) query.status = opts.status;
  if (opts.kind) query.kind = opts.kind;
  if (opts.currency) query.currency = opts.currency;
  if (opts.from !== undefined) query.from = parseInteger(opts.from, "--from");
  if (opts.to !== undefined) query.to = parseInteger(opts.to, "--to");
  if (opts.projection) query.projection = opts.projection;
  if (opts.limit !== undefined)
    query.limit = parseInteger(opts.limit, "--limit", { allowZero: false });
  if (opts.cursor) query.cursor = opts.cursor;
  return query;
}

function addReportFilterOptions(
  cmd: Command,
  { includeStatus = false, includeKind = false, includeCurrency = false }: ReportFilterFlags = {},
): Command {
  cmd
    .option("--q <query>", "Search query or exact identifier")
    .option("--id <id>", "Exact identifier filter (shorthand for --q)")
    .option("--from <ms>", "Inclusive start epoch ms")
    .option("--to <ms>", "Exclusive end epoch ms")
    .option("--projection <mode>", "Field projection (redacted|full)");
  if (includeStatus) cmd.option("--status <statuses>", "Comma-separated statuses");
  if (includeKind) cmd.option("--kind <kinds>", "Comma-separated kinds");
  if (includeCurrency) cmd.option("--currency <code>", "3-letter ISO currency code");
  return cmd;
}

export async function runCli(argv: string[], deps: RunCliDeps = {}): Promise<ExitCode> {
  const {
    fetchImpl = fetch,
    env = process.env,
    stdout = process.stdout,
    stderr = process.stderr,
    isTTY = Boolean(process.stdout?.isTTY),
    configPath,
  } = deps;

  let exitCode: ExitCode = EXIT_CODES.OK;

  const program = new Command();
  program
    .name("sextant-admin")
    .description("Sextant Admin Control Plane CLI")
    .version("0.1.0")
    .option("--format <format>", "Output format (json|table)")
    .option("--profile <name>", "Named profile from admin config")
    .option("--dry-run", "Preview mutation without applying changes", false)
    .option("--idempotency-key <key>", "Explicit Idempotency-Key header for mutations")
    .option("--reason <text>", "Operator reason for audited mutations")
    .option("--limit <n>", "Page size limit")
    .option("--cursor <token>", "Pagination cursor")
    .exitOverride()
    .configureOutput({
      writeOut: (str: string) => {
        stdout.write(str);
      },
      writeErr: (str: string) => {
        stderr.write(str);
      },
    });

  function resolveFormat(opts: GlobalOptions): OutputFormat | undefined {
    if (opts.format === undefined) return undefined;
    if (opts.format === "json" || opts.format === "table") {
      return opts.format;
    }
    throw new CliError(
      `Unsupported --format "${opts.format}". Use "json" or "table".`,
      EXIT_CODES.VALIDATION,
    );
  }

  function makeClient(opts: GlobalOptions): { cfg: ResolvedAdminConfig; client: AdminClient } {
    const cfg = resolveConfig({
      profileName: opts.profile,
      env,
      configPath,
    });
    return {
      cfg,
      client: createAdminClient({
        baseUrl: cfg.url,
        apiKey: cfg.key,
        fetchImpl,
      }),
    };
  }

  function emit(data: unknown, opts: GlobalOptions, code: ExitCode = EXIT_CODES.OK): void {
    const format = resolveFormat(opts);
    stdout.write(`${formatOutput(data, { format, isTTY })}\n`);
    exitCode = code;
  }

  // Legacy shorthand: `list` -> GET /api/admin/reports
  program
    .command("list")
    .description("List available operational reports")
    .action(async (_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/reports");
      emit(res.data, opts, res.exitCode);
    });

  // `schema [--op <name>]`
  program
    .command("schema")
    .description("Inspect available admin operations and capabilities")
    .option("--op <name>", "Filter to a specific operation name")
    .action(async (localOpts: { op?: string }, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/schema");
      if (localOpts.op) {
        const dataRecord = isRecord(res.data) ? res.data : null;
        const ops = dataRecord && Array.isArray(dataRecord.operations) ? dataRecord.operations : [];
        const matched = ops.filter((op) => isRecord(op) && op.name === localOpts.op);
        if (matched.length === 0) {
          throw new CliError(
            `Operation "${localOpts.op}" not found in schema`,
            EXIT_CODES.VALIDATION,
          );
        }
        emit({ ...(dataRecord ?? {}), operations: matched }, opts, res.exitCode);
        return;
      }
      emit(res.data, opts, res.exitCode);
    });

  // `auth status` & `auth profiles`
  const authCmd = program.command("auth").description("Authentication status and local profiles");
  authCmd
    .command("status")
    .description("Verify current admin credentials and show actor capabilities")
    .action(async (_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { cfg, client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/schema");
      const dataRecord = isRecord(res.data) ? res.data : null;
      emit(
        {
          url: cfg.url,
          profile: cfg.profile,
          actor: dataRecord?.actor ?? null,
          capabilities: dataRecord?.capabilities ?? null,
        },
        opts,
        res.exitCode,
      );
    });
  authCmd
    .command("profiles")
    .description("List configured profiles without exposing API keys")
    .action((_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      emit(listProfiles({ env, configPath }), opts, EXIT_CODES.OK);
    });

  // `overview [--days <7|30|90>]`
  program
    .command("overview")
    .description("Read windowed overview KPIs")
    .option("--days <days>", "Lookback window in days (7, 30, or 90)")
    .action(async (localOpts: { days?: string }, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const query: Record<string, QueryValue> = {};
      if (localOpts.days !== undefined) {
        const days = parseInteger(localOpts.days, "--days", { allowZero: false });
        if (!ALLOWED_OVERVIEW_DAYS.has(days)) {
          throw new CliError("--days must be 7, 30, or 90", EXIT_CODES.VALIDATION);
        }
        query.days = days;
      }
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/overview", { query });
      emit(res.data, opts, res.exitCode);
    });

  // `users` group
  const usersCmd = program.command("users").description("Inspect and manage user accounts");
  usersCmd
    .command("list")
    .description("Search and paginate user accounts")
    .option("--q <query>", "Search by email or name")
    .option("--role <role>", "Filter by role (all|admin|user)")
    .option("--status <status>", "Filter by status (all|active|banned)")
    .option("--offset <n>", "Pagination offset")
    .action(
      async (
        localOpts: { q?: string; role?: string; status?: string; offset?: string },
        command: Command,
      ) => {
        const opts = command.optsWithGlobals<GlobalOptions>();
        const query: Record<string, QueryValue> = {};
        if (localOpts.q) query.q = localOpts.q;
        if (localOpts.role) query.role = localOpts.role;
        if (localOpts.status) query.status = localOpts.status;
        if (opts.limit !== undefined)
          query.limit = parseInteger(opts.limit, "--limit", { allowZero: false });
        if (localOpts.offset !== undefined)
          query.offset = parseInteger(localOpts.offset, "--offset");
        const { client } = makeClient(opts);
        const res = await client.request("GET", "/api/admin/users", { query });
        emit(res.data, opts, res.exitCode);
      },
    );
  usersCmd
    .command("get <id>")
    .description("Inspect a single user account")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", `/api/admin/users/${encodeURIComponent(id)}`);
      emit(res.data, opts, res.exitCode);
    });
  usersCmd
    .command("ban <id>")
    .description("Ban a user account")
    .option("--expires-days <n>", "Ban duration in days (omit for permanent)")
    .action(async (id: string, localOpts: { expiresDays?: string }, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const reason = requireReason(opts);
      const expiresInDays =
        localOpts.expiresDays !== undefined
          ? parseInteger(localOpts.expiresDays, "--expires-days", { allowZero: false })
          : null;
      const body = {
        action: "ban",
        reason,
        expiresInDays,
        confirmation: "CONFIRM",
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request(
        "POST",
        `/api/admin/users/${encodeURIComponent(id)}/actions`,
        {
          body,
          idempotencyKey: opts.idempotencyKey,
        },
      );
      emit(res.data, opts, res.exitCode);
    });
  usersCmd
    .command("unban <id>")
    .description("Remove a ban from a user account")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = {
        action: "unban",
        confirmation: "CONFIRM",
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request(
        "POST",
        `/api/admin/users/${encodeURIComponent(id)}/actions`,
        {
          body,
          idempotencyKey: opts.idempotencyKey,
        },
      );
      emit(res.data, opts, res.exitCode);
    });
  usersCmd
    .command("revoke-sessions <id>")
    .description("Revoke all active sessions for a user account")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = {
        action: "revoke-sessions",
        confirmation: "CONFIRM",
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request(
        "POST",
        `/api/admin/users/${encodeURIComponent(id)}/actions`,
        {
          body,
          idempotencyKey: opts.idempotencyKey,
        },
      );
      emit(res.data, opts, res.exitCode);
    });

  // Helper to register report groups supporting both `<report> --id ...` and `<report> list`
  function registerReportGroup(
    name: string,
    description: string,
    filterOpts: ReportFilterFlags = {},
    {
      listSubcommand = "list",
      listDescription = `List ${name} rows`,
    }: RegisterReportGroupOptions = {},
  ): Command {
    const cmd = addReportFilterOptions(program.command(name).description(description), filterOpts);
    cmd.action(async (localOpts: ReportFilterOptions, command: Command) => {
      const opts: ReportFilterOptions = {
        ...command.optsWithGlobals<GlobalOptions>(),
        ...localOpts,
      };
      const { client } = makeClient(opts);
      const res = await client.request("GET", `/api/admin/reports/${name}`, {
        query: buildReportQuery(opts),
      });
      emit(res.data, opts, res.exitCode);
    });
    addReportFilterOptions(
      cmd.command(listSubcommand).description(listDescription),
      filterOpts,
    ).action(async (localOpts: ReportFilterOptions, command: Command) => {
      const opts: ReportFilterOptions = {
        ...command.optsWithGlobals<GlobalOptions>(),
        ...localOpts,
      };
      const { client } = makeClient(opts);
      const res = await client.request("GET", `/api/admin/reports/${name}`, {
        query: buildReportQuery(opts),
      });
      emit(res.data, opts, res.exitCode);
    });
    return cmd;
  }

  // `export <report>` -> GET /api/admin/reports/:name/export
  addReportFilterOptions(
    program
      .command("export <report>")
      .description("Export bounded CSV or JSON rows for an operational report")
      .option("--export-format <format>", "Export format (csv|json)", "csv")
      .option("--out <file>", "Write exported payload to a local file instead of stdout"),
    { includeStatus: true, includeKind: true, includeCurrency: true },
  ).action(
    async (
      report: string,
      localOpts: ReportFilterOptions & { exportFormat?: string; out?: string },
      command: Command,
    ) => {
      const opts: ReportFilterOptions = {
        ...command.optsWithGlobals<GlobalOptions>(),
        ...localOpts,
      };
      const exportFormat = (localOpts.exportFormat ?? "csv").toLowerCase();
      if (!ALLOWED_EXPORT_FORMATS.has(exportFormat)) {
        throw new CliError(
          `Unsupported --export-format "${localOpts.exportFormat ?? ""}". Use "csv" or "json".`,
          EXIT_CODES.VALIDATION,
        );
      }
      const { client } = makeClient(opts);
      const query: Record<string, QueryValue> = { ...buildReportQuery(opts), format: exportFormat };
      const accept = exportFormat === "csv" ? "text/csv, application/json" : "application/json";
      const res = await client.request(
        "GET",
        `/api/admin/reports/${encodeURIComponent(report)}/export`,
        {
          query,
          accept,
        },
      );
      if (exportFormat === "csv") {
        const csvText =
          typeof res.data === "string"
            ? res.data
            : res.data === null || res.data === undefined
              ? ""
              : (JSON.stringify(res.data) ?? "");
        if (localOpts.out) {
          writeFileSync(localOpts.out, csvText, "utf8");
          emit(
            {
              ok: true,
              report,
              format: exportFormat,
              out: localOpts.out,
              bytes: Buffer.byteLength(csvText, "utf8"),
            },
            opts,
            res.exitCode,
          );
          return;
        }
        stdout.write(csvText.length > 0 && !csvText.endsWith("\n") ? `${csvText}\n` : csvText);
        exitCode = res.exitCode;
        return;
      }
      if (localOpts.out) {
        const jsonText = `${JSON.stringify(res.data, null, 2)}\n`;
        writeFileSync(localOpts.out, jsonText, "utf8");
        emit(
          {
            ok: true,
            report,
            format: exportFormat,
            out: localOpts.out,
            bytes: Buffer.byteLength(jsonText, "utf8"),
          },
          opts,
          res.exitCode,
        );
        return;
      }
      emit(res.data, opts, res.exitCode);
    },
  );

  // `orders` (direct shorthand + `list` + `get <id>`)
  const ordersCmd = registerReportGroup(
    "orders",
    "Inspect billing orders",
    { includeStatus: true, includeCurrency: true },
    { listDescription: "List billing orders" },
  );
  ordersCmd
    .command("get <id>")
    .description("Inspect a single order by ID")
    .option("--projection <mode>", "Field projection (redacted|full)")
    .action(async (id: string, localOpts: { projection?: string }, command: Command) => {
      const opts: ReportFilterOptions = {
        ...command.optsWithGlobals<GlobalOptions>(),
        ...localOpts,
      };
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/reports/orders", {
        query: buildReportQuery({ ...opts, q: id }),
      });
      emit(res.data, opts, res.exitCode);
    });

  // `subscriptions` (direct shorthand + `list`)
  registerReportGroup(
    "subscriptions",
    "Inspect billing subscriptions",
    { includeStatus: true, includeCurrency: true },
    { listDescription: "List billing subscriptions" },
  );

  // `revenue` (direct shorthand + `summary`)
  registerReportGroup(
    "revenue",
    "Inspect receipts by currency",
    { includeCurrency: true },
    { listSubcommand: "summary", listDescription: "Summarize receipts by currency" },
  );

  // `credits` group (`ledger`, `lots <userId>`, `adjust`)
  const creditsCmd = program
    .command("credits")
    .description("Inspect ledger and adjust user credits");
  addReportFilterOptions(creditsCmd.command("ledger").description("Read credit ledger entries"), {
    includeKind: true,
  }).action(async (localOpts: ReportFilterOptions, command: Command) => {
    const opts: ReportFilterOptions = { ...command.optsWithGlobals<GlobalOptions>(), ...localOpts };
    const { client } = makeClient(opts);
    const res = await client.request("GET", "/api/admin/reports/ledger", {
      query: buildReportQuery(opts),
    });
    emit(res.data, opts, res.exitCode);
  });
  creditsCmd
    .command("lots <userId>")
    .description("Inspect user credit balance and ledger entries")
    .action(async (userId: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const [userRes, ledgerRes] = await Promise.all([
        client.request("GET", `/api/admin/users/${encodeURIComponent(userId)}`),
        client.request("GET", "/api/admin/reports/ledger", {
          query: { q: userId, limit: opts.limit, cursor: opts.cursor },
        }),
      ]);
      const userRecord = isRecord(userRes.data) ? userRes.data : null;
      emit({ user: userRecord?.user ?? userRes.data, ledger: ledgerRes.data }, opts, EXIT_CODES.OK);
    });
  creditsCmd
    .command("adjust")
    .description("Grant or debit integer credit units for a user")
    .requiredOption("--user <id>", "Target user ID")
    .requiredOption("--delta <int>", "Non-zero integer credit delta")
    .option("--ttl-days <n>", "Optional expiration in days for credit grants")
    .option("--allow-debt", "Allow debit to create credit debt", false)
    .action(
      async (
        localOpts: { user: string; delta: string; ttlDays?: string; allowDebt?: boolean },
        command: Command,
      ) => {
        const opts = command.optsWithGlobals<GlobalOptions>();
        const reason = requireReason(opts);
        const delta = parseInteger(localOpts.delta, "--delta", {
          allowNegative: true,
          allowZero: false,
        });
        const expiresInDays =
          localOpts.ttlDays !== undefined
            ? parseInteger(localOpts.ttlDays, "--ttl-days", { allowZero: false })
            : undefined;
        const body = {
          userId: localOpts.user,
          delta,
          reason,
          ...(expiresInDays !== undefined ? { expiresInDays } : {}),
          allowDebt: Boolean(localOpts.allowDebt),
          ...(opts.dryRun ? { dryRun: true } : {}),
        };
        const { client } = makeClient(opts);
        const res = await client.request("POST", "/api/admin/credits/adjust", {
          body,
          idempotencyKey: opts.idempotencyKey,
        });
        emit(res.data, opts, res.exitCode);
      },
    );

  // `redemptions` group (`list`, `create`, `revoke <id>`)
  const redemptionsCmd = program
    .command("redemptions")
    .description("Manage bounded credit redemption codes");
  redemptionsCmd
    .command("list")
    .description("List redemption codes")
    .action(async (_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/redemption-codes", {
        query: { cursor: opts.cursor },
      });
      emit(res.data, opts, res.exitCode);
    });
  redemptionsCmd
    .command("create")
    .description("Mint a bounded credit redemption code")
    .requiredOption("--name <name>", "Human-readable code label")
    .requiredOption("--credits <int>", "Credits per redemption")
    .requiredOption("--max-claims <int>", "Maximum total claims")
    .option("--max-per-user <int>", "Maximum claims per user", "1")
    .option("--lot-ttl-days <n>", "Optional TTL in days for granted credit lots")
    .option("--expires-days <n>", "Optional code expiration in days")
    .action(
      async (
        localOpts: {
          name: string;
          credits: string;
          maxClaims: string;
          maxPerUser: string;
          lotTtlDays?: string;
          expiresDays?: string;
        },
        command: Command,
      ) => {
        const opts = command.optsWithGlobals<GlobalOptions>();
        const credits = parseInteger(localOpts.credits, "--credits", { allowZero: false });
        const maxTotalClaims = parseInteger(localOpts.maxClaims, "--max-claims", {
          allowZero: false,
        });
        const maxPerUser = parseInteger(localOpts.maxPerUser, "--max-per-user", {
          allowZero: false,
        });
        const lotTtlDays =
          localOpts.lotTtlDays !== undefined
            ? parseInteger(localOpts.lotTtlDays, "--lot-ttl-days", { allowZero: false })
            : undefined;
        const expiresInDays =
          localOpts.expiresDays !== undefined
            ? parseInteger(localOpts.expiresDays, "--expires-days", { allowZero: false })
            : undefined;
        const body = {
          name: localOpts.name,
          credits,
          maxTotalClaims,
          maxPerUser,
          ...(lotTtlDays !== undefined ? { lotTtlDays } : {}),
          ...(expiresInDays !== undefined ? { expiresInDays } : {}),
          ...(opts.reason ? { reason: opts.reason } : {}),
          ...(opts.dryRun ? { dryRun: true } : {}),
        };
        const { client } = makeClient(opts);
        const res = await client.request("POST", "/api/admin/redemption-codes", {
          body,
          idempotencyKey: opts.idempotencyKey,
        });
        emit(res.data, opts, res.exitCode);
      },
    );
  redemptionsCmd
    .command("revoke <id>")
    .description("Revoke an active redemption code by UUID")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = {
        id,
        ...(opts.reason ? { reason: opts.reason } : {}),
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request("POST", "/api/admin/redemption-codes/revoke", {
        body,
        idempotencyKey: opts.idempotencyKey,
      });
      emit(res.data, opts, res.exitCode);
    });

  // Standard operational report groups
  registerReportGroup("ledger", "Read credit ledger report", { includeKind: true });
  registerReportGroup("usage", "Read credit usage report", { includeKind: true });
  registerReportGroup("tasks", "Read AI generation tasks report", {
    includeStatus: true,
    includeKind: true,
  });
  registerReportGroup("files", "Read stored files report", { includeStatus: true });
  registerReportGroup("keys", "Read user API keys report", { includeStatus: true });
  registerReportGroup("waitlist", "Read waitlist signups report");
  registerReportGroup("audit", "Read admin audit log report", {
    includeStatus: true,
    includeKind: true,
  });

  // `jobs` (`list` + `retry <id>`)
  const jobsCmd = registerReportGroup("jobs", "Inspect and retry mail jobs");
  jobsCmd
    .command("retry <id>")
    .description("Retry a failed unexpired mail job")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = opts.dryRun ? { dryRun: true } : {};
      const { client } = makeClient(opts);
      const res = await client.request("POST", `/api/admin/jobs/${encodeURIComponent(id)}/retry`, {
        body,
        idempotencyKey: opts.idempotencyKey,
      });
      emit(res.data, opts, res.exitCode);
    });

  // `alerts` (`list` + `retry <id> --acknowledge-duplicate`)
  const alertsCmd = registerReportGroup("alerts", "Inspect and retry payment alerts", {
    includeStatus: true,
    includeCurrency: true,
  });
  alertsCmd
    .command("retry <id>")
    .description("Retry a failed payment alert")
    .option("--acknowledge-duplicate", "Acknowledge possible duplicate delivery risk", false)
    .action(async (id: string, localOpts: { acknowledgeDuplicate?: boolean }, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      if (!localOpts.acknowledgeDuplicate) {
        throw new CliError(
          "--acknowledge-duplicate is required before retrying a payment alert",
          EXIT_CODES.VALIDATION,
        );
      }
      const body = {
        id,
        acknowledgeDuplicateRisk: true,
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request("POST", "/api/admin/payment-alerts/retry", {
        body,
        idempotencyKey: opts.idempotencyKey,
      });
      emit(res.data, opts, res.exitCode);
    });

  // `newsletter` (`list` + `retry <id>`)
  const newsletterCmd = registerReportGroup("newsletter", "Inspect and retry newsletter syncs", {
    includeStatus: true,
  });
  newsletterCmd
    .command("retry <id>")
    .description("Retry a failed newsletter subscriber sync")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = {
        confirmation: "RETRY",
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request(
        "POST",
        `/api/admin/newsletter/${encodeURIComponent(id)}/retry`,
        {
          body,
          idempotencyKey: opts.idempotencyKey,
        },
      );
      emit(res.data, opts, res.exitCode);
    });

  // `storage cleanup`
  const storageCmd = program.command("storage").description("Storage maintenance operations");
  storageCmd
    .command("cleanup")
    .description("Sweep orphaned or stale R2 file objects")
    .action(async (_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const body = {
        ...(opts.cursor ? { cursor: opts.cursor } : {}),
        ...(opts.dryRun ? { dryRun: true } : {}),
      };
      const { client } = makeClient(opts);
      const res = await client.request("POST", "/api/admin/storage/cleanup", {
        body,
        idempotencyKey: opts.idempotencyKey,
      });
      emit(res.data, opts, res.exitCode);
    });

  // `notifications send`
  const notificationsCmd = program
    .command("notifications")
    .description("Send in-app notifications");
  notificationsCmd
    .command("send")
    .description("Send an in-app notification to a user")
    .requiredOption("--user <id>", "Target user ID")
    .requiredOption("--type <type>", "Notification type (info|success|warning|billing|system)")
    .requiredOption("--title <title>", "Notification title")
    .option("--body <text>", "Optional notification body")
    .action(
      async (
        localOpts: { user: string; type: string; title: string; body?: string },
        command: Command,
      ) => {
        const opts = command.optsWithGlobals<GlobalOptions>();
        const reason = requireReason(opts);
        if (!ALLOWED_NOTIFICATION_TYPES.has(localOpts.type)) {
          throw new CliError(
            "--type must be one of info, success, warning, billing, system",
            EXIT_CODES.VALIDATION,
          );
        }
        const body = {
          userId: localOpts.user,
          type: localOpts.type,
          title: localOpts.title,
          ...(localOpts.body !== undefined ? { body: localOpts.body } : {}),
          reason,
          ...(opts.dryRun ? { dryRun: true } : {}),
        };
        const { client } = makeClient(opts);
        const res = await client.request("POST", "/api/admin/notifications", {
          body,
          idempotencyKey: opts.idempotencyKey,
        });
        emit(res.data, opts, res.exitCode);
      },
    );

  // `settings` (`list`, `get <key>`, `set <key> <json>`)
  const settingsCmd = program
    .command("settings")
    .description("Manage allowlisted dynamic settings");
  settingsCmd
    .command("list")
    .description("List all allowlisted dynamic settings")
    .action(async (_options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/settings");
      emit(res.data, opts, res.exitCode);
    });
  settingsCmd
    .command("get <key>")
    .description("Read a single dynamic setting by key")
    .action(async (key: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/settings");
      const dataRecord = isRecord(res.data) ? res.data : null;
      const list = dataRecord && Array.isArray(dataRecord.settings) ? dataRecord.settings : [];
      const found = list.find((item) => isRecord(item) && item.key === key);
      if (!found) {
        throw new CliError(`Unknown setting key "${key}"`, EXIT_CODES.VALIDATION);
      }
      emit({ setting: found }, opts, res.exitCode);
    });
  settingsCmd
    .command("set <key> <json>")
    .description("Update a dynamic setting with JSON value")
    .option("--expected-version <n>", "Optimistic concurrency version check")
    .action(
      async (
        key: string,
        rawJson: string,
        localOpts: { expectedVersion?: string },
        command: Command,
      ) => {
        const opts = command.optsWithGlobals<GlobalOptions>();
        const reason = requireReason(opts);
        let value: unknown;
        try {
          value = JSON.parse(rawJson) as unknown;
        } catch {
          throw new CliError("Setting value must be valid JSON", EXIT_CODES.VALIDATION);
        }
        const expectedVersion =
          localOpts.expectedVersion !== undefined
            ? parseInteger(localOpts.expectedVersion, "--expected-version")
            : undefined;
        const body = {
          value,
          ...(expectedVersion !== undefined ? { expectedVersion } : {}),
          reason,
          ...(opts.dryRun ? { dryRun: true } : {}),
        };
        const { client } = makeClient(opts);
        const res = await client.request("PUT", `/api/admin/settings/${encodeURIComponent(key)}`, {
          body,
          idempotencyKey: opts.idempotencyKey,
        });
        emit(res.data, opts, res.exitCode);
      },
    );

  // `approvals` (`list`, `get <id>`)
  const approvalsCmd = program.command("approvals").description("Inspect L3 approval requests");
  approvalsCmd
    .command("list")
    .description("List L3 approval requests")
    .option("--status <status>", "Filter by approval status")
    .action(async (localOpts: { status?: string }, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const query: Record<string, QueryValue> = {};
      if (localOpts.status) query.status = localOpts.status;
      if (opts.limit !== undefined)
        query.limit = parseInteger(opts.limit, "--limit", { allowZero: false });
      if (opts.cursor) query.cursor = opts.cursor;
      const { client } = makeClient(opts);
      const res = await client.request("GET", "/api/admin/approvals", { query });
      emit(res.data, opts, res.exitCode);
    });
  approvalsCmd
    .command("get <id>")
    .description("Inspect a single approval request by ID")
    .action(async (id: string, _options: Record<string, unknown>, command: Command) => {
      const opts = command.optsWithGlobals<GlobalOptions>();
      const { client } = makeClient(opts);
      const res = await client.request("GET", `/api/admin/approvals/${encodeURIComponent(id)}`);
      emit(res.data, opts, res.exitCode);
    });

  try {
    const args = argv.length === 0 ? ["list"] : argv;
    await program.parseAsync(args, { from: "user" });
    return exitCode;
  } catch (err: unknown) {
    if (err instanceof CommanderError) {
      if (err.code === "commander.helpDisplayed" || err.code === "commander.version") {
        return EXIT_CODES.OK;
      }
      return EXIT_CODES.VALIDATION;
    }
    if (err instanceof CliError) {
      stderr.write(`${err.message}\n`);
      const idempotencyKey =
        isRecord(err.payload) && typeof err.payload.idempotencyKey === "string"
          ? err.payload.idempotencyKey
          : null;
      if (idempotencyKey) {
        stderr.write(
          `Idempotency-Key: ${idempotencyKey} (retry safely with --idempotency-key ${idempotencyKey})\n`,
        );
      }
      return err.exitCode;
    }
    const fallbackMessage =
      err instanceof Error
        ? err.message
        : typeof err === "string"
          ? err
          : (JSON.stringify(err) ?? "Unknown error");
    stderr.write(`${fallbackMessage}\n`);
    return EXIT_CODES.ERROR;
  }
}
