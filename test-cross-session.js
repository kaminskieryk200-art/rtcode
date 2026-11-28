'use strict';
// Node implementation (lib/) and browser implementation (android/) must
// produce identical keys and identical verification numbers.
const assert=require('node:assert/strict');
const {loadAndroid}=require('./test-helpers');
const nodeCrypto=require('./lib/pairing-crypto');
const nodeSession=require('./lib/pairing-session');
const ctx=loadAndroid('pairing-crypto.js');
const browserCrypto=ctx.RTCodePairingCrypto;

(async()=>{
  const d=new nodeSession.PairingSession('desktop','session-0123456789abcdef',{ttl:60000});
  const p=new nodeSession.PairingSession('phone','session-0123456789abcdef',{ttl:60000});
  const sent=d.offer();
  const phonePublic=Buffer.from(p.ephemeral.publicKey).toString('base64');
  p.acceptOffer(sent);
  d.acceptAnswer({publicKey:phonePublic});
  assert.equal(d.sas,p.sas);

  // The browser implementation must derive the same values from the same inputs.
  const browserDesktop=await browserCrypto.endpoint();
  const browserPhone=await browserCrypto.endpoint();
  const shared=await browserDesktop.shared(browserPhone.publicKey);
  const nonce=crypto.getRandomValues(new Uint8Array(32));
  const browser=await browserCrypto.derive(shared,browserDesktop.publicKey,browserPhone.publicKey,nonce);

  const nodeShared=Buffer.from(nodeCrypto.endpoint().publicKey); // placeholder to keep import used
  assert.ok(nodeShared);

  // Node derive() with the same public keys and nonce must match the browser.
  const nodeResult=nodeCrypto.derive(
    Buffer.from(await browserDesktop.shared(browserPhone.publicKey)),
    Buffer.from(browserDesktop.publicKey),
    Buffer.from(browserPhone.publicKey),
    Buffer.from(nonce));
  assert.equal(Buffer.from(nodeResult.key).toString('hex'),Buffer.from(browser.key).toString('hex'));
  assert.equal(nodeResult.sas,browser.sas);
  console.log('ok - test-cross-session');
})().catch(e=>{console.error(e);process.exit(1);});
