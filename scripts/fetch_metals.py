"""Gold & silver data for the dashboard's "सुन–चाँदी" page -> data/metals.json (+ data/metals_np.csv history).
International: Yahoo Finance daily closes (gold GC=F, silver SI=F, dollar index DX-Y.NYB, US 10y yield ^TNX, India Nifty 50 ^NSEI, Brent crude BZ=F), 2 years.
Nifty/Brent feed the "विश्व सन्दर्भ" strip on the आज tab (info only, never used in signals).
Nepal: FENEGOSIDA daily rate per tola (fallback: Kantipur's daily report of the same rate); NRB USD rate (official API).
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
    META[sym] = r['meta'].get('regularMarketPrice')
    return out
META = {}

series = old.get('series', {})
for key, sym in [('gold', 'GC=F'), ('silver', 'SI=F'), ('dxy', 'DX-Y.NYB'), ('us10y', '^TNX'), ('nifty', '^NSEI'), ('brent', 'BZ=F')]:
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

FEN_API = 'https://api.fenegosida.org/api/website/v1/Dashboard/today'   # the federation website's own data feed
def npt_date(iso): return (dt.datetime.fromisoformat(iso[:19]) + dt.timedelta(hours=5, minutes=45)).strftime('%Y-%m-%d')
def fenegosida():
    """Official rates per tola: [(date, gold, silver), ...] for today and yesterday."""
    j = json.loads(get(FEN_API)); g = s = None
    for x in j:
        if '१ तोला' in x['rateType'] and 'सुन' in x['rateType']: g = x
        if '१ तोला' in x['rateType'] and 'चाँदी' in x['rateType']: s = x
    return [(npt_date(g['yestardayDate']), g['yestardayBaseRatePerGram'], s['yestardayBaseRatePerGram']),
            (npt_date(g['todayDate']), g['todayBaseRatePerGram'], s['todayBaseRatePerGram'])]

rows = list(csv.DictReader(open(NPCSV))) if os.path.exists(NPCSV) else []
def put(d, g, sv, src):
    global rows
    if 50000 < g < 2000000 and 300 < sv < 50000:
        rows = sorted([x for x in rows if x['date'] != d] + [{'date': d, 'gold_tola': int(g), 'silver_tola': int(sv), 'source': src}], key=lambda x: x['date'])
try:
    for d, g, sv in fenegosida(): put(d, g, sv, 'FENEGOSIDA')
    print('nepal official', rows[-2:])
except Exception as e: print('FENEGOSIDA api fail', e)
# Fallback: FENEGOSIDA's feed sometimes lags a whole day (e.g. 2026-12-14). Kantipur publishes the federation's rate
# daily; its business page links the article with the numbers in the slug. Used only when the feed lacks today's rate;
# the official feed overwrites the row once it catches up. Sanity-checked against the last official rate.
DEV = str.maketrans('०१२३४५६७८९', '0123456789')
def kantipur(day):
    html = get('https://ekantipur.com/business')
    y, m, d = day.split('-')
    for href in dict.fromkeys(re.findall(rf'/business/{y}/{m}/{d}/[a-z0-9-]*gold[a-z0-9-]*\.html', html)):
        g = re.search(r'gold-rs-(\d{6,7})(?!\d)', href) or re.search(r'rs-(\d{6,7})(?!\d)', href)
        sv = re.search(r'silver-rs-(\d{3,5})(?!\d)', href)
        if not g: continue
        g = int(g.group(1)); sv = int(sv.group(1)) if sv else None
        if sv is None:
            try:
                t = get('https://ekantipur.com' + href).translate(DEV)
                m2 = re.search(r'चाँदी[^0-9]{0,40}रु\s*([0-9,]{3,6})', t); sv = int(m2.group(1).replace(',', '')) if m2 else None
            except Exception as e: print('kantipur article fail', e)
        return g, sv
    return None
try:
    npt = dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45); today = npt.strftime('%Y-%m-%d')
    last = rows[-1] if rows else None
    if last and last['date'] < today and npt.weekday() != 5 and npt.hour * 60 + npt.minute >= 675:
        k = kantipur(today); print('kantipur', k)
        if k and k[0] and abs(k[0] / int(last['gold_tola']) - 1) < 0.08:
            sv = k[1] if k[1] and abs(k[1] / int(last['silver_tola']) - 1) < 0.15 else None
            if sv: put(today, k[0], sv, 'FENEGOSIDA via Kantipur')
except Exception as e: print('kantipur fail', e)
with open(NPCSV, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['date', 'gold_tola', 'silver_tola', 'source']); w.writeheader(); w.writerows(rows)

# Futures/spot basis so the page can compare a live spot price (gold-api.com, CORS-enabled) with the futures closes above
basis = old.get('basis', {})
for key, sym, spot in [('gold', 'GC=F', 'XAU'), ('silver', 'SI=F', 'XAG')]:
    try:
        sp = json.loads(get(f'https://api.gold-api.com/price/{spot}'))['price']
        if META.get(sym) and sp: basis[key] = round(META[sym] / sp, 5); print('basis', key, basis[key])
    except Exception as e: print('spot fail', key, e)

out = {'basis': basis, 'updated': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'series': series, 'npr': npr,
       'nepal': [[x['date'], int(x['gold_tola']), int(x['silver_tola'])] for x in rows[-400:]]}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT)
