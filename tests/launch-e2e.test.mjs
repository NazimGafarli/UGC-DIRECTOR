import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import worker from '../dist/server/index.js';
import {openDatabase} from '../scripts/sqlite.mjs';
import {openBucket} from '../scripts/bucket.mjs';
import {runRenderOnce} from '../tools/render/runner.mjs';
const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site',token='local-launch-fixture-token-only-at-least-32';
const fixture=async fn=>{const dir=await mkdtemp(join(tmpdir(),'ugc-launch-e2e-')),DB=openDatabase(),BUCKET=await openBucket(join(dir,'bucket')),env={DB,BUCKET,RENDER_WORKER_ENABLED:'true',RENDER_WORKER_TOKEN:token};try{
 const invoke=(path,method='GET',user=null,headers={},body)=>worker.fetch(new Request(origin+path,{method,headers:{origin,...(user?{'oai-authenticated-user-id':user}:{}),...headers},...(body!==undefined?{body}:{})}),env);
 const runner=(path,method='POST',lease)=>invoke('/api/render/worker/'+path,method,null,{authorization:'Bearer '+token,...(lease?{'x-render-lease':lease}:{})});
 const makeClip=async(name,size)=>{const path=join(dir,name+'.mp4');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',`color=c=blue:s=${size}:r=24:d=1.2`,'-c:v','libx264','-pix_fmt','yuv420p',path]);return readFile(path);};
 const upload=async(user,bytes)=>{const r=await invoke('/api/media','POST',user,{'content-type':'video/mp4','x-upload-key':crypto.randomUUID()},bytes);assert.equal(r.status,201);return (await r.json()).asset.id;};
 const submit=(user,mediaIds,key=crypto.randomUUID(),resolution=720)=>invoke('/api/render/jobs','POST',user,{'content-type':'application/json'},JSON.stringify({requestId:key,clips:mediaIds.map(mediaId=>({mediaId,trimStart:.1,trimEnd:1,overlay:'Verified local fixture'})),settings:{resolution,fit:'cover',audio:false}}));
 await fn({dir,env,invoke,runner,makeClip,upload,submit});
 }finally{DB.close();await rm(dir,{recursive:true,force:true});}};

test('built production bundle handles 20 concurrent accounts, duplicated submissions, unique leases, cancellations and isolated credits', {timeout:60000},async()=>fixture(async({invoke,runner,makeClip,upload,submit})=>{
 const names=Array.from({length:20},(_,i)=>`fixture-customer-${i}`),bytes=await makeClip('sample','320x240');
 const media=await Promise.all(names.map(user=>upload(user,bytes)));assert.equal(new Set(media).size,names.length);
 const scopes=await Promise.all(names.map(async user=>(await (await invoke('/api/status','GET',user)).json()).deviceScope));assert.equal(new Set(scopes).size,names.length);
 await runner('claim');
 const keys=names.map(()=>crypto.randomUUID());
 const results=await Promise.all(names.flatMap((user,i)=>[submit(user,[media[i]],keys[i]),submit(user,[media[i]],keys[i])]));assert.equal(results.filter(r=>r.status===201).length,20);assert.equal(results.filter(r=>r.status===200).length,20);
 const jobs=await Promise.all(results.map(async r=>(await r.json()).job));assert.equal(new Set(jobs.map(j=>j.id)).size,20);
 const claimed=await Promise.all(Array.from({length:20},()=>runner('claim').then(r=>r.json())));assert.equal(new Set(claimed.map(x=>x.job.id)).size,20);assert.equal(new Set(claimed.map(x=>x.job.leaseId)).size,20);
 for(let i=0;i<names.length;i++){
  const user=names[i],other=names[(i+1)%names.length],job=jobs[i*2];assert.equal((await invoke('/api/render/jobs/'+job.id,'GET',other)).status,404);assert.equal((await invoke('/api/media/'+media[i]+'/content','GET',other)).status,404);
  const credit=await (await invoke('/api/render/credits','GET',user)).json();assert.equal(credit.reserved,1);assert.equal(credit.remaining,0);
  assert.equal((await invoke('/api/render/jobs/'+job.id,'DELETE',user)).status,200);
 }
 for(const user of names){const credit=await (await invoke('/api/render/credits','GET',user)).json();assert.equal(credit.remaining,1);assert.equal(credit.reserved,0);}
 assert.equal((await (await runner('claim')).json()).job,null);
}));

test('built production bundle processes two different aspect ratios into a real private 1080p MP4', {timeout:90000},async()=>fixture(async({dir,env,invoke,runner,makeClip,upload,submit})=>{
 const first=await upload('fixture-creator',await makeClip('horizontal','320x240')),second=await upload('fixture-creator',await makeClip('vertical','240x320'));
 await runner('claim');const r=await submit('fixture-creator',[first,second],crypto.randomUUID(),1080);assert.equal(r.status,201);const job=(await r.json()).job;
 const result=await runRenderOnce({origin,token,fetcher:(url,opts)=>worker.fetch(new Request(url,opts),env)});assert.equal(result.state,'succeeded',JSON.stringify(result));assert.equal(result.jobId,job.id);
 const output=await invoke('/api/media/'+result.outputId+'/content','GET','fixture-creator');assert.equal(output.status,200);const path=join(dir,'finished.mp4');await writeFile(path,Buffer.from(await output.arrayBuffer()));
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path]));const video=probe.streams.find(s=>s.codec_type==='video');assert.equal(video.width,1080);assert.equal(video.height,1920);assert.equal(video.codec_name,'h264');assert.ok(Number(probe.format.duration)>=1.6);assert.ok(Number(probe.format.size)<25*1024*1024);
 assert.equal((await invoke('/api/media/'+result.outputId+'/content','GET','fixture-intruder')).status,404);assert.equal((await invoke('/api/media/'+result.outputId+'/content','GET',null)).status,401);
 const credits=await (await invoke('/api/render/credits','GET','fixture-creator')).json();assert.equal(credits.used,1);assert.equal(credits.reserved,0);
}));
