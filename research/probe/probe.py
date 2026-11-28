import json, urllib.request, time, re
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://merolagani.com/'})
    return urllib.request.urlopen(req, timeout=40).read().decode('utf-8', 'ignore')
now = int(time.time()); old = int(time.mktime((2017, 1, 1, 0, 0, 0, 0, 0, 0)))
for sym in ['NEPSE', 'BANKING', 'HYDROPOWER', 'Banking SubIndex', 'NABIL']:
    for typ in ['get_advanced_chart', 'get_chart']:
        url = f'https://merolagani.com/handlers/TechnicalChartHandler.ashx?type={typ}&symbol={urllib.parse.quote(sym)}&resolution=1D&rangeStartDate={old}&rangeEndDate={now}&from=&isAdjust=1&currencyCode=NPR'
        try:
            t = get(url); print('==', sym, typ, len(t), t[:400])
            try:
                j = json.loads(t); print('   keys', list(j)[:10], {k: (len(v) if isinstance(v, list) else v) for k, v in j.items()} if isinstance(j, dict) else '')
                if isinstance(j, dict) and j.get('t'): print('   first', time.strftime('%Y-%m-%d', time.gmtime(j['t'][0])), 'last', time.strftime('%Y-%m-%d', time.gmtime(j['t'][-1])))
            except Exception as e: print('   not json', e)
        except Exception as e: print('==', sym, typ, 'FAILED', e)
# merolagani dividend / bonus tables
h = get('https://merolagani.com/CompanyDetail.aspx?symbol=NABIL')
for m in re.finditer(r'id="([^"]*(?:Dividend|Bonus|dividend|bonus)[^"]*)"', h): print('id', m.group(1))
t = re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>', ' ', h); t = re.sub(r'<[^>]+>', ' ', t); t = re.sub(r'\s+', ' ', t)
i = t.find('% Dividend'); print(t[i:i+900])
i = t.find('Sector'); print(t[i:i+200])
