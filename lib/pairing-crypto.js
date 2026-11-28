'use strict';
// Pairing cryptography only: transport, authentication and user approval are separate.
const crypto=require('node:crypto');
const DOMAIN=Buffer.from('RTcode-pair-v1\0','utf8');
function endpoint(){const ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();return {publicKey:ecdh.getPublicKey(),shared(remote){const key=Buffer.from(remote);if(key.length!==65||key[0]!==4)throw Error('Invalid P-256 public key');return ecdh.computeSecret(key);}};}
function derive(shared,desktopPublic,phonePublic,nonce){
 const a=Buffer.from(desktopPublic),b=Buffer.from(phonePublic),n=Buffer.from(nonce);
 if(a.length!==65||b.length!==65||n.length!==32||Buffer.from(shared).length!==32)throw Error('Invalid handshake');
 const context=Buffer.concat([DOMAIN,a,b,n]);const info=crypto.createHash('sha256').update(context).digest();
 const key=Buffer.from(crypto.hkdfSync('sha256',shared,n,Buffer.concat([DOMAIN,info]),32));
 const mac=crypto.createHmac('sha256',key).update('RTcode-pair-verification-v1').digest();
 // A human-readable verification number, not a bearer credential or lookup code.
 const sas=String(mac.readUInt32BE(0)%1000000).padStart(6,'0');
 return {key,sas};
}
function seal(key,plaintext,aad){
 if(Buffer.from(key).length!==32)throw Error('Invalid key');const nonce=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(aad));const ciphertext=Buffer.concat([cipher.update(Buffer.from(plaintext)),cipher.final()]);return {nonce:nonce.toString('base64'),ciphertext:ciphertext.toString('base64'),tag:cipher.getAuthTag().toString('base64')};
}
function open(key,packet,aad){
 const nonce=Buffer.from(packet.nonce,'base64'),tag=Buffer.from(packet.tag,'base64'),data=Buffer.from(packet.ciphertext,'base64');if(Buffer.from(key).length!==32||nonce.length!==12||tag.length!==16||data.length>1024*1024)throw Error('Invalid packet');
 const cipher=crypto.createDecipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(tag);return Buffer.concat([cipher.update(data),cipher.final()]);
}
module.exports={endpoint,derive,seal,open};
