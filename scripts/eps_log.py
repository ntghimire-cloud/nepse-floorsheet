"""Append-only EPS log: every Saturday, after fetch_fundamentals.py, record each company's latest reported (annualised) EPS
by fiscal year and quarter into data/eps_log.csv. Q4 annualised EPS = full-year EPS, so the log grows into a multi-year
EPS history (eps_hist) on its own. Usage: python scripts/eps_log.py"""
import csv, os
A, L = 'data/fundamentals_auto.csv', 'data/eps_log.csv'
F = ['symbol', 'fy', 'q', 'eps', 'first_seen']
rows = {(r['symbol'], r['fy'], r['q']): r for r in csv.DictReader(open(L))} if os.path.exists(L) else {}
new = 0
for a in csv.DictReader(open(A)):
    if not a.get('eps') or not a.get('eps_fy'): continue
    k = (a['symbol'], a['eps_fy'], a.get('eps_q') or '4')
    if k in rows: rows[k]['eps'] = a['eps']; continue      # restated figure replaces the earlier one
    rows[k] = {'symbol': k[0], 'fy': k[1], 'q': k[2], 'eps': a['eps'], 'first_seen': a['fetched']}; new += 1
with open(L, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=F); w.writeheader(); w.writerows(rows[k] for k in sorted(rows))
print(f'eps_log: {new} new, {len(rows)} total')
