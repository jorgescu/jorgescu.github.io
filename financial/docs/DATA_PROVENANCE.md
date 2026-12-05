# Historical observations

**H10-FRI-V1.** The source is the [Board of Governors](https://www.federalreserve.gov/releases/h10/hist/). The numeric series used here are the Board's [euro](https://www.federalreserve.gov/releases/h10/hist/dat00_eu.htm), [pound](https://www.federalreserve.gov/releases/h10/hist/dat00_uk.htm) and [Australian dollar](https://www.federalreserve.gov/releases/h10/hist/dat00_al.htm) tables. These are daily noon buying rates in New York, in USD per foreign unit. The [Board's reuse notice](https://www.federalreserve.gov/disclaimer.htm) permits distribution of its public-domain material. Only the Board's numerical observations are redistributed. No third-party artwork, benchmark or commercial feed is included.

[protocol.json](../protocol.json) records the source URLs, UTC retrieval time, transformation, public-domain notice, market, currency, timezone, missing-data policy and exact SHA-256. The shipped CSV retains all 469 Fridays from 2017-01-06 through 2025-12-26 and the eleven aligned ND rows. There are 458 complete observations, including 407 through 2024. No padding, splitting, adjusted closes, inversion, holiday interpolation or forward fills enter a backtest. The three asset columns are quote units of currencies, with no stock corporate actions.

| Time | Meaning in this study |
|---|---|
| Observation | Noon Friday in America/New_York, DST-aware. |
| Publication | [H.10 schedule](https://www.federalreserve.gov/releases/h10/) is normally Monday at 16:15 for the previous business week, moving to the next business day on federal holidays. Individual releases were not independently timestamped. |
| Availability | Model assumption of following Wednesday at 18:00 New York. The next valid Friday is strictly later. |
| Execution | Simulated noon reference proxy on that later Friday. The simulated venue can size at that mark. It is never a signal feature for the same execution. |
| Retrieval and revision | Retrieval time is recorded. Exact per-observation revisions and historical vintages are unknown. This is a retrospective snapshot. |

`python acquire.py` compares a fresh download byte-for-byte; it never replaces the snapshot. For a real revision create a new dataset ID, document differences, refreeze the protocol and preserve this release. `python -m unittest test_lab.Offline.test_dates` is the network-free validation. No CSV upload or arbitrary file import is exposed in the public application. The CSV export is the vetted numeric snapshot with fixed headers and ND tokens only.
