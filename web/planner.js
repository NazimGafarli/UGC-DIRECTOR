export const PLANS=[
 {name:'Free',price:0,limit:1,features:['1 monthly cloud render credit when connected','Editable storyboards and shot guidance','Browser video editing and manual captions']},
 {name:'Creator',price:29.99,limit:20,features:['20 monthly cloud render credits when connected','Creator studio, publishing kits and media library','AI-assisted planning when connected']},
 {name:'Professional',price:49.99,limit:60,features:['60 monthly cloud render credits when connected','Performance tracking and brand kit','Higher cloud queue priority']},
 {name:'Business',price:89.99,limit:120,features:['120 monthly cloud render credits (proposed)','Priority cloud queue','Production workspace and export history']}
];
export const FORMATS=['TikTok','Instagram Reels','YouTube Shorts'];
export const GOALS=['Affiliate','Brand partnership','Product review','Organic content'];
export const STYLES=['Natural & conversational','Educational','Energetic','Premium & minimal'];
export const ANGLES=['Product demonstration','Problem / solution','Unboxing','Comparison','Tutorial'];
export const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function validateInput(v){
 const product=clean(v?.product,120);if(!product)throw Error('Enter a product name.');
 const link=clean(v.link,1500);if(link){let u;try{u=new URL(link);}catch{throw Error('Use a valid product URL.');}if(!['https:','http:'].includes(u.protocol))throw Error('Use a web URL.');}
 return{product,link,facts:clean(v.facts,1800),audience:clean(v.audience,160),tone:STYLES.includes(v.tone)?v.tone:STYLES[0],angle:ANGLES.includes(v.angle)?v.angle:ANGLES[0],platform:FORMATS.includes(v.platform)?v.platform:FORMATS[0],goal:GOALS.includes(v.goal)?v.goal:GOALS[0],duration:[15,30,45,60].includes(Number(v.duration))?Number(v.duration):30,brand:clean(v.brand,100)};
}
export function templatePlan(input){
 const p=validateInput(input),name=p.product,facts=p.facts.split(/[\n;]+/).map(x=>x.trim()).filter(Boolean),fact=facts[0]||'Demonstrate one feature you have personally verified.',audience=p.audience||'your intended viewers';
 const d={15:[3,4,5,3],30:[4,7,13,6],45:[5,10,22,8],60:[6,12,32,10]}[p.duration];
 const hook={'Product demonstration':'Let me show you '+name+' up close.','Problem / solution':'Here is one way to use '+name+' in a real situation.','Unboxing':'Let’s take a first look at '+name+'.','Comparison':'Here is what to look for when comparing products like '+name+'.','Tutorial':'Here is how I use '+name+'.'}[p.angle];
 const disclosure=p.goal==='Affiliate'?'I may earn a commission if you buy through my link.':p.goal==='Brand partnership'?'This video is a paid partnership.':'';
 return {mode:'template',scenes:[
  {title:'Hook',seconds:d[0],direction:'Make eye contact. Hold the product clearly in frame. Speak naturally to '+audience+'.',line:hook,overlay:name},
  {title:'Show the product',seconds:d[1],direction:'Capture a close-up and rotate it slowly. Use '+p.tone.toLowerCase()+' delivery.',line:'Here is what it looks like up close.',overlay:'Product close-up'},
  {title:'Demonstrate',seconds:d[2],direction:'Show the product being used. Verify each claim and avoid invented experience.',line:fact,overlay:'See it in action'},
  {title:'Call to action',seconds:d[3],direction:'Return to eye-level framing. Use a clear, honest call to action and disclose any material connection.',line:(disclosure+' Check the product details if it fits your needs.').trim(),overlay:disclosure||'Learn more'}
 ]};
}
export function validatePlan(plan,input){
 const p=validateInput(input),s=plan?.scenes;if(!Array.isArray(s)||s.length<3||s.length>6||s.some(x=>!x||!Number.isInteger(x.seconds)||x.seconds<1||x.seconds>60||typeof x.title!=='string'||typeof x.direction!=='string'||typeof x.line!=='string'||typeof x.overlay!=='string')||s.reduce((a,x)=>a+x.seconds,0)!==p.duration)throw Error('The plan failed validation. Please try again.');
 return {scenes:s.map(x=>({title:clean(x.title,70),seconds:x.seconds,direction:clean(x.direction,600),line:clean(x.line,500),overlay:clean(x.overlay,160)}))};
}
export const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
export function metrics(v){
 const views=Math.max(0,Number(v.views)||0),clicks=Math.max(0,Number(v.clicks)||0),orders=Math.max(0,Number(v.orders)||0),commission=Math.max(0,Number(v.commission)||0),cost=Math.max(0,Number(v.cost)||0);
 return{views,clicks,orders,commission,cost,profit:commission-cost,ctr:views?clicks/views*100:0,conversion:clicks?orders/clicks*100:0,perThousand:views?commission/views*1000:0};
}
