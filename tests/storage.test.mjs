import packageRelease from '../package.json' with {type:'json'};
import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../scripts/sqlite.mjs';
import {openBucket} from '../scripts/bucket.mjs';
import {handleApi} from '../worker/api.js';
import {MEDIA_ACCOUNT_LIMIT,MEDIA_FILE_LIMIT,MEDIA_COUNT_LIMIT,mediaParseRange,mediaFilename,mediaLooksValid} from '../worker/storage.js';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site';
const logo=await readFile(new URL('../web/logo.png',import.meta.url));
const req=(path,method='GET',user='alice',headers={},body)=>new Request(origin+path,{method,headers:{origin,...(user?{'oai-authenticated-user-id':user}:{}),...headers},...(body?{body}:{})});
async function fixture(fn){const dir=await mkdtemp(join(tmpdir(),'ugc-storage-'));const DB=openDatabase(),BUCKET=await openBucket(dir);try{await fn({DB,BUCKET});}finally{DB.close();await rm(dir,{recursive:true,force:true});}}
const upload=(env,user='alice',file=logo,headers={})=>handleApi(req('/api/media','POST',user,{'content-type':'image/png','x-ugc-filename':encodeURIComponent('sample.png'),...headers},file),env);
test('cloud media requires account identity and exact write origin',async()=>fixture(async env=>{
 assert.equal((await handleApi(req('/api/media','GET',null),env)).status,401);
 const health=await handleApi(req('/api/health','GET',null),env);assert.equal(health.status,200);assert.deepEqual(await health.json(),{version:packageRelease.version,database:true,schemaReady:true,objectStorage:true,billingConfigured:false,aiConfigured:false,visionConfigured:false,transcriptionConfigured:false,renderConfigured:false,renderWorkerOnline:false,billingMode:null,webhookConfigured:false,liveCheckoutReady:false});
 assert.equal((await upload(env,'alice',logo,{origin:'https://foreign.example'})).status,403);
 assert.equal((await handleApi(req('/api/media'),{DB:env.DB})).status,503);
 assert.equal((await upload(env,'alice',logo,{'content-type':'text/html'})).status,415);
 assert.equal((await upload(env,'alice',Buffer.from('<script>hi</script>'))).status,415);
 assert.equal((await upload(env,'alice',logo,{'content-length':String(MEDIA_FILE_LIMIT+1)})).status,413);
}));
test('media upload, account isolation, private downloads, complete bytes, range and deletion',async()=>fixture(async env=>{
 const res=await upload(env);assert.equal(res.status,201);const {asset}=await res.json();assert.equal(asset.filename,'sample.png');assert.equal(asset.state,'ready');assert.equal(asset.size_bytes,logo.length);
 const a=await (await handleApi(req('/api/media'),env)).json();assert.equal(a.count,1);assert.equal(a.usedBytes,logo.length);assert.equal(a.limitBytes,MEDIA_ACCOUNT_LIMIT);
 const b=await (await handleApi(req('/api/media','GET','bob'),env)).json();assert.equal(b.count,0);
 const path='/api/media/'+asset.id;
 assert.equal((await handleApi(req(path+'/content','GET','bob'),env)).status,404);
 assert.equal((await handleApi(req(path,'DELETE','bob'),env)).status,404);
 const full=await handleApi(req(path+'/content'),env);assert.equal(full.status,200);assert.match(full.headers.get('cache-control'),/private/);assert.equal(full.headers.get('content-disposition'),'attachment; filename="sample.png"');assert.deepEqual(Buffer.from(await full.arrayBuffer()),logo);
 const partial=await handleApi(req(path+'/content','GET','alice',{range:'bytes=12-31'}),env);assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),'bytes 12-31/'+logo.length);assert.deepEqual(Buffer.from(await partial.arrayBuffer()),logo.subarray(12,32));
 assert.equal((await handleApi(req(path+'/content','GET','alice',{range:'bytes=999999999-'}),env)).status,416);
 assert.equal((await handleApi(req(path+'/content','HEAD'),env)).headers.get('content-length'),String(logo.length));
 assert.equal((await handleApi(req(path,'DELETE','alice',{origin:'https://foreign.example'}),env)).status,403);
 assert.equal((await handleApi(req(path,'DELETE'),env)).status,200);
 assert.equal((await handleApi(req(path+'/content'),env)).status,404);assert.equal(await env.BUCKET.get('media/'+asset.id),null);
 assert.equal((await (await handleApi(req('/api/media'),env)).json()).usedBytes,0);
}));
test('atomic storage reservation stops competing requests from exceeding quotas',async()=>fixture(async env=>{
 const insert=env.DB.raw.prepare("INSERT INTO media_assets(id,user_id,filename,mime_type,size_bytes,state) VALUES(?,?,?,?,?,'ready')");
 for(let i=0;i<3;i++)insert.run(crypto.randomUUID(),'alice','large.mp4','video/mp4',MEDIA_FILE_LIMIT);
 insert.run(crypto.randomUUID(),'alice','existing.mp4','video/mp4',MEDIA_FILE_LIMIT-logo.length);
 const rs=await Promise.all([upload(env),upload(env)]);assert.deepEqual(rs.map(x=>x.status).sort(),[201,429]);
 assert.equal((await (await handleApi(req('/api/media'),env)).json()).usedBytes,MEDIA_ACCOUNT_LIMIT);
 for(let i=0;i<MEDIA_COUNT_LIMIT;i++)insert.run(crypto.randomUUID(),'bob','small.jpg','image/jpeg',1);
 assert.equal((await upload(env,'bob')).status,429);
}));
test('incomplete uploads remain private; failed storage deletion can be retried',async()=>fixture(async env=>{
 const id=crypto.randomUUID();env.DB.raw.prepare("INSERT INTO media_assets(id,user_id,filename,mime_type,size_bytes,state) VALUES(?,?,?,?,?,'pending')").run(id,'alice','pending.png','image/png',logo.length);
 assert.equal((await handleApi(req('/api/media/'+id+'/content'),env)).status,404);
 assert.equal((await handleApi(req('/api/media/'+id,'DELETE'),env)).status,409);
 env.DB.raw.prepare("UPDATE media_assets SET created_at=datetime('now','-11 minutes') WHERE id=?").run(id);
 assert.equal((await handleApi(req('/api/media/'+id,'DELETE'),env)).status,200);
 const a=(await (await upload(env)).json()).asset;
 const failure={...env,BUCKET:{...env.BUCKET,delete:async()=>{throw Error('unavailable');}}};
 assert.equal((await handleApi(req('/api/media/'+a.id,'DELETE'),failure)).status,503);
 assert.equal((await handleApi(req('/api/media/'+a.id+'/content'),env)).status,404);
 assert.equal((await handleApi(req('/api/media/'+a.id,'DELETE'),env)).status,200);
}));
test('media range parser and filename safe defaults',()=>{
 assert.deepEqual(mediaParseRange('bytes=-4',12),{offset:8,length:4,end:11});assert.deepEqual(mediaParseRange('bytes=2-',12),{offset:2,length:10,end:11});for(const s of ['bytes=3-2','bytes=-0','bytes=1-2,5-6','bytes=12-'])assert.equal(mediaParseRange(s,12),false);
 assert.match(mediaFilename(encodeURIComponent('../../bad"\r\n<script>.exe'),'video/mp4'),/^[a-zA-Z0-9._ -]+\.mp4$/);
 assert.equal(mediaLooksValid(logo,'image/png'),true);assert.equal(mediaLooksValid(logo,'video/mp4'),false);
});
