import test from 'node:test';
import assert from 'node:assert/strict';
import {GUIDE_SECTIONS,CREATIVE_FORMATS,TOUR,PRODUCTION_CHECKLIST,projectProgress,searchWorkspace} from '../web/guides.js';
import {validateInput,templatePlan} from '../web/planner.js';
import {uiStorageKey} from '../web/device.js';

test('all six templates are accepted unchanged and generate the selected duration',()=>{
 assert.equal(CREATIVE_FORMATS.length,6);
 assert.equal(new Set(CREATIVE_FORMATS.map(f=>f.id)).size,6);
 for(const f of CREATIVE_FORMATS){
  const brief=validateInput({...f,product:'Sample product',facts:'Observable feature'});
  for(const k of ['goal','angle','tone','duration'])assert.equal(brief[k],f[k],f.id+': '+k);
  const plan=templatePlan(brief);
  assert.equal(plan.scenes.reduce((n,s)=>n+s.seconds,0),f.duration);
 }
});
test('every guide and tour target resolves to a supported workspace page',()=>{
 const pages=new Set(GUIDE_SECTIONS.map(g=>g.page));
 assert.equal(pages.size,12);
 assert.equal(GUIDE_SECTIONS.length,12);
 assert.equal(TOUR.length,5);
 for(const section of GUIDE_SECTIONS)assert.ok(section.steps.length>=3 && section.description);
 for(const step of TOUR)assert.ok(pages.has(step.target));
 assert.equal(new Set(PRODUCTION_CHECKLIST.map(c=>c.id)).size,7);
});
test('pipeline counts only actual progress and never treats an unexported project as published',()=>{
 const projects=[{}, {plan:{}}, {plan:{},clips:[null,{}]}, {export:{},campaign:{status:'Ready'}},{export:{},campaign:{status:'Published'}},{export:{},campaign:{status:'Draft'}},{plan:{},campaign:{status:'Published'}}];
 assert.deepEqual(projectProgress(projects),{brief:1,storyboard:2,recording:1,exported:3,ready:2});
 assert.deepEqual(projectProgress(null),{brief:0,storyboard:0,recording:0,exported:0,ready:0});
});
test('search finds tools and actual projects, handles empty and unmatched queries',()=>{
 const projects=[{id:'abc',product:'Wireless Headphones',platform:'TikTok'}];
 assert.ok(searchWorkspace('  CAPTION  ',GUIDE_SECTIONS,projects).some(p=>p.page==='captions'));
 assert.deepEqual(searchWorkspace('headphones',GUIDE_SECTIONS,projects).map(r=>[r.type,r.id]),[['project','abc']]);
 assert.equal(searchWorkspace('unmatched xyz',GUIDE_SECTIONS,projects).length,0);
 assert.equal(searchWorkspace('',GUIDE_SECTIONS,projects).length,13);
 assert.equal(searchWorkspace('',GUIDE_SECTIONS,Array.from({length:40},(_,i)=>({id:String(i)}))).length,14);
});
test('UI preferences use distinct validated guest and account namespaces',()=>{
 const a='a'.repeat(32),b='b'.repeat(32);
 assert.notEqual(uiStorageKey(a),uiStorageKey(b));
 assert.notEqual(uiStorageKey('guest'),uiStorageKey(a));
 assert.throws(()=>uiStorageKey('invalid'));
});
