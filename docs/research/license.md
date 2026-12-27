# Research note: license options for free personal use and paid company use

- Ticket: [xirothedev/vessel#6](https://github.com/xirothedev/vessel/issues/6)
- Date: 2026-12-26
- Status: research input for a human decision; not legal advice
- Branch: `research/license`

## Question

Which license model fits Vessel's requirement: free for personal use, paid yearly for companies,
businesses, or organizations?

Vessel is currently `private: true` with `"license": "UNLICENSED"` (`package.json`). This note
compares source-available and dual-license options, with attention to enforceability, commercial
entity definitions, open-source compatibility, contributor terms, and self-hosted risk.

## Short answer

There is no standard license that does "free personal use, paid yearly for every company,
business, or organization" out of the box. Every option is a **dual-license arrangement**: a public
source-available (or copyleft) grant plus a separate paid commercial license. The real choice is
which public grant to pair with the commercial contract.

Closest fits:

1. **PolyForm Noncommercial 1.0.0 + commercial license** — best plain-language match if Vessel
   wants a simple noncommercial public grant, allows self-hosted modification/redistribution, and
   does not need an eventual open-source conversion. Caveat: PolyForm Noncommercial itself gives
   free use to nonprofits, educational institutions, government, and similar organizations
   regardless of funding.
2. **Business Source License 1.1 + Additional Use Grant + commercial license** — best fit if Vessel
   wants a company-pay model **and** a credible delayed open-source guarantee. Caveat: not open
   source, the Additional Use Grant is custom language, "production use" needs defining, and BSL is
   GPL-incompatible before the Change Date.
3. **FSL/FCL (Fair Source) + commercial license/paid features** — good source-available community
   fit, but **not** a general "companies pay" license: internal company use is expressly permitted;
   only competing commercial products/services require a license. FCL adds license-key gating for
   paid self-hosted features and converts to Apache 2.0 or MIT after two years.
4. **AGPL-3.0 + commercial license** — best open-source compatibility, but companies may self-host
   and use AGPL code for free if they comply. You can charge for proprietary/enterprise use, support,
   or hosted service, not merely for being a company.
5. **PolyForm Strict** — reject: it permits noncommercial use only, without any right to modify or
   distribute, which breaks self-hosted customization and community contribution.

## Comparison at a glance

| Option                        | Free personal use?                                      | Companies/orgs must pay?                                                                                  | Eventual OSS?                                                        | Modify/distribute?                               | Self-hosted risk                                                              |
| ----------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| PolyForm Noncommercial 1.0.0  | Yes, defined personal uses; noncommercial purposes      | Yes for commercial use, **except** nonprofits/edu/gov/public research etc. are free regardless of funding | No                                                                   | Yes, under NC terms                              | Moderate: company-use boundary and free-org carve-outs; no conversion promise |
| PolyForm Strict 1.0.0         | Yes, same NC categories                                 | Same NC scope, but no modification/distribution                                                           | No                                                                   | **No** modification or distribution              | High: unusable for customization/forking/community                            |
| PolyForm Small Business 1.0.0 | Not personal-only; free for qualifying small businesses | Paid above <100 people and <$1M (2019 CPI-adjusted) revenue                                               | No                                                                   | Yes                                              | Not a match for "all companies pay"                                           |
| BUSL-1.1 + AUG + commercial   | Only if AUG grants it; non-production free by default   | Yes if AUG reserves production use to commercial license                                                  | Yes, Change Date or max 4 years; Change License GPLv2+ or compatible | Yes, BSL terms; GPL-incompatible pre-Change Date | Medium-high: AUG complexity, production-use ambiguity, automatic termination  |
| FSL-1.1 (Fair Source)         | Yes                                                     | **No** for internal company use; only competing commercial product/service needs a license                | Yes, 2 years, Apache 2.0 or MIT                                      | Yes                                              | Low for self-hosters, but weak revenue fit for blanket company fee            |
| FCL-1.0 (Fair Source)         | Yes                                                     | Only competing use; paid features can be license-key gated                                                | Yes, 2 years, Apache 2.0 or MIT                                      | Yes, with anti-circumvention limits              | License-key gating risk; newer license; fit only for paid-feature model       |
| AGPL-3.0 + commercial         | Yes                                                     | No if company complies with AGPL; commercial license needed to avoid copyleft for proprietary use         | Yes immediately (AGPL is OSI-approved)                               | Yes, copyleft                                    | Low legal risk; commercial risk that companies self-host for free or ban AGPL |

## Detailed evaluation

### Business Source License 1.1 (BSL/BUSL)

Primary text: <https://mariadb.com/bsl11/>. FAQ: <https://mariadb.com/bsl-faq-adopting/>.

- **Grant and commercial model.** BSL grants copying, modification, derivative works,
  redistribution, and **non-production use**. Production use is allowed only if the licensor adds an
  **Additional Use Grant (AUG)**; otherwise a commercial license is required for production use
  (BUSL text, "Terms"; FAQ). On the **Change Date**, or the **fourth anniversary** of first public
  distribution of a version, whichever comes first, that version becomes available under the
  specified **Change License** (BUSL text, "Terms").
- **Commercial entity definitions.** BSL itself does not define "commercial entity" or "production
  use". The licensor must define scope in the AUG and commercial contract. That is flexible but
  creates per-project language and compliance review burden (the FSL announcement calls out this
  variability: <https://blog.sentry.io/introducing-the-functional-source-license-freedom-without-free-riding/>).
- **Enforceability.** Use outside the license "automatically terminate[s]" rights for the current
  and all other versions; the text says non-compliant users must purchase a commercial license or
  stop using the work (BUSL text, "Terms"). No audit mechanism is built in; the paid contract can add
  audit, reporting, and payment terms. Detecting self-hosted production use remains difficult.
- **Open-source compatibility.** MariaDB states directly that the BSL "is not an Open Source
  license" because it limits production use, although it eventually converts to an OSI-approved
  Change License (FAQ: "Is the BSL an Open Source license?"). Change License must be GPLv2 or later
  or GPLv2+-compatible, with additional licenses permitted by the covenant (BUSL text, "Covenants of
  Licensor"). BSL and GPL are not compatible before the Change Date (FAQ: "Is the BSL compatible with
  GPL (prior to the Change Date)?"). BSL code cannot be used in an open-source project; it can be
  mixed internally with open-source and closed-source code when not released to third parties (FAQ).
- **Contributor terms.** FAQ recommends licensing contributed patches under the "new BSD" license
  or dedicating them to the public domain (FAQ: "I have written a code patch..."). For a commercial
  dual license, Vessel needs a CLA or copyright assignment anyway so it can offer all code under the
  commercial license.
- **Self-hosted users.** Non-production use is free; a company doing production self-hosting needs a
  paid license unless the AUG says otherwise. The version eventually becomes open source (max four
  years per version), which limits long-term lock-in. Risks: unclear "production" line, GPL
  incompatibility, and some organizations ban BSL by policy.
- **Vessel fit.** Closest to "free personal, paid companies" with an eventual open-source promise,
  if Vessel writes an AUG that permits only individual personal/noncommercial production use and
  reserves all organizational production use to the commercial license.

### PolyForm Noncommercial 1.0.0

Official text (tag 1.0.0):
<https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Noncommercial-1.0.0.md>.
License summary table:
<https://github.com/polyformproject/polyform-licenses/blob/1.0.0/README.md>.

- **Grant and commercial model.** Grants copyright and patent licenses for **noncommercial
  purposes**, including defined **Personal Uses** (research, experiment, testing, personal study,
  private entertainment, hobby projects, amateur pursuits, religious observance, **without any
  anticipated commercial application**) and **Noncommercial Organizations** (charitable,
  educational, public research, public safety/health, environmental, government institutions). It
  allows changes and redistribution under the same terms; commercial use requires a separate
  license. There is no open-source conversion.
- **Commercial entity definitions.** Defines **Your company** as any legal entity, sole
  proprietorship, or organization you work for, plus organizations controlling, controlled by, or
  under common control with it; control means ownership of substantially all assets or power to
  direct management/policies. This is a ready-made anti-splitting definition. However,
  "noncommercial purpose" is not exhaustively defined; the specific free categories do not include
  ordinary for-profit internal business use, so a for-profit company using it internally for its
  business should expect to need a commercial license. Clarify this in commercial terms.
- **Enforceability.** Patent defense and first-notice **32-day cure** period; otherwise licenses end
  (PolyForm NC "Violations", "Patent Defense"). No audit clause; enforce through copyright/
  contract law and the commercial contract. No source-available change date means no fallback
  open-source release of the same version.
- **Open-source compatibility.** Not OSI-approved: it discriminates by purpose/field of endeavor
  and restricts commercial use, contrary to OSI OSD criteria 1, 3, and 6
  (<https://opensource.org/osd>). PolyForm licenses are plain-language, standard source-available
  licenses, not open source.
- **Contributor terms.** The license grants changes and distribution but "No Other Rights" says it
  does not allow sublicensing or transferring licenses (PolyForm NC "No Other Rights"). To offer a
  commercial license covering contributor code, Vessel needs a CLA (copyright license with
  sublicensing/relicensing rights or assignment), not just a DCO.
- **Self-hosted users.** Personal/noncommercial self-hosting, modification, and redistribution are
  allowed under NC terms; commercial self-hosting needs a paid license. Good clarity for solo users
  and hobbyists; risk is the free nonprofit/education/government carve-out if Vessel wants those
  organizations to pay, plus the lack of an eventual OSS release. Compliant users keep their NC
  grant for existing copies; there is no change date or open-source relicensing trigger.

### PolyForm Strict 1.0.0

Official text:
<https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Strict-1.0.0.md>.

- Same noncommercial/personal/organization definitions as NC, but the copyright license **excludes
  distributing the software and making changes or new works**. The README table confirms
  "Change" and "Distribute" are blank for Strict.
- **Vessel fit: poor.** Self-hosters could run it noncommercially but could not modify, patch,
  redistribute, or fork it; community contributors cannot propose/redistribute modifications. It
  still has no open-source conversion and still gives free use to nonprofits/edu/gov. Reject.

### PolyForm Small Business 1.0.0 (adjacent option)

Official text:
<https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Small-Business-1.0.0.md>.

- Free for companies with **fewer than 100 total individuals working as employees and independent
  contractors** and **less than USD 1,000,000 (2019) total revenue** in the prior tax year, adjusted
  for inflation using the US BLS CPI-U (all items, not seasonally adjusted).
- Not a match for "all companies pay" (it is a small-business threshold), but useful precedent if
  Vessel later wants a free tier for tiny teams.

### Functional Source License (FSL 1.1) — Fair Source

Primary page: <https://fsl.software/>. Text:
<https://fsl.software/FSL-1.1-ALv2.template.md> and
<https://fsl.software/FSL-1.1-MIT.template.md>. Fair Source definition:
<https://fair.io/about/>; FAQ: <https://fair.io/faq/>; license list:
<https://fair.io/licenses/>.

- **What it actually permits.** Permitted Purpose is any purpose other than a **Competing Use**:
  making the software available to others in a commercial product or service that substitutes for
  the software, substitutes for another product/service the licensor offers using the software, or
  offers the same or substantially similar functionality. Permitted Purposes expressly include
  **internal use and access**, noncommercial education/research, and professional services for a
  licensee. Therefore, companies using Vessel internally do **not** need a paid license under FSL.
- **Fair Source is a definition, not one license.** Fair Source software is publicly readable,
  allows use/modification/redistribution with minimal restrictions, and undergoes **delayed open
  source publication (DOSP)** (<https://fair.io/about/>; OSI's DOSP definition:
  <https://opensource.org/delayed-open-source-publication>). Recommended license is FSL, with BUSL as
  an alternate (<https://fair.io/licenses/>).
- **Enforceability.** Grant is conditioned on compliance; no explicit termination/cure clause in the
  template. Patent license terminates on patent attack. Enforcing "competing use" relies on
  detecting a competing commercial product/service, not internal company use; public market
  detection is easier than detecting internal self-hosting, but the license does not give a simple
  "company must pay" test.
- **Open-source compatibility.** Not OSI-approved while under FSL, but each version converts to
  Apache 2.0 or MIT on the **second anniversary** of availability (FSL "Grant of Future License").
  FSL's own FAQ distinguishes it from open source and says it is not permissive enough for AGPL;
  Sentry's announcement says FSL is tuned for SaaS companies and is "not ideal for companies that
  depend on other business models, such as charging for on-premise use or library embedding"
  (<https://blog.sentry.io/introducing-the-functional-source-license-freedom-without-free-riding/>).
- **Contributor terms.** Same need for CLA if Vessel wants to sell a proprietary/competing-use
  exception or paid features whose code is contributed by others. DCO is not a license grant; see
  contributor-terms section below.
- **Self-hosted users.** Very low compliance risk for normal company self-hosting; two-year
  conversion provides a code escape hatch. But it does not satisfy "paid yearly for companies,
  businesses, or organizations."

### Fair Core License (FCL 1.0) — Fair Source with license keys

Primary page/FAQ: <https://fcl.dev/>. Text:
<https://github.com/keygen-sh/fcl.dev/raw/master/FCL-1.0-ALv2.md>.

- **What it adds over FSL.** Same non-compete Competing Use framework and two-year conversion to
  Apache 2.0/MIT, plus **Limitations** that prohibit moving, changing, disabling, or circumventing
  license-key functionality, enabling protected functionality without a valid key, or removing
  protected functionality (FCL text, "Limitations"). Fair Source licenses page describes FCL as an
  FSL variant with license-key support for monetizing self-hosted commercial features
  (<https://fair.io/licenses/>; <https://fcl.dev/>).
- **Fit.** Only fits Vessel if the business model is **paid self-hosted commercial features**
  (e.g., license-key-gated team/org/enterprise capabilities) rather than a blanket annual fee for
  any company. Internal use is still permitted; competing commercial products/services need a
  license. FCL is newer and less battle-tested than FSL/BUSL; it adds anti-circumvention risk and
  key-management complexity. It does not by itself require all companies to pay.

### AGPL-3.0 + commercial license (true open-source dual license)

AGPLv3 summary/text: <https://opensource.org/license/agpl-v3>. Dual-license example: Metabase's
AGPL core plus Metabase Commercial License for the enterprise directory and enterprise binaries
(<https://www.metabase.com/license/>;
<https://github.com/metabase/metabase/blob/master/LICENSE.txt>).

- **Grant and commercial model.** AGPL is OSI-approved open source. Anyone, including a company,
  may use, modify, and distribute the software if they comply with AGPL. A commercial license is
  needed only to avoid AGPL obligations for proprietary use (or to get enterprise features/support).
  Section 2 permits private use without conveying; section 5 requires modified source under AGPL
  when conveying copies; section 13 requires a modified version supporting remote network
  interaction to offer users the Corresponding Source. Section 10 forbids imposing a license fee or
  further restriction on AGPL rights.
- **Company definition.** Not relevant for the public grant; the commercial contract defines the
  customer. But Vessel cannot require a company to buy a license merely to self-host the AGPL code
  if the company complies with AGPL.
- **Enforceability.** Termination under AGPL section 8, with reinstatement after cessation and a
  first-notice 30-day cure; copyright-based enforcement. Easier to detect distribution/network
  use than purely internal self-hosting, but still resource-intensive.
- **Contributor terms.** Contributions under AGPL remain AGPL; to also sell a proprietary
  commercial license covering contributed code, Metabase requires an **Individual Contributor
  License Agreement** for contributors (<https://www.metabase.com/license/>, "Contributors to the
  Metabase codebase"). Need CLA/copyright assignment if commercial license is not merely an AGPL
  add-on.
- **Self-hosted risk.** Companies can self-host for free (and usually will if AGPL is acceptable);
  some companies ban AGPL. Good community/open-source posture and no lock-in; weak fit for the
  stated revenue requirement unless paired with paid enterprise features/hosting/support.
- **Vessel fit.** Best if open-source compatibility and adoption are higher priority than blanket
  company fees; not a fit if companies must pay for ordinary self-hosted use.

## Cross-cutting issues

### Enforceability

- Public source-available licenses are copyright licenses; breach is copyright infringement and/or
  contract breach depending on jurisdiction. PolyForm NC has an explicit 32-day cure; BUSL
  terminates rights automatically; FSL/FCL condition the grant on compliance; AGPL has a
  termination/reinstatement process. None of the public licenses contain an audit right or a
  mechanism to verify company revenue/usage.
- Annual company pricing needs a **commercial license contract** covering: definition of licensee
  and affiliates/contractors, authorized users/scope of use (production self-host, SaaS, internal
  tools), fees and renewal, audit/usage reporting, confidentiality, support/SLA, warranty/liability,
  termination and effect on versions, and governing law. Technical enforcement (license keys,
  telemetry, feature gates) is often more practical than policing self-hosted use; Fair Source FAQ
  notes that where licenses restrict features by criteria, "the burden is on the software to monitor
  and enforce the criteria, not the user of the software" (<https://fair.io/faq/>). Any telemetry
  must be disclosed clearly and is a trust/compliance question.
- **No legal advice:** have counsel review the public grant and commercial terms for target
  jurisdictions and for Vessel's own dependencies.

### Definitions of commercial entities

- PolyForm licenses supply a deliberate **"Your company"** definition (legal entity, sole
  proprietorship, or organization you work for, plus controlled/controlling affiliates and common
  control). PolyForm NC/SB/Strict also define personal and noncommercial-organization buckets.
- BUSL leaves "production use" and any company definition to the Additional Use Grant and commercial
  contract. Vessel must write explicit definitions (affiliates, contractors, employees, revenue/
  employee thresholds if any, nonprofits/edu/gov treatment, evaluation use, personal projects that
  may become commercial).
- FSL/FCL define **Competing Use** instead of defining commercial entities; company size and
  nonprofit status do not matter for internal use.
- AGPL defines "you"/"licensees" broadly as individuals or organizations but does not restrict
  commercial entity use.

### Open-source compatibility

- OSI Open Source Definition requires free redistribution, source availability, derived works, and
  no discrimination against fields of endeavor (<https://opensource.org/osd>). PolyForm NC/Strict
  and BUSL/FSL/FCL fail OSI criteria while their restrictions apply; AGPL meets them. FSL/FCL/BUSL
  become OSI-approved only after their version conversion (2 years for FSL/FCL, Change Date or max 4
  years for BUSL; Change License GPLv2+ or compatible for BUSL; Apache 2.0/MIT for FSL/FCL).
- Source-available licenses can create friction with OSS distributions, package managers, and
  corporate OSS policies. BUSL FAQ warns that BSL and GPL are incompatible before the Change Date
  and that BSL code cannot be used in an open-source project. Check third-party dependencies and
  ensure any dual-license grants cover all code, including contributor code.
- "Fair Source" is intentionally distinct from open source (<https://fair.io/faq/>).

### Contributor terms

- A public license does not give the licensor rights to relicense contributors' work commercially.
  A **CLA** (or copyright assignment) should grant Vessel a copyright license with the right to
  sublicense/relicense under the commercial license, patent rights, and authority to contribute;
  use a corporate CLA for company contributions. Apache's CLA page explains the purpose and
  contributor-retained rights (<https://www.apache.org/licenses/contributor-agreements.html>).
- A **DCO** only certifies origin and that the contribution may be submitted under the project's
  license (<https://developercertificate.org/>); it is not a relicensing grant.
- Metabase requires an ICLA for contributors while dual-licensing AGPL + commercial
  (<https://www.metabase.com/license/>). BUSL FAQ suggests new BSD/public-domain patches for BSL
  projects, but for a commercial dual license a CLA is the cleaner route. PolyForm's "No Other
  Rights" bars sublicensing/transfer, strengthening the need for a CLA if Vessel wants a commercial
  license covering community code.
- Also require a contribution policy for commercial license keys/enterprise features and ensure
  trademark handling.

### Risk for self-hosted users

- **PolyForm NC:** personal/noncommercial self-hosting is allowed, including modifications and
  redistribution under NC; commercial self-hosting should require a license. Companies need a clear
  internal rule because employees may use it for work; nonprofit/edu/gov are free regardless of
  funding. No eventual OSS commitment.
- **PolyForm Strict:** cannot modify or redistribute; worst for self-hosted customization.
- **BUSL:** non-production is free; production requires the Additional Use Grant or paid license.
  Automatic termination is a sharp edge; the eventual Change License gives a long-term fork path.
  Company policies may still reject BSL as not open source.
- **FSL/FCL:** internal company use is free; only competing commercial use needs a license.
  Two-year conversion reduces orphan/lock-in risk. FCL's license-key clause and anti-circumvention
  obligations are a new risk surface for self-hosters; FCL is aimed at paid-feature monetization.
- **AGPL:** self-hosting is free if the company complies; modifications used on a network must offer
  source to users, and distribution must preserve AGPL. Companies unhappy with copyleft can buy the
  commercial license. Some organizations prohibit AGPL, which limits adoption.
- **Practical revenue risk:** annual company fees are self-reported unless Vessel adds license keys
  or audit rights; budget for enforcement and a billing/license-key system if that matters.

## Shortlist and tradeoffs for a human decision

| Rank / scenario                                               | Public grant                              | Commercial wrapper                                      | Main upside                                                                                                             | Main downside                                                                                       |
| ------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A. Simple "free personal, paid companies" with no OSS promise | PolyForm Noncommercial 1.0.0              | Commercial license + CLA                                | Plain-language, ready-made company definition, personal use defined, 32-day cure, allows NC modification/redistribution | Free nonprofits/edu/gov; no eventual open source; relies on self-reporting/contract enforcement     |
| B. Company-pay plus credible eventual open source             | BUSL-1.1 with custom Additional Use Grant | Commercial license + CLA                                | Max 4-year conversion to GPLv2+/compatible; recognized in enterprise software; source available                         | Not open source now; AUG complexity; production-use ambiguity; GPL-incompatible pre-Change Date     |
| C. Source-available community / paid feature model            | FSL-1.1 or FCL-1.0                        | Paid features/license keys; commercial terms            | Internal company use free; 2-year Apache/MIT conversion; FCL supports self-hosted license keys                          | Does not charge all companies; FSL not for on-prem fee model; FCL newer and anti-circumvention risk |
| D. Open-source-first                                          | AGPL-3.0                                  | Commercial license for proprietary/enterprise use + CLA | True OSI open source; strong community/contributor fit; immediate OSS                                                   | Companies can self-host free if compliant; some ban AGPL; cannot charge merely for company status   |

**Recommendation for the human decision:**

- Choose **A (PolyForm NC + commercial)** if the requirement is strict: free personal use,
  companies/businesses pay yearly, self-hosters may modify/redistribute noncommercially, and Vessel
  does not want to promise an eventual open-source release. Decide explicitly whether nonprofits,
  schools, and government should be free (PolyForm NC makes them free) or paid (then NC does not
  fit; use BUSL with an AUG or a custom license).
- Choose **B (BUSL-1.1 + AUG + commercial)** if eventual open source is important to Vessel's
  community and enterprise trust. Draft the AUG narrowly (personal noncommercial production only;
  all organization production requires a paid license), select a GPLv2+-compatible Change License
  and per-version Change Date no later than four years, and add a CLA.
- Choose **C (FSL/FCL)** only if Vessel changes the revenue model to paid self-hosted features or
  services rather than a blanket per-company annual fee.
- Choose **D (AGPL + commercial)** only if open-source adoption outranks charging every company;
  expect free compliant self-hosting.
- Reject **PolyForm Strict**.
- In all cases, pair the public grant with a commercial license, a CLA granting relicensing rights,
  and a clear decision on enforcement (self-reporting vs license keys/audit). This note is not legal
  advice; have counsel draft the final terms.

## Open questions for the human decision

1. Do charitable, educational, public research, public safety/health, environmental, and government
   organizations pay, or get free use? (PolyForm NC makes them free; BUSL AUG can decide; FSL
   internal use is free.)
2. Does "company/business/organization" include sole proprietors, freelancers using it for client
   work, affiliates, contractors, and subsidiaries? Use PolyForm's control/affiliate definition or
   define it in the commercial contract?
3. Is individual free use limited to **noncommercial** personal use (no anticipated commercial
   application), or should solo developers be free even when using Vessel for paid client work?
4. Is an eventual open-source conversion required? If yes, is a 2-year (FSL/FCL) or up-to-4-year
   (BUSL) delay acceptable, and which Change License (Apache 2.0/MIT vs GPLv2+/compatible)?
5. Must self-hosters be able to modify and redistribute? (If no, that is not a reason to pick
   PolyForm Strict; still avoid it unless there is a specific anti-fork rationale.)
6. What is the revenue/enforcement model: blanket annual per-company license, per-seat, usage-based,
   paid self-hosted features with license keys, or hosted service/support?
7. Are license keys, telemetry, or audit rights acceptable? What is Vessel's budget/appetite for
   enforcing self-hosted company use?
8. Do Vessel's dependencies or distribution plans require GPL compatibility or OSI-approved terms?
9. Contributor policy: DCO only, or CLA? Individual and corporate CLA? Copyright assignment or
   relicensing license grant? Who reviews contributions to commercially licensed features?
10. Legal review in target jurisdictions for enforceability of the public grant and commercial
    contract, privacy of any telemetry, and consumer/employment-law limits on company definitions.

## Sources

- Vessel ticket #6: <https://github.com/xirothedev/vessel/issues/6>; repo `package.json`
  (`private: true`, `license: "UNLICENSED"`), `README.md`.
- Business Source License 1.1 (MariaDB): <https://mariadb.com/bsl11/>.
- Adopting and Developing Business Source License FAQ: <https://mariadb.com/bsl-faq-adopting/>.
- PolyForm Noncommercial 1.0.0:
  <https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Noncommercial-1.0.0.md>.
- PolyForm Strict 1.0.0:
  <https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Strict-1.0.0.md>.
- PolyForm Small Business 1.0.0:
  <https://github.com/polyformproject/polyform-licenses/blob/1.0.0/PolyForm-Small-Business-1.0.0.md>.
- PolyForm license summary:
  <https://github.com/polyformproject/polyform-licenses/blob/1.0.0/README.md>.
- Functional Source License: <https://fsl.software/>; FSL-1.1-ALv2:
  <https://fsl.software/FSL-1.1-ALv2.template.md>; FSL-1.1-MIT:
  <https://fsl.software/FSL-1.1-MIT.template.md>.
- Sentry FSL announcement: <https://blog.sentry.io/introducing-the-functional-source-license-freedom-without-free-riding/>.
- Fair Source: <https://fair.io/about/>; FAQ: <https://fair.io/faq/>; licenses:
  <https://fair.io/licenses/>; join/adoption: <https://fair.io/join/>.
- Fair Core License: <https://fcl.dev/>; FCL-1.0-ALv2:
  <https://github.com/keygen-sh/fcl.dev/raw/master/FCL-1.0-ALv2.md>.
- OSI Open Source Definition: <https://opensource.org/osd>; Delayed Open Source Publication:
  <https://opensource.org/delayed-open-source-publication>.
- GNU AGPL v3: <https://opensource.org/license/agpl-v3>; Metabase dual-license page:
  <https://www.metabase.com/license/>; Metabase LICENSE:
  <https://github.com/metabase/metabase/blob/master/LICENSE.txt>.
- Apache contributor agreements: <https://www.apache.org/licenses/contributor-agreements.html>;
  Developer Certificate of Origin: <https://developercertificate.org/>.
