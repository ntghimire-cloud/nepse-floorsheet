"""Official NEPSE index and sub-index daily OHLCV history (merolagani chart feed) -> data/index_hist/<NAME>.csv"""
import csv, os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from merolagani import chart
# file name -> candidate merolagani symbols (first that returns data wins)
NAMES = {'NEPSE': ['NEPSE'], 'SENSITIVE': ['SENSITIVE'], 'FLOAT': ['FLOAT'], 'BANKING': ['BANKING'], 'FINANCE': ['FINANCE'],
         'HYDROPOWER': ['HYDROPOWER'], 'INVESTMENT': ['INVESTMENT'], 'MICROFINANCE': ['MICROFINANCE'], 'OTHERS': ['OTHERS'], 'TRADING': ['TRADING'],
         'DEVBANK': ['DEVBANK', 'DEVELOPMENT BANK', 'DEVELOPMENTBANK', 'DEVBANKIND'], 'HOTELS': ['HOTELS', 'HOTEL', 'HOTELTOURISM', 'HOTELS AND TOURISM'],
         'LIFEINSU': ['LIFEINSU', 'LIFE INSURANCE', 'LIFEINSURANCE', 'LIFE'], 'NONLIFEINSU': ['NONLIFEINSU', 'NONLIFE INSURANCE', 'NON LIFE INSURANCE', 'NON-LIFE INSURANCE', 'NONLIFEINSURANCE', 'NONLIFE', 'NONLIFEINS', 'NON LIFE INSU', 'INSURANCE'],
         'MANUFACTURE': ['MANUFACTURE', 'MANUFACUTRE', 'MANUFACTURING', 'MANUFACTURING AND PROCESSING', 'MANUFACTURING & PROCESSING', 'MANUFACTURE AND PROCESSING', 'MANU.& PRO.', 'MANUFACTURING PROCESSING', 'MANUFACT'], 'MUTUAL': ['MUTUAL', 'MUTUAL FUND', 'MUTUALFUND']}
os.makedirs('data/index_hist', exist_ok=True)
ok = 0
for nm, cands in NAMES.items():
    rows = []
    for c in cands:
        try: rows = chart(c, start=1483228800)  # 2017-01-01
        except Exception as e: print(nm, c, 'failed', e); rows = []
        if len(rows) >= 100: break
        time.sleep(0.3)
    if len(rows) < 100: print(nm, 'no data'); continue
    with open(f'data/index_hist/{nm}.csv', 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['date', 'open', 'high', 'low', 'close', 'volume']); w.writerows(rows)
    ok += 1; print(nm, len(rows), rows[0][0], rows[-1][0]); time.sleep(0.5)
print('saved', ok)
# help find names that still fail: print merolagani's index list once
missing = [nm for nm in NAMES if not os.path.exists(f'data/index_hist/{nm}.csv')]
if missing:
    try:
        from merolagani import get, _text
        t = _text(get('https://merolagani.com/Indices.aspx'))
        for kw in ['nsurance', 'anufactur']:
            i = t.find(kw); print('index list near', kw, ':', t[max(0, i - 200):i + 200] if i >= 0 else 'not found')
    except Exception as e: print('index list failed', e)
