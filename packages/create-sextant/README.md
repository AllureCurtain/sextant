# create-sextant

Create an independent Cloudflare SaaS + Astro content project from the [Sextant](https://github.com/AllureCurtain/sextant) MIT template.

## Quickstart

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev:saas      # SaaS app at http://localhost:3000
pnpm dev:content   # Content site at http://localhost:4321
```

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
- pnpm `12.16.1` (`npm install -g pnpm@12.16.1`)

## Useful flags

- `--brand "My Brand"` — set initial brand name
- `--tagline "..."` — set initial tagline
- `--payment stripe|creem|alipay|wechat` — select Stripe (default), Creem Merchant-of-Record, Alipay V3, or WeChat Pay V3 billing
- `--dry-run` — preview what will be created
- `--resume` — resume an interrupted setup
- `--skip-install` — skip dependency installation

## Links

- [GitHub Repository](https://github.com/AllureCurtain/sextant)
- [Live SaaS Demo](https://sextant.785777.xyz)
- [Project Creation Guide](https://github.com/AllureCurtain/sextant/blob/main/docs/PROJECT-CREATION.md)
