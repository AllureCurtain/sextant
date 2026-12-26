# Security policy

## Report a vulnerability privately

Use GitHub's [Report a vulnerability](https://github.com/AllureCurtain/sextant/security/advisories/new)
form for this repository. Private vulnerability reporting is enabled. Do not post
an exploit, secret, session token or private customer data in a public issue or PR.

Include the affected revision, deployment/provider configuration with secrets
removed, impact, prerequisites and minimal reproduction steps. Use a disposable
test account/environment and include only evidence you are authorized to share.
The maintainer will discuss reproduction and coordinated disclosure in the private
report. There is no promised response time or paid bug bounty.

## Supported code

Security fixes target the current `main` branch. There is no long-term-support
release policy. Owners of generated projects must review and apply relevant fixes;
exported products do not update themselves. Use the [template update workflow](docs/TEMPLATE-UPDATES.md)
and review protected configuration and migrations before deploying.

A template fix does not repair an external provider, downstream product or
compromised credential automatically. Report upstream dependency issues to their
maintainers as appropriate and rotate exposed credentials in the affected service.

## Scope

Authentication, tenant/account isolation, file access, billing/credit integrity,
unsafe content handling and secret exposure are examples of security-sensitive
areas. Configuration questions and ordinary bugs belong in [SUPPORT.md](SUPPORT.md).
Test coverage and historical acceptance reports are not a security audit guarantee.

## Supply-chain & Vendored Packages

Dependency licenses and approved exceptions are audited in CI via `pnpm check:licenses`. Pre-npm vendored `@paykeel/*` tarballs in `vendor/paykeel/` are MIT-licensed, zero-runtime-dependency packages whose upstream source repository, exact SHA-256 checksums, and npm migration plan are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md#vendored-packages--provenance-vendorpaykeel).

When adopting this repository, replace this reporting destination with your own
product's private security contact before publishing your fork or export.
