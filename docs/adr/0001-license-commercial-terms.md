# License, commercial terms, and telemetry for Vessel v1

Vessel v1 uses Business Source License 1.1 with a narrow Additional Use Grant
allowing free production use for individual personal noncommercial projects and
for contributing to Vessel. All organizational production use of the
self-hosted software—including nonprofits, schools, government bodies, sole
proprietors, and paid client work—requires a paid 12-month per-organization
commercial license covering internal production use and self-hosting. Vessel's
own hosted cloud service is governed by the v1 cloud subscription terms in
ADR-0002 rather than a separate self-host commercial license. Hosted or resale
use by a licensee, resale, or a third-party managed/hosted service requires a
separate agreement. Contributions require an individual or corporate CLA with
relicensing and patent rights, and each version converts to GPL-2.0-or-later on
the fourth anniversary of its first publicly available distribution.

This was chosen over PolyForm Noncommercial (free nonprofits/education/government,
no eventual open-source conversion), FSL/FCL (internal company use is free, and
they do not charge all organizations), and AGPL-3.0 (compliant companies can
self-host for free). Telemetry is default-on, anonymous, and opt-out, and
excludes documentation content, queries, URLs, file paths, secrets, and
personal information. V1 cloud subscription billing and tenancy are recorded in
[ADR-0002](0002-v1-cloud-subscription.md); automated self-host license-key
issuance, audit tooling, auto-recurring saved-card charging, and provider-side
subscription automation remain deferred to v1.1.
