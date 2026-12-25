# Private file storage

Files are private R2 objects with database metadata. Upload, list, download and delete require a session; clients never select an owner or raw key. Purpose folders stay below `files/v1/<owner>/`, followed by a generated UUID. Existing root-level files remain readable and appear as Root. Deleting a file releases quota only after confirmed object removal; failed work remains recoverable.

## Upload policy

`FILE_MAX_BYTES` sets the maximum user upload size in bytes (default and hard ceiling 10485760, 10 MiB). It must be a positive integer within that ceiling. `FILE_ALLOWED_EXTENSIONS` is a comma-separated case-insensitive list, optionally prefixed with dots, up to 32 extensions of 1–16 alphanumeric characters; empty permits any extension. Invalid configuration returns 503 instead of disabling checks. File-count and total-byte entitlements come from `apps/saas/src/config/entitlements.ts` and apply across all folders, including AI outputs. Optional `FILE_QUOTA_COUNT` and `FILE_QUOTA_BYTES` deployment caps can only lower those limits. Omit them to use the plan allowance. `/api/entitlement` reports the effective limits; downgrades preserve existing files and block excess new allocations.

`POST /api/files/upload` accepts multipart `file` and optional `folder`. Folders contain up to four lowercase alphanumeric/hyphen segments separated by `/`, at most 120 characters. Empty means root. Duplicate fields, traversal, extra fields, disallowed extensions and invalid metadata are rejected before reservation. Stream/body and file sizes are bounded. Extension checks are a naming policy, not malware scanning or proof of image contents. AI image inputs separately verify ownership and image signatures. Generated AI assets use their existing bounded model contracts and are not rejected by a user-upload extension policy.

Settings shows the actual upload policy, folders, byte sizes and authenticated download/delete actions. Only ready files appear. Failed requests provide retryable feedback. Download responses use attachment disposition; uploads never create a public URL.

## Pagination contract

`GET /api/files?limit=20&cursor=<cursor>` returns `{ files, nextCursor, policy }`. Default page size is 20, maximum 50. The former `files` property remains; clients needing more than one page must follow `nextCursor` until null. Each file includes `folder` in addition to its existing metadata. Settings uses Previous files and Next files with account-scoped query keys.

Ordering is descending creation time then UUID, with a cursor position rather than offsets. Removing the cursor row does not skip the next page; newly created files appear after refreshing the first page. This is a live list, not an immutable snapshot. Cursors are bounded validated positions and never confer access: every database query independently filters by the authenticated owner and ready status.

No database migration is required; folder information comes from the existing owned object key. This intentionally offers private purpose grouping rather than a public folder browser or arbitrary S3-compatible key API. Both D1 and PostgreSQL use the same bounded contract.

## Private profile avatars

Upload a PNG, JPEG or WebP in Settings → Profile. The avatar limit is 4 MiB; the normal upload size/extension policy and account file quotas also apply. The upload becomes a normal private file, then its validated ID is assigned to the account. If assignment fails, retry reuses that upload within the current form. After a refresh, retained uploads can be managed in Files.

The app checks ready ownership, byte count and image signature before assignment and display. This is not full image decoding or malware scanning. SVG and arbitrary external URLs cannot be assigned. Better Auth's generic update-user and credential sign-up image field cannot bypass the application policy; normal name edits continue to work. OAuth provider metadata may exist in the account but is not loaded as an external avatar.

The account menu and profile show the selected image through an authenticated endpoint with private/no-store/nosniff headers. Every request rereads the current database selection and owned ready file. Old URLs, other accounts and deleted backing files cannot serve the image. Missing or unrenderable images show the default account icon. This is an owner-only account decoration, not a public social avatar service.

Replacing or removing the selection does not delete files. Use Files to remove old uploads and release quota. Deleting the current backing file restores the fallback. Account deletion retains its existing file cleanup guarantees. Client queries are scoped to the current account and cleared on account change/logout.

No migration is needed: `user.image` stores a `sextant-file:<uuid>` marker. D1 and PostgreSQL update it only for a ready owned file while account deletion has not started. The GET and POST contracts are documented in `apps/saas/src/server/api.ts`; no public object URLs or remote image fetches are introduced.
