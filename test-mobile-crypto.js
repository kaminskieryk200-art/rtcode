'use strict';
// The browser-side pairing crypto (android/pairing-crypto.js) under Node.
const assert=require('node:assert/strict');
const {loadAndroid}=require('./test-helpers');
const ctx=loadAndroid('pairing-crypto.js');
const C=ctx.RTCodePairingCrypto;
assert.ok(C,'modul musi wystawic RTCodePairingCrypto');

(async()=>{
  const a=await C.endpoint(), b=await C.endpoint();
  assert.equal(a.publicKey.length,65);
  assert.equal(a.publicKey[0],4,'punkt nieokretny P-256');

  const shared=await a.shared(b.publicKey);
  const shared2=await b.shared(a.publicKey);
  assert.equal(Buffer.from(shared).toString('hex'),Buffer.from(shared2).toString('hex'),'ECDH musi byc symetryczny');

  const nonce=crypto.getRandomValues(new Uint8Array(32));
  const d=await C.derive(shared,a.publicKey,b.publicKey,nonce);
  assert.equal(d.key.length,32);
  assert.match(d.sas,/^\d{6}$/);

  // Same inputs, same key order -> same key and same verification number.
  const d2=await C.derive(shared2,a.publicKey,b.publicKey,nonce);
  assert.equal(Buffer.from(d.key).toString('hex'),Buffer.from(d2.key).toString('hex'));
  assert.equal(d.sas,d2.sas);

  // The order of the public keys is bound into the context: swapping it must
  // produce a different key, so a peer cannot reflect the handshake.
  const swapped=await C.derive(shared,b.publicKey,a.publicKey,nonce);
  assert.notEqual(Buffer.from(swapped.key).toString('hex'),Buffer.from(d.key).toString('hex'));

  // AEAD roundtrip and tamper detection.
  const packet=await C.seal(d.key,new TextEncoder().encode('tajne'),'aad');
  const opened=await C.open(d.key,packet,'aad');
  assert.equal(new TextDecoder().decode(opened),'tajne');
  const bad={...packet,ciphertext:Buffer.from(packet.ciphertext,'base64').map((b,i)=>i?b:(b^1)).toString('base64')};
  await assert.rejects(()=>C.open(d.key,bad,'aad'));

  // Invalid inputs must be rejected.
  await assert.rejects(()=>a.shared(new Uint8Array(10)),/Invalid P-256/);
  await assert.rejects(()=>C.derive(shared,new Uint8Array(10),b.publicKey,nonce),/Invalid handshake/);
  console.log('ok - test-mobile-crypto');
})().catch(e=>{console.error(e);process.exit(1);});
