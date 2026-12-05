"""Offline adapter and independent, long-only cash ledger."""

from pathlib import Path
from hashlib import sha256
import json
import math
import sys
from collections import defaultdict

ROOT = Path(__file__).resolve().parent
if not __debug__:
    raise RuntimeError("Verification requires assertions")
PIN = "218ed435cdb89316a3432f08c9dd124809e7f5df"
POLICY = "57b045f4be853fecc661455d5c798249aa93de46c57fbb91d23495d12776d806"


def digest(path):
    return sha256(Path(path).read_bytes()).hexdigest()


def isolate(name, args):
    if name.startswith(
        (
            "socket.connect",
            "socket.getaddrinfo",
            "socket.send",
            "socket.bind",
            "subprocess.",
            "os.exec",
            "os.spawn",
            "os.system",
            "os.posix_spawn",
        )
    ):
        raise PermissionError("Offline experiment")


def verify_source():
    assert digest(ROOT / "protocol.json") == POLICY
    assert (
        digest(ROOT / "vendor.json")
        == "8346d66a4273a5edaced21be2f2a565fdd7ade585e3fdb8cc6883b90a881f524"
    )
    v = json.loads((ROOT / "vendor.json").read_bytes())
    assert v["commit"] == PIN
    base = ROOT / "vendor"
    assert set(v["files"]) == {
        str(p.relative_to(base))
        for p in base.rglob("*")
        if p.is_file() and "__pycache__" not in str(p)
    }
    for file, proof in v["files"].items():
        assert digest(base / file) == proof["sha256"], file


verify_source()
import numpy as np
import pandas as pd

sys.addaudithook(isolate)
sys.path.insert(0, str(ROOT / "vendor" / "agent"))
from backtest.engines.forex import ForexEngine
from backtest.rebalance_notes import compute_rebalance_execution_evidence

P = json.loads((ROOT / "protocol.json").read_bytes())
KEY = "EUR/USD"
N0 = P["capital"]
NAMES = {
    "hold": "Buy & hold",
    "sma": "Dual moving average",
    "mom": "Momentum",
    "revert": "Mean reversion",
    "trend": "Trend filter",
    "rsi": "RSI reversion",
    "bands": "Bollinger reversion",
}
RULES = {
    "hold": "Enter after the first observation. Hold units to the end.",
    "sma": "Long when SMA(4) − SMA(16) > 0.",
    "mom": "Long when P / P[t−8] − 1 > 0.",
    "revert": "Long when SMA(8) − P > 0.",
    "trend": "Long when P − SMA(26) > 0.",
    "rsi": "Long when 40 − RSI(14) > 0. Use simple rolling mean gains and losses (Cutler).",
    "bands": "Long below the lower band. Score = SMA(16) − 1.5 × sample SD(16) − P.",
}


def dataset(path=ROOT / "h10.csv"):
    assert digest(path) == P["sha256"], "Unrecognized H.10 snapshot"
    df = pd.read_csv(path, index_col="date", parse_dates=True, na_values=["ND"])
    assert df.index.equals(pd.date_range(*P["coverage"], freq="W-FRI"))
    assert list(df.columns) == ["EUR", "GBP", "AUD"]
    nd = df.isna().all(axis=1)
    x = df.loc[~nd]
    assert nd.sum() == 11 and np.isfinite(x).all().all() and (x > 0).all().all()
    return x, df.index[nd].strftime("%Y-%m-%d").tolist()


def score(s, strategy, window=8):
    if strategy == "hold":
        return s * 0 + 1
    if strategy == "mom":
        return s / s.shift(window) - 1
    if strategy == "oracle":  # deliberately invalid, never used for selection
        return s.shift(-2) / s.shift(-1) - 1
    if strategy == "sma":
        return s.rolling(4).mean() - s.rolling(16).mean()
    if strategy == "revert":
        return s.rolling(8).mean() - s
    if strategy == "trend":
        return s - s.rolling(26).mean()
    if strategy == "bands":
        return s.rolling(16).mean() - 1.5 * s.rolling(16).std() - s
    if strategy == "rsi":
        d = s.diff()
        return 40 - 100 * d.clip(lower=0).rolling(14).sum() / d.abs().rolling(14).sum()
    raise ValueError("Unknown strategy")


def when(date, lag=0):
    return (
        (date + pd.Timedelta(days=lag, hours=18 if lag else 12))
        .tz_localize("America/New_York")
        .isoformat()
    )


class PaperFX(ForexEngine):
    def calc_commission(self, size, price, direction, is_open):
        return size * price * self.config["fee_bps"] / 10000


class Ledger:
    """Atomic all-or-none, integer units. No external transport."""

    def __init__(self):
        self.ids = set()
        self.cash, self.units, self.basis, self.realized = float(N0), 0, 0.0, 0.0

    def fill(self, oid, q, price, fee, status="valid"):
        if status != "valid" or not oid or oid in self.ids:
            raise ValueError("Blocked instrument, missing or duplicate order")
        if not all(math.isfinite(z) for z in (q, price, fee)) or price <= 0 or fee < 0:
            raise ValueError("Invalid price, fee or quantity")
        cash = self.cash - q * price - fee
        if not math.isfinite(cash) or cash < 0 or q != int(q) or not q:
            raise ValueError("Unfunded or invalid size")
        if (q > 0 and self.units) or (q < 0 and self.units != -q):
            raise ValueError("Only enter flat or close in full")
        if q > 0:
            self.basis = q * price + fee
        else:
            self.realized += -q * price - fee - self.basis
            self.basis = 0.0
        self.ids.add(oid)
        self.cash, self.units = cash, self.units + int(q)


def near(a, b, tol=1e-7):
    assert abs(a - b) <= tol, (a, b, tol)


def metrics(rows):
    nav = np.array([N0] + [x["nav"] for x in rows])
    ret = nav[1:] / nav[:-1] - 1
    years = (
        pd.Timestamp(rows[-1]["date"]) - pd.Timestamp(rows[0]["date"])
    ).days / 365.2425
    dd = nav / np.maximum.accumulate(nav) - 1
    funds = [f for r in rows for f in r["fills"]]

    def annual_ratio(d):
        return float(ret.mean() * 52**0.5 / d) if d > 1e-12 else None

    return dict(
        net=nav[-1] / N0 - 1,
        mdd=-dd.min(),
        cagr=(nav[-1] / N0) ** (1 / years) - 1 if years >= 1 else None,
        sharpe=annual_ratio(ret.std(ddof=1)),
        sortino=annual_ratio(np.sqrt(np.mean(np.minimum(ret, 0) ** 2))),
        vol=ret.std(ddof=1) * 52**0.5,
        fees=sum(f["fee"] for f in funds),
        friction=sum(f["slippage"] for f in funds),
        turnover=sum(abs(f["qty"]) * f["price"] for f in funds) / N0,
        exposure=np.mean([x["qty"] * x["mid"] / x["nav"] for x in rows]),
        fills=len(funds),
    )


def backtest(series, strategy, window=8, fee=2, slip=3, start=0, mode="paper"):
    if mode != "paper" or not (
        0 <= fee <= 100 and 0 <= slip <= 100 and 1 <= window <= 52
    ):
        raise ValueError("Paper only. Invalid configuration.")
    assert 0 <= start <= len(series) - 2 and len(series) <= 5000
    assert series.index.is_monotonic_increasing and series.index.is_unique
    assert np.isfinite(series).all() and (series > 0).all()
    assert (series.index.dayofweek == 4).all()
    indicator = score(series, strategy, window).shift(1).iloc[start:]
    prices = series.iloc[start:]
    targets = (indicator > 0).astype(float) * P["entry_weight"]
    en = PaperFX(
        dict(
            initial_cash=N0,
            leverage=1,
            lot_size=100,
            swap_enabled=False,
            spread_pips_override=0,
            slippage_pips=0,
            extra_slippage_bps=slip,
            fee_bps=fee,
        )
    )
    en._execute_bars(
        prices.index,
        {KEY: pd.DataFrame(dict(open=prices, close=prices))},
        prices.to_frame(KEY),
        targets.to_frame(KEY),
        [KEY],
    )
    book = Ledger()
    by_date = defaultdict(list)
    for f in en.fill_records:
        by_date[f.timestamp].append(f)
    rows = []
    peak = N0
    for i, (snap, (day, mid)) in enumerate(
        zip(en.equity_snapshots, prices.items(), strict=True)
    ):
        assert snap.timestamp == day
        ref = series.index[start + i - 1] if start + i else None
        x = float(indicator.iloc[i])
        t = targets.iloc[i]
        # Independently derive required orders and check presence, size, prices and fees.
        plan = []
        if t and not book.units:
            plan.append(int(book.cash * t / (mid * (1 + slip / 10000))))
        if not t and book.units:
            plan.append(-book.units)
        if i == len(prices) - 1 and (remaining := book.units + sum(plan)):
            plan.append(-remaining)
        fills = []
        for j, (q, f) in enumerate(zip(plan, by_date[day], strict=True)):
            assert q == f.signed_quantity and f.symbol == KEY
            near(f.execution_price, mid * (1 + np.sign(q) * slip / 10000), 1e-12)
            near(f.fee, abs(q) * f.execution_price * fee / 10000)
            oid = f"{strategy}-{window}-{fee}-{slip}-{day.date()}-{j}"
            book.fill(oid, q, f.execution_price, f.fee)
            fills.append(
                dict(
                    id=oid,
                    requested=q,
                    qty=q,
                    price=f.execution_price,
                    fee=f.fee,
                    slippage=q * (f.execution_price - mid),
                    reason=f.reason,
                    units=book.units,
                    cash=book.cash,
                )
            )
        value = mid * book.units
        nav = book.cash + value
        floating = value - book.basis
        peak = max(peak, nav)
        near(book.cash, snap.capital)
        near(nav, snap.equity)
        near(nav, N0 + book.realized + floating)
        rows.append(
            dict(
                date=str(day.date()),
                source=str(ref.date()) if ref is not None else None,
                score=x if np.isfinite(x) else None,
                target=t,
                mid=mid,
                qty=book.units,
                cash=book.cash,
                nav=nav,
                realized=book.realized,
                unrealized=floating,
                dd=nav / peak - 1,
                fills=fills,
            )
        )
    assert (
        not book.units
        and len(book.ids) == len(en.fill_records)
        and not en.plan_rejections
    )
    return dict(
        strategy=strategy,
        window=window,
        fee=fee,
        slip=slip,
        mode="paper",
        metrics=metrics(rows),
        rows=rows,
        studio=compute_rebalance_execution_evidence(
            en.fill_records, pd.Series([r["nav"] for r in rows], index=prices.index)
        ),
    )
