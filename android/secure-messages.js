/* Encrypted messages using an IndexedDB-stored, nonextractable HKDF key.
   Caller must authenticate the sender and atomically track replay IDs. */
(() => {
 const enc=new TextEncoder(),dec=new TextDecoder(),C=globalThis.RTCodePairingCrypto;
 const bytesTo64=b=>{let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s);};
 const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(s);
 async function keyFor(master,direction){if(!['phone-to-desktop','desktop-to-phone'].includes(direction))throw Error('Invalid direction');return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('RTcode-messages-v1'),info:enc.encode(direction)},master,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
 function aad(device,direction,id,created){return enc.encode(JSON.stringify(['RTcode-message-v1',device,direction,id,created]));}
 async function create(master,device,direction,body,now=Date.now()){
  if(!valid(device)||!Number.isSafeInteger(now))throw Error('Invalid envelope');const rand=crypto.getRandomValues(new Uint8Array(24)),id=bytesTo64(rand).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),raw=enc.encode(JSON.stringify(body));if(raw.length>65536)throw Error('Message too large');const nonce=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(master,direction),data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad(device,direction,id,now),tagLength:128},key,raw));return {device,direction,id,created:now,nonce:bytesTo64(nonce),ciphertext:bytesTo64(data.slice(0,-16)),tag:bytesTo64(data.slice(-16))};
 }
 async function read(master,e,device,direction,now=Date.now()){
  if(!e||e.device!==device||e.direction!==direction||!valid(e.id)||!Number.isSafeInteger(e.created)||e.created>now+30000||e.created<now-300000)throw Error('Invalid or expired envelope');const nonce=from64(e.nonce),tag=from64(e.tag),body=from64(e.ciphertext);if(nonce.length!==12||tag.length!==16||body.length>65536)throw Error('Invalid message');const data=new Uint8Array(body.length+16);data.set(body);data.set(tag,body.length);const key=await keyFor(master,direction);return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce,additionalData:aad(device,direction,e.id,e.created),tagLength:128},key,data)));
 }
 globalThis.RTCodeSecureMessages={create,read};
})();
