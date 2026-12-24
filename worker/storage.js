export const MEDIA_FILE_LIMIT=25*1024*1024,MEDIA_IMAGE_LIMIT=10*1024*1024,MEDIA_ACCOUNT_LIMIT=100*1024*1024,MEDIA_COUNT_LIMIT=100;
const mediaTypes=new Set(['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp']);
const mediaId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const mediaJSON=(code,data)=>new Response(JSON.stringify(data),{status:code,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const mediaFields='id,filename,mime_type,size_bytes,state,created_at,upload_key';
const mediaKey=id=>'media/'+id;
export function mediaFilename(raw,type){
 let name;try{name=decodeURIComponent(raw||'');}catch{name='';}
 const suffix={'video/mp4':'.mp4','video/webm':'.webm','video/quicktime':'.mov','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[type]||'';
 // Safe for Content-Disposition, independent of client-supplied path/extension.
 name=name.normalize('NFKD').replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/^\.+/,'').trim().slice(0,90);
 name=name.replace(/\.[a-zA-Z0-9]{1,10}$/,'').trim();
 return (name||'media')+suffix;
}
export function mediaLooksValid(bytes,type){
 const b=bytes,at=(offset,s)=>[...s].every((c,i)=>b[offset+i]===c.charCodeAt(0));
 if(b.length<16)return false;
 if(type==='video/mp4'||type==='video/quicktime')return at(4,'ftyp')&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0)>=8;
 if(type==='video/webm')return b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3;
 if(type==='image/jpeg')return b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
 if(type==='image/png')return [137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x);
 if(type==='image/webp')return at(0,'RIFF')&&at(8,'WEBP');
 return false;
}
export function mediaParseRange(value,size){
 if(!value)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);if(!m||(!m[1]&&!m[2]))return false;
 let start,end;
 if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<1)return false;start=Math.max(0,size-suffix);end=size-1;}
 else{start=Number(m[1]);end=m[2]?Math.min(size-1,Number(m[2])):size-1;}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end||start<0)return false;
 return {offset:start,length:end-start+1,end};
}
async function mediaRead(req,limit){
 const size=Number(req.headers.get('content-length'));
 if(size>limit)throw new RangeError('File exceeds the upload limit.');
 const reader=req.body?.getReader();if(!reader)throw Error('Choose a media file.');
 const chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw new RangeError('File exceeds the upload limit.');}chunks.push(value);}}finally{reader.releaseLock();}
 const data=new Uint8Array(n);let offset=0;for(const x of chunks){data.set(x,offset);offset+=x.byteLength;}return data;
}
async function mediaOwned(env,user,id){return env.DB.prepare('SELECT '+mediaFields+' FROM media_assets WHERE id=? AND user_id=?').bind(id,user).first();}
export async function handleMedia(req,env,user,allowedOrigin){
 if(!user)return mediaJSON(401,{error:'Sign in to use your private media library.'});
 if(!env.DB||!env.BUCKET)return mediaJSON(503,{error:'Cloud media storage is not connected.'});
 const path=new URL(req.url).pathname,method=req.method;
 if(!['GET','HEAD'].includes(method)&&req.headers.get('origin')!==allowedOrigin)return mediaJSON(403,{error:'Request origin was rejected.'});
 if(path==='/api/media'&&method==='GET'){
  const list=await env.DB.prepare('SELECT '+mediaFields+' FROM media_assets WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(user).all();
  const quota=await env.DB.prepare('SELECT COALESCE(sum(size_bytes),0) AS bytes,count(*) AS count FROM media_assets WHERE user_id=?').bind(user).first();
  return mediaJSON(200,{assets:list.results,usedBytes:Number(quota?.bytes||0),count:Number(quota?.count||0),limitBytes:MEDIA_ACCOUNT_LIMIT,maxFileBytes:MEDIA_FILE_LIMIT,maxImageBytes:MEDIA_IMAGE_LIMIT,maxFiles:MEDIA_COUNT_LIMIT});
 }
 if(path==='/api/media/cleanup'&&method==='POST'){
  // Only interrupted writes/deletions are reclaimed, never ready media or active render output.
  const rows=await env.DB.prepare("SELECT id FROM media_assets WHERE user_id=? AND (state='deleting' OR (state='pending' AND created_at<datetime('now','-1 hour'))) AND NOT EXISTS (SELECT 1 FROM render_jobs j WHERE j.output_id=media_assets.id AND j.state='running' AND j.lease_expires>=?) ORDER BY created_at LIMIT 10").bind(user,Math.floor(Date.now()/1000)).all();
  let cleaned=0;
  for(const item of rows.results){
   const row=await env.DB.prepare("UPDATE media_assets SET state='deleting' WHERE id=? AND user_id=? AND (state='deleting' OR (state='pending' AND created_at<datetime('now','-1 hour'))) AND NOT EXISTS (SELECT 1 FROM render_jobs j WHERE j.output_id=media_assets.id AND j.state='running' AND j.lease_expires>=?) RETURNING id").bind(item.id,user,Math.floor(Date.now()/1000)).first();
   if(!row)continue;
   try{await env.BUCKET.delete(mediaKey(row.id));const r=await env.DB.prepare("DELETE FROM media_assets WHERE id=? AND user_id=? AND state='deleting'").bind(row.id,user).run();cleaned+=Number(r.meta?.changes||0);}catch{}
  }
  return mediaJSON(200,{cleaned});
 }
 if(path==='/api/media'&&method==='POST'){
  const type=(req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(!mediaTypes.has(type))return mediaJSON(415,{error:'Upload an MP4, MOV, WebM, JPG, PNG or WebP file.'});
  let data;try{data=await mediaRead(req,type.startsWith('image/')?MEDIA_IMAGE_LIMIT:MEDIA_FILE_LIMIT);}catch(e){return mediaJSON(e instanceof RangeError?413:400,{error:e.message});}
  if(!mediaLooksValid(data,type))return mediaJSON(415,{error:'File contents are not consistent with the selected media format.'});
  const uploadKey=req.headers.get('x-upload-key')||null;
  if(uploadKey&&!mediaId.test(uploadKey))return mediaJSON(400,{error:'Invalid upload request reference.'});
  const hash=uploadKey?[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join(''):null;
  async function existingUpload(){
   if(!uploadKey)return null;
   const prior=await env.DB.prepare('SELECT '+mediaFields+',content_hash FROM media_assets WHERE user_id=? AND upload_key=?').bind(user,uploadKey).first();
   if(!prior)return null;
   if(prior.mime_type!==type||prior.content_hash!==hash||Number(prior.size_bytes)!==data.byteLength)return mediaJSON(409,{error:'The same upload reference cannot be reused for different media.'});
   if(prior.state!=='ready')return mediaJSON(409,{error:'This upload is being saved or cleaned up. Refresh the library and retry.'});
   const {content_hash,...asset}=prior;return mediaJSON(200,{asset,reused:true});
  }
  const existing=await existingUpload();if(existing)return existing;
  const id=crypto.randomUUID(),name=mediaFilename(req.headers.get('x-ugc-filename'),type);
  // One atomic SQL statement reserves storage and a slot, including unfinished uploads.
  const reserved=await env.DB.prepare("INSERT INTO media_assets(id,user_id,filename,mime_type,size_bytes,state,upload_key,content_hash) SELECT ?,?,?,?,?,'pending',?,? WHERE (SELECT COALESCE(sum(size_bytes),0) FROM media_assets WHERE user_id=?)+?<=? AND (SELECT count(*) FROM media_assets WHERE user_id=?)<? ON CONFLICT DO NOTHING RETURNING id").bind(id,user,name,type,data.byteLength,uploadKey,hash,user,data.byteLength,MEDIA_ACCOUNT_LIMIT,user,MEDIA_COUNT_LIMIT).first();
  if(!reserved)return (await existingUpload())||mediaJSON(429,{error:'Your preview media storage is full. Delete an unused file before uploading.'});
  try{
   await env.BUCKET.put(mediaKey(id),data,{httpMetadata:{contentType:type}});
   const ready=await env.DB.prepare("UPDATE media_assets SET state='ready' WHERE id=? AND user_id=? AND state='pending' RETURNING "+mediaFields).bind(id,user).first();
   if(!ready)throw Error('Media reservation missing.');
   return mediaJSON(201,{asset:ready});
  }catch{
   // If the DB committed but the response was interrupted, preserve the ready object.
   try{const saved=await mediaOwned(env,user,id);if(saved?.state==='ready')return mediaJSON(200,{asset:saved,reused:true});}catch{return mediaJSON(503,{error:'Upload status uncertain. Retry the same upload reference to reconcile.'});}
   try{await env.BUCKET.delete(mediaKey(id));await env.DB.prepare("DELETE FROM media_assets WHERE id=? AND user_id=? AND state='pending'").bind(id,user).run();}catch{/* Pending rows stay reserved for cleanup and never become public. */}
   return mediaJSON(503,{error:'Upload did not finish. Retry or clear the incomplete upload from your media library after 10 minutes.'});
  }
 }
 const match=/^\/api\/media\/([a-f0-9-]+)(\/content)?$/.exec(path);
 if(!match||!mediaId.test(match[1]))return mediaJSON(404,{error:'Media not found.'});
 const id=match[1],row=await mediaOwned(env,user,id);
 if(!row)return mediaJSON(404,{error:'Media not found.'});
 if(match[2]&&['GET','HEAD'].includes(method)){
  if(row.state!=='ready')return mediaJSON(404,{error:'Media not found.'});
  const size=Number(row.size_bytes),range=mediaParseRange(req.headers.get('range'),size);
  if(range===false)return new Response(null,{status:416,headers:{'content-range':'bytes */'+size,'cache-control':'no-store'}});
  const headers={'content-type':row.mime_type,'content-length':String(range?range.length:size),'accept-ranges':'bytes','content-disposition':(new URL(req.url).searchParams.get('view')==='1'?'inline':'attachment')+'; filename="'+row.filename+'"','cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"};
  if(range)headers['content-range']='bytes '+range.offset+'-'+range.end+'/'+size;
  if(method==='HEAD')return new Response(null,{status:range?206:200,headers});
  const obj=await env.BUCKET.get(mediaKey(id),range?{range:{offset:range.offset,length:range.length}}:undefined);
  if(!obj)return mediaJSON(404,{error:'Media file is missing.'});
  return new Response(obj.body,{status:range?206:200,headers});
 }
 if(!match[2]&&method==='DELETE'){
  // Active uploads cannot be deleted mid-write. Interrupted uploads can be reclaimed after 10 min.
  const locked=await env.DB.prepare("UPDATE media_assets SET state='deleting' WHERE id=? AND user_id=? AND NOT EXISTS (SELECT 1 FROM render_jobs j,json_each(j.manifest_json,'$.clips') c WHERE j.user_id=media_assets.user_id AND j.state IN ('queued','running') AND json_extract(c.value,'$.mediaId')=media_assets.id) AND NOT EXISTS (SELECT 1 FROM render_jobs j WHERE j.output_id=media_assets.id AND j.state='running' AND j.lease_expires>=unixepoch()) AND (state IN ('ready','deleting') OR (state='pending' AND created_at<datetime('now','-10 minutes'))) RETURNING id").bind(id,user).first();
  if(!locked)return mediaJSON(409,{error:'This file is in an active render job or an unfinished upload. Cancel the job or try again after 10 minutes.'});
  try{await env.BUCKET.delete(mediaKey(id));await env.DB.prepare("DELETE FROM media_assets WHERE id=? AND user_id=? AND state='deleting'").bind(id,user).run();return mediaJSON(200,{deleted:true});}
  catch{return mediaJSON(503,{error:'Deletion could not finish. Retry from the media library.'});}
 }
 return mediaJSON(405,{error:'Method not allowed.'});
}
