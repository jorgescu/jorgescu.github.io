"""Analytical controls for the selected Vibe-Trading numerics."""

from core import np, pd, near
from src.quantlib import risk, options, portfolio
from backtest.risk_xray import compute_risk_xray
from backtest.regime import compute_edge_density, detect_regimes
from src.factors.zoo.alpha101 import alpha_009, alpha_010


def stochastic():
    paths = risk.monte_carlo_gbm(100, 0.03, 0.20, 52, 8192, seed=35, steps_per_year=52)
    z = np.random.default_rng(35).standard_normal((8192, 52))
    dx = 0.03 / 52 + 0.2 / 52**0.5 * z
    walk = 100 * (1 + dx.cumsum(1))
    np.testing.assert_allclose(
        paths[:, 1:], 100 * np.exp((dx - 0.02 / 52).cumsum(1)), rtol=1e-12
    )
    truth = 100 * np.exp(0.03)
    conv = []
    for n in [128, 512, 2048, 8192]:
        sample = paths[:n, -1]
        se = sample.std(ddof=1) / np.sqrt(n)
        err = sample.mean() - truth
        assert abs(err) < 5 * se
        conv.append(dict(n=n, mean=sample.mean(), exact=truth, error=err, se=se))
    return dict(
        walk_mean=walk[:, -1].mean(),
        gbm_mean=paths[:, -1].mean(),
        walk0=[100] + walk[0].tolist(),
        gbm0=paths[0].tolist(),
    ), conv


def tails(sample):
    v = risk.historical_var(sample, 0.99)
    es = risk.historical_cvar(sample, 0.99)
    normal = risk.parametric_var(sample, 0.99)
    cut = np.sort(sample)[(len(sample) + 99) // 100 - 1]
    near(v, -cut, 1e-12)
    near(es, -sample[sample <= cut].mean(), 1e-12)
    assert es + 1e-12 >= v
    return dict(n=len(sample), empirical=v, normal=normal, es=es)


def portfolio_study(prices):
    r = prices.pct_change().iloc[1:]
    c = r.cov() * 52
    corr = r.corr().to_numpy()
    s = np.sqrt(np.diag(c))
    severity = []
    for rho in [-0.45, 0, 0.4, 0.75, 0.99]:
        stressed = np.outer(s, s) * (rho + (1 - rho) * np.eye(3))
        vol = np.sqrt(stressed.sum() / 9)
        assert np.linalg.eigvalsh(stressed).min() > 0
        severity.append([rho, vol])
    assert np.all(np.diff([row[1] for row in severity]) > 0)
    ray = {}
    for name, w in [
        ("Equal", np.ones(3) / 3),
        ("Concentrated", np.array([0.9, 0.05, 0.05])),
        ("Hierarchical", portfolio.hierarchical_risk_parity(c).to_numpy()),
    ]:
        near(sum(w), 1, 1e-12)
        assert min(w) >= 0
        report = compute_risk_xray(prices, dict(zip(r.columns, w)), periods_per_year=52)
        vol = (w @ c.to_numpy() @ w) ** 0.5
        near(vol, report["volatility"]["annualized_vol"], 1e-12)
        m = c.to_numpy() @ w / vol
        near((w * m).sum(), vol, 1e-12)
        for row in report["risk_contributions"]["assets"]:
            i = r.columns.get_loc(row["symbol"])
            near(row["risk_contribution"], w[i] * m[i], 1e-12)
        ray[name] = dict(weights=w.tolist(), marginal=m.tolist(), report=report)
    ev = np.linalg.eigvalsh(c)
    assert np.all(ev > 0)
    regime = detect_regimes(compute_edge_density(r, 26))
    network = []
    for i in range(25, len(r)):
        block = r.iloc[i - 25 : i + 1]
        cr = block.corr().to_numpy()
        edges = [cr[0, 1], cr[0, 2], cr[1, 2]]
        # On three vertices the two shortest edges always form a tree.
        network.append(
            dict(
                date=str(block.index[-1].date()),
                rho=edges,
                cov=block.cov().values.tolist(),
                mst=np.argsort(-np.array(edges))[:2].tolist(),
                fused=int(regime.fused.iloc[i]),
                density=regime.smoothed.iloc[i],
            )
        )
    q = r.le(r.quantile(0.05)).astype(float)
    co = q.T @ q / len(q)
    geometry = dict(
        rays=ray,
        vol=s.tolist(),
        mu=(r.mean() * 52).tolist(),
        corr=corr.tolist(),
        cov=c.values.tolist(),
        eigen=ev.tolist(),
        joint5=co.values.tolist(),
        network=network,
    )
    gen = np.random.default_rng(35)
    tail = {
        k: tails(x)
        for k, x in [
            ("H.10 EUR", r.EUR.to_numpy()),
            ("Gaussian", gen.normal(0, 0.01, 10000)),
            ("Student t(4)", 0.01 * gen.standard_t(4, 10000) / 2**0.5),
        ]
    }
    return severity, geometry, tail


def factors():
    rng = np.random.default_rng(35)
    panel = 100 * np.exp(np.cumsum(rng.normal(0, 0.01, (300, 24)), axis=0))
    close = pd.DataFrame(panel)
    scores = {}
    frames = []
    for mod, width in [(alpha_009, 5), (alpha_010, 4)]:
        a = mod.compute(dict(close=close))
        frames.append(a)
        d = close.diff()
        same = (d.rolling(width).min() > 0) | (d.rolling(width).max() < 0)
        ref = d.where(same, -d)
        ref.iloc[:width] = np.nan
        if width == 4:
            ref = ref.rank(axis=1, pct=True)
        np.testing.assert_allclose(a, ref, atol=1e-12)
        decay = []
        for h in [1, 5, 10, 20]:
            # A one-step execution lag. All observations are synthetic and untrained.
            future = close.shift(-h - 1) / close.shift(-1) - 1
            ic = a.corrwith(future, axis=1).dropna()
            rank = a.rank(axis=1).corrwith(future.rank(axis=1), axis=1).dropna()
            decay.append(
                dict(
                    h=h,
                    ic=ic.mean(),
                    rank_ic=rank.mean(),
                    ic_ir=ic.mean() / ic.std(),
                    late_ic=ic.loc[200:].mean(),
                    n=len(ic),
                )
            )
        w = (a.rank(axis=1) > 18) / 6
        scores[mod.ALPHA_ID] = dict(
            formula=mod.__alpha_meta__["formula_latex"],
            decay=decay,
            q=np.nanquantile(a, [0.05, 0.5, 0.95]).tolist(),
            turnover=w.diff().abs().sum(axis=1).iloc[width + 1 :].mean() / 2,
        )
    return dict(scores=scores, cross_ic=frames[0].corrwith(frames[1], axis=1).mean())


def crr(s, k, r, sigma, n=600):
    u = np.exp(sigma / n**0.5)
    p = (np.exp(r / n) - 1 / u) / (u - 1 / u)
    assert 0 < p < 1
    v = np.maximum(s * u ** (2 * np.arange(n + 1) - n) - k, 0)
    for _ in range(n):
        v = (v[1:] * p + v[:-1] * (1 - p)) * np.exp(-r / n)
    return v[0]


def derivatives():
    bs = options.bs_price
    grid = []
    for sig in [0.1, 0.2, 0.3, 0.4, 0.5]:
        for s in range(70, 131, 2):
            call = bs(s, 100, 1, 0.03, sig)
            put = bs(s, 100, 1, 0.03, sig, "put")
            f = s - 100 * np.exp(-0.03)
            near(call - put, f, 1e-10)
            assert max(f, 0) - 1e-10 <= call <= s and max(
                -f, 0
            ) - 1e-10 <= put <= 100 * np.exp(-0.03)
            grid.append(
                dict(
                    s=s,
                    sigma=sig,
                    call=call,
                    put=put,
                    greeks=options.bs_greeks(s, 100, 1, 0.03, sig),
                )
            )
    x = np.array([100.0, 100, 1, 0.03, 0.2])
    call = bs(*x)
    greeks = options.bs_greeks(*x)
    numeric = {}
    for key, idx, h, scale in [
        ("delta", 0, 0.01, 1),
        ("theta", 2, 1e-4, -365),
        ("rho", 3, 1e-5, 100),
        ("vega", 4, 1e-5, 100),
    ]:
        d = np.eye(5)[idx] * h
        numeric[key] = (bs(*(x + d)) - bs(*(x - d))) / (2 * h * scale)
        if idx == 0:
            numeric["gamma"] = (bs(*(x + d)) + bs(*(x - d)) - 2 * call) / h**2
    for key, value in numeric.items():
        near(greeks[key], value, 1e-7)
    tree = crr(100, 100, 0.03, 0.2)
    iv = options.implied_volatility(call, 100, 100, 1, 0.03)
    near(iv, 0.2, 1e-6)
    near(call, tree, 0.01)
    return dict(grid=grid, tree=tree, bs=call, greeks=greeks, fd=numeric, iv=iv)
