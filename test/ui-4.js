// The parts land and turned of test/ui.js (a phone held sideways, and the 横屏 button: test/ui-land.js), as their own CI job: with it ui-1 took 20 minutes on WebKit, near the 25 minute watchdog. `node test/ui.js` still runs everything.
process.env.SHARD = '4';
require('./ui.js');
