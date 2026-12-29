import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';

async function startServer(dbPath, demo='true'){
 const child=spawn(process.execPath,['backend/server.js'],{cwd:resolve('.'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:dbPath,DEMO_MODE:demo,SECURE_COOKIES:'false',ADMIN_EMAIL:'launch-admin@example.test',ADMIN_PASSWORD:'TestAdminPassword123!'},stdio:['ignore','pipe','pipe']});
 let output='';
 const base=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{child.kill();reject(new Error('Server startup timed out: '+output))},15000);
  child.stdout.on('data',chunk=>{output+=chunk;const match=output.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timeout);resolve(match[0])}});
  child.stderr.on('data',chunk=>output+=chunk);
  child.once('exit',code=>{clearTimeout(timeout);reject(new Error('Server exited '+code+': '+output))});
  child.once('error',e=>{clearTimeout(timeout);reject(e)});
 });
 return {base,async stop(){if(child.exitCode===null){child.kill();await once(child,'exit')}}};
}
class Client{
 constructor(base){this.base=base;this.cookie=''}
 async call(path,method='GET',body,expected=200,origin){
  const response=await fetch(this.base+'/api'+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(this.cookie?{Cookie:this.cookie}:{}),...(origin?{Origin:origin}:{})},body:body?JSON.stringify(body):undefined});
  const set=response.headers.get('set-cookie');if(set)this.cookie=set.split(';')[0];
  const result=await response.json();
  assert.equal(response.status,expected,method+' '+path+': '+JSON.stringify(result));return result;
 }
 login(email,password='GigCentral123!'){return this.call('/auth/login','POST',{email,password})}
}
test('GigCentral end-to-end: signup, matching, coins, privacy, refunds and persistence',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gigcentral-test-')),dbPath=join(dir,'test.sqlite');
 let server=await startServer(dbPath);
 t.after(async()=>{await server.stop();await rm(dir,{recursive:true,force:true})});
 const guest=new Client(server.base), customer=new Client(server.base), provider=new Client(server.base), admin=new Client(server.base), other=new Client(server.base);
 assert.equal((await guest.call('/health')).demoMode,true);
 const page=await fetch(server.base+'/');assert.equal(page.status,200);assert.match(await page.text(),/GigCentral/);
 for(const asset of ['/app.js','/styles.css'])assert.equal((await fetch(server.base+asset)).status,200);
 assert.equal((await fetch(server.base+'/../backend/db.js')).status,404);
 const cats=await guest.call('/categories');assert.equal(cats.length,13);
 const listing=await guest.call('/providers?category=home');assert.ok(listing.length>=2);assert.ok(!('email' in listing[0])&&!('phone' in listing[0]));
 const providerId=listing.find(p=>p.name==='Arjun Menon').id;
 assert.ok(!(await guest.call('/providers/'+providerId)).email);
 await guest.call('/wallet','GET',undefined,401);
 await customer.call('/auth/register','POST',{name:'Test Customer',email:'test.customer@example.test',password:'TestPassword123!',role:'customer',location:'Kollam'},201);
 await other.call('/auth/register','POST',{name:'Other Customer',email:'other.customer@example.test',password:'TestPassword123!',role:'customer'},201);
 assert.equal((await customer.call('/wallet')).balance,50);
 await guest.call('/auth/register','POST',{name:'Intruder',email:'intruder@example.test',password:'TestPassword123!',role:'admin'},400);
 await customer.call('/admin/overview','GET',undefined,403);
 await provider.login('provider@gigcentral.test');
 await admin.login('admin@gigcentral.test');
 await customer.call('/auth/logout','POST',{},403,'https://attacker.example');
 // Direct provider workflow.
 const r=await customer.call('/requests','POST',{category_id:'home',title:'Repair bathroom tap',description:'The bathroom tap is leaking and needs a repair.',budget:800,location:'Kollam',mode:'On-site',provider_id:providerId},201);
 const rq=(await customer.call('/requests')).find(x=>x.id===r.id);
 const mid=rq.matches[0].id;
 assert.equal(rq.matches[0].status,'pending');
 assert.ok(!('email' in rq.matches[0]));
 await customer.call('/matches/'+mid+'/connect','POST',{},409);
 await other.call('/matches/'+mid+'/connect','POST',{},403);
 await provider.call('/matches/'+mid+'/respond','POST',{status:'accepted'});
 assert.equal((await customer.call('/wallet')).balance,50);
 const con=await customer.call('/matches/'+mid+'/connect','POST',{},201);assert.equal(con.balance,30);
 assert.equal((await customer.call('/connections'))[0].provider_email,'provider@gigcentral.test');
 assert.ok((await provider.call('/connections')).some(x=>x.id===con.id&&x.customer_email==='test.customer@example.test'));
 assert.equal((await other.call('/connections')).length,0);
 await customer.call('/matches/'+mid+'/connect','POST',{},409);
 assert.equal((await customer.call('/wallet')).balance,30);
 await other.call('/connections/'+con.id+'/complete','POST',{},403);
 await customer.call('/connections/'+con.id+'/review','POST',{rating:5,comment:'Great connection!'},409);
 await customer.call('/connections/'+con.id+'/complete','POST',{});
 await customer.call('/connections/'+con.id+'/review','POST',{rating:5,comment:'Very helpful service.'},201);
 await customer.call('/connections/'+con.id+'/review','POST',{rating:5,comment:'Duplicate review.'},409);
 assert.equal((await guest.call('/providers/'+providerId)).rating,5);
 // Admin handles a custom request; insufficient funds, topup, and refund.
 const custom=await customer.call('/requests','POST',{category_id:'other',title:'Help with a custom gig',description:'Need support with a household repair task.',budget:900,location:'Kollam',mode:'Both'},201);
 const match=await admin.call('/admin/matches','POST',{request_id:custom.id,provider_id:providerId},201);
 await provider.call('/matches/'+match.id+'/respond','POST',{status:'accepted'});
 await customer.call('/matches/'+match.id+'/connect','POST',{},402);
 assert.equal((await customer.call('/wallet')).balance,30);
 await customer.call('/wallet/topup','POST',{coins:1},400);
 assert.equal((await customer.call('/wallet/topup','POST',{coins:100},201)).balance,130);
 const customCon=await customer.call('/matches/'+match.id+'/connect','POST',{},201);assert.equal(customCon.balance,90);
 const report=await customer.call('/reports','POST',{connection_id:customCon.id,subject:'Provider unavailable',message:'Provider is no longer available for the requested service.'},201);
 await other.call('/reports','POST',{connection_id:customCon.id,subject:'Not my connection',message:'This should be blocked by access controls.'},403);
 await customer.call('/admin/connections/'+customCon.id+'/refund','POST',{reason:'No introduction completed'},403);
 await admin.call('/admin/connections/'+customCon.id+'/refund','POST',{reason:'Provider unavailable after introduction'});
 await admin.call('/admin/connections/'+customCon.id+'/refund','POST',{reason:'Duplicate attempt'},409);
 assert.equal((await customer.call('/wallet')).balance,130);
 assert.equal((await customer.call('/connections')).find(c=>c.id===customCon.id).provider_email,'');
 await admin.call('/admin/reports/'+report.id+'/resolve','POST',{});
 assert.equal((await customer.call('/reports')).find(r=>r.id===report.id).status,'resolved');
 // Provider onboarding, verification, dispatch, decline and cancel.
 const newProvider=new Client(server.base);
 const reg=await newProvider.call('/auth/register','POST',{name:'Test Provider',email:'new.provider@example.test',password:'TestPassword123!',role:'provider',location:'Kollam'},201);
 assert.ok(!(await guest.call('/providers')).some(p=>p.id===reg.user.id));
 await newProvider.call('/provider/me','PATCH',{headline:'Backend developer',bio:'Experienced API developer with database skills.',skills:'Node.js, APIs',experience:2,rate:'₹5000',portfolio:'',mode:'Online',availability:'Available',categories:['backend']});
 assert.ok((await guest.call('/providers?category=backend')).some(p=>p.id===reg.user.id));
 await admin.call('/admin/providers/'+reg.user.id+'/verify','POST',{verified:true});
 assert.equal((await guest.call('/providers/'+reg.user.id)).verified,1);
 const req2=await customer.call('/requests','POST',{category_id:'backend',title:'Create API service',description:'Build an API for a small product.',budget:10000,location:'',mode:'Online'},201);
 await admin.call('/admin/matches','POST',{request_id:req2.id,provider_id:providerId},409);
 const match2=await admin.call('/admin/matches','POST',{request_id:req2.id,provider_id:reg.user.id},201);
 await newProvider.call('/matches/'+match2.id+'/respond','POST',{status:'declined'});
 await customer.call('/requests/'+req2.id+'/close','POST',{status:'cancelled'});
 assert.equal((await customer.call('/wallet')).balance,130);
 assert.equal((await admin.call('/admin/overview')).stats.coinsEarned,20);
 await customer.call('/auth/logout','POST',{});
 await customer.call('/session').then(s=>assert.equal(s.user,null));
 await server.stop();server=await startServer(dbPath);
 const persisted=new Client(server.base);await persisted.login('test.customer@example.test','TestPassword123!');
 assert.equal((await persisted.call('/wallet')).balance,130);
 assert.equal((await persisted.call('/connections')).length,2);
});
test('non-demo mode starts with no fictional profiles and rejects simulated top-ups',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gigcentral-live-'));
 const server=await startServer(join(dir,'live.sqlite'),'false');
 t.after(async()=>{await server.stop();await rm(dir,{recursive:true,force:true})});
 const c=new Client(server.base), admin=new Client(server.base);
 assert.equal((await c.call('/health')).demoMode,false);
 assert.equal((await c.call('/providers')).length,0);
 await admin.login('launch-admin@example.test','TestAdminPassword123!');
 assert.equal((await admin.call('/admin/overview')).stats.providers,0);
 await c.call('/auth/register','POST',{name:'Live Test',email:'live@example.test',password:'TestPassword123!',role:'customer'},201);
 assert.equal((await c.call('/wallet')).balance,0);
 await c.call('/wallet/topup','POST',{coins:100},403);
});

test('frontend route templates render against real API data',async t=>{
 // This is a DOM-stub smoke test, not a browser layout or interaction test.
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const dir=await mkdtemp(join(tmpdir(),'gigcentral-ui-'));
 const server=await startServer(join(dir,'ui.sqlite'));
 t.after(async()=>{await server.stop();await rm(dir,{recursive:true,force:true})});
 const source=await readFile('frontend/app.js','utf8');
 const accounts={guest:new Client(server.base),customer:new Client(server.base),provider:new Client(server.base),admin:new Client(server.base)};
 for(const role of ['customer','provider','admin'])await accounts[role].login(role+'@gigcentral.test');
 const scenarios={
  guest:[['browse','What do you need?']],
  customer:[['browse','Find the right person'],['requests','Repair a leaking kitchen tap'],['connections','Connections'],['wallet','Transaction history'],['support','Support'],['account','Account settings']],
  provider:[['provider','Recent invitations'],['inbox','Gig invitations'],['provider-profile','Service profile'],['connections','Connections'],['support','Support'],['account','Account settings']],
  admin:[['admin','Admin overview'],['admin-requests','Gig requests'],['admin-providers','Providers'],['admin-connections','Connections &amp; refunds'],['admin-support','Support tickets'],['admin-users','Users'],['account','Account settings']]
 };
 for(const [role,routes] of Object.entries(scenarios)){
  for(const [route,title] of routes){
   const nodes=new Map();
   const document={querySelector(sel){if(!nodes.has(sel))nodes.set(sel,{innerHTML:'',className:'',textContent:''});return nodes.get(sel)},addEventListener(){}};
   const browserFetch=(path,opts={})=>fetch(server.base+path,{...opts,headers:{...opts.headers,...(accounts[role].cookie?{Cookie:accounts[role].cookie}:{})}});
   await runInNewContext(source,{document,window:{addEventListener(){}},location:{hash:'#'+route},fetch:browserFetch,URLSearchParams,console,setTimeout,clearTimeout});
   const html=nodes.get('#main').innerHTML;
   assert.ok(html.includes(title),role+'/'+route+': '+html.slice(0,300));
   assert.ok(!html.includes('Unable to load this page'),role+'/'+route+' failed to render');
  }
 }
});
