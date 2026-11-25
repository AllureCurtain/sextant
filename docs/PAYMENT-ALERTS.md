# Operator payment alerts

Payment alerts are separate from the in-app notification bell. They send a minimal successful-payment message to a configured Discord or Feishu team channel. Defaults send nothing; no real external acceptance message was sent during this implementation.

## Configure

1. Apply the new `payment_alert` migration for the selected D1 or PostgreSQL deployment.
2. Configure the existing Queues consumer and recovery Cron as described in `development.md`. Paused staging Cron is not automatically restored.
3. Store the selected webhook URL as a Worker secret. Discord accepts `https://discord.com/api/webhooks/<id>/<token>` (or `/api/v10/webhooks/`). Feishu accepts `https://open.feishu.cn/open-apis/bot/v2/hook/<token>`. Credentials, query strings, fragments, alternate hosts and redirects are rejected. Forum-specific Discord threads are not supported.
4. Set `PAYMENT_ALERT_PROVIDER=discord` or `feishu`. For Feishu signature verification, also store `FEISHU_WEBHOOK_SECRET`. Keyword filters must permit the fixed text `Payment received`.
5. After explicit operator authorization, verify one sandbox payment and actual channel receipt separately. Controlled tests are not that receipt.

The message contains product name, currency/amount and a payment reference. It omits user names/emails, customer IDs and payment credentials. Amounts remain integer minor units; the current USD catalogue renders two decimal places. Discord suppresses mentions and waits for a saved-message response. Feishu checks application `code: 0` and can sign the timestamp with the configured secret. Payloads are bounded, response receipts are limited to 16 KiB, and each send has a ten-second deadline. Provider payloads and webhook URLs are never logged.

## Durable processing

A newly settled payment creates one outbox row atomically with its credit grant and processed event. Duplicate events, including different event IDs for the same payment, cannot create another row. Queue publication happens after commit; a failed publication leaves pending work for bounded scheduled recovery. Nothing is delivered for an unconfirmed payment, failed transaction, disabled provider or missing configuration. Invalid configuration logs `payment_alert_configuration_failed` and permits checkout settlement; fixing configuration applies to future payments, not an implicit backfill.

The destination is pinned by a SHA-256 hash; rotating to another URL will stop pending deliveries until the original destination is restored or the operator handles the alert separately. No secret URL is stored in the database. Records contain no direct user identifier and remain tied to the retained settlement after account deletion.

Only definite HTTP 429 or Feishu rate-limit responses retry automatically (up to six attempts, quadratic minute delays). Network/timeout/5xx/invalid receipt outcomes are ambiguous and stop. A process interrupted after a send leaves a lease; expiry moves it to failed instead of sending blindly again. A remote success followed by a failed database update also needs reconciliation. Delivery failures never reverse paid credits.

Admin shows up to 50 failed alerts. Check the real channel and destination, acknowledge that a retry may duplicate an earlier message, then select Retry alert. Replay requires the same provider/destination hash. Scheduled recovery processes up to 20 due/expired rows per run. This is durable work with duplicate payment-event suppression, not exactly-once remote delivery.

## Verification

Unit tests validate both provider payloads, Feishu signatures, destination restrictions, errors, bounds and timeouts without external messages. The normal isolated integration harness uses a local Discord double. Both database CI suites cover atomic settlement, concurrent duplicates, throttling recovery, ambiguous delivery, permission checks and destination changes. Browser acceptance covers the admin acknowledgement/retry path. Live Discord/Feishu receipt needs owner credentials and explicit message authorization.

Official contracts reviewed on 2026-11-25:

- https://docs.discord.com/developers/resources/webhook#execute-webhook
- https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot
