import {mkdir,mkdtemp,readFile,writeFile,rm,copyFile,stat,access} from 'node:fs/promises';
import {resolve,dirname,join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
const exec=promisify(execFile);
const inputTypes={'.mp4':'mov','.mov':'mov','.webm':'matroska','.mkv':'matroska'};
const run=(bin,args,opts={})=>exec(bin,args,{timeout:120000,maxBuffer:1024*1024,...opts});
async function inspect(path){
 const format=inputTypes[extname(path).toLowerCase()];
 if(!format)throw Error('Only local MP4, MOV, WebM and MKV files are supported.');
 const st=await stat(path);if(!st.isFile()||st.size>100*1024*1024)throw Error('Each clip must be a local file, up to 100 MB.');
 const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-f',format,'-show_streams','-show_format','-of','json',path],{timeout:15000});
 const data=JSON.parse(stdout),v=data.streams.find(s=>s.codec_type==='video'),seconds=Number(data.format.duration||v?.duration);
 if(!v||!Number.isFinite(seconds)||seconds<0.2||seconds>90||v.width*v.height>4096*4096)throw Error('Clip must contain video of 0.2–90 seconds and supported resolution.');
 return {format,seconds,audio:data.streams.some(s=>s.codec_type==='audio')};
}
const fraction=(v,otherwise)=>typeof v==='number'&&Number.isFinite(v)?v:otherwise;
async function fontPath(){
 for(const p of ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/System/Library/Fonts/Supplemental/Arial Bold.ttf',process.env.UGC_FONT_FILE].filter(Boolean)){
  try{await access(p);return p;}catch{}
 }
 throw Error('An installed font is required for overlays. Set UGC_FONT_FILE.');
}
export async function renderMP4({clips,settings={},baseDir=process.cwd(),output,signal}){
 if(!Array.isArray(clips)||clips.length<1||clips.length>8)throw Error('Choose 1–8 clips.');
 if(!output||extname(output).toLowerCase()!=='.mp4')throw Error('Choose an .mp4 output path.');
 const target=resolve(output);try{await access(target);throw Error('Output already exists; choose a new filename.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const width=settings.resolution===1080?1080:720,height=width*16/9;
 const dir=await mkdtemp(join(tmpdir(),'ugc-render-'));let duration=0;
 try{
  const segments=[];
  for(let i=0;i<clips.length;i++){
   const c=clips[i];if(!c||typeof c.path!=='string'||!c.path.trim())throw Error('Provide a local clip path.');
   const path=resolve(baseDir,c.path),meta=await inspect(path);
   const start=Math.max(0,fraction(c.trimStart,0)),end=Math.min(meta.seconds,fraction(c.trimEnd,meta.seconds)),length=end-start;
   if(length<0.2)throw Error('Each trim must be at least 0.2 seconds.');
   duration+=length;if(duration>180)throw Error('Combined video exceeds the 180-second local render limit.');
   const scale=settings.fit==='cover'?'scale='+width+':'+height+':force_original_aspect_ratio=increase,crop='+width+':'+height:'scale='+width+':'+height+':force_original_aspect_ratio=decrease,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2:color=black';
   let vf=scale+',setsar=1,fps=30';if(signal?.aborted)throw Error('Render canceled.');
   if(settings.overlay!==false&&typeof c.overlay==='string'&&c.overlay.trim()){
    const text=c.overlay.replace(/[\r\n]/g,' ').slice(0,160).match(/.{1,32}/g).join('\n');
    const name='overlay'+i+'.txt';await writeFile(join(dir,name),text);await copyFile(await fontPath(),join(dir,'font.ttf'));
    vf+=',drawtext=fontfile=font.ttf:textfile='+name+':expansion=none:fontsize='+Math.round(width/24)+':fontcolor='+(/^#[0-9a-f]{6}$/i.test(settings.color||'')?'0x'+settings.color.slice(1):'white')+':box=1:boxcolor=black@0.70:boxborderw=10:x=(w-tw)/2:y='+(settings.position==='top'?'100':'h-th-100');
   }
   if(settings.watermark&&typeof settings.brand==='string'&&settings.brand.trim()){
    await writeFile(join(dir,'brand.txt'),settings.brand.replace(/[\r\n]/g,' ').slice(0,100));await copyFile(await fontPath(),join(dir,'font.ttf'));
    vf+=',drawtext=fontfile=font.ttf:textfile=brand.txt:expansion=none:fontsize='+Math.round(width/32)+':fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8:x=24:y=32';
   }
   const audio=settings.audio!==false&&meta.audio;
   const args=['-hide_banner','-loglevel','error','-nostdin','-y','-protocol_whitelist','file','-f',meta.format,'-ss',String(start),'-i',path];
   if(!audio)args.push('-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=48000');
   args.push('-vf',vf,'-map','0:v:0','-map',audio?'0:a:0':'1:a:0','-t',String(length),'-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-threads','2','-c:a','aac','-ar','48000','-ac','2','-af','apad','-movflags','+faststart','scene'+i+'.mp4');
   await run('ffmpeg',args,{cwd:dir,signal});segments.push("file 'scene"+i+".mp4'");
  }
  await writeFile(join(dir,'concat.txt'),segments.join('\n'));
  await run('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-f','concat','-safe','1','-protocol_whitelist','file','-i','concat.txt','-c','copy','-movflags','+faststart','final.mp4'],{cwd:dir,timeout:30000,signal});
  await mkdir(dirname(target),{recursive:true});await copyFile(join(dir,'final.mp4'),target,1);
  return {output:target,width,height,seconds:duration};
 }finally{await rm(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const manifest=resolve(process.argv[2]||'render.json'),output=process.argv[3];const data=JSON.parse(await readFile(manifest,'utf8'));console.log(JSON.stringify(await renderMP4({...data,baseDir:dirname(manifest),output})));}catch(e){console.error('Render failed:',e.message?.slice(0,200));process.exitCode=1;}
}
