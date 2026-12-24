import {GUIDE_SECTIONS,CREATIVE_FORMATS,TOUR,PRODUCTION_CHECKLIST,searchWorkspace} from './guides.js';
import {uiStorageKey} from './device.js';
const $=s=>document.querySelector(s);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const action=(text,fn,primary=false)=>{const n=el('button','btn '+(primary?'primary':'secondary'),text);n.type='button';n.onclick=fn;return n;};
export function createShell(ctx){
 let key='ugc-ui-session',prefs={theme:'dark',sidebar:false,motion:true,guideDone:false,checks:{},notifications:[],favorites:[],lastSave:null},tourIndex=0,lastFocus=null,visible=[],selected=0,modal=null;
 const dialog=$('#shell-dialog'),body=$('#dialog-body'),dialogTitle=$('#dialog-title'),initial=$('#boot-screen');
 const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')||{};}catch{return{};}};
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}};
 function setScope(scope){key=uiStorageKey(scope);prefs={theme:'dark',sidebar:false,motion:true,guideDone:false,checks:{},notifications:[],favorites:[],lastSave:null,...read()};prefs.theme=prefs.theme==='light'?'light':'dark';if(!Array.isArray(prefs.notifications))prefs.notifications=[];if(!Array.isArray(prefs.favorites))prefs.favorites=[];if(!prefs.checks||typeof prefs.checks!=='object')prefs.checks={};apply();updateNotificationCount();}
 function apply(){document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.motion=prefs.motion===false?'off':'on';document.body.classList.toggle('sidebar-collapsed',!!prefs.sidebar);$('#theme-toggle').setAttribute('aria-pressed',String(prefs.theme==='light'));$('#theme-toggle').title=prefs.theme==='dark'?'Switch to light theme':'Switch to dark theme';$('#theme-toggle').querySelector('.utility-glyph').textContent=prefs.theme==='dark'?'☀':'☾';$('#sidebar-toggle').setAttribute('aria-expanded',String(innerWidth<=760?document.body.classList.contains('drawer-open'):!prefs.sidebar));}
 function show(title,render){const already=dialog.open;if(!already)lastFocus=document.activeElement;dialogTitle.textContent=title;body.replaceChildren();modal=title;render(body);if(!already)dialog.showModal();const focus=body.querySelector('[autofocus]');if(focus)focus.focus();else $('#dialog-close').focus();}
 function close(){if(dialog.open)dialog.close();}
 dialog.addEventListener('close',()=>{if(dialog.open)return;modal=null;const n=lastFocus;lastFocus=null;if(n?.isConnected)n.focus();});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 $('#dialog-close').onclick=close;
 function nav(page){close();closeDrawer();ctx.go(page);}
 function openProject(p){close();closeDrawer();ctx.openProject(p);}
 function selectTemplate(t){close();closeDrawer();ctx.startTemplate(t);}
 function templatePicker(){show('Choose a creative format',target=>{
  target.append(el('p','desc','Start with a purposeful format; you can edit every detail before generating the storyboard.'));
  const grid=el('div','template-grid');
  CREATIVE_FORMATS.forEach(t=>{const b=el('button','template-choice tone-'+t.color);b.type='button';b.append(el('span','format-symbol',t.icon),el('strong','',t.label),el('span','template-detail',t.description),el('small','',t.duration+' sec · '+t.goal));b.onclick=()=>selectTemplate(t);grid.append(b);});
  target.append(grid,action('Start from a blank brief',()=>{close();ctx.newProject();}));
 });}
 function tour(index=0){tourIndex=Math.max(0,Math.min(TOUR.length-1,index));const t=TOUR[tourIndex];show('Creator walkthrough',target=>{
  const track=el('div','tour-track');TOUR.forEach((_,i)=>{const s=el('span',i<=tourIndex?'done':'');track.append(s);});target.append(track);
  const hero=el('div','tour-art');hero.append(el('span','tour-symbol',t.icon));target.append(hero,el('p','tour-step','Step '+(tourIndex+1)+' of '+TOUR.length),el('h2','tour-heading',t.title),el('p','desc',t.description));
  const row=el('div','action-row tour-actions');
  if(tourIndex>0)row.append(action('Back',()=>tour(tourIndex-1)));
  row.append(action('Skip tour',()=>{prefs.guideDone=true;save();close();}));
  row.append(action(tourIndex===TOUR.length-1?'Finish guide':'Next',()=>{if(tourIndex===TOUR.length-1){prefs.guideDone=true;save();close();ctx.toast('Walkthrough completed.');}else tour(tourIndex+1);},true));target.append(row);
 });}
 function help(page=ctx.page()){const guide=GUIDE_SECTIONS.find(x=>x.page===page)||GUIDE_SECTIONS[0];show(guide.title+' guide',target=>{
  target.append(el('p','desc',guide.description));const list=el('ol','guide-steps');guide.steps.forEach(x=>list.append(el('li','',x)));target.append(list);
  const row=el('div','action-row');row.append(action('Full walkthrough',()=>tour()),action('Production checklist',checklist),action('All tool guides',guideLibrary));target.append(row);
 });}
 function guideLibrary(){show('Tool guides',target=>{const grid=el('div','guide-grid');for(const g of GUIDE_SECTIONS){const b=el('button','guide-choice tone-'+g.color);b.append(el('span','format-symbol',g.icon),el('strong','',g.title),el('span','desc',g.description));b.onclick=()=>help(g.page);grid.append(b);}target.append(grid);});}
 function checklist(){show('Pre-publish checklist',target=>{
  target.append(el('p','desc','Keep your personal production checklist. Checking an item is your confirmation, not an automated inspection.'));
  const bar=el('progress','guide-progress');bar.max=PRODUCTION_CHECKLIST.length;const label=el('p','tiny');const rows=el('div','checklist-rows');
  const refresh=()=>{const n=PRODUCTION_CHECKLIST.filter(x=>prefs.checks[x.id]===true).length;bar.value=n;label.textContent=n+' of '+PRODUCTION_CHECKLIST.length+' reviewed';};
  PRODUCTION_CHECKLIST.forEach(x=>{const row=el('label','checklist-row');const input=el('input');input.type='checkbox';input.checked=prefs.checks[x.id]===true;const content=el('div');content.append(el('strong','',x.label),el('small','',x.detail));row.append(input,content);input.onchange=()=>{prefs.checks[x.id]=input.checked;save();refresh();};rows.append(row);});target.append(bar,label,rows);refresh();
  target.append(action('Reset checklist',()=>{prefs.checks={};save();checklist();}),action('Done',close,true));
 });}
 function palette(){show('Search workspace',target=>{
  const input=el('input','palette-input');input.placeholder='Search tools, projects, or production steps…';input.setAttribute('aria-label','Search workspace');input.autofocus=true;input.autocomplete='off';
  const result=el('div','palette-results');result.setAttribute('aria-label','Search results');target.append(input,result,el('p','tiny','↑ ↓ to navigate · Enter to open · Escape to close'));
  const pages=[{page:'welcome',title:'Start here',description:'Onboarding and creative workflow',icon:'✦'},...GUIDE_SECTIONS.map(x=>({page:x.page,title:x.title,description:x.description,icon:x.icon}))];
  function choose(x){if(!x)return;if(x.type==='project'){const p=ctx.projects().find(y=>y.id===x.id);if(p)openProject(p);}else nav(x.page);}
  function draw(reset=true){if(reset)selected=0;visible=searchWorkspace(input.value,pages,ctx.projects());selected=Math.min(selected,Math.max(0,visible.length-1));result.replaceChildren();if(!visible.length){result.append(el('p','desc','No matching tools or projects.'));return;}visible.forEach((x,i)=>{const b=el('button','palette-row'+(i===selected?' selected':''));b.type='button';const desc=el('div');desc.append(el('strong','',x.title),el('small','',x.description));b.append(el('span','palette-symbol',x.icon||'▤'),desc,el('span','palette-type',x.type==='project'?'Project':'Tool'));b.onclick=()=>choose(x);result.append(b);});}
  input.oninput=()=>draw();input.onkeydown=e=>{if(['ArrowUp','ArrowDown','Enter'].includes(e.key)){e.preventDefault();if(e.key==='Enter'){choose(visible[selected]);return;}selected=(selected+(e.key==='ArrowDown'?1:-1)+Math.max(visible.length,1))%Math.max(visible.length,1);draw(false);result.children[selected]?.scrollIntoView({block:'nearest'});}};draw();
 });}
 function quick(){show('Quick actions',target=>{const grid=el('div','quick-list');[['New video',()=>{close();ctx.newProject();}],['Browse creative formats',templatePicker],['Open last project',()=>{const p=ctx.projects()[0];if(p)openProject(p);else{close();ctx.newProject();}}],['Upload private media',()=>nav('media')],['Edit captions',()=>nav('captions')],['Open Creative Lab',()=>nav('lab')],['Open publishing planner',()=>nav('campaign')],['Check production readiness',services],['Production checklist',checklist]].forEach(([label,fn])=>grid.append(action(label,fn)));target.append(grid);});}
 function updateNotificationCount(){const count=prefs.notifications.filter(x=>!x.read).length;const dot=$('#notice-count');dot.hidden=!count;dot.textContent=count>9?'9+':String(count);$('#notifications-button').setAttribute('aria-label','Notifications'+(count?' ('+count+' unread)':''));}
 function notify(text,error=false){if(!text||typeof text!=='string')return;prefs.notifications=[{text:text.slice(0,350),error:!!error,time:new Date().toISOString(),read:false},...prefs.notifications].slice(0,35);save();updateNotificationCount();}
 function notifications(){show('Notifications',target=>{if(!prefs.notifications.length)target.append(el('p','desc','Your saved operations, successful exports and alerts will appear here.'));else{const list=el('div','notice-list');for(const x of prefs.notifications){const n=el('article','notice-row'),text=el('div');text.append(el('strong','',x.text),el('small','',new Date(x.time).toLocaleString()));n.append(el('span','notice-icon '+(x.error?'error':''),x.error?'!':'✓'),text);list.append(n);}target.append(list,action('Clear notification history',()=>{prefs.notifications=[];save();updateNotificationCount();notifications();}));}prefs.notifications.forEach(n=>n.read=true);save();updateNotificationCount();});}
 function services(){show('Production service status',target=>{
  const service=ctx.services(),rows=[['Workspace sign-in',service.authenticated,'Sign in to use your private account workspace.'],['Private media storage',service.storage,'Store and retrieve explicitly uploaded files.'],['AI storyboard planning',service.ai,'Editable local planning works without AI.'],['Photo understanding',service.vision,'Requires visual-model connection.'],['Speech transcription',service.transcription,'Manual caption editing works now.'],['Cloud MP4 worker',service.renderWorkerOnline,service.render?'Configured; a recent worker heartbeat is required.':'Requires a continuously running worker.'],['Stripe billing',service.billing,'Checkout is disabled until configured.'],['New subscriptions',service.newSubscriptions,'Purchase only once the launch gate permits it.']];
  const list=el('div','service-list');for(const [name,ok,desc] of rows){const row=el('div','service-row'),text=el('div');text.append(el('strong','',name),el('small','',desc));row.append(text,el('span','service-chip '+(ok?'online':'offline'),ok?'Configured':'Unavailable'));list.append(row);}target.append(list);
  const note=el('p','desc','The status describes the most recent connection check, not a guarantee of provider performance.');target.append(note,action('Refresh connections',async e=>{const b=e?.currentTarget;if(b)b.disabled=true;try{await ctx.refreshServices();services();}catch(err){ctx.toast(err.message,true);}finally{if(b)b.disabled=false;}}),action('Open settings',()=>nav('settings')));
 });}
 function preferences(){show('Workspace appearance',target=>{target.append(el('p','desc','Customize this device workspace. Motion settings respect your device accessibility preferences.'));
  const theme=el('div','appearance-row');theme.append(el('strong','','Color theme'),action('Dark',()=>{prefs.theme='dark';save();apply();preferences();},prefs.theme==='dark'),action('Light',()=>{prefs.theme='light';save();apply();preferences();},prefs.theme==='light'));target.append(theme);
  const motion=el('label','checklist-row'),input=el('input');input.type='checkbox';input.checked=prefs.motion!==false;input.onchange=()=>{prefs.motion=input.checked;save();apply();};motion.append(input,el('div','','Enable transitions and decorative motion'));target.append(motion,action('Done',close,true));
 });}
 function shortcuts(){show('Keyboard shortcuts',target=>{for(const [k,v] of [['Ctrl / ⌘ K','Search workspace'],['?','Open context guide'],['Escape','Close dialog or navigation drawer'],['Alt + N','Create a new video'],['Alt + G','Open production checklist']]){const row=el('div','service-row');row.append(el('span','',v),el('kbd','keycap',k));target.append(row);}});}
 function openDrawer(){$('#sidebar').inert=false;document.body.classList.add('drawer-open');$('#sidebar-toggle').setAttribute('aria-expanded','true');$('#drawer-backdrop').hidden=false;$('#sidebar-close').focus();}
 function closeDrawer(){document.body.classList.remove('drawer-open');$('#sidebar').inert=innerWidth<=760;$('#drawer-backdrop').hidden=true;$('#sidebar-toggle').setAttribute('aria-expanded',String(innerWidth>760&&!prefs.sidebar));}
 $('#sidebar-toggle').onclick=()=>{if(innerWidth<=760){if(document.body.classList.contains('drawer-open'))closeDrawer();else openDrawer();}else{prefs.sidebar=!prefs.sidebar;save();apply();}};
 $('#sidebar-close').onclick=()=>{closeDrawer();$('#sidebar-toggle').focus();};$('#drawer-backdrop').onclick=()=>{closeDrawer();$('#sidebar-toggle').focus();};
 $('#search-button').onclick=palette;$('#quick-button').onclick=quick;$('#help-button').onclick=()=>help();$('#notifications-button').onclick=notifications;$('#service-button').onclick=services;$('#theme-toggle').onclick=()=>{prefs.theme=prefs.theme==='dark'?'light':'dark';save();apply();};
 $('#appearance-button').onclick=preferences;$('#shortcuts-button').onclick=shortcuts;
 window.addEventListener('resize',()=>{if(innerWidth>760||!document.body.classList.contains('drawer-open'))closeDrawer();});
 document.addEventListener('keydown',e=>{const writing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||e.target?.isContentEditable;if(e.key==='Escape'&&!dialog.open&&document.body.classList.contains('drawer-open')){closeDrawer();$('#sidebar-toggle').focus();return;}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();palette();return;}if(writing||dialog.open)return;if(e.key==='?'){e.preventDefault();help();}else if(e.altKey&&e.key.toLowerCase()==='n'){e.preventDefault();ctx.newProject();}else if(e.altKey&&e.key.toLowerCase()==='g'){e.preventDefault();checklist();}});
 function pageChanged(){closeDrawer();$('#app').classList.remove('page-enter');if(prefs.motion!==false){void $('#app').offsetWidth;$('#app').classList.add('page-enter');}document.querySelectorAll('.nav').forEach(b=>{if(b.dataset.page===ctx.page())b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('#guide-link').onclick=()=>help();}
 function setBusy(b,label='Working…'){document.body.classList.toggle('app-busy',!!b);$('#activity-label').textContent=b?label:'';$('#activity').hidden=!b;$('#app').setAttribute('aria-busy',String(!!b));}
 function markSaved(){prefs.lastSave=new Date().toISOString();save();const n=$('#save-status');n.textContent='Saved on device';n.title=new Date(prefs.lastSave).toLocaleString();}
 function favorite(id){const on=prefs.favorites.includes(id);prefs.favorites=on?prefs.favorites.filter(x=>x!==id):[...prefs.favorites,id].slice(-500);save();return !on;}
 function favoriteIds(){return new Set(prefs.favorites);}
 function bootDone(){initial.hidden=true;$('#app').setAttribute('aria-busy','false');closeDrawer();document.body.classList.remove('booting');document.getElementById('save-status').textContent=prefs.lastSave?'Saved on device':'Device workspace';}
 function getPrefs(){return {...prefs};}
 function clearDeviceUI(){prefs.checks={};prefs.favorites=[];prefs.notifications=[];prefs.lastSave=null;prefs.guideDone=false;save();updateNotificationCount();$('#save-status').textContent='Device workspace';}
 return {setScope,pageChanged,notify,markSaved,setBusy,bootDone,templatePicker,tour,help,guideLibrary,checklist,palette,quick,services,preferences,shortcuts,favorite,favoriteIds,getPrefs,clearDeviceUI};
}
export function installDropzone(element,{accept,isBusy,onFile,onError}){
 if(!element)return;
 const label=el('span','drop-zone-label','Drop a file here or use Upload');label.hidden=true;element.append(label);let depth=0;
 const stop=e=>{e.preventDefault();e.stopPropagation();};
 element.addEventListener('dragenter',e=>{if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;stop(e);depth++;if(!label.isConnected)element.append(label);element.classList.add('drag-active');label.hidden=false;});
 element.addEventListener('dragover',e=>{if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;stop(e);e.dataTransfer.dropEffect=isBusy()?'none':'copy';});
 element.addEventListener('dragleave',e=>{stop(e);if(--depth<=0){depth=0;element.classList.remove('drag-active');label.hidden=true;}});
 element.addEventListener('drop',async e=>{stop(e);depth=0;element.classList.remove('drag-active');label.hidden=true;if(isBusy())return onError('Finish the current operation before dropping a file.');const files=[...e.dataTransfer.files];if(files.length!==1)return onError('Drop exactly one file at a time.');if(!accept(files[0]))return onError('This file format is not supported here.');try{await onFile(files[0]);}catch(err){onError(err.message||'The file could not be opened.');}});
}
