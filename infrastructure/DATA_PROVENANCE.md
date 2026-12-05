# Data provenance and cost model

## Catalog pipeline

Credit to R.I. Pienaar and the contributors to [free-for.dev](https://free-for.dev/) and [ripienaar/free-for-dev](https://github.com/ripienaar/free-for-dev). The site uses Docsify. Its main source is README.md. The repository uses a PR template and contribution review. Its inclusion criteria exclude trial-only offers and are not provider contracts. The inspected tree has no explicit LICENSE. We do not mirror the README, provider prose or full index in the public distribution. We publish aggregates, identifiers and a small number of line-level factual references relevant to independent comparisons. Full inspection fetches the selected revision directly or reads a file chosen by the visitor. It runs only in memory. No upstream changes are submitted.

From the repository root:

```sh
node infrastructure/tools/ingest.mjs
# Or supply the two exact README files, oldest first.
node infrastructure/tools/ingest.mjs /tmp/older.md /tmp/newer.md
# Inspect a future pin. Review before appending to data/pins.json.
node infrastructure/tools/ingest.mjs --pin master
# Compare two independently reviewed plans.json editions.
node infrastructure/tools/ingest.mjs --terms /tmp/old-plans.json infrastructure/data/plans.json
```

The pin records the commit, committer timestamp, Git blob ID and plain byte SHA-256. Ingestion checks both hashes. The browser checks SHA-256. Optional `LOCAL_INDEX` names an existing private directory for full normalized JSON by SHA. Do not publish it. Network reads target only GitHub, reject redirects and stop on error. Normal publication requires no catalog network request.

The parser takes the first linked HTTP(S) name of a bullet under a second-level heading. Headings, line numbers and original ordering remain inspectable. It excludes the table of contents, unlinked limit details, secondary prose links and non-web endpoints. Skipped bullet line numbers are recorded. IDs strip www, protocol, query, fragment and trailing slash. A repeated ID can be a genuine distinction or a cross-listing. Parent provider attribution in nested major-cloud bullets and hostname grouping elsewhere are inferences. The multiset diff compares both category and original row contents, ignoring line movement. A rename or URL change may look like removal plus addition. No offer date is inferred.

## Enrichment and time

`catalog.mjs` expands the sparse factual record to an extensible schema with explicit nulls. `plans.json` contains independently written notes, selected limits, sources and review dates. GitHub listings refer to the parent, not each product. Unmatched plans are official supplements. Provider evidence takes precedence over the catalog. D1’s single-database and account limits differ from the catalog’s undifferentiated value. Neon also has a conflicting storage figure.

There are two real listing observations and one provider review edition. The earlier listing dates cannot establish historical feasibility. New evidence should be recorded in a new Git revision. Compare editions with `--terms`, review field diffs, append pins, rerun ingestion and update affected tests. Keep previous Git revisions available for replay. A change between observations bounds when the listing changed, not when a contract took effect.

Only reviewed fields have evidence. Unknown card requirements, spend caps, terms of service, commercial rights, security guarantees, regions, latency and service licenses remain null. Free permanently advertised, renewable, public eligibility, OSS-only, personal, credit, trial, paused and overage-bearing offers are distinct. Only the explicitly modeled public or renewable envelopes are eligible for a scenario fit. Offers older than 30 days cannot establish a current fit. The default replays the review date, clearly labeled. No modeled fit authorizes activation.

## Solver and units

The finite template family enumerates two static hosts, an optional Workers API, optional D1 or KV and optional Workers AI. SQL requires D1. Workloads are structural presets. Unsupported durable messaging, guaranteed peak throughput, contractual security, OSS-only, residency or SLA requirements yield no certified fit. Availability of storage, account entitlement, independent quotas and distributed keys are assumptions. Same-key KV writes, burst effects, per-query complexity, commercial terms and any workload-dependent conversion from tokens to neurons require separate review. A dependency is required in the selected template. Every required singleton is a potential failure point. Alternate edges indicate capability overlap, never drop-in compatibility.

* Requests per day are the ceiling of active users × calls per user. Each call reads static content and, in a dynamic template, invokes the API once. Caching lowers database reads only. Counts round upward. Scanned or written rows and accessed keys have separate units. Each input specifies the workload in the respective unit. No SQL-to-key conversion is implied.
* Logs at steady state use ceil(calls × sample fraction) records per day × kB × retention days. D1 budgets an insertion and a deletion per record, KV assumes expiration. Base data includes any extra retained indexes. Memory is 32 MB per isolate. One database, no other tenants or account consumption. The single D1 cap binds before the account cap.
* kB, MB and GB are decimal. MiB is binary. Assume 100 equal static files, 30 builds and 30 uniform days per month. A fit respects GitHub’s soft bandwidth threshold as a conservative modeling rule. Stock and per-invocation limits have no exhaustion clock. For a saturating periodic quota, exhaustion hours equal period hours × limit / demand.
* Apply the quota multiplier to finite caps only. Zero removes the free envelope. Outside it, a paid price is unknown. The two-band hypothetical transfer charge is min(GB, band) × first rate + max(0, GB − band) × next rate. It is never a provider tariff or invoice. The marginal fee adds one user. Base scenario fee is zero only within reviewed limits. No currency conversion. USD estimates are separate and informational.
* Pareto dominance requires no worse fee, maximum utilization, largest provider share and provider count, plus one strict improvement. Provider count proxies coordination cost. Provider share counts components equally, ignoring correlated subproviders. These proxies do not measure security or performance. Users choose a sorting criterion and can inspect every rejected path. Integer bisection to 100 million users is valid for nonnegative, monotone demands and tariffs. Scaling plots sample 41 points. Computation uses floating point, 14 significant digits at selected boundaries and rounded display values. It is unsuitable for invoices.

## Denied paid counterfactual

The optional USD breakdown calculates a separately sourced Workers Paid standard subtotal from the minimum plus excess requests, CPU milliseconds, D1 rows or KV keys and steady-state storage, and daily AI neurons where applicable. Each row links to its tariff. Monthly pools deduct their allowances once. Daily excess is multiplied by 30. This is full hypothetical demand with no other account traffic, no additional services or taxes and no verification that the paid plan could run the workload. The free-quota stress slider and outages do not change paid prices. The EUR budget and Pareto frontier never select this scenario. Missing, stale or incompatible rate evidence makes the subtotal unknown. A regression test reproduces the [published 15 million request example](https://developers.cloudflare.com/workers/platform/pricing/).
