"""Probe which historical data sources are reachable from GitHub Actions (printed only)."""
import json, re, traceback, urllib.request
from nepse import Nepse
n = Nepse(); n.setTLSVerification(False)
def show(name, f):
    try:
        r = f(); s = r if not isinstance(r, list) else (r[:2] + ['...'] + r[-2:] if len(r) > 4 else r)
        print(f"== {name}: type={type(r).__name__} len={len(r) if hasattr(r,'__len__') else ''}\n", json.dumps(s, default=str)[:1500])
    except Exception: print(f"== {name} FAILED\n", traceback.format_exc()[-600:])
show('nepse_index_graph', n.getDailyNepseIndexGraph)
show('sensitive_graph', n.getDailySensitiveIndexGraph)
show('bank_subindex_graph', n.getDailyBankSubindexGraph)
show('hydro_subindex_graph', n.getDailyHydroSubindexGraph)
show('company_details NABIL', lambda: n.getCompanyDetails('NABIL'))
show('price_history 2018-01-03', lambda: n.getPriceVolumeHistory('2018-01-03'))
show('price_history 2021-06-01', lambda: n.getPriceVolumeHistory('2021-06-01'))
show('company_pv_history NABIL', lambda: n.getCompanyPriceVolumeHistory('NABIL', '2018-01-01', '2018-03-01'))
show('floorsheet now', lambda: n.getFloorSheet())
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    return urllib.request.urlopen(req, timeout=40).read().decode('utf-8', 'ignore')
for url in ['https://merolagani.com/CompanyDetail.aspx?symbol=NABIL', 'https://www.sharesansar.com/company/nabil']:
    try:
        h = get(url); t = re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>', ' ', h); t = re.sub(r'<[^>]+>', ' ', t); t = re.sub(r'\s+', ' ', t)
        print('==', url, len(h))
        for kw in ['EPS', 'P/E', 'Book Value', 'PBV', 'Dividend', 'Bonus', 'Shares Outstanding', 'Market Capitalization']:
            i = t.find(kw); print('  ', kw, '->', t[i:i+160] if i >= 0 else 'NOT FOUND')
    except Exception as e: print('==', url, 'FAILED', e)
