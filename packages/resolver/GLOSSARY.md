# Resolver package Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Workspace composition**: The packages, versions, dependency edges, and declared runtime constraints present in a workspace or explicit package set, with provenance.
- **Composition resolution**: The read-only, evidence-backed process of mapping a workspace or package set to canonical libraries and versions, dependency edges, sourced constraints, matching documentation versions, recipes, conflicts, and a verdict. It is not installation or upgrade planning.
- **Requested package set**: The explicit packages and version specifiers, or workspace manifest facts, supplied for composition resolution.
- **Package edge**: A directed dependency relationship between packages with ecosystem, raw specifier, resolved version, dependency kind, and source provenance.
- **Dependency kind**: The relationship category of an edge: dependency, dev, optional, peer, workspace, override, or runtime.
- **Resolved version**: The concrete version selected by a workspace lockfile or indexed package data; a declared specifier without a locked resolution is retained with lower confidence.
- **Sourced constraint**: A compatibility requirement with a recorded source, such as peer or runtime metadata; an evaluation without both requirement and current-value evidence is unknown.
- **Composition verdict**: The evidence-backed status of a resolved composition: compatible, needs_migration, incompatible, or unknown.
- **Composition recipe**: Cited, non-executable guidance describing how to install, configure, or compose a package/version set.
- **Agent grounding**: The use of composition facts by an agent to select accurate documentation versions, understand dependency kinds, and avoid unsupported compatibility claims.

- **Alias revision**: One append-only record of an alias create, update, disable, or delete, linking its previous and next state; history is never rewritten.
- **Candidate**: A ranked fuzzy suggestion for an unresolved name; it never resolves a library on its own.
- **Resolution precedence**: The fixed global order for resolving a name: canonical ID, then exact active alias or package name, then ranked candidates; fuzzy matches never auto-resolve. Storage-backed alias rows are read through the same order in every backend.

- **Alias resolution follow-up**: Composition currently canonicalizes package names deterministically (`/ecosystem/package`). Wiring registry alias/`AliasView` resolution into the shared request contract is deferred to #30 transport integration; alias lookup remains available in `resolver.alias`.
