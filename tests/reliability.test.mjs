import packageRelease from '../package.json' with {type:'json'};
import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {openDatabase} from '../scripts/sqlite.mjs';import {openBucket} from '../scripts/bucket.mjs';
import {handleApi} from '../worker/api.js';
import {runRenderOnce} from '../tools/render/runner.mjs';
import {scopedKeys,deviceMediaName,LEGACY_KEYS,legacyMediaIds} from '../web/device.js';
import {studioManifest,submitStudioRender} from '../web/studio-render.js';

const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site',token='local-fixture-render-token-at-least-thirty-two-characters';
const req=(path,method='GET',user='alice',h={},body)=>new Request(origin+path,{method,headers:{origin,...(user?{'oai-authenticated-user-id':user}:{}),...h},...(body!==undefined?{body}:{})});
const call=(env,...args)=>handleApi(req(...args),env);
const fixture=async fn=>{const dir=await mkdtemp(join(tmpdir(),'ugc-reliable-')),DB=openDatabase(),BUCKET=await openBucket(join(dir,'media'));try{await fn({DB,BUCKET,RENDER_WORKER_ENABLED:'true',RENDER_WORKER_TOKEN:token},dir);}finally{DB.close();await rm(dir,{recursive:true,force:true});}};
const logo=await readFile(new URL('../web/logo.png',import.meta.url));
const upload=(env,key,user='alice',body=logo)=>call(env,'/api/media','POST',user,{'content-type':'image/png','x-upload-key':key},body);

test('account-specific browser keys and media DB names are isolated; legacy references are explicit',async()=>fixture(async env=>{
 const a=await (await call(env,'/api/status')).json(),a2=await (await call(env,'/api/status')).json(),b=await (await call(env,'/api/status','GET','bob')).json();
 assert.equal(a.deviceScope,a2.deviceScope);assert.notEqual(a.deviceScope,b.deviceScope);assert.notEqual(a.deviceScope,'alice');
 assert.notEqual(scopedKeys(a.deviceScope).projects,scopedKeys(b.deviceScope).projects);assert.notEqual(deviceMediaName(a.deviceScope),deviceMediaName(b.deviceScope));
 assert.notEqual(scopedKeys('guest').captions,LEGACY_KEYS.captions);assert.throws(()=>scopedKeys('../unsafe'));const id=crypto.randomUUID();assert.deepEqual(legacyMediaIds([{photoId:id,clips:[{id},{id:'invalid'}]}]),[id]);
}));
test('concurrent repeated media requests reserve one object and reject content substitution; cleanup preserves ready assets',async()=>fixture(async env=>{
 const key=crypto.randomUUID(),r=await Promise.all(Array.from({length:8},()=>upload(env,key)));assert.equal(r.filter(x=>x.status===201).length,1);assert.ok(r.every(x=>[200,201,409].includes(x.status)));
 const ready=await (await upload(env,key)).json();assert.ok(ready.reused);const other=Buffer.from(logo);other[other.length-1]^=1;assert.equal((await upload(env,key,'alice',other)).status,409);assert.equal((await upload(env,key,'bob')).status,201);
 const stale=crypto.randomUUID();env.DB.raw.prepare("INSERT INTO media_assets(id,user_id,filename,mime_type,size_bytes,state,created_at) VALUES(?,?,?,?,?,'pending',datetime('now','-2 hours'))").run(stale,'alice','stale.png','image/png',logo.length);await env.BUCKET.put('media/'+stale,logo);
 assert.equal((await call(env,'/api/media/cleanup','POST','alice',{origin:'https://foreign.example'})).status,403);
 assert.deepEqual(await (await call(env,'/api/media/cleanup','POST')).json(),{cleaned:1});assert.equal(await env.BUCKET.head('media/'+stale),null);
 assert.equal((await call(env,'/api/media/'+ready.asset.id+'/content')).status,200);
 const data=await (await call(env,'/api/media')).json();assert.equal(data.count,1);
}));
test('live checkout is blocked even with a live Stripe key until the service launch gate passes',async()=>fixture(async env=>{
 Object.assign(env,{STRIPE_BILLING_ENABLED:'true',STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',STRIPE_PRICE_CREATOR:'price_creator',STRIPE_PRICE_PROFESSIONAL:'price_pro',STRIPE_PRICE_BUSINESS:'price_business'});
 const status=await (await call(env,'/api/status')).json();assert.equal(status.billing,true);assert.equal(status.newSubscriptions,false);
 const checkout=await call(env,'/api/billing/checkout','POST','alice',{'content-type':'application/json'},JSON.stringify({plan:'Creator'}));assert.equal(checkout.status,503);assert.match((await checkout.json()).error,/paused/);
}));
test('direct project-to-queue: original upload, private output MP4, lost completion response recovery, no double credits', {timeout:90000}, async()=>fixture(async(env,dir)=>{
 const source=join(dir,'source.mp4');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=320x240:r=24:d=1.2','-c:v','libx264','-pix_fmt','yuv420p',source]);const bytes=await readFile(source);
 const id=crypto.randomUUID(),p={clips:[{id,trimStart:.1,trimEnd:1,media:{seconds:1.2},overlay:'Reviewed caption'}],settings:{resolution:720,audio:false}};
 const worker=(path,method='POST',lease)=>call(env,'/api/render/worker/'+path,method,null,{authorization:'Bearer '+token,...(lease?{'x-render-lease':lease}:{})});
 await worker('claim');
 let uploads=0;const decode=async r=>{const j=await r.json();if(!r.ok)throw Error(j.error);return j;};
 const services={get:path=>call(env,path).then(decode),post:(path,data)=>call(env,path,'POST','alice',{'content-type':'application/json'},JSON.stringify(data)).then(decode),loadBlob:async()=>new Blob([bytes],{type:'video/mp4'}),upload:async(b,type,key)=>{uploads++;return (await decode(await call(env,'/api/media','POST','alice',{'content-type':type,'x-upload-key':key},b))).asset;},remember:a=>p.cloudSubmission=a};
 assert.throws(()=>studioManifest({...p,clips:[{...p.clips[0],trimEnd:0.15}]}));
 const job=await submitStudioRender(p,services);assert.equal(job.state,'queued');assert.equal((await submitStudioRender(p,services)).id,job.id);assert.equal(uploads,1);
 let dropped=false;const result=await runRenderOnce({origin,token,fetcher:async(url,opts)=>{const response=await handleApi(new Request(url,opts),env);if(url.endsWith('/complete')&&response.ok&&!dropped){dropped=true;throw Error('Simulated dropped successful upload response');}return response;}});
 assert.ok(dropped);assert.equal(result.state,'succeeded');assert.equal((await submitStudioRender(p,services)).outputId,result.outputId);assert.equal(uploads,1);
 const credits=await services.get('/api/render/credits');assert.equal(credits.used,1);assert.equal(credits.remaining,0);
 const output=await call(env,'/api/media/'+result.outputId+'/content');assert.equal(output.status,200);const path=join(dir,'finished.mp4');await writeFile(path,Buffer.from(await output.arrayBuffer()));
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path]));assert.equal(probe.streams[0].codec_name,'h264');assert.equal(probe.streams[0].height,1280);
 assert.equal((await call(env,'/api/media/'+result.outputId+'/content','GET','bob')).status,404);
}));
test('stale queued jobs release the month credit without a worker',async()=>fixture(async env=>{
 const id=crypto.randomUUID(),requestId=crypto.randomUUID(),month=new Date().toISOString().slice(0,7);
 env.DB.raw.prepare("INSERT INTO render_jobs(id,user_id,request_id,usage_month,plan,manifest_json,state,created_at) VALUES(?,?,?,?,?,?,'queued',datetime('now','-2 days'))").run(id,'alice',requestId,month,'Free','{"clips":[],"settings":{}}');
 const credit=await (await call(env,'/api/render/credits')).json();assert.equal(credit.remaining,1);
 assert.equal((await (await call(env,'/api/render/jobs/'+id)).json()).job.error,'queue_timeout');
}));

import {readMetricsCSV,performanceInsights,metricFingerprint} from '../web/insights.js';
test('CSV import supports quoted commas, validates fields and derives insights only from actual comparable entries',()=>{
 const header='Name,Platform,Views,Clicks,Orders,Commission USD,Cost USD,Date\n';
 const rows=readMetricsCSV(header+'"Mug, test",TikTok,1000,50,3,20,5,2026-12-24\nB,TikTok,1000,30,2,10,5,2026-12-24\nC,Instagram Reels,600,30,0,0,5,2026-12-24\nD,Instagram Reels,600,30,0,0,5,2026-12-24');
 assert.equal(rows[0].name,'Mug, test');assert.equal(metricFingerprint(rows[0]),metricFingerprint({...rows[0],id:'new-id'}));
 const analysis=performanceInsights(rows);assert.equal(analysis.groups.length,2);assert.equal(analysis.groups[0].perThousand,15);assert.match(analysis.recommendations[0].body,/TikTok/);assert.throws(()=>readMetricsCSV(header+'X,TikTok,1,-1,0,1,0,2026-12-24'));
 assert.equal(performanceInsights([]).recommendations[0].title,'Build a baseline');
});


test('release health reports the built package version and confirms full schema and storage, not credentials alone',async()=>fixture(async env=>{
 const response=await call(env,'/api/health','GET',null);assert.equal(response.status,200);const report=await response.json();
 assert.equal(report.version,packageRelease.version);assert.equal(report.database,true);assert.equal(report.schemaReady,true);assert.equal(report.objectStorage,true);assert.equal(report.liveCheckoutReady,false);
 assert.equal((await call({...env,BUCKET:{head:async()=>{throw Error('Offline');}}},'/api/health','GET',null)).status,503);
 env.DB.raw.exec('DROP TABLE live_checkout_creation_intents');const partial=await call(env,'/api/health','GET',null);assert.equal(partial.status,503);
 const missing=await partial.json();assert.equal(missing.database,true);assert.equal(missing.schemaReady,false);
}));
test('live checkout stays paused when a required table or storage is missing, even after flags and worker heartbeat',async()=>fixture(async env=>{
 Object.assign(env,{STRIPE_BILLING_ENABLED:'true',STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',STRIPE_PRICE_CREATOR:'price_creator',STRIPE_PRICE_PROFESSIONAL:'price_pro',STRIPE_PRICE_BUSINESS:'price_business',STRIPE_WEBHOOK_ENABLED:'true',STRIPE_WEBHOOK_SECRET:'whsec_fixture',OPENAI_API_KEY:'fixture',OPENAI_MODEL:'fixture',OPENAI_VISION_MODEL:'fixture',OPENAI_TRANSCRIPTION_ENABLED:'true',CUSTOMER_LAUNCH_ENABLED:'true'});
 env.DB.raw.prepare("INSERT INTO render_worker_activity(name,last_seen) VALUES('worker',?)").run(Math.floor(Date.now()/1000));
 assert.equal((await (await call(env,'/api/status')).json()).newSubscriptions,true);
 assert.equal((await (await call({...env,BUCKET:{head:async()=>{throw Error('Offline');}}},'/api/status')).json()).newSubscriptions,false);
 env.DB.raw.exec('DROP TABLE live_checkout_creation_intents');
 assert.equal((await (await call(env,'/api/status')).json()).newSubscriptions,false);
 const checkout=await call(env,'/api/billing/checkout','POST','alice',{'content-type':'application/json'},JSON.stringify({plan:'Creator'}));assert.equal(checkout.status,503);assert.match((await checkout.json()).error,/paused/);
}));

test('schema checks tolerate a hosted adapter which cannot return the compound sentinel but rejects a genuinely missing column',async()=>fixture(async env=>{
 const original=env.DB,limited={prepare:sql=>sql.includes('AS probe_')?{first:async()=>{throw Error('compound read not supported');}}:original.prepare(sql),batch:statements=>original.batch(statements)};
 const health=await call({...env,DB:limited},'/api/health','GET',null);assert.equal(health.status,200);assert.equal((await health.json()).schemaReady,true);
 original.raw.exec('ALTER TABLE media_assets RENAME COLUMN content_hash TO unavailable_hash');
 const missing=await call({...env,DB:limited},'/api/health','GET',null);assert.equal(missing.status,503);assert.equal((await missing.json()).schemaReady,false);
}));

test('release health explicitly detects missing AI usage quota table',async()=>fixture(async env=>{
 env.DB.raw.exec('DROP TABLE ai_usage');const r=await call(env,'/api/health','GET',null);assert.equal(r.status,503);assert.equal((await r.json()).schemaReady,false);
}));
