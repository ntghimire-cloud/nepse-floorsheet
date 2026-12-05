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


# ---------- annual-report EPS history (public NEPSE company-detail dataset) ----------
# YONEPSE publishes compact report metadata sourced from NEPSE company detail pages.
# Only records explicitly typed "Annual Report" are used; quarterly annualised EPS is not
# inserted into eps_hist. Audit opinions are not independently checked. Existing manual values win on conflicts.
def update_annual_eps_history():
    import math, re, urllib.request
    url = 'https://raw.githubusercontent.com/Shubhamnpk/yonepse/main/data/company/financials.json'
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; NEPSE-fundamentals/1.0)'})
        with urllib.request.urlopen(req, timeout=60) as response:
            payload = json.loads(response.read().decode('utf-8'))
        if not isinstance(payload, list) or not payload:
            raise ValueError('unexpected YONEPSE financials payload')
    except Exception as e:
        print('annual EPS history source unavailable; keeping existing fundamentals.csv:', e)
        return

    path = 'data/fundamentals.csv'
    if not os.path.exists(path):
        print('fundamentals.csv not found; skipping annual EPS history')
        return
    with open(path, newline='', encoding='utf-8-sig') as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        rows = list(reader)
    required = {'symbol', 'eps_hist', 'period', 'source'}
    if not required.issubset(fields):
        print('fundamentals.csv header missing required fields; skipping annual EPS history')
        return

    reports = {}
    for company_row in payload:
        symbol = company_row.get('symbol')
        if not symbol:
            continue
        yearly = {}
        for report in company_row.get('reports') or []:
            if report.get('type') != 'Annual Report':
                continue
            fy = str(report.get('fy_nepali') or '')
            match = re.match(r'^(\d{4})-(\d{4})$', fy)
            try:
                eps = float(report.get('eps'))
            except (TypeError, ValueError):
                continue
            if not match or not math.isfinite(eps):
                continue
            year = f'{match.group(1)}/{match.group(2)[-2:]}'
            # Keep the first annual-report record for a fiscal year; source order is newest first.
            yearly.setdefault(year, round(eps, 2))
        if yearly:
            reports[symbol] = yearly

    added = conflicts = changed = 0
    for row in rows:
        yearly = reports.get(row.get('symbol'))
        if not yearly:
            continue
        history = {}
        for item in (row.get('eps_hist') or '').split(';'):
            if ':' not in item:
                continue
            year, value = item.split(':', 1)
            try:
                number = float(value)
            except (TypeError, ValueError):
                continue
            if year:
                history[year] = number
        for year, value in yearly.items():
            if year in history:
                if abs(history[year] - value) > 0.02:
                    conflicts += 1
                continue
            history[year] = value
            added += 1
        ordered = sorted(history.items(), key=lambda x: int(x[0][:4]) if re.match(r'^\d{4}', x[0]) else 0)
        merged = ';'.join(f'{year}:{value:g}' for year, value in ordered)
        if merged != (row.get('eps_hist') or ''):
            row['eps_hist'] = merged
            changed += 1
        if yearly:
            latest = max(yearly, key=lambda y: int(y[:4]))
            marker = 'YONEPSE public financials dataset; NEPSE company-detail report metadata; audit opinion not independently verified'
            if marker not in (row.get('source') or ''):
                row['source'] = '; '.join(x for x in [row.get('source', ''), marker] if x)
            period_marker = f'Annual Report EPS through {latest}'
            if period_marker not in (row.get('period') or ''):
                row['period'] = '; '.join(x for x in [row.get('period', ''), period_marker] if x)
    if changed:
        with open(path, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
            writer.writeheader()
            writer.writerows(rows)
    print(f'annual EPS history: {len(reports)} companies with reports; {added} years added; {conflicts} conflicts retained; {changed} rows updated')

update_annual_eps_history()
