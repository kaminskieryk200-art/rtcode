'use strict';
const crypto=require('node:crypto'),{seal,open}=require('./pairing-crypto');
// Per-device encrypted provider profile. No transport or cloud persistence here.
const salt=Buffer.from('RTcode-provider-vault-v1'),info=Buffer.from('phone-to-desktop');
const validId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(s);
function aad(account,device){if(!validId(account)||!validId(device))throw Error('Invalid vault identity');return Buffer.from(JSON.stringify(['RTcode-provider-vault-v1',account,device]));}
function derived(master){if(!Buffer.isBuffer(master)||master.length!==32)throw Error('Invalid pairing key');return Buffer.from(crypto.hkdfSync('sha256',master,salt,info,32));}
function encrypt(master,account,device,profile){let plaintext=Buffer.from(JSON.stringify(profile));if(plaintext.length>65536)throw Error('Profile too large');return seal(derived(master),plaintext,aad(account,device));}
function decrypt(master,account,device,packet){const value=JSON.parse(open(derived(master),packet,aad(account,device)).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value)||!value.cfg||typeof value.cfg!=='object')throw Error('Invalid provider profile');return value;}
module.exports={encrypt,decrypt};
