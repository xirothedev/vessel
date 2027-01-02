# Indexed answers

- **Indexed version**: a scoped library version with an active snapshot. An exact version may select a prerelease. The default prefers the highest stable semantic version, then falls back to release dates for non-semantic versions.
- **Cited requirement**: a compatibility constraint or package relation with provenance and a citation. The resolver evaluates it against the current composition. Missing snapshots and uncited requirements leave compatibility unknown.
- **Recipe match**: every canonical ID in `libraries_json` must have an active snapshot in the composition and satisfy its optional `@range`. Steps retain their recorded citations.
- **Guide page**: up to ten changes or release entries in the interval `(fromVersion, toVersion]`. Page numbers start at one. `paging.nextCursor` carries the next page number when more entries exist.
- **Plan preview**: a deterministic summary of indexed evidence, including gaps and citations. It never writes a plan or runs a model.
