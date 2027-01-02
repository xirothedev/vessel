# V1 cloud subscription, tenancy, billing, credits, and MCP modes

Vessel v1 ships a hosted cloud subscription for users who cannot self-host. It
is a **shared hosted service** with a shared public package/documentation index
plus per-tenant private data, and it uses the **minimal shared hosted tenancy**
in v1. This supersedes the earlier dedicated or single-tenant hosted-instance
idea. The self-host path remains governed by
[ADR-0001](0001-license-commercial-terms.md); v1 cloud access is controlled by
plan and credit entitlements rather than self-host license keys.

## Hosted topology and onboarding

- One shared hosted service and one shared Postgres database hold the shared
  public tables and tenant-scoped private rows; Postgres is required for hosted
  cloud, while self-host/local defaults to a custom SQLite backend built from
  bsqlite ([ADR-0004](0004-storage-backend-strategy.md)). Private rows carry a
  tenant/organization identifier, and every private query, index, job, cache
  entry, and credential lookup enforces tenant authorization.
- Private data includes private packages, internal documentation, private
  OpenAPI specs, private sources, aliases, job history, and credential metadata.
  Raw secrets are not stored in tenant private rows.
- Onboarding is a public waitlist/application form at `/apply` followed by
  operator approval, a manual order/invoice, and manual provisioning.
  Provisioning issues tenant-scoped credentials, API tokens, and MCP connection
  credentials; hosted sign-in is at `/sign-in` and account/trial state is at
  `/account` per [ADR-0009](0009-web-surfaces-design-system-tools-seo.md).
  Remote MCP clients authenticate with OAuth 2.1 access tokens from Vessel's
  built-in MCP authorization server or with API-key bearer MCP credentials, as
  fixed in [ADR-0003](0003-mcp-contract.md).
- Self-service signup, customer SSO/OAuth tenant identity, custom domains, and
  team invites are not in v1. Vessel's built-in MCP OAuth authorization server
  is in v1 for authorizing remote MCP clients to existing provisioned tenant
  sessions; it is not customer SSO/OIDC login or tenant identity federation.

## Data protection, backups, and service expectations

- Backups are daily encrypted off-host backups with 30-day retention. The
  targets are RPO <= 24 hours and RTO <= 1 business day.
- The restore runbook is documented and a restore test is run quarterly.
- After termination, a tenant has a 30-day export/deletion window; export and
  deletion complete within 30 days. Service-wide backups may retain encrypted
  copies until their normal 30-day expiry.
- v1 service is best-effort with no contractual SLA or service credits. The
  internal target is 99% monthly availability, in a single region, with 48-hour
  maintenance notice and next-business-day email support. The 1 vCPU / 512 MB
  gate applies to self-host/local SQLite mode; hosted Postgres has a separate
  resource budget set in [ADR-0008](0008-deployment-topology-operator-workflows.md).
- The anonymous, opt-out telemetry policy from ADR-0001 applies. Operator access
  uses named accounts with audited break-glass access; customer content is
  viewed only after approval or under a documented incident runbook.

## Invoicing, payment, and plan billing

- SolidInvoice is self-hosted under its MIT license as the automated invoice
  service. The Vessel control plane creates and sends monthly and annual
  invoices through its REST API. SolidInvoice remains the invoice/PDF/email
  service, while Vessel is the source of truth for subscriptions, credits, and
  entitlements.
- The v1 payment provider is **PayPal Business for a Vietnamese legal entity**,
  using SolidInvoice's built-in PayPal gateway (PayPal Express/Pro). Customers
  pay by card or PayPal through a hosted payment link attached to each invoice.
  Payment webhooks verify provider authenticity/signatures and are idempotent
  under replay before marking invoices paid; invalid or duplicate events do not
  change invoice state. An operator confirms activation/renewal. No card is
  stored and no auto-recurring charge is made in v1.
- Stripe is not used in v1 because Stripe's official global availability list
  does not include Vietnam and Stripe Managed Payments does not support
  Vietnamese sellers. Paddle (merchant of record) supports Vietnam but would
  require a custom SolidInvoice integration; VNPay would likewise require a
  custom gateway. Those are not v1 choices.
- Monthly plans reset their credit quota each month with no rollover. Annual
  plans are billed upfront at 10x the monthly price (two months free, about
  16.7% off); credits are still granted monthly and reset monthly, with no
  annual pool or rollover. Exact prices, taxes, and publication details remain
  TBD.
- Prepaid top-up packs can be purchased through an invoice/payment link and are
  credited after payment. Plan credits are consumed before top-up credits.
  Top-up credits expire 12 months after purchase. There is no auto top-up; when
  all credits are exhausted, credit-consuming tools are blocked while
  non-metered account operations continue. The per-credit top-up price is
  higher than the bundled subscription rate; exact prices are TBD.
- The 30-day trial requires manual approval and no card. It grants starter
  credits and full paid features, including private data, private sources, MCP
  direct mode, and code mode. At the end of the trial the account either
  converts to a paid plan or downgrades to the free tier; `/account` shows
  trial status, entitlements, conversion/downgrade state, and next steps. Abuse
  controls use email, organization, and audit checks.
- The free tier is read-only against the shared public catalog: it receives a
  limited monthly credit grant for public-catalog queries and cannot create
  private data or private sources. It is waitlisted/approved, has no SLA, and
  does not include SSO, custom domains, or teamspaces. Exact credit grants and
  caps are TBD after benchmarking.

## Usage credits and ledger

- Usage is recorded per tenant in a ledger that captures the MCP mode, the
  tool/method called, countable units, the credit constant applied, success or
  failure, and timestamps. API and MCP responses expose credits consumed and
  remaining. Failed calls do not consume credits.
- Credit costs are fixed constants set **after benchmarking** resource use
  (CPU, memory, I/O, and latency), not live per-request CPU/RAM pricing.
  Constants are versioned in code/config. Any change to a constant requires a
  CHANGELOG entry with its effective date and a constants-version bump.
- Variable-size operations use fixed per-unit constants: crawl per page,
  embedding per chunk, storage per MB-month, and
  query/resolve/composition/upgrade-guide methods per call. Vessel v1 has no
  codemod-execution or per-file apply unit per
  [ADR-0007](0007-package-composition-upgrade-plan.md). Exact constant values
  and rounding rules are set with the benchmarked constants.
- In v1 credits are only consumed through the usage ledger; plan grants, trial
  starter credits, and top-up packs are recorded against the same ledger so
  entitlements stay reconstructable.

## MCP modes and credit behavior

Vessel exposes two MCP modes. The mode is selected **per MCP credential or
connection** in the client configuration, not locked for the whole tenant. A
tenant can create API-key MCP credentials or consent to an OAuth grant for
either mode and switch when changing MCP clients; the ledger records the mode
used. Remote Streamable HTTP accepts OAuth 2.1 access tokens or API-key bearer
credentials; local stdio uses an API-key credential from the environment/OS
credential store. Both methods resolve to the same server-side credential,
scope, and tool-exposure policy ([ADR-0003](0003-mcp-contract.md)).

1. **Code mode (Cloudflare-style code mode):** the MCP surface exposes
   `docs`, `search`, and `execute`. `docs` and `search` discover methods,
   schemas, and documentation without running sandbox code or invoking
   billable API operations; they are credit-free and rate-limited. `execute`
   runs JavaScript in a sandbox with hard CPU, memory, and time limits. Its
   credit charge is a fixed benchmarked base execution constant plus the credit
   constant for every Vessel method invoked inside the sandbox, with a
   per-method breakdown in the response. Sandbox execution errors do not
   charge credits.
2. **Direct mode:** the surface exposes individual read-only tools,
   including Context7-compatible `resolve-library-id` and `query-docs` plus
   Vessel-native documentation search, composition, upgrade guidance, and a
   read-only deterministic plan preview.
   Ingestion is handled through the API, CLI, web, and admin surfaces, not
   MCP v1. Each billable call uses the same per-method constants as inside
   `execute`, with no sandbox base fee. Discovery-only operations such as
   `resolve-library-id`, docs/help, and method listing are credit-free and
   rate-limited. Failed calls do not charge credits.

The MCP tool/transport contract, schemas, Context7 compatibility matrix,
sandbox isolation, and limits are recorded in
[ADR-0003](0003-mcp-contract.md) from
[#10 Decide the MCP/code-mode contract and Context7 compatibility](https://github.com/xirothedev/vessel/issues/10);
this ADR records the two-mode requirement and the billing model.

## V1 and v1.1 boundary

- **v1 includes:** shared hosted public index and per-tenant private rows,
  tenant-scoped auth/tokens, minimal tenant isolation, usage ledger, credit
  plans/top-ups/free tier/trial, SolidInvoice invoice automation, PayPal hosted
  payment links with signature-verified idempotent webhooks, manual
  onboarding/provisioning, backup/restore and break-glass operations, the MCP
  direct/code modes above, and MCP authentication through the built-in OAuth
  2.1 authorization server plus API-key bearer credentials.
- **v1.1 retains:** advanced hosted SaaS and tenant lifecycle automation
  ([#18](https://github.com/xirothedev/vessel/issues/18)), auto-recurring
  saved-card billing, customer portal, dunning/refund/chargeback/tax
  automation, self-service pricing and checkout, self-host commercial
  license-key issuance/validation/tiers, advanced billing admin
  ([#19](https://github.com/xirothedev/vessel/issues/19)), customer SSO/OAuth
  tenant identity and social login ([#20](https://github.com/xirothedev/vessel/issues/20)),
  teamspaces and permissions ([#21](https://github.com/xirothedev/vessel/issues/21)),
  analytics dashboards ([#22](https://github.com/xirothedev/vessel/issues/22)),
  and IDE plugins ([#23](https://github.com/xirothedev/vessel/issues/23)).
  Self-service signup and custom domains also remain v1.1. Context7-parity
  features planned for v1.1 (Members/teamspaces, Policies, Rules, Skills over
  MCP, Library Owners, Add Library public flow, public Tasklist, additional
  connectors, feedback) are recorded in [ADR-0009](0009-web-surfaces-design-system-tools-seo.md)
  and do not change v1 scope.

## Alternatives not chosen

- Dedicated single-tenant hosted instances were replaced by the shared public
  index plus tenant-scoped private rows to fit the resource and operational
  envelope.
- A SQLite-only hosted cloud was replaced by Postgres for high concurrency and
  very large data volumes; SQLite remains the default self-host/local backend
  through a customized bsqlite adapter, with Postgres optional for self-host
  deployments (ADR-0004).
- Stripe was rejected for a Vietnam-registered entity because Stripe is not
  available there; Paddle and VNPay were rejected for v1 because they lack the
  built-in SolidInvoice integration and add custom gateway scope.
- Auto-recurring saved-card subscriptions and an annual credit pool were
  rejected for v1 in favor of per-invoice hosted payment links and monthly
  resets with an annual billing discount.
- Live per-request resource pricing was replaced by benchmarked fixed constants
  so agents can predict credit use and operators can version pricing changes.
