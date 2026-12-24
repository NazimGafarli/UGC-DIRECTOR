import test from 'node:test';
import assert from 'node:assert/strict';
import {templatePlan} from '../web/planner.js';
import {cleanWorkspace} from '../web/workspace.js';
import {hookSuggestions,makeHookVariants,saveTestResults,compareHookTests,productionBrief,cleanExperiment,cleanTestResults,testExportReady,reuseOriginalBody} from '../web/creative-lab.js';
const source=()=>({id:'original-1',product:'Headphones',goal:'Affiliate',platform:'TikTok',facts:'Foldable design',duration:30,plan:templatePlan({product:'Headphones',facts:'Foldable design'}),settings:{resolution:720,audio:true},created:'2026-12-24T00:00:00Z',photoId:'photo-local',clips:Array.from({length:4},(_,i)=>({id:'clip-'+i,trimStart:0,trimEnd:5,overlay:'Text'})),export:{id:'old-export'},cloudSubmission:{requestId:'old-job'},campaign:{title:'old'}});
const results=(clicks=50,views=1500)=>({start:'2026-12-01',end:'2026-12-10',views,clicks,orders:2,commission:15,cost:3,confirmed:true});
test('hook test creates distinct real projects with editable hooks and safely reused body references',()=>{
 const s=source(),h=hookSuggestions(s),{original,variants}=makeHookVariants(s,h);
 assert.equal(original.experiment.groupId,s.id);assert.equal(original.experiment.label,'Original');assert.equal(variants.length,3);
 const ids=new Set([s.id,...variants.map(p=>p.id)]);assert.equal(ids.size,4);
 for(const [i,p] of variants.entries()){
  assert.equal(p.product,s.product);assert.equal(p.photoId,s.photoId);assert.equal(p.plan.scenes[0].line,h[i].line);assert.match(p.plan.scenes[0].overlay,/Affiliate link/);
  assert.equal(p.clips[0],null);assert.deepEqual(p.clips.slice(1),s.clips.slice(1));assert.deepEqual(p.plan.scenes.slice(1),s.plan.scenes.slice(1));
  assert.notEqual(p.clips[1],s.clips[1]);assert.equal(p.export,null);assert.equal(p.campaign,null);assert.equal(p.cloudSubmission,undefined);
  assert.equal(testExportReady(p),false);
 }
 variants[0].clips[1].trimEnd=2;assert.equal(s.clips[1].trimEnd,5);assert.equal(variants[1].clips[1].trimEnd,5);assert.equal(s.experiment,undefined);
 assert.throws(()=>makeHookVariants(s,[h[0],h[0]]),/unique/);assert.throws(()=>makeHookVariants(s,[h[0]],['Curiosity']),/unique/);
 assert.throws(()=>makeHookVariants(s,[{...h[0],line:s.plan.scenes[0].line}]),/unique/);
 assert.throws(()=>makeHookVariants(variants[0],h),/original/);
});
test('variant export requires every planned scene, and ordinary projects still support partial production',()=>{
 const s=source(),{original,variants:[v]}=makeHookVariants(s,[hookSuggestions(s)[0]]);
 assert.ok(testExportReady(original));assert.ok(!testExportReady(v));v.clips[0]={id:'new-hook'};assert.ok(testExportReady(v));v.clips[2]=null;assert.ok(!testExportReady(v));
 assert.ok(testExportReady({...s,clips:[]}));
});
test('comparison uses reported metrics, same reporting window, actual reused body metadata, and sample floor',()=>{
 const s=source(),{original,variants:[v]}=makeHookVariants(s,[hookSuggestions(s)[0]]);
 v.clips[0]={id:'fresh-hook',trimStart:0,trimEnd:4};
 const a=saveTestResults(original,results(50)),b=saveTestResults(v,results(75)),r=compareHookTests([a,b]);
 assert.equal(r.comparable,true);assert.equal(r.leader.label,'Curiosity');assert.equal(r.leader.metrics.ctr,5);
 assert.equal(compareHookTests([a,saveTestResults(v,results(50))]).leader,null);
 assert.equal(compareHookTests([a,saveTestResults(v,results(50,999))]).comparable,false);
 assert.equal(compareHookTests([a,saveTestResults(v,{...results(),end:'2026-12-11'})]).comparable,false);
 const changed=structuredClone(b);changed.plan.scenes[1].line='Different body';assert.equal(compareHookTests([a,changed]).rows[1].stale,true);
 const trim=structuredClone(v);trim.clips[1].trimEnd=3;assert.equal(compareHookTests([a,saveTestResults(trim,results())]).comparable,false);
 const newHook=structuredClone(b);newHook.clips[0].id='changed-recording';assert.equal(compareHookTests([a,newHook]).rows[1].stale,true);
 const newBody=structuredClone(v);newBody.clips[1].id='other-body';assert.equal(compareHookTests([a,saveTestResults(newBody,results())]).comparable,false);
 assert.throws(()=>saveTestResults(v,{...results(),confirmed:false}),/Confirm/);
 for(const r of [{...results(),start:'2026-02-30'},{...results(),views:-1},{...results(),clicks:1.5},{...results(),orders:''},{...results(),cost:Infinity}])assert.throws(()=>cleanTestResults(r));
});
test('backup preserves bounded experiment metadata but never local source footage or export ids',()=>{
 const s=source(),{original,variants:[v]}=makeHookVariants(s,[hookSuggestions(s)[0]]);
 const p=saveTestResults(v,results());
 const cleaned=cleanWorkspace({projects:[original,p],brand:{},entries:[],prefs:{}});
 assert.equal(cleaned.projects[1].experiment.label,'Curiosity');assert.equal(cleaned.projects[1].experiment.results.views,1500);
 assert.equal(cleaned.projects[1].clips,undefined);assert.equal(cleaned.projects[1].photoId,undefined);
 assert.equal(cleanExperiment({groupId:'bad id',label:'Question'}),null);
 assert.equal(cleanExperiment({groupId:'valid',label:'Fake'}),null);
 assert.equal(cleanExperiment({groupId:'valid',label:'Question',results:{views:-1}}).results,null);
});
test('client brief contains only input facts, exact storyboard timings and explicit approval caveat',()=>{
 const s=source(),text=productionBrief(s);
 assert.match(text,/Foldable design/);assert.match(text,/0–4 seconds/);assert.match(text,/24–30 seconds/);
 assert.match(text,/not client approval/);assert.doesNotMatch(text,/old-export|photo-local|clip-0/);
 assert.throws(()=>productionBrief({product:'Headphones'}),/storyboard/);
});

test('variants planned before filming can reuse newly recorded body clips without replacing their new opening',()=>{
 const s=source();s.clips=[];
 const {original,variants:[v]}=makeHookVariants(s,[hookSuggestions(s)[0]]);
 v.clips[0]={id:'new-opening'};original.clips=[{id:'original-opening'},{id:'new-body'},{id:'second-body'},{id:'third-body'}];
 const updated=reuseOriginalBody(original,v);
 assert.equal(updated.clips[0].id,'new-opening');assert.deepEqual(updated.clips.slice(1),original.clips.slice(1));assert.ok(testExportReady(updated));
 assert.equal(v.clips[1],null);assert.equal(updated.export,null);assert.equal(updated.campaign,null);
 assert.throws(()=>reuseOriginalBody(original,{...v,plan:{scenes:[v.plan.scenes[0]]}}),/Body scripts differ/);
});
