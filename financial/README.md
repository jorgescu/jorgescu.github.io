# Financial & Stochastic Observability

Three instruments for inspecting simulated execution, uncertainty and evidence. **SIMULATION ONLY — NO REAL MONEY.**

| Instrument | Start with this question | Evidence |
|---|---|---|
| [Quant Lab](https://jorgescu.github.io/financial/quant-lab/) | On 19 March 2021, why did the crossover sell 7,109 virtual EUR? Step back, inspect the input window, then change fee and momentum assumptions in What if. | [Architecture](docs/ARCHITECTURE.md) · [Ledger](docs/PAPER_TRADING.md) |
| [Risk Atlas](https://jorgescu.github.io/financial/risk-atlas/) | What changes when you increase volatility but keep every shock fixed? Compare a model interval with uncertainty in an estimated mean. | [Models](docs/RISK_MODELS.md) · [Mathematics](docs/MATHEMATICAL_FOUNDATIONS.md) |
| [Market Intelligence Lab](https://jorgescu.github.io/financial/market-intelligence-lab/) | Follow two counterexamples to a universal claim about momentum. Change the review criterion to see how easily a conclusion can move. | [Experiments](docs/EXPERIMENTS.md) · [Recorded thread](reference/thread.jsonl) |

![Quant Lab at the March 2021 exit](docs/quant-lab.webp)
![Risk Atlas with the default GBM field](docs/risk-atlas.webp)
![Market Intelligence Lab with the failed claim selected](docs/market-intelligence-lab.webp)

## Reproduce

Use Python 3.12 and Node 24. From this repository's root run the following in a fresh checkout. Wheel installation needs network access once or a prefilled wheelhouse. No tokens, market-data accounts or models.

```sh
cd financial
python -m venv .venv
. .venv/bin/activate
python -m pip install --only-binary=:all: -r requirements.txt
python -m unittest -v
python run.py --out fresh
python verify.py fresh
python build.py public
node tests.js public
python -m http.server 8000 --bind 127.0.0.1 --directory public
```

Open [the local Quant Lab](http://127.0.0.1:8000/quant-lab/). The other two labs are in its navigation. `fresh` and `public` must be new paths. To inspect the checked-in evidence alone, Python's standard library suffices for `python build.py public`.

## Read the evidence

[Registry](https://jorgescu.github.io/financial/manifest.json) · [observations and release assumptions](docs/DATA_PROVENANCE.md) · [upstream pin and extraction](docs/VIBE_TRADING_INTEGRATION.md) · [verification](docs/VERIFICATION.md) · [reproducibility](docs/REPRODUCIBILITY.md) · [security](docs/SECURITY.md) · [scope and remaining work](docs/LIMITATIONS.md) · [ecosystem inventory](docs/ECOSYSTEM.md) · [third-party notices](THIRD_PARTY_NOTICES.md).

The selected momentum rule earned 4.20% in the 2025 paper holdout. Holding under the same assumptions earned 11.37%. The investigation therefore records a failed hypothesis. The weekly H.10 reference is a valuation proxy. Neither number establishes that anyone could have realized those returns.
