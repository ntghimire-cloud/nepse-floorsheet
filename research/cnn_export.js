// Export adjusted daily OHLCV for research/cnn_candles.py. Usage (from research/): node cnn_export.js <nepse-data/data/company-wise> <ohlcv.json>
const {loadAll}=require('../scripts/lib_scan.js');
const {groups}=loadAll(process.argv[2],null,Infinity);const out={};
for(const [s,R] of Object.entries(groups)){if(R.length<300)continue;out[s]={d:R.map(r=>r.ds),o:R.map(r=>r.o),h:R.map(r=>r.h),l:R.map(r=>r.l),c:R.map(r=>r.c),v:R.map(r=>r.v||0)}}
require('fs').writeFileSync(process.argv[3],JSON.stringify(out));console.log(Object.keys(out).length);
