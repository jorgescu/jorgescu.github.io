# Inspectable Design System · 1.0.0

[Open Design Lab](https://jorgescu.github.io/instruments/design-lab/) · [Design contract](DESIGN.md) · [Case study](docs/case-study.md) · [Verification](docs/verification.md) · [Inventory](docs/inventory.md) · [Decision matrix](references/README.md)

Design systems are systems, too. They should be inspectable.

![Design Lab running the deadline crossover](docs/desktop.png)

[Phone capture](docs/mobile.png)

## Run

Use Node 24. From this directory, run `npm test` then `npm run preview`. Open the printed loopback address. Production uses static modules and no runtime packages or accounts. Serve over HTTP. From the Tokens view choose What if → New brand. Compare the cursor and evidence rail. Change policy to EDF. Open Anatomy and select a cursor. Access compares unfiltered colors. Diff loads a pinned Pages comparison. Changes stay in memory until exported as a JSON record or discarded.

For feedback and browser verification run `npm ci`, `npx playwright install chromium`, `npm run browser` and `npm run dev`. Click Scootch, pick an element, type a note and press Enter. Include the instrument, token and trace position. Give a local coding agent the instruction `sc`. See [AGENTS.md](AGENTS.md). Do not tunnel this single-user server. The production preview and Pages copy only public routes. A browser on the public site cannot read a developer's notes.

## Consume and update

Vendor the generated files from a reviewed commit. Use tokens.css at the root of static HTML or React and refer to `var(--ids-text-primary)` in CSS or SVG. For Canvas import values from tokens.js. For WebGL, rgba in core.js returns normalized nonlinear sRGB plus alpha. Convert to linear light if your shader expects it. TypeScript consumers can import values and Token from tokens.ts. For scoped comparisons set **all resolved variables** on the preview root. An inherited CSS alias may already have resolved before a nested primitive changes.

Edit tokens/*.json and references/decisions.json. Each record has a type, value and decision. A primitive is literal. Other layers refer to a typed name in braces. Run `npm run generate`, inspect the changed projections and run both suites. The JSON Schema covers record shape. The compiler enforces types, allowed values, links, layers, cycles and registered consumers. The sandbox may override a higher layer with a literal or remove it. It cannot overwrite source.

The local schema is smaller than [DTCG Format 2025.10](https://www.designtokens.org/tr/2025.10/format/). generated/dtcg.json provides grouped names, aliases, sRGB colors, dimensions, durations, numbers and font families. It is a one-way subset export. Composite types, alternate color spaces, context resolution and a full conformance test are absent.

## Distribution

Design Lab and its generator share a release in the Pages repository. One checkout produces the catalog, adapters and site, and rollback changes them together. Consumers outside it pin generated files and their digest. This avoids build-time registry access or a floating CDN version. The first production version is a source revision, not an npm publication. Separate repositories would need a synchronization step and another deployment target.

Use a major version for removals, incompatible semantics or new resolution rules. Use minor for additive roles and patch for compatible fixes. Deprecate names as aliases for at least one minor version. Update package and lock together and regenerate. Replace each consumer projection on its own review branch with its new digest, version and migration notes. Roll back by reverting that integration commit and restoring its tested bytes. Do not rewrite history.

The original IDS code is MIT licensed. The portfolio mark, essay, other project artifacts and third-party material retain their ownership. See references for attribution and license notices.
