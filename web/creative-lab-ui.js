import {hookSuggestions,makeHookVariants,saveTestResults,compareHookTests,productionBrief,TEST_LABELS,reuseOriginalBody} from './creative-lab.js';
import {money} from './planner.js';
export function creativeLabPage({app,title,E,field,btn,toast,projects,commit,openProject,newProject,downloadText,selectedId,onSelect}){
 app.innerHTML=title('Creative Lab','Film one product story. Test different opening hooks without filming the whole video again.')+
 '<section class="panel"><div class="row-head"><div><h2>Build a controlled hook test</h2><p class="desc">Choose an original storyboard. Each variant keeps the body and any assigned body clips; record a new opening clip.</p></div></div><div class="field"><label for="lab-source">Original project</label><select id="lab-source"></select></div><div id="lab-setup"></div></section><section class="panel section-gap" id="lab-results"><h2>Compare real results</h2><p class="desc">Use actual cumulative reporting for the same dates and platform. Never enter invented performance numbers.</p><div id="lab-comparison"></div></section>';
 const q=id=>app.querySelector('#'+id),src=q('lab-source'),setup=q('lab-setup'),comparison=q('lab-comparison');
 const originals=projects.filter(p=>p.plan?.scenes?.length&&(!p.experiment||p.experiment.label==='Original'));
 if(!originals.length){src.disabled=true;setup.append(E('p','desc','Create a storyboard first, then return here.'));const b=E('button','btn primary','Create a video');b.onclick=newProject;setup.append(b);q('lab-results').hidden=true;return;}
 for(const p of originals){const o=E('option','',p.product+' · '+p.platform);o.value=p.id;src.append(o);}
 src.value=originals.some(p=>p.id===selectedId)?selectedId:originals[0].id;
 let selected=originals.find(p=>p.id===src.value);
 function group(){return projects.filter(p=>p.experiment?.groupId===selected.id).sort((a,b)=>TEST_LABELS.indexOf(a.experiment.label)-TEST_LABELS.indexOf(b.experiment.label));}
 function action(label,fn,cls='secondary'){const b=E('button','btn '+cls,label);b.type='button';b.onclick=fn;return b;}
 function brief(p,name){try{downloadText(productionBrief(p),name);}catch(e){toast(e.message,true);}}
 function draw(){
  selected=originals.find(p=>p.id===src.value);onSelect(selected.id);setup.replaceChildren();comparison.replaceChildren();
  const existing=group(),labels=existing.map(p=>p.experiment.label),original=E('div','card lab-original');
  original.append(E('span','status neutral','Original opening'),E('h3','',selected.plan.scenes[0].line||'No opening line'),E('p','tiny',selected.plan.scenes.length+' scenes · '+(selected.clips||[]).slice(1).filter(Boolean).length+' reusable body clips'));setup.append(original);
  let suggestions=[];try{suggestions=hookSuggestions(selected).filter(s=>!labels.includes(s.label));}catch(e){setup.append(E('p','warn',e.message));setup.append(action('Edit original project',()=>openProject(selected)));return;}const grid=E('div','lab-grid'),rows=[];
  for(const s of suggestions){
   const card=E('div','card lab-variant'),check=E('input');check.type='checkbox';check.checked=true;check.id='lab-choose-'+s.label;
   const label=E('label','check');label.htmlFor=check.id;label.append(check,E('strong','',s.label));card.append(label);
   const line=E('textarea');line.value=s.line;line.maxLength=500;line.id='lab-line-'+s.label;const ll=E('label','', 'Opening script');ll.htmlFor=line.id;
   const overlay=E('input');overlay.value=s.overlay;overlay.maxLength=160;overlay.id='lab-overlay-'+s.label;const ol=E('label','','On-screen text');ol.htmlFor=overlay.id;
   const scripted=E('div','field'),overlaid=E('div','field');scripted.append(ll,line);overlaid.append(ol,overlay);card.append(scripted,overlaid);grid.append(card);rows.push({check,line,overlay,label:s.label});
  }
  setup.append(grid);const actions=E('div','action-row section-gap');
  if(rows.length)actions.append(action('Create selected variants',()=>{
   try{
    const chosen=rows.filter(r=>r.check.checked).map(r=>({label:r.label,line:r.line.value,overlay:r.overlay.value}));
    if(projects.length+chosen.length>100)throw Error('The workspace supports 100 projects. Archive or remove unneeded projects first.');
    const {original,variants}=makeHookVariants(selected,chosen,labels);
    commit([original,...variants]);toast(variants.length+' hook variant(s) created. Record each new opening.');
   }catch(e){toast(e.message,true);}
  },'primary'));
  else setup.append(E('p','desc','All three alternate hooks are already created. Open the variants below to film and edit.'));
  actions.append(action('Download original production brief',()=>brief(selected,'ugc-production-brief.txt')));setup.append(actions);
  setup.append(E('p','tiny','Review opening text and disclosures before recording. For a fair test, finish the original body footage first and keep the body, timing and export settings unchanged.'));
  if(!existing.length){comparison.append(E('p','desc','Create your variants to begin tracking a test.'));return;}
  const result=compareHookTests(existing);
  const note=E('div','note lab-note');note.append(E('strong','',result.leader?result.leader.label+' has the highest observed link-click rate':result.comparable?'No single leader':'Not enough comparable results'),E('p','',result.reason));comparison.append(note);
  const cards=E('div','lab-grid section-gap');
  for(const p of existing){
   const row=result.rows.find(x=>x.id===p.id),card=E('article','card lab-variant');
   card.append(E('span','status '+(row.recorded?'':'neutral'),row.recorded?'Opening recorded':'Opening not recorded'),E('h3','',row.label),E('p','desc',row.hook));
   const m=row.metrics;if(m){const mini=E('div','lab-stat');mini.append(E('strong','',m.ctr.toFixed(2)+'%'),E('span','tiny','Link click rate'));card.append(mini,E('p','tiny',m.views.toLocaleString()+' views · '+m.clicks.toLocaleString()+' clicks · '+money(m.commission)+' commissions'));if(row.stale)card.append(E('p','warn','Creative changed after these results were saved. Review reporting again.'));}
   const controls=E('div','action-row');controls.append(action('Open project',()=>openProject(p)),action('Brief',()=>brief(p,'ugc-'+row.label.toLowerCase()+'-brief.txt')));
   if(row.label!=='Original'&&selected.clips?.slice(1).some(Boolean))controls.append(action('Reuse original body clips',()=>{try{if((p.export||p.clips?.slice(1).some(Boolean))&&!confirm('Replace this variant’s body clip assignments with the original’s body clips? Its opening is preserved, but prior exports and publishing kits are cleared.'))return;commit([reuseOriginalBody(selected,p)]);toast('Original body clips reused; record or review the opening.');}catch(e){toast(e.message,true);}}));
   card.append(controls);
   const form=E('form','lab-form section-gap'),r=row.results||{},id='lab-'+p.id+'-';
   form.innerHTML='<h4>Report results</h4><div class="form-grid">'+field('From',id+'start',r.start||'',{type:'date',required:true})+field('To',id+'end',r.end||'',{type:'date',required:true})+field('Views',id+'views',r.views??'',{type:'number',min:0,step:1,required:true})+field('Link clicks',id+'clicks',r.clicks??'',{type:'number',min:0,step:1,required:true})+field('Orders',id+'orders',r.orders??'',{type:'number',min:0,step:1,required:true})+field('Commission USD',id+'commission',r.commission??'',{type:'number',min:0,step:.01,required:true})+field('Costs USD',id+'cost',r.cost??'',{type:'number',min:0,step:.01,required:true})+'</div>';
   const consent=E('label','check'),input=E('input');input.type='checkbox';input.required=true;input.checked=!!r.confirmed&&!row.stale;
   consent.append(input,document.createTextNode('These are my actual results for the dates above.'));const sb=E('button','btn primary','Save results');sb.type='submit';form.append(consent,sb);
   form.onsubmit=e=>{e.preventDefault();try{const data=Object.fromEntries(new FormData(form));const raw=Object.fromEntries(['start','end','views','clicks','orders','commission','cost'].map(k=>[k,data[id+k]]));commit([saveTestResults(p,{...raw,confirmed:input.checked})]);toast(row.label+' results saved.');}catch(err){toast(err.message,true);}};
   card.append(form);cards.append(card);
  }
  comparison.append(cards);
  const report=action('Download test summary',()=>{
   const lines=['UGC DIRECTOR — CREATIVE TEST',selected.product,selected.platform,result.reason,''];
   for(const row of result.rows){const m=row.metrics,r=row.results;lines.push(row.label+': '+row.hook,m?[
    r.start+' to '+r.end,m.views+' views',m.clicks+' clicks',m.orders+' orders','CTR '+m.ctr.toFixed(2)+'%','Commission '+money(m.commission),'Costs '+money(m.cost),row.stale?'Creative changed since reporting':'Creator-reported results'
   ].join(' · '):'No results recorded','');}
   downloadText(lines.join('\n'),'ugc-creative-test.txt');
  });comparison.append(report);
 }
 src.onchange=draw;draw();
}
