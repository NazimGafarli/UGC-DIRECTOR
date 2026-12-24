import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {openDatabase} from '../scripts/sqlite.mjs';
import {handleApi} from '../worker/api.js';
import {verifyStripeSignature} from '../worker/billing-security.js';
const origin='https://ugc-director-studio.na-ga-1328.chatgpt.site',secret='whsec_test_fixture_only';
const envConfig={STRIPE_BILLING_ENABLED:'true',STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_fixture_only',STRIPE_PRICE_CREATOR:'price_creator',STRIPE_PRICE_PROFESSIONAL:'price_pro',STRIPE_PRICE_BUSINESS:'price_business',STRIPE_WEBHOOK_ENABLED:'true',STRIPE_WEBHOOK_SECRET:secret};
const req=(path,method='GET',body,user='alice',headers={})=>new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...(user?{'oai-authenticated-user-id':user}:{}),...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
const providerPrice={active:true,currency:'usd',unit_amount:2999,recurring:{interval:'month',interval_count:1},type:'recurring'};
const subscription={id:'sub_demo',customer:'cus_demo',status:'active',livemode:false,metadata:{site_user_id:'alice'},items:{data:[{price:{id:'price_creator'},quantity:1}]}};
const openSession={id:'cs_test_demo',url:'https://checkout.stripe.com/c/pay/cs_test_demo',status:'open',mode:'subscription',livemode:false,client_reference_id:'alice',payment_status:'unpaid'};
const paidSession={...openSession,status:'complete',customer:'cus_demo',payment_status:'paid',subscription};
const stripeResponse=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const signature=(body,t=Math.floor(Date.now()/1000))=>'t='+t+',v1='+createHmac('sha256',secret).update(t+'.'+body).digest('hex');
test('signed event verification rejects tampering, stale timestamps and malformed signatures',async()=>{
 const data='{"id":"evt_demo"}',time=Math.floor(Date.now()/1000),raw=new TextEncoder().encode(data);
 assert.equal(await verifyStripeSignature(raw,signature(data,time),secret,time),true);
 assert.equal(await verifyStripeSignature(raw,signature(data,time-301),secret,time),false);
 assert.equal(await verifyStripeSignature(raw,signature(data,time+301),secret,time),false);
 assert.equal(await verifyStripeSignature(raw,signature(data+' ',time),secret,time),false);
 assert.equal(await verifyStripeSignature(raw,'t='+time+',v1=bad',secret,time),false);
 assert.equal(await verifyStripeSignature(raw,signature(data,time)+',t='+time,secret,time),false);
});
test('checkout creation reuses one provider idempotency key on uncertain failures and prevents another plan',async t=>{
 const DB=openDatabase();try{const env={...envConfig,DB},keys=[];let providerCreates=0;
 t.mock.method(globalThis,'fetch',async(url,opts={})=>{const path=new URL(url).pathname;if(path.includes('/prices/'))return stripeResponse(path.endsWith('price_pro')?{...providerPrice,unit_amount:4999}:providerPrice);if(path.endsWith('/checkout/sessions')&&opts.method==='POST'){keys.push(opts.headers['Idempotency-Key']);providerCreates++;if(providerCreates===1)throw Error('simulated uncertain network response');return stripeResponse(openSession);}if(path.includes('/checkout/sessions/'))return stripeResponse(openSession);throw Error('Unexpected provider path '+path);});
 let r=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(r.status,400);assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM checkout_creation_intents').get().n,1);
 r=await handleApi(req('/api/billing/checkout','POST',{plan:'Professional'}),env);assert.equal(r.status,409);
 r=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(r.status,200);assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM checkout_creation_intents').get().n,0);
 r=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(r.status,200);assert.equal(keys.length,2);
 }finally{DB.close();}
});
test('checkout lock rejects concurrent duplicate provider session creation',async t=>{
 const DB=openDatabase();try{const env={...envConfig,DB};let release,started;const gate=new Promise(r=>release=r),seen=new Promise(r=>started=r);let creates=0;
 t.mock.method(globalThis,'fetch',async(url,opts={})=>{const path=new URL(url).pathname;if(path.includes('/prices/'))return stripeResponse(providerPrice);if(path.endsWith('/checkout/sessions')){creates++;started();await gate;return stripeResponse(openSession);}throw Error('Unexpected path');});
 const first=handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);await seen;
 const second=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(second.status,409);release();assert.equal((await first).status,200);assert.equal(creates,1);
 }finally{DB.close();}
});
test('verified checkout event reconciles exactly once, is account-bound, and honors current cancellation',async t=>{
 const DB=openDatabase();try{const env={...envConfig,DB};let gets=0,status='active';
 t.mock.method(globalThis,'fetch',async url=>{const path=new URL(url).pathname;if(path.includes('/checkout/sessions/')){gets++;return stripeResponse(paidSession);}if(path.includes('/subscriptions/'))return stripeResponse({...subscription,status});throw Error('Unexpected provider path');});
 const event=JSON.stringify({id:'evt_checkout_demo',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_demo'}}});
 const send=(b=event,h=signature(b))=>handleApi(req('/api/billing/webhook','POST',b,null,{'stripe-signature':h}),env);
 assert.equal((await send(event,'t=1,v1=bad')).status,400);
 assert.equal((await handleApi(req('/api/billing/webhook','POST',event,null,{'stripe-signature':signature(event)}),{...env,STRIPE_WEBHOOK_ENABLED:false})).status,503);
 assert.equal((await handleApi(req('/api/billing/confirm','POST',{sessionId:'cs_test_demo'},'bob'),env)).status,400);
 assert.equal((await handleApi(req('/api/billing/confirm','POST',{sessionId:'cs_test_demo'}),env)).status,400); // no recorded checkout
 DB.raw.prepare('INSERT INTO checkout_attempts(user_id,stripe_session,plan) VALUES(?,?,?)').run('alice','cs_test_demo','Creator');
 const before=gets;let r=await send();assert.equal(r.status,200);assert.equal(gets,before+1);
 r=await send();assert.equal((await r.json()).duplicate,true);assert.equal(gets,before+1);
 assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM stripe_event_receipts').get().n,1);
 assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM checkout_attempts').get().n,0);
 assert.equal((await (await handleApi(req('/api/billing/status'),env)).json()).plan,'Creator');
 assert.equal((await (await handleApi(req('/api/billing/status','GET',undefined,'bob'),env)).json()).plan,'Free');
 status='canceled';assert.deepEqual(await (await handleApi(req('/api/billing/status'),env)).json(),{plan:'Free',active:false});
 }finally{DB.close();}
});

test('sandbox checkout records cannot obstruct live purchase or grant a live subscription',async t=>{
 const DB=openDatabase();try{
  const now=Math.floor(Date.now()/1000);
  // Simulate sandbox testing prior to activation. No sandbox identifier may be sent to the live provider.
  DB.raw.prepare('INSERT INTO subscriptions(user_id,stripe_customer,stripe_subscription,plan) VALUES(?,?,?,?)').run('alice','cus_sandbox','sub_sandbox','Professional');
  DB.raw.prepare('INSERT INTO checkout_attempts(user_id,stripe_session,plan) VALUES(?,?,?)').run('alice','cs_test_sandbox','Creator');
  DB.raw.prepare('INSERT INTO checkout_creation_intents(user_id,request_id,plan,provider_mode,created_epoch) VALUES(?,?,?,?,?)').run('alice','sandbox-intent','Creator','test',now);
  DB.raw.prepare('INSERT INTO render_worker_activity(name,last_seen) VALUES(?,?)').run('worker',now);
  const env={...envConfig,DB,BUCKET:{head:async()=>null},STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',CUSTOMER_LAUNCH_ENABLED:'true',
   OPENAI_API_KEY:'fixture',OPENAI_MODEL:'fixture',OPENAI_VISION_MODEL:'fixture',OPENAI_TRANSCRIPTION_ENABLED:'true',
   RENDER_WORKER_ENABLED:'true',RENDER_WORKER_TOKEN:'fixture-not-a-real-credential-at-least-32'};
  const liveSubscription={...subscription,id:'sub_live_demo',customer:'cus_live_demo',livemode:true};
  const liveSession={...openSession,id:'cs_live_demo',url:'https://checkout.stripe.com/c/pay/cs_live_demo',livemode:true};
  const seen=[];
  t.mock.method(globalThis,'fetch',async(url,opts={})=>{
   const path=new URL(url).pathname;seen.push(path);assert.ok(!path.includes('sandbox'));
   assert.equal(opts.headers.Authorization,'Bearer sk_live_fixture');
   if(path.includes('/prices/'))return stripeResponse(providerPrice);
   if(path.endsWith('/checkout/sessions')){assert.equal(opts.body.has('customer'),false);return stripeResponse(liveSession);}
   if(path.includes('/checkout/sessions/'))return stripeResponse({...liveSession,status:'complete',customer:'cus_live_demo',payment_status:'paid',subscription:liveSubscription});
   if(path.includes('/subscriptions/'))return stripeResponse(liveSubscription);
   throw Error('Unexpected provider path '+path);
  });
  let health=await (await handleApi(req('/api/health','GET',undefined,null),env)).json();
  assert.equal(health.renderWorkerOnline,true);assert.equal(health.liveCheckoutReady,true);
  assert.deepEqual(await (await handleApi(req('/api/billing/status'),env)).json(),{plan:'Free',active:false});
  assert.equal(seen.length,0);
  const checkout=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(checkout.status,200);
  assert.equal(DB.raw.prepare('SELECT stripe_session FROM live_checkout_attempts WHERE user_id=?').get('alice').stripe_session,'cs_live_demo');
  assert.equal((await handleApi(req('/api/billing/confirm','POST',{sessionId:'cs_test_sandbox'}),env)).status,400);
  const confirm=await handleApi(req('/api/billing/confirm','POST',{sessionId:'cs_live_demo'}),env);
  assert.equal(confirm.status,200);
  assert.equal(DB.raw.prepare('SELECT stripe_subscription FROM live_subscriptions WHERE user_id=?').get('alice').stripe_subscription,'sub_live_demo');
  assert.equal(DB.raw.prepare('SELECT stripe_subscription FROM subscriptions WHERE user_id=?').get('alice').stripe_subscription,'sub_sandbox');
  assert.equal(DB.raw.prepare('SELECT stripe_session FROM checkout_attempts WHERE user_id=?').get('alice').stripe_session,'cs_test_sandbox');
  assert.equal(DB.raw.prepare('SELECT request_id FROM checkout_creation_intents WHERE user_id=?').get('alice').request_id,'sandbox-intent');
  DB.raw.prepare('UPDATE render_worker_activity SET last_seen=? WHERE name=?').run(now-300,'worker');
  health=await (await handleApi(req('/api/health','GET',undefined,null),env)).json();
  assert.equal(health.renderWorkerOnline,false);assert.equal(health.liveCheckoutReady,false);
  assert.equal((await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env)).status,503);
  // Existing live billing remains manageable while acquisition is paused.
  assert.equal((await (await handleApi(req('/api/billing/status'),env)).json()).plan,'Creator');
 }finally{DB.close();}
});

test('early signed checkout event retries rather than losing activation before the durable reservation',async t=>{
 const DB=openDatabase();try{const env={...envConfig,DB};let calls=0;
 t.mock.method(globalThis,'fetch',async url=>{assert.match(String(url),/checkout\/sessions\/cs_test_demo/);calls++;return stripeResponse(paidSession);});
 DB.raw.prepare('INSERT INTO checkout_creation_intents(user_id,request_id,plan,provider_mode,created_epoch) VALUES(?,?,?,?,?)').run('alice','intent-early','Creator','test',Math.floor(Date.now()/1000));
 const event=JSON.stringify({id:'evt_early',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_test_demo',client_reference_id:'alice'}}});
 const send=()=>handleApi(req('/api/billing/webhook','POST',event,null,{'stripe-signature':signature(event)}),env);
 assert.equal((await send()).status,503);assert.equal(calls,0);assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM stripe_event_receipts').get().n,0);
 DB.raw.prepare('INSERT INTO checkout_attempts(user_id,stripe_session,plan) VALUES(?,?,?)').run('alice','cs_test_demo','Creator');
 DB.raw.prepare('DELETE FROM checkout_creation_intents WHERE user_id=?').run('alice');
 assert.equal((await send()).status,200);assert.equal(calls,1);assert.equal(DB.raw.prepare('SELECT plan FROM subscriptions WHERE user_id=?').get('alice').plan,'Creator');
 assert.equal((await (await send()).json()).duplicate,true);assert.equal(calls,1);
 }finally{DB.close();}
});

test('incorrect Stripe price, currency or billing interval cannot produce a payment session',async t=>{
 const DB=openDatabase();try{const env={...envConfig,DB};let advertised=providerPrice;
 t.mock.method(globalThis,'fetch',async url=>{assert.match(String(url),/prices\/price_creator$/);return stripeResponse(advertised);});
 for(const bad of [{unit_amount:3000},{currency:'cad'},{recurring:{interval:'year',interval_count:1}},{active:false}]){
  advertised={...providerPrice,...bad};const r=await handleApi(req('/api/billing/checkout','POST',{plan:'Creator'}),env);assert.equal(r.status,409);assert.match((await r.json()).error,/does not match/);
 }
 assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM checkout_attempts').get().n,0);assert.equal(DB.raw.prepare('SELECT count(*) AS n FROM checkout_creation_intents').get().n,0);
 }finally{DB.close();}
});
