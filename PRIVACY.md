# Vessel Telemetry and Privacy Notice

This notice describes the telemetry policy for Vessel v1. The implementation
details and the operator opt-out setting will be documented with the deployment
guide when telemetry ships.

## What is collected

- A random installation identifier;
- Vessel version and edition;
- license tier or organization-license flag;
- aggregate feature, query, indexing, and job counters;
- job failure categories and error codes, not raw error contents.

## What is not collected

- documentation content;
- search queries;
- URLs or site names;
- file paths;
- secrets or credentials;
- personal information.

## Behavior

All Vessel installations (personal, self-hosted, and hosted) send telemetry by
default. Telemetry is anonymous and can be disabled with the documented opt-out
setting. The data is used for license-compliance verification and product
analytics, and is retained only as aggregate counts.
