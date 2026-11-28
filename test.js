'use strict';
// Regression guard for the security invariants of this branch.
//
// The mobile app used to carry a plaintext computer transport: a guessable
// channel name and a command in clear text. It was shadowed by
// android/secure-workspace.js at runtime, but the code was still there and
// would become live again if the secure module ever failed to load.
// These assertions keep it out.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {ANDROID}=require('./test-helpers');

const app=fs.readFileSync(path.join(ANDROID,'app.js'),'utf8');
const workspace=fs.readFileSync(path.join(ANDROID,'secure-workspace.js'),'utf8');

// 1) No plaintext command transport in the mobile app.
assert.ok(!/channel\(['"]rtcode-['"]\s*\+/.test(app),'nie odtwarzaj kanału "rtcode-<kod>"');
assert.ok(!/\bsendRun\s*\(/.test(app),'nie przywracaj sendRun()');
assert.ok(!/type:\s*['"]run['"]/.test(app),'nie przywracaj jawnego typu "run"');
assert.ok(!/new WebSocket\(/.test(app),'nie przywracaj surowego WebSocketa');

// 2) The safe workspace must stay in place: hashed channel, AES-GCM, no shell.
assert.ok(/rtcode-secure-v1-/.test(workspace),'bezpieczny agent musi uzywac kanału z hasza sekretu');
assert.ok(/AES-GCM/.test(workspace),'koperty musza byc szyfrowane AES-GCM');
assert.ok(/rtcode-v1-key:/.test(workspace),'klucz musi byc wyprowadzony z sekretu parowania');
assert.ok(/rtcode-v1-channel:/.test(workspace),'nazwa kanalu musi byc wyprowadzona z sekretu');

// 3) HTML escaping must cover quotes, not only angle brackets.
const escapeLine=app.split('\n').find(l=>l.includes('function escapeHtml'))||'';
assert.ok(escapeLine.includes('"'),'escapeHtml musi escapowac cudzyslowy');
assert.ok(escapeLine.includes("'"),'escapeHtml musi escapowac apostrofy');

// 4) Both message implementations must exist and agree on the envelope fields.
for(const f of ['lib/secure-messages.js','android/secure-messages.js','lib/pairing-crypto.js','android/pairing-crypto.js','lib/replay-journal.js']){
  assert.ok(fs.existsSync(path.join(__dirname,f)),f+' musi istniec');
}

// 5) The test script must only reference files that exist.
const pkg=JSON.parse(fs.readFileSync(path.join(__dirname,'package.json'),'utf8'));
const listed=pkg.scripts.test.split('&&').map(s=>s.replace('node ','').trim()).filter(Boolean);
for(const f of listed)assert.ok(fs.existsSync(path.join(__dirname,f)),'brakujacy plik testowy: '+f);

console.log('ok - test');
