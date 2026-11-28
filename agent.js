#!/usr/bin/env node
'use strict';
// RTcode experimental workspace agent: authenticated encrypted requests, no shell.
const fs=require('fs/promises'), path=require('path'), crypto=require('crypto'), os=require('os');
const {ReplayJournal}=require('./lib/replay-journal');
const MAX=64*1024;
const sha=(x)=>crypto.createHash('sha256').update(x).digest('hex');
function makeCipher(secret){const key=crypto.createHash('sha256').update('rtcode-v1-key:'+secret).digest();return {
 seal(object){let iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(object)),c.final(),c.getAuthTag()]);return {iv:iv.toString('base64'),data:data.toString('base64')};},
 open(packet){let iv=Buffer.from(packet.iv,'base64'),buf=Buffer.from(packet.data,'base64');if(iv.length!==12||buf.length<16||buf.length>MAX*2)throw Error('invalid frame');let d=crypto.createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(buf.subarray(-16));return JSON.parse(Buffer.concat([d.update(buf.subarray(0,-16)),d.final()]).toString());}
};}
function workspace(root){return {
 async resolve(rel){if(typeof rel!=='string'||rel.includes('\0')||path.isAbsolute(rel)||rel.split(/[\\/]/).includes('..'))throw Error('Invalid path');let full=path.resolve(root,rel||'.');if(full!==root&&!full.startsWith(root+path.sep))throw Error('Outside workspace');let real=await fs.realpath(full);if(real!==root&&!real.startsWith(root+path.sep))throw Error('Outside workspace');return real;},
 async list(rel){let dir=await this.resolve(rel),entries=await fs.readdir(dir,{withFileTypes:true});return entries.filter(e=>!e.isSymbolicLink()&&(e.isFile()||e.isDirectory())).sort((a,b)=>Number(b.isDirectory())-Number(a.isDirectory())||a.name.localeCompare(b.name)).slice(0,500).map(e=>({name:e.name,type:e.isDirectory()?'dir':'file'}));},
 async read(rel){let f=await this.resolve(rel),st=await fs.stat(f);if(!st.isFile()||st.size>MAX)throw Error('Not a text file or exceeds 64 KB');let b=await fs.readFile(f);if(b.includes(0))throw Error('Binary file');let content;try{content=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{throw Error('File is not valid UTF-8')};return {content,hash:sha(b)};},
 async write(rel,content,expected){if(typeof content!=='string'||Buffer.byteLength(content)>MAX||typeof expected!=='string')throw Error('Invalid write');let f=await this.resolve(rel),old=await fs.readFile(f);if(sha(old)!==expected)throw Error('File changed on computer. Reload before saving.');await fs.writeFile(f,content,'utf8');return {hash:sha(Buffer.from(content))};}
};}
async function main(){
 const {createClient}=require('@supabase/supabase-js');const args=process.argv.slice(2); if(!args[0]){console.log('Usage: node agent.js /path/to/project');process.exit(1);}
 const root=await fs.realpath(args[0]);if(!(await fs.stat(root)).isDirectory())throw Error('Expected a directory');
 const secret=crypto.randomBytes(32).toString('hex'), channel='rtcode-secure-v1-'+sha('rtcode-v1-channel:'+secret), cipher=makeCipher(secret),ws=workspace(root);
 const url=process.env.RTCODE_SUPABASE_URL||'https://zxmnhbkqhupoaaocwzhw.supabase.co';
 const anon=process.env.RTCODE_SUPABASE_KEY||'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp4bW5oYmtxaHVwb2Fhb2N3emh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzMDUzODgsImV4cCI6MjA5OTg4MTM4OH0.l8L6jB4EuLQ_K-GsrQIF770j43lV3yC_q22DcxegpMo';
 // Durable replay protection: request ids are journalled on disk, so a captured
 // ciphertext cannot be replayed after the agent restarts.
 let ch=createClient(url,anon).channel(channel,{config:{broadcast:{self:false}}});
 const journal=new ReplayJournal(path.join(os.homedir(),'.rtcode','replay'));
 const seen=new Set();
 ch.on('broadcast',{event:'request'},async ({payload})=>{let r;try{r=cipher.open(payload);if(!r||!/^\w{1,80}$/.test(r.id))return;if(!journal.consume(r.id))return;seen.add(r.id);if(seen.size>10000){console.error('Session request limit reached; restart agent.');process.exit(1);}let result;
 if(r.op==='hello')result={rootName:path.basename(root)};else if(r.op==='list')result=await ws.list(r.path);else if(r.op==='read')result=await ws.read(r.path);else if(r.op==='write')result=await ws.write(r.path,r.content,r.hash);else throw Error('Unsupported operation');
 await ch.send({type:'broadcast',event:'response',payload:cipher.seal({id:r.id,result})});
 }catch(e){if(r?.id)await ch.send({type:'broadcast',event:'response',payload:cipher.seal({id:r.id,error:String(e.message||e)})});}});
 ch.subscribe(status=>{if(status==='SUBSCRIBED'){console.log('\nRTcode workspace (experimental)\nFolder:',root,'\nPairing secret (keep private):\n'+secret+'\nStop: Ctrl+C\n');}else if(['CHANNEL_ERROR','TIMED_OUT'].includes(status))console.error('Realtime:',status);});
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={makeCipher,workspace,sha};
