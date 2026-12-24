import {deviceMediaName,LEGACY_MEDIA_DB} from './device.js';
let DB_NAME=deviceMediaName('guest');
export function setDeviceMediaScope(scope){DB_NAME=deviceMediaName(scope);}
function openDB(name=DB_NAME){return new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('clips'))r.result.createObjectStore('clips');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Device storage is unavailable.'));});}
async function trans(mode,operation,name=DB_NAME){const db=await openDB(name);return new Promise((resolve,reject)=>{const t=db.transaction('clips',mode);let req,result;try{req=operation(t.objectStore('clips'));req.onsuccess=()=>{result=req.result;};}catch(e){db.close();reject(e);return;}t.oncomplete=()=>{db.close();resolve(result);};t.onerror=()=>{db.close();reject(Error('Could not access browser media storage.'));};t.onabort=()=>{db.close();reject(Error('Browser storage was interrupted.'));};});}
export async function saveBlob(blob){const id=crypto.randomUUID();await trans('readwrite',s=>s.put(blob,id));return id;}
export async function loadBlob(id){const b=await trans('readonly',s=>s.get(id));if(!b)throw Error('This media is no longer on your device.');return b;}
export async function deleteBlob(id){if(id)await trans('readwrite',s=>s.delete(id));}
export async function copyLegacyMedia(ids){
 let moved=0,missing=0;
 for(const id of ids){
  const existing=await trans('readonly',s=>s.get(id));if(existing){moved++;continue;}
  const data=await trans('readonly',s=>s.get(id),LEGACY_MEDIA_DB);
  if(!data){missing++;continue;}
  await trans('readwrite',s=>s.put(data,id));moved++;
 }
 return {moved,missing};
}
export async function clearMedia(){await trans('readwrite',s=>s.clear());}
function waitEvent(video,event,timeout=12000){return new Promise((resolve,reject)=>{let timer;const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,on);video.removeEventListener('error',err);};const on=()=>{cleanup();resolve();},err=()=>{cleanup();reject(Error('The video could not be decoded.'));};video.addEventListener(event,on,{once:true});video.addEventListener('error',err,{once:true});timer=setTimeout(()=>{cleanup();reject(Error('Video processing timed out.'));},timeout);});}
async function attach(video,blob){const url=URL.createObjectURL(blob);video.src=url;video.load();if(video.readyState<1)await waitEvent(video,'loadedmetadata');return url;}
async function seek(video,t){if(Math.abs(video.currentTime-t)<.025&&video.readyState>=2)return;const waiting=waitEvent(video,'seeked',8000);video.currentTime=t;await waiting;}
export async function inspectClip(blob,knownDuration=0){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>50*1024*1024)throw Error('Choose a video smaller than 50 MB.');
 const v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;let url;
 try{url=await attach(v,blob);let seconds=Number(v.duration),warnings=[];if(!Number.isFinite(seconds)){if(knownDuration>0)seconds=knownDuration;else{try{await seek(v,1e7);seconds=Number(v.duration);if(!Number.isFinite(seconds))seconds=Number(v.currentTime);await seek(v,0);}catch{seconds=0;}}}
 if(Number.isFinite(seconds)&&seconds>90)throw Error('Choose a clip shorter than 90 seconds.');if(!Number.isFinite(seconds)||seconds<=0){seconds=0;warnings.push('Duration could not be read; confirm the clip during export.');}
 if(!v.videoWidth||!v.videoHeight)throw Error('This file has no readable video track.');
 if(v.videoWidth<480||v.videoHeight<480)warnings.push('Low resolution: use a higher-resolution recording.');
 if(v.videoWidth>=v.videoHeight)warnings.push('Landscape or square footage; choose vertical framing or crop during export.');
 let brightness=null;try{if(v.readyState<2)await waitEvent(v,'loadeddata',4000);const c=document.createElement('canvas');c.width=48;c.height=48;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(v,0,0,48,48);const pix=ctx.getImageData(0,0,48,48).data;let sum=0;for(let i=0;i<pix.length;i+=4)sum+=.2126*pix[i]+.7152*pix[i+1]+.0722*pix[i+2];brightness=Math.round(sum/(pix.length/4));if(brightness<30)warnings.push('The sampled opening frame is very dark. Check lighting.');}catch{}
 const id=await saveBlob(blob);return {id,type:blob.type,media:{seconds,width:v.videoWidth,height:v.videoHeight,brightness},warnings,trimStart:0,trimEnd:seconds,overlay:''};
 }finally{v.pause();v.removeAttribute('src');v.load();if(url)URL.revokeObjectURL(url);}
}
export function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export function downloadText(text,name,mime='text/plain'){downloadBlob(new Blob([text],{type:mime}),name);}
function wrap(ctx,text,maxWidth){const lines=[];let line='';for(const word of String(text||'').split(/\s+/)){const test=line?line+' '+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);return lines.slice(0,4);}
function draw(ctx,v,w,h,settings,overlay){ctx.fillStyle='#101610';ctx.fillRect(0,0,w,h);if(v.videoWidth&&v.videoHeight){const scale=settings.fit==='cover'?Math.max(w/v.videoWidth,h/v.videoHeight):Math.min(w/v.videoWidth,h/v.videoHeight);const vw=v.videoWidth*scale,vh=v.videoHeight*scale;ctx.drawImage(v,(w-vw)/2,(h-vh)/2,vw,vh);}
 if(settings.overlay&&overlay){const font=Math.round(w*.046),pad=Math.round(w*.04),lineHeight=font*1.25;ctx.font='700 '+font+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const lines=wrap(ctx,overlay,w-2*pad-40);const bh=lineHeight*lines.length+pad;const top=settings.position==='top'?h*.09:h*.86-bh;ctx.fillStyle='#101a13d9';ctx.fillRect(pad,top,w-2*pad,bh);ctx.fillStyle=settings.color||'#ffffff';for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],w/2,top+pad/2+lineHeight*(i+.5),w-pad*2-12);}
 if(settings.watermark&&settings.brand){ctx.font='600 '+Math.round(w*.032)+'px system-ui';ctx.textAlign='right';ctx.textBaseline='top';ctx.fillStyle='white';ctx.fillText(settings.brand.slice(0,35),w-w*.04,h*.035,w*.9);}
}
export function startExportContext(settings){let audio=null;if(settings.audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('This browser cannot preserve audio during browser rendering. Try Chrome or turn off original audio.');audio=new AC();audio.resume().catch(()=>{});}return audio;}
export async function renderSequence(clips,settings,canvas,{onProgress=()=>{},signal,audio=null}={}){
 if(!window.MediaRecorder||!canvas.captureStream)throw Error('Browser rendering is not supported on this device. Use individual clips or a desktop Chrome browser.');
 if(!clips.length)throw Error('Record or upload at least one scene first.');
 const w=settings.resolution===1080?1080:720,h=w*16/9;canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d'),video=document.createElement('video');video.playsInline=true;video.preload='auto';video.muted=!settings.audio;
 let source,destination,stream,rec,raf,activeUrl,failed=false;
 try{if(settings.audio){if(!audio)throw Error('Audio permission could not be initialized.');await audio.resume();if(audio.state!=='running')throw Error('Audio could not start. Try rendering again after tapping the export button.');source=audio.createMediaElementSource(video);destination=audio.createMediaStreamDestination();source.connect(destination);}
 stream=canvas.captureStream(30);if(destination)for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
 const preferred=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 rec=new MediaRecorder(stream,preferred?{mimeType:preferred,videoBitsPerSecond:settings.resolution===1080?4500000:2500000}:{videoBitsPerSecond:2500000});
 const chunks=[],stopped=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=()=>resolve(chunks);rec.onerror=()=>reject(Error('Video recorder failed.'));});stopped.catch(()=>{});
 const abort=()=>{failed=true;video.pause();if(rec.state!=='inactive')rec.stop();};signal?.addEventListener('abort',abort,{once:true});let processed=0;const total=clips.reduce((n,c)=>n+Math.max(0.1,(c.trimEnd||c.media.seconds||10)-(c.trimStart||0)),0);
 for(let i=0;i<clips.length;i++){
  if(signal?.aborted)throw Error('Export cancelled.');
  const c=clips[i],blob=await loadBlob(c.id);activeUrl=await attach(video,blob);if(video.readyState<2)await waitEvent(video,'loadeddata');let t0=Math.max(0,Number(c.trimStart)||0),duration=Number(video.duration),t1=Number(c.trimEnd)||((Number.isFinite(duration)&&duration>0)?duration:0);if(t1&&Number.isFinite(duration))t1=Math.min(t1,duration);if(t1&&t1<=t0+.05)throw Error('Trim ranges must leave at least 0.05 seconds.');
  await seek(video,t0);draw(ctx,video,w,h,settings,c.overlay||'');if(rec.state==='inactive'&&i===0)rec.start(200);else if(rec.state==='paused')rec.resume();
  await video.play();
  await new Promise((resolve,reject)=>{let finished=false,timeout=setTimeout(()=>end(Error('A clip stopped playing during export.')),Math.max(30000,((t1||90)-t0+15)*1000));function end(error){if(finished)return;finished=true;clearTimeout(timeout);cancelAnimationFrame(raf);video.pause();video.removeEventListener('ended',ended);video.removeEventListener('error',errorEvent);signal?.removeEventListener('abort',abortClip);error?reject(error):resolve();}const ended=()=>end(),errorEvent=()=>end(Error('A source clip could not be played.')),abortClip=()=>end(Error('Export cancelled.'));video.addEventListener('ended',ended);video.addEventListener('error',errorEvent);signal?.addEventListener('abort',abortClip,{once:true});function tick(){if(signal?.aborted){end(Error('Export cancelled.'));return;}draw(ctx,video,w,h,settings,c.overlay||'');onProgress(Math.min(98,(processed+Math.max(0,video.currentTime-t0))/total*100),i+1,clips.length);if(video.ended||(t1>0&&video.currentTime>=t1-.035)){end();return;}raf=requestAnimationFrame(tick);}tick();});
  processed+=Math.max(.1,(t1||video.currentTime)-t0);if(i<clips.length-1&&rec.state==='recording')rec.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(activeUrl);activeUrl=null;
 }
 if(rec.state!=='inactive')rec.stop();await stopped;if(failed||!chunks.length)throw Error('No video was produced.');const mime=rec.mimeType||chunks[0].type||'video/webm',blob=new Blob(chunks,{type:mime});if(blob.size<100)throw Error('Video export was empty.');onProgress(100,clips.length,clips.length);return{blob,mime,filename:'ugc-director-video.'+(mime.includes('mp4')?'mp4':'webm')};
 }finally{cancelAnimationFrame(raf);video.pause();video.removeAttribute('src');video.load();if(activeUrl)URL.revokeObjectURL(activeUrl);if(rec&&rec.state!=='inactive')try{rec.stop();}catch{}stream?.getTracks().forEach(t=>t.stop());try{source?.disconnect();}catch{}if(audio&&audio.state!=='closed')await audio.close().catch(()=>{});}
}
export function srtFromScenes(scenes,clips){const ts=s=>{const ms=Math.max(0,Math.round(s*1000));return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');};let t=0;const lines=[];scenes.forEach((s,i)=>{const c=clips[i];const d=c?Math.max(0,(c.trimEnd||c.media.seconds||s.seconds)-(c.trimStart||0)):0;const text=c?.overlay??s.overlay;if(d&&text){lines.push((lines.length+1)+'\n'+ts(t)+' --> '+ts(t+d)+'\n'+text+'\n');}t+=d;});return lines.join('\n');}
