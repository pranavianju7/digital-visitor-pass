'use strict';
let staff=null,csrfToken='',currentView='dashboard',passes=[],allNotifications=[],filterStatus='ALL',scanner=null,nfcController=null,verifiedAssetPass=null,reportPeriod='daily',refreshTimer=null,zones=[],trackingZones=[],trackingComponents=[],staffGpsWatch=null,lastStaffGpsSent=0,trackingRefreshTimer=null;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,options={}){
  const headers=new Headers(options.headers||{});
  if(options.body)headers.set('Content-Type','application/json');
  if(options.method&&options.method!=='GET')headers.set('X-CSRF-Token',csrfToken);
  const response=await fetch('/api'+path,{...options,headers,credentials:'same-origin',cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){location.replace('/staff-login.html');throw new Error('Your staff session expired. Sign in again.');}
  if(!response.ok)throw new Error(data.error||'Request could not be completed.');
  return data;
}
function toast(text,error=false){const n=$('#toast');n.textContent=text;n.classList.toggle('error',error);n.hidden=false;setTimeout(()=>n.hidden=true,3500);}
function pageError(text=''){const n=$('#page-error');n.textContent=text;n.classList.toggle('error',!!text);}
function setView(name){
  if(name!=='tracking'){stopStaffGps();if(trackingRefreshTimer){clearInterval(trackingRefreshTimer);trackingRefreshTimer=null;}}
  currentView=name;if(name==='tracking'){if(trackingRefreshTimer)clearInterval(trackingRefreshTimer);trackingRefreshTimer=setInterval(()=>{loadTrackingPath().catch(()=>{});loadTrackingAlerts().catch(()=>{});},4000);}document.querySelectorAll('.admin-view').forEach(v=>v.classList.toggle('active',v.id===name+'-view'));
  document.querySelectorAll('#side-nav [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
  const nav=document.querySelector('#side-nav [data-view="'+name+'"] .nav-text');$('#crumb-label').textContent=nav?.textContent||name;
  $('#sidebar').classList.remove('open');$('#sidebar-overlay').hidden=true;$('#mobile-menu').setAttribute('aria-expanded','false');
  loadView(name).catch(e=>pageError(e.message));
}
function date(v){return v?new Date(v).toLocaleString():'\u2014';}
function statusPill(s){return '<span class="status-pill '+esc(String(s||'').toLowerCase())+'">'+esc(String(s||'').replaceAll('_',' '))+'</span>';}
function passRow(p,view){
  let actions='';
  if(view==='approvals'&&p.status==='PENDING'&&(staff.role==='ADMIN'||p.hostId===staff.id))actions='<button class="table-action" data-pass-action="approve" data-id="'+esc(p.id)+'">Approve</button><button class="table-action danger" data-pass-action="reject" data-id="'+esc(p.id)+'">Decline</button>';
  if(view==='visitors'&&['ADMIN','SECURITY'].includes(staff.role)&&['ACTIVE','CHECKED_OUT'].includes(p.status))actions='<button class="table-action" data-pass-action="check-in" data-id="'+esc(p.id)+'">'+(p.status==='CHECKED_OUT'?'Re-enter':'Check in')+'</button>';
  if(view==='visitors'&&['ADMIN','SECURITY'].includes(staff.role)&&p.status==='CHECKED_IN')actions='<button class="table-action" data-pass-action="check-out" data-id="'+esc(p.id)+'">Check out</button>';
  return '<tr><td class="visitor-name">'+esc(p.visitorName)+'<span class="visitor-sub">Pass '+esc(p.passCode||'?')+'</span><span class="visitor-sub">'+esc(p.companyOrDept)+'</span></td><td>'+esc(p.phone)+'<span class="visitor-sub">'+esc(p.email)+'</span></td><td>'+esc(p.purpose)+'<span class="visitor-sub">Zone: '+esc(p.zoneName||'Main Gate')+'</span></td><td>'+esc(p.hostName)+'</td><td>'+esc(date(p.validFrom))+'</td><td>'+statusPill(p.status)+'</td><td class="action-cell">'+actions+'</td></tr>';
}
function fillPassTable(id,rows,view){const target=$(id);target.innerHTML=rows.length?rows.map(p=>passRow(p,view)).join(''):'<tr><td colspan="7" class="empty-state">No visitor records found.</td></tr>';}
async function loadDashboard(){
  const [data,notes]=await Promise.all([api('/staff/dashboard'),api('/staff/notifications')]);
  $('#stat-visitors').textContent=data.todayVisitors;$('#stat-occupancy').textContent=data.occupancy;$('#stat-pending').textContent=data.pendingApprovals;$('#stat-denied').textContent=data.deniedToday;$('#stat-assets-out').textContent=data.equipmentCheckedOut;$('#stat-open-alerts').textContent=data.openAlerts;$('#scanner-occupancy').textContent=data.occupancy+' visitors inside';$('#pending-count').textContent=data.pendingApprovals;$('#pending-count').hidden=!data.pendingApprovals;
  $('#inside-rows').innerHTML=data.inside.length?data.inside.map(p=>'<tr><td class="visitor-name">'+esc(p.visitorName)+'</td><td>'+esc(p.hostName)+'</td><td>'+esc(p.companyOrDept)+'</td><td>'+esc(p.currentZoneName||'Main Gate')+'<span class="visitor-sub">Last scan '+esc(date(p.lastZoneAt))+'</span></td><td>'+esc(date(p.checkedInAt))+'</td><td>'+(['ADMIN','SECURITY'].includes(staff.role)?'<button class="table-action" data-pass-action="check-out" data-id="'+esc(p.id)+'">Check out</button>':'')+'</td></tr>').join(''):'<tr><td colspan="6" class="empty-state">No visitors currently checked in.</td></tr>';
  $('#dashboard-pending').innerHTML=data.pending.length?data.pending.map(p=>'<article class="compact-item"><div><b>'+esc(p.visitorName)+'</b><p>'+esc(p.purpose)+' \u00b7 '+esc(p.hostName)+'</p><small>'+esc(date(p.validFrom))+'</small></div><button class="row-action" data-go="approvals">Review</button></article>').join(''):'<p class="empty-note">No requests need review.</p>';
  $('#dashboard-assets').innerHTML=data.checkedOutAssets.length?data.checkedOutAssets.map(a=>'<article class="compact-item"><div><b>'+esc(a.name)+' · '+esc(a.assetTag)+'</b><p>'+esc(a.holderName)+' · '+esc(a.zoneName)+'</p><small>Due '+esc(date(a.expectedReturnAt))+'</small></div></article>').join(''):'<p class="empty-note">All equipment is available.</p>';
  allNotifications=notes;renderNotifications($('#dashboard-notifications'),notes.slice(0,6));updateNotificationCount(notes);
}
function renderNotifications(node,notes){
  node.innerHTML=notes.length?notes.map(n=>'<article class="notification-item '+(n.readAt?'read':'unread')+'"><div><b>'+esc(n.title)+'</b><p>'+esc(n.message)+'</p><small>'+esc(date(n.createdAt))+'</small></div>'+(n.readAt?'':'<button class="row-action" data-notification-read="'+esc(n.id)+'">Mark read</button>')+'</article>').join(''):'<p class="empty-note">No new notifications.</p>';
}
function updateNotificationCount(notes){const count=notes.filter(n=>!n.readAt).length;$('#notification-count').textContent=count;$('#notification-count').hidden=!count;}
async function loadPasses(view){
  passes=await api('/staff/passes');
  if(view==='approvals')fillPassTable('#approval-rows',passes.filter(p=>p.status==='PENDING'&&(staff.role==='ADMIN'||p.hostId===staff.id)),'approvals');
  else renderVisitorRows();
}
async function loadZones(){zones=await api('/staff/zones');const options='<option value="">Choose a zone</option>'+zones.filter(z=>z.status==='ACTIVE').map(z=>'<option value="'+esc(z.id)+'">'+esc(z.name)+'</option>').join('');$('#scan-zone').innerHTML=options;$('#asset-zone').innerHTML=options;if(zones.some(z=>z.id==='main-gate'))$('#scan-zone').value='main-gate';if(zones.some(z=>z.id==='reception'))$('#asset-zone').value='reception';}
async function loadAssets(){
  const [assets,movements]=await Promise.all([api('/staff/assets'),staff.role==='EMPLOYEE'?Promise.resolve([]):api('/staff/assets/movements')]);
  const idle=a=>Math.max(0,Math.floor((Date.now()-Date.parse(a.lastUsedAt||a.createdAt||Date.now()))/86400000));
  $('#asset-available-count').textContent=assets.filter(a=>a.status==='AVAILABLE').length;
  $('#asset-checked-out-count').textContent=assets.filter(a=>a.status==='CHECKED_OUT').length;
  $('#asset-overdue-count').textContent=assets.filter(a=>a.status==='CHECKED_OUT'&&a.expectedReturnAt&&Date.parse(a.expectedReturnAt)<Date.now()).length;
  $('#asset-unused-count').textContent=assets.filter(a=>a.status==='AVAILABLE'&&idle(a)>=30).length;
  $('#asset-rows').innerHTML=assets.length?assets.map(a=>'<tr><td class="visitor-name">'+esc(a.name)+'<span class="visitor-sub">'+esc(a.description)+'</span></td><td>'+esc(a.assetTag)+'</td><td>'+esc(a.category)+'</td><td>'+esc(a.zoneName)+'</td><td>'+statusPill(a.status)+'</td><td>'+statusPill(a.condition)+(a.conditionNote?'<span class="visitor-sub">'+esc(a.conditionNote)+'</span>':'')+(['ADMIN','SECURITY'].includes(staff.role)?'<select class="asset-condition" data-asset-condition="'+esc(a.id)+'" aria-label="Update '+esc(a.assetTag)+' condition"><option '+(a.condition==='GOOD'?'selected':'')+'>GOOD</option><option '+(a.condition==='DAMAGED'?'selected':'')+'>DAMAGED</option><option '+(a.condition==='MAINTENANCE'?'selected':'')+'>MAINTENANCE</option><option '+(a.condition==='LOST'?'selected':'')+'>LOST</option></select>':'')+'</td><td>'+esc(a.holderName||'?')+'</td><td>'+esc(date(a.expectedReturnAt))+'</td><td>'+idle(a)+' days</td><td>'+(a.token?'<div class="asset-qr" id="asset-qr-'+esc(a.id)+'"></div>':'QR issued by administrator')+'</td></tr>').join(''):'<tr><td colspan="10" class="empty-state">No equipment has been added.</td></tr>';
  if(window.QRCode)for(const a of assets.filter(x=>x.token)){const el=$('#asset-qr-'+a.id);if(el)new QRCode(el,{text:a.token,width:72,height:72,colorDark:'#49375f',colorLight:'#ffffff'});}
  if(staff.role!=='EMPLOYEE')$('#asset-movement-rows').innerHTML=movements.length?movements.map(m=>'<tr><td>'+esc(date(m.createdAt))+'</td><td>'+esc(m.action.replaceAll('_',' '))+'</td><td>'+esc(m.assetName)+' ? '+esc(m.assetTag)+'</td><td>'+esc(m.holderName||'?')+'</td><td>'+esc(m.zoneName)+'</td><td>'+esc(m.actorName)+' ('+esc(m.actorRole)+')</td><td>'+esc(m.details)+'</td></tr>').join(''):'<tr><td colspan="7" class="empty-state">No equipment movements yet.</td></tr>';
}
function renderVisitorRows(){
  const q=$('#visitor-search').value.trim().toLowerCase();
  const rows=passes.filter(p=>(filterStatus==='ALL'||p.status===filterStatus)&&(!q||[p.visitorName,p.passCode,p.hostName,p.companyOrDept,p.email,p.phone].some(v=>String(v||'').toLowerCase().includes(q))));
  fillPassTable('#visitor-rows',rows,'visitors');
}
async function loadAlerts(){const alerts=await api('/staff/alerts');$('#alert-list').innerHTML=alerts.length?alerts.map(a=>'<article class="alert-card '+esc(a.severity.toLowerCase())+'"><span class="alert-severity">'+esc(a.severity)+'</span><div><b>'+esc(a.title)+'</b><p>'+esc(a.message)+'</p><small>'+esc(date(a.createdAt))+'</small></div><span class="status-pill '+(a.resolvedAt?'checked_out':'pending')+'">'+(a.resolvedAt?'Resolved':'Open')+'</span></article>').join(''):'<div class="panel empty-panel">No alerts recorded.</div>';}
async function loadAudit(){const query=new URLSearchParams(),text=$('#audit-search')?.value.trim(),type=$('#audit-event-filter')?.value;if(text)query.set('q',text);if(type)query.set('type',type);const events=await api('/staff/audit'+(query.size?'?'+query:''));$('#audit-rows').innerHTML=events.length?events.map(e=>'<tr><td>'+esc(date(e.createdAt))+'</td><td>'+esc(e.actorName)+'</td><td>'+esc(e.actorRole)+'</td><td>'+esc(e.type.replaceAll('_',' '))+'</td><td>'+esc(e.visitorName||'?')+'</td><td>'+esc(e.zoneName||'?')+'</td><td>'+esc(e.details)+'</td></tr>').join(''):'<tr><td colspan="7" class="empty-state">No audit events match these filters.</td></tr>';}
function renderGroups(id,groups){
  const max=Math.max(1,...groups.map(g=>Number(g.count)||0));
  $(id).innerHTML=groups.length?groups.map(g=>'<div class="bar-row"><div><span>'+esc(g.name)+'</span><b>'+Number(g.count)+'</b></div><progress max="'+max+'" value="'+Number(g.count)+'"></progress></div>').join(''):'<p class="empty-note">No records for this period.</p>';
}
async function loadReports(){const d=await api('/staff/reports?period='+encodeURIComponent(reportPeriod));$('#report-total').textContent=d.totalVisitors;$('#report-in').textContent=d.checkedIn;$('#report-out').textContent=d.checkedOut;$('#report-pending').textContent=d.pending;renderGroups('#department-stats',d.departments);renderGroups('#purpose-stats',d.purposes);}
async function loadPeople(){if(staff.role!=='ADMIN')return;const users=await api('/staff/users');$('#staff-rows').innerHTML=users.length?users.map(u=>'<tr><td class="visitor-name">'+esc(u.fullName)+'<span class="visitor-sub">'+esc(u.email)+'</span></td><td>'+esc(u.role)+'</td><td>'+esc(u.department)+'</td><td>'+statusPill(u.status)+'</td><td>'+(u.status==='ACTIVE'?'<button class="table-action danger" data-disable-user="'+esc(u.id)+'">Disable</button>':'')+'</td></tr>').join(''):'<tr><td colspan="5" class="empty-state">No staff accounts created.</td></tr>';}
async function loadTrackingSetup(){
  const [fences,components,passes]=await Promise.all([api('/tracking/zones'),api('/components'),api('/staff/passes?status=ALL')]);trackingZones=fences;trackingComponents=components;const inside=passes.filter(p=>['PENDING','ACTIVE','CHECKED_IN'].includes(p.status)&&Date.parse(p.validTo)>=Date.now());
  const subject=$('#tracking-subject'),selected=subject.value;subject.replaceChildren(new Option('My staff account','user:'+staff.id));for(const p of inside)subject.add(new Option(p.visitorName+' | '+p.passCode+' | '+p.status+' | '+p.zoneName+' | expires '+date(p.validTo),'passId:'+p.id));if([...subject.options].some(o=>o.value===selected))subject.value=selected;else if(inside.length)subject.value='passId:'+inside[0].id;
  const fenceSelect=$('#tracking-geofence'),oldFence=fenceSelect.value;fenceSelect.replaceChildren(...fences.filter(z=>z.status==='ACTIVE').map(z=>new Option(z.name+' · '+z.radiusMeters+' m',z.id)));if(fences.some(z=>z.id===oldFence))fenceSelect.value=oldFence;
  const componentSelect=$('#tracking-component'),oldComponent=componentSelect.value;componentSelect.replaceChildren(new Option('Choose a lab component',''),...components.map(c=>new Option(c.name+' · '+c.tagCode+' · '+c.usageStatus,c.id)));if(components.some(c=>c.id===oldComponent))componentSelect.value=oldComponent;
  const zoneSelect=$('#tracking-campus-zone'),oldZone=zoneSelect.value;zoneSelect.replaceChildren(...zones.filter(z=>z.status==='ACTIVE').map(z=>new Option(z.name,z.id)));if(zones.some(z=>z.id===oldZone))zoneSelect.value=oldZone;
}
function trackingTarget(){const value=$('#tracking-subject').value;if(value.startsWith('passId:'))return{passId:value.slice(7)};if(value.startsWith('user:'))return{userId:value.slice(5)};return null;}
function mapPoint(point,zone){const metersLat=111132,metersLng=111320*Math.max(.1,Math.cos(zone.centerLat*Math.PI/180)),x=200+(point.lng-zone.centerLng)*metersLng/zone.radiusMeters*75,y=120-(point.lat-zone.centerLat)*metersLat/zone.radiusMeters*75;return{x:Math.max(8,Math.min(392,x)),y:Math.max(8,Math.min(232,y))};}
function renderTrackingPath(data){const zone=data.zone;$('#tracking-status').textContent=data.currentZoneStatus==='INSIDE'?'Inside lab':data.currentZoneStatus==='OUTSIDE'?'Outside lab':'No location yet';$('#tracking-status').className='security-badge '+(data.currentZoneStatus==='OUTSIDE'?'outside':'');$('#tracking-zone-label').textContent=zone?zone.name+' · '+zone.radiusMeters+' m radius · center '+zone.centerLat.toFixed(5)+', '+zone.centerLng.toFixed(5):'No active lab geofence.';
  const line=$('#tracking-polyline'),dots=$('#tracking-points'),current=$('#tracking-current-dot');if(!zone||!data.trail.length){line.setAttribute('points','');dots.replaceChildren();current.hidden=true;}else{const coords=data.trail.map(p=>mapPoint(p,zone));line.setAttribute('points',coords.map(p=>p.x+','+p.y).join(' '));dots.replaceChildren(...coords.map((p,i)=>{const circle=document.createElementNS('http://www.w3.org/2000/svg','circle');circle.setAttribute('cx',p.x);circle.setAttribute('cy',p.y);circle.setAttribute('r',i===coords.length-1?'5':'3.5');circle.setAttribute('class','tracking-point '+data.trail[i].zoneStatus.toLowerCase());circle.setAttribute('aria-label',data.trail[i].zoneStatus+' location step');return circle;}));const last=coords.at(-1);current.setAttribute('cx',last.x);current.setAttribute('cy',last.y);current.setAttribute('class','tracking-current-dot '+data.currentZoneStatus.toLowerCase());current.hidden=false;}
  $('#tracking-coordinate-summary').textContent=data.current?data.current.lat.toFixed(6)+', '+data.current.lng.toFixed(6)+' · accuracy '+(data.current.accuracy??'?')+' m · '+data.current.source:'No GPS points recorded';
  $('#tracking-steps').innerHTML=data.trail.length?data.trail.slice(-30).reverse().map(p=>'<article class="tracking-step-item"><i class="tracking-step-dot '+esc(p.zoneStatus.toLowerCase())+'"></i><div><b>'+esc(p.zoneStatus)+' · '+esc(p.source)+'</b><small>'+esc(p.lat.toFixed(6))+', '+esc(p.lng.toFixed(6))+' · distance '+esc(p.distanceMeters)+' m · accuracy '+esc(p.accuracy===null?'not supplied':p.accuracy+' m')+'</small></div><span class="visitor-sub">'+esc(date(p.recordedAt))+'</span></article>').join(''):'<p class="empty-note">No location steps yet. Start GPS sharing or use a simulation control.</p>';
  $('#tracking-components').innerHTML=data.components.length?data.components.map(c=>'<article class="tracking-component-item"><div><b>'+esc(c.name)+' · '+esc(c.tagCode)+'</b><small>'+esc(c.zoneName)+' · '+esc(c.holderName||data.subject.name)+' · detected '+esc(date(c.lastDetectedAt||c.detectedAt))+'</small></div>'+statusPill(c.usageStatus)+'</article>').join(''):'<p class="empty-note">No linked components. Use Detect component usage or scan a component tag.</p>';}
async function loadTrackingAlerts(){const notes=await api('/notifications'),alerts=notes.filter(n=>n.title==='Unauthorized lab component exit'||/unauthorized|wrong-zone|blocked.*component|equipment.*movement|asset.*movement/i.test(n.title));$('#tracking-alerts').innerHTML=alerts.length?alerts.slice(0,10).map(n=>'<article class="notification-item unread"><div><b>'+esc(n.title)+'</b><p>'+esc(n.message)+'</p><small>'+esc(date(n.createdAt))+'</small></div></article>').join(''):'<p class="empty-note">No component exit or asset movement alerts.</p>';const banner=$('#tracking-alert-banner');if(alerts.length){banner.hidden=false;banner.textContent=alerts[0].message;}else banner.hidden=true;}
async function loadTrackingPath(){const target=trackingTarget();if(!target)return;try{const key=target.passId?'passId:'+target.passId:'user:'+target.userId,data=await api('/tracking/path/'+encodeURIComponent(key));renderTrackingPath(data);}catch(e){if(e.message!=='Tracking record was not found or you do not have access.')toast(e.message,true);}}
async function loadTracking(){await loadTrackingSetup();await Promise.all([loadTrackingPath(),loadTrackingAlerts()]);}
async function sendTrackingStep(lat,lng,source,tags=[]){const target=trackingTarget(),geofenceId=$('#tracking-geofence').value;if(!target)throw Error('Choose a person to monitor.');const point=await api('/tracking/gps',{method:'POST',body:JSON.stringify({...target,geofenceId,lat,lng,source,detectedComponentTags:tags})});renderTrackingPath({subject:{name:'Tracked person'},zone:point.zone,current:point.point,currentZoneStatus:point.point.zoneStatus,trail:[point.point],components:point.components||[]});await Promise.all([loadTrackingPath(),loadTrackingAlerts(),loadTrackingSetup()]);return point;}
async function simulateTrackingStep(outside){const zone=trackingZones.find(z=>z.id===$('#tracking-geofence').value)||trackingZones[0];if(!zone)throw Error('No active lab geofence is configured.');const component=trackingComponents.find(c=>c.id===$('#tracking-component').value);let tags=[];if(outside){if(!component)throw Error('Choose a component to simulate a lab exit.');const target=trackingTarget();try{await api('/components/detect',{method:'POST',body:JSON.stringify({...target,componentId:component.id,action:'START_USE'})});}catch(error){if(!String(error.message).includes('not approved for this lab zone')&&!String(error.message).includes('already assigned'))throw error;}tags=[component.tagCode];}const target=outside?zone.outsideCoordinates:{lat:zone.centerLat+0.00008,lng:zone.centerLng+0.00008};await sendTrackingStep(target.lat,target.lng,'SIMULATED',tags);toast(outside?'Simulated outside step recorded. Check the exit alert.':'Simulated inside step recorded.');}
async function detectTrackingComponent(action){const target=trackingTarget(),componentId=$('#tracking-component').value;if(!target||!componentId)throw Error('Choose a person and a component first.');await api('/components/detect',{method:'POST',body:JSON.stringify({...target,componentId,action})});toast(action==='START_USE'||action==='DETECT_NEARBY'?'Component usage recorded.':action==='STOP_USE'?'Component use stopped.':'Component returned to lab.');await Promise.all([loadTrackingPath(),loadTrackingSetup()]);}
function startStaffGps(){if(!navigator.geolocation){toast('This browser does not support GPS. Use the demo step controls.',true);return;}if($('#tracking-subject').value!=='user:'+staff.id){toast('Select My staff account before sharing this device GPS.',true);return;}if(staffGpsWatch!==null)return;$('#tracking-message').textContent='GPS sharing is active on this device. Select Stop GPS or leave this page to stop.';$('#tracking-gps-start').disabled=true;$('#tracking-gps-stop').disabled=false;staffGpsWatch=navigator.geolocation.watchPosition(async position=>{if(Date.now()-lastStaffGpsSent<10000)return;lastStaffGpsSent=Date.now();try{await sendTrackingStep(position.coords.latitude,position.coords.longitude,'GPS');}catch(e){$('#tracking-message').textContent=e.message;}},error=>{$('#tracking-message').textContent='GPS unavailable: '+error.message;},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});}
function stopStaffGps(){if(staffGpsWatch!==null){navigator.geolocation.clearWatch(staffGpsWatch);staffGpsWatch=null;}if($('#tracking-gps-start'))$('#tracking-gps-start').disabled=false;if($('#tracking-gps-stop'))$('#tracking-gps-stop').disabled=true;if($('#tracking-message'))$('#tracking-message').textContent='GPS sharing is off.';}
async function loadView(view){
  pageError('');
  if(view==='dashboard')return loadDashboard();
  if(view==='approvals'||view==='visitors')return loadPasses(view);
  if(view==='assets')return loadAssets();
  if(view==='tracking')return loadTracking();
  if(view==='alerts')return loadAlerts();
  if(view==='audit')return loadAudit();
  if(view==='reports')return loadReports();
  if(view==='people')return loadPeople();
}
async function changePass(id,action){
  await api('/staff/passes/'+encodeURIComponent(id)+'/'+action,{method:'POST'});
  toast(action==='approve'?'Pass approved.':action==='reject'?'Pass request declined.':action==='check-in'?'Visitor checked in.':'Visitor checked out.');
  await Promise.all([loadDashboard(),loadPasses(currentView==='approvals'?'approvals':'visitors')]);
}
async function scanToken(token){
  token=String(token||'').trim();if(!token)return;
  const mode=$('#scan-mode').value,zoneId=$('#scan-zone').value||'main-gate';let result,title;
  if(mode==='access'){result=await api('/staff/scan',{method:'POST',body:JSON.stringify({token,zoneId})});title='ACCESS '+(result.decision==='GRANTED'?'GRANTED':'DENIED');}
  else if(mode==='verify-pass'){result=await api('/staff/verify-pass',{method:'POST',body:JSON.stringify({token,zoneId})});verifiedAssetPass=result.decision==='GRANTED'?result.pass:null;title=verifiedAssetPass?'VISITOR VERIFIED':'VISITOR DENIED';if(verifiedAssetPass)$('#scan-mode-help').textContent='Verified '+verifiedAssetPass.visitorName+'. Switch to Equipment checkout and scan an asset tag.';}
  else if(mode==='asset-checkout'){const localTime=$('#asset-return-at').value;if(!localTime)throw Error('Choose the equipment return time first.');const expectedReturnAt=new Date(localTime).toISOString(),asset=await api('/staff/assets/checkout',{method:'POST',body:JSON.stringify({assetToken:token,zoneId,expectedReturnAt,passId:verifiedAssetPass?.id||null})});result={asset,reason:'Equipment checkout recorded.'};title='EQUIPMENT CHECKED OUT';verifiedAssetPass=null;}
  else {const asset=await api('/staff/assets/return',{method:'POST',body:JSON.stringify({assetToken:token,zoneId})});result={asset,reason:'Equipment return recorded.'};title='EQUIPMENT RETURNED';}
  const person=result.pass?'<div class="scan-person"><b>'+esc(result.pass.visitorName)+'</b><span>'+esc(result.pass.purpose)+' · '+esc(result.pass.hostName)+'</span></div>':result.asset?'<div class="scan-person"><b>'+esc(result.asset.name)+' · '+esc(result.asset.assetTag)+'</b><span>'+esc(result.asset.holderName||'Available')+' · '+esc(result.asset.zoneName)+'</span></div>':'';
  if(result.asset&&mode==='access')title=result.decision==='GRANTED'?'EQUIPMENT EXIT RECORDED':'EQUIPMENT REMOVAL DENIED';const granted=result.decision==='GRANTED';const box=$('#scan-result');box.className='scan-result '+(granted?'granted':'denied');box.innerHTML='<strong>'+title+'</strong><p>'+esc(result.reason||'Movement recorded successfully.')+'</p>'+person+'<small>'+esc(date(result.at||new Date().toISOString()))+'</small>';
  $('#manual-token').value='';await loadDashboard();if(currentView==='visitors')await loadPasses('visitors');if(currentView==='assets')await loadAssets();
}
async function startScanner(){
  if(!window.Html5Qrcode){toast('Camera scanner could not load. Use the manual pass code field.',true);return;}
  try{
    scanner=new Html5Qrcode('qr-reader');$('#camera-state').textContent='Requesting camera';
    const cameras=await Html5Qrcode.getCameras();if(!cameras.length)throw Error('No camera was found.');
    await scanner.start(cameras[0].id,{fps:10,qrbox:{width:240,height:240}},async text=>{
      $('#camera-state').textContent='QR detected';await stopScanner();
      try{await scanToken(text);}catch(e){toast(e.message,true);}
    },()=>{});
    $('#camera-state').textContent='Camera active';$('#start-scan').disabled=true;$('#stop-scan').disabled=false;
  }catch(e){$('#camera-state').textContent='Camera unavailable';toast(e.message||'Camera access needs localhost or HTTPS.',true);scanner=null;}
}
async function startNfc(){if(!('NDEFReader'in window)){toast('This browser does not support Web NFC. Use the camera or manual code.',true);return;}try{nfcController=new AbortController();const reader=new NDEFReader();reader.onreading=async event=>{const record=event.message.records.find(r=>r.recordType==='text');if(!record){toast('The NFC tag has no text token.',true);return;}nfcController?.abort();const token=new TextDecoder(record.encoding||'utf-8').decode(record.data);try{await scanToken(token);}catch(e){toast(e.message,true);}};await reader.scan({signal:nfcController.signal});$('#camera-state').textContent='Tap an NFC tag';}catch(e){toast(e.message||'NFC permission was not granted.',true);nfcController=null;}}
async function stopScanner(){if(scanner){try{if(scanner.isScanning)await scanner.stop();await scanner.clear();}catch{}scanner=null;}if(nfcController){nfcController.abort();nfcController=null;}$('#start-scan').disabled=false;$('#stop-scan').disabled=true;if(['Camera active','Tap an NFC tag'].includes($('#camera-state').textContent))$('#camera-state').textContent='Stopped';}
document.addEventListener('click',async e=>{
  const view=e.target.closest('[data-view]');if(view){setView(view.dataset.view);return;}
  const go=e.target.closest('[data-go]');if(go){setView(go.dataset.go);return;}
  const refresh=e.target.closest('[data-refresh]');if(refresh){loadView(currentView).catch(x=>pageError(x.message));return;}
  const action=e.target.closest('[data-pass-action]');if(action){try{await changePass(action.dataset.id,action.dataset.passAction);}catch(x){toast(x.message,true);}return;}
  const disable=e.target.closest('[data-disable-user]');if(disable){if(!confirm('Disable this staff account? Their active session will stop working.'))return;try{await api('/staff/users/'+disable.dataset.disableUser+'/disable',{method:'POST'});toast('Staff account disabled.');await loadPeople();}catch(x){toast(x.message,true);}return;}
  const read=e.target.closest('[data-notification-read]');if(read){try{await api('/staff/notifications/'+read.dataset.notificationRead+'/read',{method:'POST'});const notes=await api('/staff/notifications');allNotifications=notes;renderNotifications($('#notification-list'),notes);renderNotifications($('#dashboard-notifications'),notes.slice(0,6));updateNotificationCount(notes);}catch(x){toast(x.message,true);}}
});
$('#visitor-search').addEventListener('input',renderVisitorRows);
$('#status-filters').addEventListener('click',e=>{const b=e.target.closest('[data-status]');if(!b)return;filterStatus=b.dataset.status;document.querySelectorAll('#status-filters [data-status]').forEach(x=>x.classList.toggle('active',x===b));renderVisitorRows();});
$('#start-scan').addEventListener('click',startScanner);$('#stop-scan').addEventListener('click',stopScanner);
$('#start-nfc').addEventListener('click',startNfc);
$('#scan-mode').addEventListener('change',()=>{if($('#scan-mode').value==='verify-pass')$('#scan-mode-help').textContent='Scan the visitor pass first. Then select Equipment checkout and scan the asset QR.';else if($('#scan-mode').value==='asset-checkout')$('#scan-mode-help').textContent=verifiedAssetPass?'Verified '+verifiedAssetPass.visitorName+'. Scan the asset QR now.':'Scan an asset to check it out to your staff account, or verify a visitor pass first.';else if($('#scan-mode').value==='asset-return')$('#scan-mode-help').textContent='Scan the equipment QR at its registered zone to record its return.';else $('#scan-mode-help').textContent='Scan an approved visitor QR at the selected zone to record entry or exit.';});
$('#manual-scan').addEventListener('click',async()=>{try{await scanToken($('#manual-token').value);}catch(e){toast(e.message,true);}});
$('#manual-token').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#manual-scan').click();}});
$('#tracking-subject').addEventListener('change',()=>loadTrackingPath().catch(e=>toast(e.message,true)));$('#tracking-geofence').addEventListener('change',()=>loadTrackingPath().catch(e=>toast(e.message,true)));$('#tracking-refresh').addEventListener('click',()=>loadTracking().catch(e=>toast(e.message,true)));$('#audit-search')?.addEventListener('input',()=>{clearTimeout(window.auditSearchTimer);window.auditSearchTimer=setTimeout(()=>loadAudit().catch(e=>toast(e.message,true)),250);});$('#audit-event-filter')?.addEventListener('change',()=>loadAudit().catch(e=>toast(e.message,true)));$('#simulate-inside').addEventListener('click',()=>simulateTrackingStep(false).catch(e=>toast(e.message,true)));$('#simulate-outside').addEventListener('click',()=>simulateTrackingStep(true).catch(e=>toast(e.message,true)));$('#detect-component').addEventListener('click',()=>detectTrackingComponent('DETECT_NEARBY').catch(e=>toast(e.message,true)));$('#stop-component').addEventListener('click',()=>detectTrackingComponent('STOP_USE').catch(e=>toast(e.message,true)));$('#return-component').addEventListener('click',()=>detectTrackingComponent('RETURN_TO_LAB').catch(e=>toast(e.message,true)));$('#tracking-gps-start').addEventListener('click',startStaffGps);$('#tracking-gps-stop').addEventListener('click',stopStaffGps);window.addEventListener('pagehide',stopStaffGps);$('#tracking-zone-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,data=Object.fromEntries(new FormData(form)),message=$('#tracking-zone-message');message.textContent='';data.centerLat=Number(data.centerLat);data.centerLng=Number(data.centerLng);data.radiusMeters=Number(data.radiusMeters);try{await api('/tracking/zones',{method:'POST',body:JSON.stringify(data)});message.textContent='Lab geofence added.';form.reset();await Promise.all([loadTrackingSetup(),loadTrackingPath()]);}catch(error){message.textContent=error.message;message.classList.add('error');}});
$('#report-period').addEventListener('change',async e=>{reportPeriod=e.target.value;try{await loadReports();}catch(x){pageError(x.message);}});
$('#export-csv').addEventListener('click',async()=>{try{const response=await fetch('/api/staff/reports.csv?period='+encodeURIComponent(reportPeriod),{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Could not export report.');const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='smart-campus-visitor-report.csv';a.click();URL.revokeObjectURL(url);}catch(e){toast(e.message,true);}});
$('#create-staff').addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));try{await api('/staff/users',{method:'POST',body:JSON.stringify(data)});e.currentTarget.reset();$('#staff-create-message').textContent='Staff account created. Share the temporary password through a private channel.';await loadPeople();}catch(x){$('#staff-create-message').textContent=x.message;$('#staff-create-message').classList.add('error');}});
$('#refresh-users').addEventListener('click',()=>loadPeople().catch(e=>toast(e.message,true)));
document.querySelector('#asset-rows').addEventListener('change',async e=>{const select=e.target.closest('[data-asset-condition]');if(!select)return;const condition=select.value,note=condition==='GOOD'?'':prompt('Optional condition note (max 240 characters):','')||'';try{await api('/staff/assets/'+encodeURIComponent(select.dataset.assetCondition)+'/condition',{method:'POST',body:JSON.stringify({condition,note})});toast('Equipment condition updated.');await Promise.all([loadAssets(),loadDashboard()]);}catch(err){toast(err.message,true);await loadAssets();}});
$('#asset-create').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),message=$('#asset-create-message');button.disabled=true;message.textContent='';try{await api('/staff/assets',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});form.reset();message.textContent='Equipment added. Print its QR tag from the inventory table.';await loadZones();await Promise.all([loadAssets(),loadDashboard()]);}catch(x){message.textContent=x.message;message.classList.add('error');}finally{button.disabled=false;}});
$('#zone-create').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,message=$('#zone-create-message');message.textContent='';try{await api('/staff/zones',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});form.reset();message.textContent='Zone added.';await loadZones();}catch(x){message.textContent=x.message;message.classList.add('error');}});
$('#notification-button').addEventListener('click',async()=>{try{allNotifications=await api('/staff/notifications');renderNotifications($('#notification-list'),allNotifications);updateNotificationCount(allNotifications);$('#notification-drawer').hidden=false;}catch(e){toast(e.message,true);}});
$('#close-notifications').addEventListener('click',()=>$('#notification-drawer').hidden=true);
$('#signout').addEventListener('click',signOut);$('#signout-side').addEventListener('click',signOut);
async function signOut(){await stopScanner();try{await api('/logout',{method:'POST'});}catch{}location.replace('/staff-login.html');}
$('#mobile-menu').addEventListener('click',()=>{const open=!$('#sidebar').classList.contains('open');$('#sidebar').classList.toggle('open',open);$('#sidebar-overlay').hidden=!open;$('#mobile-menu').setAttribute('aria-expanded',String(open));});
$('#sidebar-overlay').addEventListener('click',()=>{$('#sidebar').classList.remove('open');$('#sidebar-overlay').hidden=true;$('#mobile-menu').setAttribute('aria-expanded','false');});
async function boot(){
  try{
    const session=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'}).then(r=>r.json());
    if(!session.authenticated){location.replace('/staff-login.html');return;}
    if(!['ADMIN','SECURITY','EMPLOYEE'].includes(session.user.role)){location.replace('/visitor.html');return;}
    staff=session.user;csrfToken=session.csrf;
    if(staff.role==='EMPLOYEE')$('#export-csv').hidden=true;
    $('#staff-name').textContent=staff.fullName;$('#staff-role').textContent=staff.role==='ADMIN'?'Administrator':staff.role==='SECURITY'?'Security personnel':'Employee / host';
    $('#staff-avatar').textContent=staff.fullName.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
    document.querySelectorAll('[data-roles]').forEach(el=>{el.hidden=!el.dataset.roles.split(',').includes(staff.role);});
    document.querySelectorAll('[data-roles]').forEach(el=>{if(el.closest('#side-nav')&&!el.hidden)el.querySelector('.nav-text')?.classList.add('nav-text');});
    $('#today-date').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',year:'numeric',month:'short',day:'numeric'});
    await loadZones();const returnDate=new Date(Date.now()+60*60000);returnDate.setMinutes(Math.ceil(returnDate.getMinutes()/30)*30,0,0);$('#asset-return-at').value=new Date(returnDate.getTime()-returnDate.getTimezoneOffset()*60000).toISOString().slice(0,16);
    if(staff.role==='EMPLOYEE'){const accessOption=$('#scan-mode option[value="access"]'),verifyOption=$('#scan-mode option[value="verify-pass"]');accessOption.hidden=true;verifyOption.hidden=true;$('#scan-mode').value='asset-checkout';}
    if(session.loginAt)$('#staff-session-time').textContent='Signed in '+new Date(session.loginAt).toLocaleTimeString();
    await loadDashboard();refreshTimer=setInterval(()=>{loadDashboard().catch(()=>{});if(['approvals','visitors'].includes(currentView))loadPasses(currentView).catch(()=>{});if(currentView==='assets')loadAssets().catch(()=>{});if(currentView==='tracking'){loadTrackingPath().catch(()=>{});loadTrackingAlerts().catch(()=>{});}},15000);
  }catch(e){pageError(e.message);}
}
boot();




