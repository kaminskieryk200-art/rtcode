'use strict';
// Pairing session state machine (desktop + phone roles).
const assert=require('node:assert/strict');
const {PairingSession}=require('./lib/pairing-session');
const {endpoint,derive}=require('./lib/pairing-crypto');

const {randomBytes}=require('node:crypto');

const d=new PairingSession('desktop','session-0123456789abcdef',{ttl:60000});
const p=new PairingSession('phone','session-0123456789abcdef',{ttl:60000});

const sent=d.offer();
assert.equal(typeof sent.publicKey,'string');
assert.equal(typeof sent.nonce,'string');

// The peer's public key must be captured before the session drops its ephemeral.
const phonePublic=Buffer.from(p.ephemeral.publicKey).toString('base64');
p.acceptOffer(sent);
d.acceptAnswer({publicKey:phonePublic});

// Both sides must derive the same key and the same verification number.
assert.equal(Buffer.from(d.key).toString('hex'),Buffer.from(p.key).toString('hex'));
assert.equal(d.sas,p.sas);
assert.match(d.sas,/^\d{6}$/);

// Explicit approval on both physical devices.
const desktopProof=d.approve();
const phoneProof=p.approve();
p.acceptApproval(desktopProof);
d.acceptApproval(phoneProof);

// The persistent key is derived from the pairing key and the session id.
const key=d.finish();
assert.equal(key.length,32);
const keyHex=key.toString('hex');
const key2=p.finish();
assert.equal(keyHex,key2.toString('hex'));

// A different peer key must not produce the same session key.
const other=new PairingSession('phone','session-0123456789abcdef',{ttl:60000});
const otherDesktop=new PairingSession('desktop','session-0123456789abcdef',{ttl:60000});
const otherOffer=otherDesktop.offer();
const otherPhonePublic=Buffer.from(other.ephemeral.publicKey).toString('base64');
other.acceptOffer(otherOffer);
otherDesktop.acceptAnswer({publicKey:otherPhonePublic});
assert.notEqual(Buffer.from(other.key).toString('hex'),keyHex);

// A wrong confirmation signature must be rejected.
const bad=new PairingSession('phone','session-0123456789abcdef',{ttl:60000});
bad.acceptOffer(sent);
assert.throws(()=>bad.acceptApproval(Buffer.alloc(32).toString('base64')),/Invalid confirmation/);

// Expired sessions must refuse to continue.
let clock=0;
const expired=new PairingSession('phone','session-0123456789abcdef',{now:()=>clock,ttl:1000});
clock=2000;
assert.throws(()=>expired.ensure(),/Session expired/);

console.log('ok - test-session');
