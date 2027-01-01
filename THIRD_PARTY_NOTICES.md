# Third-Party Notices and Reference Templates

Vessel's core and apps are licensed under the root repository terms (see
[`LICENSE`](./LICENSE) and [`LICENSE-COMMERCIAL.md`](./LICENSE-COMMERCIAL.md)).
This file records reference templates and third-party source files that are
referenced, copied, or adapted into Vessel's apps/packages, as required by the
license policy in [ADR-0009](./docs/adr/0009-web-surfaces-design-system-tools-seo.md).

## License policy

- Direct code copying or adaptation is allowed only from **MIT,
  Apache-2.0, BSD, and ISC** sources.
- Keep the full upstream `LICENSE`/`NOTICE` text with any copied/adapted code
  and preserve required copyright headers.
- Record source repository, commit/version, license, copyright, and adapted
  files/modules in this file whenever code is copied, adapted, or a reference
  submodule is added or bumped.
- **AGPL-3.0/SSPL** projects and **enterprise carve-outs** (such as `ee/`
  directories in otherwise permissive repositories) are **pattern/reference
  only**. Never copy their code.
- Context7 is used only as a behavioral compatibility reference from its
  public documentation; no Context7 source code is copied.
- `npmx.dev` and JSR are UX references only; no code is copied from them.

## Pinned reference templates (`references/`)

These repositories are git submodules under `references/`, used as read-only
starting/reference material. Implementers read the template's `AGENTS.md`
first, reuse the maximum useful code, and customize only missing or unfit
parts. Submodule contents are not built or shipped directly; each keeps its
full upstream `LICENSE`.

| Path                                     | Source repository                                          | Pinned commit                              | License                                                             | Copyright                              | Intended use                                                                                                                                                                                                                                               |
| ---------------------------------------- | ---------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `references/next-shadcn-admin-dashboard` | <https://github.com/arhamkhnz/next-shadcn-admin-dashboard> | `ad671a914423cae2bdc0914352cf3d05cb47a019` | MIT (full text in `references/next-shadcn-admin-dashboard/LICENSE`) | Copyright (c) 2024 Mohammed Arham Khan | Admin web starting base: Next.js 16.5.3, React 19.3.1, Tailwind v4, shadcn `radix-nova`/Radix primitives, React Compiler, lucide, layouts/route-editor patterns.                                                                                           |
| `references/fumadocs`                    | <https://github.com/fuma-nama/fumadocs>                    | `b62bc20c3d95d62f3580406d1a8cdc0338daab9d` | MIT (full text in `references/fumadocs/LICENSE`)                    | Copyright (c) 2023 Fuma                | Fumadocs UI 17.x reader layer for `apps/web` library snapshots; full Fumadocs structure/features for hosted-only `apps/docs` (observed package versions: `fumadocs-ui` 17.0.7, `fumadocs-core` 17.0.7, `fumadocs-openapi` 13.0.3, `@fumadocs/cli` 1.11.1). |

## Pattern/reference-only projects (no code copied)

- `onyx-dot-app/onyx` — MIT core with an `ee/` enterprise carve-out; reference
  for admin/operator patterns only, no code copied.
- `langfuse/langfuse` — MIT core with an `ee/` enterprise carve-out and Pages
  Router patterns; reference only, no code copied.
- `openstatusHQ/openstatus` — AGPL; blocked for code reuse; status-page/ops
  patterns only, no code copied.
- `miurla/morphic` — rejected as chat-first; not used as a UI base or code
  source.
- `vercel/chatbot`, `ClickHouse/ClickStack`, `triggerdotdev/trigger.dev`,
  `Kiranism/next-shadcn-dashboard-starter`, `shadcn-ui/ui` — evaluated as
  pattern/alternative references only; no code copied unless later adapted
  under the approved-license process and recorded here.
- `upstash/context7` — behavioral/Context7-compatibility reference from public
  documentation only; no source code copied.

## Adaptation record

When copying or adapting code from a reference template or another approved
source:

1. Confirm the source license is MIT, Apache-2.0, BSD, or ISC and retain the
   full license/NOTICE text and required copyright headers.
2. Keep the original notice in the adapted file or a `NOTICE`/license file
   next to the adapted module.
3. Add an entry below (or update the table above) with source repository,
   commit/version, license, copyright, and files/modules adapted/changed.
4. Update the pinned submodule commit and this file together when bumping a
   reference template.

| Date       | Adapted files/modules                                          | Source (repo + commit/version)                                                                                   | License | Notes                                                                                                                                                                                                                               |
| ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-28 | Reference templates added as submodules; no copied code yet    | `next-shadcn-admin-dashboard@ad671a9`, `fumadocs@b62bc20`                                                        | MIT     | Initial pins recorded for #16; update rows when implementation adapts code.                                                                                                                                                         |
| 2026-12-29 | `packages/ui` (#32): no reference-template source files copied | `next-shadcn-admin-dashboard@ad671a9` (pattern read: shadcn `cva` + `cn`, Radix primitives, token-based theming) | MIT     | Primitives are written for Vessel on npm dependencies (`radix-ui`, `cmdk`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `@phosphor-icons/react`; all MIT, ISC for lucide, retained in installed packages). |

## Verification

- Every copied/adapted source has a retained LICENSE/NOTICE and an entry in
  this file.
- CI/review checks that no AGPL/SSPL/enterprise carve-out code is copied and
  that submodule pins match this notice.
- Full license texts live in `references/<template>/LICENSE` and package
  dependencies retain their own licenses in installed packages.

## MCP sandbox: QuickJS Emscripten and QuickJS

`packages/mcp-sandbox` depends on [quickjs-emscripten 0.32.0](https://github.com/justjake/quickjs-emscripten/tree/df4efb9ef2cb25c417ecb57986da462d11b244ed). The release WASM package includes the following notices:

```text
quickjs-emscripten:
The MIT License

quickjs-emscripten copyright (c) 2019-2024 Jake Teton-Landis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


quickjs:
QuickJS Javascript Engine

Copyright (c) 2017-2021 Fabrice Bellard
Copyright (c) 2017-2021 Charlie Gordon

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Acorn 8.19.2

[acornjs/acorn](https://github.com/acornjs/acorn/tree/8.19.2/acorn), pinned npm dependency for syntax validation in the MCP sidecar.

```text
MIT License

Copyright (C) 2012-2022 by various contributors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Ajv 6.15.1

[ajv-validator/ajv](https://github.com/ajv-validator/ajv/tree/v6.15.1), pinned development dependency for MCP schema tests.

```text
The MIT License (MIT)

Copyright (c) 2015-2017 Evgeny Poberezkin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```
