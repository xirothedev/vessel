# Worker Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Job lease**: A time-bounded claim on a queued job that a worker heartbeats while running and that expires for recovery if the worker fails.
- **Attempt requeue**: Returning a running job to queued after a transient failure or expired lease while attempts remain, incrementing the attempt and setting backoff; when attempts are exhausted the job ends terminal failed.
- **Drain**: An operator state that rejects new submissions, stops leasing queued jobs, lets running jobs finish, and preserves queued jobs for the next start.
- **Pause**: An operator state that stops leasing new jobs while keeping queued jobs and allowing running jobs to continue.
- **Cancelled job**: A job stopped by explicit cancellation; queued cancellation is immediate and running cancellation completes cooperatively before terminal cancelled.
- **Superseded job**: A job replaced by a newer forced/refresh job for the same coalescing key, ending terminal superseded after cooperative cleanup.
- **Embedding pending queue**: A durable retry queue in the storage adapter that retains chunks or batches whose embedding failed and replays them when the embedding service returns.
