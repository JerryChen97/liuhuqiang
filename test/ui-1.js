// The first half of test/ui.js (the parts before 'pao'), as its own CI job: the whole script had grown past 25 minutes on WebKit. `node test/ui.js` still runs everything.
process.env.SHARD = '1';
require('./ui.js');
