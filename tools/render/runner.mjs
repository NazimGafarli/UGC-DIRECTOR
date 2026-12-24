import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {renderMP4} from './render.mjs';
const MAX=25*1024*1024,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const extensions={'video/mp4':'.mp4','video/quicktime':'.mov','video/webm':'.webm'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function workerOrigin(value){const u=new URL(value);if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Worker API must be a trusted HTTPS or localhost origin.');return u.origin;}
export async function runRenderOnce({origin,token,siteToken='',fetcher=fetch,heartbeatMs=30000}){
 const base=workerOrigin(origin);
 if(typeof token!=='string'||token.length<32)throw Error('Set a private worker token.');
 const root='/api/render/worker/';
 const call=(path,method='GET',lease,body,contentType)=>fetcher(base+root+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,...(siteToken?{'OAI-Sites-Authorization':'Bearer '+siteToken}:{}),...(lease?{'X-Render-Lease':lease}:{}),...(contentType?{'Content-Type':contentType}:{})},...(body?{body}:{}),signal:AbortSignal.timeout(90000)});
 const next=await call('claim','POST');
 if(!next.ok)throw Error('Render queue unavailable (HTTP '+next.status+').');
 const {job}=await next.json();if(!job)return {state:'idle'};
 if(!UUID.test(job.id)||!UUID.test(job.leaseId)||!Array.isArray(job.manifest?.clips)||job.manifest.clips.length<1||job.manifest.clips.length>8)throw Error('Invalid job manifest received.');
 const dir=await mkdtemp(join(tmpdir(),'ugc-job-')),cancel=new AbortController();let failure='render_failed',beatBusy=false,beatError=false;
 const heartbeat=setInterval(async()=>{if(beatBusy||cancel.signal.aborted)return;beatBusy=true;try{const r=await call(job.id+'/heartbeat','POST',job.leaseId);if(!r.ok){beatError=true;cancel.abort();}}catch{beatError=true;cancel.abort();}finally{beatBusy=false;}},heartbeatMs);
 heartbeat.unref?.();
 try{
  const clips=[];
  for(let i=0;i<job.manifest.clips.length;i++){
   const c=job.manifest.clips[i];if(!UUID.test(c.mediaId))throw Error('Invalid input reference.');
   failure='input_unavailable';const r=await call(job.id+'/input/'+c.mediaId,'GET',job.leaseId);if(!r.ok)throw Error('Input not available.');
   const type=r.headers.get('content-type')?.split(';')[0],ext=extensions[type],size=Number(r.headers.get('content-length'));
   if(!ext||!Number.isSafeInteger(size)||size<1||size>MAX)throw Error('Unsupported input.');
   const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length!==size)throw Error('Incomplete input.');
   const path='clip-'+i+ext;await writeFile(join(dir,path),bytes);clips.push({path,trimStart:c.trimStart,trimEnd:c.trimEnd,overlay:c.overlay});
  }
  if(cancel.signal.aborted)throw Error('Job lease lost.');
  failure='render_failed';const output=join(dir,'output.mp4');await renderMP4({clips,settings:job.manifest.settings,baseDir:dir,output,signal:cancel.signal});
  if(cancel.signal.aborted)throw Error('Job lease lost.');
  const s=await stat(output);if(s.size>MAX){failure='output_too_large';throw Error('Output too large.');}
  const outputBytes=await readFile(output);let r;
  for(let attempt=0;attempt<3;attempt++){
   if(cancel.signal.aborted)break;
   try{r=await call(job.id+'/complete','POST',job.leaseId,outputBytes,'video/mp4');if(r.ok||r.status<500)break;}catch{}
   if(attempt<2)await sleep(1000*(attempt+1));
  }
  // On an uncertain network result let the lease expire for recovery instead of marking failure.
  if(!r||r.status>=500){beatError=true;throw Error('Output status uncertain; queue will recover.');}
  if(!r.ok){failure=r.status===429?'output_storage_full':'render_failed';throw Error('Output could not be saved.');}
  return {state:'succeeded',jobId:job.id,outputId:(await r.json()).outputId};
 }catch{
  // A stale/canceled lease may not mutate the job. A completed job is also protected from a late failure.
  if(!beatError)try{await call(job.id+'/fail','POST',job.leaseId,JSON.stringify({code:failure}),'application/json');}catch{}
  return {state:'failed',jobId:job.id,code:failure};
 }finally{clearInterval(heartbeat);await rm(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const config={origin:process.env.RENDER_API_ORIGIN,token:process.env.RENDER_WORKER_TOKEN,siteToken:process.env.SITES_SERVICE_TOKEN||''};
 if(!config.origin||!config.token){console.error('Missing render API origin or worker token.');process.exitCode=1;}
 else{
  let stopping=false;for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopping=true;});
  do{try{const status=await runRenderOnce(config);console.log(JSON.stringify(status));}catch(e){console.error('Render worker unavailable:',e.message?.slice(0,150));if(process.argv.includes('--once'))process.exitCode=1;}if(process.argv.includes('--once'))break;if(!stopping)await sleep(10000);}while(!stopping);
 }
}
