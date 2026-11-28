'use strict';
const crypto=require('node:crypto');
const {endpoint,derive}=require('./pairing-crypto');
// State machine only. Transport must bind messages to the account/session; six-digit
// SAS must be compared and explicitly accepted on both physical devices.
const b64=b=>Buffer.from(b).toString('base64');
const un64=(s,length)=>{if(typeof s!=='string'||s.length>1024)throw Error('Invalid encoding');const b=Buffer.from(s,'base64');if(b.length!==length||b64(b)!==s)throw Error('Invalid encoding');return b;};
const equal=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(a,b);
function proof(key,role,session){return crypto.createHmac('sha256',key).update('RTcode-confirm-v1\0').update(role).update('\0').update(session).digest();}
class PairingSession {
 constructor(role,sessionId,{now=Date.now,ttl=120000}={}){
  if(!['desktop','phone'].includes(role)||!/^[-a-zA-Z0-9_]{16,128}$/.test(sessionId)||ttl<1000||ttl>300000)throw Error('Invalid pairing session');
  this.role=role;this.sessionId=sessionId;this.now=now;this.deadline=now()+ttl;this.ephemeral=endpoint();this.localApproved=false;this.remoteApproved=false;this.key=null;this.sas=null;this.closed=false;this.nonce=role==='desktop'?crypto.randomBytes(32):null;
 }
 ensure(){if(this.closed)throw Error('Session closed');if(this.now()>=this.deadline){this.cancel();throw Error('Session expired');}}
 offer(){this.ensure();if(this.role!=='desktop'||this.key)throw Error('Invalid state');return {publicKey:b64(this.ephemeral.publicKey),nonce:b64(this.nonce)};}
 acceptOffer(offer){this.ensure();if(this.role!=='phone'||this.key)throw Error('Invalid state');let pub=un64(offer.publicKey,65),nonce=un64(offer.nonce,32);const own=b64(this.ephemeral.publicKey);this._set(pub,nonce);return {publicKey:own};}
 acceptAnswer(answer){this.ensure();if(this.role!=='desktop'||this.key)throw Error('Invalid state');this._set(un64(answer.publicKey,65),this.nonce);}
 _set(remote,nonce){let shared=this.ephemeral.shared(remote),d=this.role==='desktop'?this.ephemeral.publicKey:remote,p=this.role==='phone'?this.ephemeral.publicKey:remote;let result=derive(shared,d,p,nonce);shared.fill(0);this.key=result.key;this.sas=result.sas;this.ephemeral=null;}
 approve(){this.ensure();if(!this.key||this.localApproved)throw Error('Invalid state');this.localApproved=true;return b64(proof(this.key,this.role,this.sessionId));}
 acceptApproval(signature){this.ensure();if(!this.key||this.remoteApproved)throw Error('Invalid state');const remote=this.role==='desktop'?'phone':'desktop';if(!equal(un64(signature,32),proof(this.key,remote,this.sessionId)))throw Error('Invalid confirmation');this.remoteApproved=true;}
 finish(){this.ensure();if(!this.localApproved||!this.remoteApproved)throw Error('Both devices must approve');const key=Buffer.from(crypto.hkdfSync('sha256',this.key,Buffer.from(this.sessionId),Buffer.from('RTcode-persistent-key-v1'),32));this.cancel();return key;}
 cancel(){this.closed=true;if(this.key)this.key.fill(0);this.key=null;this.ephemeral=null;this.sas=null;}
}
module.exports={PairingSession};
