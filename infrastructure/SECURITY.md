# Operational evidence and security

## What is observed

The public inventory records the reviewed commit, paths and Git blob IDs, selected dependencies, workflow IDs, step conclusions and release references. Architecture and risk notes are interpretations of those files. Historical branch observations are separate. GitHub's repository license detection can miss nested licensing or exceptions.

At build time, read public release metadata and benchmark JSON from the staged portfolio. Record SHA-256, bytes, embedded or installer revision, fixture and dataset hash, seed and whole-run elapsed seconds when supplied. Compare against independently declared file digests when present. A different source revision or file hash is shown explicitly. Portfolio HTML may have a wrapper. This cannot prove tampering or equivalence. No benchmark is rerun or pooled across revisions. The delivered-file inventory and CycloneDX 1.5 file BOM cover the two new applications, excluding their own manifest and external hosting software. Neither is a signed attestation.

Freshness is evaluated at render. A CI conclusion applies to the observed main head only. Missing, cancelled, pending or mismatched results stay unknown. Expiry is seven days for workflow observations and five minutes for a HEAD sample. OPERATIONAL for CI means that workflow succeeded. HTTP availability is scoped to one URL, browser and instant. It has no uptime denominator. A non-success HTTP response is unavailable for that probe. A blocked or offline request without a response cannot establish a provider outage. No continuous incident monitor, real-world hardware timing, service invoices or global error rates are represented.

## Public adapter

The Pages build reads each of nine public repositories in sequence. It samples the main head and up to 20 main workflow runs for that exact SHA, with 18 anonymous GETs at most, an eight-second per-request timeout and a one-minute overall deadline. Redirects are rejected. Refusal, throttling or a depleted allowance stops the batch. The output contains only selected revisions, observation times and filtered run records. Unavailable samples leave historical evidence marked stale with its original timestamp. Both builds use the same sample outside the site tree. The original inventory stays intact.

In the browser, Refresh lab checks runs only on demand. It makes up to two anonymous reads per lab. A failure stops the batch and preserves the prior evidence for any lab without a complete read. Watched file comparisons remain unknown unless a previous manual comparison covered the same commit.

Refresh from GitHub reads the selected repository's public main head and up to 20 workflow runs for that exact main revision, then the recursive tree if the head changed. Only selected workflow filenames and push, schedule or manual runs count. Drift compares the watched file IDs to the original baseline and catches modifications and deletions. New, unwatched files are outside scope. Job steps, release listings and dependencies are explicitly historical. Branch changes between reads can prevent a match. Absence in this window implies no conclusion. The first snapshot uses up to 15 branch runs and five GitHub releases. Rebaseline by inspecting the new workflow paths, job steps, public manifests and safe aggregate results. Record their exact SHA and UTC retrieval time and update inventory.json with a reviewed diff.

All browser probes require interaction. No transport of private logs, prompts, alert details or user analytics. Static hosting and GitHub may see ordinary client network metadata. Anonymous requests omit credentials and referrers. A page budget limits manual reads to 24. Start no further API reads after a refusal or exhausted primary allowance. Stop all manual reads on 429. Use the snapshot instead. This is a per-document safeguard, not an account-level rate or spending cap. Do not reload to evade provider limits. Nothing in these applications can activate a plan. Keep private, paid, promotional and ambiguous services outside deployment.

## OpenTelemetry

Manual operation spans and child HTTP-to-headers spans use the [OTLP JSON](https://opentelemetry.io/docs/specs/otlp/) trace representation. The enclosing operation can additionally include deserialization or digest calculation. Nanosecond timestamp strings derive from the local performance clock with microsecond rounding. Random 128-bit trace IDs and 64-bit span IDs correlate calls locally. Root sampling is inherited, names are allowlisted and errors use status codes only. A ring holds 128 spans. Large batches may evict related spans. Clearing or leaving the page discards the buffer. Infra Lab exports a JSON batch on demand. No remote collector, SDK installation, automatic beacon, sensitive attributes or cross-origin propagation.

## Isolation and supply chain

The failure experiment is a bounded, seeded discrete-event queue with stable ordering. The failure window is evaluated at dispatch. A timeout can occur after commit. Modeled replicas, circuit state and stale reads are independent of production. The generic replica is read-only. This model omits real consistency, packet-level timing and linked provider incidents.

The apps use native modules, escaped templates, restricted connection origins and a content security policy. The build checks common credential formats and publication naming constraints. This narrow check cannot replace a dedicated secret scanner. Existing security workflows and Dependabot configuration are evidence of checks or configuration only. No new CodeQL, OSV or alert API access is asserted. Review changes to pinned action SHAs, nested action dependencies and optional browser tooling. Public deployment needs Pages write, OIDC and artifact indexing. The separate smoke job has contents-read only.

Report sensitive issues privately to the repository owner through GitHub private vulnerability reporting when available. Never include tokens, personal information or exploitable findings in a public issue or dashboard.
