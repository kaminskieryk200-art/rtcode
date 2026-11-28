'use strict';
const crypto=require('node:crypto'),{seal,open}=require('./pairing-crypto');
// Individual packets bind direction, device id, id and creation time to AEAD.
// Caller must store replay IDs durably and atomically across restarts.
const idPattern=/^[a-zA-Z0-9_-]{16,128}$/;
function keyFor(key,direction){if(!Buffer.isBuffer(key)||key.length!==32||!['phone-to-desktop','desktop-to-phone'].includes(direction))throw Error('Invalid key/direction');return Buffer.from(crypto.hkdfSync('sha256',key,Buffer.from('RTcode-messages-v1'),Buffer.from(direction),32));}
function aad(device,direction,id,created){return Buffer.from(JSON.stringify(['RTcode-message-v1',device,direction,id,created]));}
function create(key,device,direction,body,now=Date.now()){if(!idPattern.test(device)||!Number.isSafeInteger(now))throw Error('Invalid envelope');const id=crypto.randomBytes(24).toString('base64url');const plain=Buffer.from(JSON.stringify(body));if(plain.length>65536)throw Error('Message too large');const packet=seal(keyFor(key,direction),plain,aad(device,direction,id,now));return {device,direction,id,created:now,...packet};}
function read(key,envelope,expectedDevice,expectedDirection,now=Date.now()){const e=envelope;if(!e||e.device!==expectedDevice||e.direction!==expectedDirection||!idPattern.test(e.id)||!Number.isSafeInteger(e.created)||e.created>now+30000||e.created<now-300000)throw Error('Invalid or expired envelope');return JSON.parse(open(keyFor(key,e.direction),e,aad(e.device,e.direction,e.id,e.created)).toString('utf8'));}
module.exports={create,read};
