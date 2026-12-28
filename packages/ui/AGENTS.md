# Vessel UI Package (`packages/ui`)

Read the root `AGENTS.md`, `DESIGN.md`, `packages/ui/GLOSSARY.md`, and ADR-0009 before changing this package. `DESIGN.md` is the single design/copy source of truth; keep this package free of app-specific data fetching, route registries, or screen-owned copy.

## Tokens and theming

- Shared semantic tokens live in `packages/ui/tokens.css` and are mapped into Tailwind v4 via `@theme inline`. Apps import tokens/utilities; they never define competing palettes or screen-specific colors.
- Token-only styling: no raw hex values or arbitrary pixel/color literals outside token definitions and documented fallback exceptions (SVG/canvas/`themeColor`/media fallbacks). `lint:tokens` has a zero-baseline ratchet.
- Provide semantic roles for background/surface/raised/overlay, borders/lines, text primary/secondary/muted, one accent, success/warning/danger/info, citation/provenance, focus ring, code syntax, typography (Geist/Geist Mono), spacing, radius, elevation/minimal shadows, and motion. Support Light/System/Dark with WCAG 2.2 AA contrast, forced-colors fallback, and reduced-motion tokens.
- No hand-rolled app CSS or inline styles; expose Tailwind v4 utility-compatible tokens and CSS variables for unavoidable dynamic/SVG cases. Use `@layer base` for resets and `@source` paths so consuming apps scan workspace UI sources.

## Icons

- Functional icons use `lucide-react` only through the `Icon` component and concept-keyed `ICON` registry (`<Icon icon={ICON.<concept>} />`). Apps never import `lucide-react` directly. If a concept is missing, add a concept key in `packages/ui` first.
- Decorative/hero/empty-state icons use Phosphor Duotone through `RichIcon`. Never draw Unicode glyphs, fullwidth symbols, or emojis as icons in JSX.
- `Icon`/`RichIcon` always set `aria-hidden="true"` and `focusable="false"`; icon-only buttons/links in apps must have `aria-label`/`aria-labelledby`. Add/update `ICON_SHARED_KEYS` and duplicate-key tests whenever concepts share an icon. `lint:icons` is a CI gate.
- Keep regular icon vocabulary concept-keyed rather than exporting raw lucide components from package subpaths.

## Components and boundaries

- Shared primitives live once here with `cva` + `cn`: Button, IconButton, Input, Textarea, Select, Dialog/Sheet, Tabs, Badge, Alert/Callout, Toast, Tooltip, Popover, CommandPalette, DataTable, Pagination, Breadcrumb, CitationChip, ProvenanceBadge, StatusIconLabel, CodeBlock, DiffViewer, EmptyState, Skeleton, ErrorState, ConfirmDialog, and RouteEditor as they are built.
- Fold new tones/variants into the shared component and delete app-local copies; do not add app-specific data hooks, query clients, route logic, or copy owned by one screen.
- Domain-role naming; flat domain-grouped folders; target <=250 formatted lines and hard cap 300; workspace imports through declared `package.json#exports`; no folder barrel files; one component per file where reasonable; hooks unconditionally before early returns.
- Form controls style `aria-invalid` and `:user-invalid` after interaction; provide an IME-safe Enter helper (`isImeSafeEnter`) for custom listeners; use standard `scrollbar-color`/`scrollbar-width` in `@layer base`; set `aria-hidden` on decorative icons; enforce accessible names for icon-only controls; ensure touch targets >=44px.
- State components expose stable error `code`/request ID and plain-text `aria-live` status; no Unicode glyph prefixes in toasts; never include secrets/tokens/stack traces/SQL/raw private data.
- Copy: components accept labels/copy from apps; default text follows English-first ASD-STE100 and DESIGN.md canonical term table; do not blur end-user vs admin console boundaries.
- Escape JSX entities in literals; data-drive repeated option/tab/field rows; avoid accumulator loops; ensure icon-only/link/button accessibility; no `URL.createObjectURL` during render (revoke in cleanup); abort streams/timers on unmount.

## Licensing and verification

- Port/adapt external code only from MIT/Apache-2.0/BSD/ISC sources with full LICENSE/NOTICE retained and `THIRD_PARTY_NOTICES.md` source/commit record. AGPL/SSPL/enterprise `ee/` carve-outs are pattern-only. Reference templates (`references/fumadocs`, `references/next-shadcn-admin-dashboard`) are read first, reused maximally, and attributed.
- Tests must cover icon shared-key duplication, token/utility validity, form invalid states, accessible names for icon-only controls, and focus/keyboard/forced-colors/reduced-motion behavior where practical. Validate components in a consuming app with rendered-page checks at 375/768/1024–1440 and console-error inspection before reporting completion.
