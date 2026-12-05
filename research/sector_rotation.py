"""Sector rotation test on official NEPSE sub-indices (data/index_hist, 2017+).
Every 21 trading days: rank sectors by past return (1/3/6 months); forward 1/3/6-month return of the top 3 and bottom 3 minus the
average sector. Train 2017-2023, test 2024+. Prints a table and writes research/sector_rotation_results.json"""
import csv, glob, json, os, statistics as st
S = {}
for f in glob.glob('data/index_hist/*.csv'):
    nm = os.path.basename(f)[:-4]
    if nm in ('NEPSE', 'SENSITIVE', 'FLOAT', 'SENFLOAT'): continue
    S[nm] = {r['date']: float(r['close']) for r in csv.DictReader(open(f))}
dates = sorted(set.intersection(*[set(v) for v in S.values() if len(v) > 1000]))
names = [n for n in S if len(S[n]) > 1000]
res = {}
for lb in (21, 63, 126):
    for fw in (21, 63, 126):
        out = {'train': {'top': [], 'bot': []}, 'test': {'top': [], 'bot': []}}
        for i in range(lb, len(dates) - fw, 21):
            d0, d1, d2 = dates[i - lb], dates[i], dates[i + fw]
            past = sorted(names, key=lambda n: S[n][d1] / S[n][d0])
            fwd = {n: S[n][d2] / S[n][d1] - 1 for n in names}; avg = st.mean(fwd.values())
            per = 'test' if d1 >= '2024-01-01' else 'train'
            out[per]['top'].append(st.mean(fwd[n] for n in past[-3:]) - avg); out[per]['bot'].append(st.mean(fwd[n] for n in past[:3]) - avg)
        res[f'{lb}->{fw}'] = {p: {k: round(st.mean(v) * 100, 2) for k, v in out[p].items()} | {'n': len(out[p]['top']), 'hit_top': round(sum(x > 0 for x in out[p]['top']) / len(out[p]['top']) * 100)} for p in out}
json.dump({'sectors': names, 'res': res}, open('research/sector_rotation_results.json', 'w'), indent=1, ensure_ascii=False)
print('sectors', len(names), names)
for k, v in res.items(): print(k, 'train top', v['train']['top'], 'bot', v['train']['bot'], '| test top', v['test']['top'], 'bot', v['test']['bot'], 'n', v['test']['n'], 'hit', v['test']['hit_top'])
