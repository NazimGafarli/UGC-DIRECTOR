import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaType,prepareMedia,uploadIdentity,deliverPrivateMedia} from '../web/upload.js';
const make=(type='video/mp4')=>new Blob([new Uint8Array(24).fill(5)],{type});
const json=(value,status=200)=>new Response(JSON.stringify(value),{status});
test('browser upload accepts missing MIME for known MOV and WebM extensions, but never trusts an unrelated MIME',()=>{
 assert.equal(mediaType(new File(['x'],'phone.MOV',{type:''})),'video/quicktime');
 assert.equal(mediaType(new File(['x'],'clip.webm',{type:'application/octet-stream'})),'video/webm');
 assert.equal(mediaType(new File(['x'],'fake.mp4',{type:'text/html'})),null);
 assert.equal(prepareMedia(make('video/webm;codecs=vp8,opus'),'clip.webm').blob.type,'video/webm');
 assert.throws(()=>prepareMedia(new Blob([],{type:'video/mp4'}),'empty.mp4'),/empty/);
 assert.throws(()=>prepareMedia(new Blob([new Uint8Array(25*1048576+1)],{type:'video/mp4'}),'big.mp4'),/exceeds/);
});
test('upload identity is stable across a reselected file, but changed content or name gets a new reference',async()=>{
 const a=await uploadIdentity(make(),'clip.mp4','video/mp4');assert.match(a,/^[a-f0-9-]{36}$/);
 assert.equal(await uploadIdentity(make(),'clip.mp4','video/mp4'),a);
 assert.notEqual(await uploadIdentity(make(),'copy.mp4','video/mp4'),a);
 assert.notEqual(await uploadIdentity(new Blob(['different']), 'clip.mp4','video/mp4'),a);
});
test('a lost successful upload response is reconciled with the existing ready asset without another POST',async()=>{
 let posts=0,reads=0,asset;
 const got=await deliverPrivateMedia(make(),'test.mp4',{fetcher:async(path,opts)=>{
  if(opts.method==='POST'){posts++;asset={id:'fixture-asset',state:'ready',mime_type:'video/mp4',size_bytes:opts.body.size,upload_key:opts.headers['X-Upload-Key']};throw Error('network disconnected');}
  reads++;return json({assets:[asset]});
 }});assert.equal(got.id,'fixture-asset');assert.equal(posts,1);assert.equal(reads,1);
});
test('transient failure retries once with the same idempotency reference; permanent refusal does not retry',async()=>{
 const keys=[];const asset=await deliverPrivateMedia(make(),'test.mp4',{fetcher:async(path,opts)=>{
  if(opts.method!=='POST')return json({assets:[]});keys.push(opts.headers['X-Upload-Key']);return keys.length===1?json({error:'temporarily unavailable'},503):json({asset:{id:'saved',state:'ready'}},201);
 }});assert.equal(asset.id,'saved');assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
 let count=0;await assert.rejects(deliverPrivateMedia(make(),'test.mp4',{fetcher:async()=>{count++;return json({error:'storage quota exceeded'},429);}}),/quota exceeded/);assert.equal(count,1);
});
test('an unfinished upload is not blindly retried, and a conflicting upload key is never treated as successful',async()=>{
 let posts=0,key;await assert.rejects(deliverPrivateMedia(make(),'test.mp4',{fetcher:async(path,opts)=>{if(opts.method==='POST'){posts++;key=opts.headers['X-Upload-Key'];throw Error('disconnect');}return json({assets:[{state:'pending',upload_key:key}]});}}),/still being processed/);assert.equal(posts,1);
 let calls=0;await assert.rejects(deliverPrivateMedia(make(),'test.mp4',{fetcher:async()=>{calls++;return json({error:'The same upload reference cannot be reused for different media.'},409);}}),/cannot be reused/);assert.equal(calls,1);
});
