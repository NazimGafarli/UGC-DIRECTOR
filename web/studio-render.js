// Direct project-to-queue flow. All clips must be local user-selected footage.
export function studioManifest(project){
 const clips=(project.clips||[]).filter(Boolean);if(!clips.length||clips.length>8)throw Error('Record one to eight clips first.');
 let total=0;
 const normalized=clips.map(c=>{
  if(!/^[a-f0-9-]{36}$/.test(c.id||''))throw Error('A recording is missing its local reference.');
  const start=Number(c.trimStart||0),duration=Number(c.media?.seconds||0),end=Number(c.trimEnd||duration||0);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end-start<.2||end>90||duration&&end>duration+.05)throw Error('Each cloud trim must be 0.2–90 seconds and fit the recorded media.');
  total+=end-start;return {localId:c.id,trimStart:start,trimEnd:end,overlay:String(c.overlay||'').slice(0,160)};
 });
 if(total>180)throw Error('Combined cloud export must be at most 180 seconds.');
 const s=project.settings||{};
 return {clips:normalized,settings:{resolution:s.resolution===1080?1080:720,fit:s.fit==='cover'?'cover':'contain',audio:s.audio!==false,overlay:s.overlay!==false,position:s.position==='top'?'top':'bottom',color:s.color||'#ffffff',watermark:s.watermark===true,brand:String(s.brand||project.brand||'').slice(0,100)}};
}
export async function submitStudioRender(project,{get,post,loadBlob,upload,remember,progress=()=>{}}){
 const manifest=studioManifest(project),signature=JSON.stringify(manifest);
 let attempt=project.cloudSubmission;
 if(attempt?.signature!==signature||!attempt.requestId){attempt={signature,requestId:crypto.randomUUID()};remember(attempt);}
 // Before checking available credits, reconcile a successful or pending reply that was lost on the client.
 const {jobs}=await get('/api/render/jobs');let existing=jobs.find(j=>j.requestId===attempt.requestId);
 if(existing&&['queued','running','succeeded'].includes(existing.state))return existing;
 if(existing){attempt={signature,requestId:crypto.randomUUID()};remember(attempt);}
 const c=await get('/api/render/credits');if(!c.workerOnline)throw Error('Cloud render worker is offline. Use browser export instead.');if(c.remaining<1)throw Error('No monthly cloud render credit remains.');
 const library=await get('/api/media'),byKey=new Map(library.assets.filter(a=>a.state==='ready'&&a.upload_key).map(a=>[a.upload_key,a]));
 const inputs=new Map(),needed=new Map();
 for(const clip of manifest.clips){
  if(inputs.has(clip.localId)||needed.has(clip.localId))continue;
  const saved=byKey.get(clip.localId);
  if(saved){inputs.set(clip.localId,saved.id);continue;}
  const blob=await loadBlob(clip.localId),type=blob.type.split(';')[0].toLowerCase();
  if(!['video/mp4','video/webm','video/quicktime'].includes(type))throw Error('A clip is not a supported MP4, MOV or WebM file.');
  if(blob.size<1||blob.size>library.maxFileBytes)throw Error('A recording exceeds the cloud upload limit. Trim or use a smaller source file.');
  needed.set(clip.localId,{blob,type});
 }
 const additional=[...needed.values()].reduce((sum,x)=>sum+x.blob.size,0);
 if(library.usedBytes+additional>=library.limitBytes||library.count+needed.size>=library.maxFiles)throw Error('Not enough library storage for clips and output. Delete unused files first.');
 let i=0;
 for(const [id,{blob,type}] of needed){progress('Saving private clip '+(++i)+' of '+needed.size+'…');const asset=await upload(blob,type,id);inputs.set(id,asset.id);}
 progress('Submitting MP4 export…');
 const result=await post('/api/render/jobs',{requestId:attempt.requestId,clips:manifest.clips.map(({localId,...c})=>({...c,mediaId:inputs.get(localId)})),settings:manifest.settings});
 return result.job;
}
