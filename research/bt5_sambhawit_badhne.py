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

def ema(x, n): return x.ewm(span=n, adjust=False).mean()
ret = C.pct_change(fill_method=None)
dlt = C.diff()
up = dlt.clip(lower=0).ewm(alpha=1/14, adjust=False).mean()
dn = (-dlt.clip(upper=0)).ewm(alpha=1/14, adjust=False).mean()
rsi = 100 - 100 / (1 + up / dn)
e20, e50, e200 = ema(C, 20), ema(C, 50), ema(C, 200)
macd = ema(C, 12) - ema(C, 26); sig = ema(macd, 9)
va20 = V.rolling(20).mean(); va60 = V.rolling(60).mean()
relv = V / va20.shift(1)
obv = (np.sign(dlt).fillna(0) * V).cumsum(); obve = ema(obv, 20)
tp = (H + L + C) / 3
vwap20 = (tp * V).rolling(20).sum() / V.rolling(20).sum()
upv = (V * (dlt > 0)).rolling(20).sum(); dnv = (V * (dlt < 0)).rolling(20).sum()
udr = upv / dnv.replace(0, np.nan)
r20 = C / C.shift(20) - 1
hi60p = H.rolling(60).max().shift(1); hi120 = H.rolling(120).max()
# ADX
tr = pd.concat([H - L, (H - C.shift()).abs(), (L - C.shift()).abs()]).groupby(level=0).max().reindex(C.index)
pdm = (H.diff()).where((H.diff() > -L.diff()) & (H.diff() > 0), 0)
mdm = (-L.diff()).where((-L.diff() > H.diff()) & (-L.diff() > 0), 0)
atr = tr.ewm(alpha=1/14, adjust=False).mean()
pdi = 100 * pdm.ewm(alpha=1/14, adjust=False).mean() / atr
mdi = 100 * mdm.ewm(alpha=1/14, adjust=False).mean() / atr
adx = (100 * (pdi - mdi).abs() / (pdi + mdi)).ewm(alpha=1/14, adjust=False).mean()

liq = A.rolling(20).mean() >= 5e5
age = traded.cumsum() >= 250

S = {}
S['RSI 50 माथि cross'] = (rsi > 50) & (rsi.shift(1) <= 50)
S['RSI 50–70 क्षेत्र'] = (rsi > 50) & (rsi < 70)
S['EMA20 > EMA50 cross'] = (e20 > e50) & (e20.shift(1) <= e50.shift(1))
S['EMA 20>50>200 + मूल्य माथि'] = (C > e20) & (e20 > e50) & (e50 > e200)
S['MACD cross + RSI>50 + EMA20>50'] = (macd > sig) & (macd.shift(1) <= sig.shift(1)) & (rsi > 50) & (e20 > e50)
S['Rel Vol >1.5× + मूल्य बढेको'] = (relv > 1.5) & (ret > 0)
S['Rel Vol >1.5× + मूल्य घटेको'] = (relv > 1.5) & (ret < 0)
acc = (((r20 >= -0.03) & (r20 <= 0.05))) & (va20 > 1.3 * va60) & (obv > obv.shift(20)) & (C > vwap20) & (udr > 1)
S['Accumulation (मूल्य स्थिर+Vol↑+OBV↑+VWAP माथि)'] = acc
S['Accumulation + मूल्य घट्दा Vol कम (UDR>1.5)'] = acc & (udr > 1.5)
bo = (C > hi60p) & (relv > 1.5)
S['Breakout: 60 दिने उच्च + Vol 1.5×'] = bo
lvl = hi60p.where(bo).ffill(limit=20)
bo_recent = bo.rolling(20).max().astype(bool) & ~bo.rolling(5).max().astype(bool)
S['Breakout पछि retest (support टिकेको)'] = bo_recent & (L.rolling(5).min() <= lvl * 1.03) & (C > lvl)
S['Breakout असफल (स्तरभन्दा 3% तल)'] = bo_recent & (C < lvl * 0.97)
# scoring (fundamental बिना, 90 -> 100)
sc = ((obv > obve) & (obv > obv.shift(5))) * 10 + (udr > 1.2) * 8 + (C > vwap20) * 7 \
   + (relv > 1.5) * 10 + (va20 > va60) * 10 \
   + (rsi > 50) * 8 + (macd > sig) * 6 + (e20 > e50) * 6 \
   + ((adx > 20) & (pdi > mdi)) * 8 + (C > e200) * 7 + (C >= 0.95 * hi60p) * 10
sc = sc * 100 / 90
S['Score 80–100 (Strong)'] = sc >= 80
S['Score 65–79 (Potential)'] = (sc >= 65) & (sc < 80)
S['Score 50–64 (Developing)'] = (sc >= 50) & (sc < 65)
S['Score <50 (कमजोर)'] = sc < 50
S['चरण: Early Momentum'] = (rsi > 50) & (rsi.shift(5) < 50) & (e20 > e50) & (relv > 1.2) & ((r20 >= 0) & (r20 <= 0.10))
S['चरण: Distribution (उच्च नजिक, बिक्री दबाब)'] = (C >= 0.9 * hi120) & (udr < 0.8) & (obv < obve)

base = liq & age & traded
idx = C.index
samp = np.arange(260, len(idx) - 1, 5)
HZ = [1, 5, 20]
out = []
fwd = {}
for h in HZ:
    # entry next day close, exit h days later
    f = C.shift(-1 - h) / C.shift(-1) - 1
    f = f.where(base)
    mkt = f.mean(axis=1)
    fwd[h] = f.sub(mkt, axis=0)
cost = 0.0074
for name, sgl in S.items():
    sgl = sgl & base
    row = {'सङ्केत': name}
    for h in HZ:
        ex = fwd[h].where(sgl)
        for per, a, b in [('18–23', '2018-01-01', '2023-12-31'), ('24–26', '2024-01-01', '2026-12-31')]:
            ii = samp[(idx[samp] >= a) & (idx[samp] <= b)]
            dm = ex.iloc[ii].mean(axis=1).dropna()
            n = int(sgl.iloc[ii].sum().sum())
            ov = max(1, h / 5)
            t = dm.mean() / (dm.std() / np.sqrt(len(dm) / ov)) if len(dm) > 5 else np.nan
            row[f'{h}d {per}'] = f"{dm.mean()*100:+.2f} ({t:.1f})"
            row[f'n {per}'] = n
    out.append(row)
r = pd.DataFrame(out)
pd.set_option('display.width', 250); pd.set_option('display.max_columns', 20)
print(r.to_string(index=False))
print('stocks', C.shape, 'last', idx[-1].date())
# market avg fwd raw for reference (cost hurdle)
for h in HZ:
    f = (C.shift(-1 - h) / C.shift(-1) - 1).where(base).mean(axis=1)
    print(h, 'mkt mean %', round(f.iloc[samp].mean() * 100, 2))
# today's strong list
last = idx[-1]
td = sc.loc[last][base.loc[last]].sort_values(ascending=False)
print('Today score>=80:', list(td[td >= 80].index))
print('Today accumulation:', list(acc.loc[last][base.loc[last]][lambda x: x].index))
