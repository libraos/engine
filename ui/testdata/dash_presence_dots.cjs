// Presence (libraos/core#1567): Team > Nodes and devices and Team > Users show each
// person's, device's and node's presence from the server's fields (online, last_seen,
// presence, presence_label, last_sync; computed in presence.go): a green dot online, amber
// "online · not syncing", grey "offline · last seen …" and "never seen", always with the
// text label beside the dot (never colour alone), and a title with the name, last seen,
// last sync and last mirror. A person is online when any device is; their devices keep
// their own dots. A server that sends no presence (older) shows no mark.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_presence_dots.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),ago=ms=>new Date(Date.now()-ms).toISOString(),evil='<img src=x onerror=alert(1)>';
const on={online:true,presence:'online',presence_label:'online'},off=(seen,label)=>({online:false,presence:'offline',presence_label:label,last_seen:seen});
const card=(name,person,extra)=>({name,person,kind:'worker',host:name+'.lan',protocol:2,tools:['codex'],models:[],labels:[],repos:['acme/alpha'],capacity:2,accept_server_work:true,state:'idle',why:null,local_workers:0,leases:0,drained:false,registered:now,seen:now,seen_ago:'5s',offline:false,state_at:null,...on,last_seen:now,last_sync:null,...extra});
let nodes=[card('alice-box','alice',{mirrored:ago(6e4)}),card('bob-box','bob',{offline:true,seen_ago:'2h',...off(ago(2*36e5),'offline · last seen 2h ago')})];
let devices={scope:'all',devices:[
  {id:'dev-a1',kind:'cli',person:'alice',worker:null,label:'laptop '+evil,created:ago(864e5),last_seen:ago(6e4),last_sync:ago(6e4),protocol:2,state:'active',revoked:null,revoked_by:null,...on},
  {id:'dev-a2',kind:'desktop',person:'alice',worker:null,label:'desk',created:ago(864e5),protocol:2,state:'active',revoked:null,revoked_by:null,...off(ago(3*36e5),'offline · last seen 2h ago'),last_sync:ago(3*36e5)},
  {id:'dev-b1',kind:'cli',person:'bob',worker:null,label:'bob laptop',created:ago(864e5),last_seen:ago(3e4),last_sync:ago(3e4),protocol:2,state:'active',revoked:null,revoked_by:null,online:true,presence:'not_syncing',presence_label:'online · not syncing',presence_why:'server sync was skipped in 9 of the last hour\'s 12 passes'},
  {id:'dev-c1',kind:'cli',person:'carol',worker:null,label:null,created:ago(36e5),last_seen:null,last_sync:null,protocol:2,state:'active',revoked:null,revoked_by:null,online:false,presence:'never',presence_label:'never seen'}]};
let members=[{name:'alice',role:'owner',sessions:0,...on,last_seen:ago(6e4),devices_online:1,devices_total:2},
  {name:'bob',role:'dev',sessions:0,online:true,presence:'not_syncing',presence_label:'online · not syncing',last_seen:ago(3e4),devices_online:1,devices_total:1},
  {name:'carol',role:'dev',sessions:0,online:false,presence:'never',presence_label:'never seen',last_seen:null,devices_online:0,devices_total:1}];
let dash={user:'alice',role:'owner',now,team:true,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],waiting:[],claims:[],messages:[],inbox:[],checkouts:[]};
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const json=(body,status=200)=>({ok:status<400,status,json:async()=>body,text:async()=>JSON.stringify(body)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#team/nodes',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')return json(dash);
  if(u.pathname==='/api/nodes')return json({nodes,server_version:'v0.1.14',mirror_hosts:[],mirror_copies:[]});
  if(u.pathname==='/api/queue')return json({queue:[]});
  if(u.pathname==='/api/devices')return json(devices);
  if(u.pathname==='/api/team')return json({roles:[],members,problems:[],handoff_roles:{}});
  if(u.pathname==='/api/settings')return json({config:{},members:[],invites:[]});
  if(u.pathname==='/api/repositories')return json({repositories:[]});
  if(u.pathname==='/api/chat')return json({chats:[],roles:[],gateway_ready:false});
  return json({})}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
const view=()=>doc.querySelector('#team-view');
const mark=root=>{assert(root,'no element');const m=root.querySelector('[data-presence]');assert(m,'no presence mark in '+root.textContent);return m};
const check=(m,state,dot,label)=>{assert.equal(m.dataset.presence,state);assert(m.querySelector('.dot').classList.contains(dot),state+' dot is not '+dot+': '+m.querySelector('.dot').className);
  assert.equal(m.querySelector('.presence-label').textContent,label,'the label is the text beside the dot');assert.equal(m.querySelector('.dot').getAttribute('aria-hidden'),'true')};
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 // Nodes and devices: each node and device row carries its dot with its label.
 const node=n=>view().querySelector('[data-node="'+n+'"]'),dev=id=>view().querySelector('[data-device="'+id+'"]');
 check(mark(node('alice-box')),'online','idle','online');
 assert(mark(node('alice-box')).title.includes('last mirror'),'the title lacks the last mirror: '+mark(node('alice-box')).title);
 check(mark(node('bob-box')),'offline','offline','offline · last seen 2h ago');
 check(mark(dev('dev-a1')),'online','idle','online');
 const t=mark(dev('dev-a1')).title;assert(t.includes('laptop')&&t.includes('last seen')&&t.includes('last sync'),'the title lacks name, last seen or last sync: '+t);
 assert(!dev('dev-a1').querySelector('img'),'a device label became markup');
 // The server's label was written at an earlier poll (2h); the page says last_seen through its own formatter (whenText), so it reads 3h.
 check(mark(dev('dev-a2')),'offline','offline','offline · last seen 3h ago');
 check(mark(dev('dev-b1')),'not_syncing','stale','online · not syncing');assert(mark(dev('dev-b1')).title.includes('skipped in 9'),'the not syncing title does not say why');
 check(mark(dev('dev-c1')),'never','offline','never seen');assert(mark(dev('dev-c1')).title.includes('never seen'));
 // A person's own presence heads their group: alice online with one device offline.
 check(mark(view().querySelector('[data-person-presence="alice"]')),'online','idle','online');
 check(mark(view().querySelector('[data-person-presence="bob"]')),'not_syncing','stale','online · not syncing');
 check(mark(view().querySelector('[data-person-presence="carol"]')),'never','offline','never seen');
 assert(!view().querySelector('[data-person-presence="Server"]'),'the Server group has a person mark');
 // Users: a person's mark beside the name, each device's in the device list.
 w.location.hash='#team/users';await settle();assert(!errors.length,errors.join('\n'));
 const user=n=>view().querySelector('tr[data-user="'+n+'"]');
 check(mark(user('alice').querySelector('[data-user-presence="alice"]')),'online','idle','online');
 check(mark(user('alice').querySelector('[data-user-device="dev-a2"]')),'offline','offline','offline · last seen 3h ago');
 check(mark(user('alice').querySelector('[data-user-device="dev-a1"]')),'online','idle','online');
 check(mark(user('carol').querySelector('[data-user-presence="carol"]')),'never','offline','never seen');
 // An older server sends no presence: no mark, nothing breaks.
 members=members.map(({name,role,sessions})=>({name,role,sessions}));devices={scope:'all',devices:devices.devices.map(({presence,presence_label,online,...v})=>v)};
 w.eval('TEAM.listsAt=0;DEVICES.at=0;teamLoadLists();refresh()');await settle();assert(!errors.length,errors.join('\n'));
 assert(user('alice')&&!user('alice').querySelector('[data-presence]'),'a mark with no presence fields');
 console.log('dash_presence_dots: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');w.close()})().catch(e=>{console.error(e);process.exit(1)});
