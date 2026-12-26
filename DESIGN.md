# Vessel Design Contract

This file owns UI and UX design specifications for `apps/web` and `apps/admin`: design tokens, icon rules, component naming, responsive rules, and user-facing copy.

## Status

No UI design decisions are locked yet. The user web and admin web surfaces start as Next.js 16 scaffolds and follow the shared rules below.

## Baseline

- Styling uses Tailwind v4 utilities only. No hand-rolled CSS files or inline style objects.
- Shared tokens live in `@theme` design tokens. Colors and dimensions never use raw literals outside token definitions.
- Functional icons use `lucide-react` through the shared `Icon` registry in `@vessel/ui`. Decorative icons use `react-icons/pi` (Phosphor Duotone) through `RichIcon`.
- Every app file targets 300 formatted lines or fewer and imports workspace packages only through declared `package.json#exports`.
- UI copy uses ASD-STE100 Simplified Technical English. Vietnamese copy, when added, uses accurate diacritics.

## Open Design Work

UI/UX design is tracked through the Wayfinder map until the agent and operator workflows are decided.
