"""Helpers for merolagani.com (public pages). Used from GitHub Actions only."""
import json, re, time, urllib.request, urllib.parse, html as H
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)', 'Referer': 'https://merolagani.com/'}

def get(url, data=None, tries=3):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA)
            return urllib.request.urlopen(req, timeout=40).read().decode('utf-8', 'ignore')
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(3 * (k + 1))

def chart(symbol, start=1104537600):
    """Daily OHLCV from merolagani's chart feed (indices: NEPSE, BANKING, HYDROPOWER, ...; also stocks).
    Returns rows [date, o, h, l, c, v] (date = Nepal date)."""
    now = int(time.time())
    url = ('https://merolagani.com/handlers/TechnicalChartHandler.ashx?type=get_advanced_chart&symbol='
           + urllib.parse.quote(symbol) + f'&resolution=1D&rangeStartDate={start}&rangeEndDate={now}&from=&isAdjust=1&currencyCode=NPR')
    j = json.loads(get(url))
    if j.get('s') != 'ok': return []
    out = []
    for t, o, h, l, c, v in zip(j['t'], j['o'], j['h'], j['l'], j['c'], j['v']):
        d = time.strftime('%Y-%m-%d', time.gmtime(t))   # bar time is 05:45 UTC (old) or 18:15 UTC (since 2019) of the trading day
        out.append([d, o, h, l, c, v])
    return out

def _text(h):
    t = re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>', ' ', h)
    t = re.sub(r'<[^>]+>', ' ', t)
    return re.sub(r'\s+', ' ', H.unescape(t))

def _num(s):
    s = (s or '').replace(',', '').strip()
    try: return float(s)
    except ValueError: return None

def company(symbol):
    """Key figures from the company page. EPS is merolagani's annualised figure for the latest reported quarter."""
    h = get('https://merolagani.com/CompanyDetail.aspx?symbol=' + urllib.parse.quote(symbol))
    t = _text(h)
    def grab(label, pat=r'(-?[\d,]+\.?\d*)'):
        m = re.search(re.escape(label) + r'\s*' + pat, t); return m
    out = {'symbol': symbol}
    m = re.search(r'EPS\s*(-?[\d,]+\.?\d*)\s*\(FY:\s*([\d-]+)(?:,\s*Q:\s*(\d))?\)', t)
    if m: out['eps'] = _num(m.group(1)); out['eps_fy'] = m.group(2); out['eps_q'] = m.group(3) or ''
    for k, lab in [('pe', 'P/E Ratio'), ('bvps', 'Book Value'), ('pbv', 'PBV'), ('shares', 'Shares Outstanding'), ('mcap', 'Market Capitalization'), ('price', 'Market Price')]:
        m = grab(lab); out[k] = _num(m.group(1)) if m else None
    m = re.search(r'Sector\s+([A-Za-z &/]+?)\s+Shares Outstanding', t); out['sector'] = m.group(1).strip() if m else ''
    # cash dividend history: "% Dividend 10.80 (FY:082-083) # Fiscal Year Value 1. 10.80% (FY: 082-083) 2. ..."
    cash = {}
    seg = t[t.find('% Dividend'):t.find('% Bonus')] if '% Dividend' in t and '% Bonus' in t else ''
    for v, fy in re.findall(r'\d+\.\s*([\d.]+)%\s*\(FY:\s*(\d{3}-\d{3})\)', seg):
        cash[fy] = max(cash.get(fy, 0.0), float(v))
    bonus = {}
    seg = t[t.find('% Bonus'):t.find('Right Share')] if '% Bonus' in t and 'Right Share' in t else ''
    for v, fy in re.findall(r'\d+\.\s*([\d.]+)%\s*\(FY:\s*(\d{3}-\d{3})\)', seg):
        bonus[fy] = max(bonus.get(fy, 0.0), float(v))
    m = re.search(r'% Bonus\s*([\d.]+)\s*\(FY:\s*(\d{3}-\d{3})\)', t)
    if m: bonus[m.group(2)] = max(bonus.get(m.group(2), 0.0), float(m.group(1)))
    out['cash'] = cash; out['bonus'] = bonus
    return out
