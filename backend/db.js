import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const demoMode = process.env.DEMO_MODE !== 'false';
export const DB_PATH = resolve(process.env.DB_PATH || './data/gigcentral.sqlite');
mkdirSync(dirname(DB_PATH), {recursive: true});
export const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('customer','provider','admin')),
 phone TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, fee INTEGER NOT NULL CHECK(fee>0), icon TEXT NOT NULL, description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 headline TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '',
 experience INTEGER NOT NULL DEFAULT 0 CHECK(experience>=0), rate TEXT NOT NULL DEFAULT '',
 portfolio TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'Both' CHECK(mode IN ('Online','On-site','Both')),
 availability TEXT NOT NULL DEFAULT 'Available' CHECK(availability IN ('Available','Busy','Unavailable')),
 verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1))
);
CREATE TABLE IF NOT EXISTS provider_categories (
 user_id INTEGER NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
 category_id TEXT NOT NULL REFERENCES categories(id), PRIMARY KEY(user_id,category_id)
);
CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
 category_id TEXT NOT NULL REFERENCES categories(id), title TEXT NOT NULL, description TEXT NOT NULL,
 budget INTEGER NOT NULL CHECK(budget>=0), location TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL CHECK(mode IN ('Online','On-site','Both')),
 deadline TEXT NOT NULL DEFAULT '', fee INTEGER NOT NULL CHECK(fee>0),
 preferred_provider_id INTEGER REFERENCES profiles(user_id), status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','connected','completed','cancelled','unmatched','refunded')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS matches (
 id INTEGER PRIMARY KEY, request_id INTEGER NOT NULL REFERENCES requests(id), provider_id INTEGER NOT NULL REFERENCES profiles(user_id),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','closed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(request_id,provider_id)
);
CREATE TABLE IF NOT EXISTS connections (
 id INTEGER PRIMARY KEY, request_id INTEGER NOT NULL UNIQUE REFERENCES requests(id), match_id INTEGER NOT NULL UNIQUE REFERENCES matches(id),
 customer_id INTEGER NOT NULL REFERENCES users(id), provider_id INTEGER NOT NULL REFERENCES profiles(user_id),
 fee INTEGER NOT NULL CHECK(fee>0), status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','refunded')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wallet_entries (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), amount INTEGER NOT NULL CHECK(amount!=0),
 kind TEXT NOT NULL CHECK(kind IN ('welcome','demo_topup','connection_fee','refund')),
 description TEXT NOT NULL, connection_id INTEGER REFERENCES connections(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(connection_id,kind)
);
CREATE TABLE IF NOT EXISTS reviews (
 id INTEGER PRIMARY KEY, connection_id INTEGER NOT NULL UNIQUE REFERENCES connections(id), customer_id INTEGER NOT NULL REFERENCES users(id),
 provider_id INTEGER NOT NULL REFERENCES profiles(user_id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reports (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), connection_id INTEGER REFERENCES connections(id),
 subject TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS requests_customer_idx ON requests(customer_id);
CREATE INDEX IF NOT EXISTS matches_provider_idx ON matches(provider_id);
CREATE INDEX IF NOT EXISTS wallet_user_idx ON wallet_entries(user_id);
CREATE INDEX IF NOT EXISTS reviews_provider_idx ON reviews(provider_id);
`);
export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const get = (sql, ...params) => db.prepare(sql).get(...params);
export const run = (sql, ...params) => db.prepare(sql).run(...params);
export function tx(fn) {
 db.exec('BEGIN IMMEDIATE');
 try { const value=fn(); db.exec('COMMIT'); return value; } catch(e) { db.exec('ROLLBACK'); throw e; }
}
export function hashPassword(password) {
 const salt=randomBytes(16).toString('hex');
 return salt+':'+scryptSync(password,salt,64).toString('hex');
}
export function verifyPassword(password, hash) {
 if(!hash) return false;
 const [salt, digest]=hash.split(':');
 return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(digest,'hex'));
}
export const balance = id => Number(get('SELECT COALESCE(SUM(amount),0) AS n FROM wallet_entries WHERE user_id=?',id).n);
export const categories = [
 ['home','Home services',20,'home','Plumbing, electrical work, carpentry and repairs'],
 ['education','Education',30,'book','Tutors, language lessons and skill coaching'],
 ['web','Web development',75,'code','Websites, frontend, ecommerce and full-stack'],
 ['backend','Backend development',100,'server','APIs, databases and cloud integrations'],
 ['ai','AI & data',120,'spark','AI development, analytics and automation'],
 ['design','Design',40,'pen','Brand identity, UI/UX and graphic design'],
 ['creative','Creative services',50,'camera','Photography, videography and editing'],
 ['business','Business & marketing',50,'brief','Consulting, digital marketing and operations'],
 ['writing','Writing & content',35,'write','Copywriting, editing and content creation'],
 ['events','Events',40,'calendar','Event planning, decor and coordination'],
 ['personal','Personal services',30,'person','Fitness, music and personal coaching'],
 ['repairs','Repairs',25,'tools','Appliances, laptops and everyday repairs'],
 ['other','Custom gig',40,'grid','Anything else — describe what you need']
];
const seedProfiles=[
 ['Arjun Menon','Plumber & home repair specialist','home','Kollam','Plumbing, leak detection, fixtures',7,'From ₹400 / visit','On-site','I handle household plumbing, leak repairs, fittings and maintenance. I am available for jobs around Kollam.'],
 ['Meera Nair','Maths & science tutor','education','Kollam','Mathematics, Physics, CBSE',4,'From ₹350 / hour','Both','Patient one-to-one tutoring for secondary school students, with structured lessons and practice.'],
 ['Rohan Das','Full-stack web developer','web','Kochi','React, Node.js, PostgreSQL',5,'From ₹8,000 / project','Online','I build responsive sites, e-commerce storefronts and dashboards with clean, maintainable code.'],
 ['Nisha Thomas','Backend & cloud engineer','backend','Thiruvananthapuram','Python, APIs, PostgreSQL, AWS',6,'From ₹12,000 / project','Online','Backend architecture, REST APIs and database design for startups and small businesses.'],
 ['Aanya Roy','Brand & UI designer','design','Kochi','Figma, UX, Branding',3,'From ₹2,500 / project','Online','I design thoughtful digital products and cohesive visual identities for independent brands.'],
 ['Vivek Pillai','Electrician & appliance repair','home','Kollam','Electrical repairs, Wiring, Appliances',8,'From ₹500 / visit','On-site','Residential maintenance and basic troubleshooting. Contact me for availability.'],
 ['Diya George','Video editor & photographer','creative','Kollam','Premiere, Photography, Reels',4,'From ₹1,500 / project','Both','Creative event coverage, short-form content and video editing for local teams.'],
 ['Kabir Sen','AI & data specialist','ai','Bengaluru','Python, ML, Data analysis',4,'From ₹10,000 / project','Online','Data processing, ML prototypes and workflow automation for small teams.']
];
export function seed(){
 tx(()=>{
  for(const c of categories) run('INSERT OR IGNORE INTO categories VALUES (?,?,?,?,?)', ...c);
  const existingMode=get("SELECT value FROM app_settings WHERE key='mode'");
  const mode=demoMode?'demo':'live';
  if(existingMode&&existingMode.value!==mode)throw new Error('Demo/live mode mismatch. Use a fresh DB_PATH to switch modes.');
  if(!existingMode)run("INSERT INTO app_settings VALUES('mode',?)",mode);
  if (get('SELECT id FROM users LIMIT 1')) return;
  const create=(name,email,role,location,phone='',password='GigCentral123!')=> Number(run('INSERT INTO users(name,email,password_hash,role,location,phone) VALUES(?,?,?,?,?,?)',name,email,hashPassword(password),role,location,phone).lastInsertRowid);
  if (!demoMode) {
   if(!process.env.ADMIN_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.ADMIN_EMAIL) || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length<12 || process.env.ADMIN_PASSWORD.length>128 || process.env.ADMIN_PASSWORD!==process.env.ADMIN_PASSWORD.trim()) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters; no leading/trailing spaces) before initializing a fresh non-demo database.');
   create('Administrator',process.env.ADMIN_EMAIL.toLowerCase(),'admin','','',process.env.ADMIN_PASSWORD);
   return;
  }
  const customer=create('Demo Customer','customer@gigcentral.test','customer','Kollam','Demo contact: customer@gigcentral.test');
  run("INSERT INTO wallet_entries(user_id,amount,kind,description) VALUES(?,200,'welcome','Welcome demo coins')",customer);
  create('GigCentral Admin','admin@gigcentral.test','admin','Kollam');
  seedProfiles.forEach((p,i)=>{
   const [name,headline,category,location,skills,experience,rate,mode,bio]=p;
   const email=i===0?'provider@gigcentral.test': 'provider'+(i+1)+'@gigcentral.test';
   const id=create(name,email,'provider',location,'Demo contact: '+email);
   run('INSERT INTO profiles(user_id,headline,bio,skills,experience,rate,mode,verified) VALUES(?,?,?,?,?,?,?,1)',id,headline,bio,skills,experience,rate,mode);
   run('INSERT INTO provider_categories VALUES (?,?)',id,category);
   if(i===2)run('INSERT INTO provider_categories VALUES (?,?)',id,'backend');
   if(i===5)run('INSERT INTO provider_categories VALUES (?,?)',id,'repairs');
  });
  const rid=Number(run("INSERT INTO requests(customer_id,category_id,title,description,budget,location,mode,fee) VALUES(?,?,?,?,?,?,?,?)",customer,'home','Repair a leaking kitchen tap','The kitchen tap is dripping and needs an inspection.',800,'Kollam','On-site',20).lastInsertRowid);
  run("INSERT INTO matches(request_id,provider_id,status) VALUES(?,?,'accepted')",rid,get("SELECT id FROM users WHERE email='provider@gigcentral.test'").id);
 });
}
seed();
