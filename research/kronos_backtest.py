"""Kronos (NeoQuasar/Kronos-small) — NEPSE मा 10 दिने पूर्वानुमान backtest.
Usage: python research/kronos_backtest.py <nepse-data/data/company-wise> <Kronos repo dir> [--mock] [--model small|mini]
हरेक 20 कारोबार दिनमा (2024-01 →), सबैभन्दा तरल 60 शेयर; 400 दिनको इतिहास दिएर 10 दिनको पूर्वानुमान।
मापन: दिशा मिलेको %, rank IC (Spearman), शीर्ष 20% र तल्लो 20% को वास्तविक प्रतिफल (बजारभन्दा), लागत+CGT पछि।
तुलना: सजिलो momentum (पछिल्लो 20 दिनको प्रतिफल) र mean-reversion (उल्टो)।"""
import sys, os, glob, json, numpy as np, pandas as pd
CW, KR = sys.argv[1], sys.argv[2]; MOCK = '--mock' in sys.argv
SC = int(sys.argv[sys.argv.index('--samples')+1]) if '--samples' in sys.argv else 1
EVAL_ONLY = '--eval-only' in sys.argv
PRED = 'research/kronos_predictions.csv'
MODEL = 'mini' if '--model' in sys.argv and sys.argv[sys.argv.index('--model')+1] == 'mini' else 'small'
LB, H, STEP, NTOP, START = 400, 10, 20, 60, '2024-01-01'
def load(f):
    d = pd.read_csv(f, parse_dates=['published_date']).dropna(subset=['close']).drop_duplicates('published_date').set_index('published_date').sort_index()
    c = d.close; pc = c.shift(1); exp = pc * (1 + d.per_change.fillna(0) / 100); r = c / pc - 1
    ca = ((c / exp) - 1).abs() > 0.03; r[ca] = d.per_change[ca] / 100; r = r.clip(-0.12, 0.12).fillna(0)
    adj = (1 + r).cumprod(); k = adj / c                     # बोनस/हकप्रद समायोजन गुणक
    o = pd.DataFrame({'open': d.open * k, 'high': d.high * k, 'low': d.low * k, 'close': adj,
                      'volume': d.traded_quantity / k, 'amount': d.traded_amount})
    return o.replace([np.inf, -np.inf], np.nan).dropna()
S = {}
for f in glob.glob(os.path.join(CW, '*.csv')):
    try:
        x = load(f)
        if len(x) >= LB + 30: S[os.path.basename(f)[:-4]] = x
    except Exception: pass
DATES = sorted(set().union(*[set(x.index) for x in S.values()]))
DATES = [d for d in DATES if d >= pd.Timestamp('2017-01-01')]
if not MOCK and not EVAL_ONLY:
    sys.path.insert(0, KR); import torch; torch.set_num_threads(os.cpu_count() or 2)
    from model import Kronos, KronosTokenizer, KronosPredictor
    tok = KronosTokenizer.from_pretrained('NeoQuasar/Kronos-Tokenizer-2k' if MODEL == 'mini' else 'NeoQuasar/Kronos-Tokenizer-base')
    mdl = Kronos.from_pretrained('NeoQuasar/Kronos-mini' if MODEL == 'mini' else 'NeoQuasar/Kronos-small')
    PR = KronosPredictor(mdl, tok, device='cpu', max_context=512)
rng = np.random.default_rng(0)
idx = [i for i, d in enumerate(DATES) if d >= pd.Timestamp(START) and i + H < len(DATES)][::STEP]
os.makedirs('research', exist_ok=True)
DONE = set(pd.read_csv(PRED).d) if os.path.exists(PRED) else set()
for i in ([] if EVAL_ONLY else idx):
    d, dH = DATES[i], DATES[i + H]
    if d.date().isoformat() in DONE: continue
    cand = []
    for s, x in S.items():
        if d not in x.index or dH not in x.index: continue
        p = x.index.get_loc(d)
        if p < LB or x.index[p + H] != dH if p + H < len(x) else True: continue   # 10 दिन बीचमा कारोबार रोकिएको भए छोड्ने
        cand.append((x.amount.iloc[p - 19:p + 1].mean(), s, p))
    cand = sorted(cand, reverse=True)[:NTOP]
    if len(cand) < 20: continue
    dfs, xts, yts, meta = [], [], [], []
    for _, s, p in cand:
        x = S[s]; h = x.iloc[p - LB + 1:p + 1]
        dfs.append(h.reset_index(drop=True)); xts.append(pd.Series(h.index)); yts.append(pd.Series(x.index[p + 1:p + 1 + H]))
        meta.append((s, x.close.iloc[p], x.close.iloc[p + H], x.close.iloc[p] / x.close.iloc[p - 20] - 1))
    if MOCK: preds = [m[1] * (1 + rng.normal(0, .03)) for m in meta]
    else:
        out = PR.predict_batch(dfs, xts, yts, pred_len=H, T=1.0, top_p=0.9, sample_count=SC, verbose=False)
        preds = [o['close'].iloc[-1] for o in out]
    rows = [{'d': d.date().isoformat(), 'sym': s, 'pred': pc / c0 - 1, 'act': cH / c0 - 1, 'mom': mom} for (s, c0, cH, mom), pc in zip(meta, preds)]
    pd.DataFrame(rows).to_csv(PRED, mode='a', header=not os.path.exists(PRED), index=False)   # हरेक मितिपछि save
    print(d.date(), len(meta), flush=True)
R = pd.read_csv(PRED); R['x'] = R.act - R.groupby('d').act.transform('mean')
SIDE, CGT = 0.0037, 0.05
net = lambda g: np.where((1 + g) * (1 - SIDE) / (1 + SIDE) - 1 > 0, ((1 + g) * (1 - SIDE) / (1 + SIDE) - 1) * (1 - CGT), (1 + g) * (1 - SIDE) / (1 + SIDE) - 1)
def ev(col, sign=1):
    per = []
    for d, g in R.groupby('d'):
        sc = sign * g[col]; q = sc.rank(pct=True)
        top, bot = g[q > .8], g[q <= .2]
        per.append({'ic': sc.rank().corr(g.act.rank()), 'top_x': top.x.mean() * 100, 'bot_x': bot.x.mean() * 100,
                    'top_net_vs_mkt': (net(top.act).mean() - net(g.act).mean()) * 100,
                    'dir': ((g.pred > 0) == (g.act > 0)).mean() * 100 if col == 'pred' else np.nan, 'yr': d[:4]})
    P = pd.DataFrame(per); t = lambda v: v.mean() / (v.std() / np.sqrt(len(v))) if len(v) > 2 else np.nan
    res = {'मिति': len(P), 'IC': round(P.ic.mean(), 3), 'IC t': round(t(P.ic), 1), 'शीर्ष20% बजारभन्दा': round(P.top_x.mean(), 2),
           'तल्लो20% बजारभन्दा': round(P.bot_x.mean(), 2), 'शीर्ष20% नेट − बजार नेट': round(P.top_net_vs_mkt.mean(), 2), 'शीर्ष t': round(t(P.top_x), 1)}
    if col == 'pred': res['दिशा मिलेको %'] = round(P.dir.mean(), 1)
    res['वर्ष IC'] = {y: round(g.ic.mean(), 3) for y, g in P.groupby('yr')}
    return res
out = {'model': 'MOCK' if MOCK else f'Kronos-{MODEL}', 'lookback': LB, 'horizon': H, 'n_obs': len(R), 'samples': SC, 'dates_done': R.d.nunique(), 'dates_planned': len(idx),
       'Kronos': ev('pred'), 'Momentum 20d': ev('mom'), 'Mean-reversion 20d': ev('mom', -1),
       'आधार: बजार बढेका दिशा %': round(((R.act > 0).mean()) * 100, 1)}
json.dump(out, open('research/kronos_backtest_results.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False, indent=1))
