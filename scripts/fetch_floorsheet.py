"""Fetch today's NEPSE floorsheet and save as data/floorsheet/YYYY-MM-DD.csv.gz
Source: NepseUnofficialApi (github.com/basic-bgnr/NepseUnofficialApi)."""
import csv, gzip, os, sys, time, datetime as dt
from nepse import Nepse

# NEPSE's floorsheet service often fails for a while and then works (24 Dec: worked on the 3rd try).
# Keep trying for up to BUDGET_MIN minutes instead of a fixed number of tries.
BUDGET_MIN = 22
start = time.time()
rows = None
attempt = 0
while True:
    try:
        # A fresh client each try: a failed page can leave the old session/token unusable,
        # so retrying with the same client kept failing (all tries on 23 Dec 2026).
        nepse = Nepse()
        nepse.setTLSVerification(False)
        rows = nepse.getFloorSheet()
        break
    except Exception as e:  # nepalstock.com is flaky / may block foreign IPs
        attempt += 1
        print(f"attempt {attempt} failed: {e!r}", flush=True)
        if time.time() - start > (BUDGET_MIN - 2) * 60:
            break
        time.sleep(90)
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
    sys.exit(f"Could not fetch floorsheet after {attempt} attempts in {BUDGET_MIN} min")
if not isinstance(rows, list) or not rows or not isinstance(rows[0], dict):
    print("No floorsheet rows (holiday or market closed)"); sys.exit(0)

date = str(rows[0].get("businessDate") or dt.date.today())[:10]
now = dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)
if date == str(now.date()) and now.hour < 15:
    # a late morning catch-up run reached market hours: today's sheet is still partial, don't save it
    print("market still open, floorsheet partial; not saving"); sys.exit(0)
keep = ["businessDate", "contractId", "stockSymbol", "buyerMemberId", "sellerMemberId",
        "contractQuantity", "contractRate", "contractAmount", "tradeTime"]
os.makedirs("data/floorsheet", exist_ok=True)
path = f"data/floorsheet/{date}.csv.gz"
with gzip.open(path, "wt", newline="") as f:
    w = csv.DictWriter(f, fieldnames=keep, extrasaction="ignore"); w.writeheader(); w.writerows(rows)
print(f"saved {len(rows)} rows -> {path}")
