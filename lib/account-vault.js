'use strict';
const crypto=require('node:crypto');
// v1 key derivation is intentionally fixed; credentials must never be logged.
// Account password changes/recovery require explicit re-encryption/recovery.
const iterations=600000;
function keyFromPassword(password,salt){if(typeof password!=='string'||!password||!Buffer.isBuffer(salt)||salt.length!==16)throw Error('Invalid account vault parameters');return crypto.pbkdf2Sync(Buffer.from(password,'utf8'),salt,iterations,32,'sha256');}
function aad(account){if(typeof account!=='string'||!/^[-a-z0-9]{36}$/i.test(account))throw Error('Invalid account');return Buffer.from(JSON.stringify(['RTcode-account-vault-v1',account]));}
function decrypt(key,account,packet){if(!Buffer.isBuffer(key)||key.length!==32||!packet)throw Error('Invalid vault');const nonce=Buffer.from(packet.nonce,'base64'),tag=Buffer.from(packet.tag,'base64'),data=Buffer.from(packet.ciphertext,'base64');if(nonce.length!==12||tag.length!==16||data.length>65536)throw Error('Invalid vault');const cipher=crypto.createDecipheriv('aes-256-gcm',key,nonce);cipher.setAAD(aad(account));cipher.setAuthTag(tag);const v=JSON.parse(Buffer.concat([cipher.update(data),cipher.final()]).toString('utf8'));if(!v||typeof v!=='object'||!v.cfg||typeof v.cfg!=='object')throw Error('Invalid profile');return v;}
module.exports={keyFromPassword,decrypt};
