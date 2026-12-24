import {MEDIA_FILE_LIMIT,MEDIA_ACCOUNT_LIMIT,MEDIA_COUNT_LIMIT,mediaLooksValid} from './storage.js';
export const RENDER_LIMITS={Free:1,Creator:20,Professional:60,Business:120};
const JOB_LIMIT=3,LEASE_SECONDS=600,MAX_ATTEMPTS=3;
const queueUUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const queueNow=()=>Math.floor(Date.now()/1000);
const queueJSON=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const queueStates=['queued','running','succeeded','failed','canceled'];
export function renderEnabled(env){return !!(env.DB&&env.BUCKET&&env.RENDER_WORKER_ENABLED==='true'&&typeof env.RENDER_WORKER_TOKEN==='string'&&env.RENDER_WORKER_TOKEN.length>=32);}
const queueTrim=(x,defaultValue)=>x===undefined||x===null?defaultValue:x;
export function cleanRenderManifest(value){
 if(!value||!Array.isArray(value.clips)||value.clips.length<1||value.clips.length>8)throw Error('Choose one to eight library clips.');
 const clips=value.clips.map(c=>{
  if(!c||!queueUUID.test(c.mediaId||''))throw Error('Invalid media reference.');
  const start=queueTrim(c.trimStart,0),end=queueTrim(c.trimEnd,null);
  if(typeof start!=='number'||!Number.isFinite(start)||start<0||start>89.8||end!==null&&(typeof end!=='number'||!Number.isFinite(end)||end>90||end-start<.2))throw Error('Invalid clip trim range.');
  return{mediaId:c.mediaId,trimStart:start,trimEnd:end,overlay:typeof c.overlay==='string'?c.overlay.trim().slice(0,160):''};
 });
 const s=value.settings||{};
 return{clips,settings:{resolution:s.resolution===1080?1080:720,fit:s.fit==='cover'?'cover':'contain',audio:s.audio!==false,overlay:s.overlay!==false,position:s.position==='top'?'top':'bottom',color:typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#ffffff',watermark:s.watermark===true,brand:typeof s.brand==='string'?s.brand.trim().slice(0,100):''}};
}
function publicJob(j){return{id:j.id,requestId:j.request_id,month:j.usage_month,plan:j.plan,state:j.state,manifest:JSON.parse(j.manifest_json),outputId:j.state==='succeeded'?j.output_id:null,error:j.error_code||null,attempts:j.attempt_count,createdAt:j.created_at,updatedAt:j.updated_at};}
async function queueRead(req,max){if(Number(req.headers.get('content-length'))>max)throw Error('Request too large.');const reader=req.body?.getReader();if(!reader)throw Error('Request body required.');const chunks=[];let n=0;try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error('Request too large.');}chunks.push(value);}}finally{reader.releaseLock();}const data=new Uint8Array(n);let off=0;for(const c of chunks){data.set(c,off);off+=c.byteLength;}return data;}
async function queueReadJSON(req){return JSON.parse(new TextDecoder().decode(await queueRead(req,20000)));}
async function queueWorkerAuth(req,env){
 const got=req.headers.get('authorization')||'';if(!got.startsWith('Bearer ')||got.length>1024)return false;
 const enc=new TextEncoder(),expected=await crypto.subtle.digest('SHA-256',enc.encode(env.RENDER_WORKER_TOKEN)),actual=await crypto.subtle.digest('SHA-256',enc.encode(got.slice(7)));
 let mismatch=0;const a=new Uint8Array(expected),b=new Uint8Array(actual);for(let i=0;i<a.length;i++)mismatch|=a[i]^b[i];return mismatch===0;
}
async function queueActivity(env){const r=await env.DB.prepare("SELECT last_seen FROM render_worker_activity WHERE name='worker'").first();return !!r&&r.last_seen>=queueNow()-120;}
async function touchWorker(env){await env.DB.prepare("INSERT INTO render_worker_activity(name,last_seen) VALUES('worker',?) ON CONFLICT(name) DO UPDATE SET last_seen=excluded.last_seen").bind(queueNow()).run();}
async function expireJobs(env){
 await env.DB.prepare("UPDATE render_jobs SET state='failed',error_code='queue_timeout',updated_at=CURRENT_TIMESTAMP WHERE state='queued' AND created_at<datetime('now','-1 day')").run();
 await env.DB.prepare("UPDATE render_jobs SET state='failed',error_code='worker_timeout',lease_id=NULL,lease_expires=NULL,updated_at=CURRENT_TIMESTAMP WHERE state='running' AND lease_expires<? AND attempt_count>=?").bind(queueNow(),MAX_ATTEMPTS).run();
}
async function creditState(env,user,plan){
 const month=new Date().toISOString().slice(0,7),r=await env.DB.prepare("SELECT COALESCE(sum(CASE WHEN state='succeeded' THEN 1 ELSE 0 END),0) AS used,COALESCE(sum(CASE WHEN state IN ('queued','running') THEN 1 ELSE 0 END),0) AS reserved FROM render_jobs WHERE user_id=? AND usage_month=?").bind(user,month).first();
 const used=Number(r?.used||0),reserved=Number(r?.reserved||0),limit=RENDER_LIMITS[plan]??1;
 return{plan,month,limit,used,reserved,remaining:Math.max(0,limit-used-reserved),enabled:renderEnabled(env),workerOnline:renderEnabled(env)&&await queueActivity(env)};
}
async function jobLease(env,id,lease){if(!queueUUID.test(id)||!queueUUID.test(lease||''))return null;return env.DB.prepare("SELECT * FROM render_jobs WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=?").bind(id,lease,queueNow()).first();}
async function queueFinish(req,env,job,lease){
 if(req.headers.get('content-type')?.split(';')[0]!=='video/mp4')return queueJSON(415,{error:'Output must be MP4.'});
 let bytes;try{bytes=await queueRead(req,MEDIA_FILE_LIMIT);}catch{return queueJSON(413,{error:'Rendered MP4 exceeds the 25 MB output limit.'});}
 if(!mediaLooksValid(bytes,'video/mp4'))return queueJSON(415,{error:'Invalid rendered MP4.'});
 const id=crypto.randomUUID(),now=queueNow();
 // Reserve an output name on the lease before any bucket write. Distinct leases never share an output object.
 const owned=await env.DB.prepare("UPDATE render_jobs SET output_id=? WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=? AND output_id IS NULL RETURNING user_id").bind(id,job.id,lease,now).first();
 if(!owned)return queueJSON(409,{error:'Output already reserved or job lease expired.'});
 const name='ugc-render-'+job.id.slice(0,8)+'.mp4';
 try{
  const reserved=await env.DB.prepare("INSERT INTO media_assets(id,user_id,filename,mime_type,size_bytes,state) SELECT ?,?,?,?,?,'pending' WHERE (SELECT COALESCE(sum(size_bytes),0) FROM media_assets WHERE user_id=?)+?<=? AND (SELECT count(*) FROM media_assets WHERE user_id=?)<? AND EXISTS(SELECT 1 FROM render_jobs WHERE id=? AND state='running' AND lease_id=? AND output_id=?) RETURNING id").bind(id,job.user_id,name,'video/mp4',bytes.length,job.user_id,bytes.length,MEDIA_ACCOUNT_LIMIT,job.user_id,MEDIA_COUNT_LIMIT,job.id,lease,id).first();
  if(!reserved){await env.DB.prepare("UPDATE render_jobs SET output_id=NULL WHERE id=? AND lease_id=? AND output_id=?").bind(job.id,lease,id).run();return queueJSON(429,{error:'Output storage quota is full.'});}
  await env.BUCKET.put('media/'+id,bytes,{httpMetadata:{contentType:'video/mp4'}});
  const finishTime=queueNow();
  const results=await env.DB.batch([
   env.DB.prepare("UPDATE media_assets SET state='ready' WHERE id=? AND user_id=? AND state='pending' AND EXISTS(SELECT 1 FROM render_jobs WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=? AND output_id=?)").bind(id,job.user_id,job.id,lease,finishTime,id),
   env.DB.prepare("UPDATE render_jobs SET state='succeeded',final_lease_id=lease_id,lease_id=NULL,lease_expires=NULL,error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=? AND output_id=? AND EXISTS(SELECT 1 FROM media_assets WHERE id=? AND state='ready')").bind(job.id,lease,finishTime,id,id)
  ]);
  if(Number(results[1]?.meta?.changes)!==1)throw Error('Job lease no longer current.');
  return queueJSON(201,{outputId:id});
 }catch{
  // If the batch succeeded but the response was interrupted, never delete a successful output.
  try{const latest=await env.DB.prepare('SELECT state,output_id FROM render_jobs WHERE id=?').bind(job.id).first();if(latest?.state==='succeeded'&&latest.output_id===id)return queueJSON(201,{outputId:id});
   await env.BUCKET.delete('media/'+id);await env.DB.prepare("DELETE FROM media_assets WHERE id=? AND user_id=? AND state='pending'").bind(id,job.user_id).run();
   await env.DB.prepare("UPDATE render_jobs SET output_id=NULL WHERE id=? AND lease_id=? AND output_id=?").bind(job.id,lease,id).run();
  }catch{}
  return queueJSON(503,{error:'Output could not be saved. Job remains recoverable.'});
 }
}
async function renderWorkerAPI(req,env,path){
 if(!renderEnabled(env))return queueJSON(503,{error:'Render service is disabled.'});
 if(!await queueWorkerAuth(req,env))return queueJSON(401,{error:'Worker authorization failed.'});
 const method=req.method;
 if(path==='/api/render/worker/claim'&&method==='POST'){
  await touchWorker(env);await expireJobs(env);
  const now=queueNow(),lease=crypto.randomUUID();
  const row=await env.DB.prepare("UPDATE render_jobs SET state='running',lease_id=?,lease_expires=?,attempt_count=attempt_count+1,output_id=NULL,error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=(SELECT id FROM render_jobs WHERE state='queued' OR (state='running' AND lease_expires<? AND attempt_count<?) ORDER BY CASE plan WHEN 'Business' THEN 0 WHEN 'Professional' THEN 1 WHEN 'Creator' THEN 2 ELSE 3 END,created_at,id LIMIT 1) RETURNING *").bind(lease,now+LEASE_SECONDS,now,MAX_ATTEMPTS).first();
  return queueJSON(200,{job:row?{id:row.id,leaseId:lease,manifest:JSON.parse(row.manifest_json),attempt:row.attempt_count}:null});
 }
 const m=/^\/api\/render\/worker\/([a-f0-9-]+)\/(input\/([a-f0-9-]+)|heartbeat|complete|fail)$/.exec(path);
 if(!m)return queueJSON(404,{error:'Unknown worker endpoint.'});
 const lease=req.headers.get('x-render-lease');
 // A lost successful response is safe to repeat with that exact completed lease.
 if(m[2]==='complete'&&method==='POST'&&queueUUID.test(m[1])&&queueUUID.test(lease||'')){
  const prior=await env.DB.prepare("SELECT output_id FROM render_jobs WHERE id=? AND state='succeeded' AND final_lease_id=?").bind(m[1],lease).first();
  if(prior?.output_id)return queueJSON(200,{outputId:prior.output_id,reused:true});
 }
 const job=await jobLease(env,m[1],lease);
 if(!job)return queueJSON(409,{error:'Job lease is no longer active.'});
 if(m[2]==='heartbeat'&&method==='POST'){
  const row=await env.DB.prepare("UPDATE render_jobs SET lease_expires=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=? RETURNING id").bind(queueNow()+LEASE_SECONDS,job.id,lease,queueNow()).first();if(!row)return queueJSON(409,{error:'Lease expired.'});await touchWorker(env);return queueJSON(200,{ok:true});
 }
 if(m[3]&&method==='GET'){
  if(!JSON.parse(job.manifest_json).clips.some(c=>c.mediaId===m[3]))return queueJSON(404,{error:'Input is not assigned to this job.'});
  const file=await env.DB.prepare("SELECT mime_type,size_bytes FROM media_assets WHERE id=? AND user_id=? AND state='ready' AND mime_type LIKE 'video/%'").bind(m[3],job.user_id).first();
  if(!file)return queueJSON(404,{error:'Input was removed.'});
  const obj=await env.BUCKET.get('media/'+m[3]);if(!obj)return queueJSON(404,{error:'Input object missing.'});
  return new Response(obj.body,{headers:{'content-type':file.mime_type,'content-length':String(file.size_bytes),'cache-control':'no-store','x-content-type-options':'nosniff'}});
 }
 if(m[2]==='complete'&&method==='POST')return queueFinish(req,env,job,lease);
 if(m[2]==='fail'&&method==='POST'){
  let code='render_failed';try{const body=await queueReadJSON(req);if(['render_failed','input_unavailable','output_too_large','output_storage_full'].includes(body.code))code=body.code;}catch{}
  const row=await env.DB.prepare("UPDATE render_jobs SET state='failed',error_code=?,lease_id=NULL,lease_expires=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='running' AND lease_id=? AND lease_expires>=? RETURNING id").bind(code,job.id,lease,queueNow()).first();
  return queueJSON(row?200:409,row?{failed:true}:{error:'Lease expired.'});
 }
 return queueJSON(405,{error:'Method not allowed.'});
}
export async function handleRenderQueue(req,env,user,siteOrigin,resolvePlan){
 const path=new URL(req.url).pathname,method=req.method;
 if(path.startsWith('/api/render/worker/'))return renderWorkerAPI(req,env,path);
 if(!user)return queueJSON(401,{error:'Sign in to manage rendering.'});
 if(!env.DB)return queueJSON(503,{error:'Render database unavailable.'});
 if(!['GET','HEAD'].includes(method)&&req.headers.get('origin')!==siteOrigin)return queueJSON(403,{error:'Request origin was rejected.'});
 await expireJobs(env);
 if(path==='/api/render/credits'&&method==='GET'){const plan=await resolvePlan();return queueJSON(200,await creditState(env,user,plan));}
 if(path==='/api/render/jobs'&&method==='GET'){
  const list=await env.DB.prepare('SELECT * FROM render_jobs WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(user).all();
  return queueJSON(200,{jobs:list.results.map(publicJob)});
 }
 if(path==='/api/render/jobs'&&method==='POST'){
  if(!renderEnabled(env))return queueJSON(503,{error:'Cloud render service is not connected. Use browser export.'});
  let requestId,manifest;try{const v=await queueReadJSON(req);requestId=v.requestId;if(!queueUUID.test(requestId||''))throw Error('Invalid request reference.');manifest=JSON.stringify(cleanRenderManifest(v));}catch(e){return queueJSON(400,{error:e.message||'Invalid render request.'});}
  const old=await env.DB.prepare('SELECT * FROM render_jobs WHERE user_id=? AND request_id=?').bind(user,requestId).first();
  if(old)return old.manifest_json===manifest?queueJSON(200,{job:publicJob(old)}):queueJSON(409,{error:'Request ID already used for a different export.'});
  if(!await queueActivity(env))return queueJSON(503,{error:'No render worker is online. Try browser export instead.'});
  const plan=await resolvePlan(),month=new Date().toISOString().slice(0,7),limit=RENDER_LIMITS[plan]??1,id=crypto.randomUUID();
  const row=await env.DB.prepare("INSERT INTO render_jobs(id,user_id,request_id,usage_month,plan,manifest_json,state) SELECT ?,?,?,?,?,?,'queued' WHERE (SELECT count(*) FROM render_jobs WHERE user_id=? AND usage_month=? AND state IN ('queued','running','succeeded'))<? AND (SELECT count(*) FROM render_jobs WHERE user_id=? AND state IN ('queued','running'))<? AND NOT EXISTS(SELECT 1 FROM json_each(?, '$.clips') c WHERE NOT EXISTS(SELECT 1 FROM media_assets m WHERE m.id=json_extract(c.value,'$.mediaId') AND m.user_id=? AND m.state='ready' AND m.mime_type LIKE 'video/%')) ON CONFLICT(user_id,request_id) DO NOTHING RETURNING *").bind(id,user,requestId,month,plan,manifest,user,month,limit,user,JOB_LIMIT,manifest,user).first();
  if(row)return queueJSON(201,{job:publicJob(row)});
  const repeated=await env.DB.prepare('SELECT * FROM render_jobs WHERE user_id=? AND request_id=?').bind(user,requestId).first();
  if(repeated)return repeated.manifest_json===manifest?queueJSON(200,{job:publicJob(repeated)}):queueJSON(409,{error:'Request ID conflict.'});
  return queueJSON(409,{error:'Not enough credits, too many active jobs, or an input is unavailable.'});
 }
 const m=/^\/api\/render\/jobs\/([a-f0-9-]+)$/.exec(path);if(!m||!queueUUID.test(m[1]))return queueJSON(404,{error:'Render job not found.'});
 if(method==='GET'){const row=await env.DB.prepare('SELECT * FROM render_jobs WHERE id=? AND user_id=?').bind(m[1],user).first();return row?queueJSON(200,{job:publicJob(row)}):queueJSON(404,{error:'Render job not found.'});}
 if(method==='DELETE'){
  const row=await env.DB.prepare("UPDATE render_jobs SET state='canceled',lease_id=NULL,lease_expires=NULL,error_code='canceled',updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND state IN ('queued','running') RETURNING *").bind(m[1],user).first();
  return row?queueJSON(200,{job:publicJob(row)}):queueJSON(409,{error:'Job not found or no longer cancelable.'});
 }
 return queueJSON(405,{error:'Method not allowed.'});
}
