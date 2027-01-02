---
"@kurrier/repo": patch
---

Harden authentication, workspace authorization and mail/storage actions; keep internal session and provisioning helpers out of the public Server Action interface. Require authenticated account linking and honor disabled signup for OIDC. Validate mail objects before queuing work, constrain storage access and SMTP account attachment, and retain owner scoping when loading integration secrets.

Authenticate SendGrid/Postmark inbound callbacks and verify Mailgun signatures before processing messages. Refresh vulnerable dependencies, harden email rendering and SMTP headers, add security regression checks, and fix development initialization mounts and calendar help text.

Before upgrading, read the security upgrade guide: rotate JWT_SECRET to invalidate existing browser sessions, preserve APP_SECRET_ENCRYPTION_KEY, configure inbound webhook authentication, and update the web and worker together.
