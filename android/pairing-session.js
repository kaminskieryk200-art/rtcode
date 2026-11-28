/* Mobile handshake state; network transport, storage and user approval UI are separate. */
(() => {
  const C=globalThis.RTCodePairingCrypto,enc=new TextEncoder();
  const b64=b=>{let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s);};
  const un64=(s,len)=>{if(typeof s!=='string'||s.length>1024)throw Error('Invalid encoding');const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(b.length!==len||b64(b)!==s)throw Error('Invalid encoding');return b;};
  async function proof(key,role,id){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode('RTcode-confirm-v1\0'+role+'\0'+id)));}
  class PairingSession {
    static async create(sessionId,{now=Date.now,ttl=120000}={}){if(!/^[-a-zA-Z0-9_]{16,128}$/.test(sessionId)||ttl<1000||ttl>300000)throw Error('Invalid pairing session');const self=new PairingSession();self.id=sessionId;self.now=now;self.deadline=now()+ttl;self.ephemeral=await C.endpoint();self.localApproved=false;self.remoteApproved=false;self.closed=false;self.key=null;return self;}
    ensure(){if(this.closed)throw Error('Session closed');if(this.now()>=this.deadline){this.cancel();throw Error('Session expired');}}
    async acceptOffer(offer){this.ensure();if(this.key)throw Error('Invalid state');const desktop=un64(offer.publicKey,65),nonce=un64(offer.nonce,32),own=this.ephemeral.publicKey,shared=await this.ephemeral.shared(desktop),d=await C.derive(shared,desktop,own,nonce);shared.fill(0);this.key=d.key;this.sas=d.sas;this.ephemeral=null;return {publicKey:b64(own)};}
    async approve(){this.ensure();if(!this.key||this.localApproved)throw Error('Invalid state');this.localApproved=true;return b64(await proof(this.key,'phone',this.id));}
    async acceptApproval(signature){this.ensure();if(!this.key||this.remoteApproved)throw Error('Invalid state');const got=un64(signature,32),expected=await proof(this.key,'desktop',this.id);let diff=0;for(let i=0;i<32;i++)diff|=got[i]^expected[i];if(diff)throw Error('Invalid confirmation');this.remoteApproved=true;}
    async finish(){this.ensure();if(!this.localApproved||!this.remoteApproved)throw Error('Both devices must approve');const k=await crypto.subtle.importKey('raw',this.key,'HKDF',false,['deriveBits']);const output=new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:enc.encode(this.id),info:enc.encode('RTcode-persistent-key-v1')},k,256));this.cancel();return output;}
    cancel(){this.closed=true;if(this.key)this.key.fill(0);this.key=null;this.ephemeral=null;this.sas=null;}
  }
  globalThis.RTCodePairingSession=PairingSession;
})();
