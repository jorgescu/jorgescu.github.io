# From Visual Specifications to Inspectable Interfaces

A scheduling trace is a useful test of an interface. Two adjacent bars can represent different jobs of the same task. A thin vertical line can indicate a deadline, a release or a position in playback. An agent asked to “unify the palette” can make the page more consistent while destroying the distinction that the experiment was built to show.

We began with a narrower question. If a brand decision changes, which marks move with it, and how could a reviewer tell whether the schedule changed?

## Make one decision traceable

The portfolio supplied the mark, reading colors and a raspberry accent. The [reference matrix](../references/README.md) supplied techniques for shared grids, type hierarchy, dense search and progressive disclosure. A written specification can explain why the accent should remain distinct from a task color. Prose alone cannot enumerate consumers or reject a cyclic definition.

IDS separates primitive values, semantic roles, component choices and domain-specific representations. Each record cites a decision. The compiler validates the source and resolves references with a recursion stack and a cache. It fails on an invalid canonical branch. A sandbox keeps the same resolver but reports errors per branch and falls back to original values for failed names. The user sees the fallback warning and can still restore or export the experiment. Source files stay immutable.

## Reproduce a design change

1. In [Design Lab](https://jorgescu.github.io/instruments/design-lab/) select p.raspberry and change it. The path through accent.brand reaches timeline.cursor and evidence.rail. Task A and B retain their colors.
2. Override accent.brand directly. It now acts as a literal in the candidate. The incoming edge disappears. Sources & impact still shows the canonical reference and both values.
3. Enter `{timeline.cursor}` for accent.brand. This creates a cycle. The preview uses the original values only where resolution fails. The constraints panel explains the path.
4. Restore the original. Select Anatomy, then a rendered cursor or its matching element in the selector. Inspect the browser's computed color, position-related dimensions and region inputs.
5. Select EDF. Both views change policy together. The reported miss count goes from one to zero over 35 logical ticks. Color edits never participate in this computation.

The archived trace is simulation output. Its fixture digest matches the original crossover input. The two views share a clock and policy. Changing only the design preserves the selected job. Selecting the same tick across policies can produce different jobs. This makes the experiment useful for learning both which visual attributes are coupled and which computational claims are independent of them.

## Evidence and boundaries

The graph reads aliases from the active resolution and scans component rules for token references. It includes inherited frame styles. The resulting relation means a rule **may** consume a token. A condition can be inactive. An adapter or interface edge is a declaration. The graph cannot infer arbitrary dependencies inside third-party bundles. Computed DOM values offer a second, local check. A deployed source link records the Pages build revision, while the reference links and comparison pairs retain their own revisions.

The design review starts in the developer's checkout. Scootch records the target and width. The agent traces the cause, checks the design contract, changes source, runs the suites and replies by note ID. The dev overlay uses React. The instrument itself is native HTML, CSS and ES modules. An allowlist keeps handlers, review files and build tools out of the public site.

## What changed

Eight editorial palette inputs and nineteen Chronos inputs can be generated locally. Across three initial viewport sizes, the home page, essay and Chronos pilot remained pixel-identical. On the Labs directory, the new section deliberately shifted the Chronos heading. At 390px it moved down 694.97 CSS px. The [record](../lab/evidence/runs.js) shows the other widths, images and raw change counts. The comparison answers where the pixels changed. Separate tests check navigation, simulation, artifact integrity and policy behavior.

Access measures contrast, rendered targets, visible text cues, focus movement and reduced motion. Color vision filters reveal possible ambiguities. These checks leave the quality of explanations, real keyboard use and screen-reader context open for human assessment. See [coverage and limitations](verification.md).

## Further work

Use CSS source maps and runtime coverage to distinguish matched declarations from inactive ones. Extend provenance to connect each node to a specific assertion and a signed consumer manifest. Compare task accuracy under changes in density or color with users of assistive technology. These would test whether an inspectable interface actually makes the underlying system easier to understand.
