---
title: "Presentation de Sextant : starter SaaS natif pour Cloudflare"
date: "2026-11-14"
excerpt: "Un depot, deux Workers decouples et toute l'infrastructure prete pour la production. TanStack Start + Hono pour votre SaaS et Astro pour le SEO/GEO sous licence MIT."
author: "Sextant Team"
slug: "introducing-sextant"
locale: "fr"
tags: ["announcement", "release"]
---

Sextant est un starter open-source sous licence MIT concu pour batir une application SaaS et un site editorial SEO/GEO independant sur Cloudflare Workers. La creation guidee de projet et la configuration publique partagee permettent de lancer rapidement un produit tout en gardant l'identite de marque, la base de donnees et les secrets strictement isoles.

## Ce qui est inclus

- **Comptes** — Better Auth avec e-mail/mot de passe, lien magique sans mot de passe, OAuth Google et GitHub optionnel, verification d'adresse, avatars et console d'administration.
- **Facturation et Credits** — Paiements via Stripe (codes promotionnels et factures fiscales) ou via Creem en tant que Merchant of Record, webhooks signes et grand livre de credits en nombres entiers.
- **Donnees et Stockage** — Adaptateurs `AppStore` types pour Cloudflare D1 ou PostgreSQL (via Hyperdrive), ainsi qu'un coffre de fichiers prive sur R2 avec quotas par offre.
- **Atelier Workers AI** — Chat multi-tours en streaming SSE et taches persistantes avec reservation atomique de credits pour le resume, la traduction, le tri, la synthese vocale, l'image et la recherche web.
- **Exploitation** — File d'envoi d'e-mails, reprise planifiee par Cron, sondes de disponibilite et mises a jour controlees du modele (`pnpm project:update`).

## Creer un projet en local

Avec Node 22.23.4+, Git et pnpm 12.16.1 installes, lancez :

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm doctor
pnpm dev:saas
```

Lancez `pnpm dev:content` dans un second terminal pour previsualiser le site editorial Astro. L'outil installe les dependances, applique les migrations D1 locales, genere un secret d'authentification et active la boite mail de test sans necessiter de compte cloud pour demarrer.
