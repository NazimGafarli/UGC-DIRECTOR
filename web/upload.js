// Upload validation and idempotent delivery for browser-picked media.
const types=new Set(['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp']);
const extensions={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
export function mediaType(blob,name=blob?.name||''){
 const declared=(blob?.type||'').split(';')[0].trim().toLowerCase();
 if(types.has(declared))return declared;
 if(!declared||declared==='application/octet-stream')return extensions[name.split('.').pop().toLowerCase()]||null;
 return null;
}
export function prepareMedia(blob,name=blob?.name||'',kind='all'){
 const type=mediaType(blob,name);if(!type||kind!=='all'&&!type.startsWith(kind+'/'))throw Error('Choose a supported MP4, MOV, WebM, JPG, PNG or WebP file.');
 const max=type.startsWith('image/')?10:25;if(!(blob instanceof Blob)||blob.size<1)throw Error('This file is empty. Choose a different file.');
 if(blob.size>max*1048576)throw Error('This file exceeds the '+max+' MB cloud upload limit. Your original file is unchanged.');
 return {blob:blob.type===type?blob:blob.slice(0,blob.size,type),type};
}
export async function uploadIdentity(blob,name,type){
 // A stable content-and-name reference lets retries reconcile across reloads.
 const fingerprint=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 const hash=[...new Uint8Array(fingerprint)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([hash,name,type]))));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=[...bytes.slice(0,16)].map(x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
export async function deliverPrivateMedia(original,name,{fetcher=fetch,key,onProgress=()=>{},timeoutMs=90000}={}){
 const {blob,type}=prepareMedia(original,name);key=key||await uploadIdentity(blob,name,type);
 const reconcile=async()=>{
  try{const r=await fetcher('/api/media',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)return null;const j=await r.json();return j.assets?.find(a=>a.upload_key===key)||null;}catch{return null;}
 };
 let failure;
 for(let attempt=0;attempt<2;attempt++){
  onProgress(attempt?'Connection interrupted. Checking and retrying the same file…':'Uploading '+name+'…');
  let r;
  try{r=await fetcher('/api/media',{cache:'no-store',method:'POST',headers:{'Content-Type':type,'X-UGC-Filename':encodeURIComponent(name||'media'),'X-Upload-Key':key},body:blob,signal:AbortSignal.timeout(timeoutMs)});}
  catch{failure='Connection interrupted before the upload could be confirmed.';}
  if(r?.ok){try{const j=await r.json();if(j.asset?.state==='ready')return j.asset;failure='The upload response could not be confirmed.';}catch{failure='The upload response could not be confirmed.';}}
  else if(r){let j;try{j=await r.json();}catch{}failure=j?.error||'Upload failed ('+r.status+').';if(![408,500,502,503,504].includes(r.status))throw Error(failure);}
  const prior=await reconcile();if(prior?.state==='ready'&&prior.mime_type===type&&Number(prior.size_bytes)===blob.size)return prior;
  if(prior)throw Error('An interrupted copy is still being processed. Refresh Media Library before retrying; your local original is safe.');
 }
 throw Error((failure||'Upload failed.')+' Your local file is unchanged. Refresh the media library and retry.');
}
