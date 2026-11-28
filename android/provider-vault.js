/* Per-device encrypted provider profile; the pairing master is non-extractable. */
(() => {
 const enc=new TextEncoder(),dec=new TextDecoder(),valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(s);
 const to64=b=>{let s='';for(const n of b)s+=String.fromCharCode(n);return btoa(s)},from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 function aad(account,device){if(!valid(account)||!valid(device))throw Error('Invalid vault identity');return enc.encode(JSON.stringify(['RTcode-provider-vault-v1',account,device]));}
 async function derived(master){return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('RTcode-provider-vault-v1'),info:enc.encode('phone-to-desktop')},master,{name:'AES-GCM',length:256},false,['encrypt']);}
 async function encrypt(master,account,device,profile){const raw=enc.encode(JSON.stringify(profile));if(raw.length>65536)throw Error('Profile too large');const nonce=crypto.getRandomValues(new Uint8Array(12)),key=await derived(master),data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad(account,device),tagLength:128},key,raw));return {nonce:to64(nonce),ciphertext:to64(data.slice(0,-16)),tag:to64(data.slice(-16))};}
 globalThis.RTCodeProviderVault={encrypt};
})();
