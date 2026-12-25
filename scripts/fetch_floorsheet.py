"""Fetch today's NEPSE floorsheet and save as data/floorsheet/YYYY-MM-DD.csv.gz
Source: NepseUnofficialApi (github.com/basic-bgnr/NepseUnofficialApi)."""
import csv, gzip, os, sys, time, datetime as dt
from nepse import Nepse

ATTEMPTS = 5
rows = None
for attempt in range(ATTEMPTS):
    try:
        # A fresh client each try: a failed page can leave the old session/token unusable,
        # so retrying with the same client kept failing (all tries on 23 Dec 2026).
        nepse = Nepse()
        nepse.setTLSVerification(False)
        rows = nepse.getFloorSheet()
        break
    except Exception as e:  # nepalstock.com is flaky / may block foreign IPs
        print(f"attempt {attempt + 1} failed: {e!r}")
        if attempt < ATTEMPTS - 1:
            time.sleep(60 * (attempt + 1))  # 1, 2, 3, 4 min: give the server time to recover
if rows is None:
    now = dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)
    if os.path.exists(f"data/floorsheet/{now.date()}.csv.gz") or now.hour < 15 or now.hour >= 23:
        # late (delayed) scheduled runs after NEPSE resets its data, or today's file already saved: nothing to do
        print("floorsheet not available now; skipping"); sys.exit(0)
    try:  # holiday: the market status still shows the last trading day, so there is nothing new to fetch
        as_of = str(Nepse().getMarketStatus().get("asOf") or "")[:10]
    except Exception as e:
        as_of = ""; print(f"market status failed: {e!r}")
    if as_of and as_of < str(now.date()):
        print(f"no trading today (market last open {as_of}); skipping"); sys.exit(0)
    sys.exit(f"Could not fetch floorsheet after {ATTEMPTS} attempts")
if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
    print("No floorsheet rows (holiday or market closed)"); sys.exit(0)

date = str(rows[0].get("businessDate") or dt.date.today())[:10]
keep = ["businessDate", "contractId", "stockSymbol", "buyerMemberId", "sellerMemberId",
        "contractQuantity", "contractRate", "contractAmount", "tradeTime"]
os.makedirs("data/floorsheet", exist_ok=True)
path = f"data/floorsheet/{date}.csv.gz"
with gzip.open(path, "wt", newline="") as f:
    w = csv.DictWriter(f, fieldnames=keep, extrasaction="ignore"); w.writeheader(); w.writerows(rows)
print(f"saved {len(rows)} rows -> {path}")
