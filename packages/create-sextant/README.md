# create-sextant

Generate an independent Astro content site and TanStack Start SaaS app for Cloudflare Workers.

Install Node 22.23.4 or newer, Git and pnpm 12.16.1. From the directory where you keep your projects, run:

```bash
pnpm create sextant my-product --yes
cd my-product
pnpm dev:saas
```

Open localhost:3000. In a second terminal run `pnpm dev:content` from the new project and open localhost:4321. Use `--preset free-tool` for a smaller product or omit `--yes` to choose your brand interactively. Each launcher version downloads a pinned template revision. Cloud accounts are optional for local creation.
