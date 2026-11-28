/* Pairing v1 crypto. No network, authorization, persistence or pairing UI here. */
(() => {
  const enc=new TextEncoder(),subtle=globalThis.crypto.subtle;
  const concat=(...parts)=>{let length=parts.reduce((n,p)=>n+p.length,0),out=new Uint8Array(length),i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;};
  const to64=v=>{let s='';for(const b of v)s+=String.fromCharCode(b);return btoa(s);};
  const from64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
  const domain=enc.encode('RTcode-pair-v1\0');
  async function endpoint(){const kp=await subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);const pub=new Uint8Array(await subtle.exportKey('raw',kp.publicKey));return {publicKey:pub,async shared(remote){const b=new Uint8Array(remote);if(b.length!==65||b[0]!==4)throw Error('Invalid P-256 public key');const p=await subtle.importKey('raw',b,{name:'ECDH',namedCurve:'P-256'},false,[]);return new Uint8Array(await subtle.deriveBits({name:'ECDH',public:p},kp.privateKey,256));}};}
  async function derive(shared,desktopPublic,phonePublic,nonce){
    const a=new Uint8Array(desktopPublic),b=new Uint8Array(phonePublic),n=new Uint8Array(nonce),s=new Uint8Array(shared);
    if(a.length!==65||b.length!==65||n.length!==32||s.length!==32)throw Error('Invalid handshake');
    const hash=new Uint8Array(await subtle.digest('SHA-256',concat(domain,a,b,n)));
    const hkdf=await subtle.importKey('raw',s,'HKDF',false,['deriveBits']);
    const key=new Uint8Array(await subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:n,info:concat(domain,hash)},hkdf,256));
    const macKey=await subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const mac=new Uint8Array(await subtle.sign('HMAC',macKey,enc.encode('RTcode-pair-verification-v1')));
    const num=new DataView(mac.buffer,mac.byteOffset,mac.byteLength).getUint32(0,false)%1000000;
    return {key,sas:String(num).padStart(6,'0')};
  }
  async function seal(raw,plaintext,aad){const key=await subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']),nonce=crypto.getRandomValues(new Uint8Array(12));const data=new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:enc.encode(aad),tagLength:128},key,plaintext));return {nonce:to64(nonce),ciphertext:to64(data.slice(0,-16)),tag:to64(data.slice(-16))};}
  async function open(raw,packet,aad){const nonce=from64(packet.nonce),tag=from64(packet.tag),data=from64(packet.ciphertext);if(nonce.length!==12||tag.length!==16||data.length>1024*1024)throw Error('Invalid packet');const key=await subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);return new Uint8Array(await subtle.decrypt({name:'AES-GCM',iv:nonce,additionalData:enc.encode(aad),tagLength:128},key,concat(data,tag)));}
  globalThis.RTCodePairingCrypto={endpoint,derive,seal,open};
})();
