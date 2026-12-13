# Usage: python3 research/cnn_candles.py <ohlcv.json from cnn_export.js> <out.json>
# CNN on 20-day candlestick windows for NEPSE (after Liu & Zheng, arXiv:2611.30584).
# Variants: OHLC, OHLC+volume, OHLC+volume+indicators (SMA20, Bollinger, MACD, RSI14).
# Label: next 5-day return (buy at next day's close) above that week's median. Real open prices exist only from 2018.
import json, sys, math, numpy as np, torch, torch.nn as nn
torch.set_num_threads(4)
D=json.load(open(sys.argv[1])); OUT=sys.argv[2]
W=20; HZ=5; START='2018-03-01'; VAL='2022-01-01'; TEST='2024-01-01'
def ema(x,n):
    a=2/(n+1); o=np.empty_like(x); o[0]=x[0]
    for i in range(1,len(x)): o[i]=a*x[i]+(1-a)*o[i-1]
    return o
def roll_mean(x,n):
    c=np.cumsum(np.insert(x,0,0)); o=np.full(len(x),np.nan); o[n-1:]=(c[n:]-c[:-n])/n; return o
def rsi(c,n=14):
    d=np.diff(c,prepend=c[0]); up=np.where(d>0,d,0); dn=np.where(d<0,-d,0)
    au=np.empty_like(c); ad=np.empty_like(c); au[0]=up[0]; ad[0]=dn[0]
    for i in range(1,len(c)): au[i]=(au[i-1]*(n-1)+up[i])/n; ad[i]=(ad[i-1]*(n-1)+dn[i])/n
    return np.where(ad>0,100-100/(1+au/np.maximum(ad,1e-12)),100.0)
from collections import Counter
cnt=Counter(d for x in D.values() for d in x['d'])
CAL=sorted(d for d,k in cnt.items() if k>=40 and d>=START)
SAMPLE=set(CAL[::HZ])
import datetime as dt
P=lambda s: dt.date.fromisoformat(s)
X=[];Y=[];R=[];DT=[];SYM=[]
for s,x in D.items():
    o,h,l,c,v=(np.array(x[k],float) for k in 'ohlcv'); d=x['d']; n=len(c)
    to20=roll_mean(c*v,20); vm20=roll_mean(v,20); sma=roll_mean(c,20)
    sd=np.sqrt(np.maximum(roll_mean(c*c,20)-sma*sma,0)); bu=sma+2*sd; bl=sma-2*sd
    macd=ema(c,12)-ema(c,26); sig=ema(macd,9); rs=rsi(c)
    for i in range(60,n-HZ-1):
        if d[i] not in SAMPLE or not (to20[i]>=5e5): continue
        if (P(d[i])-P(d[i-W+1])).days>35 or (P(d[i+1+HZ])-P(d[i])).days>15: continue
        sl=slice(i-W+1,i+1); cl=c[i]
        base=[np.log(o[sl]/cl),np.log(h[sl]/cl),np.log(l[sl]/cl),np.log(c[sl]/cl),np.clip(np.log((v[sl]+1)/(vm20[i]+1)),-4,4)]
        ind=[np.log(sma[sl]/cl),np.log(np.maximum(bu[sl],1e-6)/cl),np.log(np.maximum(bl[sl],1e-6)/cl),macd[sl]/c[sl]*10,sig[sl]/c[sl]*10,rs[sl]/100-0.5]
        X.append(np.array(base+ind,np.float32)); R.append(c[i+1+HZ]/c[i+1]-1); DT.append(d[i]); SYM.append(s)
X=np.stack(X); R=np.array(R); DT=np.array(DT); SYM=np.array(SYM)
Y=np.zeros(len(R),np.float32)
for d in np.unique(DT):
    m=DT==d; Y[m]=(R[m]>np.median(R[m])).astype(np.float32)
X[:,:4]*=10; X[:,5:8]*=10
print('samples',len(R),'dates',len(np.unique(DT)),'train',(DT<VAL).sum(),'val',((DT>=VAL)&(DT<TEST)).sum(),'test',(DT>=TEST).sum(),flush=True)
class Net(nn.Module):
    def __init__(s,k):
        super().__init__()
        s.f=nn.Sequential(nn.Conv1d(k,32,5,padding=2),nn.BatchNorm1d(32),nn.LeakyReLU(),nn.MaxPool1d(2),
                          nn.Conv1d(32,64,5,padding=2),nn.BatchNorm1d(64),nn.LeakyReLU(),nn.MaxPool1d(2),
                          nn.Conv1d(64,128,3,padding=1),nn.BatchNorm1d(128),nn.LeakyReLU(),nn.AdaptiveAvgPool1d(1),nn.Flatten(),nn.Dropout(0.5),nn.Linear(128,1))
    def forward(s,x): return s.f(x).squeeze(-1)
tr=DT<VAL; va=(DT>=VAL)&(DT<TEST); te=DT>=TEST
def fit(ch,seed):
    torch.manual_seed(seed); np.random.seed(seed)
    m=Net(len(ch)); opt=torch.optim.Adam(m.parameters(),1e-3,weight_decay=1e-4); lf=nn.BCEWithLogitsLoss()
    Xt=torch.tensor(X[tr][:,ch]); Yt=torch.tensor(Y[tr]); Xv=torch.tensor(X[va][:,ch]); Yv=torch.tensor(Y[va])
    best=(1e9,None); bad=0
    for ep in range(40):
        m.train(); perm=torch.randperm(len(Yt))
        for b in range(0,len(perm),256):
            j=perm[b:b+256]; opt.zero_grad(); loss=lf(m(Xt[j]),Yt[j]); loss.backward(); opt.step()
        m.eval()
        with torch.no_grad(): vl=lf(m(Xv),Yv).item()
        if vl<best[0]-1e-4: best=(vl,{k:t.clone() for k,t in m.state_dict().items()}); bad=0
        else:
            bad+=1
            if bad>=4: break
    m.load_state_dict(best[1]); m.eval()
    with torch.no_grad(): return torch.sigmoid(m(torch.tensor(X[:,ch]))).numpy(), ep+1
def tstat(a):
    a=np.array(a); return dict(n=len(a),mean=round(float(a.mean()),3),t=round(float(a.mean()/a.std(ddof=1)*math.sqrt(len(a))),2))
def evaluate(p,mask):
    top=[];bot=[];ls=[];ic=[];acc=[];turn=[];prev=set()
    for d in sorted(np.unique(DT[mask])):
        m=DT==d; pr=p[m]; r=R[m]; sy=SYM[m]; k=len(r)//5
        if k<5: continue
        o=np.argsort(pr); mk=r.mean()
        top.append((r[o[-k:]].mean()-mk)*100); bot.append((r[o[:k]].mean()-mk)*100); ls.append(top[-1]-bot[-1])
        a=np.argsort(np.argsort(pr)); b=np.argsort(np.argsort(r)); ic.append(np.corrcoef(a,b)[0,1]*100)
        acc.append(((pr>np.median(pr))==(r>np.median(r))).mean()*100)
        cur=set(sy[o[-k:]]); turn.append(len(cur-prev)/k if prev else 1.0); prev=cur
    tb=np.array(ls); sharpe=tb.mean()/tb.std(ddof=1)*math.sqrt(52)
    tt=np.mean(turn); cost=tt*0.37*2
    return dict(weeks=len(top),top=tstat(top),bottom=tstat(bot),topMinusBottom=tstat(ls),ic=tstat(ic),accuracy=round(float(np.mean(acc)),1),
                sharpeLS=round(float(sharpe),2),topTurnover=round(float(tt),2),topNetOfCost=round(float(np.mean(top)-cost),3))
V={'ohlc':[0,1,2,3],'ohlcv':[0,1,2,3,4],'ohlcv_ind':list(range(11)),'close_ind':[3,4,5,6,7,8,9,10]}
res={'meta':dict(samples=int(len(R)),start=START,val=VAL,test=TEST,horizon=HZ,window=W,stocksPerWeek=round(len(R)/len(np.unique(DT)),1),
     weeks=dict(train=int(len(np.unique(DT[tr]))),val=int(len(np.unique(DT[va]))),test=int(len(np.unique(DT[te]))))),'models':{}}
for name,ch in V.items():
    ps=[];eps=[]
    for seed in (1,2,3):
        p,e=fit(ch,seed); ps.append(p); eps.append(e)
    p=np.mean(ps,0)
    res['models'][name]=dict(channels=len(ch),epochs=eps,train=evaluate(p,tr),val=evaluate(p,va),test=evaluate(p,te))
    print(name,json.dumps({k:res['models'][name][k] for k in ('val','test')}),flush=True)
# simple baselines on the same samples: past 19-day and 4-day return of the window
for name,p in (('past20',-X[:,3,0]),('past5',-X[:,3,15])):
    res['models'][name]=dict(channels=0,train=evaluate(p,tr),val=evaluate(p,va),test=evaluate(p,te))
    print(name,json.dumps({k:res['models'][name][k] for k in ('val','test')}),flush=True)
json.dump(res,open(OUT,'w'),indent=1)
