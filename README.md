# nepse-floorsheet

Daily NEPSE floorsheet archive, prices and a scan dashboard, all updated by GitHub Actions.

- `data/floorsheet/YYYY-MM-DD.csv.gz` — every trade of the day (`businessDate, contractId, stockSymbol, buyerMemberId, sellerMemberId, contractQuantity, contractRate, contractAmount, tradeTime`)
- `data/prices/YYYY-MM-DD.csv.gz` — close, % change and volume for each security
- `docs/` — the dashboard (GitHub Pages). Data in `docs/data/` is generated on each run and not committed.
- `scripts/lib_scan.js` — indicators, scoring and data loading (shared by the scan, the dashboard and the backtest)
- `scripts/scan_daily.js` — daily scan; `REPORT_OUT=file.json` also writes the dashboard data
- `scripts/backtest_components.js` — historical effect of each indicator and of the total score
- `research/` — walk-forward and circuit-model studies
- Workflow `.github/workflows/floorsheet.yml` runs Sun–Fri at 16:15 Nepal time (or by hand: Actions → daily-floorsheet → Run workflow)

One-time setup for the dashboard: Settings → Pages → Source: **GitHub Actions**, and a repository secret **DASH_PASSWORD**. The dashboard data is published only encrypted (AES-256-GCM, key from PBKDF2-SHA256 of that password, `scripts/encrypt_data.js`); the page asks for the password. Without the secret no readable data is published.

Price history: [Aabishkar2/nepse-data](https://github.com/Aabishkar2/nepse-data). Live data: [NepseUnofficialApi](https://github.com/basic-bgnr/NepseUnofficialApi).
Rule-based technical screening only, not investment advice.


## ऐतिहासिक अनुसन्धान प्रयोगशाला

- `docs/research.html` — सबै उपलब्ध Equity कम्पनीको ऐतिहासिक अनुसन्धान UI (कम्पनी/क्षेत्र फिल्टर, मूल्य इतिहास, ऐतिहासिक प्रतिफल, अस्थिरता र डेटा कवरेज)।
- `scripts/build_research.js` — Aabishkar2/nepse-data को `data/company-wise` इतिहास र `data/companies.csv` बाट सबै उपलब्ध कम्पनीको अनुसन्धान डाटा बनाउँछ।
- Workflow ले `docs/data/research.json` बनाइ AES-GCM encrypted `research.enc` का रूपमा प्रकाशित गर्छ। उही DASH_PASSWORD प्रयोग हुन्छ।
- स्रोतमा उपलब्ध इतिहासको सुरुआत कम्पनीअनुसार फरक हुन्छ; सबै कम्पनीको पूर्ण जीवनकालीन इतिहास उपलब्ध छ भन्ने ग्यारेन्टी छैन। कवरेज/छुटेका कम्पनी UI मा देखाइन्छ।
- यो अनुसन्धान पृष्ठ ऐतिहासिक/शैक्षिक अध्ययनका लागि हो; कारोबारका लागि खरिद/बिक्री निर्देशन वा व्यक्तिगत पोर्टफोलियो सिफारिस गर्दैन।
