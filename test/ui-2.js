// The second half of test/ui.js (pao, speed, huwhy, chi, lizhi, curside, fly, arrange, multi, ring), as its own CI job. `node test/ui.js` still runs everything.
process.env.SHARD = '2';
require('./ui.js');
