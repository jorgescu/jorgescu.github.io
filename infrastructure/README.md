# Inspectable infrastructure

[Infrastructure Resource Atlas](https://inspectable.systems/infrastructure/atlas/) · [Infra Lab](https://inspectable.systems/infrastructure/lab/)

Two static applications in the public portfolio. No provider credentials, service subscriptions, background polling or remote state. Nothing here provisions infrastructure.

## Reproduce

Use Node 22+ (tested on 24.22.3), Python 3.12 and a browser with Web Crypto. From the repository root:

```sh
node --test infrastructure/test/*.test.mjs
python3 infrastructure/tools/build.py
python3 -m http.server 8088 --bind 127.0.0.1 --directory infrastructure/dist
```

Open `/infrastructure/atlas/` or `/infrastructure/lab/` on localhost. This clean build includes the repository and catalog snapshots. It deliberately has no staged portfolio releases, production build ID or root portfolio. For the complete build, follow the steps before Configure Pages in [pages.yml](../.github/workflows/pages.yml). This includes extracting the ZIP, applying the brand and staging the pinned scientific, mechanical and spatial instruments. With that existing tree in `site/`:

```sh
bash infrastructure/tools/check.sh
python3 -m http.server 8088 --bind 127.0.0.1 --directory site
```

No packages are required for the two new applications or their unit tests. The optional local browser suite needs Playwright 1.62.0 and Chromium. Install in a virtual environment, run `python -m playwright install chromium`, then `python infrastructure/test/browser.py` in another terminal. Optional variables are `CHROMIUM` (binary path), `AXE` (local axe.min.js, tested with 4.14.0), `README_FILE` (latest pinned catalog) and `SHOTS=1` (screenshots). The native workflow also publishes the separate instruments already in the portfolio.

## Lab checks

Pages reads the nine labs from GitHub once before running the build twice. To reproduce this step with a fresh, anonymous observation, use a temporary path outside the site.

```sh
export INFRA_CI_SNAPSHOT="$(mktemp -d)/ci.json"
node infrastructure/tools/capture.mjs "$INFRA_CI_SNAPSHOT"
bash infrastructure/tools/check.sh
```

Use the same file for repeat builds. Omit the variable for offline development using the original inventory. Infra Lab shows the observation time and distinguishes the build sample from historical or manually refreshed data. After seven days, use **Refresh lab checks** to check all staged labs in the current tab. **Refresh from GitHub** also compares watched files for the selected repository. See [operational evidence](SECURITY.md) for missing samples and limits.

## Three experiments

1. In Design space, the initial key-value workload reaches its write limit at 1,000 users. Try 10× users. Switch to D1 and inspect the next limit. Expand demand and change retention, failure domain, residency or the hypothetical EUR transfer fee. Download the inputs and frontier.
2. In Release path, select a lab. Compare workflow, observed head, portfolio release revision and delivered bytes. Expand an archived run for its fixture, elapsed time and source. Refresh the workflow or sample one HEAD request. Export local spans under Policy & traces.
3. In Failure lab, compare lost replies with and without idempotency. Follow a write across retries. Export an explicitly simulated event log. No public system receives a fault or load test.

## Architecture and decisions

```mermaid
flowchart TD
  Upstream["Pinned catalog"] --> Parse["Digest and parse"]
  Parse --> Snapshot["Reviewed snapshots"]
  Terms["Official offer evidence"] --> Snapshot
  Snapshot --> Atlas["Resource Atlas"]
  Atlas --> Search["Constraint search and prices"]
  Repo["Public GitHub records"] --> Lab["Infra Lab"]
  Art["Staged instruments"] --> Lab
  Lab --> Local["Probes and OTLP export"]
  Lab --> Sim["Isolated event simulator"]
  Lab <--> Atlas
```

* Keep each app addressable with its own entry module. Share presentation, evidence, policy and calculation logic. Use the portfolio’s Tránsito B5 mark and Obsidian A colors. No framework migration, private database, general-purpose graph server or LLM is needed.
* Stage an explicit set of files after the existing portfolio transforms. A content-derived asset directory prevents silent mixing of modules from different builds. Repeated builds of the same inputs, including the same `GITHUB_SHA` and `GITHUB_RUN_ID`, must produce identical bytes. Publication links sit inside Selected work, before the essay, and on Work and Labs. There is no fleet-wide green light on the home page.
* Default to a reviewed, reproducible edition. The browser downloads the full catalog or refreshes public GitHub evidence only on request. Pages also records the public lab checks once per build. The archived counts, source references and templates remain available without either upstream.
* Share the existing public Pages deployment and short-lived artifact. Use standard runners. Do not buy quota or activate billing. Billing visibility remains unknown. The reviewed policies and exclusions are in [data/plans.json](data/plans.json).
* `tools/check.sh` gates publication. `tools/verify.py --public` compares anonymous HTTP responses with the staged digests. A commit containing `Publish infrastructure` also triggers a separate read-only job to replay the upstream ingestion and test the public apps in mobile Chromium. No new cache, package publication, scheduled job or storage service.

See [Data and economics](DATA_PROVENANCE.md) and [Operational evidence and security](SECURITY.md). The snapshots are versioned with their source and Git history. Targeted integration is read-only. Revert the infrastructure publication changes on a new commit to roll back. Preserve subsequent unrelated edits, the ZIP, instrument pins and all pre-existing workflow jobs.

## Contribute

Keep new programs local-first. Bind new measurements to an artifact, observation date, documented unit and method. Distinguish evidence from assumptions and replay inputs. Include regression tests at exact boundaries and for missing sources. Never commit raw API responses, account records, full upstream text or user telemetry. No third-party runtime packages or lockfile are currently required.

## Rights

No umbrella license is asserted for this portfolio. Provider marks, documentation, upstream catalog, independently licensed instruments and existing art remain subject to their respective terms. Public visibility alone does not confer redistribution rights. No new license is applied to the owner's previously unlicensed code.
