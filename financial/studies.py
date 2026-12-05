"""Time-ordered selection, sensitivity analysis and negative controls."""

from core import NAMES, N0, np, pd, backtest, score


def sentinel(s):
    i = len(s) // 2
    change = s.copy()
    change.iloc[i + 1 :] *= np.linspace(1.5, 0.7, len(s) - i - 1)
    change.iloc[i + 2] = change.iloc[i + 1] * (
        0.8 if s.iloc[i + 2] > s.iloc[i + 1] else 1.2
    )
    for name in NAMES:
        pd.testing.assert_series_equal(
            score(change, name).iloc[: i + 1], score(s, name).iloc[: i + 1]
        )
    a, b = [score(v, "oracle").iloc[i] for v in (s, change)]
    assert (a > 0) != (b > 0)
    return dict(cut=str(s.index[i].date()), checked=list(NAMES), before=a, after=b)


def traps():
    """Paired scalar counterexamples. Return values use fractions unless indicated."""
    rows = []

    def pair(name, why, bad, good):
        assert abs(bad - good) > 1e-8
        rows.append(dict(name=name, why=why, bad=bad, corrected=good, delta=bad - good))

    r = np.array([0.05, 0.12, -1])
    pair(
        "Survivorship",
        "Dropping a wiped-out asset erases its loss.",
        r[:2].mean(),
        r.mean(),
    )
    pair(
        "Selection",
        "Picking the best realized return inflates a basket estimate.",
        max(r),
        r.mean(),
    )
    a = np.array([1, 3, 20])
    pair(
        "Feature leakage",
        "Centering the second observation with the future outlier changes its score.",
        a[1] - a.mean(),
        a[1] - a[:2].mean(),
    )
    err = np.array([[0, 4], [1, 1]])
    j = np.argmin(err[:, 0])
    pair(
        "Overfitting",
        "The best train error understates the frozen candidate’s validation error.",
        int(err[j, 0]),
        int(err[j, 1]),
    )
    ps = [0.02, 0.42, 0.31, 0.06, 0.8]
    pair(
        "Multiple testing",
        "Five searches cost five tests under Bonferroni.",
        min(ps),
        min(1, len(ps) * min(ps)),
    )
    pair(
        "Optional stopping",
        "Reporting the smallest p after peeking departs from the declared final look.",
        min(ps),
        ps[-1],
    )
    pair(
        "Regime dependence",
        "Dropping a losing regime inflates the pooled mean.",
        0.2,
        np.mean([0.2, -0.22]),
    )
    pair(
        "Omitted costs",
        "Two 0.1% fees change round-trip wealth.",
        1.001 - 1,
        1.001 * 0.999 / 1.001 - 1,
    )
    pair(
        "Annualization",
        "Weekly volatility scaled as if sampled daily.",
        0.02 * 252**0.5,
        0.02 * 52**0.5,
    )
    pair("Split", "A 2-for-1 split doubles units.", 51 / 100 - 1, 2 * 51 / 100 - 1)
    pair(
        "Stale quote",
        "A missing mark must block a fill (fill count).",
        int(np.isfinite(100)),
        int(np.isfinite(np.nan)),
    )
    pair(
        "Execution lag",
        "Entering at the decision close captures a gap to the next fill.",
        110 / 100 - 1,
        110 / 108 - 1,
    )
    return rows


def bootstrap(runs):
    # Shared circular blocks preserve local time dependence and cross-strategy pairing.
    gaps = []
    for run in runs.values():
        nav = [N0] + [r["nav"] for r in run["rows"]]
        gaps.append(np.diff(np.log(nav)))
    d = np.stack(gaps, axis=1)
    d -= d[:, [0]].copy()
    rng = np.random.default_rng(35)
    n = len(d)
    indices = (
        (rng.integers(n, size=(1000, (n + 7) // 8, 1)) + np.arange(8)) % n
    ).reshape(1000, -1)[:, :n]
    means = d[indices].mean(axis=1)
    avg = d.mean(axis=0)
    radius = np.quantile(abs(means - avg).max(axis=1), 0.95)
    return {
        k: dict(mean=v, lower=v - radius, upper=v + radius)
        for k, v in zip(runs, avg)
        if k != "hold"
    }


def wf(s):
    folds = []
    for y in range(2021, 2026):
        train = s[s.index.year <= y - 2].iloc[:-1]
        val = s[s.index.year <= y - 1].iloc[:-1]
        end = s[s.index.year <= y]

        def rank(sample, ws, start):
            return sorted(
                [
                    [w, backtest(sample, "mom", w, start=start)["metrics"]["net"]]
                    for w in ws
                ],
                key=lambda a: (-a[1], a[0]),
            )

        training = rank(train, [4, 8, 16, 26], 0)
        validation = rank(
            val, [v[0] for v in training[:2]], int(sum(val.index.year < y - 1))
        )
        w = validation[0][0]
        start = int(sum(end.index.year < y))
        assert val.index[-1] + pd.Timedelta(days=6) < end.index[start]
        chosen = backtest(end, "mom", w, start=start)
        baseline = backtest(end, "hold", start=start)
        folds.append(
            dict(
                year=y,
                training=training,
                validation=validation,
                window=w,
                train_end=str(train.index[-1].date()),
                validation_end=str(val.index[-1].date()),
                selected=chosen,
                benchmark=baseline,
                excess=chosen["metrics"]["net"] - baseline["metrics"]["net"],
            )
        )
    return folds


def regime_means(runs, network):
    byday = {r["date"]: r["fused"] for r in network}

    def measure(rows, k):
        r = [
            b["nav"] / a["nav"] - 1
            for a, b in zip(rows, rows[1:])
            if byday.get(a["source"]) == k
        ]
        return dict(n=len(r), mean=np.mean(r))

    return {
        key: {name: measure(v["rows"], i) for i, name in enumerate(["open", "fused"])}
        for key, v in runs.items()
    }


def rejection_examples():
    from core import Ledger

    book = Ledger()
    book.fill("A", 1, 100, 0)
    result = []
    for name, oid, status in [
        ("Duplicate", "A", "valid"),
        ("No mark", "B", "missing"),
        ("Suspension", "B", "suspended"),
        ("Corporate action", "B", "unresolved"),
    ]:
        try:
            book.fill(oid, -1, 100, 0, status)
        except ValueError as error:
            result.append(dict(case=name, order=oid, status=status, result=str(error)))
        else:
            raise AssertionError("Invalid order accepted")
        assert book.cash == 9900 and book.units == 1
    return result
