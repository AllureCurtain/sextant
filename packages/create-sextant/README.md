# create-sextant

Create an independent Cloudflare SaaS + Astro content project from the [Sextant](https://github.com/AllureCurtain/sextant) MIT template.

## Quickstart

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev
```

`pnpm dev` starts both Workers together — the SaaS app at `http://localhost:3000` and the Astro content site at `http://localhost:4321`. You can also run them independently in separate terminals:

```bash
pnpm dev:saas      # SaaS app at http://localhost:3000
pnpm dev:content   # Content site at http://localhost:4321
```

`pnpm create sextant` uses npm’s `latest` tag. Check `npm view create-sextant@latest version templateRevision` before starting. To reproduce a published version, use `pnpm create sextant@X.Y.Z my-saas --yes` and compare `sextant.project.json` → `templateRevision` with the release commit. `pnpm create sextant@X.Y.Z --version` prints the version and pin starting with 0.3.0.

## Presets

Choose a focused starting configuration:

```bash
pnpm create sextant my-tool --preset free-tool
pnpm create sextant my-app  --preset subscription-saas
pnpm create sextant my-ai   --preset ai-credit
```

## Requirements

- Node.js `>=22.23.4`
- Git
- `corepack enable` (activates the pinned `pnpm@12.16.1` automatically; or `npm install -g pnpm@12.16.1`)

## Useful flags

- `--brand "My Brand"` — set initial brand name
- `--tagline "..."` — set initial tagline
- `--payment stripe|creem|alipay|wechat` — select Stripe (default), Creem Merchant-of-Record, Alipay V3, or WeChat Pay V3 billing
- `--dry-run` — preview what will be created
- `--resume` — resume an interrupted setup
- `--skip-install` — skip dependency installation

## Links

- [GitHub Repository](https://github.com/AllureCurtain/sextant)
- [Live SaaS Demo](https://sextant.ofyao.com)
- [Project Creation Guide](https://github.com/AllureCurtain/sextant/blob/main/docs/PROJECT-CREATION.md)
