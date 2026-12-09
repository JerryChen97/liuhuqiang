// The middle of test/ui.js (pao, speed, huwhy, chi, facade, lizhi, curside, fly), as its own CI job. `node test/ui.js` still runs everything.
process.env.SHARD = '2';
require('./ui.js');
