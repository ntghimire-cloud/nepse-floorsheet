"""Near-live NEPSE snapshot during market hours -> data/live.json (read by docs/live.js from raw.githubusercontent.com).
Uses the same NepseUnofficialApi as the daily scripts. Run by .github/workflows/live.yml every ~15 min, Sun-Thu 11:00-15:15 NPT."""
import json, datetime as dt
from nepse import Nepse

n = Nepse(); n.setTLSVerification(False)
now = (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=45)).strftime('%Y-%m-%d %H:%M')
out = {'at': now}

def first(d, *keys):
    for k in keys:
        if isinstance(d, dict) and d.get(k) is not None: return d[k]
    return None

def call(name, *a):
    f = getattr(n, name, None)
    if not f: print('no method', name); return None
    try: return f(*a)
    except Exception as e: print('fail', name, e); return None

st = call('getMarketStatus')
if st: out['status'] = first(st, 'isOpen', 'status'); out['asOf'] = first(st, 'asOf'); print('status', st)

idx = call('getNepseIndex')
if idx:
    print('index sample', idx[:1] if isinstance(idx, list) else idx)
    out['index'] = [{'name': first(x, 'index', 'indexName'), 'close': first(x, 'currentValue', 'close'), 'chg': first(x, 'change'),
                     'pct': first(x, 'perChange', 'percentageChange')} for x in (idx if isinstance(idx, list) else [idx])]
sub = call('getNepseSubIndices')
if sub:
    out['sub'] = [{'name': first(x, 'index', 'indexName'), 'close': first(x, 'currentValue', 'close'), 'chg': first(x, 'change'),
                   'pct': first(x, 'perChange', 'percentageChange')} for x in sub]
summ = call('getSummary')
if summ:
    print('summary sample', summ[:3] if isinstance(summ, list) else summ)
    out['summary'] = {first(x, 'detail', 'title'): first(x, 'value') for x in summ} if isinstance(summ, list) else summ

live = call('getLiveMarket') or call('getPriceVolume')
if live:
    print('live sample', live[:1], len(live))
    rows = {}
    for x in live:
        sym = first(x, 'symbol')
        ltp = first(x, 'lastTradedPrice', 'ltp', 'closePrice')
        if not sym or ltp is None: continue
        prev = first(x, 'previousClose', 'previousDayClosePrice')
        pct = first(x, 'percentageChange')
        if pct is None and prev: pct = (ltp / prev - 1) * 100
        rows[sym] = [round(float(ltp), 2), round(float(pct), 2) if pct is not None else None, first(x, 'totalTradeQuantity')]
    out['stocks'] = rows
    p = [v[1] for v in rows.values() if v[1] is not None]
    out['breadth'] = {'up': sum(x > 0 for x in p), 'down': sum(x < 0 for x in p), 'flat': sum(x == 0 for x in p)}

json.dump(out, open('data/live.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote data/live.json', {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in out.items()})
