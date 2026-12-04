// Presence wherever a node is named (libraos/core#1567): a task mirrored from a user's device is
// "on NODE", and that node's presence (GET /api/nodes' mirror_hosts, each with its device's
// presence fields, computed in presence.go) is drawn beside it on Tasks' cards, the Agents rows,
// Home's Working group, the task's own page and Overview's Running table (a leased worker's node
// from its node card): the dot and its text label, never the colour alone. On Team > Nodes and
// devices a person's group is an expand: its summary has the person's mark and how many of their
// machines are online; open, it lists each device with its own dot. A host the server has no
// presence for (an older server, or no device known) shows the tag alone.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_presence_hosts.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),ago=ms=>new Date(Date.now()-ms).toISOString();
const on={online:true,presence:'online',presence_label:'online'},off=(seen,label)=>({online:false,presence:'offline',presence_label:label,last_seen:seen});
const mir=(id,node,person,extra)=>({id,state:'claimed',to:'any',goal:'Task '+id,origin:'host',host:node,mirror:{node,person,read_only:true},read_only:true,dispatched:now,worker:'claude',worker_running:true,mark:'working',attempts:[{tool:'claude',running:true,started:now}],created:now,updated:now,updated_ago:'1m',project:'acme/widget',from_user:person,source:'interactive',...extra});
const tasks=[mir('hof-a1','alice-laptop','alice'),mir('hof-b1','bob-desk','bob'),mir('hof-c1','carol-box','carol')];
let hosts=[{person:'alice',node:'alice-laptop',mirrored:ago(6e4),rows:3,device:'laptop',...on,last_seen:ago(3e4),last_sync:ago(3e4)},
  {person:'bob',node:'bob-desk',mirrored:ago(2*36e5),rows:1,device:'desk',...off(ago(2*36e5),'offline · last seen 2h ago'),last_sync:ago(2*36e5)},
  {person:'carol',node:'carol-box',mirrored:ago(6e4),rows:1}];
const card=(name,person,extra)=>({name,person,kind:'worker',host:name+'.lan',protocol:2,tools:['codex'],models:[],labels:[],repos:['acme/widget'],capacity:2,accept_server_work:true,state:'idle',why:null,local_workers:0,leases:1,drained:false,registered:now,seen:now,seen_ago:'5s',offline:false,state_at:null,...on,last_seen:now,last_sync:null,...extra});
let nodes=[card('alice-gpu','alice'),card('shared-runner',null,{offline:true,...off(ago(36e5),'offline · last seen 1h ago')}),card('carol-box',null)];
const devices={scope:'all',devices:[
  {id:'dev-a1',kind:'cli',person:'alice',worker:null,label:'laptop',created:ago(864e5),protocol:2,state:'active',revoked:null,revoked_by:null,...on,last_seen:ago(3e4),last_sync:ago(3e4)},
  {id:'dev-a2',kind:'worker',person:'alice',worker:'alice-gpu',label:null,created:ago(864e5),protocol:2,state:'active',revoked:null,revoked_by:null,...on,last_seen:now,last_sync:null},
  {id:'dev-a3',kind:'desktop',person:'alice',worker:null,label:'tablet',created:ago(864e5),protocol:2,state:'active',revoked:null,revoked_by:null,...off(ago(3*36e5),'offline · last seen 3h ago')},
  {id:'dev-b1',kind:'desktop',person:'bob',worker:null,label:'desk',created:ago(864e5),protocol:2,state:'active',revoked:null,revoked_by:null,...off(ago(2*36e5),'offline · last seen 2h ago')},
  {id:'dev-b2',kind:'cli',person:'bob',worker:null,label:'old laptop',created:ago(864e5),protocol:2,state:'revoked',revoked:ago(36e5),revoked_by:'alice',online:false,presence:'offline',presence_label:'offline · last seen 9h ago'}]};
const members=[{name:'alice',role:'owner',sessions:0,...on,last_seen:now,devices_online:2,devices_total:3},{name:'bob',role:'dev',sessions:0,...off(ago(2*36e5),'offline · last seen 2h ago'),devices_online:0,devices_total:1}];
const running=[{id:'hof-a1',goal:'Task hof-a1',person:'alice',node:'alice-laptop',where:'host',host_person:'alice',worker_state:'running',started:now},
  {id:'hof-r1',goal:'Leased task',person:'alice',node:'shared-runner',where:'remote',worker_state:'running',started:now},
  {id:'hof-l1',goal:'Local task',person:'alice',node:'server-host',where:'local',worker_state:'running',started:now}];
const dash={user:'alice',role:'owner',now,team:true,dispatch:true,attention_version:1,handoff_list:tasks,done:[],sessions:[],left:[],unlinked:[],waiting:[],claims:[],messages:[],inbox:[],checkouts:[]};
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const json=(body,status=200)=>({ok:status<400,status,json:async()=>body,text:async()=>JSON.stringify(body)});
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const nodeReply=()=>json({nodes,server_version:'v0.1.14',mirror_hosts:hosts,mirror_copies:[]});
function page(hash,snapshot=dash,readNodes=nodeReply){return new JSDOM(html,{url:'http://127.0.0.1:21620/'+hash,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')return json(snapshot);
  if(u.pathname==='/api/nodes')return readNodes();
  if(u.pathname==='/api/devices')return json(devices);
  if(u.pathname==='/api/queue')return json({queue:[]});
  if(u.pathname==='/api/team')return json({roles:[],members,problems:[],handoff_roles:{}});
  if(u.pathname==='/api/load')return json({at:now,tasks:{waiting_person:0}});
  if(u.pathname==='/api/running')return json({at:now,running});
  if(u.pathname==='/api/issue'&&u.searchParams.get('ref')==='hof-b1')return json({kind:'handoff',ref:'hof-b1',title:'Task hof-b1',mirror:true,read_only:true,node:'bob-desk',person:'bob',mirrored:ago(2*36e5),mirrored_ago:'2h',state:'claimed',issues:[],body:{goal:'Task hof-b1'},tree:[{...tasks[1],focus:true,log:[]}]});
  if(u.pathname==='/api/settings')return json({config:{},members:[],invites:[]});
  if(u.pathname==='/api/chat')return json({chats:[],roles:[],gateway_ready:false});
  return json({})}}})}
const dom=page('#issues?view=all&layout=board');
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<8;i++)await tick()};
// Every mark: the state, its dot's colour class, the label written beside it, and the dot hidden from screen readers.
const check=(m,state,dot,label,where)=>{assert(m,'no presence mark '+where);assert.equal(m.dataset.presence,state,where);
  const d=m.querySelector('.dot');assert(d&&d.classList.contains(dot),where+': '+state+' dot is not '+dot+': '+(d&&d.className));
  const l=m.querySelector('.presence-label');assert(l&&l.textContent===label,where+': the label beside the dot is '+(l&&l.textContent)+', want '+label);
  assert.equal(d.getAttribute('aria-hidden'),'true',where+': the dot is read out');assert(m.textContent.trim()===label,where+': the mark reads '+m.textContent)};
const markIn=(root,where)=>{assert(root,'nothing at '+where);return root.querySelector('[data-presence]')};
const hostOn=(root,node,where)=>{assert(root,'nothing at '+where);const h=root.querySelector('[data-host-on="'+node+'"]');assert(h,'no "on '+node+'" at '+where+': '+root.textContent.slice(0,200));assert(h.textContent.includes('on '+node));return h};
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 // Tasks (the board): each mirrored task's card names its node with the node's presence.
 const cardOf=id=>doc.querySelector('#board [data-ref="'+id+'"]');
 check(markIn(hostOn(cardOf('hof-a1'),'alice-laptop','Tasks card a1')),'online','idle','online','Tasks card a1');
 check(markIn(hostOn(cardOf('hof-b1'),'bob-desk','Tasks card b1')),'offline','offline','offline · last seen 2h ago','Tasks card b1');
 const t=markIn(hostOn(cardOf('hof-a1'),'alice-laptop','')).title;assert(t.includes('alice-laptop')&&t.includes('device laptop')&&t.includes('last seen')&&t.includes('last sync')&&t.includes('last mirror'),'the title lacks the node, device, last seen, sync or mirror: '+t);
 // The title's times are the page's formatter's (region:time: the viewer's zone, never the ISO text).
 assert(t.includes('last seen '+w.eval('fmtTime')(hosts[0].last_seen,'datetime',true)),'the title\'s last seen is not fmtTime\'s: '+t);
 assert(!/\d{4}-\d\d-\d\dT\d\d/.test(t),'the title shows an ISO time: '+t);
 // The List layout's rows name the node with the same mark.
 w.location.hash='#issues?view=all&layout=list';await settle();
 const lrow=id=>doc.querySelector('[data-ref="'+id+'"]');
 check(markIn(hostOn(lrow('hof-a1'),'alice-laptop','Tasks list a1')),'online','idle','online','Tasks list a1');
 check(markIn(hostOn(lrow('hof-b1'),'bob-desk','Tasks list b1')),'offline','offline','offline · last seen 2h ago','Tasks list b1');
 w.location.hash='#issues?view=all&layout=board';await settle();
 // A host the server gave no presence keeps its tag, even if a dedicated worker uses the same name.
 const c=cardOf('hof-c1');assert(c&&c.querySelector('.host-tag')&&c.querySelector('.host-tag').textContent==='on carol-box'&&!c.querySelector('[data-presence]'),'carol-box has a guessed mark: '+(c&&c.textContent));
 // Agents: the rows say the same.
 w.location.hash='#agents';await settle();
 const row=id=>doc.querySelector('.ag-row[data-agent-id="'+id+'"]');
 check(markIn(hostOn(row('hof-a1'),'alice-laptop','Agents row a1')),'online','idle','online','Agents row a1');
 check(markIn(hostOn(row('hof-b1'),'bob-desk','Agents row b1')),'offline','offline','offline · last seen 2h ago','Agents row b1');
 // The personal app's Home draws its Working group before the nodes response arrives.
 // A server that serves the presence feed updates the visible rows as soon as it replies.
 let sendNodes;const pendingNodes=new Promise(resolve=>{sendNodes=resolve});
 const app=page('#home?by=anyone',{...dash,mode:'app'},()=>pendingNodes);
 try{
  await settle();
  const home=app.window.document.getElementById('app-page');assert(home&&!home.hidden,'app Home did not open');
  const working=()=>home.querySelector('[data-home-group="working"]'),hr=id=>working().querySelector('[data-home-row="'+id+'"]');
  assert(hr('hof-a1')?.querySelector('.host-tag'),'Home Working has no host tag while loading');
  assert(!hr('hof-a1').querySelector('[data-presence]'),'Home Working guessed presence while loading');
  sendNodes(nodeReply());await settle();
  check(markIn(hostOn(hr('hof-a1'),'alice-laptop','Home Working a1')),'online','idle','online','Home Working a1');
  check(markIn(hostOn(hr('hof-b1'),'bob-desk','Home Working b1')),'offline','offline','offline · last seen 2h ago','Home Working b1');
 }finally{app.window.close()}
 // The task's own page: "on NODE" in its status line.
 w.location.hash='#issues/hof-b1';await settle();
 const det=doc.getElementById('issue-detail');check(markIn(hostOn(det.querySelector('.mirror-status'),'bob-desk','task page'),'task page'),'offline','offline','offline · last seen 2h ago','task page');
 // A shared dashboard token has no username. A directly opened task can be absent from its snapshot.
 const direct=page('#issues/hof-b1',{...dash,user:null,role:null,handoff_list:[]});
 try{
  await settle();
  const status=direct.window.document.querySelector('#issue-detail .mirror-status');
  check(markIn(hostOn(status,'bob-desk','linked task page')),'offline','offline','offline · last seen 2h ago','linked task page');
 }finally{direct.window.close()}
 // The team dashboard's Home opens Overview. Its Running table uses the mirrored host or node card.
 w.location.hash='#home';await settle();
 const rr=id=>doc.querySelector('[data-running="'+id+'"]');assert(rr('hof-a1'),'no running rows: '+(doc.getElementById('ov-body')||doc.body).textContent.slice(0,300));
 check(markIn(rr('hof-a1').querySelector('[data-label="Node"]'),'Running a1'),'online','idle','online','Running a1');
 check(markIn(rr('hof-r1').querySelector('[data-label="Node"]'),'Running r1'),'offline','offline','offline · last seen 1h ago','Running r1');
 assert(!rr('hof-l1').querySelector('[data-presence]'),'this host got a mark');
 // Team > Nodes and devices: a person's group is an expand with their mark and how many machines are online.
 w.location.hash='#team/nodes';await settle();assert(!errors.length,errors.join('\n'));
 const grp=p=>doc.querySelector('#team-view [data-node-group="'+p+'"]');
 const a=grp('alice'),b=grp('bob');assert(a&&a.tagName==='DETAILS'&&b&&b.tagName==='DETAILS','a person\'s group is not an expand');
 assert(a.open,'the signed-in person\'s own group starts closed');assert(!b.open,'another person\'s group starts open');
 assert(grp('Server')&&grp('Server').tagName==='SECTION','the Server group became an expand');
 const sum=a.querySelector(':scope>summary');check(sum.querySelector('[data-person-presence="alice"] [data-presence]'),'online','idle','online','alice summary');
 // alice: the gpu node (its device under it, one machine), the laptop online, the tablet offline.
 assert.equal(sum.querySelector('[data-person-online="alice"]').textContent,'2 of 3 online');
 const bs=b.querySelector(':scope>summary');check(bs.querySelector('[data-presence]'),'offline','offline','offline · last seen 2h ago','bob summary');
 assert.equal(bs.querySelector('[data-person-online="bob"]').textContent,'0 of 1 online','a revoked device was counted');
 // Expanding Bob lists each device with its own dot and keeps the disclosure focused during redraw.
 bs.focus();bs.click();await tick();assert(b.open,'clicking the summary did not expand Bob');
 w.eval('teamDraw()');await settle();
 const b2=grp('bob');assert(b2.open,'expanding did not hold across a redraw');
 assert.equal(doc.activeElement,b2.querySelector(':scope>summary'),'redraw moved focus away from the summary');
 check(markIn(b2.querySelector('[data-device="dev-b1"]'),'bob desk'),'offline','offline','offline · last seen 2h ago','bob desk');
 assert(!b2.querySelector('[data-device="dev-b2"] [data-presence]'),'a revoked device has a presence mark');
 const a2=grp('alice');check(markIn(a2.querySelector('[data-device="dev-a1"]'),'alice laptop'),'online','idle','online','alice laptop');
 check(markIn(a2.querySelector('[data-device="dev-a3"]'),'alice tablet'),'offline','offline','offline · last seen 3h ago','alice tablet');
 check(markIn(a2.querySelector('[data-node="alice-gpu"]'),'alice gpu'),'online','idle','online','alice gpu');
 a2.querySelector(':scope>summary').click();await tick();assert(!a2.open,'clicking the summary did not collapse Alice');
 w.eval('teamDraw()');await settle();assert(!grp('alice').open,'closing did not hold across a redraw');
 // Never colour alone: every mark on every page drawn has its label written out.
 for(const m of doc.querySelectorAll('[data-presence]'))assert(m.querySelector('.presence-label').textContent.trim(),'a mark with no label: '+m.outerHTML.slice(0,160));
 // An older server: no presence fields, so tags alone and nothing breaks.
 hosts=hosts.map(({person,node,mirrored,rows})=>({person,node,mirrored,rows}));nodes=nodes.map(({presence,presence_label,online,...n})=>n);
 w.eval('NODES.at=0;nodesLoad()');await settle();w.location.hash='#issues?view=all&layout=board';await settle();
 const ca=cardOf('hof-a1');assert(ca&&ca.querySelector('.host-tag')&&!ca.querySelector('[data-presence]'),'a mark with no presence fields');
 assert(!errors.length,errors.join('\n'));
 console.log('dash_presence_hosts: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');w.close()})().catch(e=>{console.error(e);process.exit(1)});
