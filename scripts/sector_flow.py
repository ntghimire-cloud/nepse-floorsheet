"""क्षेत्रगत पैसा प्रवाह विश्लेषण -> data/sector_flow.json
Inputs: data/prices_full/*.csv.gz, data/floorsheet/*.csv.gz, data/companies.csv, data/index_hist/NEPSE.csv
"""
import glob, json, numpy as np, pandas as pd

NE = {'Hydro Power': 'जलविद्युत्', 'Commercial Banks': 'वाणिज्य बैंक', 'Manufacturing And Processing': 'उत्पादनमूलक',
      'Investment': 'लगानी', 'Microfinance': 'लघुवित्त', 'Development Banks': 'विकास बैंक', 'Life Insurance': 'जीवन बीमा',
      'Finance': 'फाइनान्स', 'Others': 'अन्य', 'Hotels And Tourism': 'होटल तथा पर्यटन', 'Non Life Insurance': 'निर्जीवन बीमा',
      'Tradings': 'व्यापार'}

co = pd.read_csv('data/companies.csv'); co = co[co.instrumentType == 'Equity']
sec = dict(zip(co.symbol, co.sectorName))
P = pd.concat([pd.read_csv(f) for f in sorted(glob.glob('data/prices_full/*.csv.gz'))[-80:]])
P['sec'] = P.symbol.map(sec)
P = P[P.sec.isin(NE) & (P.closePrice > 0) & (P.previousDayClosePrice > 0)].copy()
P['ret'] = (P.closePrice / P.previousDayClosePrice - 1).clip(-0.15, 0.15)
P['w'] = P.marketCapitalization.fillna(0).clip(lower=1)
days = sorted(P.businessDate.unique()); d0 = days[-1]
g = P.groupby(['businessDate', 'sec'])
T = g.totalTradedValue.sum().unstack().fillna(0)
R = g.apply(lambda x: np.average(x.ret, weights=x.w)).unstack().fillna(0)
UV = P.assign(u=P.totalTradedValue * np.sign(P.ret)).groupby(['businessDate', 'sec']).u.sum().unstack().fillna(0)
SH = T.div(T.sum(axis=1), axis=0)
C = P.pivot_table(index='businessDate', columns='symbol', values='closePrice').ffill()
cum = lambda k, s: ((1 + R[s].iloc[-k:]).prod() - 1) * 100

n = pd.read_csv('data/index_hist/NEPSE.csv').close
nr = lambda k: (n.iloc[-1] / n.iloc[-1 - k] - 1) * 100
today = P[P.businessDate == d0]
mkt = {'turn': T.sum(axis=1).iloc[-1] / 1e7, 'turn20': T.sum(axis=1).iloc[-21:-1].mean() / 1e7,
       'r5': nr(5), 'r20': nr(20), 'r60': nr(60), 'vs200': (n.iloc[-1] / n.iloc[-200:].mean() - 1) * 100,
       'up': int((today.ret > 0).sum()), 'dn': int((today.ret < 0).sum()), 'close': float(n.iloc[-1])}

# floorsheet: top-5 buyer vs top-5 seller concentration, last 5 days
F = pd.concat([pd.read_csv(f) for f in sorted(glob.glob('data/floorsheet/*.csv.gz'))[-5:]])
F['sec'] = F.stockSymbol.map(sec)
stk = []
for sym, y in F.groupby('stockSymbol'):
    tot = y.contractQuantity.sum()
    b = y.groupby('buyerMemberId').contractQuantity.sum().nlargest(5).sum()
    s = y.groupby('sellerMemberId').contractQuantity.sum().nlargest(5).sum()
    stk.append((sym, sec.get(sym), (b - s) / tot * 100, y.contractAmount.sum()))
S = pd.DataFrame(stk, columns=['sym', 'sec', 'net', 'amt']).dropna()
last = C.iloc[-1]
S['r5'] = S.sym.map((last / C.iloc[-6] - 1) * 100)
S['ma50'] = S.sym.map((last / C.iloc[-50:].mean() - 1) * 100)

rows = []
for s in NE:
    if s not in T: continue
    t = T[s]; mf5 = UV[s].iloc[-5:].sum() / max(t.iloc[-5:].sum(), 1) * 100
    syms = [k for k, v in sec.items() if v == s and k in last.index and not np.isnan(last[k])]
    abv = float(np.mean([last[k] > C[k].iloc[-50:].mean() for k in syms]) * 100) if syms else 0
    ss = S[S.sec == s]; brk = float(np.average(ss.net, weights=ss.amt)) if len(ss) else 0
    td = today[today.sec == s]
    r = dict(key=s, name=NE[s], turn=t.iloc[-1] / 1e7, rv=t.iloc[-1] / max(t.iloc[-21:-1].mean(), 1),
             sh=SH[s].iloc[-1] * 100, sh20=SH[s].iloc[-21:-1].mean() * 100,
             r1=R[s].iloc[-1] * 100, r5=cum(5, s), r20=cum(20, s), r60=cum(60, s),
             rs20=cum(20, s) - nr(20), rs60=cum(60, s) - nr(60),
             mf1=UV[s].iloc[-1] / max(t.iloc[-1], 1) * 100, mf5=mf5, abv50=abv, brk5=brk,
             up=int((td.ret > 0).sum()), dn=int((td.ret < 0).sum()),
             mfhist=[round(UV[s].iloc[i - 5:i].sum() / max(t.iloc[i - 5:i].sum(), 1) * 100, 1) for i in range(len(t) - 19, len(t) + 1)])
    r['score'] = r['rs20'] + 0.3 * r['rs60'] + 0.05 * mf5 + 0.05 * (abv - 30) + 0.15 * brk
    big = ss[ss.amt >= 5e7].sort_values('net')
    pick = lambda d: [dict(sym=x.sym, net=round(x.net, 1), amt=round(x.amt / 1e7, 1), r5=round(x.r5, 1), ma50=round(x.ma50, 1)) for x in d.itertuples()]
    r['acc'] = pick(big[big.net > 5].tail(3).iloc[::-1]); r['dist'] = pick(big[big.net < -5].head(3))
    r['thin'] = r['turn'] < 1
    rows.append(r)

def label(x):
    if x['thin']: return 'थोरै कारोबार', 'nt'
    sc = x['score']
    return ('बलियो', 'up') if sc > 3 else ('तटस्थ / मिश्रित', 'nt') if sc > -2 else ('कमजोर', 'dn') if sc > -5 else ('धेरै कमजोर', 'dn')

def flowtxt(v):
    return 'खरिद हावी' if v > 15 else 'हल्का खरिद' if v > 5 else 'सन्तुलित' if v > -5 else 'हल्का बिक्री' if v > -20 else 'बलियो बिक्री' if v > -50 else 'धेरै बलियो बिक्री'

def comment(x):
    out = []
    out.append(f"२० दिनमा NEPSE भन्दा {'बढी' if x['rs20'] > 0 else 'कम'} ({x['rs20']:+.1f}), ६० दिनमा {x['rs60']:+.1f} अंक।")
    if x['sh'] - x['sh20'] > 1:
        out.append(f"कारोबारको हिस्सा बढ्यो ({x['sh20']:.1f}% → {x['sh']:.1f}%)" + (", तर पैसा प्रवाह ऋणात्मक भएकाले यो बिक्रीको कारोबार हो।" if x['mf5'] < -5 else ", र प्रवाह पनि सकारात्मक: नयाँ पैसा आउँदैछ।" if x['mf5'] > 5 else "।"))
    elif x['sh20'] - x['sh'] > 1:
        out.append(f"कारोबारको हिस्सा घट्यो ({x['sh20']:.1f}% → {x['sh']:.1f}%): लगानीकर्ताको चासो कम हुँदैछ।")
    out.append(f"५ दिनको पैसा प्रवाह: {flowtxt(x['mf5'])} ({x['mf5']:+.0f}%)। ५० दिन औसतमाथि {x['abv50']:.0f}% शेयर।")
    b = x['brk5']
    out.append('ठूला ब्रोकरले जम्मा गर्दै (सञ्चय)।' if b > 3 else 'ठूला ब्रोकरबाट बिक्री (वितरण)।' if b < -3 else 'ठूला ब्रोकरको गतिविधि सन्तुलित।')
    if x['abv50'] < 15 and x['mf5'] < -20:
        out.append('किन्नुअघि बिक्री दबाब रोकिनु र मूल्य ५० दिन औसतमाथि फर्कनु पर्खनु सुरक्षित।')
    elif x['score'] > 3:
        out.append('बजारको तुलनामा बलियो; कमजोर बजारमा पनि टिकेको।')
    return ' '.join(out)

for x in rows:
    x['label'], x['cls'] = label(x); x['comment'] = comment(x)
rows.sort(key=lambda x: (x['thin'], -x['score']))

# सार
act = [x for x in rows if not x['thin']]
strong = [x['name'] for x in act if x['score'] > 3]; weak = [x['name'] for x in act if x['score'] <= -5]
pos_flow = [x['name'] for x in act if x['mf5'] > 5]
tr = mkt['turn'] / mkt['turn20']
summary = [
    f"बजार: कारोबार रु {mkt['turn']:.0f} करोड (२० दिन औसतको {tr*100:.0f}%), NEPSE ५ दिन {mkt['r5']:+.1f}%, २० दिन {mkt['r20']:+.1f}%; बढे {mkt['up']} / घटे {mkt['dn']}। "
    + ('कारोबार कम र मूल्य झर्दो: किन्ने कम भएर बिस्तारै झरेको बजार।' if tr < 0.8 and mkt['r5'] < 0 else 'कारोबार सामान्य वा बढी।' if tr >= 0.8 else 'कारोबार कम।'),
    ('तुलनात्मक बलियो: ' + ', '.join(strong) + '।') if strong else 'कुनै क्षेत्र स्पष्ट रूपमा बलियो छैन।',
    ('कमजोर / वितरण: ' + ', '.join(weak) + '।') if weak else 'कुनै क्षेत्र अति कमजोर छैन।',
    ('५ दिनमा खरिदतर्फ पैसा प्रवाह: ' + ', '.join(pos_flow) + '।') if pos_flow else 'कुनै पनि क्षेत्रमा ५ दिनको पैसा प्रवाह धनात्मक छैन: नयाँ पैसा बाहिर बसेको छ।',
]
def rnd(o):
    if isinstance(o, dict): return {k: rnd(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [rnd(v) for v in o]
    if isinstance(o, (float, np.floating)): return round(float(o), 2)
    if isinstance(o, np.integer): return int(o)
    if isinstance(o, np.bool_): return bool(o)
    return o

json.dump(rnd({'date': d0, 'market': mkt, 'summary': summary, 'sectors': rows,
           'mfdates': list(T.index[-20:])}), open('data/sector_flow.json', 'w'), ensure_ascii=False)
print('sector_flow', d0, len(rows))
