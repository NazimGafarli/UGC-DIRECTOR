import test from 'node:test';import assert from 'node:assert/strict';
import {cleanCaptions,captionFile} from '../web/captions.js';
import {openDatabase} from '../scripts/sqlite.mjs';
import {handleApi} from '../worker/api.js';
const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site';
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]),mp4=Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
const req=(endpoint,type,body,headers={})=>new Request(origin+'/api/ai/'+endpoint,{method:'POST',headers:{origin,'oai-authenticated-user-id':'alice','content-type':type,'x-media-consent':'yes',...headers},body});
test('captions export valid SRT and VTT and reject overlap, markup and invalid times',()=>{const rows=[{start:0,end:1.23,text:'Hello'},{start:1.23,end:3,text:'World'}];assert.match(captionFile(rows),/00:00:00,000 --> 00:00:01,230\nHello/);assert.match(captionFile(rows,true),/^WEBVTT\n\n00:00:00\.000 --> 00:00:01\.230/);assert.throws(()=>cleanCaptions([...rows,{start:2,end:4,text:'Overlap'}]));assert.throws(()=>cleanCaptions([{start:0,end:1,text:'<b>not allowed</b>'}]));});
test('optional media analysis checks origin, consent, format, provider response and persisted quota',async t=>{const DB=openDatabase(),env={DB,OPENAI_API_KEY:'fixture-only',OPENAI_VISION_MODEL:'fixture-vision',OPENAI_TRANSCRIPTION_ENABLED:'true'};let n=0;
 t.mock.method(globalThis,'fetch',async(url,init)=>{n++;assert.ok(init.headers.Authorization);if(url.endsWith('/responses')){const payload=JSON.parse(init.body);assert.equal(payload.store,false);assert.match(payload.input[0].content[1].image_url,/^data:image\/png;base64,/);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({observations:['A visible object'],filmingTips:['Use diffuse light'],uncertainties:['Material unknown']})}]}]});}assert.equal(init.body.get('model'),'whisper-1');assert.equal(init.body.get('file').type,'video/mp4');return Response.json({duration:2,segments:[{start:0,end:2,text:'A spoken line'}]});});
 try{assert.equal((await handleApi(req('vision','image/png',png,{origin:'https://elsewhere.example'}),env)).status,403);assert.equal((await handleApi(req('vision','image/png',png,{'x-media-consent':'no'}),env)).status,400);assert.equal((await handleApi(req('vision','image/png',mp4),env)).status,415);assert.equal((await handleApi(req('vision','image/png',png),{DB})).status,503);assert.equal(n,0);
 const v=await handleApi(req('vision','image/png',png),env);assert.equal(v.status,200);assert.deepEqual((await v.json()).observations,['A visible object']);
 const s=await handleApi(req('transcription','video/mp4',mp4),env);assert.equal(s.status,200);assert.deepEqual((await s.json()).segments,[{start:0,end:2,text:'A spoken line'}]);assert.equal(n,2);
 assert.equal(DB.raw.prepare("SELECT count(*) AS n FROM ai_request_events WHERE user_id='alice' AND state='succeeded'").get().n,2);DB.raw.prepare('UPDATE ai_usage SET count=15').run();assert.equal((await handleApi(req('vision','image/png',png),env)).status,429);assert.equal(n,2);
 }finally{DB.close();}
});
