# Verification · IDS 1.0.0

## Run from the IDS directory

```sh
npm ci
npm test
npx playwright install chromium
npm run browser
```

Node 24 is the reference environment. Set CHROMIUM to a compatible executable to use a local browser. Browser tests write disposable captures and axe records to reports. They never update approved captures. For optional checks use Python with Pillow for image comparisons and jsonschema for structural validation. Run `node tests/projections.js /absolute/path/to/staged/site` to compare isolated Field, Paper and Geometry root values. This test does not run their scientific kernels.

## Observed locally

- Eight Node checks cover dependency resolution, failure cases, typed exchange, color transforms, default contrast pairs, trace consistency, public boundaries, lock version and historical image digests. Node generation was repeated and compared by SHA-256. All four source layers were separately validated against the JSON Schema.
- Chromium 158.0.8127.0 with Playwright and axe-core 4.14.1 exercised four initial views at widths 320, 390, 820 and 1440. No horizontal page overflow or violations reported under the selected WCAG tags. [Recorded audit](audit.json). The Tokens view has incomplete contrast checks including offscreen index rows and short symbols. Test the scrolled content and experimental colors separately.
- Browser checks include modal return focus, keyboard slider, playback, graph selection, raster effects and reset, cycle/removal, JSON export, computed anatomy, color transforms and all diff images. A development-only note was created through the real Scootch UI, persisted through server restart and resolved by ID in a temporary directory. Private routes returned 404 in production preview.
- Chronos [review](https://github.com/jorgescu/chronos-lab/pull/7) passed typecheck, ten core tests, 1,155 oracle cases, 978 response-time rows, three design tests and five browser cases over each of HTTP and standalone HTML. The release test inspects output hashes and excludes development tools. The development tests use an isolated note store. GitHub ran the project and supply chain workflows. This review targets mp-29/design-qa, not main.
- A fresh portfolio extraction ran the existing editorial, privacy, brand, mechanical, scientific, spatial, perceptual and infrastructure stages. Offline staging used the pinned geometry worker and a local mirror for its checkout. GitHub performs the real pinned checkout. Home, Writing, essay, Labs and Work retained the prior links, title order and document widths at 390, 820 and 1440. At 820 the selected routes and Chronos reported no axe violations. Repeated against concurrent additions. Earlier files under instruments remained byte-identical.

## Read and reproduce a diff

[Comparisons](comparisons.json) records image hashes, sizes and bounding boxes. [Runs](../lab/evidence/runs.js) associates the three publicly visible Labs comparisons with source revisions. White means at least one different 8-bit RGB channel. The input dimensions must match. Use fresh checkouts of the two revisions, execute the Pages build steps through staging, serve the outputs over HTTP and capture the same route at the listed width and height. Use Linux, the same fonts and Chromium, DPR 1, reduced motion, document.fonts.ready, animations disabled and no scrolling. Compare identical initial states. Request an exact match with the following command.

```sh
python scripts/compare.py baseline.png candidate.png mask.png --expect-equal
```

The new Labs section is intentional. Initial viewport differences were 42,989 pixels at 390px, 143,767 at 820px and 153,554 at 1440px. Home, essay and Chronos each had zero at all three widths. These are historical samples. Future edits elsewhere need new comparisons. Document the cause and approve images separately. The browser suite checks reversible effects in one session and the Node suite verifies published image digests. Cross-revision review is manual.

## Investigations

The default local browser executable was missing. A separate Chromium installation ran the tests. The first CI browser installer rejected Ubuntu 26.04. The workflow now uses Ubuntu 24.04. An early reset assertion compared crops with two different graph nodes selected. Holding the selected primitive fixed stabilized the crop without changing reference images. Accessibility tooling still flags some comparisons as incomplete.

## Scope

No WCAG certification, screen-reader study, device-farm run or exhaustive combinations of overrides. No verification of proprietary solvers. Axe audits cover initial states, not every open disclosure. The user can intentionally enter inaccessible values. CSS scanning covers registered styles, not arbitrary runtime branches. JSON Schema handles structure. The bespoke checks target names, links, literal colors and consumer versioning without requiring Stylelint or Lighthouse. Duplicate keys within a JSON object require source review. The generated exchange file has no external interoperability certification.
