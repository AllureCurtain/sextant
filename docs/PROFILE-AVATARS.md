# Private profile avatars

Upload a PNG, JPEG or WebP in Settings → Profile. The avatar limit is 4 MiB; the normal upload size/extension policy and account file quotas also apply. The upload becomes a normal private file, then its validated ID is assigned to the account. If assignment fails, retry reuses that upload within the current form. After a refresh, retained uploads can be managed in Files.

The app checks ready ownership, byte count and image signature before assignment and display. This is not full image decoding or malware scanning. SVG and arbitrary external URLs cannot be assigned. Better Auth's generic update-user and credential sign-up image field cannot bypass the application policy; normal name edits continue to work. OAuth provider metadata may exist in the account but is not loaded as an external avatar.

The account menu and profile show the selected image through an authenticated endpoint with private/no-store/nosniff headers. Every request rereads the current database selection and owned ready file. Old URLs, other accounts and deleted backing files cannot serve the image. Missing or unrenderable images show the default account icon. This is an owner-only account decoration, not a public social avatar service.

Replacing or removing the selection does not delete files. Use Files to remove old uploads and release quota. Deleting the current backing file restores the fallback. Account deletion retains its existing file cleanup guarantees. Client queries are scoped to the current account and cleared on account change/logout.

No migration is needed: `user.image` stores a `sextant-file:<uuid>` marker. D1 and PostgreSQL update it only for a ready owned file while account deletion has not started. The GET and POST contracts are documented in `apps/saas/src/server/api.ts`; no public object URLs or remote image fetches are introduced.
