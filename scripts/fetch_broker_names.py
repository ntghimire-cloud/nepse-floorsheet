"""Broker number -> name list (data/broker_names.csv). Tries the NEPSE API first, then merolagani's broker list page."""
import csv, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
rows = {}
try:
    from nepse import Nepse
    n = Nepse(); n.setTLSVerification(False)
    for m in ['getBrokers', 'getBrokerList', 'getMemberList']:
        if hasattr(n, m):
            data = getattr(n, m)()
            data = data.get('content', data) if isinstance(data, dict) else data
            for b in data or []:
                bid = str(b.get('memberCode') or b.get('brokerId') or b.get('code') or b.get('id') or '').lstrip('0')
                nm = b.get('memberName') or b.get('brokerName') or b.get('name')
                if bid and nm: rows[bid] = nm.strip()
            if rows: print('nepse', m, len(rows)); break
except Exception as e: print('nepse api failed', e)
if len(rows) < 30:
    try:
        from merolagani import get
        h = get('https://merolagani.com/BrokerList.aspx')
        for tr in re.findall(r'<tr[^>]*>([\s\S]*?)</tr>', h):
            td = [re.sub(r'<[^>]+>', '', x).strip() for x in re.findall(r'<td[^>]*>([\s\S]*?)</td>', tr)]
            nums = [x for x in td if re.fullmatch(r'\d{1,3}', x)]
            names = [x for x in td if re.search(r'[A-Za-z]{3}', x) and ('Securities' in x or 'Capital' in x or 'Stock' in x or 'Broker' in x or 'Investment' in x or 'Limited' in x or 'Ltd' in x)]
            if nums and names: rows.setdefault(nums[0].lstrip('0') or '0', names[0])
        print('merolagani', len(rows))
    except Exception as e: print('merolagani failed', e)
if len(rows) >= 30:
    with open('data/broker_names.csv', 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['id', 'name']); w.writerows(sorted(rows.items(), key=lambda x: int(x[0]) if x[0].isdigit() else 999))
    print('saved', len(rows))
else: print('broker names not found; keeping old file')
