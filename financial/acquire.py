"""Optional public-source check. No mutation of the research snapshot."""

import datetime as dt
from html.parser import HTMLParser
import json
from urllib.request import urlopen, Request
from urllib.error import URLError
import csv
import io
import re
from artifacts import sha, ROOT


class Cells(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text = []

    def handle_data(self, s):
        if s.strip():
            self.text.append(s.strip())


def parse(html):
    p = Cells()
    p.feed(html)
    out = {}
    for a, b in zip(p.text, p.text[1:]):
        if re.fullmatch(r"\d{1,2}-[A-Za-z]{3}-\d{2}", a):
            day = dt.datetime.strptime(a, "%d-%b-%y").date()
            if 2017 <= day.year <= 2025 and day.weekday() == 4:
                if day in out or not re.fullmatch(r"ND|\d+\.\d{4}", b):
                    raise ValueError((day, b))
                out[day] = b
    return out


if __name__ == "__main__":
    p = json.loads((ROOT / "protocol.json").read_text())
    prices = []
    for name, series in zip(
        ("eu", "uk", "al"), ("DEXUSEU", "DEXUSUK", "DEXUSAL"), strict=True
    ):
        url = "https://www.federalreserve.gov/releases/h10/hist/dat00_" + name + ".htm"
        try:
            with urlopen(
                Request(
                    url,
                    headers={
                        "User-Agent": "Inspectable-Systems/1.0 (public H.10 reproducibility check)"
                    },
                ),
                timeout=30,
            ) as f:
                prices.append(
                    parse(f.read(5_000_000).decode("utf-8", errors="replace"))
                )
            print("Checked Board", name)
        except URLError as exc:
            print(
                "Board request failed:",
                exc,
                "; verifying the same series through FRED.",
            )
            url = (
                "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
                + series
                + "&cosd=2017-01-01&coed=2025-12-31"
            )
            with urlopen(url, timeout=45) as f:
                data = csv.reader(io.StringIO(f.read(500000).decode("utf-8-sig")))
                header = next(data)
                assert header[-1] == series, header
                out = {}
                for day, raw in data:
                    date = dt.date.fromisoformat(day)
                    if 2017 <= date.year <= 2025 and date.weekday() == 4:
                        assert date not in out
                        out[date] = "ND" if raw in ("", ".") else f"{float(raw):.4f}"
                prices.append(out)
            print("Checked Board series via FRED", series)
    lines = ["date,EUR,GBP,AUD"]
    for date in sorted(prices[0]):
        lines.append(",".join([str(date)] + [a[date] for a in prices]))
    b = ("\n".join(lines) + "\n").encode()
    if (
        len(lines) != 470
        or b != (ROOT / "h10.csv").read_bytes()
        or sha(ROOT / "h10.csv") != p["sha256"]
    ):
        raise ValueError(
            "Provider changed values or representation. Frozen snapshot preserved."
        )
    print("All 469 rows match the Board source", p["sha256"])
