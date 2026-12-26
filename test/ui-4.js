// The part land of test/ui.js (a phone held sideways: test/ui-land.js), as its own CI job: with it ui-1 took 20 minutes on WebKit, near the 25 minute watchdog. `node test/ui.js` still runs everything.
process.env.SHARD = '4';
require('./ui.js');
