// ELEX GYM - Node.js + built-in SQLite
// Requires Node.js 22.5+ (node:sqlite). No npm packages required.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const UPLOADS = path.join(ROOT, 'uploads');
const DB_DIR = path.join(ROOT, 'db');
const DB_FILE = path.join(DB_DIR, 'shaheen_fitness.sqlite');
const MAX_BODY = 60 * 1024 * 1024; // accommodates a 35 MB video encoded as base64 JSON
[UPLOADS, DB_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 phone TEXT, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'CUSTOMER',
 gender TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS gym_members (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '',
 gender TEXT DEFAULT '', joining_date TEXT NOT NULL, plan_name TEXT DEFAULT '', fee REAL NOT NULL DEFAULT 0,
 last_payment_date TEXT DEFAULT '', next_payment_date TEXT NOT NULL, amount_due REAL NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'ACTIVE', notes TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS member_payments (
 id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL REFERENCES gym_members(id) ON DELETE CASCADE,
 amount REAL NOT NULL, payment_date TEXT NOT NULL, period_until TEXT DEFAULT '', method TEXT DEFAULT 'CASH', notes TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS gallery_media (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, media_type TEXT NOT NULL, file_path TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'General',
 sku TEXT NOT NULL UNIQUE, description TEXT DEFAULT '', image TEXT DEFAULT '', price REAL NOT NULL DEFAULT 0,
 stock INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS plans (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, duration TEXT NOT NULL,
 price REAL NOT NULL DEFAULT 0, joining_fee REAL NOT NULL DEFAULT 0, description TEXT DEFAULT '',
 benefits TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS offers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT DEFAULT '',
 discount TEXT DEFAULT '', image TEXT DEFAULT '', valid_until TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS enquiries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT DEFAULT '',
 interest TEXT DEFAULT '', message TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'NEW',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id), customer_name TEXT NOT NULL,
 phone TEXT NOT NULL, total REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'NEW',
 payment_status TEXT NOT NULL DEFAULT 'PAY_ON_PICKUP', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id INTEGER NOT NULL REFERENCES products(id), product_name TEXT NOT NULL,
 quantity INTEGER NOT NULL, unit_price REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS shifts (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_time TEXT NOT NULL,
 end_time TEXT NOT NULL, access TEXT NOT NULL DEFAULT 'COMMON', capacity INTEGER NOT NULL DEFAULT 30,
 active INTEGER NOT NULL DEFAULT 1
);
`);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}
function seed() {
  const userCount = db.prepare('SELECT COUNT(*) n FROM users').get().n;
  if (!userCount) {
    db.prepare('INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,?)')
      .run('Gym Owner','owner@shaheenfitness.local','9999999999',hashPassword('ChangeMe123!'),'ADMIN');
    db.prepare('INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,?)')
      .run('Demo Customer','customer@shaheenfitness.local','9876543210',hashPassword('Customer123!'),'CUSTOMER');
  }
  if (!db.prepare('SELECT COUNT(*) n FROM products').get().n) {
    const p = db.prepare('INSERT INTO products(name,category,sku,description,image,price,stock) VALUES(?,?,?,?,?,?,?)');
    [
      ['Whey Protein 1kg','Supplements','SBF-WHEY-001','Daily protein support. Demo product image.','https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=700',2499,18],
      ['Gym Training Gloves','Accessories','SBF-GLOVE-002','Comfortable grip gloves for strength training.','https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?w=700',499,25],
      ['Shaker Bottle','Accessories','SBF-SHAKER-003','Leak-resistant gym shaker bottle.','https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=700',249,40],
      ['Resistance Bands Set','Fitness Gear','SBF-BAND-004','Resistance bands for warm-up and home workouts.','https://images.unsplash.com/photo-1598289431512-b97b0917affc?w=700',699,14],
      ['Yoga Mat','Fitness Gear','SBF-MAT-005','Non-slip exercise and yoga mat.','https://images.unsplash.com/photo-1592432678016-e910b452f9a2?w=700',899,12],
      ['Skipping Rope','Fitness Gear','SBF-ROPE-006','Adjustable skipping rope for cardio.','https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=700',299,30]
    ].forEach(x=>p.run(...x));
  }
  if (!db.prepare('SELECT COUNT(*) n FROM plans').get().n) {
    const p=db.prepare('INSERT INTO plans(name,duration,price,joining_fee,description,benefits) VALUES(?,?,?,?,?,?)');
    [
      ['Monthly Membership','1 Month',1499,300,'Flexible access to gym facilities.','Gym access|General floor access|Fitness assessment'],
      ['Quarterly Membership','3 Months',3999,300,'Build consistency with a three-month plan.','Gym access|Trainer guidance|Fitness assessment|Locker access'],
      ['Half-Yearly Membership','6 Months',6999,0,'A value plan for committed members.','Gym access|Trainer guidance|Diet consultation|Locker access'],
      ['Annual Membership','12 Months',11999,0,'Best value for long-term fitness goals.','Unlimited gym access|Trainer guidance|Diet consultation|Priority support']
    ].forEach(x=>p.run(...x));
  }
  if (!db.prepare('SELECT COUNT(*) n FROM offers').get().n) {
    const p=db.prepare('INSERT INTO offers(title,description,discount,image,valid_until) VALUES(?,?,?,?,?)');
    [
      ['New Member Special','Join ELEX GYM and start your fitness journey.','20% OFF','https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=900','2027-01-31'],
      ['Bring a Friend','Join with a friend and enjoy a special joining benefit.','SPECIAL DEAL','https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=900','2027-02-28']
    ].forEach(x=>p.run(...x));
  }
  if (!db.prepare('SELECT COUNT(*) n FROM shifts').get().n) {
    const p=db.prepare('INSERT INTO shifts(name,start_time,end_time,access,capacity) VALUES(?,?,?,?,?)');
    [['Morning Common','06:00','11:00','COMMON',40],['Ladies Only','11:00','16:00','FEMALE_ONLY',35],['Evening Common','16:00','22:00','COMMON',45]].forEach(x=>p.run(...x));
  }
}
seed();

const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime'};
function send(res,status,body,type='text/plain; charset=utf-8') { res.writeHead(status,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}); res.end(body); }
function json(res,status,data) { send(res,status,JSON.stringify(data),'application/json; charset=utf-8'); }
function readBody(req) {
 return new Promise((resolve,reject)=>{
  const chunks=[]; let size=0, settled=false;
  const fail=(err)=>{ if(!settled){settled=true;reject(err);} };
  req.on('data',chunk=>{
   size+=chunk.length;
   if(size>MAX_BODY){ fail(new Error('Upload is too large. Please use an image up to 8 MB or a video up to 35 MB.')); req.resume(); return; }
   chunks.push(chunk);
  });
  req.on('end',()=>{
   if(settled)return;
   try{ const raw=Buffer.concat(chunks).toString('utf8'); settled=true; resolve(raw?JSON.parse(raw):{}); }
   catch{ fail(new Error('The upload request could not be read. Please try again with JPG, PNG, WEBP, MP4 or WEBM.')); }
  });
  req.on('error',fail);
 });
}
function safeUser(u) { return u ? {id:u.id,name:u.name,email:u.email,phone:u.phone,role:u.role,gender:u.gender} : null; }
function getUser(req) {
 const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('sbf_session='));
 if(!cookie) return null;
 const token=cookie.slice('sbf_session='.length);
 const s=db.prepare('SELECT user_id,expires_at FROM sessions WHERE token=?').get(token);
 if(!s || s.expires_at<Date.now()) { if(s) db.prepare('DELETE FROM sessions WHERE token=?').run(token); return null; }
 return db.prepare('SELECT id,name,email,phone,role,gender,active FROM users WHERE id=? AND active=1').get(s.user_id)||null;
}
function requireAuth(req,res,admin=false) {
 const user=getUser(req);
 if(!user){json(res,401,{error:'Please login first'});return null;}
 if(admin && user.role!=='ADMIN'){json(res,403,{error:'Admin access required'});return null;}
 return user;
}
function saveImage(dataUrl) {
 if(!dataUrl) return '';
 const m=String(dataUrl).match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
 if(!m) throw new Error('Only PNG, JPG or WEBP images are supported');
 const buf=Buffer.from(m[2],'base64');
 if(buf.length>4*1024*1024) throw new Error('Image must be 4 MB or smaller');
 const ext=m[1]==='jpeg'?'jpg':m[1];
 const name=`${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
 fs.writeFileSync(path.join(UPLOADS,name),buf);
 return `/uploads/${name}`;
}
function saveMedia(dataUrl, kind) {
 if(!dataUrl) throw new Error('Please choose a photo or video before uploading');
 const m=String(dataUrl).match(/^data:(image\/(png|jpeg|jpg|webp)|video\/(mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/);
 if(!m) throw new Error('Unsupported file. Please use JPG, PNG, WEBP, MP4 or WEBM.');
 const mime=m[1];
 const isVideo=mime.startsWith('video/');
 if((kind==='video')!==isVideo) throw new Error(kind==='video'?'Please select an MP4 or WEBM video.':'Please select a JPG, PNG or WEBP photo.');
 const ext=(mime.split('/')[1]||'').replace('jpeg','jpg').replace('quicktime','mov');
 const buf=Buffer.from(m[4],'base64');
 const limit=kind==='video'?35*1024*1024:8*1024*1024;
 if(!buf.length) throw new Error('The selected file is empty. Please choose another file.');
 if(buf.length>limit) throw new Error(kind==='video'?'Video must be 35 MB or smaller':'Photo must be 8 MB or smaller');
 const name=`${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
 fs.writeFileSync(path.join(UPLOADS,name),buf,{flag:'wx'});
 return `/uploads/${name}`;
}
function cleanText(v,max=500){return String(v??'').trim().slice(0,max);}
function num(v,min=0){const n=Number(v); if(!Number.isFinite(n)||n<min) throw new Error('Invalid numeric value'); return n;}

async function api(req,res,url) {
 const method=req.method, p=url.pathname;
 try {
  if(method==='GET' && p==='/api/settings') { const rows=db.prepare('SELECT key,value FROM app_settings').all(); return json(res,200,Object.fromEntries(rows.map(x=>[x.key,x.value]))); }
  if(method==='GET' && p==='/api/health') return json(res,200,{status:'ok',app:'ELEX GYM',database:'sqlite'});
  if(method==='GET' && p==='/api/gallery') return json(res,200,db.prepare('SELECT id,title,media_type,file_path,created_at FROM gallery_media WHERE active=1 ORDER BY id DESC').all());
  if(method==='GET' && p==='/api/products') return json(res,200,db.prepare('SELECT * FROM products WHERE active=1 AND stock>=0 ORDER BY id DESC').all());
  if(method==='GET' && p==='/api/plans') return json(res,200,db.prepare('SELECT * FROM plans WHERE active=1 ORDER BY price ASC').all());
  if(method==='GET' && p==='/api/offers') return json(res,200,db.prepare("SELECT * FROM offers WHERE active=1 AND (valid_until='' OR valid_until>=date('now')) ORDER BY id DESC").all());
  if(method==='GET' && p==='/api/shifts') return json(res,200,db.prepare('SELECT * FROM shifts WHERE active=1 ORDER BY start_time').all());
  if(method==='POST' && p==='/api/auth/register') {
   const b=await readBody(req), name=cleanText(b.name,100), email=cleanText(b.email,160).toLowerCase(), phone=cleanText(b.phone,30);
   if(name.length<2||!email.includes('@')||String(b.password||'').length<8) return json(res,400,{error:'Name, valid email and password (8+ characters) are required'});
   const result=db.prepare('INSERT INTO users(name,email,phone,password_hash,role,gender) VALUES(?,?,?,?,?,?)').run(name,email,phone,hashPassword(b.password),'CUSTOMER',cleanText(b.gender,20));
   return json(res,201,{message:'Account created',id:Number(result.lastInsertRowid)});
  }
  if(method==='POST' && p==='/api/auth/login') {
   const b=await readBody(req), email=cleanText(b.email,160).toLowerCase(), user=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(email);
   if(!user||!verifyPassword(String(b.password||''),user.password_hash)) return json(res,401,{error:'Invalid email or password'});
   const token=crypto.randomBytes(32).toString('hex'), expires=Date.now()+7*24*60*60*1000;
   db.prepare('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)').run(token,user.id,expires);
   res.setHeader('Set-Cookie',`sbf_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
   return json(res,200,{user:safeUser(user)});
  }
  if(method==='POST' && p==='/api/auth/logout') {
   const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('sbf_session='));
   if(cookie) db.prepare('DELETE FROM sessions WHERE token=?').run(cookie.slice(12));
   res.setHeader('Set-Cookie','sbf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
   return json(res,200,{message:'Logged out'});
  }
  if(method==='GET' && p==='/api/auth/me') return json(res,200,{user:safeUser(getUser(req))});
  if(method==='POST' && p==='/api/enquiries') {
   const b=await readBody(req), name=cleanText(b.name,100), phone=cleanText(b.phone,30);
   if(name.length<2||phone.length<8) return json(res,400,{error:'Please enter name and valid phone number'});
   db.prepare('INSERT INTO enquiries(name,phone,email,interest,message) VALUES(?,?,?,?,?)').run(name,phone,cleanText(b.email,160),cleanText(b.interest,100),cleanText(b.message,1000));
   return json(res,201,{message:'Thank you! Your enquiry has been received.'});
  }
  if(method==='POST' && p==='/api/orders') {
   const user=requireAuth(req,res); if(!user) return;
   const b=await readBody(req), items=Array.isArray(b.items)?b.items:[];
   if(!items.length) return json(res,400,{error:'Your cart is empty'});
   const customer=cleanText(b.customerName||user.name,100), phone=cleanText(b.phone||user.phone,30);
   if(phone.length<8) return json(res,400,{error:'Please add a valid phone number to your profile'});
   db.exec('BEGIN IMMEDIATE');
   try {
    let total=0, normalized=[];
    for(const item of items){
     const id=Number(item.productId), qty=Math.max(1,Math.min(50,Math.floor(Number(item.quantity)||1)));
     const prod=db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(id);
     if(!prod||prod.stock<qty) throw new Error(`Insufficient stock for ${prod?.name||'a product'}`);
     total+=prod.price*qty; normalized.push({prod,qty});
    }
    const orderId=Number(db.prepare('INSERT INTO orders(user_id,customer_name,phone,total) VALUES(?,?,?,?)').run(user.id,customer,phone,total).lastInsertRowid);
    const oi=db.prepare('INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price) VALUES(?,?,?,?,?)');
    const upd=db.prepare('UPDATE products SET stock=stock-? WHERE id=?');
    normalized.forEach(x=>{oi.run(orderId,x.prod.id,x.prod.name,x.qty,x.prod.price);upd.run(x.qty,x.prod.id);});
    db.exec('COMMIT');
    return json(res,201,{message:'Demo order placed. Payment is pay-on-pickup in this local version.',orderId,total});
   } catch(e){db.exec('ROLLBACK');return json(res,400,{error:e.message});}
  }
  if(method==='GET' && p==='/api/my/orders') {
   const user=requireAuth(req,res); if(!user)return;
   const orders=db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id);
   return json(res,200,orders.map(o=>({...o,items:db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id)})));
  }
  const adminUser=requireAuth(req,res,false); if(!adminUser)return;
   const receptionistAllowed = p==='/api/admin/summary' || p==='/api/admin/members' || p.startsWith('/api/admin/members/') || p==='/api/admin/shifts';
   if(adminUser.role==='RECEPTIONIST' && !receptionistAllowed){json(res,403,{error:'This section is not available for receptionist access'});return;}
   if(!['ADMIN','RECEPTIONIST'].includes(adminUser.role)){json(res,403,{error:'Staff access required'});return;}
  if(method==='GET' && p==='/api/admin/settings') { const rows=db.prepare('SELECT key,value FROM app_settings').all(); return json(res,200,Object.fromEntries(rows.map(x=>[x.key,x.value]))); }
  if(method==='PUT' && p==='/api/admin/settings') {
    const b=await readBody(req), put=db.prepare('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    for(const k of ['instagram_url','facebook_url','youtube_url','hero_title','hero_subtitle','hero_media','hero_media_type']) put.run(k,cleanText(b[k],k==='hero_media'?200000:1000));
    return json(res,200,{message:'Website settings saved'});
  }
  if(method==='POST' && p==='/api/admin/staff') {
    const b=await readBody(req),name=cleanText(b.name,100),email=cleanText(b.email,160).toLowerCase(),phone=cleanText(b.phone,30),password=String(b.password||'');
    if(name.length<2||!email.includes('@')||password.length<8) return json(res,400,{error:'Name, valid email and password (8+ characters) required'});
    try {const r=db.prepare("INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?, 'RECEPTIONIST')").run(name,email,phone,hashPassword(password));return json(res,201,{id:Number(r.lastInsertRowid),message:'Receptionist account created'});} catch(e){return json(res,400,{error:'Email already exists'});}
  }
  if(method==='GET' && p==='/api/admin/staff') return json(res,200,db.prepare("SELECT id,name,email,phone,active,created_at FROM users WHERE role='RECEPTIONIST' ORDER BY id DESC").all());
  if(method==='GET' && p==='/api/admin/summary') {
   const scalar=(q)=>db.prepare(q).get().n;
const base={managedMembers:scalar("SELECT COUNT(*) n FROM gym_members WHERE status='ACTIVE'"),dueMembers:scalar("SELECT COUNT(*) n FROM gym_members WHERE amount_due>0 OR next_payment_date<date('now')"),totalDue:db.prepare('SELECT COALESCE(SUM(amount_due),0) n FROM gym_members').get().n};
    if(adminUser.role==='RECEPTIONIST') return json(res,200,{...base,receptionist:true});
    return json(res,200,{...base,products:scalar('SELECT COUNT(*) n FROM products WHERE active=1'),members:scalar("SELECT COUNT(*) n FROM users WHERE role='CUSTOMER' AND active=1"),orders:scalar('SELECT COUNT(*) n FROM orders'),enquiries:scalar("SELECT COUNT(*) n FROM enquiries WHERE status='NEW'"),revenue:db.prepare("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status!='CANCELLED'").get().n});
  }
  if(method==='GET' && p==='/api/admin/products') return json(res,200,db.prepare('SELECT * FROM products ORDER BY id DESC').all());
  if(method==='POST' && p==='/api/admin/products') {
   const b=await readBody(req), name=cleanText(b.name,120), sku=cleanText(b.sku,60)||`SBF-${Date.now()}`;
   if(name.length<2) return json(res,400,{error:'Product name is required'});
   const image=b.imageData?saveImage(b.imageData):cleanText(b.image,500);
   const r=db.prepare('INSERT INTO products(name,category,sku,description,image,price,stock) VALUES(?,?,?,?,?,?,?)').run(name,cleanText(b.category,60)||'General',sku,cleanText(b.description,1000),image,num(b.price),Math.floor(num(b.stock)));
   return json(res,201,{id:Number(r.lastInsertRowid)});
  }
  if(method==='PUT' && p.startsWith('/api/admin/products/')) {
   const id=Number(p.split('/').pop()), b=await readBody(req), old=db.prepare('SELECT * FROM products WHERE id=?').get(id);
   if(!old)return json(res,404,{error:'Product not found'});
   const image=b.imageData?saveImage(b.imageData):(b.image!==undefined?cleanText(b.image,500):old.image);
   db.prepare('UPDATE products SET name=?,category=?,sku=?,description=?,image=?,price=?,stock=?,active=? WHERE id=?')
    .run(cleanText(b.name,120)||old.name,cleanText(b.category,60)||old.category,cleanText(b.sku,60)||old.sku,cleanText(b.description,1000),image,num(b.price),Math.floor(num(b.stock)),b.active===false?0:1,id);
   return json(res,200,{message:'Product updated'});
  }
  if(method==='DELETE' && p.startsWith('/api/admin/products/')) {db.prepare('UPDATE products SET active=0 WHERE id=?').run(Number(p.split('/').pop()));return json(res,200,{message:'Product deactivated'});}
  if(method==='GET' && p==='/api/admin/plans') return json(res,200,db.prepare('SELECT * FROM plans ORDER BY id DESC').all());
  if(method==='POST' && p==='/api/admin/plans') {
   const b=await readBody(req); const r=db.prepare('INSERT INTO plans(name,duration,price,joining_fee,description,benefits) VALUES(?,?,?,?,?,?)').run(cleanText(b.name,100),cleanText(b.duration,50),num(b.price),num(b.joiningFee||0),cleanText(b.description,1000),cleanText(b.benefits,1000));
   return json(res,201,{id:Number(r.lastInsertRowid)});
  }
  if(method==='PUT' && p.startsWith('/api/admin/plans/')) {
   const id=Number(p.split('/').pop()),b=await readBody(req),old=db.prepare('SELECT * FROM plans WHERE id=?').get(id);if(!old)return json(res,404,{error:'Plan not found'});
   db.prepare('UPDATE plans SET name=?,duration=?,price=?,joining_fee=?,description=?,benefits=?,active=? WHERE id=?').run(cleanText(b.name,100)||old.name,cleanText(b.duration,50)||old.duration,num(b.price),num(b.joiningFee||0),cleanText(b.description,1000),cleanText(b.benefits,1000),b.active===false?0:1,id);
   return json(res,200,{message:'Plan updated'});
  }
  if(method==='DELETE' && p.startsWith('/api/admin/plans/')) {db.prepare('UPDATE plans SET active=0 WHERE id=?').run(Number(p.split('/').pop()));return json(res,200,{message:'Plan deactivated'});}
  if(method==='GET' && p==='/api/admin/offers') return json(res,200,db.prepare('SELECT * FROM offers ORDER BY id DESC').all());
  if(method==='POST' && p==='/api/admin/offers') {
   const b=await readBody(req),image=b.imageData?saveImage(b.imageData):cleanText(b.image,500);
   const r=db.prepare('INSERT INTO offers(title,description,discount,image,valid_until) VALUES(?,?,?,?,?)').run(cleanText(b.title,120),cleanText(b.description,1000),cleanText(b.discount,40),image,cleanText(b.validUntil,20));
   return json(res,201,{id:Number(r.lastInsertRowid)});
  }
  if(method==='PUT' && p.startsWith('/api/admin/offers/')) {
   const id=Number(p.split('/').pop()),b=await readBody(req),old=db.prepare('SELECT * FROM offers WHERE id=?').get(id);if(!old)return json(res,404,{error:'Offer not found'});
   const image=b.imageData?saveImage(b.imageData):(b.image!==undefined?cleanText(b.image,500):old.image);
   db.prepare('UPDATE offers SET title=?,description=?,discount=?,image=?,valid_until=?,active=? WHERE id=?').run(cleanText(b.title,120)||old.title,cleanText(b.description,1000),cleanText(b.discount,40),image,cleanText(b.validUntil,20),b.active===false?0:1,id);
   return json(res,200,{message:'Offer updated'});
  }
  if(method==='DELETE' && p.startsWith('/api/admin/offers/')) {db.prepare('UPDATE offers SET active=0 WHERE id=?').run(Number(p.split('/').pop()));return json(res,200,{message:'Offer deactivated'});}
  if(method==='GET' && p==='/api/admin/enquiries') return json(res,200,db.prepare('SELECT * FROM enquiries ORDER BY id DESC').all());
  if(method==='PATCH' && p.startsWith('/api/admin/enquiries/')) {
   const id=Number(p.split('/').pop()),b=await readBody(req);db.prepare('UPDATE enquiries SET status=? WHERE id=?').run(cleanText(b.status,30)||'CONTACTED',id);return json(res,200,{message:'Enquiry updated'});
  }
  if(method==='GET' && p==='/api/admin/orders') return json(res,200,db.prepare('SELECT * FROM orders ORDER BY id DESC').all());
  if(method==='PATCH' && p.startsWith('/api/admin/orders/')) {
   const id=Number(p.split('/').pop()),b=await readBody(req);db.prepare('UPDATE orders SET status=? WHERE id=?').run(cleanText(b.status,30)||'CONFIRMED',id);return json(res,200,{message:'Order updated'});
  }
  if(method==='GET' && p==='/api/admin/members') {
   const filter=url.searchParams.get('filter')||'all';
   let where='1=1'; if(filter==='due') where='(amount_due>0 OR next_payment_date<date(\'now\'))'; else if(filter==='active') where="status='ACTIVE'"; else if(filter==='inactive') where="status='INACTIVE'";
   return json(res,200,db.prepare(`SELECT * FROM gym_members WHERE ${where} ORDER BY next_payment_date ASC,id DESC`).all());
  }
  if(method==='POST' && p==='/api/admin/members') {
   const b=await readBody(req); const name=cleanText(b.name,120), phone=cleanText(b.phone,30);
   if(!name||phone.length<8||!b.joiningDate||!b.nextPaymentDate) return json(res,400,{error:'Name, valid phone, joining date and next payment date are required'});
   const r=db.prepare('INSERT INTO gym_members(name,phone,email,gender,joining_date,plan_name,fee,last_payment_date,next_payment_date,amount_due,status,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(name,phone,cleanText(b.email,160),cleanText(b.gender,20),cleanText(b.joiningDate,10),cleanText(b.planName,80),num(b.fee||0),cleanText(b.lastPaymentDate,10),cleanText(b.nextPaymentDate,10),num(b.amountDue||0),cleanText(b.status,20)||'ACTIVE',cleanText(b.notes,1000));
   return json(res,201,{id:Number(r.lastInsertRowid)});
  }
  if(method==='PUT' && p.startsWith('/api/admin/members/')) {
   const id=Number(p.split('/').pop()),b=await readBody(req),old=db.prepare('SELECT * FROM gym_members WHERE id=?').get(id); if(!old)return json(res,404,{error:'Member not found'});
   db.prepare('UPDATE gym_members SET name=?,phone=?,email=?,gender=?,joining_date=?,plan_name=?,fee=?,last_payment_date=?,next_payment_date=?,amount_due=?,status=?,notes=? WHERE id=?')
    .run(cleanText(b.name,120)||old.name,cleanText(b.phone,30)||old.phone,cleanText(b.email,160),cleanText(b.gender,20),cleanText(b.joiningDate,10)||old.joining_date,cleanText(b.planName,80),num(b.fee||0),cleanText(b.lastPaymentDate,10),cleanText(b.nextPaymentDate,10)||old.next_payment_date,num(b.amountDue||0),cleanText(b.status,20)||'ACTIVE',cleanText(b.notes,1000),id);
   return json(res,200,{message:'Member updated'});
  }
  if(method==='POST' && p.startsWith('/api/admin/members/') && p.endsWith('/payments')) {
   const id=Number(p.split('/')[4]),b=await readBody(req),amount=num(b.amount,0.01),paymentDate=cleanText(b.paymentDate,10);
   if(!db.prepare('SELECT id FROM gym_members WHERE id=?').get(id)) return json(res,404,{error:'Member not found'});
   if(!paymentDate) return json(res,400,{error:'Payment date is required'});
   db.prepare('INSERT INTO member_payments(member_id,amount,payment_date,period_until,method,notes) VALUES(?,?,?,?,?,?)').run(id,amount,paymentDate,cleanText(b.periodUntil,10),cleanText(b.method,20)||'CASH',cleanText(b.notes,500));
   db.prepare('UPDATE gym_members SET last_payment_date=?,next_payment_date=COALESCE(NULLIF(?,\'\'),next_payment_date),amount_due=MAX(0,amount_due-?) WHERE id=?').run(paymentDate,cleanText(b.nextPaymentDate,10),amount,id);
   return json(res,201,{message:'Payment recorded'});
  }
  if(method==='GET' && p.startsWith('/api/admin/members/') && p.endsWith('/payments')) {const id=Number(p.split('/')[4]);return json(res,200,db.prepare('SELECT * FROM member_payments WHERE member_id=? ORDER BY payment_date DESC,id DESC').all(id));}
  if(method==='GET' && p==='/api/admin/gallery') return json(res,200,db.prepare('SELECT * FROM gallery_media ORDER BY id DESC').all());
  if(method==='POST' && p==='/api/admin/gallery') {
   const b=await readBody(req),kind=String(b.mediaType||'image'); if(!['image','video'].includes(kind))return json(res,400,{error:'Invalid media type'});
   const file=saveMedia(b.fileData,kind); const title=cleanText(b.title,120)||'ELEX GYM';
   const r=db.prepare('INSERT INTO gallery_media(title,media_type,file_path) VALUES(?,?,?)').run(title,kind,file);return json(res,201,{id:Number(r.lastInsertRowid),filePath:file});
  }
  if(method==='DELETE' && p.startsWith('/api/admin/gallery/')) {db.prepare('UPDATE gallery_media SET active=0 WHERE id=?').run(Number(p.split('/').pop()));return json(res,200,{message:'Media hidden'});}

  if(method==='GET' && p==='/api/admin/shifts') return json(res,200,db.prepare('SELECT * FROM shifts ORDER BY start_time').all());
  if(method==='POST' && p==='/api/admin/shifts') {
   const b=await readBody(req);const r=db.prepare('INSERT INTO shifts(name,start_time,end_time,access,capacity) VALUES(?,?,?,?,?)').run(cleanText(b.name,100),cleanText(b.startTime,5),cleanText(b.endTime,5),cleanText(b.access,30)||'COMMON',Math.floor(num(b.capacity||30,1)));return json(res,201,{id:Number(r.lastInsertRowid)});
  }
  return json(res,404,{error:'API route not found'});
 } catch(e) {
  const msg=e.code==='SQLITE_CONSTRAINT_UNIQUE'?'This email or SKU is already in use':(e.message||'Server error');
  return json(res,400,{error:msg});
 }
}

const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')) return api(req,res,url);
 let requested=decodeURIComponent(url.pathname);
 if(requested.startsWith('/uploads/')) {
  const name=path.basename(requested), file=path.join(UPLOADS,name);
  if(!fs.existsSync(file)) return send(res,404,'Not found');
  const ext=path.extname(file).toLowerCase();res.writeHead(200,{'Content-Type':MIME[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff'});return fs.createReadStream(file).pipe(res);
 }
 if(requested==='/') requested='/index.html';
 const file=path.normalize(path.join(PUBLIC,requested));
 if(!file.startsWith(PUBLIC)) return send(res,403,'Forbidden');
 fs.readFile(file,(err,data)=>{if(err)return send(res,404,'Not found');send(res,200,data,MIME[path.extname(file).toLowerCase()]||'application/octet-stream');});
});
const PORT=Number(process.env.PORT||3000);
server.listen(PORT,'0.0.0.0',()=>console.log(`ELEX GYM running on 0.0.0.0:${PORT}`));
process.on('SIGINT',()=>{db.close();process.exit(0);});
