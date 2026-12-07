"""Gold & silver data for the dashboard's "सुन–चाँदी" page -> data/metals.json (+ data/metals_np.csv history).
International: Yahoo Finance daily closes (gold GC=F, silver SI=F, dollar index DX-Y.NYB, US 10y yield ^TNX), 2 years.
Nepal: FENEGOSIDA daily rate per tola (fallback hamropatro); NRB USD rate (official API).
Stdlib only. Every source is optional: a failure keeps the previous values. Usage: python scripts/fetch_metals.py"""
import json, os, re, csv, datetime as dt, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (personal research; ntghimire-cloud)'}
OUT, NPCSV = 'data/metals.json', 'data/metals_np.csv'
old = json.load(open(OUT)) if os.path.exists(OUT) else {}

def get(u, t=40):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t) as r:
        return r.read().decode('utf8', 'ignore')

def yahoo(sym):
    j = json.loads(get(f'https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=2y&interval=1d'))
    r = j['chart']['result'][0]
    out = []
    for ts, c in zip(r['timestamp'], r['indicators']['quote'][0]['close']):
        if c is not None:
            out.append([dt.datetime.utcfromtimestamp(ts).strftime('%Y-%m-%d'), round(c, 3)])
    return out

series = old.get('series', {})
for key, sym in [('gold', 'GC=F'), ('silver', 'SI=F'), ('dxy', 'DX-Y.NYB'), ('us10y', '^TNX')]:
    try:
        s = yahoo(sym)
        if len(s) > 50: series[key] = s; print(key, len(s), s[-1])
    except Exception as e: print('yahoo fail', key, e)

# NRB official USD rate
npr = old.get('npr')
try:
    today = dt.date.today()
    j = json.loads(get(f'https://www.nrb.org.np/api/forex/v1/rates?page=1&per_page=10&from={today - dt.timedelta(days=10)}&to={today}'))
    days = sorted(j['data']['payload'], key=lambda p: p['date'])
    for d in reversed(days):
        usd = [r for r in d['rates'] if r['currency']['iso3'] == 'USD']
        if usd:
            npr = {'date': d['date'], 'buy': float(usd[0]['buy']), 'sell': float(usd[0]['sell'])}; break
    print('npr', npr)
except Exception as e: print('nrb fail', e)

def num(s): return float(s.replace(',', ''))

def nepal_rate():
    text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', get('https://www.fenegosida.org/')))
    g = re.search(r'FINE\s*GOLD[^0-9]{0,200}?(?:1\s*tola|tola)[^0-9]{0,60}?([\d,]{6,9})', text, re.I)
    s = re.search(r'SILVER[^0-9]{0,200}?(?:1\s*tola|tola)[^0-9]{0,60}?([\d,]{3,6})', text, re.I)
    if g and s: return num(g.group(1)), num(s.group(1)), 'FENEGOSIDA'
    text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', get('https://www.hamropatro.com/gold')))
    g = re.search(r'Hallmark[^0-9]{0,40}?tola[^0-9]{0,30}?([\d,]{6,9})', text, re.I)
    s = re.search(r'Silver[^0-9]{0,40}?tola[^0-9]{0,30}?([\d,]{3,6})', text, re.I)
    if g and s: return num(g.group(1)), num(s.group(1)), 'hamropatro'
    return None

rows = list(csv.DictReader(open(NPCSV))) if os.path.exists(NPCSV) else []
try:
    r = nepal_rate()
    if r and 50000 < r[0] < 2000000 and 300 < r[1] < 50000:
        d = dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)
        ds = d.strftime('%Y-%m-%d')
        rows = [x for x in rows if x['date'] != ds] + [{'date': ds, 'gold_tola': int(r[0]), 'silver_tola': int(r[1]), 'source': r[2]}]
        with open(NPCSV, 'w', newline='') as f:
            w = csv.DictWriter(f, fieldnames=['date', 'gold_tola', 'silver_tola', 'source']); w.writeheader(); w.writerows(rows)
        print('nepal', rows[-1])
    else: print('nepal rate not parsed', r)
except Exception as e: print('nepal fail', e)

out = {'updated': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'series': series, 'npr': npr,
       'nepal': [[x['date'], int(x['gold_tola']), int(x['silver_tola'])] for x in rows[-400:]]}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT)
