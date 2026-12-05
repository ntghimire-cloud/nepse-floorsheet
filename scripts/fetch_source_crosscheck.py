"""Cross-check public NEPSE fundamentals against independent public source pages.

Sources:
- Merolagani public CompanyDetail pages (same public source used by the existing fetcher)
- NEPSE Alpha public scoreboard widget (server-rendered public page)
- Chukul public Fair Value page (when server-rendered data is available)

ShareSansar SS Pro is subscription-gated; this script deliberately does not log in,
reuse cookies, or access paid endpoints. Public ShareSansar filings/news can be added
only through documented/public pages after their fields and terms are verified.

Output is an audit ledger, not a replacement for company-filed audited statements.
Conflicting values are retained per source; no averaging or silent overwrite.
"""
import csv
import datetime as dt
import html
import os
import re
import sys
import time
import urllib.request
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(__file__))
from merolagani import company

UA = {"User-Agent": "Mozilla/5.0 (compatible; NEPSE-public-source-audit/1.0)"}
OUT = "data/fundamental_crosscheck.csv"
FIELDS = [
    "symbol", "source", "as_of", "period", "eps_reported", "roe_reported",
    "bvps", "eps_ttm", "roe_ttm", "pe_ttm", "pb", "ltp",
    "graham_number", "fair_value_gap_pct", "source_url", "status"
]

def get(url, timeout=40):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.read().decode("utf-8", "replace")

def number(value):
    if value is None:
        return ""
    value = str(value).replace(",", "").replace("%", "").strip()
    if value in ("", "-", "—", "N/A", "None"):
        return ""
    try:
        return f"{float(value):.4f}".rstrip("0").rstrip(".")
    except ValueError:
        return ""

class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self.table, self.row, self.cell = [], None, None, None
    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.table = []
        elif tag == "tr" and self.table is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)
    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join(" ".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.row:
                self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            self.tables.append(self.table)
            self.table = None

def alpha_rows():
    url = "https://nepsealpha.com/widget/scoreboard?mobile_app=1"
    source = get(url)
    parser = Tables()
    parser.feed(source)
    out = []
    for table in parser.tables:
        if not table:
            continue
        header = [re.sub(r"[^a-z0-9]+", "", x.lower()) for x in table[0]]
        if "symbol" not in header:
            continue
        for cells in table[1:]:
            row = dict(zip(header, cells))
            symbol = row.get("symbol", "").strip().upper()
            if not re.fullmatch(r"[A-Z0-9]+", symbol):
                continue
            out.append({
                "symbol": symbol, "source": "NEPSE Alpha public scoreboard",
                "period": row.get("fiscalyear", ""),
                "eps_reported": number(row.get("epsreported")),
                "roe_reported": number(row.get("roereported")),
                "bvps": number(row.get("bookvalue")),
                "eps_ttm": number(row.get("epsttm")),
                "roe_ttm": number(row.get("roettm")),
                "pe_ttm": number(row.get("pettm")),
                "pb": number(row.get("pb")), "ltp": number(row.get("ltp")),
                "source_url": url, "status": "public_page"
            })
    return out

def chukul_rows():
    url = "https://chukul.com/fundamental-desk/fair-value"
    source = get(url)
    parser = Tables()
    parser.feed(source)
    out = []
    for table in parser.tables:
        if not table:
            continue
        header = [re.sub(r"[^a-z0-9]+", "", x.lower()) for x in table[0]]
        if not {"symbol", "grahamnumber"}.issubset(set(header)):
            continue
        for cells in table[1:]:
            row = dict(zip(header, cells))
            symbol = row.get("symbol", "").strip().upper()
            if not re.fullmatch(r"[A-Z0-9]+", symbol):
                continue
            out.append({
                "symbol": symbol, "source": "Chukul public Fair Value",
                "eps_ttm": number(row.get("eps")),
                "bvps": number(row.get("networth")),
                "ltp": number(row.get("close")),
                "graham_number": number(row.get("grahamnumber")),
                "fair_value_gap_pct": number(str(row.get("vsfairvalue", "")).replace("%", "")),
                "source_url": url, "status": "public_page"
            })
    return out

def main():
    today = (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)).date().isoformat()
    symbols = [r["symbol"] for r in csv.DictReader(open("data/companies.csv", encoding="utf-8-sig"))
               if r.get("instrumentType") == "Equity" and r.get("status") == "A"]
    rows = []
    failures = []
    try:
        alpha = alpha_rows()
        for row in alpha:
            row["as_of"] = today
            rows.append(row)
        print(f"NEPSE Alpha public scoreboard: {len(alpha)} rows")
    except Exception as exc:
        failures.append(("NEPSE Alpha", str(exc)))
        print("NEPSE Alpha unavailable:", exc)

    try:
        chukul = chukul_rows()
        for row in chukul:
            row["as_of"] = today
            rows.append(row)
        print(f"Chukul public Fair Value: {len(chukul)} rows")
    except Exception as exc:
        failures.append(("Chukul", str(exc)))
        print("Chukul unavailable or dynamically rendered:", exc)

    # Independent public-page cross-check. Keep source-specific values as separate rows.
    done = 0
    for symbol in symbols:
        try:
            c = company(symbol)
            if any(c.get(k) is not None for k in ("eps", "bvps", "pe", "pbv", "price")):
                rows.append({
                    "symbol": symbol, "source": "Merolagani public CompanyDetail",
                    "as_of": today, "period": f'{c.get("eps_fy", "")} Q{c.get("eps_q", "")}'.strip(),
                    "eps_ttm": number(c.get("eps")), "bvps": number(c.get("bvps")),
                    "pe_ttm": number(c.get("pe")), "pb": number(c.get("pbv")),
                    "ltp": number(c.get("price")),
                    "source_url": f"https://merolagani.com/CompanyDetail.aspx?symbol={symbol}",
                    "status": "public_page"
                })
                done += 1
        except Exception as exc:
            failures.append((symbol, str(exc)))
        time.sleep(0.6)

    os.makedirs("data", exist_ok=True)
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(sorted(rows, key=lambda x: (x.get("symbol", ""), x.get("source", ""))))
    print(f"Merolagani: {done}/{len(symbols)} companies")
    print(f"cross-source rows: {len(rows)}; failures: {len(failures)}")
    for source, error in failures[:20]:
        print("WARN", source, error[:240])

if __name__ == "__main__":
    main()
