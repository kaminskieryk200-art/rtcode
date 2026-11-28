'use strict';
// Replay journal: an id may be consumed only once, durably.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {ReplayJournal}=require('./lib/replay-journal');

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtcode-replay-'));
const id='abcdefghijklmnopqrstuvwxyz012345';
const journal=new ReplayJournal(dir);
assert.equal(journal.consume(id),true);
assert.equal(journal.consume(id),false,'ten sam identyfikator nie moze byc uzyty dwa razy');
assert.throws(()=>journal.consume('short'),/Invalid message ID/);
journal.close();

// After a restart the journal must still remember the id.
const again=new ReplayJournal(dir);
assert.equal(again.consume(id),false,'replay po restarcie nadal zablokowany');
assert.equal(again.consume('zyyyznowyidentyfikator01234'),true);
again.close();
fs.rmSync(dir,{recursive:true,force:true});
console.log('ok - test-replay');
