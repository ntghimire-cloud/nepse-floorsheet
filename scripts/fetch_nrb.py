"""NRB Bank Supervision Department — "Key Financial Indicators of Commercial Banks" (monthly, official, free):
bank-wise CAR and NPL → data/nrb_banks.csv (symbol, as_of, car, npl, ccar, net_npl, source).
Tries the newest monthly page (nrb.org.np/bsd/<FY>-mid-<month>-<year>/), falls back up to 6 months.
Usage: python scripts/fetch_nrb.py [--debug]"""
import re, sys, csv, os, subprocess, datetime as dt, urllib.request
DEBUG = '--debug' in sys.argv
UA = {'User-Agent': 'Mozilla/5.0 (personal research; ntghimire-cloud)'}
BANKS = [('Nepal Bank', 'NBL'), ('Agriculture Development', 'ADBL'), ('Nabil', 'NABIL'), ('Investment Mega', 'NIMB'), ('Standard Chartered', 'SCB'),
         ('Himalayan', 'HBL'), ('SBI', 'SBI'), ('Everest', 'EBL'), ('NIC Asia', 'NICA'), ('Machhapuchchhre', 'MBL'), ('Machhapuchhre', 'MBL'), ('Kumari', 'KBL'),
         ('Laxmi Sunrise', 'LSL'), ('Siddhartha', 'SBL'), ('Global IME', 'GBIME'), ('Citizens', 'CZBIL'), ('Prime Commercial', 'PCBL'), ('NMB', 'NMB'),
         ('Prabhu', 'PRVU'), ('Sanima', 'SANIMA')]
MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read(), r.headers.get('Content-Type', '')
def to_text(b, ct):
    if b[:4] == b'%PDF' or 'pdf' in ct:
        open('/tmp/nrb.pdf', 'wb').write(b); return subprocess.run(['pdftotext', '-layout', '/tmp/nrb.pdf', '-'], capture_output=True, text=True).stdout
    h = b.decode('utf8', 'ignore')
    pdf = re.findall(r'href="([^"]+\.pdf)"', h) + re.findall(r'src="([^"]+\.pdf)"', h)
    if pdf:
        u = pdf[0] if pdf[0].startswith('http') else 'https://www.nrb.org.np' + pdf[0]
        if DEBUG: print('pdf link', u)
        b2, ct2 = get(u); return to_text(b2, ct2)
    return re.sub(r'<[^>]+>', ' ', h)
today = dt.date.today(); text = slug = None
for back in range(0, 7):
    y, m = today.year, today.month - back
    while m <= 0: m += 12; y -= 1
    st = y + 57 if m >= 8 else y + 56                      # Nepali FY start year (FY runs mid-July → mid-July)
    cands = [f'{a}-{str(a + 1)[2:]}-mid-{MON[m - 1]}-{y}' for a in (st, st - 1)]   # NRB slugs are occasionally one year off
    for s in cands:
        u = f'https://www.nrb.org.np/bsd/{s}/'
        try: b, ct = get(u)
        except Exception as e:
            if DEBUG: print('miss', u, e)
            continue
        t = to_text(b, ct)
        if 'Nabil' in t and 'NPL' in t: text, slug = t, s; break
    if text: break
if not text: print('NRB: no page found'); sys.exit(0)
if DEBUG: print('slug', slug); print('\n'.join(text.splitlines()[:80]))
# header: the number of numeric columns before CAR and NPL is read from the Grand Total row structure printed in debug runs.
num = re.compile(r'-?[\d,]+\.\d+|-?[\d,]{4,}')
out = []
for line in text.splitlines():
    for name, sym in BANKS:
        if name.lower() in line.lower() and sym not in [o['symbol'] for o in out]:
            v = [float(x.replace(',', '')) for x in num.findall(line.split(name)[-1])]
            if DEBUG: print(sym, v)
            if len(v) >= 14: out.append({'symbol': sym, 'vals': v})
            break
# column order on the NRB table (checked 2026-12-05): 0 core cap, 1 total cap fund, 2 CCAR, 3 CAR, 4–7 deposits/loans, 8 CD, 9 net liquidity,
# 10 SLR, 11 base rate, 12 spread, 13 NPL, 14 net NPL
asof = slug.split('mid-', 1)[1]
rows = [{'symbol': o['symbol'], 'as_of': asof, 'car': o['vals'][3], 'ccar': o['vals'][2], 'npl': o['vals'][13], 'net_npl': o['vals'][14],
         'source': f'https://www.nrb.org.np/bsd/{slug}/'} for o in out if 5 < o['vals'][3] < 40 and 0 <= o['vals'][13] < 60]
if len(rows) >= 15:
    with open('data/nrb_banks.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['symbol', 'as_of', 'car', 'ccar', 'npl', 'net_npl', 'source']); w.writeheader(); w.writerows(rows)
print('NRB banks parsed', len(out), 'written', len(rows), slug)
