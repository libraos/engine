// Your own devices (libraos/core#856): signed in with their own sign-in (a
// cookie, no shared token), Account > Your devices lists theirs from GET /api/devices
// (kind, name, enrolled, last contact; never anyone else's), active first, and each
// active one has Revoke behind a confirmation that posts {device} to POST
// /api/devices/revoke with no token header; Cancel posts nothing; a refusal stays in
// the sheet; a revoked device has no button. A viewer has it too: taking back your own
// device is not a write to the team's work. Their own person page shows the same
// Revoke on their devices, never the owner's /api/action device_revoke.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_mydevices.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
let dash={user:'vic',role:'viewer',team:true,now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],waiting:[],claims:[],messages:[],inbox:[],checkouts:[]};
const members=[{name:'boss',role:'owner'},{name:'vic',role:'viewer'}];
let devices=[
 {id:'dev-old',kind:'cli',person:'vic',worker:null,label:'old laptop',created:now,last_seen:null,state:'revoked',revoked:now,revoked_by:'vic'},
 {id:'dev-lap',kind:'cli',person:'vic',worker:null,label:'laptop '+evil,created:now,last_seen:now,state:'active',revoked:null,revoked_by:null},
 {id:'dev-box',kind:'worker',person:'vic',worker:'vic-box',label:null,created:now,last_seen:null,state:'active',revoked:null,revoked_by:null}];
let refuse=false;const posts=[],calls=[],errors=[];
const json=(body,status=200)=>({ok:status<400,status,json:async()=>body,text:async()=>JSON.stringify(body)});
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#home',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);calls.push((opts.method||'GET')+' '+u.pathname);
  if(u.pathname==='/api/auth')return {ok:true,status:204,json:async()=>({})};
  if(u.pathname==='/api/dash')return json(dash);
  if(u.pathname==='/api/devices')return json({scope:'own',devices});
  if(u.pathname==='/api/devices/revoke'){posts.push({body:JSON.parse(opts.body),headers:opts.headers||{}});
   if(refuse)return json({ok:false,error:'not_yours',message:'no device dev-lap of yours'},403);
   devices=devices.map(v=>v.id===JSON.parse(opts.body).device?{...v,state:'revoked',revoked:now,revoked_by:'vic'}:v);return json({ok:true,revoked:JSON.parse(opts.body).device})}
  if(u.pathname==='/api/action'){posts.push({action:JSON.parse(opts.body)});return json({ok:true})}
  if(u.pathname==='/api/nodes')return json({nodes:[]});
  if(u.pathname==='/api/settings')return json({owner:false,users:[members[1]],invites:[],account:{},config:{}});
  if(u.pathname==='/api/team'){if(!u.searchParams.has('member'))return json({members,roles:[],problems:[],handoff_roles:{}});
   return json({kind:'member',name:'vic',member:{role:'viewer'},from:now,to:now,ip_visible:false,period:{states:{}},grants:[],nodes:[],devices,activity:[]})}
  if(u.pathname==='/api/chat')return json({chats:[],roles:[],gateway_ready:false});
  return json({})}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<8;i++)await tick()};
const box=()=>doc.getElementById('account-devices'),row=id=>box().querySelector('[data-account-device="'+id+'"]');
const dialog=()=>doc.querySelector('dialog.sheet'),foot=label=>[...dialog().querySelectorAll('button')].find(b=>b.textContent===label);
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 assert(calls.includes('GET /api/devices'),'the signed-in person\'s devices are never read: '+calls.join(', '));
 // Account > Your devices: active first, then revoked; kind, name, enrolled and last contact.
 assert(box()&&!box().hidden,'no Your devices in the Account menu');assert(box().textContent.includes('Your devices'));
 assert.deepEqual([...box().querySelectorAll('[data-account-device]')].map(n=>n.dataset.accountDevice),['dev-lap','dev-box','dev-old']);
 const lap=row('dev-lap').textContent;for(const want of ['laptop','cli','enrolled','seen'])assert(lap.includes(want),'laptop row lacks '+want+': '+lap);
 assert(lap.includes(evil)&&!row('dev-lap').querySelector('img'),'a label became markup');
 assert(row('dev-box').textContent.includes('worker vic-box')&&row('dev-box').textContent.includes('never seen'));
 assert(row('dev-old').textContent.includes('revoked'));assert(!row('dev-old').querySelector('button'),'a revoked device has Revoke');
 const btn=id=>row(id).querySelector('button[data-device-action="revoke-own"]');assert(btn('dev-lap')&&btn('dev-box'),'an active device has no Revoke for a viewer');
 // Cancel posts nothing; Revoke posts {device} to /api/devices/revoke, with no token header.
 btn('dev-box').click();await settle();assert(dialog(),'Revoke has no confirmation');assert(dialog().textContent.includes('dev-box'),'the sheet does not name the device');
 foot('Cancel').click();await settle();assert(!dialog());assert.equal(posts.length,0,'closing the sheet wrote something');
 btn('dev-box').click();await settle();foot('Revoke').click();await settle();
 assert.equal(posts.length,1,'no revoke posted');const p=posts.pop();assert.deepEqual(p.body,{device:'dev-box'});
 assert(!('X-Dash-Token' in p.headers)&&!('Authorization' in p.headers),'the revoke sent a token');
 assert(!dialog(),'the sheet stayed open after the revoke');
 assert(row('dev-box').textContent.includes('revoked')&&!btn('dev-box'),'the revoked device still shows as active');
 // A refusal stays in the sheet with the server's words.
 refuse=true;btn('dev-lap').click();await settle();foot('Revoke').click();await settle();
 assert(dialog(),'a refused revoke closed the sheet');assert(dialog().textContent.includes('no device dev-lap of yours'),'the refusal is not shown: '+dialog().textContent);
 foot('Cancel').click();await settle();refuse=false;posts.length=0;
 // Their own person page: the same Revoke, never /api/action.
 w.location.hash='#team/member/vic';await settle();
 const page=doc.getElementById('team-view');const own=page&&page.querySelector('[data-device="dev-lap"] button[data-device-action="revoke-own"]');
 assert(own,'the own person page has no Revoke: '+(page&&page.textContent));
 assert(!page.querySelector('button[data-device-action="revoke"]'),'a non-owner got the owner\'s Revoke');
 own.click();await settle();foot('Revoke').click();await settle();
 assert.equal(posts.length,1);assert.deepEqual(posts[0].body,{device:'dev-lap'});assert(!posts.some(x=>x.action),'the own revoke went through /api/action');
 assert(!errors.length,errors.join('\n'));
 console.log('dash_mydevices: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');w.close();
})().catch(e=>{console.error(e&&e.stack||e);process.exit(1)});
