"""Regenerate evidence into a fresh directory. Never overwrites a previous investigation."""

import argparse
from pathlib import Path
import sys
import time
from core import NAMES, RULES, P, PIN, backtest, dataset, when, np, pd
from artifacts import package
from models import stochastic, portfolio_study, derivatives, factors
from studies import sentinel, bootstrap, traps, regime_means, rejection_examples
from research import research
import scipy


def run(out):
    start = time.perf_counter()
    out.mkdir(parents=True)
    full, nd = dataset()
    dev = full.loc[:"2024"]
    s = dev.EUR
    runs = {k: backtest(s, k) for k in NAMES}
    d = dict(
        upstream=PIN,
        protocol=P,
        names=NAMES,
        rules=RULES,
        skipped=nd,
        E10=runs,
        observations={
            str(t.date()): dict(rate=p, observed=when(t), available=when(t, 5))
            for t, p in full.EUR.items()
        },
    )
    d["E01"], d["E08"] = stochastic()
    d["E02"] = dict(
        sentinel=sentinel(s),
        lagged=backtest(s, "mom", 1)["metrics"]["net"],
        forbidden=backtest(s, "oracle")["metrics"]["net"],
        traps=traps(),
    )
    levels = [0, 2, 5, 12]
    grid = [
        [backtest(s, "sma", fee=f, slip=b)["metrics"]["net"] for b in levels]
        for f in levels
    ]
    costs = {
        k: [
            backtest(s, k, fee=0, slip=0)["metrics"]["net"],
            v["metrics"]["net"],
            backtest(s, k, fee=8, slip=12)["metrics"]["net"],
        ]
        for k, v in runs.items()
    }
    assert np.all(np.diff(grid, axis=0) < 0) and np.all(np.diff(grid, axis=1) < 0)
    d["E03"] = dict(costs=costs, grid=grid, levels=levels, simultaneous=bootstrap(runs))
    d["E04"], d["E05"], d["E06"] = portfolio_study(dev)
    d["E03"]["regime_means"] = regime_means(runs, d["E05"]["network"])
    d["rejections"] = rejection_examples()
    d["E09"] = factors()
    d["E11"] = derivatives()
    d["E07"], d["E12"] = research(out)
    package(
        out,
        d,
        dict(
            python=sys.version.split()[0],
            numpy=np.__version__,
            pandas=pd.__version__,
            scipy=scipy.__version__,
            platform=sys.platform,
            study_seconds=round(time.perf_counter() - start, 3),
        ),
    )
    print("Verified E01–E12. Holdout excess", d["E07"][-1]["excess"])
    return d


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--out", type=Path, required=True)
    run(a.parse_args().out)
