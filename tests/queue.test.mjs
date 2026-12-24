import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {openDatabase} from '../scripts/sqlite.mjs';import {openBucket} from '../scripts/bucket.mjs';import {handleApi} from '../worker/api.js';
import {runRenderOnce} from '../tools/render/runner.mjs';import {cleanRenderManifest,RENDER_LIMITS} from '../worker/render-queue.js';
const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site',token='test-fixture-only-render-worker-token-long-enough';
const req=(path,method='GET',body,user='alice',headers={})=>new Request(origin+path,{method,headers:{origin,...(user?{'oai-authenticated-user-id':user}:{}),...headers},...(body!==undefined?{body:typeof body==='object'&&!ArrayBuffer.isView(body)?JSON.stringify(body):body}:{})});
const worker=(env,path,method='POST',lease,body,headers={})=>handleApi(req('/api/render/worker/'+path,method,body,null,{Authorization:'Bearer '+token,...(lease?{'X-Render-Lease':lease}:{}),...headers}),env);
const submit=(env,id,key=crypto.randomUUID(),user='alice',settings={})=>handleApi(req('/api/render/jobs','POST',{requestId:key,clips:[{mediaId:id,trimStart:0,trimEnd:.9,overlay:'Test overlay'}],settings},user,{'content-type':'application/json'}),env);
const credits=async(env,user='alice')=>(await (await handleApi(req('/api/render/credits','GET',undefined,user),env)).json());
async function fixture(fn){
 const dir=await mkdtemp(join(tmpdir(),'ugc-queue-')),DB=openDatabase(),BUCKET=await openBucket(join(dir,'bucket')),env={DB,BUCKET,RENDER_WORKER_ENABLED:'true',RENDER_WORKER_TOKEN:token};
 try{const src=join(dir,'source.mp4');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=green:s=320x240:r=24:d=1.2','-c:v','libx264','-pix_fmt','yuv420p',src]);const bytes=await readFile(src);
  const store=async(user)=>{const r=await handleApi(req('/api/media','POST',bytes,user,{'content-type':'video/mp4','x-ugc-filename':'sample.mp4'}),env);assert.equal(r.status,201);return (await r.json()).asset.id;};
  await fn({env,dir,bytes,store});
 }finally{DB.close();await rm(dir,{recursive:true,force:true});}
}
test('render manifest rejects invalid IDs, trims and file count; only verified plan caps',()=>{assert.deepEqual(RENDER_LIMITS,{Free:1,Creator:20,Professional:60,Business:120});const id=crypto.randomUUID();assert.throws(()=>cleanRenderManifest({clips:[{mediaId:'../bad'}]}));assert.throws(()=>cleanRenderManifest({clips:[{mediaId:id,trimStart:10,trimEnd:2}]}));assert.throws(()=>cleanRenderManifest({clips:Array(9).fill({mediaId:id})}));assert.equal(cleanRenderManifest({clips:[{mediaId:id}],settings:{color:'bad'}}).settings.color,'#ffffff');});
test('disabled or offline render service does not reserve credits; worker service is token-protected',async()=>fixture(async({env,store})=>{
 const id=await store('alice');assert.equal((await submit({...env,RENDER_WORKER_ENABLED:'false'},id)).status,503);assert.equal((await submit(env,id)).status,503);
 assert.equal((await handleApi(req('/api/render/worker/claim','POST',undefined,null,{'Authorization':'Bearer incorrect'}),env)).status,401);
 assert.equal((await credits(env)).reserved,0);assert.equal((await credits(env)).workerOnline,false);
 assert.equal((await worker(env,'claim')).status,200);assert.equal((await credits(env)).workerOnline,true);
}));
test('queue idempotency, ownership, active input deletion protection and cancellation restore credits',async()=>fixture(async({env,store})=>{
 const id=await store('alice'),foreign=await store('bob');await worker(env,'claim');
 assert.equal((await submit(env,foreign)).status,409);
 const key=crypto.randomUUID(),r=await submit(env,id,key);assert.equal(r.status,201);const {job}=await r.json();
 assert.equal((await submit(env,id,key)).status,200);assert.equal((await submit(env,id,key,'alice',{resolution:1080})).status,409);assert.equal((await submit(env,id)).status,409);
 assert.equal((await credits(env)).reserved,1);assert.equal((await credits(env)).remaining,0);
 assert.equal((await handleApi(req('/api/render/jobs/'+job.id,'GET',undefined,'bob'),env)).status,404);
 assert.equal((await handleApi(req('/api/media/'+id,'DELETE'),env)).status,409);
 assert.equal((await handleApi(req('/api/render/jobs/'+job.id,'DELETE'),env)).status,200);
 assert.equal((await credits(env)).remaining,1);assert.equal((await handleApi(req('/api/media/'+id,'DELETE'),env)).status,200);
}));
test('cloud job: real FFmpeg worker reads authorized source, renders, saves private MP4, consumes exactly one credit', {timeout:90000},async()=>fixture(async({env,store,dir})=>{
 const id=await store('alice');await worker(env,'claim');const r=await submit(env,id,crypto.randomUUID(),'alice',{color:'#c12020',watermark:true,brand:'Example'});assert.equal(r.status,201);const {job}=await r.json();
 const result=await runRenderOnce({origin,token,fetcher:async(url,opts)=>handleApi(new Request(url,opts),env)});
 assert.equal(result.state,'succeeded',JSON.stringify(result));const done=await (await handleApi(req('/api/render/jobs/'+job.id),env)).json();assert.equal(done.job.state,'succeeded');assert.equal(done.job.outputId,result.outputId);
 const response=await handleApi(req('/api/media/'+result.outputId+'/content'),env);assert.equal(response.status,200);const output=join(dir,'finished.mp4');await writeFile(output,Buffer.from(await response.arrayBuffer()));
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output]));const v=probe.streams.find(s=>s.codec_type==='video');assert.equal(v.codec_name,'h264');assert.equal(v.width,720);assert.equal(v.height,1280);assert.ok(Number(probe.format.duration)>.6);assert.equal((await credits(env)).used,1);assert.equal((await credits(env)).reserved,0);assert.equal((await handleApi(req('/api/media/'+result.outputId+'/content','GET',undefined,'bob'),env)).status,404);
}));
test('expired leases cannot read inputs or complete results; infra retries up to three attempts and releases credits',async()=>fixture(async({env,store})=>{
 const id=await store('alice');await worker(env,'claim');const {job}=await (await submit(env,id)).json();
 const first=(await (await worker(env,'claim')).json()).job;assert.equal(first.id,job.id);
 assert.equal((await worker(env,job.id+'/input/'+crypto.randomUUID(),'GET',first.leaseId)).status,404);
 env.DB.raw.prepare('UPDATE render_jobs SET lease_expires=0 WHERE id=?').run(job.id);
 assert.equal((await worker(env,job.id+'/input/'+id,'GET',first.leaseId)).status,409);
 const second=(await (await worker(env,'claim')).json()).job;assert.equal(second.attempt,2);assert.notEqual(first.leaseId,second.leaseId);
 env.DB.raw.prepare('UPDATE render_jobs SET lease_expires=0 WHERE id=?').run(job.id);const third=(await (await worker(env,'claim')).json()).job;assert.equal(third.attempt,3);
 env.DB.raw.prepare('UPDATE render_jobs SET lease_expires=0 WHERE id=?').run(job.id);assert.equal((await (await worker(env,'claim')).json()).job,null);assert.equal((await (await handleApi(req('/api/render/jobs/'+job.id),env)).json()).job.state,'failed');assert.equal((await credits(env)).remaining,1);
}));
