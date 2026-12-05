"""Optional public-source check. No mutation of the research snapshot."""

import datetime as dt
from html.parser import HTMLParser
import json
from urllib.request import urlopen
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
    for name in ("eu", "uk", "al"):
        url = "https://www.federalreserve.gov/releases/h10/hist/dat00_" + name + ".htm"
        with urlopen(url, timeout=30) as f:
            prices.append(parse(f.read(5_000_000).decode("utf-8", errors="replace")))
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
