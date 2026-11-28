"""Official NEPSE index and sub-index daily OHLCV history (merolagani chart feed) -> data/index_hist/<NAME>.csv"""
import csv, os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from merolagani import chart
NAMES = ['NEPSE', 'SENSITIVE', 'FLOAT', 'SENFLOAT', 'BANKING', 'DEVBANK', 'FINANCE', 'HOTELS', 'HYDROPOWER', 'INVESTMENT',
         'LIFEINSU', 'MANUFACUTRE', 'MANUFACTURE', 'MICROFINANCE', 'MUTUAL', 'NONLIFEINSU', 'OTHERS', 'TRADING']
os.makedirs('data/index_hist', exist_ok=True)
ok = 0
for nm in NAMES:
    try: rows = chart(nm, start=1483228800)  # 2017-01-01
    except Exception as e: print(nm, 'failed', e); continue
    if len(rows) < 100: print(nm, 'no data'); continue
    with open(f'data/index_hist/{nm}.csv', 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['date', 'open', 'high', 'low', 'close', 'volume']); w.writerows(rows)
    ok += 1; print(nm, len(rows), rows[0][0], rows[-1][0]); time.sleep(0.5)
print('saved', ok)
