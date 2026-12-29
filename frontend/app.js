const $=s=>document.querySelector(s);
const state={user:null,demoMode:false,categories:[],wallet:null,route:'browse',filters:{q:'',category:'',mode:'',location:''},pendingProvider:null};
const icons={home:'⌂',book:'▤',code:'</>',server:'▦',spark:'✧',pen:'✎',camera:'◉',brief:'▣',write:'≡',calendar:'▧',person:'♙',tools:'⚒',grid:'⊞'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const selected=(a,b)=>a===b?' selected':'';
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN');
const date=v=>v?new Date(v.includes('T')?v:v.includes(' ')?v.replace(' ','T')+'Z':v+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Flexible';
const initials=n=>String(n||'?').split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
const avatar=(name,id=0,sz='')=>`<div class="avatar a${Number(id)%5} ${sz}">${esc(initials(name))}</div>`;
const status=s=>`<span class="status ${esc(s)}">${esc(s?.replace('_',' '))}</span>`;
const verified=p=>p.verified?`<span class="tag verified">✓ Verified${state.demoMode?' (demo)':''}</span>`:'';
const coin=n=>`<span class="inline"><span class="coin">G</span><b>${esc(n)} GC</b></span>`;
const btn=(label,action,extra='',className='')=>`<button type="button" class="btn ${className}" data-action="${action}" ${extra}>${esc(label)}</button>`;
const empty=(title,desc,action='')=>`<div class="empty"><span>◇</span><h3>${esc(title)}</h3><p>${esc(desc)}</p>${action}</div>`;
const pageTitle=(title,subtitle,action='')=>`<div class="page-title"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${action}</div>`;
const field=(label,name,type='text',value='',attrs='')=>`<div class="field"><label for="f-${name}">${esc(label)}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
const area=(label,name,value='',attrs='')=>`<div class="field"><label for="f-${name}">${esc(label)}</label><textarea id="f-${name}" name="${name}" ${attrs}>${esc(value)}</textarea></div>`;
const select=(label,name,options,value='',attrs='')=>`<div class="field"><label for="f-${name}">${esc(label)}</label><select id="f-${name}" name="${name}" ${attrs}>${options.map(o=>{const [id,title]=Array.isArray(o)?o:[o,o];return `<option value="${esc(id)}"${selected(String(id),String(value))}>${esc(title)}</option>`}).join('')}</select></div>`;
const categoryOptions=()=>state.categories.map(c=>[c.id,c.name+' · '+c.fee+' GC']);
const catName=id=>state.categories.find(c=>c.id===id)?.name||id;
const modeOptions=['Both','Online','On-site'];
const num=v=>Number(v);
const navigate=route=>{if(location.hash==='#'+route)render();else location.hash=route};
const api=async(path,method='GET',body)=>{
 const response=await fetch('/api'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Request failed.');
 return result;
};
let toastTimer;
function toast(message,error=false){const el=$('#toast');el.textContent=message;el.className='show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4600)}
const routes={
 customer:[['browse','Explore','⌂'],['requests','My requests','▤'],['connections','Connections','⇄'],['wallet','GigCoins wallet','◉'],['support','Support','?'],['account','Account','♙']],
 provider:[['provider','My dashboard','⌂'],['inbox','Gig invitations','▤'],['connections','Connections','⇄'],['provider-profile','Service profile','✎'],['support','Support','?'],['account','Account','♙']],
 admin:[['admin','Overview','⌂'],['admin-requests','Requests','▤'],['admin-providers','Providers','♙'],['admin-connections','Connections','⇄'],['admin-support','Support tickets','?'],['admin-users','Users','▦'],['account','Account','⚙']]
};
const landing=()=>state.user?.role==='admin'?'admin':state.user?.role==='provider'?'provider':'browse';
function shell(){
 const u=state.user,items=u?routes[u.role]:[];
 const links=items.map(([id,label,symbol])=>`<a href="#${id}" class="sidelink ${state.route===id?'active':''}"><span class="side-icon">${symbol}</span>${label}</a>`).join('');
 $('#header').innerHTML=`<div class="nav"><a class="brand" href="#${landing()}" aria-label="GigCentral homepage"><div class="brandmark"><span>G</span></div>Gig<em>Central</em></a><div class="nav-actions">${state.demoMode?'<span class="pill pill-demo">Demo mode</span>':''}${u?`${u.role==='customer'?'<a class="balance" href="#wallet"><span class="coin">G</span>'+esc(state.wallet?.balance??'—')+' GC</a>':''}<span class="nav-link mobile-hide">${esc(u.name)}</span>${btn('Sign out','logout','','secondary small')}`:`<a class="nav-link" href="#browse">Find talent</a>${btn('Log in','login','','secondary')}${btn('Join GigCentral','register')}`}</div></div>${u?`<nav class="mobile-nav" aria-label="Dashboard navigation">${items.map(([id,label])=>`<a href="#${id}" class="${state.route===id?'active':''}">${label}</a>`).join('')}</nav>`:''}`;
 $('#sidebar').innerHTML=u?`<div class="side-user">${avatar(u.name,u.id,'tiny')}<div><strong>${esc(u.name)}</strong><small>${esc(u.role)}</small></div></div><nav class="sidebar-nav" aria-label="Dashboard navigation">${links}</nav><div class="side-bottom"><small>GigCentral • v1.0</small></div>`:'';
 $('#footer').innerHTML=`<span>© ${new Date().getFullYear()} GigCentral</span><span>GigCoins pay for connections, not the gig itself.${state.demoMode?' All demo credits and profiles are fictional.':''}</span>`;
}
function dialog(title,content){
 $('#dialog').innerHTML=`<div class="modal-head"><h2 id="dialog-title">${esc(title)}</h2><button class="close" type="button" data-action="close" aria-label="Close dialog">×</button></div><div class="modal-body">${content}</div>`;
 if(!$('#dialog').open)$('#dialog').showModal();
}
const closeDialog=()=>{if($('#dialog').open)$('#dialog').close()};
function authDialog(register=false){
 dialog(register?'Create your GigCentral account':'Welcome back',`<form class="form" data-form="${register?'register':'login'}">${register?field('Full name','name','text','','required minlength="2" maxlength="80" autocomplete="name"'):''}${field('Email address','email','email','','required autocomplete="email"')}${field('Password','password','password','','required minlength="'+(register?8:1)+'" maxlength="128" autocomplete="'+(register?'new-password':'current-password')+'"')}${register?select('I want to','role',[['customer','Find gig providers'],['provider','Offer my skills']],'customer')+field('City / location','location','text','','maxlength="100"'):''}<div class="form-error" role="alert"></div><button class="btn block" type="submit">${register?'Create account':'Sign in'}</button></form><div class="inline"><small>${register?'Already registered?':'New to GigCentral?'}</small><button type="button" class="text-btn" data-action="${register?'login':'register'}">${register?'Sign in':'Create account'}</button></div>${state.demoMode&&!register?`<hr class="divider"><p><strong>Try a demo account</strong> (no signup required)</p><div class="auth-demo">${['customer','provider','admin'].map(x=>btn(x[0].toUpperCase()+x.slice(1),'demo-login','data-role="'+x+'"','secondary small')).join('')}</div><small>Demo profiles, requests and coins are fictional.</small>`:''}`);
}
function providerCard(p){
 return `<article class="card provider-card"><div class="provider-head">${avatar(p.name,p.id)}<div class="provider-meta"><h3>${esc(p.name)}</h3><small>${esc(p.headline)}</small></div></div><div class="tag-list">${verified(p)}<span class="tag">${esc(p.availability)}</span><span class="tag">${esc(p.mode)}</span></div><div class="request-details"><span>⌖ ${esc(p.location||'Remote')}</span><span>${p.experience} yrs experience</span><span class="rating">${p.review_count?'★ '+esc(p.rating)+' ('+p.review_count+')':'No reviews yet'}</span></div><div class="tag-list">${p.skills.split(',').slice(0,4).map(s=>`<span class="tag">${esc(s.trim())}</span>`).join('')}</div><div class="card-bottom"><b>${esc(p.rate||'Discuss pricing')}</b>${btn('View profile','view-provider','data-id="'+p.id+'"','secondary small')}</div></article>`;
}
async function browse(){
 const f=state.filters, providers=await api('/providers?'+new URLSearchParams(f));
 const filterActive=Object.values(f).some(Boolean);
 return `<div class="page"><section class="hero"><div><h1>Find the right person.<br>For any gig.</h1><p>From your next home repair to your next big idea. Connect with skilled people for local and digital services.</p><form class="hero-search" data-form="hero-search"><input type="search" name="q" aria-label="Search gigs" placeholder="Try plumber, maths tutor, web developer…" value="${esc(f.q)}"><button class="btn light" type="submit">Search →</button></form></div><div class="hero-art" aria-hidden="true"><div class="orbit-center">G</div><div class="orbit-card one"><div class="avatar">⌂</div><div><strong>Home repair</strong><small>Local services</small></div></div><div class="orbit-card two"><div class="avatar a2">&lt;/&gt;</div><div><strong>Development</strong><small>Digital services</small></div></div><div class="orbit-card three"><div class="avatar a1">▤</div><div><strong>Teaching</strong><small>Online & on-site</small></div></div></div></section><section class="page"><div class="section-head"><div><h2>What do you need?</h2><p>Explore service categories or tell us about a custom gig.</p></div>${btn('Request a gig','new-request','','secondary')}</div><div class="category-grid">${state.categories.map(c=>`<button class="category-card" type="button" data-action="filter-category" data-category="${esc(c.id)}"><span class="cat-icon">${esc(icons[c.icon]||'◇')}</span><div><b>${esc(c.name)}</b><small>${esc(c.description)}</small></div></button>`).join('')}</div></section><section class="page" id="results"><div class="section-head"><div><h2>${filterActive?'Search results':'Discover gig providers'}</h2><p>${providers.length} provider${providers.length!==1?'s':''} available in the directory</p></div>${filterActive?btn('Clear filters','clear-filters','','secondary small'):''}</div><form class="filters" data-form="filters"><div class="wide">${field('Skills or name','q','search',f.q,'placeholder="Search skills…"')}</div>${select('Category','category',[['','All categories'],...state.categories.map(c=>[c.id,c.name])],f.category)}${select('Service mode','mode',[['','Any mode'],['Online','Online'],['On-site','On-site']],f.mode)}${field('Location','location','text',f.location,'placeholder="Any city"')}<button class="btn" type="submit">Apply</button></form>${providers.length?'<div class="grid">'+providers.map(providerCard).join('')+'</div>':empty('No matching providers','Try different search terms or submit a custom gig request.',btn('Request a gig','new-request'))}</section><div class="hint">No connection charge until a provider accepts your request and you confirm. Agree on the actual gig price directly with the provider.</div></div>`;
}
async function showProvider(id){
 const p=await api('/providers/'+id);
 const url=p.portfolio&&/^https?:\/\//i.test(p.portfolio)?`<a class="btn secondary" href="${esc(p.portfolio)}" target="_blank" rel="noopener noreferrer">View portfolio ↗</a>`:'';
 dialog('Provider profile',`<div class="detail"><div class="detail-head">${avatar(p.name,p.id,'large')}<div><h2>${esc(p.name)}</h2><p>${esc(p.headline)}</p><div class="tag-list">${verified(p)}<span class="tag">${esc(p.availability)}</span><span class="tag">${esc(p.mode)}</span></div></div></div><div class="request-details"><span>⌖ ${esc(p.location||'Not specified')}</span><span>${p.experience} years experience</span><span class="rating">${p.review_count?'★ '+p.rating+' · '+p.review_count+' review(s)':'No reviews yet'}</span></div><div><h3>About</h3><p>${esc(p.bio)}</p></div><div><h3>Skills</h3><div class="tag-list">${p.skills.split(',').map(s=>`<span class="tag">${esc(s.trim())}</span>`).join('')}</div></div><div><h3>Services & connection fees</h3><div class="list">${p.categories.map(c=>`<div class="match"><span>${esc(c.name)}</span>${coin(c.fee)}</div>`).join('')}</div></div><div class="hint">Service estimate: ${esc(p.rate||'Discuss with provider')}. This is separate from the GigCentral connection fee.</div><div class="actions">${(!state.user||state.user.role==='customer')&&p.availability==='Available'?btn('Request this provider','request-provider','data-id="'+p.id+'"'):''}${url}</div><h3>Customer reviews</h3>${p.reviews.length?p.reviews.map(r=>`<div class="card"><span class="rating">★ ${r.rating}/5</span><p>${esc(r.comment)}</p><small>${esc(r.customer_name)} · ${date(r.created_at)}</small></div>`).join(''):'<p>No completed-work reviews yet.</p>'}</div>`);
}
async function requestDialog(providerId=null){
 if(!state.user){state.pendingProvider=providerId||'custom';authDialog();return}
 if(state.user.role!=='customer'){toast('Use a customer account to request a gig.',true);return}
 let p=providerId?await api('/providers/'+providerId):null;
 const cats=p?p.categories.map(c=>[c.id,c.name+' · '+c.fee+' GC']):categoryOptions();
 const defaultCat=p?cats[0]?.[0]:state.filters.category||'other';
 dialog(p?'Request '+p.name:'Create a gig request',`<form class="form" data-form="request"><input type="hidden" name="provider_id" value="${p?.id||''}">${select('Service category','category_id',cats,defaultCat)}${field('Gig title','title','text','','required minlength="5" maxlength="120" placeholder="e.g. Fix a leaking kitchen tap"')}${area('Describe the work','description','','required minlength="10" maxlength="2000" placeholder="What needs to be done? Include relevant requirements."')}<div class="form-grid">${field('Estimated budget (₹)','budget','number','0','required min="0" max="100000000"')}${select('Service mode','mode',modeOptions,p?.mode||'Both')}${field('Location','location','text',state.user.location||'','maxlength="100"')}${field('Desired deadline','deadline','date')}</div><div class="hint" id="fee-preview">Connection fee: ${state.categories.find(c=>c.id===defaultCat)?.fee||0} GC. Charged only after acceptance and your confirmation.</div><div class="form-error" role="alert"></div><button class="btn block" type="submit">Submit request</button></form>`);
}
function matchCard(m,r,admin=false){
 return `<div class="match"><div class="inline">${avatar(m.name,m.provider_id,'tiny')}<div><b>${esc(m.name)} ${m.verified?'✓':''}</b><small>${esc(m.headline)}</small></div></div><div class="actions">${status(m.status)}${!admin&&r.status==='open'&&m.status==='accepted'?btn('Connect · '+r.fee+' GC','connect','data-id="'+m.id+'" data-fee="'+r.fee+'" data-name="'+esc(m.name)+'"','small'):''}</div></div>`;
}
function requestCard(r,admin=false,providers=[]){
 const candidates=providers.filter(p=>p.headline&&p.availability==='Available'&&(r.category_id==='other'||p.categories.some(c=>c.id===r.category_id))&&(r.mode==='Both'||p.mode==='Both'||p.mode===r.mode)&&!r.matches.some(m=>m.provider_id===p.id)).sort((a,b)=>(b.location.toLowerCase()===r.location.toLowerCase())-(a.location.toLowerCase()===r.location.toLowerCase())||b.verified-a.verified);
 return `<article class="card request-card"><div class="request-head"><div><small>#${r.id} · ${esc(r.category_name)}${admin?' · '+esc(r.customer_name):''}</small><h3>${esc(r.title)}</h3><p>${esc(r.description)}</p></div>${status(r.status)}</div><div class="request-details"><span>${money(r.budget)} budget${r.budget===0?' (flexible)':''}</span><span>${esc(r.mode)}</span><span>⌖ ${esc(r.location||'Any location')}</span><span>Deadline: ${date(r.deadline)}</span><span>${r.fee} GC fee</span></div><div class="match-list"><b>Provider invitations (${r.matches.length})</b>${r.matches.length?r.matches.map(m=>matchCard(m,r,admin)).join(''):'<p>Awaiting GigCentral matching.</p>'}</div>${r.status==='open'?`<div class="actions">${admin?`<form class="admin-dispatch" data-form="dispatch"><input type="hidden" name="request_id" value="${r.id}"><select name="provider_id" aria-label="Choose provider" required><option value="">Suggested providers</option>${candidates.map(p=>`<option value="${p.id}">${esc(p.name)} · ${esc(p.location)} · ${p.experience} yrs</option>`).join('')}</select><button class="btn small" type="submit"${candidates.length?'':' disabled'}>Send invitation</button></form>${btn('No match','close-request','data-id="'+r.id+'" data-status="unmatched"','secondary small')}`:''}${btn('Cancel request','close-request','data-id="'+r.id+'" data-status="cancelled"','danger small')}</div>`:''}</article>`;
}
async function requests(){const list=await api('/requests');return `<div class="page">${pageTitle('My requests','Track your gig requests and accepted matches.',btn('New request','new-request'))}${list.length?'<div class="list">'+list.map(r=>requestCard(r)).join('')+'</div>':empty('No requests yet','Create a gig request and we’ll help you find the right provider.',btn('Request a gig','new-request'))}</div>`;}
async function wallet(){
 const w=await api('/wallet');state.wallet=w;
 return `<div class="page">${pageTitle('GigCoins wallet','Use GigCoins to unlock accepted gig connections.')}<div class="wallet-card"><small>Available balance</small><div class="wallet-number"><span class="coin">G</span>${w.balance.toLocaleString('en-IN')}</div><p>GigCoins are platform credits, not cash or provider payments.</p></div>${w.demoMode?'<div class="hint warning">Demo top-ups are simulated. No bank account, card, UPI or real money is charged.</div>':'<div class="hint warning">Real payment purchases are not enabled. Contact the administrator for launch readiness.</div>'}<h2>Top-up packages</h2><div class="pack-grid">${w.packs.map(p=>`<div class="card pack"><span class="inline"><span class="coin">G</span><strong>${p.coins} GC</strong></span><p>Illustrative price ${money(p.price)}</p><button class="btn secondary" type="button" data-action="topup" data-coins="${p.coins}" ${w.demoMode?'':'disabled'}>${w.demoMode?'Simulate top-up':'Unavailable'}</button></div>`).join('')}</div><h2>Transaction history</h2>${w.entries.length?`<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Description</th><th>Coins</th></tr></thead><tbody>${w.entries.map(e=>`<tr><td>${date(e.created_at)}</td><td>${esc(e.description)}</td><td class="${e.amount>0?'positive':'negative'}">${e.amount>0?'+':''}${e.amount} GC</td></tr>`).join('')}</tbody></table></div>`:empty('No transactions','Your wallet activity will appear here.')}</div>`;
}
function connectionCard(c,admin=false){
 const customer=state.user.role==='customer',name=customer?c.provider_name:c.customer_name, email=customer?c.provider_email:c.customer_email,phone=customer?c.provider_phone:c.customer_phone;
 return `<article class="card request-card"><div class="request-head"><div><small>Connection #${c.id} · ${date(c.created_at)}</small><h3>${esc(c.title)}</h3><p>${admin?esc(c.customer_name)+' ↔ '+esc(c.provider_name):esc(name)}</p></div>${status(c.status)}</div>${c.status!=='refunded'?`<div class="contact-box"><b>Contact details unlocked</b>${admin?`<span>Provider: ${esc(c.provider_email)} · ${esc(c.provider_phone)}</span><span>Customer: ${esc(c.customer_email)} · ${esc(c.customer_phone)}</span>`:`<span>Email: ${esc(email)}</span><span>Contact: ${esc(phone||'Not supplied')}</span>`}</div>`:'<div class="hint">Connection refunded. Contact details are no longer displayed.</div>'}<div class="request-details"><span>Connection fee: ${c.fee} GC</span><span>${esc(catName(c.category_id))}</span></div>${c.rating?`<div><span class="rating">★ ${c.rating}/5</span><p>${esc(c.review)}</p></div>`:''}<div class="actions">${customer&&c.status==='active'?btn('Mark work completed','complete','data-id="'+c.id+'"','small'):''}${customer&&c.status==='completed'&&!c.rating?btn('Leave a review','review','data-id="'+c.id+'"','small'):''}${!admin?btn('Report an issue','report','data-id="'+c.id+'"','secondary small'):c.status!=='refunded'?btn('Refund '+c.fee+' GC','refund','data-id="'+c.id+'"','danger small'):''}</div></article>`;
}
async function connections(){const cs=await api('/connections');return `<div class="page">${pageTitle('Connections','Confirmed introductions and work follow-up.')}${cs.length?'<div class="list">'+cs.map(c=>connectionCard(c)).join('')+'</div>':empty('No confirmed connections','Your confirmed introductions and unlocked contact details will appear here.')}</div>`;}
function inboxCard(m){return `<article class="card request-card"><div class="request-head"><div><small>Invitation #${m.match_id} · ${esc(m.category_name)}</small><h3>${esc(m.title)}</h3><p>${esc(m.description)}</p></div>${status(m.match_status)}</div><div class="request-details"><span>Budget ${money(m.budget)}</span><span>${esc(m.mode)}</span><span>⌖ ${esc(m.location||'Flexible')}</span><span>Deadline: ${date(m.deadline)}</span></div>${m.match_status==='pending'&&m.request_status==='open'?'<div class="actions">'+btn('Accept invitation','respond','data-id="'+m.match_id+'" data-status="accepted"','small')+btn('Decline','respond','data-id="'+m.match_id+'" data-status="declined"','secondary small')+'</div>':'<small>Request status: '+esc(m.request_status)+'</small>'}</article>`;
}
async function providerDashboard(){
 const [p,inbox,cs]=await Promise.all([api('/provider/me'),api('/provider/inbox'),api('/connections')]);
 return `<div class="page">${pageTitle('Hello, '+state.user.name.split(' ')[0], 'Manage your skills, availability and incoming opportunities.',btn('Edit service profile','provider-edit','','secondary'))}${!p.headline?'<div class="hint warning">Complete your profile to appear in the provider directory and receive invitations.</div>':''}<div class="stats-grid">${[['Pending invitations',inbox.filter(x=>x.match_status==='pending'&&x.request_status==='open').length],['Confirmed connections',cs.filter(c=>c.status!=='refunded').length],['Customer reviews',p.review_count]].map(([l,v])=>`<div class="stat"><small>${l}</small><strong>${v}</strong></div>`).join('')}</div><div class="section-head"><h2>Your profile</h2><a class="text-btn" href="#provider-profile">Edit →</a></div>${p.headline?providerCard(p):empty('Create a service profile','List your skills, service categories and availability.',btn('Complete profile','provider-edit'))}<div class="section-head"><h2>Recent invitations</h2><a class="text-btn" href="#inbox">View all →</a></div>${inbox.length?'<div class="list">'+inbox.slice(0,3).map(inboxCard).join('')+'</div>':empty('No invitations yet','You’ll see opportunities here when customers or GigCentral contact you.')}</div>`;
}
async function inbox(){const is=await api('/provider/inbox');return `<div class="page">${pageTitle('Gig invitations','Accept only the requests you can realistically take on.')}${is.length?'<div class="list">'+is.map(inboxCard).join('')+'</div>':empty('No invitations yet','Keep your profile and availability current to receive relevant requests.')}</div>`;}
async function providerProfile(){const p=await api('/provider/me');return `<div class="page">${pageTitle('Service profile','Make it easy for customers to understand your skills.')}<div class="card"><form class="form" data-form="provider-profile">${field('Professional headline','headline','text',p.headline,'required minlength="3" maxlength="100"')}${area('About your services','bio',p.bio,'required minlength="10" maxlength="1500"')}${field('Skills (comma separated)','skills','text',p.skills,'required minlength="2" maxlength="300"')}<div class="field"><span class="field-label">Service categories</span><div class="checks">${state.categories.map(c=>`<label class="check-label"><input type="checkbox" name="categories" value="${esc(c.id)}" ${p.categories.some(x=>x.id===c.id)?'checked':''}>${esc(c.name)}</label>`).join('')}</div></div><div class="form-grid">${field('Years of experience','experience','number',p.experience,'required min="0" max="70"')}${field('Typical service pricing','rate','text',p.rate,'maxlength="100" placeholder="e.g. From ₹500 / visit"')}${select('Service mode','mode',modeOptions,p.mode)}${select('Availability','availability',['Available','Busy','Unavailable'],p.availability)}<div class="span2">${field('Portfolio URL (optional)','portfolio','url',p.portfolio,'maxlength="300"')}</div></div><div class="hint">Edit your location and contact information under Account. Contact details are not visible in the public directory.</div><div class="form-error" role="alert"></div><button class="btn" type="submit">Save profile</button></form></div></div>`;}
function account(){const u=state.user;return `<div class="page">${pageTitle('Account settings','Manage your name, location and contact information.')}<div class="card"><form class="form" data-form="account">${field('Full name','name','text',u.name,'required minlength="2" maxlength="80"')}${field('Email address','email','email',u.email,'disabled')}${field('Phone or preferred contact','phone','text',u.phone,'maxlength="100"')}${field('Location','location','text',u.location,'maxlength="100"')}<div class="hint">Email and contact information are shared only after a confirmed connection (or with authorised administrators).</div><div class="form-error" role="alert"></div><button class="btn" type="submit">Save changes</button></form></div></div>`;}
function reportCard(r,admin=false){return `<article class="card request-card"><div class="request-head"><div><small>Ticket #${r.id} · ${date(r.created_at)}${admin?' · '+esc(r.reporter):''}${r.connection_id?' · Connection #'+r.connection_id:''}</small><h3>${esc(r.subject)}</h3><p>${esc(r.message)}</p></div>${status(r.status)}</div>${admin&&r.status==='open'?btn('Resolve ticket','resolve','data-id="'+r.id+'"','secondary small'):''}</article>`;}
async function support(){const rs=await api('/reports');return `<div class="page">${pageTitle('Support','Report a problem with an introduction or your account.',btn('New support ticket','report'))}${rs.length?'<div class="list">'+rs.map(r=>reportCard(r)).join('')+'</div>':empty('No support tickets','If something goes wrong, submit an issue here.')}</div>`;}
async function admin(route){
 const data=await api('/admin/overview'),s=data.stats;
 if(route==='admin-requests')return `<div class="page">${pageTitle('Gig requests','Find suitable providers and manage open requests.')}<div class="hint">Suggestions match service category and online/on-site mode, then prioritise exact location and verification. Send invitations manually; customers pay only when they confirm.</div>${data.requests.length?'<div class="list">'+data.requests.map(r=>requestCard(r,true,data.providers)).join('')+'</div>':empty('No requests','New customer requests will appear here.')}</div>`;
 if(route==='admin-providers')return `<div class="page">${pageTitle('Providers','Review profiles and manage verification status.')}<div class="hint warning">Verification is a manual administrative marker. Demo badges are fictional; real identity/licence checks must happen before marking a provider verified.</div><div class="grid">${data.providers.map(p=>`<div class="card request-card"><div class="provider-head">${avatar(p.name,p.id)}<div><h3>${esc(p.name)}</h3><p>${esc(p.headline||'Profile incomplete')}</p></div></div><div class="tag-list">${verified(p)}<span class="tag">${esc(p.availability)}</span></div><small>${esc(p.location)} · ${esc(p.skills||'No skills listed')}</small><small>${esc(p.categories.map(c=>c.name).join(', '))}</small><div class="actions">${p.headline?btn('View profile','view-provider','data-id="'+p.id+'"','secondary small'):''}${btn(p.verified?'Remove verification':'Mark verified','verify','data-id="'+p.id+'" data-verified="'+(!p.verified)+'"','small')}</div></div>`).join('')}</div></div>`;
 if(route==='admin-connections')return `<div class="page">${pageTitle('Connections & refunds','Monitor introductions and resolve eligible refunds.')}${data.connections.length?'<div class="list">'+data.connections.map(c=>connectionCard(c,true)).join('')+'</div>':empty('No connections','Confirmed, paid connections will appear here.')}</div>`;
 if(route==='admin-support')return `<div class="page">${pageTitle('Support tickets','Review and resolve reported issues.')}${data.reports.length?'<div class="list">'+data.reports.map(r=>reportCard(r,true)).join('')+'</div>':empty('No support tickets','New customer and provider tickets will appear here.')}</div>`;
 if(route==='admin-users')return `<div class="page">${pageTitle('Users','Registered marketplace accounts.')}<div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Location</th><th>Joined</th></tr></thead><tbody>${data.users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.location)}</td><td>${date(u.created_at)}</td></tr>`).join('')}</tbody></table></div></div>`;
 return `<div class="page">${pageTitle('Admin overview','Manage marketplace activity, matching and trust.',`<a class="btn" href="#admin-requests">Manage requests →</a>`)}<div class="stats-grid">${[['Customers',s.customers],['Providers',s.providers],['Open requests',s.open],['Paid connections',s.connections],['Net earned credits',s.coinsEarned+' GC'],['Open reports',s.reports]].map(([l,v])=>`<div class="stat"><small>${l}</small><strong>${v}</strong></div>`).join('')}</div><div class="hint">Net earned credits are connection fees less refunds, expressed in GigCoins. They are not actual INR revenue.</div><div class="section-head"><h2>Latest requests</h2><a class="text-btn" href="#admin-requests">View all →</a></div>${data.requests.length?'<div class="list">'+data.requests.slice(0,4).map(r=>requestCard(r,true,data.providers)).join('')+'</div>':empty('No requests','Start onboarding customers and providers.')}</div>`;
}
let renderId=0;
async function render(){
 const ticket=++renderId;
 const requested=location.hash.slice(1)||landing();
 const allowed=state.user?routes[state.user.role].map(x=>x[0]):['browse'];
 state.route=allowed.includes(requested)?requested:landing();
 shell();$('#main').innerHTML='<div class="loading">Loading…</div>';
 try{
  let html;
  switch(state.route){
   case 'browse': html=await browse();break;
   case 'requests':html=await requests();break;
   case 'wallet':html=await wallet();break;
   case 'connections':html=await connections();break;
   case 'provider':html=await providerDashboard();break;
   case 'inbox':html=await inbox();break;
   case 'provider-profile':html=await providerProfile();break;
   case 'account':html=account();break;
   case 'support':html=await support();break;
   default:html=await admin(state.route);
  }
  if(ticket===renderId){$('#main').innerHTML=html;shell()}
 }catch(e){if(ticket===renderId)$('#main').innerHTML=empty('Unable to load this page',e.message,btn('Try again','refresh'))}
}
async function loadSession(){const s=await api('/session');state.user=s.user;state.demoMode=s.demoMode;state.wallet=state.user?.role==='customer'?await api('/wallet'):null}
async function afterAuth(){
 await loadSession();closeDialog();
 if(state.pendingProvider&&state.user?.role==='customer'){const p=state.pendingProvider;state.pendingProvider=null;navigate('browse');await requestDialog(p==='custom'?null:p)}
 else{state.pendingProvider=null;navigate(landing())}toast('Signed in successfully.');
}
async function refresh(){if(state.user?.role==='customer')state.wallet=await api('/wallet');await render()}
function confirmAction(title,message,form,fields='',label='Confirm'){
 dialog(title,`<p>${esc(message)}</p><form class="form" data-form="${form}">${fields}<div class="form-error" role="alert"></div><button class="btn block" type="submit">${esc(label)}</button></form>`);
}
const hidden=(name,val)=>`<input type="hidden" name="${name}" value="${esc(val)}">`;
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 e.preventDefault();
 let a=b.dataset.action,id=Number(b.dataset.id);b.disabled=true;
 try{
  if(a==='login')authDialog();
  else if(a==='register')authDialog(true);
  else if(a==='close')closeDialog();
  else if(a==='demo-login'){await api('/auth/login','POST',{email:b.dataset.role+'@gigcentral.test',password:'GigCentral123!'});await afterAuth()}
  else if(a==='logout'){await api('/auth/logout','POST',{});state.user=null;state.wallet=null;state.pendingProvider=null;closeDialog();navigate('browse');toast('Signed out.')}
  else if(a==='refresh'){if(!state.categories.length)await init();else await render();}
  else if(a==='new-request')await requestDialog();
  else if(a==='view-provider')await showProvider(id);
  else if(a==='request-provider')await requestDialog(id);
  else if(a==='filter-category'){state.filters={q:'',category:b.dataset.category,mode:'',location:''};await render();$('#results')?.scrollIntoView({behavior:'smooth'})}
  else if(a==='clear-filters'){state.filters={q:'',category:'',mode:'',location:''};await render()}
  else if(a==='provider-edit')navigate('provider-profile');
  else if(a==='connect')confirmAction('Confirm connection','Use '+b.dataset.fee+' GigCoins to unlock contact details for '+b.dataset.name+'? This pays only for the introduction, not for the actual work.','connect',hidden('id',id),'Confirm & pay '+b.dataset.fee+' GC');
  else if(a==='topup')confirmAction('Simulate top-up','Add '+b.dataset.coins+' demo GigCoins? No real money will be charged.','topup',hidden('coins',b.dataset.coins),'Add demo credits');
  else if(a==='respond'){await api('/matches/'+id+'/respond','POST',{status:b.dataset.status});toast('Invitation '+b.dataset.status+'.');await refresh()}
  else if(a==='close-request')confirmAction('Close request','This closes all pending and accepted invitations. No connection fee is charged.','close-request',hidden('id',id)+hidden('status',b.dataset.status),'Close request');
  else if(a==='complete')confirmAction('Mark work completed','Confirm that the work is complete. You may then leave a customer review.','complete',hidden('id',id),'Mark completed');
  else if(a==='review')dialog('Leave a review',`<form class="form" data-form="review">${hidden('id',id)}${select('Rating','rating',[[5,'5 — Excellent'],[4,'4 — Good'],[3,'3 — Average'],[2,'2 — Poor'],[1,'1 — Very poor']],5)}${area('Your experience','comment','','required minlength="2" maxlength="1000"')}<div class="form-error" role="alert"></div><button class="btn" type="submit">Submit review</button></form>`);
  else if(a==='report')dialog('Report an issue',`<form class="form" data-form="report">${hidden('connection_id',id||'')}${field('Subject','subject','text','','required minlength="3" maxlength="120"')}${area('Describe the issue','message','','required minlength="10" maxlength="1500"')}<div class="form-error" role="alert"></div><button class="btn" type="submit">Submit ticket</button></form>`);
  else if(a==='refund')dialog('Refund connection fee',`<form class="form" data-form="refund">${hidden('id',id)}<p>This restores the original GigCoins to the customer. The previously shared contact details cannot be recalled.</p>${field('Reason for refund','reason','text','','required minlength="3" maxlength="200"')}<div class="form-error" role="alert"></div><button class="btn" type="submit">Refund credits</button></form>`);
  else if(a==='resolve'){await api('/admin/reports/'+id+'/resolve','POST',{});toast('Ticket resolved.');await refresh()}
  else if(a==='verify'){await api('/admin/providers/'+id+'/verify','POST',{verified:b.dataset.verified==='true'});toast('Verification updated.');await refresh()}
 }catch(err){toast(err.message,true)}finally{b.disabled=false}
});
document.addEventListener('change',e=>{if(e.target.name==='category_id'&&$('#fee-preview')){const c=state.categories.find(c=>c.id===e.target.value);$('#fee-preview').textContent='Connection fee: '+(c?.fee||0)+' GC. Charged only after acceptance and your confirmation.'}});
document.addEventListener('submit',async e=>{
 const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();
 const data=new FormData(form),b=Object.fromEntries(data),action=form.dataset.form,submit=form.querySelector('[type=submit]'),errEl=form.querySelector('.form-error');
 if(submit)submit.disabled=true;if(errEl)errEl.textContent='';
 try{
  if(action==='hero-search'||action==='filters'){state.filters={q:b.q||'',category:b.category||'',mode:b.mode||'',location:b.location||''};await render();$('#results')?.scrollIntoView({behavior:'smooth'});return}
  if(action==='register'||action==='login'){await api('/auth/'+action,'POST',b);await afterAuth();return}
  if(action==='request'){b.budget=num(b.budget);b.provider_id=b.provider_id?num(b.provider_id):null;await api('/requests','POST',b);closeDialog();navigate('requests');toast('Request submitted.');return}
  if(action==='provider-profile'){b.experience=num(b.experience);b.categories=data.getAll('categories');await api('/provider/me','PATCH',b);toast('Service profile saved.');await refresh();return}
  if(action==='account'){const result=await api('/account','PATCH',b);state.user=result.user;toast('Account updated.');await refresh();return}
  if(action==='dispatch'){await api('/admin/matches','POST',{request_id:num(b.request_id),provider_id:num(b.provider_id)});toast('Provider invitation sent.');await refresh();return}
  if(action==='connect'){await api('/matches/'+b.id+'/connect','POST',{});closeDialog();state.wallet=await api('/wallet');navigate('connections');toast('Connected! Contact details unlocked.');return}
  if(action==='topup'){await api('/wallet/topup','POST',{coins:num(b.coins)});toast('Demo credits added.')}
  if(action==='close-request'){await api('/requests/'+b.id+'/close','POST',{status:b.status});toast('Request closed.')}
  if(action==='complete'){await api('/connections/'+b.id+'/complete','POST',{});toast('Marked completed.')}
  if(action==='review'){await api('/connections/'+b.id+'/review','POST',{rating:num(b.rating),comment:b.comment});toast('Review submitted.')}
  if(action==='report'){await api('/reports','POST',{connection_id:b.connection_id?num(b.connection_id):null,subject:b.subject,message:b.message});toast('Support ticket submitted.')}
  if(action==='refund'){await api('/admin/connections/'+b.id+'/refund','POST',{reason:b.reason});toast('Connection refunded.')}
  closeDialog();await refresh();
 }catch(err){if(errEl)errEl.textContent=err.message;else toast(err.message,true)}finally{if(submit)submit.disabled=false}
});
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render()});
async function init(){
 try{[state.categories]=await Promise.all([api('/categories'),loadSession()]);if(!location.hash)location.hash=landing();else await render()}
 catch(e){$('#main').innerHTML=empty('Unable to start GigCentral',e.message,btn('Try again','refresh'))}
}
init();
