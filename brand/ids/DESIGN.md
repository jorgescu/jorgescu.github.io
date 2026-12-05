# Inspectable Design System · 1.0.0

## Purpose and precedence

An instrument should let someone distinguish the current state, follow the cause of a change and reproduce the evidence. Preserve units, source, privacy, accessible operation and domain semantics before visual consistency. This file specifies the shared behavior. The typed token files are authoritative for values. A documented domain adapter can replace a default when a real constraint requires it. Put a narrower exception in the consuming DESIGN.md with the reason, scope, version, test and retirement condition. Never fix generated output by hand.

## Identity

Keep Tránsito unchanged. The displayed author is Jorge. The reading theme is Obsidian A, with black canvas, warm gray copy and B5 raspberry #C8115C. On the portfolio keep Selected work immediately before the featured essay and The Machinery of Permission first in Writing. Avoid oversized promotional controls, tinted reading surfaces, decorative gradients, glow, blurred panes, unrelated brand motifs and motion at rest. Framing and negative space should distinguish a source from a result.

## Color and hierarchy

Choose a semantic purpose before a value. Use surface.canvas for the page, panel for a shared work area, raised for controls or specimens and overlay for selected regions. Use text.primary for prose and text.secondary for explanation. Reserve muted for supporting metadata, disabled for unavailable actions and heading for position in the outline. Use border.subtle for rules and border.default for boundaries needed to operate a control. Keep the focus ring distinct from selection.

Use accent.brand for orientation and accent.interactive for small active indicators. B5 is too dark for small text on black. Add a light outline to a raspberry cursor passing over a colored lane. Pair every status with a name, location, pattern or symbol. Give running, ready, blocked, failed, completed, warning and unknown distinct labels even if their colors repeat. Input, output, reference and error are signal roles. They do not imply success or failure. A local scientific map may take precedence over the UI palette.

| Valid | Reject |
|---|---|
| Show task ID beside its lane and missed count over the whole horizon | Mark a failed job only by changing its fill |
| Keep an unresolved path in the error list and mark the displayed fallback | Silently replace missing input with zero |
| Show a model prediction with method and horizon | Label it as a measurement |

## Type and layout

Use font.interface for controls, annotation for callouts, docs for instructions and code for identifiers. Use number with tabular numerals and slashed zero where supported. Keep quantities and units together with a nonbreaking space. Render equations in semantic MathML with font.math and surrounding definitions. For essays use a serif reading face, a 55–75 character measure, approximately 1.6 line height and restrained emphasis. Preserve existing portfolio faces and reading controls. Avoid long bodies in monospace.

Target a 1rem body and 0.8125rem technical labels. Smaller local index captions are metadata only. Use 0.25, 0.5 and 0.75rem within groups and 1 to 1.5rem between groups. Prefer shared rules and a 4px control radius. Geometry of data marks, cursor edges and responsive cutoffs are local constants. Keep filters adjacent to their result. Use native disclosures for provenance and checks. At 1050px or less collapse the token index. At 700px or less stack inputs, selection and consumers, then A and B. Keep both specimen captions visible. A 320px width cap tests the inner component, not a mobile browser emulator.

## Interaction contract

Native buttons activate with Space or Enter. Distinguish hover, keyboard focus, pressed or current, unavailable and invalid. Keep selection after an edit. Use text labels for actions, explicit Restore for one edit and Reset for the set. Do not persist experiments without intent. A disclosure preserves the underlying selection. Escape dismisses the source dialog. Keep a skip route over long lists. Offer the same choices via labeled controls as via direct manipulation.

A visible error should name the cause and give a way back. For cycles show the path. If a preview falls back, list the unresolved values. Empty search suggests changing the filter. Empty evidence says no report is recorded. Async work should expose a busy region and a completion or failure message. Never invent a successful report during loading. Use role=status for user-triggered results. Avoid live-announcing every playback tick.

## Motion and replay

Use motion.state and motion.data for short emphasis, motion.space and motion.expand only for a meaningful transform. Seek, event, execution, focus, play, pause and rewind are immediate. Start paused. Playback cadence is a reading aid, never a definition of simulation time. Pause on hidden document and mode changes. Under prefers-reduced-motion remove CSS easing and keep manual controls. Never auto-start playback or pulse a fault indicator.

## Visualization

Use stable scales between comparison views. Show the unit, domain and origin. Do not truncate magnitude bars. Declare nonzero axis origins and logarithmic transforms. Pair each series with a named legend. Keep tooltips supplemental and supply a table or inspectable equivalent for precise values. Filters disclose hidden records. Zoom and pan require reset, bounded extent and a keyboard equivalent.

Identify evidence along two axes. Temporal position can be current, historical or predicted. Origin can be observed, simulated or inferred. Unknown is missing knowledge. Error is a failed operation or constraint. Uncertainty needs a range or distribution with method and units. Use a sequential map for nonnegative magnitudes, a diverging map with a labeled zero for signed fields and categorical colors for tasks. Do not interpolate across missing samples. Preserve aspect ratio and coordinate frames for geometry. Mark annotations separately from computed results.

Use HTML for small named sets with keyboard controls. The graph uses SVG curves behind native nodes. The timeline uses proportionally positioned HTML spans and a table. For very dense marks evaluate Canvas plus a DOM query surface. Use WebGL when spatial depth or throughput requires it. D3 scales or Observable Plot can support larger analytical views. They add no essential behavior to the bounded 35-tick specimen. A general force layout would obscure direction and make captures less reproducible.

## Verification

Aim for WCAG 2.2 AA. Test ordinary text at 4.5 to 1, large text at 3 to 1 and essential non-text boundaries at 3 to 1 against adjacent colors. Use a visible two-pixel focus ring, at least 24 by 24 CSS px targets before exceptions and preferably 44px for frequent touch actions. Verify 320px reflow, zoom, keyboard order, focus visibility, reduced motion, forced colors and text alternatives. Test hearing- and color-independent operation. Automated checks cover a subset only.

Run the [verification suite](docs/verification.md). Review real screenshots against their inputs and screen geometry. An intentional layout shift needs an explanation. A pixel match cannot prove interaction behavior. Inspect the deployed allowlist and privacy transforms. Review the [reference decisions](references/README.md) when extending the system.
