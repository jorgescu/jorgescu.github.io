# Experiment registry

Every row was run with the pinned Python environment. In a new directory, `python run.py --out fresh` executes every study, including shared inputs. `python verify.py fresh` compares it against the immutable reference. The manifest contains each question, hypothesis, method, parameters, dataset type, seed, figure, result pointer and limits. Negative controls and discarded candidates are retained.

| ID | Experiment | Sample | Observed result |
|---|---|---|---|
| E01 | Shared shocks | Synthetic | Additive mean 103.1471, GBM mean 103.2231, from 100. |
| E02 | Forbidden foresight | H.10 and controls | Oracle +208.30%, lagged −5.93%. Mutating later observations flips the oracle sign. |
| E03 | Friction | H.10 | Crossover +0.9903% free, −0.3743% baseline, −4.3585% stressed. |
| E04 | Correlation breakdown | H.10 / stress | Equal basket annual SD moves from 1.8122% at ρ=−.45 to 8.7087% at .99. |
| E05 | Diversification | H.10 | Equal 7.6643%, concentrated 7.0479%, HRP 7.5445% annual SD. Concentration alone does not determine variance. |
| E06 | Tail risk | H.10 / synthetic | EUR empirical 99% VaR 2.3448%, normal 2.2887%, historical ES 2.8439%. |
| E07 | Walk-forward | H.10 | 2025 selects 4 steps. 4.1984% vs 11.3673%, difference −7.1689 pp. |
| E08 | Monte Carlo error | Synthetic | At 8,192 paths mean error +0.17762, estimated SE 0.23172. |
| E09 | Factor decay | Synthetic equity panel | One-step Pearson IC −0.00182 for Alpha 9 and +0.01048 for Alpha 10. |
| E10 | Paper ledger | H.10 | Seven development accounts, 336 fills. Whole protocol including annual accounts has 402 fills and 7,540 events. |
| E11 | European options | Modeled | ATM call 9.413403 analytic vs 9.410099 binomial. Recovered IV 0.200000000008. |
| E12 | Evidence chain | H.10 | Eight tool results and 18 original thread records. Universal claim failed in 2023 and 2025. |

[All numerical results](https://jorgescu.github.io/financial/results.json) · [manifest and figures](https://jorgescu.github.io/financial/manifest.json) · [event stream](https://jorgescu.github.io/financial/events.jsonl) · [thread](https://jorgescu.github.io/financial/thread.jsonl). Each result pointer is a JSON Pointer fragment in the downloadable evidence.
