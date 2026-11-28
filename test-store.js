'use strict';
// Device store: identity validation, key handling, permissions.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DeviceStore}=require('./lib/device-store');

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtcode-store-'));
const store=new DeviceStore(dir);
const key=Buffer.alloc(32,3);
const id='device-0123456789abcdef';

store.add(id,'Komputer',key);
assert.equal(store.get(id).id,id);
assert.equal(store.list().length,1);
assert.equal(store.get(id).key.toString('hex'),key.toString('hex'));

// Invalid identities and key sizes must be refused.
assert.throws(()=>store.add('short','x',key),/Invalid device/);
assert.throws(()=>store.add(id,'x',Buffer.alloc(16)),/Invalid device/);

// Revoking removes the device and the key material.
assert.equal(store.revoke(id),true);
assert.equal(store.revoke(id),false);
assert.equal(store.list().length,0);
assert.equal(store.get(id),null);

// The store file must not be readable by other users.
const file=path.join(dir,'devices.json');
if(process.platform!=='win32'&&fs.existsSync(file))assert.equal(fs.statSync(file).mode&0o077,0);
console.log('ok - test-store');
