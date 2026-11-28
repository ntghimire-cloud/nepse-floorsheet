"""Basic fundamentals for all listed equities from merolagani -> data/fundamentals_auto.csv
(EPS annualised for latest quarter, P/E, book value, P/B, shares, market cap, cash and bonus dividend history).
Usage: python scripts/fetch_fundamentals.py [max_symbols]"""
import csv, os, sys, time, json, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
from merolagani import company
lim = int(sys.argv[1]) if len(sys.argv) > 1 else 10**6
syms = [r['symbol'] for r in csv.DictReader(open('data/companies.csv')) if r['instrumentType'] == 'Equity' and r['status'] == 'A']
path = 'data/fundamentals_auto.csv'
F = ['symbol', 'fetched', 'price', 'eps', 'eps_fy', 'eps_q', 'pe', 'bvps', 'pbv', 'shares', 'mcap', 'sector', 'div_hist']
old = {r['symbol']: r for r in csv.DictReader(open(path))} if os.path.exists(path) else {}
today = (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)).date().isoformat()
done = fail = 0
for s in syms[:lim]:
    try: c = company(s)
    except Exception as e: print(s, 'failed', e); fail += 1; continue
    if c.get('eps') is None and c.get('bvps') is None: print(s, 'no figures'); fail += 1; continue
    fys = sorted(set(c['cash']) | set(c['bonus']), reverse=True)
    dh = ';'.join(f"2{fy[:3]}/{fy[5:]}" + ':' + ('+'.join(x for x in [f"{c['cash'][fy]:g}%C" if c['cash'].get(fy) else '', f"{c['bonus'][fy]:g}%B" if c['bonus'].get(fy) else ''] if x) or '0') for fy in fys)
    old[s] = {'symbol': s, 'fetched': today, 'price': c.get('price'), 'eps': c.get('eps'), 'eps_fy': c.get('eps_fy', ''), 'eps_q': c.get('eps_q', ''),
              'pe': c.get('pe'), 'bvps': c.get('bvps'), 'pbv': c.get('pbv'), 'shares': c.get('shares'), 'mcap': c.get('mcap'), 'sector': c.get('sector', ''), 'div_hist': dh}
    done += 1
    if done <= 3: print(json.dumps(old[s]))
    time.sleep(0.8)
with open(path, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=F); w.writeheader(); w.writerows(old[k] for k in sorted(old))
print(f'updated {done}, failed {fail}, total rows {len(old)}')
