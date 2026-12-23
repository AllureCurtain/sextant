import { builtinModules } from "node:module";
import { existsSync, globSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { parse as parseAstro } from "@astrojs/compiler-rs";

const publicPackages = new Set(["site-config", "seo", "analytics"]);
const bridges = new Set(["lib/auth-server.ts", "lib/seo-server.ts", "lib/i18n-server.ts"]);
const extensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".astro"];
const ignoredDirectories = new Set([
  "node_modules",
  "dist",
  ".astro",
  ".wrangler",
  ".worktrees",
  ".sextant.local",
  ".git",
]);
const testFile = (path) =>
  /(?:^|\/)(?:__tests__|tests|e2e)\//.test(path) || /\.(?:test|spec)\.[^.]+$/.test(path);
const generated = (path) => /(?:\.gen|\.d)\.[cm]?tsx?$/.test(path);
const slash = (path) => path.split(sep).join("/");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

/** Classify physical destinations, not the spelling of an import or its extension. */
function domain(path) {
  if (testFile(path)) return "test";
  if (/^scripts\/monitor-(probe|state)\.mjs$/.test(path)) return "monitor-shared";
  const match = /^(apps|packages)\/([^/]+)\/src\/(.+)$/.exec(path);
  if (!match) return "tooling";
  const [, kind, name, local] = match;
  if (kind === "packages") {
    if (["deploy", "deploy-cli"].includes(name)) return "tooling";
    if (name === "admin-cli") return "admin-cli";
    return publicPackages.has(name)
      ? "public-package"
      : ["email", "content-trigger", "monitor", "guides-search"].includes(name)
        ? name
        : "unknown";
  }
  if (name === "content") return "content";
  if (name !== "saas") return "unknown";
  if (local === "server/api.ts") return "contract";
  if (bridges.has(local)) return "bridge";
  if (local.startsWith("db/") || local.startsWith("server/data/")) return "data";
  if (local.startsWith("server/") || local === "server-entry.ts") return "server";
  return "browser";
}
const allowed = {
  "admin-cli": ["admin-cli"],
  monitor: ["monitor", "monitor-shared"],
  "guides-search": ["guides-search"],
  "monitor-shared": ["monitor-shared"],
  content: ["content", "public-package"],
  "public-package": ["public-package"],
  email: ["email", "public-package"],
  "content-trigger": ["content-trigger", "public-package"],
  browser: ["browser", "contract", "bridge", "public-package"],
  contract: ["browser", "contract", "public-package"],
  bridge: ["browser", "contract", "bridge", "server", "data", "email", "public-package"],
  server: ["browser", "contract", "bridge", "server", "data", "email", "public-package"],
  data: ["browser", "contract", "bridge", "server", "data", "email", "public-package"],
};

/** Parse syntax, including Astro frontmatter, scripts and template expressions. */
export function importsOf(source, file) {
  const imports = [];
  const add = (specifier, position, kind = "import") =>
    imports.push({ specifier, line: source.slice(0, position).split("\n").length, kind });
  if (file.endsWith(".astro")) {
    const result = parseAstro(source);
    if (result.diagnostics?.some((item) => item.severity === 1 || item.severity === "error"))
      throw new Error("Astro parse failed");
    const literal = (node) =>
      typeof node?.value === "string"
        ? node.value
        : node?.type === "TemplateLiteral" && node.expressions.length === 0
          ? node.quasis[0].value.cooked
          : null;
    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (
        [
          "ImportDeclaration",
          "ExportNamedDeclaration",
          "ExportAllDeclaration",
          "ImportExpression",
        ].includes(node.type) &&
        node.source
      )
        add(literal(node.source), node.start);
      if (node.type === "CallExpression" && node.callee?.name === "require")
        add(literal(node.arguments[0]), node.start);
      if (
        node.type === "CallExpression" &&
        node.callee?.property?.name === "glob" &&
        node.callee?.object?.type === "MetaProperty" &&
        node.callee.object.meta?.name === "import"
      ) {
        const values =
          node.arguments[0]?.type === "ArrayExpression"
            ? node.arguments[0].elements
            : [node.arguments[0]];
        for (const value of values) add(literal(value), node.start, "glob");
      }
      if (node.type === "TSImportType") add(literal(node.argument), node.start);
      if (node.type === "TSExternalModuleReference") add(literal(node.expression), node.start);
      if (node.type === "JSXOpeningElement" && node.name?.name === "script") {
        const src = node.attributes.find((item) => item.name?.name === "src");
        if (src) {
          const value = literal(src.value);
          // Root public assets and HTTPS scripts are deployment URLs, not source imports.
          if (value && !value.startsWith("/") && !/^https?:\/\//.test(value))
            add(value, node.start);
          else if (value === null) add(null, node.start);
        }
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(visit);
        else if (value && typeof value === "object") visit(value);
      }
    };
    visit(result.ast);
    return imports;
  }
  const tree = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  if (tree.parseDiagnostics.length) throw new Error("TypeScript/JavaScript parse failed");
  const literal = (node) => (node && ts.isStringLiteralLike(node) ? node.text : null);
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
      add(literal(node.moduleSpecifier), node.getStart(tree));
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference))
      add(literal(node.moduleReference.expression), node.getStart(tree));
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      add(literal(node.argument.literal), node.getStart(tree));
    if (ts.isCallExpression(node)) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")
      )
        add(literal(node.arguments[0]), node.getStart(tree));
      if (node.expression.getText(tree) === "import.meta.glob") {
        const values =
          node.arguments[0] && ts.isArrayLiteralExpression(node.arguments[0])
            ? node.arguments[0].elements
            : [node.arguments[0]];
        for (const value of values) add(literal(value), node.getStart(tree), "glob");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return imports;
}

export function checkBoundaries(root) {
  root = realpathSync(root);
  const failures = [],
    files = [],
    packages = new Map(),
    configs = new Map();
  for (const group of ["apps", "packages"]) {
    const dir = resolve(root, group);
    if (!existsSync(dir)) continue;
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      if (!item.isDirectory()) continue;
      const folder = resolve(dir, item.name),
        metadata = resolve(folder, "package.json");
      if (existsSync(metadata))
        packages.set(readJson(metadata).name, { folder, ...readJson(metadata) });
      const walk = (path) => {
        if (!existsSync(path)) return;
        for (const entry of readdirSync(path, { withFileTypes: true })) {
          if (ignoredDirectories.has(entry.name)) continue;
          const full = resolve(path, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (
            extensions.includes(extname(full)) &&
            !testFile(slash(relative(root, full))) &&
            !generated(full)
          )
            files.push(full);
        }
      };
      if (!["deploy", "deploy-cli"].includes(item.name) || group !== "packages")
        walk(resolve(folder, "src"));
    }
  }
  const optionsFor = (file) => {
    const config = ts.findConfigFile(dirname(file), ts.sys.fileExists);
    if (!config || !config.startsWith(root + sep))
      return {
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        module: ts.ModuleKind.ESNext,
        allowJs: true,
      };
    if (!configs.has(config)) {
      const parsed = ts.readConfigFile(config, ts.sys.readFile);
      if (parsed.error) throw new Error(`Cannot read ${relative(root, config)}`);
      configs.set(
        config,
        ts.parseJsonConfigFileContent(parsed.config, ts.sys, dirname(config)).options,
      );
    }
    return configs.get(config);
  };
  const candidate = (path) => {
    const candidates = [
      path,
      ...extensions.map((ext) => path + ext),
      ...extensions.map((ext) => resolve(path, "index" + ext)),
    ];
    const found = candidates.find((file) => existsSync(file) && statSync(file).isFile());
    return found ? realpathSync(found) : null;
  };
  const resolveImport = (specifier, file) => {
    const clean = specifier.replace(/[?#].*$/, "");
    // '#' is also the first character of package import aliases.
    const name = specifier.startsWith("#") ? specifier.split("?")[0] : clean;
    const pkg = [...packages.values()].find(
      (pkg) => name === pkg.name || name.startsWith(pkg.name + "/"),
    );
    const resolved = ts.resolveModuleName(name, file, optionsFor(file), ts.sys).resolvedModule;
    if (resolved) {
      const path = realpathSync(resolved.resolvedFileName);
      if (!path.includes(`${sep}node_modules${sep}`)) return { path };
      if (!pkg) return { external: true };
    }
    if (pkg) {
      const subpath = name === pkg.name ? "." : "." + name.slice(pkg.name.length);
      let target;
      const choose = (value) =>
        typeof value === "string"
          ? value
          : value && typeof value === "object"
            ? choose(value.import ?? value.default ?? value.types)
            : null;
      if (typeof pkg.exports === "string") target = subpath === "." ? pkg.exports : null;
      else
        for (const [key, value] of Object.entries(pkg.exports ?? {})) {
          const [prefix, suffix] = key.split("*");
          if (key === subpath) target = choose(value);
          else if (suffix !== undefined && subpath.startsWith(prefix) && subpath.endsWith(suffix))
            target = choose(value)?.replace(
              "*",
              subpath.slice(prefix.length, suffix ? -suffix.length : undefined),
            );
        }
      const path = target ? candidate(resolve(pkg.folder, target)) : null;
      return { path: path ?? resolve(pkg.folder, "src/index.ts"), unresolved: !path };
    }
    if (name.startsWith(".")) {
      const path = candidate(resolve(dirname(file), name));
      return { path: path ?? resolve(dirname(file), name), unresolved: !path };
    }
    const configuredAlias = Object.keys(optionsFor(file).paths ?? {}).some((key) => {
      const [prefix, suffix] = key.split("*");
      return (
        key === name || (suffix !== undefined && name.startsWith(prefix) && name.endsWith(suffix))
      );
    });
    if (
      configuredAlias ||
      name.startsWith("/") ||
      name.startsWith("#") ||
      name.startsWith("@/") ||
      name.startsWith("@sextant/")
    )
      return { unresolved: true };
    return { external: true };
  };
  let edges = 0;
  for (const file of files.sort()) {
    const sourcePath = slash(relative(root, file)),
      from = domain(sourcePath);
    const fail = (item, reason) =>
      failures.push(
        `${sourcePath}:${item.line}: ${reason} (${item.specifier ?? "computed import"})`,
      );
    let imports;
    try {
      imports = importsOf(readFileSync(file, "utf8"), file);
    } catch (error) {
      fail({ line: 1 }, error.message);
      continue;
    }
    if (!allowed[from]) {
      fail({ line: 1 }, "Unclassified runtime source; define its boundary");
      continue;
    }
    for (const item of imports) {
      edges++;
      if (item.specifier === null) {
        fail(item, "Computed imports cannot be boundary-checked; use literal module specifiers");
        continue;
      }
      if (item.kind === "glob") {
        if (item.specifier.startsWith("!")) continue;
        if (!item.specifier.startsWith(".")) {
          fail(item, "Use a relative literal import glob");
          continue;
        }
        for (const target of globSync(item.specifier, { cwd: dirname(file) })) {
          const path = realpathSync(resolve(dirname(file), target));
          const toPath = slash(relative(root, path));
          if (!allowed[from].includes(domain(toPath)))
            fail(item, "Glob crosses a runtime boundary");
          else if (generated(toPath) && toPath !== "apps/saas/src/routeTree.gen.ts")
            fail(item, "Glob includes unchecked generated sources");
          else if (from === "server" && toPath.startsWith("apps/saas/src/db/"))
            fail(item, "Business services must use the data adapter");
        }
        continue;
      }
      const result = resolveImport(item.specifier, file);
      if (result.path) {
        const toPath = slash(relative(root, result.path)),
          to = domain(toPath);
        if (!allowed[from].includes(to)) fail(item, `Forbidden ${from} -> ${to} import: ${toPath}`);
        else if (generated(toPath) && toPath !== "apps/saas/src/routeTree.gen.ts")
          fail(item, "Runtime cannot import unchecked generated/type declaration sources");
        else if (from === "server" && toPath.startsWith("apps/saas/src/db/"))
          fail(item, "Business services must use the data adapter");
        else if (result.unresolved) fail(item, "Unresolved workspace import");
      } else if (result.unresolved) fail(item, "Unresolved local/workspace import");
      else {
        const specifier = item.specifier;
        const orm = /^(?:drizzle-orm|pg)(?:\/|$)/.test(specifier);
        const privateService =
          (/^(?:stripe|paykeel|@paykeel\/|resend|better-auth|drizzle-kit)(?:\/|$)/.test(
            specifier,
          ) ||
            /^@tanstack\/react-start\/server(?:$|[-/])/.test(specifier)) &&
          !(
            from === "browser" &&
            /^(?:better-auth\/react$|better-auth\/client(?:\/|$))/.test(specifier)
          );
        const builtin =
          builtinModules.includes(specifier) ||
          specifier.startsWith("node:") ||
          specifier.startsWith("cloudflare:");
        if (orm && from !== "data") fail(item, "Database drivers belong in the SaaS data layer");
        if (
          (privateService || builtin) &&
          ["browser", "contract", "public-package", "content"].includes(from)
        )
          fail(item, "Private runtime dependency in public code");
      }
    }
  }
  return { files: files.length, edges, failures };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkBoundaries(process.cwd());
  if (result.failures.length) {
    console.error(result.failures.join("\n"));
    process.exitCode = 1;
  } else
    console.log(
      `Import boundaries passed: ${result.files} runtime files, ${result.edges} imports.`,
    );
}
