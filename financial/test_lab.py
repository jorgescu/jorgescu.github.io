import unittest
import tempfile
import socket
import ast
from pathlib import Path
from core import ROOT, dataset, np, pd, backtest, Ledger, NAMES, score
from studies import sentinel, traps, rejection_examples
from models import factors, derivatives, stochastic, tails
from acquire import parse
from research import replay
from verify import unpack, check


class Offline(unittest.TestCase):
    def test_dates(self):
        p, nd = dataset()
        self.assertEqual(len(p) + len(nd), 469)
        self.assertEqual(len(parse("<tr><td>6-JAN-17</td><td>1.1234</td></tr>")), 1)

    def test_mutation(self):
        s = dataset()[0].EUR.loc[:"2024"]
        sentinel(s)
        for n in (28, 105, 201, 280):
            for k in NAMES:
                pd.testing.assert_series_equal(
                    score(s, k).iloc[:n], score(s.iloc[:n], k)
                )

    def test_controls(self):
        self.assertEqual(len(traps()), 12)
        self.assertEqual(len(rejection_examples()), 4)

    def test_roundtrips(self):
        g = np.random.default_rng(37)
        for _ in range(500):
            a, b = g.uniform(1, 200, 2)
            q = int(g.integers(1, 40))
            book = Ledger()
            book.fill("buy", q, a, 0.11)
            self.assertAlmostEqual(book.cash + q * a, 9999.89)
            book.fill("sell", -q, b, 0.17)
            self.assertAlmostEqual(book.cash, 10000 + q * (b - a) - 0.28)
            self.assertAlmostEqual(book.realized, book.cash - 10000)
            with self.assertRaises(ValueError):
                book.fill("buy", 1, 1, 0)

    def test_reject(self):
        for q, p, f in [
            (-1, 2, 0),
            (0, 1, 0),
            (2.2, 1, 0),
            (1, 0, 0),
            (1, 20000, 0),
            (1, 1, -1),
            (1, np.nan, 0),
        ]:
            b = Ledger()
            with self.assertRaises(ValueError):
                b.fill("x", q, p, f)
            self.assertEqual((b.units, b.cash, len(b.ids)), (0, 10000, 0))

    def test_engine(self):
        s = dataset()[0].EUR.iloc[:8]
        out = backtest(s, "hold", fee=0, slip=0)
        ref = 10000 + int(8000 / s.iloc[1]) * (s.iloc[-1] - s.iloc[1])
        self.assertAlmostEqual(out["rows"][-1]["nav"], ref)
        self.assertEqual(out["metrics"]["fills"], 2)
        for value in [0, np.nan, -1, np.inf]:
            s = s.copy()
            s.iloc[1] = value
            with self.assertRaises(AssertionError):
                backtest(s, "hold")

    def test_isolation(self):
        for mode in ("live", "broker", "auto", None):
            with self.assertRaises(ValueError):
                backtest(None, "hold", mode=mode)
        with self.assertRaises(PermissionError):
            socket.getaddrinfo("localhost", 80)
        from core import PaperFX

        self.assertFalse(hasattr(PaperFX, "run_backtest"))
        paths = list((ROOT / "vendor").rglob("*.py")) + [
            ROOT / (n + ".py") for n in ("core", "models", "research", "run", "studies")
        ]
        for p in paths:
            for node in ast.walk(ast.parse(p.read_text())):
                names = (
                    [node.module or ""]
                    if isinstance(node, ast.ImportFrom)
                    else [n.name for n in node.names]
                    if isinstance(node, ast.Import)
                    else []
                )
                for name in names:
                    self.assertNotRegex(
                        name,
                        r"(requests|httpx|urllib|socket|broker|connector|trading|subprocess|importlib|loaders)",
                    )
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                    self.assertNotIn(node.func.id, ["exec", "eval", "__import__"])

    def test_tail(self):
        g = np.random.default_rng(35)
        for n in (40, 99, 100, 101, 500, 800):
            tails(g.normal(size=n))
        tails(np.array([0.1] * 35))

    def test_price(self):
        derivatives()

    def test_factor(self):
        factors()

    def test_stochastic(self):
        self.assertEqual(stochastic(), stochastic())

    def test_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "proof"
            unpack(base)
            self.assertEqual(len(replay(base / "thread.jsonl")), 18)
            (base / "h10.csv").write_text("=unsafe")
            with self.assertRaises(AssertionError):
                check(base)
            with self.assertRaises(AssertionError):
                dataset(base / "h10.csv")
