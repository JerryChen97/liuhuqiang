// The last part of test/ui.js (arrange, multi, saves, ring), as its own CI job: ui-2 with these had grown past the 25 minute watchdog on WebKit (after 本地存档). `node test/ui.js` still runs everything.
process.env.SHARD = '3';
require('./ui.js');
