# @kurrier/repo

## 4.4.2

### Patch Changes

- [fa16e67](https://github.com/kurrier-org/kurrier/commit/fa16e67c578c72c566438e5607b24a4e18e7a9a2) — Harden authentication, workspace authorization and mail/storage actions; keep internal session and provisioning helpers out of the public Server Action interface. Require authenticated account linking and honor disabled signup for OIDC. Validate mail objects before queuing work, constrain storage access and SMTP account attachment, and retain owner scoping when loading integration secrets.

  Authenticate SendGrid/Postmark inbound callbacks and verify Mailgun signatures before processing messages. Refresh vulnerable dependencies, harden email rendering and SMTP headers, add security regression checks, and fix development initialization mounts and calendar help text.

  Before upgrading, read the security upgrade guide: rotate JWT_SECRET to invalidate existing browser sessions, preserve APP_SECRET_ENCRYPTION_KEY, configure inbound webhook authentication, and update the web and worker together.

## 4.4.1

### Patch Changes

- [`73252e9`](https://github.com/kurrier-org/kurrier/commit/73252e9788d7773ecd4f3041c6459268d7cb9ad7) Thanks [@krokhale](https://github.com/krokhale)! - Security updates and stability fixes

## 4.4.0

### Minor Changes

- [`b1ecc77`](https://github.com/kurrier-org/kurrier/commit/b1ecc7780968db8aaa13beef4bfafe4c42ce664d) Thanks [@krokhale](https://github.com/krokhale)! - Microsoft 365 OAuth integration, improved IMAP synchronization and mailbox management, enhanced Drive functionality, and reliability improvements across email providers.

## 4.3.0

### Minor Changes

- [`8825e17`](https://github.com/kurrier-org/kurrier/commit/8825e17dc78720683bf8e3e3df73cb481f5af3cc) Thanks [@krokhale](https://github.com/krokhale)! - Added Drive search, sorting, grid/list views, drag-and-drop uploads, file previews, expiring share links, and updated documentation.

## 4.2.0

### Minor Changes

- [`842ce4e`](https://github.com/kurrier-org/kurrier/commit/842ce4ea3a0eb56aebd6f1fb93ad79420ecd2fd4) Thanks [@krokhale](https://github.com/krokhale)! - Add a reusable block-based email editor, identity-specific email signatures, and signature selection in the mail composer.

## 4.1.1

### Patch Changes

- [`f93791e`](https://github.com/kurrier-org/kurrier/commit/f93791ee733f3cfa81404a5882212daea32bb9e7) Thanks [@krokhale](https://github.com/krokhale)! - Add distribution workers and schedulers, dynamic navigation icons, IMAP mailbox fixes, OIDC improvements, and localized release updates.

## 4.1.0

### Minor Changes

- [#648](https://github.com/kurrier-org/kurrier/pull/648) [`73ce960`](https://github.com/kurrier-org/kurrier/commit/73ce960136e7fcacc901d53ab155d9efbf62b18e) Thanks [@krokhale](https://github.com/krokhale)! - Major distribution architecture refactor, extension system improvements, worker reliability fixes, DAV deployment support, and database migration improvements.

## 4.0.0

### Major Changes

- [#642](https://github.com/kurrier-org/kurrier/pull/642) [`7e918cc`](https://github.com/kurrier-org/kurrier/commit/7e918cc0e75916bf4a31e26b27de8c3054902175) Thanks [@krokhale](https://github.com/krokhale)! - Major mail reliability, responsive UI, email composer and viewer improvements, internationalization, and dependency updates.

## 3.9.6

### Patch Changes

- [`4314d3d`](https://github.com/kurrier-org/kurrier/commit/4314d3df20499be596c2d9d1ce2c8e6510d1beaa) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.5

### Patch Changes

- [`02991f9`](https://github.com/kurrier-org/kurrier/commit/02991f9c8a9892d8042338e3efc5c9b0e0956aba) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.4

### Patch Changes

- [`e525941`](https://github.com/kurrier-org/kurrier/commit/e5259410115be72a2ee1680cdff2a750a8e79d4d) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.3

### Patch Changes

- [`7685a35`](https://github.com/kurrier-org/kurrier/commit/7685a352f2ba94e5e323d499bd6d75591084e530) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.2

### Patch Changes

- [`a6b2631`](https://github.com/kurrier-org/kurrier/commit/a6b263143aa9ea266e8b0d1fe76680b321af3421) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.1

### Patch Changes

- [`f8192fc`](https://github.com/kurrier-org/kurrier/commit/f8192fcc91f6165b0d9b6e180aec985ae2048378) Thanks [@krokhale](https://github.com/krokhale)! - Add Russian language support, allow disabling local email/password login, and improve rendering for faster instant navigation.

## 3.9.0

### Minor Changes

- [`4baf594`](https://github.com/kurrier-org/kurrier/commit/4baf594415154632d7431fc5a6bbd14c8d5d738f) Thanks [@krokhale](https://github.com/krokhale)! - Harden IMAP sync and connection lifecycle, add one-step custom provider mailbox setup, improve mobile mailbox navigation, complete pt-BR localization, refactor SMTP account handling, and add JMAP provider documentation.

## 3.8.1

### Patch Changes

- [`e23398f`](https://github.com/kurrier-org/kurrier/commit/e23398f4c2b719c113b5fe8d01dbe09b5b73d5b7) Thanks [@krokhale](https://github.com/krokhale)! - Harden IMAP sync and connection lifecycle, add one-step custom provider mailbox setup, improve mobile mailbox navigation, complete pt-BR localization, refactor SMTP account handling, and add JMAP provider documentation.

## 3.8.0

### Minor Changes

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Add i18n dictionary architecture (namespaced JSON files per locale, a DictionaryProvider/useDictionary() hook so client components can access translations without prop-drilling, and a check-locales script to catch key drift), the language switcher UI, and a new Brazilian Portuguese (br) locale with full common+auth coverage. First step of a series of PRs adding full pt-BR translation across the app.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Wire dictionary-based translation resolution into the shared ReusableForm/ReusableFormItems components (used by nearly every form in the app), so server-action and validation messages can be translated by returning dotted keys instead of literal English. Purely additive — no behavior change today since the action/validation namespaces are still empty.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the dashboard nav/sidebar shell (top-level navigation, log out, storage-over-limit banner) shared across mail, contacts, calendar, drive and platform sections.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the mailbox area: compose, thread list/search, mail rules, labels, and the message inspector (headers/SMTP/JSON/raw/HTML/plain-text/delivery panes).

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the platform/settings area: overview dashboard, providers, mail identities, storage volumes, API keys, webhooks, sync services (CalDAV/CardDAV), and workspace settings.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the Contacts area: contact list/detail views, new/edit contact form, delete confirmation, sidebar navigation, and label assignment.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the Calendar area: day/week/month grid views, event creation/editing, recurrence rules, guest invitations, and calendar settings. Also wires dayjs locale switching so weekday and month names follow the active language.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Translate the Drive area: file/folder browsing, upload progress and errors, file-type badges, breadcrumbs, and folder creation/deletion.

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Convert remaining server-action result messages (labels, mail rules, mailbox folders/unsubscribe, dashboard providers/identities/API keys/volumes/webhooks, workspace) to dictionary keys, and teach ReusableFormButton to resolve them the same way ReusableForm already does.

### Patch Changes

- [#555](https://github.com/kurrier-org/kurrier/pull/555) [`a925c9c`](https://github.com/kurrier-org/kurrier/commit/a925c9c9cacfde3892cb1cbf80801c7e79a9de91) Thanks [@areacli](https://github.com/areacli)! - Add missing default routes ([locale], [locale]/w, dashboard index), a branded not-found/error page instead of Next's default, and fix several places where a redirect dropped the current locale (post-signup/login, auth layout guards). Also removes the dead, unreachable app/page.tsx that pointed at a stale route shape.

## 3.7.0

### Minor Changes

- [`9bdb9d7`](https://github.com/kurrier-org/kurrier/commit/9bdb9d7c5a5a5268481cee42dc8b7cbebea67965) Thanks [@krokhale](https://github.com/krokhale)! - Add JMAP mail provider (BETA) support and workspace-managed Google Mail OAuth credentials

### Patch Changes

- [`77299a7`](https://github.com/kurrier-org/kurrier/commit/77299a72e5b4ac94e3b50300f94e5f697c907791) Thanks [@krokhale](https://github.com/krokhale)! - add JMAP provider configuration

## 3.6.0

### Minor Changes

- [`67389e3`](https://github.com/kurrier-org/kurrier/commit/67389e3775a9faa76bbd6a23454d4b3dbeb8578a) Thanks [@krokhale](https://github.com/krokhale)! - Add JMAP mail provider (BETA) support and workspace-managed Google Mail OAuth credentials

## 3.5.0

### Minor Changes

- [`c7d7c0f`](https://github.com/kurrier-org/kurrier/commit/c7d7c0f9c5e817347365c09743c98d2d7cd26ca0) Thanks [@krokhale](https://github.com/krokhale)! - Add Kurrier Vault UI and workspace-wide custom SMTP/IMAP provider configuration

## 3.4.1

### Patch Changes

- [#560](https://github.com/kurrier-org/kurrier/pull/560) [`d533d67`](https://github.com/kurrier-org/kurrier/commit/d533d672e65552feefdc4ec9fafeb70b94c9292a) Thanks [@krokhale](https://github.com/krokhale)! - Security hardening for file uploads, message access, workspace data, and destructive mailbox actions.

## 3.4.0

### Minor Changes

- [`fe13570`](https://github.com/kurrier-org/kurrier/commit/fe13570a9acb507df68fa23c1f5eba330e98bf53) Thanks [@krokhale](https://github.com/krokhale)! - Add generic inbound email ingestion with API-based RFC822/EML delivery, inbound identities, dashboard management, and documentation.

### Patch Changes

- [#521](https://github.com/kurrier-org/kurrier/pull/521) [`efe0182`](https://github.com/kurrier-org/kurrier/commit/efe018272634964cebfa7d781577df0762f21b1a) Thanks [@areacli](https://github.com/areacli)! - Fix DAV_URL in db/example.env defaulting to the internal Docker service name (http://dav:80), which is never reachable by an external CalDAV/CardDAV client. Defaults to http://localhost:5232 now, matching the exposed host port and the dev env template. Documented that hosted deployments need to set DAV_URL to their own public domain, same as WEB_URL.

- [#517](https://github.com/kurrier-org/kurrier/pull/517) [`1a66cdd`](https://github.com/kurrier-org/kurrier/commit/1a66cdd01249d6802046b2c5f558b709065489b9) Thanks [@areacli](https://github.com/areacli)! - Fix workspace overview always showing 0 for Connected Providers, Active Identities, Verified Domains and Volumes due to an "owners"/"owner" string mismatch when checking the workspace role.

- [#514](https://github.com/kurrier-org/kurrier/pull/514) [`3944f52`](https://github.com/kurrier-org/kurrier/commit/3944f52e5907eb826c998c10ef5b8120bb28f73c) Thanks [@areacli](https://github.com/areacli)! - Add OIDC_REQUIRE_VERIFIED_EMAIL to make the email_verified requirement optional for generic OIDC login, for IdPs that never set this claim to true.

## 3.3.0

### Minor Changes

- [`e93acfd`](https://github.com/kurrier-org/kurrier/commit/e93acfd893d32be28c86d62e2cc3dff691ac5740) Thanks [@krokhale](https://github.com/krokhale)! - Add generic OIDC/SSO support and management APIs for provisioning users, SMTP accounts, and email identities.

## 3.2.3

### Patch Changes

- [#504](https://github.com/kurrier-org/kurrier/pull/504) [`847e310`](https://github.com/kurrier-org/kurrier/commit/847e310a26ddbca92bbc05c9a7b3119ef3194a44) Thanks [@krokhale](https://github.com/krokhale)! - security update for validating sns url

## 3.2.2

### Patch Changes

- [#495](https://github.com/kurrier-org/kurrier/pull/495) [`a79e71a`](https://github.com/kurrier-org/kurrier/commit/a79e71ac55cf0728d75b7c6a599977a6c2ae390c) Thanks [@krokhale](https://github.com/krokhale)! - nextjs version upgrade

## 3.2.1

### Patch Changes

- [#492](https://github.com/kurrier-org/kurrier/pull/492) [`dc29805`](https://github.com/kurrier-org/kurrier/commit/dc29805c0aff2629e2c24302480e5e9ba04a4717) Thanks [@krokhale](https://github.com/krokhale)! - added json, smtp and delivery panes for the inspector tab

## 3.2.0

### Minor Changes

- [#489](https://github.com/kurrier-org/kurrier/pull/489) [`2610e8b`](https://github.com/kurrier-org/kurrier/commit/2610e8b57cc39f05bf6b1d59a39cc624bad543ab) Thanks [@krokhale](https://github.com/krokhale)! - added new inspector tabs

## 3.1.0

### Minor Changes

- [#486](https://github.com/kurrier-org/kurrier/pull/486) [`9fcdac7`](https://github.com/kurrier-org/kurrier/commit/9fcdac79285793dd939c736477b65418dc436be1) Thanks [@krokhale](https://github.com/krokhale)! - added support for google workspace and gmail accounts

## 3.0.11

### Patch Changes

- [#480](https://github.com/kurrier-org/kurrier/pull/480) [`163600f`](https://github.com/kurrier-org/kurrier/commit/163600fae73ee7261049012ebbb5ff64786ae7ac) Thanks [@krokhale](https://github.com/krokhale)! - translations support

## 3.0.10

### Patch Changes

- [#477](https://github.com/kurrier-org/kurrier/pull/477) [`4ec878e`](https://github.com/kurrier-org/kurrier/commit/4ec878ed0e4b479999d612ccc9a77e0664e6bbff) Thanks [@krokhale](https://github.com/krokhale)! - changed nodemail imports

## 3.0.9

### Patch Changes

- [#474](https://github.com/kurrier-org/kurrier/pull/474) [`36d2fd7`](https://github.com/kurrier-org/kurrier/commit/36d2fd761b129892a2e52fb34b5d5a568b27d3c8) Thanks [@krokhale](https://github.com/krokhale)! - fix unable to reply to bug

## 3.0.8

### Patch Changes

- [#471](https://github.com/kurrier-org/kurrier/pull/471) [`50f0a99`](https://github.com/kurrier-org/kurrier/commit/50f0a99136826a2e7d65414a88d32d20d27601b0) Thanks [@krokhale](https://github.com/krokhale)! - Add storage and mailflow stats to platform overview

## 3.0.7

### Patch Changes

- [#469](https://github.com/kurrier-org/kurrier/pull/469) [`260951a`](https://github.com/kurrier-org/kurrier/commit/260951a2148e52ef10f9f258f3f7e7af2ceed735) Thanks [@krokhale](https://github.com/krokhale)! - Refactor drive storage to use volume-scoped S3 prefixes

## 3.0.6

### Patch Changes

- [#467](https://github.com/kurrier-org/kurrier/pull/467) [`2a9716e`](https://github.com/kurrier-org/kurrier/commit/2a9716e48de4a9aed72ca8f21a1cbd5dda0b74de) Thanks [@krokhale](https://github.com/krokhale)! - implement S3-backed cloud storage volumes

## 3.0.5

### Patch Changes

- [#465](https://github.com/kurrier-org/kurrier/pull/465) [`6a7fa3b`](https://github.com/kurrier-org/kurrier/commit/6a7fa3bb7938f4a927e293b8b4e5864a98b90faa) Thanks [@krokhale](https://github.com/krokhale)! - implement S3-backed cloud storage volumes

## 3.0.4

### Patch Changes

- [#461](https://github.com/kurrier-org/kurrier/pull/461) [`c818d78`](https://github.com/kurrier-org/kurrier/commit/c818d786ee15723a6bfd94ed46c9c4a4de437f8f) Thanks [@krokhale](https://github.com/krokhale)! - Improve identity deletion cleanup flow

## 3.0.3

### Patch Changes

- [#457](https://github.com/kurrier-org/kurrier/pull/457) [`95f7cc5`](https://github.com/kurrier-org/kurrier/commit/95f7cc56de52c1c91651ea96298302c5412fbb56) Thanks [@krokhale](https://github.com/krokhale)! - performance-enhancement-and-refactor-for-smtp-pipeline

## 3.0.2

### Patch Changes

- [#452](https://github.com/kurrier-org/kurrier/pull/452) [`b374c4e`](https://github.com/kurrier-org/kurrier/commit/b374c4e4effcbcee9ad36a57ef59c3d25ac6f699) Thanks [@krokhale](https://github.com/krokhale)! - Add Google OIDC authentication

- [`f510001`](https://github.com/kurrier-org/kurrier/commit/f510001c38de35ba047cf6319b0df6eb80fa295e) Thanks [@krokhale](https://github.com/krokhale)! - updated env vars

## 3.0.1

### Patch Changes

- [#452](https://github.com/kurrier-org/kurrier/pull/452) [`6faea6d`](https://github.com/kurrier-org/kurrier/commit/6faea6d6fe553ab1108700a348b462460a01f22a) Thanks [@krokhale](https://github.com/krokhale)! - Add Google OIDC authentication

## 3.0.0

### Major Changes

- [#449](https://github.com/kurrier-org/kurrier/pull/449) [`d039e87`](https://github.com/kurrier-org/kurrier/commit/d039e87a0e79fef4398875d0873231be897aa397) Thanks [@krokhale](https://github.com/krokhale)! - refactor: simplify platform architecture, routing, storage, and db setup

### Patch Changes

- [`b5ae3c9`](https://github.com/kurrier-org/kurrier/commit/b5ae3c96f87214ef182107448cca5af3738091d3) Thanks [@krokhale](https://github.com/krokhale)! - env var for build

## 2.0.0

### Major Changes

- [#449](https://github.com/kurrier-org/kurrier/pull/449) [`4a63387`](https://github.com/kurrier-org/kurrier/commit/4a63387eb93bf3dde9aeda194eb6a2cf0fed4cd5) Thanks [@krokhale](https://github.com/krokhale)! - refactor: simplify platform architecture, routing, storage, and db setup

## 1.2.4

### Patch Changes

- [#446](https://github.com/kurrier-org/kurrier/pull/446) [`22fad36`](https://github.com/kurrier-org/kurrier/commit/22fad36fb1bc79e3038184ddd485fb235217475c) Thanks [@krokhale](https://github.com/krokhale)! - scope api resources by owner

## 1.2.3

### Patch Changes

- [#444](https://github.com/kurrier-org/kurrier/pull/444) [`9b7fdc5`](https://github.com/kurrier-org/kurrier/commit/9b7fdc5a34aeed04c4a40e6e6126c9a580786367) Thanks [@divrajbajwa](https://github.com/divrajbajwa)! - Reconnect IMAP IDLE after socket close

## 1.2.2

### Patch Changes

- [`71d0db2`](https://github.com/kurrier-org/kurrier/commit/71d0db2a3d95fef7580e52bf9df1e54330cf932b) Thanks [@krokhale](https://github.com/krokhale)! - build type fixes

## 1.2.1

### Patch Changes

- [`0335f77`](https://github.com/kurrier-org/kurrier/commit/0335f77b543ad2aca08d240048ceb5bba5abd20f) Thanks [@krokhale](https://github.com/krokhale)! - pinning node version

## 1.2.0

### Minor Changes

- [`f767793`](https://github.com/kurrier-org/kurrier/commit/f7677937cf1927c5d0c45dfaf8fd9b4523cdbb82) Thanks [@krokhale](https://github.com/krokhale)! - Upgraded nextjs version and other features

## 1.1.13

### Patch Changes

- [`eb8f392`](https://github.com/kurrier-org/kurrier/commit/eb8f3928533bd4772134b383afdb6dd288b5a371) Thanks [@krokhale](https://github.com/krokhale)! - hide registration link when signup is disabled

## 1.1.12

### Patch Changes

- [`91a1948`](https://github.com/kurrier-org/kurrier/commit/91a19484d76595b7045f8ffa6dd399fe05ba2a3a) Thanks [@krokhale](https://github.com/krokhale)! - Stability update for safe reconnection

## 1.1.11

### Patch Changes

- [`0d87e8b`](https://github.com/kurrier-org/kurrier/commit/0d87e8b811c1832108c216078078d7660a0d3125) Thanks [@krokhale](https://github.com/krokhale)! - support for rules and actions for mailboxes

## 1.1.10

### Patch Changes

- [`321189d`](https://github.com/kurrier-org/kurrier/commit/321189dc1c77b5613038e991c5763d6c18a3fe15) Thanks [@krokhale](https://github.com/krokhale)! - support for rules and actions for mailboxes

## 1.1.9

### Patch Changes

- [`d64032b`](https://github.com/kurrier-org/kurrier/commit/d64032bb9cf8167e697c99c3aa48fa7379eaa9f0) Thanks [@krokhale](https://github.com/krokhale)! - added subscribe list ingestion and unsubscribe links on mail page

## 1.1.8

### Patch Changes

- [`94fadea`](https://github.com/kurrier-org/kurrier/commit/94fadea7dd8f47ff5b659f2f578a3971dd0789af) Thanks [@krokhale](https://github.com/krokhale)! - support calendar event preview in mail

## 1.1.7

### Patch Changes

- [`a950258`](https://github.com/kurrier-org/kurrier/commit/a9502580ad03df30895467aaa97d749d4a16d2a2) Thanks [@krokhale](https://github.com/krokhale)! - Updated nextjs and react version

## 1.1.6

### Patch Changes

- [`773952e`](https://github.com/kurrier-org/kurrier/commit/773952ef868b0a55070895ebfeecd24134b7310c) Thanks [@krokhale](https://github.com/krokhale)! - support for snoozing mails + routing and scroll position fixes

## 1.1.5

### Patch Changes

- [`8b5202a`](https://github.com/kurrier-org/kurrier/commit/8b5202a8cd1f256381027c0cedae844f69e70c80) Thanks [@krokhale](https://github.com/krokhale)! - identity id constraint for scheduled drafts

## 1.1.4

### Patch Changes

- [#374](https://github.com/kurrier-org/kurrier/pull/374) [`5b4fa18`](https://github.com/kurrier-org/kurrier/commit/5b4fa18c85741b789d4e1d03440ffb32fce4a292) Thanks [@krokhale](https://github.com/krokhale)! - added ability to schedule and send emails

## 1.1.3

### Patch Changes

- [`5fa0545`](https://github.com/kurrier-org/kurrier/commit/5fa05452d597cff5fde7a37d33cff70407a1ce8d) Thanks [@krokhale](https://github.com/krokhale)! - support for download tokens

## 1.1.2

### Patch Changes

- [`88b3775`](https://github.com/kurrier-org/kurrier/commit/88b3775f95c8d439c485e5e1a2358bdad1152dad) Thanks [@krokhale](https://github.com/krokhale)! - path fix for local volume build + other fixes

## 1.1.1

### Patch Changes

- [#370](https://github.com/kurrier-org/kurrier/pull/370) [`23a5a0e`](https://github.com/kurrier-org/kurrier/commit/23a5a0e7fa3d8bbfcea12ec5a0e83fcf4d736c0e) Thanks [@krokhale](https://github.com/krokhale)! - upload intent tokens for kurrier drive

## 1.1.0

### Minor Changes

- [#365](https://github.com/kurrier-org/kurrier/pull/365) [`aa428b9`](https://github.com/kurrier-org/kurrier/commit/aa428b93451769e960c47c0860c9426f539a340c) Thanks [@krokhale](https://github.com/krokhale)! - Support added for the new Kurrier drive for local drives and S3 compatible cloud storage

## 1.0.5

### Patch Changes

- [`11fc98a`](https://github.com/kurrier-org/kurrier/commit/11fc98a39990f2b48ce2f1bbd518fd63113142b2) Thanks [@krokhale](https://github.com/krokhale)! - security patch for CVE-2025-55183 & CVE-2025-55184

## 1.0.4

### Patch Changes

- [#351](https://github.com/kurrier-org/kurrier/pull/351) [`8e48f7f`](https://github.com/kurrier-org/kurrier/commit/8e48f7fd7722250d8de562d638dc1f54294ff66e) Thanks [@krokhale](https://github.com/krokhale)! - Day and month view for the calendar

## 1.0.3

### Patch Changes

- [#345](https://github.com/kurrier-org/kurrier/pull/345) [`d143d75`](https://github.com/kurrier-org/kurrier/commit/d143d7585cb14d5f20635d6771a1238bef258e93) Thanks [@krokhale](https://github.com/krokhale)! - Added support for recurrence rules in the calendar

## 1.0.2

### Patch Changes

- [#340](https://github.com/kurrier-org/kurrier/pull/340) [`45f16aa`](https://github.com/kurrier-org/kurrier/commit/45f16aaf0f21ba3be3ffc185af5cb872d7ff7826) Thanks [@krokhale](https://github.com/krokhale)! - Added support for all day events

## 1.0.1

### Patch Changes

- [`a0593d4`](https://github.com/kurrier-org/kurrier/commit/a0593d43e07f4f9e8e947efe49fe9b528ba27e18) Thanks [@krokhale](https://github.com/krokhale)! - Minor build fix for package imports in the worker

## 1.0.0

### Major Changes

- [`282168d`](https://github.com/kurrier-org/kurrier/commit/282168d197a9c8accebd7e906abdca1a6b8e25bb) Thanks [@krokhale](https://github.com/krokhale)! - Calendar v1 (Beta), Support for CalDAV and calendar pane in Kurrier

## 0.0.101

### Patch Changes

- [`d883ece`](https://github.com/kurrier-org/kurrier/commit/d883ece0c4c0c4c36a050a3045ea8fd956fe681b) Thanks [@krokhale](https://github.com/krokhale)! - Minor cleanup and stability fixes for the new BETA ingestion pipeline

## 0.0.100

### Patch Changes

- [`b190b80`](https://github.com/kurrier-org/kurrier/commit/b190b80b7639b63d2a6b30aa8012859755bbfbc5) Thanks [@krokhale](https://github.com/krokhale)! - Disable calendar for BETA

## 0.0.99

### Patch Changes

- [`f189666`](https://github.com/kurrier-org/kurrier/commit/f1896660a73664dfa4ca8c56aacfe49ca3029c6d) Thanks [@krokhale](https://github.com/krokhale)! - refactored the backfill process and added worker pipeline and imap quota limits for the backfill process (BETA)

## 0.0.98

### Patch Changes

- [`b55d4fc`](https://github.com/kurrier-org/kurrier/commit/b55d4fc24abfecd665de7e6404d8fe2f58e63f95) Thanks [@krokhale](https://github.com/krokhale)! - added dockerhub build

## 0.0.97

### Patch Changes

- [`0d95c11`](https://github.com/kurrier-org/kurrier/commit/0d95c1173eb137b35b45e66e1cbafebf8407539f) Thanks [@krokhale](https://github.com/krokhale)! - added support for multiple dav accounts and streamlined the jobs and worker for dav server

## 0.0.96

### Patch Changes

- [`f0c99a7`](https://github.com/kurrier-org/kurrier/commit/f0c99a73f38312e5c7eb8ea2d6bba0d7b24a1c52) Thanks [@krokhale](https://github.com/krokhale)! - enhanced rich contact dropdown for compose mail and automatic contact ingestion for incoming mail

## 0.0.95

### Patch Changes

- [`c344850`](https://github.com/kurrier-org/kurrier/commit/c34485028aa695944c4a5dc6b9cd13a96eb0c90d) Thanks [@krokhale](https://github.com/krokhale)! - Stability fixes for the migration pipeline

## 0.0.94

### Patch Changes

- [`796c0c5`](https://github.com/kurrier-org/kurrier/commit/796c0c54f666cb1acd085893bb7a8f7852c45812) Thanks [@krokhale](https://github.com/krokhale)! - Auto migration fixes

## 0.0.93

### Patch Changes

- [`7e69303`](https://github.com/kurrier-org/kurrier/commit/7e6930338609374c5f3c14975fecd7acf726925a) Thanks [@krokhale](https://github.com/krokhale)! - performance and bug fixes

## 0.0.92

### Patch Changes

- [`625c4b2`](https://github.com/kurrier-org/kurrier/commit/625c4b2ebb49285f8ea508926a09351b26b4b57b) Thanks [@krokhale](https://github.com/krokhale)! - updated docs and instructions

## 0.0.91

### Patch Changes

- [#281](https://github.com/kurrier-org/kurrier/pull/281) [`4dc3dac`](https://github.com/kurrier-org/kurrier/commit/4dc3dacaa14bf4ee90ef2a25a57f97c27fb9556f) Thanks [@krokhale](https://github.com/krokhale)! - performance improvements and batching search ingestion

## 0.0.90

### Patch Changes

- [`7f6033e`](https://github.com/kurrier-org/kurrier/commit/7f6033e8c2e014347660956b108e3e117b1b04d9) Thanks [@krokhale](https://github.com/krokhale)! - added support for contact syncing via CardDAV and the contacts pane on dashboard

## 0.0.89

### Patch Changes

- [`d10deaa`](https://github.com/kurrier-org/kurrier/commit/d10deaa663a47bcc163d7b3e5340c5757a411c72) Thanks [@krokhale](https://github.com/krokhale)! - added support for contact syncing via CardDAV and the contacts pane on dashboard

## 0.0.88

### Patch Changes

- [`ebacfac`](https://github.com/kurrier-org/kurrier/commit/ebacfacdc56ef3e265856a6be684ac483dbde031) Thanks [@krokhale](https://github.com/krokhale)! - added support for contact syncing via CardDAV and the contacts pane on dashboard

## 0.0.87

### Patch Changes

- [`9a35973`](https://github.com/kurrier-org/kurrier/commit/9a359730b24bd9db67aa8e7f24177289bbde2f6f) Thanks [@krokhale](https://github.com/krokhale)! - added support for contact syncing via CardDAV and the contacts pane on dashboard

## 0.0.86

### Patch Changes

- [#272](https://github.com/kurrier-org/kurrier/pull/272) [`8e047ae`](https://github.com/kurrier-org/kurrier/commit/8e047ae78616feff1aec56cac68faf06656dd0a2) Thanks [@krokhale](https://github.com/krokhale)! - added support for contact syncing via CardDAV and the contacts pane on dashboard

## 0.0.85

### Patch Changes

- [#253](https://github.com/kurrier-org/kurrier/pull/253) [`9acaf4f`](https://github.com/kurrier-org/kurrier/commit/9acaf4fa00c4f8ea38306191bad03b77771d20b9) Thanks [@krokhale](https://github.com/krokhale)! - Added support for caldav and calcard server

## 0.0.84

### Patch Changes

- [`9d16b52`](https://github.com/kurrier-org/kurrier/commit/9d16b5248238858d299b703e52c99a878ab06ebf) Thanks [@krokhale](https://github.com/krokhale)! - Added support for labels

## 0.0.83

### Patch Changes

- [`d01304c`](https://github.com/kurrier-org/kurrier/commit/d01304c9af4d564ff97b0d12c622505a4a377ceb) Thanks [@krokhale](https://github.com/krokhale)! - Added support for labels

## 0.0.82

### Patch Changes

- [`5cd940a`](https://github.com/kurrier-org/kurrier/commit/5cd940a1be8ce4ab118e4b17460c16ec72350ed8) Thanks [@krokhale](https://github.com/krokhale)! - Added support for labels

## 0.0.81

### Patch Changes

- [`2f381e1`](https://github.com/kurrier-org/kurrier/commit/2f381e188bd47c0963bd1574286c73f122000c91) Thanks [@krokhale](https://github.com/krokhale)! - Added support for labels

## 0.0.80

### Patch Changes

- [#243](https://github.com/kurrier-org/kurrier/pull/243) [`d8ef2ea`](https://github.com/kurrier-org/kurrier/commit/d8ef2ea35463f612fd13acdfc7e62dfda336f1c1) Thanks [@krokhale](https://github.com/krokhale)! - Added Support for Labels

## 0.0.79

### Patch Changes

- [`79877ce`](https://github.com/kurrier-org/kurrier/commit/79877ce3997bdd9d2b8996f5816faf3c6da42eb4) Thanks [@krokhale](https://github.com/krokhale)! - Support for realtime IDLE ops for IMAP clients

## 0.0.78

### Patch Changes

- [#237](https://github.com/kurrier-org/kurrier/pull/237) [`65980e6`](https://github.com/kurrier-org/kurrier/commit/65980e6a169cd05b5c2894d5dc9f69ea40695f34) Thanks [@krokhale](https://github.com/krokhale)! - Support for realtime IDLE ops for IMAP clients

## 0.0.77

### Patch Changes

- [#233](https://github.com/kurrier-org/kurrier/pull/233) [`88c8567`](https://github.com/kurrier-org/kurrier/commit/88c856790f49b3fb0ae6f18a2b8a0990136f5e34) Thanks [@krokhale](https://github.com/krokhale)! - Updated docs for contributing, API Keys support added, Roles/Scope for API Keys added, Added support for API for sending emails using your identities, Added support for Webhooks and message:receive event

## 0.0.76

### Patch Changes

- [#220](https://github.com/kurrier-org/kurrier/pull/220) [`3dc48d4`](https://github.com/kurrier-org/kurrier/commit/3dc48d48251290e3e517231c631bc603c1c318ee) Thanks [@krokhale](https://github.com/krokhale)! - Added support for generating API key secrets for the platform

## 0.0.75

### Patch Changes

- [#215](https://github.com/kurrier-org/kurrier/pull/215) [`a7338c4`](https://github.com/kurrier-org/kurrier/commit/a7338c41c6d154aeb8e17f7850c8d1668f43f164) Thanks [@krokhale](https://github.com/krokhale)! - Added support for IMAP folders and regular folder. Ability to move messages into folders and create folders.

## 0.0.74

### Patch Changes

- [#213](https://github.com/kurrier-org/kurrier/pull/213) [`f6c3cfe`](https://github.com/kurrier-org/kurrier/commit/f6c3cfe969e792dda19ce25f61ec367581294ac6) Thanks [@krokhale](https://github.com/krokhale)! - Added support for IMAP folders and regular folder. Ability to move messages into folders and create folders.

## 0.0.73

### Patch Changes

- [#211](https://github.com/kurrier-org/kurrier/pull/211) [`a77df6f`](https://github.com/kurrier-org/kurrier/commit/a77df6f656f9f3b6e4ba80c602eaffae46d8b262) Thanks [@krokhale](https://github.com/krokhale)! - Nextjs 16 upgrade build

## 0.0.72

### Patch Changes

- [#209](https://github.com/kurrier-org/kurrier/pull/209) [`4bf47dc`](https://github.com/kurrier-org/kurrier/commit/4bf47dc89018c38e24e1f9372948c4e248f6cbf3) Thanks [@krokhale](https://github.com/krokhale)! - Updated support for Nextjs v16

## 0.0.71

### Patch Changes

- [`a94665a`](https://github.com/kurrier-org/kurrier/commit/a94665ab776cf8bcf3ecf3cec6ff921f3ef06d09) Thanks [@krokhale](https://github.com/krokhale)! - updated image versions

## 0.0.70

### Patch Changes

- [`5654eec`](https://github.com/kurrier-org/kurrier/commit/5654eec6c11a5a2fc3322e4709904921d60c9ce9) Thanks [@krokhale](https://github.com/krokhale)! - Build fix

## 0.0.69

### Patch Changes

- [#198](https://github.com/kurrier-org/kurrier/pull/198) [`f933b55`](https://github.com/kurrier-org/kurrier/commit/f933b55beaec29aac265b6a844cc1126acef7a5f) Thanks [@krokhale](https://github.com/krokhale)! - Fixed starred for non Imap and mail list header

## 0.0.68

### Patch Changes

- [`4ed733b`](https://github.com/kurrier-org/kurrier/commit/4ed733b844e4c319da5fab6a44a4620f6fb1365a) Thanks [@krokhale](https://github.com/krokhale)! - triggering a build

## 0.0.67

### Patch Changes

- [`0c278e9`](https://github.com/kurrier-org/kurrier/commit/0c278e9b0fa6be8e9035434551d2e456f1fff37f) Thanks [@krokhale](https://github.com/krokhale)! - Added web url

## 0.0.66

### Patch Changes

- [`ec41f1f`](https://github.com/kurrier-org/kurrier/commit/ec41f1fa61e9bd7365e7ffb4e41410573a076f6d) Thanks [@krokhale](https://github.com/krokhale)! - Build error fix

## 0.0.65

### Patch Changes

- [`1707614`](https://github.com/kurrier-org/kurrier/commit/17076141680b98f7ed4710ecd8720e6d3118e4d2) Thanks [@krokhale](https://github.com/krokhale)! - rewrite kong requests via the web url

## 0.0.64

### Patch Changes

- [#192](https://github.com/kurrier-org/kurrier/pull/192) [`c87c951`](https://github.com/kurrier-org/kurrier/commit/c87c9510e60d4820dcc1b520b485917ab9502022) Thanks [@krokhale](https://github.com/krokhale)! - mobile view polish

## 0.0.63

### Patch Changes

- [#190](https://github.com/kurrier-org/kurrier/pull/190) [`49ae420`](https://github.com/kurrier-org/kurrier/commit/49ae420b7d432a1a72460ffff447084dce39858f) Thanks [@krokhale](https://github.com/krokhale)! - Added support for unread counts

## 0.0.62

### Patch Changes

- [`80a8280`](https://github.com/kurrier-org/kurrier/commit/80a8280817e96be3ba9ecc87b169a9b625acf197) Thanks [@krokhale](https://github.com/krokhale)! - build fixes

## 0.0.61

### Patch Changes

- [#186](https://github.com/kurrier-org/kurrier/pull/186) [`97a89a4`](https://github.com/kurrier-org/kurrier/commit/97a89a43f90c799b5005b432e80096ea976c3c61) Thanks [@krokhale](https://github.com/krokhale)! - added support for unified mailbox view

## 0.0.60

### Patch Changes

- [#182](https://github.com/kurrier-org/kurrier/pull/182) [`6bf133b`](https://github.com/kurrier-org/kurrier/commit/6bf133baf79399bba7d33577856e782c29594d75) Thanks [@krokhale](https://github.com/krokhale)! - Added support for color themes

## 0.0.59

### Patch Changes

- [#179](https://github.com/kurrier-org/kurrier/pull/179) [`4240e36`](https://github.com/kurrier-org/kurrier/commit/4240e3630746b85fc6d1c178e0ca5bbd35165b63) Thanks [@krokhale](https://github.com/krokhale)! - Updated readme and images

## 0.0.58

### Patch Changes

- [#177](https://github.com/kurrier-org/kurrier/pull/177) [`ebd70a5`](https://github.com/kurrier-org/kurrier/commit/ebd70a52fa1a50519463b3dab6049001fad4194c) Thanks [@krokhale](https://github.com/krokhale)! - Updating image versions

## 0.0.57

### Patch Changes

- [`3ded473`](https://github.com/kurrier-org/kurrier/commit/3ded473095d5ad2dc967b26677a10738f3590632) Thanks [@krokhale](https://github.com/krokhale)! - updated docs

## 0.0.56

### Patch Changes

- [`64f6f21`](https://github.com/kurrier-org/kurrier/commit/64f6f212eb407b485a1a0e13ea0f0cb4fd589c07) Thanks [@krokhale](https://github.com/krokhale)! - Added licencse and notice

## 0.0.55

### Patch Changes

- [#173](https://github.com/kurrier-org/kurrier/pull/173) [`86b6e70`](https://github.com/kurrier-org/kurrier/commit/86b6e70182dfbe7b95f00e491fb80e6a505f75ed) Thanks [@krokhale](https://github.com/krokhale)! - fix for worker url

## 0.0.54

### Patch Changes

- [#171](https://github.com/kurrier-org/kurrier/pull/171) [`23ea7f8`](https://github.com/kurrier-org/kurrier/commit/23ea7f87af420914a3abba2314b527926bd166be) Thanks [@krokhale](https://github.com/krokhale)! - Added worker url support and removed redundant env vars

## 0.0.53

### Patch Changes

- [#168](https://github.com/kurrier-org/kurrier/pull/168) [`867c965`](https://github.com/kurrier-org/kurrier/commit/867c9653b8e7ae4cdb9ee452a35af316282f76d0) Thanks [@krokhale](https://github.com/krokhale)! - Added NITRO_URL and fixed an issue related to webhooks

## 0.0.52

### Patch Changes

- [#166](https://github.com/kurrier-org/kurrier/pull/166) [`70f4728`](https://github.com/kurrier-org/kurrier/commit/70f472827e87747978594b3a841235cb9490ba2f) Thanks [@krokhale](https://github.com/krokhale)! - Updated tunnels logic and docs

## 0.0.51

### Patch Changes

- [#164](https://github.com/kurrier-org/kurrier/pull/164) [`276ee8a`](https://github.com/kurrier-org/kurrier/commit/276ee8a7dbb005894ff4e8cc9700eb58ae527a1e) Thanks [@krokhale](https://github.com/krokhale)! - Added support for localtunnel and updated docs

## 0.0.50

### Patch Changes

- [#156](https://github.com/kurrier-org/kurrier/pull/156) [`44251c1`](https://github.com/kurrier-org/kurrier/commit/44251c14542386fb46130c6acb76e51e74670054) Thanks [@krokhale](https://github.com/krokhale)! - Updated docs, cleanup for the env vars and docker compose profiles

## 0.0.49

### Patch Changes

- [#154](https://github.com/kurrier-org/kurrier/pull/154) [`6de5929`](https://github.com/kurrier-org/kurrier/commit/6de5929e1f9dd43d6fe962a7d484a7eadf048892) Thanks [@krokhale](https://github.com/krokhale)! - build fixes for the worker

## 0.0.48

### Patch Changes

- [#152](https://github.com/kurrier-org/kurrier/pull/152) [`e3c9fe6`](https://github.com/kurrier-org/kurrier/commit/e3c9fe6ebfac51e6b044a4d121b6b505161373f2) Thanks [@krokhale](https://github.com/krokhale)! - Updated consistent API_PUBLIC_URL and API_URl keys across the platform

## 0.0.47

### Patch Changes

- [#149](https://github.com/kurrier-org/kurrier/pull/149) [`3e4fc04`](https://github.com/kurrier-org/kurrier/commit/3e4fc04ae1aacb37065b9919a1a568c03536660f) Thanks [@krokhale](https://github.com/krokhale)! - Added build, develop and production env profiles

## 0.0.46

### Patch Changes

- [#147](https://github.com/kurrier-org/kurrier/pull/147) [`ecc4e9d`](https://github.com/kurrier-org/kurrier/commit/ecc4e9ddfa2c885155530f0fa0266511a56a5b0f) Thanks [@krokhale](https://github.com/krokhale)! - Mobile view and light and dark mode support

## 0.0.45

### Patch Changes

- [#145](https://github.com/kurrier-org/kurrier/pull/145) [`f9760ed`](https://github.com/kurrier-org/kurrier/commit/f9760edfbf584ab71dc240ba67461e419685fd22) Thanks [@krokhale](https://github.com/krokhale)! - Documentation updates for providers.

## 0.0.44

### Patch Changes

- [#143](https://github.com/kurrier-org/kurrier/pull/143) [`a56f54a`](https://github.com/kurrier-org/kurrier/commit/a56f54a7509954b294341ca5946b3dcde06f6e93) Thanks [@krokhale](https://github.com/krokhale)! - Added Minimal dashboard stats v1

## 0.0.43

### Patch Changes

- [#141](https://github.com/kurrier-org/kurrier/pull/141) [`28c6be8`](https://github.com/kurrier-org/kurrier/commit/28c6be8a5e3e418ce93b314571521ef6bcff01b1) Thanks [@krokhale](https://github.com/krokhale)! - Added current user and cleaned up auth pages

## 0.0.42

### Patch Changes

- [#139](https://github.com/kurrier-org/kurrier/pull/139) [`65b4445`](https://github.com/kurrier-org/kurrier/commit/65b4445ebfe661c7242a4a18ef775ecce42eb1fd) Thanks [@krokhale](https://github.com/krokhale)! - Updated dashboard sidebar layout

## 0.0.41

### Patch Changes

- [#131](https://github.com/kurrier-org/kurrier/pull/131) [`236a308`](https://github.com/kurrier-org/kurrier/commit/236a308106bcc567946044f9958446af7d7be056) Thanks [@krokhale](https://github.com/krokhale)! - Fixes, cleanups and updates for the mail identities page

## 0.0.40

### Patch Changes

- [#129](https://github.com/kurrier-org/kurrier/pull/129) [`fe0f9b3`](https://github.com/kurrier-org/kurrier/commit/fe0f9b396f37578e08b03ab5a07780a6fc16b2b9) Thanks [@krokhale](https://github.com/krokhale)! - UI/UX polish for the webmail editor

## 0.0.39

### Patch Changes

- [#124](https://github.com/kurrier-org/kurrier/pull/124) [`4266b48`](https://github.com/kurrier-org/kurrier/commit/4266b48470268c76fc3b23f8ad380c74f97f7f02) Thanks [@krokhale](https://github.com/krokhale)! - Support for webmail operations for non-IMAP accounts

## 0.0.38

### Patch Changes

- [#122](https://github.com/kurrier-org/kurrier/pull/122) [`05c3de1`](https://github.com/kurrier-org/kurrier/commit/05c3de1aa069de36bbec763ca0997bb98e3ea0cb) Thanks [@krokhale](https://github.com/krokhale)! - Minor build fix.

## 0.0.37

### Patch Changes

- [#120](https://github.com/kurrier-org/kurrier/pull/120) [`5a4e705`](https://github.com/kurrier-org/kurrier/commit/5a4e7053f98c2a52d38c7e23fc8e167c05fc2366) Thanks [@krokhale](https://github.com/krokhale)! - fixed the build

## 0.0.36

### Patch Changes

- [#117](https://github.com/kurrier-org/kurrier/pull/117) [`4b75c25`](https://github.com/kurrier-org/kurrier/commit/4b75c2590dd8dbb6815a2a6470142a70f56783e5) Thanks [@krokhale](https://github.com/krokhale)! - Added docs and updated the deployment guide and dockerfile versions.

- [#117](https://github.com/kurrier-org/kurrier/pull/117) [`4b75c25`](https://github.com/kurrier-org/kurrier/commit/4b75c2590dd8dbb6815a2a6470142a70f56783e5) Thanks [@krokhale](https://github.com/krokhale)! - Cleanup and formatting

## 0.0.35

### Patch Changes

- [#115](https://github.com/kurrier-org/kurrier/pull/115) [`3d6ff76`](https://github.com/kurrier-org/kurrier/commit/3d6ff76c71b65a9276eecee5813ada8c5e5d20b6) Thanks [@krokhale](https://github.com/krokhale)! - Added support for emptying trash and individuals threads.

## 0.0.34

### Patch Changes

- [#107](https://github.com/kurrier-org/kurrier/pull/107) [`9880651`](https://github.com/kurrier-org/kurrier/commit/9880651b4beae1b7046fafb14aafc762c2c6e6e4) Thanks [@krokhale](https://github.com/krokhale)! - Adding UI/UX change for the header for the webmail. Support for more SMTP operations.

- [#107](https://github.com/kurrier-org/kurrier/pull/107) [`9880651`](https://github.com/kurrier-org/kurrier/commit/9880651b4beae1b7046fafb14aafc762c2c6e6e4) Thanks [@krokhale](https://github.com/krokhale)! - Added support for search ingest queue for messages

## 0.0.33

### Patch Changes

- [#102](https://github.com/kurrier-org/kurrier/pull/102) [`53ffcee`](https://github.com/kurrier-org/kurrier/commit/53ffceeb6f442cb0b9e4ffb2f8252777f861dd0e) Thanks [@krokhale](https://github.com/krokhale)! - Added support for starred messages in search

- [#102](https://github.com/kurrier-org/kurrier/pull/102) [`53ffcee`](https://github.com/kurrier-org/kurrier/commit/53ffceeb6f442cb0b9e4ffb2f8252777f861dd0e) Thanks [@krokhale](https://github.com/krokhale)! - Updated UI for the starred search support

## 0.0.32

### Patch Changes

- [#100](https://github.com/kurrier-org/kurrier/pull/100) [`9b24b1b`](https://github.com/kurrier-org/kurrier/commit/9b24b1bfa53a89234bd3c21fadcfecea785f81b6) Thanks [@krokhale](https://github.com/krokhale)! - updated date labels on webmail

- [#100](https://github.com/kurrier-org/kurrier/pull/100) [`9b24b1b`](https://github.com/kurrier-org/kurrier/commit/9b24b1bfa53a89234bd3c21fadcfecea785f81b6) Thanks [@krokhale](https://github.com/krokhale)! - Adding repo package update

## 0.0.31

### Patch Changes

- [#91](https://github.com/kurrier-org/kurrier/pull/91) [`5083a99`](https://github.com/kurrier-org/kurrier/commit/5083a9903a7bf8326c796bf05f77e7c2b7113aca) Thanks [@krokhale](https://github.com/krokhale)! - Polish and refactoring for the thread viewer page.

## 0.0.30

### Patch Changes

- [#87](https://github.com/kurrier-org/kurrier/pull/87) [`e388408`](https://github.com/kurrier-org/kurrier/commit/e38840867f8ae5f9bbe9ef09b04cf2cba3eb6c7f) Thanks [@krokhale](https://github.com/krokhale)! - Faster search with threadlists support.

## 0.0.29

### Patch Changes

- [#84](https://github.com/kurrier-org/kurrier/pull/84) [`e8578f1`](https://github.com/kurrier-org/kurrier/commit/e8578f1ff021627a2e58f05e229b4dce418c4d69) Thanks [@krokhale](https://github.com/krokhale)! - common trigger for mailbox ingestion and sending for messages

## 0.0.28

### Patch Changes

- [#81](https://github.com/kurrier-org/kurrier/pull/81) [`e205e05`](https://github.com/kurrier-org/kurrier/commit/e205e05ac227027914532646ef5e834fdb619371) Thanks [@krokhale](https://github.com/krokhale)! - faster loading schema for webmail

## 0.0.27

### Patch Changes

- [#79](https://github.com/kurrier-org/kurrier/pull/79) [`82fdca3`](https://github.com/kurrier-org/kurrier/commit/82fdca3991c55e11b280c8e95742e4998ddfd6d4) Thanks [@krokhale](https://github.com/krokhale)! - ref change

## 0.0.26

### Patch Changes

- [#77](https://github.com/kurrier-org/kurrier/pull/77) [`e93cb8e`](https://github.com/kurrier-org/kurrier/commit/e93cb8e568984316a2a0f2466e1f4758b0831ed8) Thanks [@krokhale](https://github.com/krokhale)! - ref change

## 0.0.25

### Patch Changes

- [#75](https://github.com/kurrier-org/kurrier/pull/75) [`40e4a19`](https://github.com/kurrier-org/kurrier/commit/40e4a194c29b269d3c83e60957328afd840ec09a) Thanks [@krokhale](https://github.com/krokhale)! - ref name

## 0.0.24

### Patch Changes

- [#73](https://github.com/kurrier-org/kurrier/pull/73) [`f1a333d`](https://github.com/kurrier-org/kurrier/commit/f1a333d5297c58eed7fb0cc825b306733989ad21) Thanks [@krokhale](https://github.com/krokhale)! - ref change

## 0.0.23

### Patch Changes

- [#71](https://github.com/kurrier-org/kurrier/pull/71) [`17feae0`](https://github.com/kurrier-org/kurrier/commit/17feae0cdd2047c7aa911d960e2878d5acde5e78) Thanks [@krokhale](https://github.com/krokhale)! - ref change

## 0.0.22

### Patch Changes

- [#69](https://github.com/kurrier-org/kurrier/pull/69) [`702e6ee`](https://github.com/kurrier-org/kurrier/commit/702e6ee5633a4037512953535c540af58f9e47b8) Thanks [@krokhale](https://github.com/krokhale)! - change ref

## 0.0.21

### Patch Changes

- [#67](https://github.com/kurrier-org/kurrier/pull/67) [`a9e8523`](https://github.com/kurrier-org/kurrier/commit/a9e852371015ecf6b7d1c65c8a8ed83a7a7a8382) Thanks [@krokhale](https://github.com/krokhale)! - ref change

## 0.0.20

### Patch Changes

- [#65](https://github.com/kurrier-org/kurrier/pull/65) [`617e176`](https://github.com/kurrier-org/kurrier/commit/617e17629e8f1a01e8d10b0e9cc5c5dea77c4d1b) Thanks [@krokhale](https://github.com/krokhale)! - ref name change

## 0.0.19

### Patch Changes

- [#63](https://github.com/kurrier-org/kurrier/pull/63) [`8ad5053`](https://github.com/kurrier-org/kurrier/commit/8ad505365a3db1ae5651bd312a29d7b7f0d88a0f) Thanks [@krokhale](https://github.com/krokhale)! - ref name

## 0.0.18

### Patch Changes

- [#61](https://github.com/kurrier-org/kurrier/pull/61) [`7e753f5`](https://github.com/kurrier-org/kurrier/commit/7e753f515e22b697dc705a8229bd1408458f3060) Thanks [@krokhale](https://github.com/krokhale)! - release name

## 0.0.17

### Patch Changes

- [#59](https://github.com/kurrier-org/kurrier/pull/59) [`f47ac90`](https://github.com/kurrier-org/kurrier/commit/f47ac909b2f1ba35fadb07e00e13351779084d01) Thanks [@krokhale](https://github.com/krokhale)! - Github release test

- [#59](https://github.com/kurrier-org/kurrier/pull/59) [`f47ac90`](https://github.com/kurrier-org/kurrier/commit/f47ac909b2f1ba35fadb07e00e13351779084d01) Thanks [@krokhale](https://github.com/krokhale)! - added version number to release

- [#59](https://github.com/kurrier-org/kurrier/pull/59) [`f47ac90`](https://github.com/kurrier-org/kurrier/commit/f47ac909b2f1ba35fadb07e00e13351779084d01) Thanks [@krokhale](https://github.com/krokhale)! - added a release step

## 0.0.16

### Patch Changes

- [#57](https://github.com/kurrier-org/kurrier/pull/57) [`64ab9c9`](https://github.com/kurrier-org/kurrier/commit/64ab9c912b8a6eddb680bd13a6d399116d0891f9) Thanks [@krokhale](https://github.com/krokhale)! - Github release test

- [#57](https://github.com/kurrier-org/kurrier/pull/57) [`64ab9c9`](https://github.com/kurrier-org/kurrier/commit/64ab9c912b8a6eddb680bd13a6d399116d0891f9) Thanks [@krokhale](https://github.com/krokhale)! - added a release step

## 0.0.15

### Patch Changes

- [#55](https://github.com/kurrier-org/kurrier/pull/55) [`b072e04`](https://github.com/kurrier-org/kurrier/commit/b072e0401a9f7780974938ae87f85e7b1a800a6e) Thanks [@krokhale](https://github.com/krokhale)! - Github release test

## 0.0.14

### Patch Changes

- [#53](https://github.com/kurrier-org/kurrier/pull/53) [`a148494`](https://github.com/kurrier-org/kurrier/commit/a1484942b7ff34f264239b0e88069ddbf31975a6) Thanks [@krokhale](https://github.com/krokhale)! - Web build

- [#53](https://github.com/kurrier-org/kurrier/pull/53) [`a148494`](https://github.com/kurrier-org/kurrier/commit/a1484942b7ff34f264239b0e88069ddbf31975a6) Thanks [@krokhale](https://github.com/krokhale)! - Fixed web build

- [#53](https://github.com/kurrier-org/kurrier/pull/53) [`a148494`](https://github.com/kurrier-org/kurrier/commit/a1484942b7ff34f264239b0e88069ddbf31975a6) Thanks [@krokhale](https://github.com/krokhale)! - Testing 22

## 0.0.13

### Patch Changes

- [#51](https://github.com/kurrier-org/kurrier/pull/51) [`9f36271`](https://github.com/kurrier-org/kurrier/commit/9f3627175faa8628817c33027af11f434365fe39) Thanks [@krokhale](https://github.com/krokhale)! - Fixed web build

- [#51](https://github.com/kurrier-org/kurrier/pull/51) [`9f36271`](https://github.com/kurrier-org/kurrier/commit/9f3627175faa8628817c33027af11f434365fe39) Thanks [@krokhale](https://github.com/krokhale)! - Testing 22

## 0.0.12

### Patch Changes

- [#49](https://github.com/kurrier-org/kurrier/pull/49) [`2e38583`](https://github.com/kurrier-org/kurrier/commit/2e38583c98d6ddb8433022e388ad12eaac35f954) Thanks [@krokhale](https://github.com/krokhale)! - Testing 22

## 0.0.11

### Patch Changes

- [#47](https://github.com/kurrier-org/kurrier/pull/47) [`7bec7ed`](https://github.com/kurrier-org/kurrier/commit/7bec7ed722c5e229c46110c4c0e4c7af9748ae45) Thanks [@krokhale](https://github.com/krokhale)! - Testing 10

## 0.0.10

### Patch Changes

- [#45](https://github.com/kurrier-org/kurrier/pull/45) [`13bfcca`](https://github.com/kurrier-org/kurrier/commit/13bfccaaa570f4439c5c53fe4dd2b6444bd5b56f) Thanks [@krokhale](https://github.com/krokhale)! - Testing

## 0.0.9

### Patch Changes

- [#43](https://github.com/kurrier-org/kurrier/pull/43) [`d37c3fc`](https://github.com/kurrier-org/kurrier/commit/d37c3fc3770fbfff9aeb6dc946614fb9467f54cf) Thanks [@krokhale](https://github.com/krokhale)! - Testing changeset

## 0.0.8

### Patch Changes

- [#41](https://github.com/kurrier-org/kurrier/pull/41) [`13fd168`](https://github.com/kurrier-org/kurrier/commit/13fd16850e69a244d95fba8cd73c56a8c52e8130) Thanks [@krokhale](https://github.com/krokhale)! - Changeset test

## 0.0.7

### Patch Changes

- [#39](https://github.com/kurrier-org/kurrier/pull/39) [`d39003e`](https://github.com/kurrier-org/kurrier/commit/d39003e021afd25885d1b8f8b1b7edd8174fee0a) Thanks [@krokhale](https://github.com/krokhale)! - Testing changeset 6

## 0.0.6

### Patch Changes

- [#37](https://github.com/kurrier-org/kurrier/pull/37) [`8f53512`](https://github.com/kurrier-org/kurrier/commit/8f5351248272d36bda38d228e0de9f4bd74ead29) Thanks [@krokhale](https://github.com/krokhale)! - Testing changeset 5

## 0.0.5

### Patch Changes

- [#35](https://github.com/kurrier-org/kurrier/pull/35) [`1691d95`](https://github.com/kurrier-org/kurrier/commit/1691d95c991a6784efd73a1e177efc465f5bc897) Thanks [@krokhale](https://github.com/krokhale)! - Testing changeset repo version

## 0.0.4

### Patch Changes

- [#33](https://github.com/kurrier-org/kurrier/pull/33) [`02ec9d7`](https://github.com/kurrier-org/kurrier/commit/02ec9d777febfe52f2500c1b41b5d7d10a46fb80) Thanks [@krokhale](https://github.com/krokhale)! - Testing changeset
