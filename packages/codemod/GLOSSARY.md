# Codemod package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Release entry**: A normalized changelog or release-note section tied to a library/version with raw text, links, code fences, API names, citations, and confidence.
- **Change event**: A release entry plus affected symbols/packages/runtimes, tri-state breaking status, breaking basis, replacement/migration text, code examples, recipe references, and citations.
- **Breaking-change basis**: The recorded source for a breaking classification: semver_major, conventional_breaking, changeset_major, explicit_note, api_diff, or unknown.
- **Compatibility constraint**: A peer, runtime, engine, conflict, or compatibility requirement with source provenance and an evaluation state of satisfied, unsatisfied, or unknown.
- **Upgrade guide**: Cited, paged guidance for a library version range composed from indexed documentation and change events; it is read-only context.
- **Upgrade analysis**: The explicit user-side, model-assisted analysis of an upgrade request grounded in the indexed dataset and allowed read-only workspace facts; it generates a plan file and never applies changes.
- **Upgrade plan**: A versioned, reviewable artifact describing evidence, findings, prerequisites, steps, safety, verification expectations, rollback guidance, and unknowns for a requested upgrade.
- **Plan file**: The persisted Markdown-with-YAML-front-matter upgrade plan artifact; machine-readable front matter plus human-readable body.
- **Plan standard**: The contract defining plan fields and safety expectations for external agents applying the plan, including clean-Git/preconditions, allowed paths, verification, and rollback guidance. Vessel does not enforce or perform apply.
- **BYOK analysis**: An upgrade analysis run with a model credential supplied by the user on the user side; Vessel stores no default key and the credential never enters the plan, database, logs, or telemetry.
- **Release-date precedence**: Deterministic ordering for release dates: registry publish timestamp, then Git release/tag/commit, then structured first-party release note, else null. Crawl, sitemap, HTTP, and file-time values are never release dates.
- **Plan preview**: A read-only deterministic planning preview assembled from indexed evidence and allowed workspace facts; it is not the persisted BYOK-generated plan file and never applies changes.
