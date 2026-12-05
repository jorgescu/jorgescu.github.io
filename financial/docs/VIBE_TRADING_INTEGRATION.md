# Pinned upstream integration

Source: [HKUDS/Vibe-Trading](https://github.com/HKUDS/Vibe-Trading/tree/218ed435cdb89316a3432f08c9dd124809e7f5df). Acquired 2026-12-05. Package metadata reports 0.1.20. The selected commit **218ed435cdb89316a3432f08c9dd124809e7f5df** is later than the v0.1.20 tag. Its commit removes the mootdx A-share source. Release notes also describe corrected invalid-bar handling in paper replay, availability and timezone fixes, and the newer kernel session format. Pin changes require rerunning the differential checks. The adapter depends on an internal engine interface and has no guarantee of forward compatibility.

Reviewed the upstream README, CHANGELOG, 0.1.20 release, MIT LICENSE, NOTICE, AGENT_CONTRIBUTOR_GUIDE, dependency declarations, project and CLI/API guides, wiki, [technical report](https://arxiv.org/abs/2611.24845), Risk X-Ray tests, factor metadata and implementation sources. Documentation claims and advertised scale were not adopted as execution evidence.

| Surface | Disposition | Evidence |
|---|---|---|
| Backtest engines | Executed ForexEngine and BaseEngine._execute_bars with one-leverage and nonnegative targets | E03, E07, E10. Base account snapshots and FillRecord objects reconciled. |
| Alpha Zoo | Ran Alpha101 009 and 010 on a compatible synthetic wide close panel | E09. Both definitions and their array operators originate upstream. No claim for all factors. |
| Portfolio Studio | Executed rebalance-execution evidence helper on actual fills and upstream HRP allocation | E10 studio fields and E05 Hierarchical. The full Studio service and proposal UI were not launched. |
| Risk X-Ray | Executed compute_risk_xray with three basket specifications | E05 contains the original report sections. |
| Correlation Regime | Executed edge density and hysteresis on supplied return frames | E05.network. No price-fetch route. |
| Options Lab | Executed shared quantlib Black–Scholes pricing, Greeks and IV functions | E11 differential checks. No quote service. |
| Research Lab | Inspected research and frozen-data semantics. Our own locked walk-forward orchestrator supplies the timeline and ledger controls | E07. No hosted Research Lab session claimed. |
| Data Bridge | Local loader and source registry exist. Generic source selection and fallbacks exceed the offline allowlist | Direct H.10 reader and local hash-locked frame replace the loader. |
| Paper trading | Upstream SQLite paper account supports operational current-day and future settlement relative to creation | Its historical restriction conflicts with the 2017 start. Local ledger replays ForexEngine. No paper server is running. |
| Agent Kernel | Executed run_loop with deterministic host ports, original ThreadLog append, strict read and sequence checks | E12 plus the 18 original JSONL records. No provider, compaction, fork or hidden reasoning simulation. |
| CLI, MCP, API, brokers | Entry points exist. Global tool registries and network/strategy execution are outside this project's boundary | No CLI, API server, MCP server, executions SDK or broker module vendored. |

## Adapter choice

Full package installation would import unnecessary provider, API and broker dependencies. API, MCP and subprocess CLI would add another process and widen the reachable commands. A full fork duplicates unrelated systems. The selected approach vendors a licensed, verifiable Python slice and supplies a cash-fee subclass. Numpy, pandas and scipy implement the numerical dependencies. No upstream repository was changed.

[vendor.json](../vendor.json) maps every copied path to its original Git blob ID and local SHA-256. Null ranges mean byte-identical copies. Other entries list inclusive source lines and any appended text. Selected base-engine definitions omit the general optimizer import, data acquisition and file-serving orchestration. The regime export contains the pure density and hysteresis functions. The optional bottleneck backend is fixed off. The options, risk and factor formulas used here are upstream implementations. The original LICENSE, NOTICE and specific Alpha101 attribution travel with the source. [Details](../THIRD_PARTY_NOTICES.md).
