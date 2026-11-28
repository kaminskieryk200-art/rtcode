'use strict';
// Sealed messages must be interchangeable between the node implementation
// (lib/secure-messages.js) and the browser one (android/secure-messages.js).
const assert=require('node:assert/strict');
const {loadAndroid}=require('./test-helpers');
const node=require('./lib/secure-messages');
const ctx=loadAndroid('secure-messages.js');
const browser=ctx.RTCodeSecureMessages;

const key=Buffer.alloc(32,7);
const device='device-0123456789abcdef';
const body={op:'write',path:'a.txt',content:'hej'};

(async()=>{
  // The browser implementation takes the non-extractable HKDF device key,
  // the node one takes the raw bytes; both must derive the same session key.
  const masterKey=await crypto.subtle.importKey('raw',new Uint8Array(key),'HKDF',false,['deriveKey','deriveBits']);
  const fromNode=node.create(key,device,'phone-to-desktop',body);
  assert.equal(node.read(key,fromNode,device,'phone-to-desktop').content,body.content);

  const fromBrowser=await browser.create(masterKey,device,'phone-to-desktop',body);
  assert.equal(node.read(key,fromBrowser,device,'phone-to-desktop').content,body.content);

  // The other direction as well.
  assert.equal((await browser.read(masterKey,fromNode,device,'phone-to-desktop')).content,body.content);

  // Direction is bound into the key: the opposite direction must not decrypt.
  await assert.rejects(()=>browser.read(masterKey,fromNode,device,'desktop-to-phone'));
  assert.throws(()=>node.read(key,fromNode,device,'desktop-to-phone'));

  // Tampering with the envelope must fail.
  const tampered={...fromNode,id:'x'.repeat(32)};
  assert.throws(()=>node.read(key,tampered,device,'phone-to-desktop'));
  console.log('ok - test-cross-messages');
})().catch(e=>{console.error(e);process.exit(1);});
