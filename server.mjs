import http from 'node:http';
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scrypt = promisify(scryptCb);
const root = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.join(root, 'public');
const dataRoot = process.env.DATA_DIR || path.join(root, 'data');
const storePath = path.join(dataRoot, 'passes.json');
const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '127.0.0.1';
const adminAuthPath = path.join(dataRoot, 'admin-auth.json');
await mkdir(dataRoot, { recursive: true });
const envAdminUsername = (process.env.ADMIN_USERNAME || '').trim();
const envAdminPassword = process.env.ADMIN_PASSWORD || '';
let savedAdmin = null;
try { savedAdmin = JSON.parse(await readFile(adminAuthPath, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw new Error('Saved administrator setup could not be read.'); }
let adminAuth;
if (envAdminUsername || envAdminPassword) {
  if (!envAdminUsername || envAdminUsername.length > 120 || Buffer.byteLength(envAdminPassword) < 14 || Buffer.byteLength(envAdminPassword) > 128) throw new Error('Set both ADMIN_USERNAME and ADMIN_PASSWORD (14 to 128 bytes) to configure or change the administrator login.');
  const salt = randomBytes(16), hash = await scrypt(envAdminPassword, salt, 64);
  adminAuth = { username: envAdminUsername, salt: salt.toString('base64url'), hash: hash.toString('base64url') };
  const tempAuthPath = adminAuthPath + '.tmp';
  await writeFile(tempAuthPath, JSON.stringify(adminAuth), { mode: 0o600 });
  await rename(tempAuthPath, adminAuthPath);
} else if (savedAdmin && typeof savedAdmin.username === 'string' && savedAdmin.username.length > 0 && savedAdmin.username.length <= 120 && typeof savedAdmin.salt === 'string' && typeof savedAdmin.hash === 'string' && Buffer.from(savedAdmin.salt, 'base64url').length === 16 && Buffer.from(savedAdmin.hash, 'base64url').length === 64) {
  adminAuth = savedAdmin;
} else {
  throw new Error('Administrator setup is missing. Start with run-local.cmd once to create it.');
}
const adminUsername = adminAuth.username;
const purposes = new Set(['Business Meeting', 'Interview', 'Campus Tour', 'Academic Meeting', 'Admissions', 'Parent/Guardian Meeting', 'Conference or Event', 'Delivery', 'Maintenance', 'Vendor/Contractor', 'Research Collaboration', 'Lab Demonstration', 'Equipment Installation', 'Training or Workshop', 'Student Project', 'IT Support', 'Site Inspection', 'Other']);
const DEFAULT_ZONES = [
  { id:'main-gate', name:'Main Gate', status:'ACTIVE' },
  { id:'reception', name:'Reception', status:'ACTIVE' },
  { id:'library', name:'Library', status:'ACTIVE' },
  { id:'engineering-lab', name:'Engineering Lab', status:'ACTIVE' },
  { id:'electronics-lab', name:'Electronics Lab', status:'ACTIVE' },
  { id:'research-lab', name:'Research Lab', status:'ACTIVE' }
];
const DEFAULT_LAB_ZONES = [{id:'lab-zone-a',name:'Engineering Lab Zone A',zoneId:'engineering-lab',centerLat:37.4219999,centerLng:-122.0840575,radiusMeters:100,outsideCoordinates:{lat:37.42345,lng:-122.0840575},status:'ACTIVE'}];
const DEFAULT_COMPONENTS = [
  {id:'cmp-sensor-01',tagCode:'LAB-SENSOR-001',name:'Environmental Sensor Kit',category:'Sensor',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-mcu-01',tagCode:'LAB-MCU-001',name:'Microcontroller Board',category:'Microcontroller',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-scope-01',tagCode:'LAB-SCOPE-001',name:'Digital Oscilloscope',category:'Test Instrument',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-meter-01',tagCode:'LAB-METER-001',name:'Precision Multimeter',category:'Test Instrument',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-temp-01',tagCode:'LAB-TEMP-001',name:'Thermal Imaging Camera',category:'Imaging Sensor',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-logic-01',tagCode:'LAB-LOGIC-001',name:'Logic Analyzer',category:'Test Instrument',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-solder-01',tagCode:'LAB-SOLDER-001',name:'Soldering Station',category:'Workshop Tool',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-printer-01',tagCode:'LAB-PRINT-001',name:'Compact 3D Printer',category:'Fabrication',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-robot-01',tagCode:'LAB-ROBOT-001',name:'Robotics Test Arm',category:'Robotics',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-power-01',tagCode:'LAB-POWER-001',name:'Programmable Power Supply',category:'Test Instrument',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE'},
  {id:'cmp-osc-201',tagCode:'QR-OSC-201',name:'Keysight High-Freq Oscilloscope',category:'Electronics & Test Gear',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'},
  {id:'cmp-psu-205',tagCode:'QR-PSU-205',name:'Rigol DC Bench Power Supply',category:'Electronics & Test Gear',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'},
  {id:'cmp-dmm-208',tagCode:'QR-DMM-208',name:'Fluke Digital Multimeter',category:'Electronics & Test Gear',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'},
  {id:'cmp-esp-301',tagCode:'QR-ESP-301',name:'ESP32-S3 IoT Dev Kit',category:'Embedded & Robotics',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'NOT_REQUIRED'},
  {id:'cmp-jet-304',tagCode:'QR-JET-304',name:'NVIDIA Jetson Orin Nano',category:'Embedded & Robotics',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'NOT_REQUIRED'},
  {id:'cmp-ldr-309',tagCode:'QR-LDR-309',name:'LiDAR 360 Sensor Module',category:'Embedded & Robotics',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'},
  {id:'cmp-las-202',tagCode:'QR-LAS-202',name:'Class-3B Optical Laser Bench',category:'Optical & Precision Lab',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'SUPERVISED_ONLY',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'},
  {id:'cmp-thm-312',tagCode:'QR-THM-312',name:'Thermal Imaging Camera',category:'Optical & Precision Lab',zoneId:'engineering-lab',zoneName:'Engineering Lab',usageStatus:'IDLE',approvalStatus:'APPROVED',certificationStatus:'VALID',certificationExpiresAt:'2027-12-31T23:59:59.000Z',calibrationStatus:'CURRENT',calibrationDueAt:'2027-12-31T23:59:59.000Z'}
];
const sessions = new Map(), preauth = new Map(), limits = new Map(), deniedWindows = new Map();
let writeQueue = Promise.resolve();
const adminSalt = Buffer.from(adminAuth.salt, 'base64url');
const adminHash = Buffer.from(adminAuth.hash, 'base64url');
const adminUser = { id: 'env-admin', fullName: adminUsername, email: '', role: 'ADMIN', department: 'Campus Administration', status: 'ACTIVE' };
const digest = value => createHash('sha256').update(String(value || '')).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));
const randomId = (bytes = 18) => randomBytes(bytes).toString('hex');
const cookie = (name, value, opts = {}) => [name + '=' + value, 'Path=/', 'SameSite=Strict', 'Max-Age=' + (opts.maxAge ?? 86400), opts.httpOnly === false ? '' : 'HttpOnly', production ? 'Secure' : ''].filter(Boolean).join('; ');
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of sessions) if (v.expires <= now) sessions.delete(k);
  for (const [k, v] of preauth) if (v.expires <= now) preauth.delete(k);
  for (const [k, v] of limits) if (v.until <= now) limits.delete(k);
  for (const [k, v] of deniedWindows) if (v.until <= now) deniedWindows.delete(k);
}, 60000).unref();
try { await readFile(storePath, 'utf8'); } catch { await writeFile(storePath, JSON.stringify({ users: [], passes: [], events: [], alerts: [], notifications: [], assets: [], assetMovements: [], zones: DEFAULT_ZONES, labZones:DEFAULT_LAB_ZONES, gpsTrail:[], components:DEFAULT_COMPONENTS, componentEvents:[] }), { flag: 'wx' }); }

function normalizeStore(raw) {
  if (Array.isArray(raw)) return { users: [], passes: raw.map(p => ({ ...p, visitorId: p.visitorId || null, hostId: p.hostId || null, zoneId:p.zoneId||'main-gate', approvedZoneIds:p.approvedZoneIds||(['ACTIVE','CHECKED_IN','CHECKED_OUT'].includes(String(p.status).toUpperCase())?['main-gate']:[]), status: String(p.status || 'PENDING').toUpperCase() })), events: [], alerts: [], notifications: [], assets: [], assetMovements: [], zones:DEFAULT_ZONES.map(z=>({...z})),labZones:DEFAULT_LAB_ZONES.map(z=>({...z,outsideCoordinates:{...z.outsideCoordinates}})),gpsTrail:[],components:DEFAULT_COMPONENTS.map(c=>({...c})),componentEvents:[] };
  const passes=Array.isArray(raw.passes)?raw.passes:[];
  const labZones=Array.isArray(raw.labZones)?raw.labZones:[];
  for(const zone of DEFAULT_LAB_ZONES)if(!labZones.some(item=>item.id===zone.id))labZones.push({...zone,outsideCoordinates:{...zone.outsideCoordinates}});
  const components=Array.isArray(raw.components)?raw.components:[];
  for(const component of DEFAULT_COMPONENTS)if(!components.some(item=>item.id===component.id))components.push({...component});
  for(const component of components){component.approvalStatus||='APPROVED';component.certificationStatus||='VALID';component.certificationExpiresAt??=null;component.calibrationStatus||='NOT_REQUIRED';component.calibrationDueAt??=null;component.condition||='GOOD';}
  return { users: Array.isArray(raw.users) ? raw.users : [], passes: passes.map(p=>({...p,zoneId:p.zoneId||'main-gate',approvedZoneIds:p.approvedZoneIds||(p.status==='ACTIVE'||p.status==='CHECKED_IN'||p.status==='CHECKED_OUT'?['main-gate']:[])})), events: Array.isArray(raw.events) ? raw.events : [], alerts: Array.isArray(raw.alerts) ? raw.alerts : [], notifications: Array.isArray(raw.notifications) ? raw.notifications : [], assets:Array.isArray(raw.assets)?raw.assets.map(a=>({...a,condition:a.condition||'GOOD',conditionNote:a.conditionNote||'',lastUsedAt:a.lastUsedAt||a.checkedOutAt||null})):[],assetMovements:Array.isArray(raw.assetMovements)?raw.assetMovements:[],zones:Array.isArray(raw.zones)&&raw.zones.length?raw.zones:DEFAULT_ZONES.map(z=>({...z})),labZones, gpsTrail:Array.isArray(raw.gpsTrail)?raw.gpsTrail:[],components,componentEvents:Array.isArray(raw.componentEvents)?raw.componentEvents:[] };
}
async function loadStore() { return normalizeStore(JSON.parse(await readFile(storePath, 'utf8'))); }
async function saveStore(store) {
  const tmp = storePath + '.' + randomBytes(6).toString('hex') + '.tmp';
  await writeFile(tmp, JSON.stringify(store), { mode: 0o600 });
  await rename(tmp, storePath);
}
async function transact(fn) {
  writeQueue = writeQueue.catch(() => {}).then(async () => { const store = await loadStore(); const result = await fn(store); await saveStore(store); return result; });
  return writeQueue;
}
function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self), nfc=(self)');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Cache-Control', 'no-store');
  if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}
function json(res, status, value) { headers(res); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); }
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
}
function limit(req, name, max, period) {
  const key = (req.socket.remoteAddress || 'unknown') + ':' + name, now = Date.now();
  let item = limits.get(key); if (!item || item.until <= now) item = { count: 0, until: now + period };
  item.count++; limits.set(key, item); return item.count <= max;
}
function originOk(req, res) {
  const origin = req.headers.origin, scheme = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  if (origin && origin !== scheme + '://' + req.headers.host) { json(res, 403, { error: 'Request denied.' }); return false; }
  return true;
}
function csrf(req, res, user) {
  if (!originOk(req, res)) return false;
  if (!user || !equal(req.headers['x-csrf-token'], user.csrf)) { json(res, 403, { error: 'Request denied.' }); return false; }
  return true;
}
function preauthCsrf(req, res) {
  if (!originOk(req, res)) return false;
  const id = cookies(req).preauth, item = id && preauth.get(id);
  if (!item || item.expires <= Date.now() || !equal(req.headers['x-csrf-token'], item.token)) { json(res, 403, { error: 'Request denied.' }); return false; }
  return true;
}
async function body(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw Object.assign(new Error('Invalid request.'), { status: 415 });
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 16384) throw Object.assign(new Error('Invalid request.'), { status: 413 }); }
  try { return JSON.parse(raw || '{}'); } catch { throw Object.assign(new Error('Invalid request.'), { status: 400 }); }
}
function field(value, max) { return typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null; }
function validEmail(value) { return typeof value === 'string' && value.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,189}\.[A-Za-z]{2,63}$/.test(value); }
function passwordOk(value) { return typeof value === 'string' && Buffer.byteLength(value) >= 14 && Buffer.byteLength(value) <= 128; }
async function passwordRecord(value) { const salt = randomBytes(16); return { passwordSalt: salt.toString('base64url'), passwordHash: (await scrypt(value, salt, 64)).toString('base64url') }; }
async function passwordMatches(value, user) { return timingSafeEqual(await scrypt(value, Buffer.from(user.passwordSalt, 'base64url'), 64), Buffer.from(user.passwordHash, 'base64url')); }
function publicUser(u) { return { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone || '', role: u.role, department: u.department || '', status: u.status }; }
function adminUserView() { return publicUser(adminUser); }
function addNotification(store, recipient, type, title, message, passId = null) {
  store.notifications.unshift({ id: randomId(12), recipient, type, title: String(title).slice(0, 120), message: String(message).slice(0, 350), passId, createdAt: new Date().toISOString(), readAt: null });
  store.notifications.length = Math.min(store.notifications.length, 10000);
}
function addEvent(store, actor, type, pass, details, ip = '', asset = null, zoneId = null) {
  store.events.unshift({ id: randomId(12), actorId: actor?.id || 'system', actorName: actor?.fullName || 'System', actorRole: actor?.role || 'SYSTEM', type, passId: pass?.id || null, visitorName: pass?.visitorName || '', hostName: pass?.hostName || '', assetId: asset?.id || null, assetTag: asset?.assetTag || '', zoneId, zoneName:zoneId?store.zones.find(z=>z.id===zoneId)?.name||zoneId:'',details: String(details || '').slice(0, 260), ipHash: ip ? digest(ip).toString('hex').slice(0, 16) : '', createdAt: new Date().toISOString() });
  store.events.length = Math.min(store.events.length, 20000);
}
function addAlert(store, severity, title, message, passId = null, assetId = null) {
  store.alerts.unshift({ id: randomId(12), severity, title, message: String(message).slice(0, 300), passId, assetId, createdAt: new Date().toISOString(), resolvedAt: null });
  store.alerts.length = Math.min(store.alerts.length, 5000);
  addNotification(store, 'role:ADMIN', 'ALERT', title, message, passId);
  addNotification(store, 'role:SECURITY', 'ALERT', title, message, passId);
}
function safePass(p, token = false) {
  const year=String(p.createdAt||p.validFrom||new Date().toISOString()).slice(0,4),suffix=String(p.id||'').replace(/[^a-f0-9]/gi,'').toUpperCase().slice(-12).padStart(12,'0').match(/.{4}/g).join('-');
  const out = { id: p.id, passCode:p.passCode||'PASS-'+year+'-'+suffix, visitorId: p.visitorId || null, visitorName: p.visitorName, phone: p.visitorPhone || '', email: p.visitorEmail || '', purpose: p.purpose, hostName: p.hostName, hostId: p.hostId || null, companyOrDept: p.companyOrDept || '', zoneId:p.zoneId||'main-gate',zoneName:p.zoneNames||p.zoneName||'Main Gate',zoneNames:p.zoneNames||p.zoneName||'Main Gate',requestedZoneIds:p.requestedZoneIds||[p.zoneId||'main-gate'],approvedZoneIds:p.approvedZoneIds||[],currentZoneId:p.currentZoneId||null,currentZoneName:p.currentZoneName||'',lastZoneAt:p.lastZoneAt||null,validFrom: p.validFrom, validTo: p.validTo, status: p.status, checkedInAt: p.checkedInAt || null, checkedOutAt: p.checkedOutAt || null, locationSharingConsented:!!p.locationConsentAt, createdAt: p.createdAt };
  if (token) out.token = p.token;
  return out;
}
function passForCredential(store, credential) {
  if (typeof credential !== 'string') return null;
  const tokenPass = credential.length >= 40 && credential.length <= 64 ? store.passes.find(p => equal(p.token, credential)) : null;
  if (tokenPass) return tokenPass;
  const code = credential.trim().toUpperCase();
  if (!/^(?:SC|PASS)-\d{4}(?:-[A-F0-9]{4}){4}$/.test(code)) return null;
  return store.passes.find(p => safePass(p).passCode === code) || null;
}
function safeAsset(a, includeToken = false) {
  const out={id:a.id,assetTag:a.assetTag,name:a.name,category:a.category,description:a.description||'',zoneId:a.zoneId,zoneName:a.zoneName,status:a.status,condition:a.condition||'GOOD',conditionNote:a.conditionNote||'',holderName:a.holderName||'',holderType:a.holderType||'',passId:a.passId||null,checkedOutAt:a.checkedOutAt||null,expectedReturnAt:a.expectedReturnAt||null,returnedAt:a.returnedAt||null,lastUsedAt:a.lastUsedAt||null,createdAt:a.createdAt};
  if(includeToken)out.token=a.token;
  return out;
}
function recordAssetMovement(store, actor, asset, action, zoneId, pass = null, details = '') {
  const entry={id:randomId(12),assetId:asset.id,assetTag:asset.assetTag,assetName:asset.name,action,zoneId,zoneName:store.zones.find(z=>z.id===zoneId)?.name||zoneId,holderName:asset.holderName||'',holderType:asset.holderType||'',passId:pass?.id||asset.passId||null,actorId:actor.id,actorName:actor.fullName,actorRole:actor.role,details,createdAt:new Date().toISOString()};
  if(action==='CHECKED_OUT')entry.expectedReturnAt=asset.expectedReturnAt;
  if(action==='RETURNED')entry.returnedAt=entry.createdAt;
  store.assetMovements.unshift(entry);store.assetMovements.length=Math.min(store.assetMovements.length,20000);
  addEvent(store,actor,'ASSET_'+action,pass,'Asset '+asset.assetTag+' '+action.toLowerCase().replaceAll('_',' ')+'. '+details,'',asset,zoneId);
}
function haversineMeters(lat1,lng1,lat2,lng2){const rad=n=>n*Math.PI/180,dLat=rad(lat2-lat1),dLng=rad(lng2-lng1),a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLng/2)**2;return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
function safeLabZone(zone){return{id:zone.id,name:zone.name,zoneId:zone.zoneId,centerLat:zone.centerLat,centerLng:zone.centerLng,radiusMeters:zone.radiusMeters,outsideCoordinates:zone.outsideCoordinates,status:zone.status};}
function safeComponent(store,component,viewer=null){const pass=component.holderPassToken?store.passes.find(p=>equal(p.token,component.holderPassToken)):null,own=viewer?.role!=='VISITOR'||pass?.visitorId===viewer.id,holder=own?(pass?.visitorName||store.users.find(u=>u.id===component.holderUserId)?.fullName||(component.holderUserId===adminUser.id?adminUsername:'')||''):'';return{id:component.id,tagCode:component.tagCode,name:component.name,category:component.category,zoneId:component.zoneId,zoneName:component.zoneName,usageStatus:component.usageStatus,approvalStatus:component.approvalStatus||'APPROVED',certificationStatus:component.certificationStatus||'VALID',certificationExpiresAt:component.certificationExpiresAt||null,calibrationStatus:component.calibrationStatus||'NOT_REQUIRED',calibrationDueAt:component.calibrationDueAt||null,condition:component.condition||'GOOD',holderName:holder,holderPassId:own?(pass?.id||component.holderPassId||null):null,holderUserId:viewer?.role==='VISITOR'?null:component.holderUserId||null,detectedAt:component.detectedAt||null,lastDetectedAt:component.lastDetectedAt||null};}
function resolveTrackingSubject(store,user,{passToken,passId,userId}){
  if(passToken){if(typeof passToken!=='string'||passToken.length<40||passToken.length>64)return null;const pass=store.passes.find(p=>equal(p.token,passToken));if(!pass||!passOwnerOrHost(pass,user))return null;return{key:'pass:'+pass.id,pass,user:null,name:pass.visitorName,passToken:pass.token};}
  if(passId){const pass=store.passes.find(p=>p.id===passId);if(!pass||!['ADMIN','SECURITY'].includes(user.role)&&!(user.role==='EMPLOYEE'&&pass.hostId===user.id)&&!(user.role==='VISITOR'&&pass.visitorId===user.id))return null;return{key:'pass:'+pass.id,pass,user:null,name:pass.visitorName,passToken:pass.token};}
  if(userId){if(!['ADMIN','SECURITY','EMPLOYEE'].includes(user.role)||(!['ADMIN','SECURITY'].includes(user.role)&&userId!==user.id))return null;const target=store.users.find(x=>x.id===userId&&x.status==='ACTIVE'&&x.role!=='VISITOR')||(userId===adminUser.id?adminUser:null);return target?{key:'user:'+target.id,pass:null,user:target,name:target.fullName,passToken:null}:null;}
  return null;
}
function componentBelongsTo(component,subject){return subject.pass?component.holderPassToken===subject.passToken||component.holderPassId===subject.pass.id:component.holderUserId===subject.user?.id;}
async function sessionUser(req) {
  const id = cookies(req).sid, session = id && sessions.get(id);
  if (!session) return null;
  if (session.expires <= Date.now()) { sessions.delete(id); return null; }
  session.lastSeenAt = new Date().toISOString();
  session.expires = Date.now() + 30 * 60_000;
  if (session.userId === adminUser.id) return { ...adminUserView(), username: adminUsername, csrf: session.csrf, loginAt: session.createdAt, lastSeenAt: session.lastSeenAt };
  const store = await loadStore(), user = store.users.find(u => u.id === session.userId);
  if (!user || user.status !== 'ACTIVE') { sessions.delete(id); return null; }
  return { ...publicUser(user), csrf: session.csrf, loginAt: session.createdAt, lastSeenAt: session.lastSeenAt };
}
function createSession(res, user) {
  const id = randomBytes(32).toString('base64url'), token = randomBytes(32).toString('base64url');
  const createdAt = new Date().toISOString();
  sessions.set(id, { userId: user.id, csrf: token, createdAt, lastSeenAt: createdAt, expires: Date.now() + 30 * 60_000 });
  res.setHeader('Set-Cookie', [cookie('sid', id), cookie('preauth', '', { maxAge: 0 })]);
  return { authenticated: true, user: publicUser(user), csrf: token, loginAt: createdAt };
}
async function requireUser(req, res, allowed = null) {
  const user = await sessionUser(req);
  if (!user) { json(res, 401, { error: 'Sign in required.' }); return null; }
  if (allowed && !allowed.includes(user.role)) { json(res, 403, { error: 'You do not have permission to do that.' }); return null; }
  return user;
}
const staffRoles = ['ADMIN', 'SECURITY', 'EMPLOYEE'];
const canSeePass = (p, user) => user.role === 'ADMIN' || user.role === 'SECURITY' || (user.role === 'EMPLOYEE' && p.hostId === user.id);
function safePassList(rows, user) { return rows.filter(p => canSeePass(p, user)).map(p => safePass(p)); }
async function expireDue() {
  await transact(store => {
    const now = Date.now();
    for (const p of store.passes) if (['ACTIVE', 'PENDING'].includes(p.status) && Date.parse(p.validTo) < now) {
      p.status = 'EXPIRED'; addEvent(store, null, 'PASS_EXPIRED', p, 'Pass expired before check-in.');
      if (p.visitorId) addNotification(store, p.visitorId, 'PASS_EXPIRED', 'Pass expired', 'Your visitor pass is no longer valid.', p.id);
      if (p.hostId) addNotification(store, p.hostId, 'PASS_EXPIRED', 'Hosted pass expired', 'A visitor pass for your visit expired.', p.id);
      addAlert(store, 'WARNING', 'Visitor pass expired', 'A visitor pass expired before check-in.', p.id);
    }
    for(const a of store.assets)if(a.status==='CHECKED_OUT'&&a.expectedReturnAt&&Date.parse(a.expectedReturnAt)<now&&!a.overdueAlertedAt){a.overdueAlertedAt=new Date(now).toISOString();addEvent(store,null,'ASSET_OVERDUE',null,'Equipment return time passed for '+a.assetTag+'.','',a,a.zoneId);addAlert(store,'WARNING','Equipment return overdue',a.name+' ('+a.assetTag+') is past its expected return time.',a.passId||null,a.id);}
  });
}
function passOwnerOrHost(p, user) { return p.visitorId === user.id || p.hostId === user.id; }
async function readStatic(res, file, type) {
  try { const value = await readFile(path.join(publicRoot, file)); headers(res); res.writeHead(200, { 'Content-Type': type }); res.end(value); }
  catch { json(res, 404, { error: 'Page not found.' }); }
}
function csvCell(value) { let v = String(value ?? ''); if (/^\s*[=+@-]/.test(v)) v = "'" + v; return '"' + v.replaceAll('"', '""') + '"'; }
function report(passes, period) {
  const now = new Date(), day = now.toISOString().slice(0, 10), month = day.slice(0, 7);
  const rows = passes.filter(p => period === 'monthly' ? p.validFrom?.slice(0, 7) === month : p.validFrom?.slice(0, 10) === day);
  const groups = key => Object.entries(rows.reduce((a, p) => { const name = p[key] || 'Other'; a[name] = (a[name] || 0) + 1; return a; }, {})).map(([name, count]) => ({ name, count })).sort((a,b) => b.count-a.count);
  return { period, totalVisitors: rows.length, checkedIn: rows.filter(p => p.status === 'CHECKED_IN').length, checkedOut: rows.filter(p => p.status === 'CHECKED_OUT').length, pending: rows.filter(p => p.status === 'PENDING').length, departments: groups('companyOrDept'), purposes: groups('purpose'), rows };
}
function sendCsv(res, passes) {
  const heads = ['Visitor', 'Phone', 'Email', 'Purpose', 'Host', 'Department', 'Visit start', 'Visit end', 'Status', 'Check-in', 'Check-out'];
  const lines = [heads.map(csvCell).join(','), ...passes.map(p => [p.visitorName,p.visitorPhone,p.visitorEmail,p.purpose,p.hostName,p.companyOrDept,p.validFrom,p.validTo,p.status,p.checkedInAt,p.checkedOutAt].map(csvCell).join(','))];
  headers(res); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="smart-campus-visitor-report.csv"'); res.writeHead(200); res.end(lines.join(String.fromCharCode(13,10)));
}
async function app(req, res) {
  try {
    if (production && req.headers['x-forwarded-proto'] !== 'https') return json(res, 400, { error: 'HTTPS is required.' });
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')), route = url.pathname, method = req.method;
    if (method === 'GET' && route === '/') return readStatic(res, 'index.html', 'text/html; charset=utf-8');
    if (method === 'GET' && route === '/visitor.html') return readStatic(res, 'visitor.html', 'text/html; charset=utf-8');
    if (method === 'GET' && (route === '/staff-login.html' || route === '/login.html')) return readStatic(res, 'staff-login.html', 'text/html; charset=utf-8');
    if (method === 'GET' && (route === '/admin.html' || route === '/staff.html')) {
      const user = await sessionUser(req);
      if (!user) { res.writeHead(302, { Location: '/staff-login.html', 'Cache-Control': 'no-store' }); res.end(); return; }
      if (!staffRoles.includes(user.role)) { res.writeHead(302, { Location: '/visitor.html', 'Cache-Control': 'no-store' }); res.end(); return; }
      return readStatic(res, 'admin.html', 'text/html; charset=utf-8');
    }
    const staticFiles = { '/styles.css': ['styles.css','text/css; charset=utf-8'], '/visitor.js': ['visitor.js','text/javascript; charset=utf-8'], '/staff.js': ['staff.js','text/javascript; charset=utf-8'], '/staff-login.js': ['staff-login.js','text/javascript; charset=utf-8'] };
    if (method === 'GET' && staticFiles[route]) return readStatic(res, ...staticFiles[route]);
    if (method === 'GET' && route === '/api/csrf') {
      const user = await sessionUser(req);
      if (user) return json(res, 200, { csrf: user.csrf, authenticated: true, user: { id:user.id, fullName:user.fullName, email:user.email, role:user.role, department:user.department || '' } });
      let id = cookies(req).preauth, entry = id && preauth.get(id);
      if (!entry || entry.expires <= Date.now()) { id = randomBytes(24).toString('base64url'); entry = { token:randomBytes(32).toString('base64url'), expires:Date.now()+600000 }; preauth.set(id, entry); res.setHeader('Set-Cookie', cookie('preauth',id,{maxAge:600})); }
      return json(res, 200, { csrf:entry.token, authenticated:false });
    }
    if (method === 'GET' && route === '/api/session') {
      const user = await sessionUser(req); return json(res, 200, { authenticated:!!user, user:user ? { id:user.id, fullName:user.fullName, email:user.email, role:user.role, department:user.department || '' } : null, csrf:user?.csrf || null, loginAt:user?.loginAt || null, lastSeenAt:user?.lastSeenAt || null });
    }
    if(route==='/api/notifications'||route.startsWith('/api/tracking/')||route.startsWith('/api/components')){
      const user=await requireUser(req,res);if(!user)return;
      if(method!=='GET'&&!csrf(req,res,user))return;
      if(method==='GET'&&route==='/api/notifications'){
        const store=await loadStore(),rows=store.notifications.filter(n=>n.recipient===user.id||(['ADMIN','SECURITY'].includes(user.role)&&n.recipient==='role:'+user.role));return json(res,200,rows.slice(0,200));
      }
      if(method==='GET'&&route==='/api/tracking/zones'){const store=await loadStore();return json(res,200,store.labZones.map(safeLabZone));}
      if(method==='POST'&&route==='/api/tracking/zones'){
        if(user.role!=='ADMIN')return json(res,403,{error:'Administrator access is required.'});
        const data=await body(req),name=field(data.name,60),zoneId=field(data.zoneId,80),centerLat=data.centerLat,centerLng=data.centerLng,radiusMeters=data.radiusMeters;
        if(!name||!zoneId||!Number.isFinite(centerLat)||Math.abs(centerLat)>90||!Number.isFinite(centerLng)||Math.abs(centerLng)>180||!Number.isFinite(radiusMeters)||radiusMeters<10||radiusMeters>2000)return json(res,400,{error:'Provide a name, campus zone, valid center coordinates, and radius from 10 to 2,000 meters.'});
        const created=await transact(store=>{if(!store.zones.some(z=>z.id===zoneId&&z.status==='ACTIVE'))return null;const id=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);if(!id||store.labZones.some(z=>z.id===id))return null;const distance=radiusMeters*1.5,outsideCoordinates={lat:Math.max(-90,Math.min(90,centerLat+distance/111132)),lng:Math.max(-180,Math.min(180,centerLng+distance/(111320*Math.max(.1,Math.cos(centerLat*Math.PI/180)))))};const zone={id,name,zoneId,centerLat,centerLng,radiusMeters,outsideCoordinates,status:'ACTIVE',createdAt:new Date().toISOString()};store.labZones.push(zone);addEvent(store,user,'LAB_GEOFENCE_CREATED',null,'Created lab geofence '+name+'.','',null,zoneId);return safeLabZone(zone);});
        return created?json(res,201,created):json(res,409,{error:'The campus zone is inactive or a geofence with that name already exists.'});
      }
      if(method==='GET'&&route==='/api/components'){const store=await loadStore();return json(res,200,store.components.map(c=>safeComponent(store,c,user)));}
      const pathMatch=route.match(/^\/api\/tracking\/path\/([^/]+)$/);
      if(method==='GET'&&pathMatch){
        let key;try{key=decodeURIComponent(pathMatch[1]);}catch{return json(res,400,{error:'Invalid tracking subject.'});}
        let subject=null;if(key.startsWith('user:'))subject=resolveTrackingSubject(await loadStore(),user,{userId:key.slice(5)});else {const store=await loadStore();subject=resolveTrackingSubject(store,user,key.startsWith('passId:')?{passId:key.slice(7)}:{passToken:key});}
        if(!subject)return json(res,404,{error:'Tracking record was not found or you do not have access.'});
        const store=await loadStore(),trail=store.gpsTrail.filter(p=>subject.pass?p.passToken===subject.passToken:p.userId===subject.user.id).slice(0,1000).reverse(),geofence=store.labZones.find(z=>z.id===trail.at(-1)?.geofenceId&&z.status==='ACTIVE')||store.labZones.find(z=>z.status==='ACTIVE'),components=store.components.filter(c=>componentBelongsTo(c,subject)).map(c=>safeComponent(store,c,user));
        const visibleTrail=trail.map(({passToken,...point})=>point);return json(res,200,{subject:{id:subject.pass?.id||subject.user?.id,name:subject.name,type:subject.pass?'VISITOR_PASS':'STAFF_USER',status:subject.pass?.status||subject.user?.status},zone:geofence?safeLabZone(geofence):null,current:visibleTrail.at(-1)||null,currentZoneStatus:visibleTrail.at(-1)?.zoneStatus||'NO_LOCATION',trail:visibleTrail,components});
      }
      if(method==='POST'&&route==='/api/tracking/gps'){
        if(!limit(req,'gps-tracking:'+user.id,30,60000))return json(res,429,{error:'Location update limit reached. Wait a minute and try again.'});
        const data=await body(req),lat=data.lat,lng=data.lng,accuracy=data.accuracy===undefined?null:data.accuracy,tags=Array.isArray(data.detectedComponentTags)?[...new Set(data.detectedComponentTags)]:[],source=data.source==='SIMULATED'?'SIMULATED':'GPS',consentRequested=data.locationConsent===true;
        if(!Number.isFinite(lat)||lat < -90||lat > 90||!Number.isFinite(lng)||lng < -180||lng > 180||accuracy!==null&&(!Number.isFinite(accuracy)||accuracy<0||accuracy>10000)||!Array.isArray(data.detectedComponentTags||[])||tags.length>20||tags.some(t=>typeof t!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/.test(t)))return json(res,400,{error:'Provide valid GPS coordinates, accuracy, and up to 20 valid component tags.'});
        const geofenceId=field(data.geofenceId,80),tagNames=tags.map(t=>t.toUpperCase());
        const result=await transact(store=>{
          const subject=resolveTrackingSubject(store,user,{passToken:field(data.passToken,64),passId:field(data.passId,80),userId:field(data.userId,80)});if(!subject)return{status:403,error:'Choose a pass or user you are allowed to track.'};if(source==='GPS'&&(subject.pass?subject.pass.visitorId!==user.id:subject.user?.id!==user.id))return{status:403,error:'A person must start GPS sharing from their own signed-in account.'};
          const now=Date.now();if(subject.pass){const status=subject.pass.status,hasConsent=!!subject.pass.locationConsentAt||(source==='GPS'&&consentRequested&&subject.pass.visitorId===user.id),validStatus=status==='CHECKED_IN'||(['PENDING','PRE_REGISTERED','ACTIVE'].includes(status)&&(hasConsent||source==='SIMULATED'));if(!validStatus||source==='GPS'&&!hasConsent||Date.parse(subject.pass.validFrom)>now||Date.parse(subject.pass.validTo)<now)return{status:409,error:'Tracking requires a current pass. Real GPS requires the visitor to consent; issued passes can be tracked only during the booked slot.'};}
          const zone=store.labZones.find(z=>z.id===(geofenceId||store.labZones.find(x=>x.status==='ACTIVE')?.id)&&z.status==='ACTIVE');if(!zone)return{status:404,error:'No active lab geofence was found.'};
          if(subject.pass){const zones=['PENDING','PRE_REGISTERED'].includes(subject.pass.status)?subject.pass.requestedZoneIds:subject.pass.approvedZoneIds;if(!zones?.includes(zone.zoneId))return{status:403,error:'This pass did not request or receive access to the selected lab zone.'};}
          const distanceMeters=Math.round(haversineMeters(lat,lng,zone.centerLat,zone.centerLng)*10)/10,inside=distanceMeters<=zone.radiusMeters,recordedAt=new Date().toISOString(),previous=store.gpsTrail.find(p=>subject.pass?p.passToken===subject.passToken:p.userId===subject.user.id),point={id:randomId(12),visitorId:subject.pass?.visitorId||null,userId:subject.user?.id||null,passToken:subject.passToken,geofenceId:zone.id,lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6)),accuracy:accuracy===null?null:Math.round(accuracy),distanceMeters,zoneStatus:inside?'INSIDE':'OUTSIDE',source,recordedAt};if(subject.pass&&source==='GPS'&&consentRequested&&!subject.pass.locationConsentAt){subject.pass.locationConsentAt=recordedAt;addEvent(store,user,'VISITOR_LOCATION_CONSENT',subject.pass,'Visitor started optional GPS sharing for this visit.');}store.gpsTrail.unshift(point);store.gpsTrail.length=Math.min(store.gpsTrail.length,50000);
          const related=store.components.filter(c=>componentBelongsTo(c,subject));
          for(const tag of tagNames){const component=store.components.find(c=>c.tagCode.toUpperCase()===tag);if(!component||component.zoneId!==zone.zoneId)continue;const assignedElsewhere=!componentBelongsTo(component,subject)&&(component.holderPassToken||component.holderPassId||component.holderUserId);if(assignedElsewhere)continue;if(inside){const auditComponent={id:component.id,assetTag:component.tagCode};const wasExited=component.usageStatus==='EXITED_LAB';component.usageStatus='IN_USE';component.holderPassToken=subject.passToken;component.holderPassId=subject.pass?.id||null;component.holderUserId=subject.user?.id||null;component.lastDetectedAt=recordedAt;component.detectedAt=component.detectedAt||recordedAt;if(wasExited){store.componentEvents.unshift({id:randomId(12),componentId:component.id,tagCode:component.tagCode,name:component.name,zone:component.zoneName,holderPassToken:subject.passToken,holderUserId:subject.user?.id||null,usageStatus:'IN_USE',action:'RETURNED_TO_LAB',detectedAt:recordedAt});addEvent(store,user,'COMPONENT_RETURNED',subject.pass,'Component '+component.name+' ('+component.tagCode+') was detected back inside '+component.zoneName+'.','',auditComponent,zone.zoneId);}}else if(!component.holderPassToken&&!component.holderPassId&&!component.holderUserId){component.holderPassToken=subject.passToken;component.holderPassId=subject.pass?.id||null;component.holderUserId=subject.user?.id||null;component.usageStatus='IN_USE';component.detectedAt=recordedAt;component.lastDetectedAt=recordedAt;}}
          const candidates=store.components.filter(c=>componentBelongsTo(c,subject)||tagNames.includes(c.tagCode.toUpperCase())&&!c.holderPassToken&&!c.holderPassId&&!c.holderUserId);let alerts=[];
          if(!inside){for(const component of candidates){if(component.zoneId!==zone.zoneId||component.usageStatus==='EXITED_LAB'||!componentBelongsTo(component,subject))continue;component.usageStatus='EXITED_LAB';component.lastDetectedAt=recordedAt;const passLabel=subject.pass?safePass(subject.pass).passCode:'staff account '+subject.user.id,details='BLOCKED / ANOMALY: unauthorized lab exit. '+subject.name+' ('+passLabel+') left '+zone.name+' with '+component.name+' ('+component.tagCode+') at '+recordedAt+'.';store.componentEvents.unshift({id:randomId(12),componentId:component.id,tagCode:component.tagCode,name:component.name,zone:component.zoneName,holderPassToken:subject.passToken,holderUserId:subject.user?.id||null,usageStatus:'EXITED_LAB',action:'EXITED_LAB',detectedAt:recordedAt,lat:point.lat,lng:point.lng});addEvent(store,user,'COMPONENT_EXIT_BLOCKED',subject.pass,details,req.socket.remoteAddress,{id:component.id,assetTag:component.tagCode},zone.zoneId);addAlert(store,'CRITICAL','Unauthorized lab component exit',details,subject.pass?.id||null,component.id);addNotification(store,'role:ADMIN','LAB_COMPONENT_EXIT','Unauthorized lab component exit',details,subject.pass?.id||null);alerts.push({componentId:component.id,tagCode:component.tagCode,name:component.name,personName:subject.name,passCode:subject.pass?safePass(subject.pass).passCode:'',detectedAt:recordedAt});}}
          if(store.componentEvents.length>20000)store.componentEvents.length=20000;
          const exited=alerts.length>0,leaving=previous?.zoneStatus==='INSIDE'&&!inside;return{status:200,point:{...point,passToken:undefined},zone:safeLabZone(zone),subject:{name:subject.name,type:subject.pass?'VISITOR_PASS':'STAFF_USER'},components:store.components.filter(c=>componentBelongsTo(c,subject)||tagNames.includes(c.tagCode.toUpperCase())).map(c=>safeComponent(store,c,user)),alerts,leaving,componentExitDetected:exited};
        });
        return result.status===200?json(res,200,result):json(res,result.status,{error:result.error});
      }
      if(method==='POST'&&route==='/api/components/detect'){
        if(!limit(req,'component-detection:'+user.id,60,60000))return json(res,429,{error:'Component scan limit reached. Wait a minute and try again.'});
        const data=await body(req),action=field(data.action,24),componentId=field(data.componentId,80),tagCode=field(data.tagCode,32);
        if(!['START_USE','STOP_USE','DETECT_NEARBY','RETURN_TO_LAB'].includes(action)||(!componentId&&!tagCode))return json(res,400,{error:'Choose a component and a valid action.'});
        const result=await transact(store=>{const subject=resolveTrackingSubject(store,user,{passToken:field(data.passToken,64),passId:field(data.passId,80),userId:field(data.userId,80)});if(!subject)return{status:403,error:'Choose a pass or user you are allowed to update.'};const now=Date.now();if(subject.pass&&(!['ACTIVE','CHECKED_IN'].includes(subject.pass.status)||Date.parse(subject.pass.validFrom)>now||Date.parse(subject.pass.validTo)<now))return{status:409,error:'Component assignment requires an approved, current visitor pass.'};const component=store.components.find(c=>componentId?c.id===componentId:c.tagCode.toUpperCase()===tagCode.toUpperCase());if(!component)return{status:404,error:'Lab component was not found.'};if(subject.pass&&!subject.pass.approvedZoneIds?.includes(component.zoneId))return{status:403,error:'The visitor pass is not approved for this lab zone.'};if(user.role==='VISITOR'&&component.approvalStatus==='SUPERVISED_ONLY')return{status:403,error:'This item requires staff supervision and cannot be assigned from the visitor page.'};if(['START_USE','DETECT_NEARBY'].includes(action)){if(!['IDLE','RETURNED'].includes(component.usageStatus)&&!componentBelongsTo(component,subject))return{status:409,error:'This component is already assigned to another active user.'};if(component.approvalStatus==='RETIRED'||component.approvalStatus==='BLOCKED'||component.condition!=='GOOD')return{status:409,error:'This component is not approved for use or is not in good condition.'};const certExpiry=component.certificationExpiresAt?Date.parse(component.certificationExpiresAt):null,calibrationDue=component.calibrationDueAt?Date.parse(component.calibrationDueAt):null;if(component.certificationStatus!=='VALID'||certExpiry!==null&&(!Number.isFinite(certExpiry)||certExpiry<now))return{status:409,error:'Required safety certification is missing or expired.'};if(!['CURRENT','NOT_REQUIRED'].includes(component.calibrationStatus)||calibrationDue!==null&&(!Number.isFinite(calibrationDue)||calibrationDue<now))return{status:409,error:'Component calibration is overdue or invalid.'};const last=store.gpsTrail.find(p=>subject.pass?p.passToken===subject.passToken:p.userId===subject.user.id);if(!last||last.zoneStatus!=='INSIDE'||last.geofenceId!==store.labZones.find(z=>z.zoneId===component.zoneId&&z.status==='ACTIVE')?.id)return{status:409,error:'Record an inside step in this component’s lab geofence before assigning it.'};}if(action==='START_USE'||action==='DETECT_NEARBY'){component.usageStatus='IN_USE';component.holderPassToken=subject.passToken;component.holderPassId=subject.pass?.id||null;component.holderUserId=subject.user?.id||null;component.detectedAt=new Date().toISOString();component.lastDetectedAt=component.detectedAt;}else if(action==='STOP_USE'){if(!componentBelongsTo(component,subject))return{status:403,error:'Only the current holder can stop using this component.'};component.usageStatus='IDLE';component.lastDetectedAt=new Date().toISOString();}else{if(!componentBelongsTo(component,subject))return{status:403,error:'Only the current holder can return this component.'};const last=store.gpsTrail.find(p=>subject.pass?p.passToken===subject.passToken:p.userId===subject.user.id);if(last&&last.zoneStatus!=='INSIDE')return{status:409,error:'The component can only be returned while the user is inside its lab geofence.'};component.usageStatus='RETURNED';component.holderPassToken=null;component.holderPassId=null;component.holderUserId=null;component.lastDetectedAt=new Date().toISOString();}
          const stamp=new Date().toISOString(),holderPass=subject.pass,details='Component '+component.name+' ('+component.tagCode+') action '+action+' by '+subject.name+'.',componentLog={id:randomId(12),componentId:component.id,tagCode:component.tagCode,name:component.name,zone:component.zoneName,holderPassToken:subject.passToken,holderUserId:subject.user?.id||null,usageStatus:component.usageStatus,action,detectedAt:stamp};store.componentEvents.unshift(componentLog);if(store.componentEvents.length>20000)store.componentEvents.length=20000;addEvent(store,user,'COMPONENT_'+action,holderPass,details,req.socket.remoteAddress,{id:component.id,assetTag:component.tagCode},component.zoneId);return{status:200,component:safeComponent(store,component,user),event:{action,detectedAt:stamp}};});
        return result.status===200?json(res,200,result):json(res,result.status,{error:result.error});
      }
      return json(res,404,{error:'Not found.'});
    }
    if (method === 'POST' && route === '/api/visitor/register') {
      if (!limit(req, 'visitor-register', 20, 3600000) || !preauthCsrf(req,res)) return res.headersSent ? undefined : json(res,429,{error:'Registration limit reached for this network. Please try again later.'});
      const data = await body(req), fullName = field(data.fullName,100), phone = field(data.phone,24), email = field(data.email,254)?.toLowerCase();
      if (!fullName || !phone || !/^[+0-9() -]{7,24}$/.test(phone) || !validEmail(email) || typeof data.password !== 'string' || Buffer.byteLength(data.password)<14 || Buffer.byteLength(data.password)>128) return json(res,400,{error:'Check details and use a password of at least 14 characters.'});
      const emailKey=digest(email).toString('hex').slice(0,24);
      if(!limit(req,'visitor-register-email:'+emailKey,5,3600000))return json(res,429,{error:'Too many registration attempts for this email. Please try again later.'});
      const hashed = await passwordRecord(data.password);
      const user = await transact(store => {
        if (store.users.some(x=>x.email===email)) return null;
        const created = { id:randomId(), fullName, phone, email, role:'VISITOR', department:'', status:'ACTIVE', createdAt:new Date().toISOString(), ...hashed };
        store.users.push(created); addEvent(store,created,'VISITOR_REGISTERED',null,'Visitor account registered.'); return publicUser(created);
      });
      if (!user) return json(res,409,{error:'An account already exists for this email.'});
      await transact(store=>addEvent(store,user,'LOGIN',null,'A new device session started after account registration.'));
      return json(res,201,createSession(res,user));
    }
    if (method === 'POST' && (route === '/api/visitor/login' || route === '/api/staff/login')) {
      const visitorLogin = route === '/api/visitor/login', loginKind = visitorLogin ? 'visitor-login' : 'staff-login';
      if (!limit(req,loginKind,8,300000)) return json(res,429,{error:'Too many sign-in attempts. Try again later.'});
      if (!preauthCsrf(req,res)) return;
      const data=await body(req);
      if (typeof data.username!=='string'||typeof data.password!=='string'||data.username.length>254||Buffer.byteLength(data.password)>128) return json(res,400,{error:'Invalid sign-in details.'});
      const accountKey=digest(data.username.trim().toLowerCase()).toString('hex').slice(0,24);
      if(!limit(req,loginKind+':account:'+accountKey,8,300000))return json(res,429,{error:'Too many sign-in attempts. Try again later.'});
      const store=await loadStore(); let user=null,valid=false;
      if (!visitorLogin && equal(data.username,adminUsername)) {
        valid=timingSafeEqual(await scrypt(data.password,adminSalt,64),adminHash); if(valid)user=adminUser;
      } else {
        const found=store.users.find(x=>x.email===data.username.trim().toLowerCase()&&x.status==='ACTIVE'&&(visitorLogin?x.role==='VISITOR':['EMPLOYEE','SECURITY'].includes(x.role)));
        if(found){valid=await passwordMatches(data.password,found);if(valid)user=found;} else await scrypt(data.password,adminSalt,64);
      }
      if(!valid||!user)return json(res,401,{error:'Username or password is incorrect.'});
      const now=Date.now();for(const [sid,s] of sessions)if(s.expires<=now)sessions.delete(sid);
      if([...sessions.values()].filter(s=>s.userId===user.id).length>=5)return json(res,429,{error:'This account already has five active device sessions. Sign out on another device and try again.'});
      await transact(store=>addEvent(store,user,'LOGIN',null,'A new device session started.'));
      preauth.delete(cookies(req).preauth); return json(res,200,createSession(res,user));
    }
    if (method==='POST'&&route==='/api/logout') {
      const user=await requireUser(req,res);if(!user)return;if(!csrf(req,res,user))return;
      const session=sessions.get(cookies(req).sid),duration=session?Math.max(0,Math.floor((Date.now()-Date.parse(session.createdAt))/1000)):0;
      await transact(store=>addEvent(store,user,'LOGOUT',null,'Device session ended after '+duration+' seconds.'));
      sessions.delete(cookies(req).sid);res.setHeader('Set-Cookie',cookie('sid','',{maxAge:0}));return json(res,200,{ok:true,sessionDurationSeconds:duration});
    }
    if (route.startsWith('/api/visitor/')) {
      const user=await requireUser(req,res,['VISITOR']);if(!user)return;
      if(method!=='GET'&&!csrf(req,res,user))return;
      if(method==='GET'&&route==='/api/visitor/hosts'){
        const store=await loadStore(),hosts=[adminUserView(),...store.users.filter(x=>['EMPLOYEE','SECURITY'].includes(x.role)&&x.status==='ACTIVE').map(publicUser)];
        return json(res,200,hosts.map(h=>({id:h.id,name:h.fullName,department:h.department||'Campus Administration',role:h.role})));
      }
      if(method==='GET'&&route==='/api/visitor/zones'){const store=await loadStore();return json(res,200,store.zones.filter(z=>z.status==='ACTIVE').map(({id,name})=>({id,name})));}
      if(method==='GET'&&route==='/api/visitor/passes'){await expireDue();const store=await loadStore();return json(res,200,store.passes.filter(p=>p.visitorId===user.id).map(p=>safePass(p,true)));}
      if(method==='GET'&&route==='/api/visitor/notifications'){const store=await loadStore();return json(res,200,store.notifications.filter(n=>n.recipient===user.id).slice(0,100));}
      if(method==='POST'&&route==='/api/visitor/passes'){
        if(!limit(req,'visitor-request:'+user.id,10,3600000))return json(res,429,{error:'Too many pass requests. Try again later.'});
        const data=await body(req),purpose=field(data.purpose,40),hostId=field(data.hostId,80),requestedZoneIds=Array.isArray(data.zoneIds)?[...new Set(data.zoneIds.filter(z=>typeof z==='string'&&z.length<=80))]:(field(data.zoneId,80)?[field(data.zoneId,80)]:['reception']),dept=field(data.companyOrDept||'',120)||'',when=field(data.visitAt,32),duration=Number(data.durationMinutes),from=when?new Date(when):new Date(NaN),shareLocation=data.locationConsent===true;
        if(!purposes.has(purpose)||!hostId||requestedZoneIds.length<1||requestedZoneIds.length>8||!Number.isFinite(from.getTime())||!Number.isInteger(duration)||duration<30||duration>720||duration%30!==0||from.getTime()<Date.now()-300000||from.getTime()>Date.now()+90*86400000)return json(res,400,{error:'Choose a host, one to eight zones, a purpose, valid date, and visit length of 30 minutes to 12 hours.'});
        const created=await transact(store=>{
          const requestedZones=requestedZoneIds.map(id=>store.zones.find(z=>z.id===id&&z.status==='ACTIVE'));if(requestedZones.some(z=>!z))return null;const zone=requestedZones[0];
          const host=hostId===adminUser.id?adminUser:store.users.find(x=>x.id===hostId&&['EMPLOYEE','SECURITY'].includes(x.role)&&x.status==='ACTIVE');
          if(!host)return null;
          let token;do{token=randomBytes(32).toString('base64url');}while(store.passes.some(p=>p.token===token));
          const issuedAt=new Date().toISOString();let passCode;do{const value=randomBytes(8).toString('hex').toUpperCase();passCode='PASS-'+issuedAt.slice(0,4)+'-'+value.match(/.{4}/g).join('-');}while(store.passes.some(p=>safePass(p).passCode===passCode));
          const pass={id:randomId(10),passCode,token,visitorId:user.id,visitorName:user.fullName,visitorPhone:user.phone,visitorEmail:user.email,hostId:host.id,hostName:host.fullName,purpose,companyOrDept:dept,zoneId:zone.id,zoneName:zone.name,zoneNames:requestedZones.map(z=>z.name).join(', '),requestedZoneIds:requestedZones.map(z=>z.id),approvedZoneIds:[],currentZoneId:null,currentZoneName:'',lastZoneAt:null,validFrom:from.toISOString(),validTo:new Date(from.getTime()+duration*60000).toISOString(),status:'PENDING',createdAt:issuedAt,checkedInAt:null,checkedOutAt:null,locationConsentAt:shareLocation?issuedAt:null};
          store.passes.unshift(pass);addEvent(store,user,'PASS_REQUESTED',pass,'Visitor requested a campus pass.');if(shareLocation)addEvent(store,user,'VISITOR_LOCATION_CONSENT',pass,'Visitor consented to optional GPS sharing for this booked visit.');
          addNotification(store,host.id,'APPROVAL_REQUEST','New visitor request',user.fullName+' requested a visit for '+purpose+'.',pass.id);
          addNotification(store,'role:ADMIN','APPROVAL_REQUEST','New visitor request',user.fullName+' requested to meet '+host.fullName+'.',pass.id);
          addNotification(store,user.id,'PASS_REQUESTED','Request received','Your visitor pass request is pending approval.',pass.id);
          return safePass(pass,true);
        });
        return created?json(res,201,created):json(res,400,{error:'Select an active host and access zone.'});
      }
      const match=route.match(/^\/api\/visitor\/notifications\/([a-f0-9]+)\/read$/);
      if(method==='POST'&&match){const ok=await transact(store=>{const n=store.notifications.find(x=>x.id===match[1]&&x.recipient===user.id);if(!n)return false;n.readAt=new Date().toISOString();return true;});return json(res,ok?200:404,{ok});}
      return json(res,404,{error:'Not found.'});
    }
    if (route.startsWith('/api/staff/')) {
      const user=await requireUser(req,res,staffRoles);if(!user)return;
      if(!limit(req,'staff-api:'+user.id,240,60000))return json(res,429,{error:'Slow down and try again.'});
      if(method==='POST'&&['/api/staff/scan','/api/staff/verify-pass'].includes(route)&&!limit(req,'staff-scan:'+user.id,40,60000))return json(res,429,{error:'Scan limit reached. Wait a minute and try again.'});
      if(method!=='GET'&&!csrf(req,res,user))return;
      if(method==='GET'&&['/api/staff/alerts','/api/staff/audit','/api/staff/reports.csv'].includes(route)&&!['ADMIN','SECURITY'].includes(user.role))return json(res,403,{error:'You do not have permission to view this information.'});
      if(route==='/api/staff/users'&&user.role!=='ADMIN')return json(res,403,{error:'Administrator access is required.'});
      if(method==='POST'&&route==='/api/staff/scan'&&!['ADMIN','SECURITY'].includes(user.role))return json(res,403,{error:'Security or administrator access is required.'});
      if(method==='GET'&&route==='/api/staff/zones'){const store=await loadStore();return json(res,200,store.zones);}
      if(method==='POST'&&route==='/api/staff/zones'){
        if(user.role!=='ADMIN')return json(res,403,{error:'Administrator access is required.'});
        const data=await body(req),name=field(data.name,60);if(!name)return json(res,400,{error:'Enter a zone name.'});
        const id=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);if(!id)return json(res,400,{error:'Enter a valid zone name.'});
        const zone=await transact(store=>{if(store.zones.some(z=>z.id===id||z.name.toLowerCase()===name.toLowerCase()))return null;const z={id,name,status:'ACTIVE',createdAt:new Date().toISOString()};store.zones.push(z);addEvent(store,user,'ZONE_CREATED',null,'Created access zone '+name+'.');return z;});
        return zone?json(res,201,zone):json(res,409,{error:'A zone with that name already exists.'});
      }
      if(method==='GET'&&route==='/api/staff/assets'){
        await expireDue();const store=await loadStore();return json(res,200,store.assets.map(a=>safeAsset(a,user.role==='ADMIN')));
      }
      if(method==='GET'&&route==='/api/staff/assets/movements'){
        if(!['ADMIN','SECURITY'].includes(user.role))return json(res,403,{error:'Administrator or security access is required.'});
        const store=await loadStore();return json(res,200,store.assetMovements.slice(0,300));
      }
      if(method==='POST'&&route==='/api/staff/assets'){
        if(user.role!=='ADMIN')return json(res,403,{error:'Administrator access is required to add equipment.'});
        const data=await body(req),name=field(data.name,100),assetTag=field(data.assetTag,40),category=field(data.category,60),description=field(data.description||'',300)||'',zoneId=field(data.zoneId,80);
        if(!name||!assetTag||!/^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$/.test(assetTag)||!category||!zoneId)return json(res,400,{error:'Enter an equipment name, valid asset tag, category, and zone.'});
        const asset=await transact(store=>{const zone=store.zones.find(z=>z.id===zoneId&&z.status==='ACTIVE');if(!zone||store.assets.some(a=>a.assetTag.toLowerCase()===assetTag.toLowerCase()))return null;let token;do{token=randomBytes(32).toString('base64url');}while(store.assets.some(a=>a.token===token)||store.passes.some(p=>p.token===token));const a={id:randomId(10),token,assetTag,name,category,description,zoneId:zone.id,zoneName:zone.name,status:'AVAILABLE',condition:'GOOD',conditionNote:'',holderName:'',holderType:'',passId:null,createdAt:new Date().toISOString(),lastUsedAt:null,checkedOutAt:null,expectedReturnAt:null,returnedAt:null};store.assets.unshift(a);addEvent(store,user,'ASSET_CREATED',null,'Added equipment '+assetTag+'.','',a,zoneId);return a;});
        return asset?json(res,201,safeAsset(asset,true)):json(res,409,{error:'That asset tag already exists or the selected zone is inactive.'});
      }
      const conditionMatch=route.match(/^\/api\/staff\/assets\/([a-zA-Z0-9_-]+)\/condition$/);
      if(method==='POST'&&conditionMatch&&['ADMIN','SECURITY'].includes(user.role)){
        const data=await body(req),condition=field(data.condition,20),note=field(data.note||'',240)||'';
        if(!['GOOD','DAMAGED','MAINTENANCE','LOST'].includes(condition))return json(res,400,{error:'Choose a valid equipment condition.'});
        const result=await transact(store=>{const asset=store.assets.find(a=>a.id===conditionMatch[1]);if(!asset)return null;asset.condition=condition;asset.conditionNote=note;const pass=asset.passId?store.passes.find(p=>p.id===asset.passId):null;addEvent(store,user,'ASSET_CONDITION_UPDATED',pass,'Equipment '+asset.assetTag+' condition set to '+condition+'. '+note,'',asset,asset.zoneId);if(condition!=='GOOD')addAlert(store,condition==='MAINTENANCE'?'WARNING':'CRITICAL','Equipment condition: '+condition,asset.assetTag+' ('+asset.name+'): '+(note||condition.toLowerCase()+'.'),pass?.id||null,asset.id);return safeAsset(asset);});
        return result?json(res,200,result):json(res,404,{error:'Equipment not found.'});
      }
      if(method==='POST'&&route==='/api/staff/verify-pass'&&['ADMIN','SECURITY'].includes(user.role)){
        const data=await body(req),zoneId=field(data.zoneId,80)||'main-gate';if(typeof data.token!=='string'||!((data.token.length>=40&&data.token.length<=64)||/^(?:SC|PASS)-\d{4}(?:-[A-F0-9]{4}){4}$/i.test(data.token.trim())))return json(res,400,{error:'Scan a visitor QR or enter a valid pass code.'});
        const result=await transact(store=>{const zone=store.zones.find(z=>z.id===zoneId&&z.status==='ACTIVE');if(!zone)return{status:400,decision:'DENIED',reason:'Choose an active zone.'};const pass=passForCredential(store,data.token),now=Date.now();if(!pass)return{status:200,decision:'DENIED',reason:'Visitor pass not found.'};if(pass.status!=='CHECKED_IN'||Date.parse(pass.validFrom)>now||Date.parse(pass.validTo)<now)return{status:200,decision:'DENIED',reason:'Visitor must have a currently active, checked-in pass.'};if(!pass.approvedZoneIds?.includes(zoneId)){addEvent(store,user,'WRONG_ZONE_ACCESS',pass,'Visitor pass presented outside approved zones at '+zone.name+'.','',null,zoneId);const recent=store.alerts.some(a=>a.title==='Wrong-zone access attempt'&&a.passId===pass.id&&Date.now()-Date.parse(a.createdAt)<900000);if(!recent)addAlert(store,'CRITICAL','Wrong-zone access attempt',pass.visitorName+' presented a pass at '+zone.name+'.',pass.id);return{status:200,decision:'DENIED',reason:'Pass is not approved for '+zone.name+'.'};}pass.currentZoneId=zone.id;pass.currentZoneName=zone.name;pass.lastZoneAt=new Date().toISOString();addEvent(store,user,'ZONE_ACCESS_GRANTED',pass,'Visitor checkpoint scan verified current location at '+zone.name+'.','',null,zoneId);return{status:200,decision:'GRANTED',reason:'Visitor verified at '+zone.name+'.',pass:safePass(pass)};});
        return json(res,result.status,result);
      }
      if(method==='POST'&&route==='/api/staff/assets/checkout'){
        const data=await body(req),assetToken=data.assetToken,zoneId=field(data.zoneId,80)||'main-gate',when=field(data.expectedReturnAt,40),expected=when?new Date(when):new Date(NaN),now=Date.now();
        if(typeof assetToken!=='string'||assetToken.length<40||assetToken.length>64||!Number.isFinite(expected.getTime())||expected.getTime()<=now||expected.getTime()>now+365*86400000)return json(res,400,{error:'Scan an equipment QR and choose a return time within the next year.'});
        const result=await transact(store=>{const asset=store.assets.find(a=>equal(a.token,assetToken));if(!asset)return{status:404,error:'Equipment code not found.'};const zone=store.zones.find(z=>z.id===zoneId&&z.status==='ACTIVE');if(!zone)return{status:400,error:'Choose an active zone.'};if(asset.zoneId!==zoneId){addEvent(store,user,'ASSET_WRONG_ZONE',null,'Equipment '+asset.assetTag+' presented for checkout at '+zone.name+'; registered zone is '+asset.zoneName+'.','',asset,zoneId);addAlert(store,'CRITICAL','Wrong-zone equipment movement',asset.assetTag+' was presented outside '+asset.zoneName+'.',null,asset.id);return{status:403,error:'Equipment is registered to '+asset.zoneName+'.'};}if(asset.condition!=='GOOD')return{status:409,error:'Equipment is marked '+asset.condition.toLowerCase()+' and cannot be checked out.'};if(asset.status!=='AVAILABLE')return{status:409,error:'Equipment is not available for checkout.'};let pass=null,holderName=user.fullName,holderType='STAFF';if(data.passId){pass=store.passes.find(p=>p.id===data.passId);if(!pass||pass.status!=='CHECKED_IN'||Date.parse(pass.validFrom)>now||Date.parse(pass.validTo)<now)return{status:403,error:'Verify a currently checked-in visitor pass first.'};if(!pass.approvedZoneIds?.includes(zoneId)){addEvent(store,user,'WRONG_ZONE_ACCESS',pass,'Visitor attempted to check out equipment outside approved zones at '+zone.name+'.','',asset,zoneId);addAlert(store,'CRITICAL','Wrong-zone equipment checkout',pass.visitorName+' attempted to check out equipment at '+zone.name+'.',pass.id,asset.id);return{status:403,error:'Visitor pass is not approved for '+zone.name+'.'};}holderName=pass.visitorName;holderType='VISITOR';}else if(user.role==='VISITOR')return{status:403,error:'A verified checked-in visitor pass is required.'};asset.status='CHECKED_OUT';asset.holderName=holderName;asset.holderType=holderType;asset.passId=pass?.id||null;asset.checkedOutById=user.id;asset.checkedOutAt=new Date(now).toISOString();asset.lastUsedAt=asset.checkedOutAt;asset.expectedReturnAt=expected.toISOString();asset.returnedAt=null;asset.overdueAlertedAt=null;recordAssetMovement(store,user,asset,'CHECKED_OUT',zoneId,pass,'Expected return '+expected.toISOString()+'.');if(pass){pass.currentZoneId=zone.id;pass.currentZoneName=zone.name;pass.lastZoneAt=asset.checkedOutAt;addNotification(store,pass.visitorId,'ASSET_CHECKED_OUT','Equipment checked out',asset.name+' was assigned to your visit.',pass.id);addNotification(store,pass.hostId,'ASSET_CHECKED_OUT','Visitor has equipment',pass.visitorName+' checked out '+asset.name+'.',pass.id);}return{status:200,asset:safeAsset(asset)};});
        return result.status===200?json(res,200,result.asset):json(res,result.status,{error:result.error});
      }
      if(method==='POST'&&route==='/api/staff/assets/return'){
        const data=await body(req),assetToken=data.assetToken,zoneId=field(data.zoneId,80)||'main-gate';if(typeof assetToken!=='string'||assetToken.length<40||assetToken.length>64)return json(res,400,{error:'Scan an equipment QR to return it.'});
        const result=await transact(store=>{const asset=store.assets.find(a=>equal(a.token,assetToken));if(!asset)return{status:404,error:'Equipment code not found.'};const zone=store.zones.find(z=>z.id===zoneId&&z.status==='ACTIVE');if(!zone)return{status:400,error:'Choose an active zone.'};if(asset.status!=='CHECKED_OUT')return{status:409,error:'Equipment is not checked out.'};if(user.role==='EMPLOYEE'&&asset.checkedOutById!==user.id)return{status:403,error:'Employees can only return equipment checked out by their account.'};if(asset.zoneId!==zoneId){addEvent(store,user,'ASSET_WRONG_ZONE',null,'Equipment '+asset.assetTag+' return attempted at '+zone.name+'; registered zone is '+asset.zoneName+'.','',asset,zoneId);addAlert(store,'CRITICAL','Wrong-zone equipment return',asset.assetTag+' was presented for return outside '+asset.zoneName+'.',asset.passId||null,asset.id);return{status:403,error:'Return equipment at its registered zone: '+asset.zoneName+'.'};}const pass=asset.passId?store.passes.find(p=>p.id===asset.passId):null,returnedAsset={...asset},returnedAt=new Date().toISOString();returnedAsset.status='AVAILABLE';returnedAsset.returnedAt=returnedAt;recordAssetMovement(store,user,returnedAsset,'RETURNED',zoneId,pass);asset.status='AVAILABLE';asset.returnedAt=returnedAt;asset.holderName='';asset.holderType='';asset.passId=null;asset.expectedReturnAt=null;asset.checkedOutById=null;asset.overdueAlertedAt=null;const movement=store.assetMovements.find(m=>m.assetId===asset.id&&m.action==='CHECKED_OUT'&&!m.returnedAt);if(movement){movement.returnedAt=asset.returnedAt;movement.returnedBy=user.fullName;}if(pass)addNotification(store,pass.visitorId,'ASSET_RETURNED','Equipment returned',asset.name+' was returned.',pass.id);return{status:200,asset:safeAsset(asset)};});
        return result.status===200?json(res,200,result.asset):json(res,result.status,{error:result.error});
      }
      if(method==='GET'&&route==='/api/staff/dashboard'){
        await expireDue();const store=await loadStore(),day=new Date().toISOString().slice(0,10),visible=store.passes.filter(p=>canSeePass(p,user)),todayRows=visible.filter(p=>p.validFrom.slice(0,10)===day),inside=visible.filter(p=>p.status==='CHECKED_IN'),pending=visible.filter(p=>p.status==='PENDING'&&(user.role==='ADMIN'||p.hostId===user.id)),checkedOutAssets=store.assets.filter(a=>a.status==='CHECKED_OUT');
        const deniedToday=store.events.filter(e=>e.type==='ACCESS_DENIED'&&e.createdAt.slice(0,10)===day).length;
        const unusedBefore=Date.now()-30*86400000,equipmentUnused=store.assets.filter(a=>a.status==='AVAILABLE'&&Date.parse(a.lastUsedAt||a.createdAt)<unusedBefore).length;
        return json(res,200,{todayVisitors:todayRows.length,occupancy:inside.length,checkedOut:visible.filter(p=>p.status==='CHECKED_OUT'&&p.checkedOutAt?.slice(0,10)===day).length,pendingApprovals:pending.length,deniedToday,equipmentAvailable:store.assets.filter(a=>a.status==='AVAILABLE').length,equipmentCheckedOut:checkedOutAssets.length,equipmentUnused,openAlerts:store.alerts.filter(a=>!a.resolvedAt).length,checkedOutAssets:checkedOutAssets.slice(0,8).map(safeAsset),inside:inside.map(safePass),pending:pending.slice(0,8).map(safePass),role:user.role});
      }
      if(method==='GET'&&route==='/api/staff/passes'){
        await expireDue();const store=await loadStore(),status=url.searchParams.get('status');return json(res,200,store.passes.filter(p=>canSeePass(p,user)&&(!status||status==='ALL'||p.status===status)).map(safePass));
      }
      if(method==='GET'&&route==='/api/staff/notifications'){
        const store=await loadStore();return json(res,200,store.notifications.filter(n=>n.recipient===user.id||n.recipient==='role:'+user.role).slice(0,100));
      }
      if(method==='GET'&&route==='/api/staff/alerts'&&['ADMIN','SECURITY'].includes(user.role)){const store=await loadStore();return json(res,200,store.alerts.slice(0,300));}
      if(method==='GET'&&route==='/api/staff/audit'&&['ADMIN','SECURITY'].includes(user.role)){const store=await loadStore(),type=url.searchParams.get('type')||'',query=(url.searchParams.get('q')||'').trim().toLowerCase(),from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'',rows=store.events.filter(e=>(!type||e.type===type)&&(!query||[e.actorName,e.visitorName,e.hostName,e.zoneName,e.details,e.type].some(v=>String(v||'').toLowerCase().includes(query)))&&(!from||e.createdAt>=from)&&(!to||e.createdAt<=to));return json(res,200,rows.slice(0,500));}
      if(method==='GET'&&route==='/api/staff/reports'&&['ADMIN','SECURITY','EMPLOYEE'].includes(user.role)){
        await expireDue();const store=await loadStore(),period=url.searchParams.get('period')==='monthly'?'monthly':'daily',r=report(store.passes.filter(p=>canSeePass(p,user)),period);delete r.rows;return json(res,200,r);
      }
      if(method==='GET'&&route==='/api/staff/reports.csv'&&['ADMIN','SECURITY'].includes(user.role)){
        const store=await loadStore(),period=url.searchParams.get('period')==='monthly'?'monthly':'daily';return sendCsv(res,report(store.passes,period).rows);
      }
      if(method==='GET'&&route==='/api/staff/users'&&user.role==='ADMIN'){
        const store=await loadStore();return json(res,200,store.users.filter(x=>x.role!=='VISITOR').map(publicUser));
      }
      if(method==='POST'&&route==='/api/staff/users'&&user.role==='ADMIN'){
        const data=await body(req),fullName=field(data.fullName,100),email=field(data.email,254)?.toLowerCase(),department=field(data.department,120),role=data.role;
        if(!fullName||!validEmail(email)||!department||!['SECURITY','EMPLOYEE'].includes(role)||!passwordOk(data.password))return json(res,400,{error:'Provide name, email, department, role, and a password of at least 14 characters.'});
        const hashed=await passwordRecord(data.password);
        const created=await transact(store=>{if(store.users.some(x=>x.email===email))return null;const u={id:randomId(),fullName,email,phone:'',department,role,status:'ACTIVE',createdAt:new Date().toISOString(),...hashed};store.users.push(u);addEvent(store,user,'STAFF_CREATED',null,'Created '+role.toLowerCase()+' account '+email+'.');return publicUser(u);});
        return created?json(res,201,created):json(res,409,{error:'An account already exists for this email.'});
      }
      const disable=route.match(/^\/api\/staff\/users\/([a-f0-9]+)\/disable$/);
      if(method==='POST'&&disable&&user.role==='ADMIN'){
        const ok=await transact(store=>{const target=store.users.find(x=>x.id===disable[1]&&x.role!=='VISITOR');if(!target)return false;target.status='DISABLED';addEvent(store,user,'STAFF_DISABLED',null,'Disabled staff account '+target.email+'.');return true;});
        return json(res,ok?200:404,{ok});
      }
      const readNotice=route.match(/^\/api\/staff\/notifications\/([a-f0-9]+)\/read$/);
      if(method==='POST'&&readNotice){
        const ok=await transact(store=>{const n=store.notifications.find(x=>x.id===readNotice[1]&&(x.recipient===user.id||x.recipient==='role:'+user.role));if(!n)return false;n.readAt=new Date().toISOString();return true;});
        return json(res,ok?200:404,{ok});
      }
      const passAction=route.match(/^\/api\/staff\/passes\/([a-f0-9]+)\/(approve|reject|check-in|check-out)$/);
      if(method==='POST'&&passAction){
        const [,id,action]=passAction;
        if(['approve','reject'].includes(action)&&!['ADMIN','EMPLOYEE','SECURITY'].includes(user.role))return json(res,403,{error:'Only a host or administrator can decide requests.'});
        if(['check-in','check-out'].includes(action)&&!['ADMIN','SECURITY'].includes(user.role))return json(res,403,{error:'Only security or administrator can record entry and exit.'});
        const result=await transact(store=>{
          const p=store.passes.find(x=>x.id===id&&canSeePass(x,user));if(!p)return{status:404};
          const now=new Date(),stamp=now.toISOString();
          if(action==='check-out'&&p.status==='CHECKED_IN'&&store.components.some(c=>c.holderPassId===p.id&&['IN_USE','EXITED_LAB'].includes(c.usageStatus))){const names=store.components.filter(c=>c.holderPassId===p.id&&['IN_USE','EXITED_LAB'].includes(c.usageStatus)).map(c=>c.name+' ('+c.tagCode+')').join(', '),details='BLOCKED: '+p.visitorName+' attempted checkout with active lab component(s): '+names+'.';addEvent(store,user,'CHECKOUT_BLOCKED_COMPONENTS',p,details,req.socket.remoteAddress);addAlert(store,'CRITICAL','Visitor checkout blocked by active components',details,p.id);return{status:409,detail:'Return all assigned lab components before checking out.'};}
          if(action==='approve'&&(user.role==='ADMIN'||p.hostId===user.id)&&p.status==='PENDING'&&new Date(p.validTo)>now){p.status='ACTIVE';p.approvedZoneIds=[...new Set(['main-gate',...(p.requestedZoneIds||[p.zoneId||'main-gate'])])];}
          else if(action==='reject'&&(user.role==='ADMIN'||p.hostId===user.id)&&p.status==='PENDING')p.status='REJECTED';
          else if(action==='check-in'&&['ACTIVE','CHECKED_OUT'].includes(p.status)&&new Date(p.validFrom)<=now&&new Date(p.validTo)>=now){p.status='CHECKED_IN';p.checkedInAt=stamp;p.checkedOutAt=null;p.currentZoneId='main-gate';p.currentZoneName='Main Gate';p.lastZoneAt=stamp;}
          else if(action==='check-out'&&p.status==='CHECKED_IN'){p.status='CHECKED_OUT';p.checkedOutAt=stamp;p.currentZoneId=null;p.currentZoneName='';p.lastZoneAt=stamp;}
          else return{status:409};
          addEvent(store,user,action==='approve'?'PASS_APPROVED':action==='reject'?'PASS_REJECTED':action==='check-in'?'VISITOR_ARRIVED':'VISITOR_LEFT',p,'Pass state changed to '+p.status+'.','',null,p.currentZoneId||null);
          if(action==='approve'||action==='reject')addNotification(store,p.visitorId,p.status,p.status==='ACTIVE'?'Pass approved':'Pass request declined',p.status==='ACTIVE'?'Your visit request has been approved.':'Your visit request was not approved.',p.id);
          if(action==='check-in'){addNotification(store,p.hostId,'VISITOR_ARRIVED','Visitor has arrived',p.visitorName+' checked in at reception.',p.id);addNotification(store,p.visitorId,'VISITOR_ARRIVED','You are checked in','Your arrival has been recorded.',p.id);}
          if(action==='check-out')addNotification(store,p.visitorId,'VISITOR_LEFT','Visit complete','Your check-out has been recorded.',p.id);
          return{status:200,pass:safePass(p)};
        });
        return result.status===200?json(res,200,result.pass):json(res,result.status,{error:result.detail|| (result.status===404?'Pass not found.':'That pass cannot make this status change.')});
      }
      if(method==='POST'&&route==='/api/staff/scan'&&['ADMIN','SECURITY'].includes(user.role)){
        const data=await body(req),zoneId=field(data.zoneId,80)||'main-gate';if(typeof data.token!=='string'||!((data.token.length>=40&&data.token.length<=64)||/^(?:SC|PASS)-\d{4}(?:-[A-F0-9]{4}){4}$/i.test(data.token.trim())))return json(res,400,{error:'Scan a valid QR code or enter the pass code.'});
        const zoneCheck=(await loadStore()).zones.find(z=>z.id===zoneId&&z.status==='ACTIVE');if(!zoneCheck)return json(res,400,{error:'Choose an active access zone.'});
        const result=await transact(store=>{
          const now=new Date(),stamp=now.toISOString(),asset=store.assets.find(x=>equal(x.token,data.token));
          if(asset){let decision='DENIED',reason='Equipment scan denied.';const pass=asset.passId?store.passes.find(x=>x.id===asset.passId):null;
            if(zoneId!=='main-gate'&&zoneId!==asset.zoneId){reason='Equipment is registered to '+asset.zoneName+'.';addEvent(store,user,'ASSET_WRONG_ZONE',pass,reason,'',asset,zoneId);addAlert(store,'CRITICAL','Wrong-zone equipment movement',asset.assetTag+' was scanned at '+zoneCheck.name+'.',pass?.id||null,asset.id);}
            else if(zoneId==='main-gate'&&(asset.status!=='CHECKED_OUT'||asset.condition!=='GOOD'||(asset.expectedReturnAt&&Date.parse(asset.expectedReturnAt)<now.getTime())||(asset.holderType==='VISITOR'&&(!pass||pass.status!=='CHECKED_IN'||Date.parse(pass.validTo)<now.getTime())))){reason=asset.condition!=='GOOD'?'Equipment is marked '+asset.condition.toLowerCase()+'.':asset.status!=='CHECKED_OUT'?'Equipment has no approved checkout.':asset.expectedReturnAt&&Date.parse(asset.expectedReturnAt)<now.getTime()?'Equipment checkout is overdue.':'The linked visitor pass is not currently active.';addEvent(store,user,'UNAUTHORIZED_ASSET_REMOVAL',pass,reason,'',asset,zoneId);addAlert(store,'CRITICAL','Unauthorized equipment removal attempt',asset.assetTag+' scan denied at Main Gate. '+reason,pass?.id||null,asset.id);}
            else if(zoneId==='main-gate'){decision='GRANTED';reason='Authorized equipment departure recorded.';recordAssetMovement(store,user,asset,'GATE_EXIT',zoneId,pass,'Authorized QR checkpoint scan; equipment remains checked out.');}
            else {decision='GRANTED';reason='Equipment verified at registered zone '+asset.zoneName+'.';addEvent(store,user,'ASSET_ZONE_VERIFIED',pass,reason,'',asset,zoneId);}
            if(decision==='DENIED')addEvent(store,user,'ACCESS_DENIED',pass,reason,req.socket.remoteAddress,asset,zoneId);
            return{decision,reason,asset:safeAsset(asset),pass:pass?safePass(pass):null,at:stamp};
          }
          const p=passForCredential(store,data.token);let decision='DENIED',reason='Pass not found or not valid.';
          if(p&&['ACTIVE','CHECKED_IN','CHECKED_OUT'].includes(p.status)&&!(p.approvedZoneIds||[]).includes(zoneId)){reason='Pass is not approved for '+zoneCheck.name+'.';const recent=store.alerts.some(a=>a.title==='Wrong-zone access attempt'&&a.passId===p.id&&Date.now()-Date.parse(a.createdAt)<900000);if(!recent)addAlert(store,'CRITICAL','Wrong-zone access attempt',p.visitorName+' presented a pass at '+zoneCheck.name+'.',p.id);}
          else if(p&&p.status==='ACTIVE'&&new Date(p.validTo)<now){p.status='EXPIRED';reason='Pass expired.';addEvent(store,user,'PASS_EXPIRED',p,'Expired pass scanned.',req.socket.remoteAddress,null,zoneId);addAlert(store,'WARNING','Expired visitor pass scanned','An expired pass was presented at '+zoneCheck.name+'.',p.id);}
          else if(p&&p.status==='ACTIVE'&&new Date(p.validFrom)>now)reason='Pass is not active yet.';
          else if(p&&p.status==='ACTIVE'&&zoneId!=='main-gate')reason='Visitor must check in at Main Gate before entering '+zoneCheck.name+'.';
          else if(p&&p.status==='ACTIVE'&&new Date(p.validTo)>=now){p.status='CHECKED_IN';p.checkedInAt=stamp;p.checkedOutAt=null;p.currentZoneId=zoneId;p.currentZoneName=zoneCheck.name;p.lastZoneAt=stamp;decision='GRANTED';reason='Access granted at Main Gate. Visitor checked in.';addEvent(store,user,'ACCESS_GRANTED',p,'QR scan recorded entry at Main Gate.',req.socket.remoteAddress,null,zoneId);addNotification(store,p.hostId,'VISITOR_ARRIVED','Visitor has arrived',p.visitorName+' checked in at Main Gate.',p.id);addNotification(store,p.visitorId,'VISITOR_ARRIVED','You are checked in','Your arrival was recorded at Main Gate.',p.id);}
          else if(p&&p.status==='CHECKED_IN'&&zoneId==='main-gate'&&store.components.some(c=>c.holderPassId===p.id&&['IN_USE','EXITED_LAB'].includes(c.usageStatus))){const names=store.components.filter(c=>c.holderPassId===p.id&&['IN_USE','EXITED_LAB'].includes(c.usageStatus)).map(c=>c.name+' ('+c.tagCode+')').join(', '),detail='BLOCKED: '+p.visitorName+' attempted gate checkout with active lab component(s): '+names+'.';reason='Return all assigned components before checking out.';addEvent(store,user,'CHECKOUT_BLOCKED_COMPONENTS',p,detail,req.socket.remoteAddress,null,zoneId);addAlert(store,'CRITICAL','Visitor checkout blocked by active components',detail,p.id);}
          else if(p&&p.status==='CHECKED_IN'&&zoneId==='main-gate'){p.status='CHECKED_OUT';p.checkedOutAt=stamp;p.currentZoneId=null;p.currentZoneName='';p.lastZoneAt=stamp;decision='GRANTED';reason='Exit recorded at Main Gate.';addEvent(store,user,'VISITOR_LEFT',p,'QR scan recorded exit at Main Gate.',req.socket.remoteAddress,null,zoneId);addNotification(store,p.visitorId,'VISITOR_LEFT','Visit update','Your exit was recorded at Main Gate.',p.id);}
          else if(p&&p.status==='CHECKED_IN'){decision='GRANTED';reason='Authorized zone access: '+zoneCheck.name+'.';p.currentZoneId=zoneId;p.currentZoneName=zoneCheck.name;p.lastZoneAt=stamp;addEvent(store,user,'ZONE_ACCESS_GRANTED',p,'QR scan verified approved access to '+zoneCheck.name+'.',req.socket.remoteAddress,null,zoneId);}
          else if(p&&p.status==='CHECKED_OUT'&&zoneId!=='main-gate')reason='Visitor must re-enter at Main Gate before entering another zone.';
          else if(p&&p.status==='CHECKED_OUT'&&new Date(p.validTo)>=now){p.status='CHECKED_IN';p.checkedInAt=stamp;p.checkedOutAt=null;p.currentZoneId=zoneId;p.currentZoneName=zoneCheck.name;p.lastZoneAt=stamp;decision='GRANTED';reason='Access granted. Visitor re-entered at Main Gate.';addEvent(store,user,'ACCESS_GRANTED',p,'QR scan recorded re-entry at Main Gate.',req.socket.remoteAddress,null,zoneId);addNotification(store,p.hostId,'VISITOR_ARRIVED','Visitor has returned',p.visitorName+' re-entered campus.',p.id);}
          else if(p)reason='Pass is '+p.status.toLowerCase().replaceAll('_',' ')+'.';
          if(decision==='DENIED'){
            addEvent(store,user,'ACCESS_DENIED',p||null,reason,req.socket.remoteAddress,null,zoneId);
            const key=user.id+':'+(req.socket.remoteAddress||'unknown');let w=deniedWindows.get(key);if(!w||w.until<Date.now())w={count:0,alerted:false,until:Date.now()+600000};w.count++;
            if(w.count>=3&&!w.alerted){w.alerted=true;addAlert(store,'CRITICAL','Repeated denied access attempts','Three or more QR scans were denied by the same security session.',p?.id||null);}deniedWindows.set(key,w);
          }
          return{decision,reason,pass:p?safePass(p):null,at:stamp};
        });
        return json(res,200,result);
      }
      return json(res,404,{error:'Not found.'});
    }
    return json(res,404,{error:'Not found.'});
  } catch(error) {
    if(!res.headersSent)return json(res,error.status||500,{error:error.status?error.message:'Request could not be completed.'});
    res.destroy();
  }
}
const server=http.createServer((req,res)=>{headers(res);app(req,res);});
server.headersTimeout=15000;server.requestTimeout=30000;server.maxHeadersCount=50;
server.listen(port,host,()=>console.log('Smart Campus is running at http://'+(host==='0.0.0.0'?'0.0.0.0':host)+':'+server.address().port));
export { server, app };

