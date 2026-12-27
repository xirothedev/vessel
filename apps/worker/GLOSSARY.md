# Worker Glossary

Resolved domain terms for this context. Keep definitions free of implementation details.

- **Job lease**: A time-bounded claim on a queued job that a worker heartbeats while running and that expires for recovery if the worker fails.
- **Drain**: An operator state that rejects new submissions, stops leasing queued jobs, lets running jobs finish, and preserves queued jobs for the next start.
- **Pause**: An operator state that stops leasing new jobs while keeping queued jobs and allowing running jobs to continue.
- **Superseded job**: A job replaced by a newer forced/refresh job for the same coalescing key.
- **Embedding pending queue**: The durable retry queue retained by the worker when embedding or model services are unavailable.
