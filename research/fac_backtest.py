import pandas as pd, numpy as np, glob, os, sys
D = sys.argv[1]
frames = {}
for f in glob.glob(os.path.join(D, '*.csv')):
    s = os.path.basename(f)[:-4]
    d = pd.read_csv(f)
    d['published_date'] = pd.to_datetime(d['published_date'], errors='coerce')
    d = d.dropna(subset=['published_date', 'close']).drop_duplicates('published_date').sort_values('published_date')
    d = d[(d.published_date >= "2016-06-01") & (d.close > 0)]
    if len(d) < 300: continue
    c = d.close.values.astype(float)
    if np.median(c) < 15: continue  # mutual funds ~NAV 10
    # adjustment: where raw ratio disagrees with per_change, use per_change
    raw = c[1:] / c[:-1]
    pc = 1 + pd.to_numeric(d.per_change, errors='coerce').values[1:] / 100
    pc = np.where(np.isnan(pc), raw, pc)
    fac = np.ones(len(c))
    adj = np.where((raw < 0.88) & (np.abs(pc - raw) > 0.03), raw / pc, 1.0)  # corporate action
    # cumulative factor applied to earlier prices
    cf = np.cumprod(adj[::-1])[::-1]
    fac[:-1] = cf
    d = d.assign(c=c * fac, h=d.high.values * fac, l=d.low.values * fac,
                 v=d.traded_quantity.values / fac, amt=d.traded_amount.values.astype(float))
    frames[s] = d.set_index('published_date')[['c', 'h', 'l', 'v', 'amt']]

C = pd.DataFrame({s: f.c for s, f in frames.items()}).sort_index()
C = C[C.index >= '2017-01-01']
H = pd.DataFrame({s: f.h for s, f in frames.items()}).reindex(C.index)
L = pd.DataFrame({s: f.l for s, f in frames.items()}).reindex(C.index)
V = pd.DataFrame({s: f.v for s, f in frames.items()}).reindex(C.index).fillna(0)
A = pd.DataFrame({s: f.amt for s, f in frames.items()}).reindex(C.index).fillna(0)
traded = C.notna()
C = C.ffill(); H = H.fillna(C); L = L.fillna(C)
ret = C.pct_change(fill_method=None).where(traded)
ret = ret.where(ret.abs() < 0.25)  # remove bad prints
liq = (A.rolling(20).mean() >= 5e5) & (traded.cumsum() >= 250) & traded
mkt = ret.where(liq.shift(1, fill_value=False)).mean(axis=1)
F = {}
F['MAX (20 दिनको सबैभन्दा ठूलो दैनिक बढोत्तरी)'] = ret.rolling(20, min_periods=15).max()
F['Volatility (60 दिन)'] = ret.rolling(60, min_periods=40).std()
cov = ret.rolling(120, min_periods=80).cov(mkt); F['Beta (120 दिन)'] = cov.div(mkt.rolling(120, min_periods=80).var(), axis=0)
resid = ret.sub(mkt, axis=0); F['IVOL (बजारबाहेकको volatility, 60 दिन)'] = resid.rolling(60, min_periods=40).std()
F['Amihud illiquidity (60 दिन)'] = (ret.abs() / A.replace(0, np.nan) * 1e6).rolling(60, min_periods=40).mean()
F['1 हप्ते प्रतिफल (reversal)'] = C / C.shift(5) - 1
F['1 महिने प्रतिफल (reversal)'] = C / C.shift(20) - 1
idx = C.index
out = []
for h, step in [(5, 5), (20, 20), (60, 20)]:
    fwd = (C.shift(-1 - h) / C.shift(-1) - 1).where(liq)
    ex = fwd.sub(fwd.mean(axis=1), axis=0)
    samp = np.arange(260, len(idx) - 1 - h, step)
    for name, f in F.items():
        for per, a, b in [('18–23', '2018-01-01', '2023-12-31'), ('24–26', '2024-01-01', '2026-12-31')]:
            ii = samp[(idx[samp] >= a) & (idx[samp] <= b)]
            q1, q5, sp = [], [], []
            for i in ii:
                x = f.iloc[i].where(liq.iloc[i]).dropna(); e = ex.iloc[i]
                x = x[e.reindex(x.index).notna()]
                if len(x) < 50: continue
                r = x.rank(pct=True)
                lo = e[r[r <= 0.2].index].mean(); hi = e[r[r > 0.8].index].mean()
                q1.append(lo); q5.append(hi); sp.append(lo - hi)
            sp = np.array(sp); ov = max(1, h / step)
            t = sp.mean() / (sp.std() / np.sqrt(len(sp) / ov))
            out.append(dict(f=name, h=h, per=per, low=np.mean(q1) * 100, high=np.mean(q5) * 100, spread=sp.mean() * 100, t=t, n=len(sp)))
r = pd.DataFrame(out)
pd.set_option('display.width', 250)
print(r.round(2).to_string(index=False))
