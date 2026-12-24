import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {renderMP4} from '../tools/render/render.mjs';
test('offline renderer produces a real H.264 vertical MP4 with silent audio track and rejects overwrite',{timeout:90000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ugc-test-render-'));
 try{
  for(const [name,color] of [['1','green'],['2','blue']])execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c='+color+':s=320x240:r=24:d=1.2','-c:v','libx264','-pix_fmt','yuv420p',join(dir,name+'.mp4')]);
  const output=join(dir,'final.mp4'),opts={baseDir:dir,output,clips:[{path:'1.mp4',trimStart:.1,trimEnd:.9,overlay:'Product demo'},{path:'2.mp4',trimEnd:1}],settings:{audio:false,fit:'cover'}};
  const result=await renderMP4(opts);assert.equal(result.width,720);assert.equal(result.height,1280);
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output]));
  const video=probe.streams.find(s=>s.codec_type==='video');assert.equal(video.codec_name,'h264');assert.equal(video.width,720);assert.equal(video.height,1280);assert.ok(probe.streams.some(s=>s.codec_type==='audio'));assert.ok(Number(probe.format.duration)>1.5&&Number(probe.format.duration)<2.2);
  await assert.rejects(renderMP4(opts),/already exists/);
  await assert.rejects(renderMP4({...opts,output:join(dir,'bad.mp4'),clips:[{path:'https://example.com/video.mp4'}]}));
 }finally{await rm(dir,{recursive:true,force:true});}
});
