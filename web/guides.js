// Original UGC Director walkthroughs. Guidance is available without provider calls.
export const GUIDE_SECTIONS=[
 {page:'dashboard',title:'Creative home',icon:'⌂',color:'lime',description:'Find your recent work and choose the next production step.',steps:['Choose a format or open a recent project.','Track recorded scenes and completed exports.','Use Search workspace to jump directly to a tool.']},
 {page:'studio',title:'Production studio',icon:'◉',color:'violet',description:'Turn a real product brief into a shot list and finished video.',steps:['Enter verified product details, target viewer and video goal.','Generate and edit a storyboard; review each claim and disclosure.','Record or upload one clip per scene and review technical checks.','Trim footage, approve the sequence, and render on device or in cloud when connected.']},
 {page:'projects',title:'Project library',icon:'▤',color:'cyan',description:'Organize and reuse previous campaigns.',steps:['Filter by project status or search by product name.','Open a project to continue, star it as a favorite, or duplicate it for a new creative angle.','Export and save important media before deleting a project.']},
 {page:'media',title:'Private media',icon:'▧',color:'orange',description:'Upload only the clips and images you want stored in your account.',steps:['Use Upload or drop a supported file. Review the private-cloud upload confirmation.','Search and preview saved media; download originals when needed.','Use Clear interrupted uploads to reclaim only unfinished writes.']},
 {page:'renders',title:'Cloud MP4',icon:'▶',color:'violet',description:'Create a vertical MP4 using the background processing worker when available.',steps:['Check connectivity and monthly credit balance.','Choose ready library clips in playback order; set trims and overlays.','Approve processing and queue the export.','Follow render history; download the successful MP4 or cancel an active job.']},
 {page:'captions',title:'Caption studio',icon:'▱',color:'cyan',description:'Review timestamped captions and export subtitle files.',steps:['Add captions manually or select an authorized clip for transcription when connected.','Edit the text and each start/end timestamp.','Save a draft on this device; download SRT or WebVTT for your editor.']},
 {page:'lab',title:'Creative Lab',icon:'≋',color:'violet',description:'Reuse body footage and test different opening hooks.',steps:['Choose an original storyboard and finish the reusable body footage.','Edit alternate opening hooks, create variants, then record each new opening.','Export each complete video using the same body and settings.','Report actual views, clicks, orders and costs for comparable dates. Download a test summary.']},
 {page:'campaign',title:'Publishing planner',icon:'▣',color:'pink',description:'Review a creative caption, disclosures and campaign schedule.',steps:['Select a storyboard-backed project.','Review title, caption, hashtags and product link.','Complete the review checklist and set a publish date.','Download or copy the kit and publish yourself.']},
 {page:'brand',title:'Brand kit',icon:'◆',color:'orange',description:'Save consistent creative defaults.',steps:['Set brand name, target audience and delivery style.','Choose your overlay color and disclosure reminder.','Save the kit; new projects will use those defaults.']},
 {page:'analytics',title:'Performance',icon:'↗',color:'lime',description:'Learn from real results you record or import.',steps:['Enter actual views, clicks, eligible orders, commissions and costs.','Import a previously exported UGC Director CSV if needed.','Compare similar reporting periods and test one change at a time.','Use insights only after sufficient sample size; results do not guarantee sales.']},
 {page:'pricing',title:'Subscriptions',icon:'◇',color:'violet',description:'Compare monthly render allowances and subscription pricing.',steps:['Review the monthly USD prices and credit limits.','Checkout is unavailable until the payment provider and required services are ready.','When active, use the billing portal to manage or cancel.']},
 {page:'settings',title:'Settings & privacy',icon:'⚙',color:'cyan',description:'Configure export defaults and manage your account data.',steps:['Set video resolution and framing preferences.','Save or import workspace metadata backups when connected.','Inspect service connection status before uploading data.','Download your files before deleting device or cloud data.']}
];
export const CREATIVE_FORMATS=[
 {id:'affiliate-demo',label:'Affiliate demo',description:'Show the product, demonstrate a verified feature, then deliver a clear disclosure.',goal:'Affiliate',angle:'Product demonstration',tone:'Natural & conversational',duration:30,color:'lime',icon:'◈'},
 {id:'problem-solution',label:'Problem → solution',description:'Explain a relatable problem and demonstrate how the product is used.',goal:'Organic content',angle:'Problem / solution',tone:'Educational',duration:30,color:'violet',icon:'↗'},
 {id:'unboxing',label:'Unboxing',description:'Open the product, capture details and describe what you can see.',goal:'Product review',angle:'Unboxing',tone:'Natural & conversational',duration:45,color:'orange',icon:'▧'},
 {id:'brand-partner',label:'Brand campaign',description:'Prepare a polished sponsored product demonstration and disclosure.',goal:'Brand partnership',angle:'Product demonstration',tone:'Premium & minimal',duration:30,color:'pink',icon:'◆'},
 {id:'quick-tutorial',label:'Quick tutorial',description:'Demonstrate the steps clearly in a short, vertical video.',goal:'Organic content',angle:'Tutorial',tone:'Educational',duration:30,color:'cyan',icon:'▷'},
 {id:'comparison',label:'Comparison',description:'Compare observable features without inventing claims.',goal:'Product review',angle:'Comparison',tone:'Educational',duration:45,color:'violet',icon:'≋'}
];
export const TOUR=[
 {title:'Choose the right creative',description:'Start with a format that matches the video you want to make. Every template is editable.',target:'dashboard',icon:'◈'},
 {title:'Build your storyboard',description:'Enter verified product facts. Edit shot directions, script, on-screen text and timing before filming.',target:'studio',icon:'◉'},
 {title:'Record and review',description:'Capture your own footage or import clips. Use the teleprompter and check framing before export.',target:'studio',icon:'▧'},
 {title:'Finish and publish',description:'Trim the clip sequence, review disclosures, create captions, and export. Prepare your publishing kit.',target:'campaign',icon:'▶'},
 {title:'Repeat what works',description:'Track actual views, clicks and earnings to compare your next creative tests.',target:'analytics',icon:'↗'}
];
export const PRODUCTION_CHECKLIST=[
 {id:'product',label:'Verify product details and link',detail:'Check claims, pricing and product specifics before filming.'},
 {id:'disclosure',label:'Review sponsorship or affiliate disclosure',detail:'Make your connection clear to viewers.'},
 {id:'lighting',label:'Check lighting, background and framing',detail:'Use a clean setup and make the product easy to see.'},
 {id:'sound',label:'Check source audio and pronunciation',detail:'Replay a test clip; reduce unwanted background noise.'},
 {id:'capture',label:'Film each planned scene',detail:'Record or import your own permitted clips.'},
 {id:'review',label:'Review final edit and captions',detail:'Watch the complete export and correct errors before publishing.'},
 {id:'publish',label:'Verify title, link and publishing settings',detail:'Review your final content in the target platform.'}
];
export function projectProgress(projects){
 const rows=Array.isArray(projects)?projects:[];
 const stages={brief:0,storyboard:0,recording:0,exported:0,ready:0};
 for(const p of rows){
  if(p.export){stages.exported++;if(['Ready','Published'].includes(p.campaign?.status))stages.ready++;}
  else if(p.clips?.some(Boolean))stages.recording++;
  else if(p.plan)stages.storyboard++;
  else stages.brief++;
 }
 return stages;
}
export function searchWorkspace(query,pages,projects){
 const q=String(query||'').trim().toLowerCase();
 const tools=pages.map(p=>({...p,type:'tool'})),drafts=projects.map(p=>({id:p.id,title:(p.product||'Untitled project')+(p.experiment?' · '+p.experiment.label:''),description:p.platform||'Project',type:'project',icon:'▤'}));
 const result=[...tools,...drafts];
 return result.filter(x=>!q||[x.title,x.description,x.page].some(v=>String(v||'').toLowerCase().includes(q))).slice(0,14);
}
