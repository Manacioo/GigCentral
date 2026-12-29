import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { all, get, run, tx, balance, hashPassword, verifyPassword, demoMode } from './db.js';

const host=process.env.HOST || '127.0.0.1', port=Number(process.env.PORT || 3000);
const cookieName='gc_session', secure=process.env.SECURE_COOKIES==='true';
const packs=[{coins:100,price:99},{coins:220,price:199},{coins:575,price:499},{coins:1200,price:999}];
const errors=(status,message)=>Object.assign(new Error(message),{status});
const assert=(condition,status,message)=>{if(!condition)throw errors(status,message)};
const digest=s=>createHash('sha256').update(s).digest('hex');
const publicUser = ({id,name,email,role,phone,location})=>({id,name,email,role,phone,location});
const sessionToken=req=>req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1);
const auth=req=>{
 const token=sessionToken(req);
 if(!token || !/^[a-f0-9]{64}$/.test(token))return null;
 return get('SELECT u.* FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',digest(token),Date.now()) || null;
};
const requireRole=(user,...roles)=>{assert(user,401,'Please sign in.');assert(!roles.length||roles.includes(user.role),403,'You do not have permission for this action.');return user};
const clean=(v,min,max,label)=>{assert(typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max,400,label+' must contain '+min+'–'+max+' characters.');return v.trim()};
const optional=(v,max,label)=>clean(v??'',0,max,label);
const int=(v,min,max,label)=>{assert(Number.isSafeInteger(v)&&v>=min&&v<=max,400,'Invalid '+label+'.');return v};
const choice=(v,values,label)=>{assert(values.includes(v),400,'Invalid '+label+'.');return v};
const emailOf=v=>{const e=clean(v,5,160,'Email').toLowerCase();assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),400,'Enter a valid email.');return e};
const categoryOf=id=>{const c=get('SELECT * FROM categories WHERE id=?',String(id||''));assert(c,400,'Choose a valid service category.');return c};
const cookie=(token,maxAge)=>cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');
function newSession(user,res,req){
 const token=randomBytes(32).toString('hex'), old=sessionToken(req);
 tx(()=>{if(old)run('DELETE FROM sessions WHERE token_hash=?',digest(old));run('DELETE FROM sessions WHERE expires_at<=?',Date.now());run('INSERT INTO sessions VALUES (?,?,?)',digest(token),user.id,Date.now()+7*86400000)});
 res.setHeader('Set-Cookie',cookie(token,7*86400));
}
const loginAttempts=new Map();
function throttle(req){
 const key=req.socket.remoteAddress||'local', now=Date.now();
 let a=loginAttempts.get(key);if(!a||a.until<now){a={count:0,until:now+60000};loginAttempts.set(key,a)}
 assert(++a.count<=30,429,'Too many attempts. Please try again in a minute.');
}
async function jsonBody(req){
 assert(req.headers['content-type']?.startsWith('application/json'),415,'Use JSON.');
 let data='', bytes=0;
 for await(const chunk of req){bytes+=chunk.length;assert(bytes<=65536,413,'Request body too large.');data+=chunk}
 try{const parsed=JSON.parse(data||'{}');assert(parsed&&typeof parsed==='object'&&!Array.isArray(parsed),400,'Invalid JSON object.');return parsed}catch(e){throw errors(400,'Invalid JSON.')}
}
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
const profileSQL=`SELECT u.id,u.name,u.location,p.headline,p.bio,p.skills,p.experience,p.rate,p.portfolio,p.mode,p.availability,p.verified,
 COALESCE((SELECT ROUND(AVG(r.rating),1) FROM reviews r WHERE r.provider_id=u.id),0) AS rating,
 (SELECT COUNT(*) FROM reviews r WHERE r.provider_id=u.id) AS review_count
 FROM users u JOIN profiles p ON p.user_id=u.id`;
const withCategories=p=>({...p,categories:all('SELECT c.id,c.name,c.fee FROM categories c JOIN provider_categories pc ON c.id=pc.category_id WHERE pc.user_id=?',p.id)});
function providers(params){
 const q=(params.get('q')||'').slice(0,120).toLowerCase().trim(), cat=params.get('category')||'', mode=params.get('mode')||'', loc=(params.get('location')||'').slice(0,120).toLowerCase();
 return all(profileSQL+" WHERE p.headline<>'' ORDER BY p.verified DESC,p.availability='Available' DESC,rating DESC,u.id")
 .map(withCategories).filter(p=>(!cat||p.categories.some(c=>c.id===cat))&&(!mode||mode==='Both'||p.mode===mode||p.mode==='Both')&&(!loc||p.location.toLowerCase().includes(loc))&&(!q||[p.name,p.headline,p.skills,p.bio,p.location,...p.categories.map(c=>c.name)].join(' ').toLowerCase().includes(q)));
}
function requestRows(where='',...args){
 return all(`SELECT r.*,c.name AS category_name,u.name AS customer_name FROM requests r JOIN categories c ON c.id=r.category_id JOIN users u ON u.id=r.customer_id ${where} ORDER BY r.id DESC`,...args);
}
function matchRows(rid){
 return all(`SELECT m.id,m.request_id,m.provider_id,m.status,m.created_at,u.name,p.headline,p.verified,p.availability,
 COALESCE((SELECT ROUND(AVG(rating),1) FROM reviews WHERE provider_id=u.id),0) rating
 FROM matches m JOIN users u ON u.id=m.provider_id JOIN profiles p ON p.user_id=u.id WHERE m.request_id=? ORDER BY m.id`,rid);
}
const withMatches=r=>({...r,matches:matchRows(r.id)});
function connectionRows(user){
 const filter=user.role==='admin'?'':user.role==='customer'?'WHERE c.customer_id=?':'WHERE c.provider_id=?';
 return all(`SELECT c.*,r.title,r.category_id,u.name AS provider_name,cu.name AS customer_name,
 CASE WHEN c.status<>'refunded' THEN u.email ELSE '' END AS provider_email,
 CASE WHEN c.status<>'refunded' THEN u.phone ELSE '' END AS provider_phone,
 CASE WHEN c.status<>'refunded' THEN cu.email ELSE '' END AS customer_email,
 CASE WHEN c.status<>'refunded' THEN cu.phone ELSE '' END AS customer_phone,
 rv.rating,rv.comment AS review FROM connections c JOIN requests r ON r.id=c.request_id
 JOIN users u ON u.id=c.provider_id JOIN users cu ON cu.id=c.customer_id LEFT JOIN reviews rv ON rv.connection_id=c.id
 ${filter} ORDER BY c.id DESC`,...(filter?[user.id]:[]));
}
function getConnection(id,user){
 const c=get('SELECT * FROM connections WHERE id=?',id);assert(c,404,'Connection not found.');
 assert(user.role==='admin'||[c.customer_id,c.provider_id].includes(user.id),403,'Not your connection.');return c;
}
function createMatch(r,providerId){
 assert(r.status==='open',409,'This request is no longer open.');
 const p=get('SELECT * FROM profiles WHERE user_id=?',providerId);assert(p&&p.headline,404,'Provider not found.');
 assert(p.availability==='Available',409,'Provider is not currently available.');
 assert(r.mode==='Both'||p.mode==='Both'||r.mode===p.mode,409,'Provider does not support the requested service mode.');
 assert(r.category_id==='other'||get('SELECT 1 FROM provider_categories WHERE user_id=? AND category_id=?',providerId,r.category_id),400,'Provider does not offer this category.');
 assert(!get('SELECT id FROM matches WHERE request_id=? AND provider_id=?',r.id,providerId),409,'This provider has already been contacted.');
 return Number(run('INSERT INTO matches(request_id,provider_id) VALUES(?,?)',r.id,providerId).lastInsertRowid);
}
function reportRows(user){
 return all(`SELECT rp.*,u.name AS reporter FROM reports rp JOIN users u ON u.id=rp.user_id ${user.role==='admin'?'':'WHERE rp.user_id=?'} ORDER BY rp.id DESC`,...(user.role==='admin'?[]:[user.id]));
}
const stats=()=>({
 customers:get("SELECT COUNT(*) n FROM users WHERE role='customer'").n,
 providers:get("SELECT COUNT(*) n FROM users WHERE role='provider'").n,
 open:get("SELECT COUNT(*) n FROM requests WHERE status='open'").n,
 connections:get("SELECT COUNT(*) n FROM connections WHERE status<>'refunded'").n,
 coinsEarned:get("SELECT COALESCE(SUM(fee),0) n FROM connections WHERE status<>'refunded'").n,
 reports:get("SELECT COUNT(*) n FROM reports WHERE status='open'").n
});
async function api(req,res,url){
 const path=url.pathname, method=req.method, u=auth(req);
 if(method==='GET'){
  if(path==='/api/health')return send(res,200,{status:'ok',demoMode});
  if(path==='/api/session')return send(res,200,{user:u?publicUser(u):null,demoMode});
  if(path==='/api/categories')return send(res,200,all('SELECT * FROM categories ORDER BY rowid'));
  if(path==='/api/providers')return send(res,200,providers(url.searchParams));
  if(path.match(/^\/api\/providers\/\d+$/)){
   const p=get(profileSQL+' WHERE u.id=?',Number(path.split('/').at(-1)));assert(p&&p.headline,404,'Provider not found.');
   return send(res,200,{...withCategories(p),reviews:all('SELECT r.rating,r.comment,r.created_at,u.name AS customer_name FROM reviews r JOIN users u ON u.id=r.customer_id WHERE r.provider_id=? ORDER BY r.id DESC',p.id)});
  }
  if(path==='/api/requests'){
   requireRole(u,'customer','admin');return send(res,200,requestRows(u.role==='admin'?'':'WHERE r.customer_id=?',...(u.role==='admin'?[]:[u.id])).map(withMatches));
  }
  if(path==='/api/provider/inbox'){
   requireRole(u,'provider');return send(res,200,all(`SELECT m.id AS match_id,m.status AS match_status,r.id AS request_id,r.title,r.description,r.budget,r.location,r.mode,r.deadline,r.status AS request_status,c.name AS category_name,r.created_at
   FROM matches m JOIN requests r ON r.id=m.request_id JOIN categories c ON c.id=r.category_id WHERE m.provider_id=? ORDER BY m.id DESC`,u.id));
  }
  if(path==='/api/provider/me'){
   requireRole(u,'provider');return send(res,200,withCategories(get(profileSQL+' WHERE u.id=?',u.id)));
  }
  if(path==='/api/connections'){requireRole(u);return send(res,200,connectionRows(u))}
  if(path==='/api/wallet'){
   requireRole(u,'customer');return send(res,200,{balance:balance(u.id),entries:all('SELECT * FROM wallet_entries WHERE user_id=? ORDER BY id DESC',u.id),packs,demoMode});
  }
  if(path==='/api/reports'){requireRole(u);return send(res,200,reportRows(u))}
  if(path==='/api/admin/overview'){
   requireRole(u,'admin');return send(res,200,{stats:stats(),requests:requestRows().map(withMatches),providers:all(profileSQL).map(withCategories),connections:connectionRows(u),reports:reportRows(u),users:all('SELECT id,name,email,role,location,created_at FROM users ORDER BY id DESC')});
  }
  throw errors(404,'Endpoint not found.');
 }
 assert(['POST','PATCH'].includes(method),405,'Method not allowed.');
 const origin=req.headers.origin;
 assert(!origin||origin===(secure?'https':'http')+'://'+req.headers.host,403,'Cross-origin request blocked.');
 const b=await jsonBody(req);
 if(path==='/api/auth/register'&&method==='POST'){
  throttle(req);
  const name=clean(b.name,2,80,'Name'), email=emailOf(b.email), password=clean(b.password,8,128,'Password'), role=choice(b.role,['customer','provider'],'account role');
  assert(!get('SELECT id FROM users WHERE email=?',email),409,'This email is already registered.');
  const id=tx(()=>{
   const id=Number(run('INSERT INTO users(name,email,password_hash,role,location) VALUES(?,?,?,?,?)',name,email,hashPassword(password),role,optional(b.location,100,'Location')).lastInsertRowid);
   if(role==='provider')run('INSERT INTO profiles(user_id) VALUES(?)',id);
   if(role==='customer'&&demoMode)run("INSERT INTO wallet_entries(user_id,amount,kind,description) VALUES(?,50,'welcome','Welcome demo coins')",id);
   return id;
  });
  const user=get('SELECT * FROM users WHERE id=?',id);newSession(user,res,req);return send(res,201,{user:publicUser(user)});
 }
 if(path==='/api/auth/login'&&method==='POST'){
  throttle(req);const email=emailOf(b.email),password=clean(b.password,1,128,'Password'),user=get('SELECT * FROM users WHERE email=?',email);
  assert(user&&verifyPassword(password,user.password_hash),401,'Incorrect email or password.');
  newSession(user,res,req);return send(res,200,{user:publicUser(user)});
 }
 if(path==='/api/auth/logout'&&method==='POST'){
  const token=sessionToken(req);if(token)run('DELETE FROM sessions WHERE token_hash=?',digest(token));res.setHeader('Set-Cookie',cookie('',0));return send(res,200,{ok:true});
 }
 if(path==='/api/account'&&method==='PATCH'){
  requireRole(u);run('UPDATE users SET name=?,phone=?,location=? WHERE id=?',clean(b.name,2,80,'Name'),optional(b.phone,100,'Contact'),optional(b.location,100,'Location'),u.id);return send(res,200,{user:publicUser(get('SELECT * FROM users WHERE id=?',u.id))});
 }
 if(path==='/api/provider/me'&&method==='PATCH'){
  requireRole(u,'provider');
  const cats=b.categories;assert(Array.isArray(cats)&&cats.length>=1&&cats.length<=13,400,'Select at least one category.');
  const unique=[...new Set(cats)];unique.forEach(categoryOf);
  const portfolio=optional(b.portfolio,300,'Portfolio URL');assert(!portfolio||/^https?:\/\/[^\s]+$/i.test(portfolio),400,'Portfolio must be an http(s) URL.');
  tx(()=>{
   run('UPDATE profiles SET headline=?,bio=?,skills=?,experience=?,rate=?,portfolio=?,mode=?,availability=? WHERE user_id=?',clean(b.headline,3,100,'Headline'),clean(b.bio,10,1500,'Bio'),clean(b.skills,2,300,'Skills'),int(b.experience,0,70,'experience'),optional(b.rate,100,'Rate'),portfolio,choice(b.mode,['Online','On-site','Both'],'mode'),choice(b.availability,['Available','Busy','Unavailable'],'availability'),u.id);
   run('DELETE FROM provider_categories WHERE user_id=?',u.id);for(const c of unique)run('INSERT INTO provider_categories VALUES(?,?)',u.id,c);
  });return send(res,200,{ok:true});
 }
 if(path==='/api/requests'&&method==='POST'){
  requireRole(u,'customer');const c=categoryOf(b.category_id),preferred=b.provider_id==null?null:int(b.provider_id,1,2147483647,'provider');
  const deadline=optional(b.deadline,10,'Deadline');assert(!deadline||/^\d{4}-\d{2}-\d{2}$/.test(deadline)&&Number.isFinite(Date.parse(deadline)),400,'Invalid deadline.');
  const id=tx(()=>{
   const id=Number(run('INSERT INTO requests(customer_id,category_id,title,description,budget,location,mode,deadline,fee,preferred_provider_id) VALUES(?,?,?,?,?,?,?,?,?,?)',u.id,c.id,clean(b.title,5,120,'Title'),clean(b.description,10,2000,'Description'),int(b.budget,0,100000000,'budget'),optional(b.location,100,'Location'),choice(b.mode,['Online','On-site','Both'],'mode'),deadline,c.fee,preferred).lastInsertRowid);
   if(preferred)createMatch(get('SELECT * FROM requests WHERE id=?',id),preferred);return id;
  });return send(res,201,{id});
 }
 if(path==='/api/admin/matches'&&method==='POST'){
  requireRole(u,'admin');const r=get('SELECT * FROM requests WHERE id=?',int(b.request_id,1,2147483647,'request'));assert(r,404,'Request not found.');
  const id=tx(()=>createMatch(r,int(b.provider_id,1,2147483647,'provider')));return send(res,201,{id});
 }
 let m;
 if((m=path.match(/^\/api\/matches\/(\d+)\/respond$/))&&method==='POST'){
  requireRole(u,'provider');const item=get('SELECT m.*,r.status AS request_status FROM matches m JOIN requests r ON r.id=m.request_id WHERE m.id=?',Number(m[1]));
  assert(item,404,'Match not found.');assert(item.provider_id===u.id,403,'Not your match.');assert(item.status==='pending'&&item.request_status==='open',409,'This invitation is closed.');
  const status=choice(b.status,['accepted','declined'],'response');run('UPDATE matches SET status=? WHERE id=?',status,item.id);return send(res,200,{ok:true});
 }
 if((m=path.match(/^\/api\/matches\/(\d+)\/connect$/))&&method==='POST'){
  requireRole(u,'customer');const id=tx(()=>{
   const item=get('SELECT m.*,r.customer_id,r.fee,r.status AS request_status FROM matches m JOIN requests r ON r.id=m.request_id WHERE m.id=?',Number(m[1]));
   assert(item,404,'Match not found.');assert(item.customer_id===u.id,403,'Not your request.');assert(item.status==='accepted'&&item.request_status==='open',409,'This match is not available for connection.');
   assert(balance(u.id)>=item.fee,402,'Not enough GigCoins. Top up your wallet first.');
   const cid=Number(run('INSERT INTO connections(request_id,match_id,customer_id,provider_id,fee) VALUES(?,?,?,?,?)',item.request_id,item.id,u.id,item.provider_id,item.fee).lastInsertRowid);
   run("INSERT INTO wallet_entries(user_id,amount,kind,description,connection_id) VALUES(?,?,'connection_fee','Successful gig connection',?)",u.id,-item.fee,cid);
   run("UPDATE requests SET status='connected' WHERE id=?",item.request_id);run("UPDATE matches SET status='closed' WHERE request_id=? AND id<>?",item.request_id,item.id);return cid;
  });return send(res,201,{id,balance:balance(u.id)});
 }
 if((m=path.match(/^\/api\/requests\/(\d+)\/close$/))&&method==='POST'){
  requireRole(u,'customer','admin');const r=get('SELECT * FROM requests WHERE id=?',Number(m[1]));
  assert(r,404,'Request not found.');assert(u.role==='admin'||r.customer_id===u.id,403,'Not your request.');assert(r.status==='open',409,'Only open requests can be closed.');
  const status=u.role==='admin'?choice(b.status,['cancelled','unmatched'],'status'):'cancelled';
  tx(()=>{run('UPDATE requests SET status=? WHERE id=?',status,r.id);run("UPDATE matches SET status='closed' WHERE request_id=?",r.id)});return send(res,200,{ok:true});
 }
 if(path==='/api/wallet/topup'&&method==='POST'){
  requireRole(u,'customer');assert(demoMode,403,'Live payments are not configured.');const pack=packs.find(p=>p.coins===b.coins);assert(pack,400,'Choose a valid demo package.');
  assert(balance(u.id)+pack.coins<=1000000,400,'Demo wallet limit reached.');
  run("INSERT INTO wallet_entries(user_id,amount,kind,description) VALUES(?,?,'demo_topup',?)",u.id,pack.coins,'Demo top-up (no money charged)');return send(res,201,{balance:balance(u.id)});
 }
 if((m=path.match(/^\/api\/connections\/(\d+)\/complete$/))&&method==='POST'){
  requireRole(u,'customer');const c=getConnection(Number(m[1]),u);
  assert(c.status==='active',409,'Connection cannot be completed.');tx(()=>{run("UPDATE connections SET status='completed' WHERE id=?",c.id);run("UPDATE requests SET status='completed' WHERE id=?",c.request_id)});return send(res,200,{ok:true});
 }
 if((m=path.match(/^\/api\/connections\/(\d+)\/review$/))&&method==='POST'){
  requireRole(u,'customer');const c=getConnection(Number(m[1]),u);assert(c.status==='completed',409,'Mark the work completed before reviewing.');
  assert(!get('SELECT id FROM reviews WHERE connection_id=?',c.id),409,'You already reviewed this gig.');
  run('INSERT INTO reviews(connection_id,customer_id,provider_id,rating,comment) VALUES(?,?,?,?,?)',c.id,u.id,c.provider_id,int(b.rating,1,5,'rating'),clean(b.comment,2,1000,'Review'));return send(res,201,{ok:true});
 }
 if((m=path.match(/^\/api\/admin\/connections\/(\d+)\/refund$/))&&method==='POST'){
  requireRole(u,'admin');tx(()=>{
   const c=getConnection(Number(m[1]),u);assert(c.status!=='refunded',409,'Already refunded.');
   run("INSERT INTO wallet_entries(user_id,amount,kind,description,connection_id) VALUES(?,?,'refund',?,?)",c.customer_id,c.fee,'Connection refund: '+clean(b.reason,3,200,'Reason'),c.id);
   run("UPDATE connections SET status='refunded' WHERE id=?",c.id);run("UPDATE requests SET status='refunded' WHERE id=?",c.request_id);
  });return send(res,200,{ok:true});
 }
 if(path==='/api/reports'&&method==='POST'){
  requireRole(u,'customer','provider');const cid=b.connection_id==null?null:getConnection(int(b.connection_id,1,2147483647,'connection'),u).id;
  const id=Number(run('INSERT INTO reports(user_id,connection_id,subject,message) VALUES(?,?,?,?)',u.id,cid,clean(b.subject,3,120,'Subject'),clean(b.message,10,1500,'Message')).lastInsertRowid);return send(res,201,{id});
 }
 if((m=path.match(/^\/api\/admin\/reports\/(\d+)\/resolve$/))&&method==='POST'){
  requireRole(u,'admin');assert(run("UPDATE reports SET status='resolved' WHERE id=?",Number(m[1])).changes,404,'Report not found.');return send(res,200,{ok:true});
 }
 if((m=path.match(/^\/api\/admin\/providers\/(\d+)\/verify$/))&&method==='POST'){
  requireRole(u,'admin');assert(typeof b.verified==='boolean',400,'Invalid verification status.');assert(run('UPDATE profiles SET verified=? WHERE user_id=?',Number(b.verified),Number(m[1])).changes,404,'Provider not found.');return send(res,200,{ok:true});
 }
 throw errors(404,'Endpoint not found.');
}
const frontend=fileURLToPath(new URL('../frontend/',import.meta.url));
const staticFiles={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/styles.css':'styles.css'};
const contentTypes={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/'))return await api(req,res,url);
  const file=staticFiles[url.pathname];
  if(!file||!['GET','HEAD'].includes(req.method))return send(res,404,{error:'Not found.'});
  const bytes=await readFile(frontend+file);res.writeHead(200,{'Content-Type':contentTypes[file.split('.').at(-1)],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
 }catch(e){if(!e.status)console.error(e);if(!res.headersSent)send(res,e.status||500,{error:e.status?e.message:'Something went wrong. Please try again.'});else res.end()}
});
server.listen(port,host,()=>console.log('GigCentral is running at http://'+host+':'+server.address().port+' ('+(demoMode?'DEMO MODE':'live payments disabled')+')'));
