// Team server setup checklist (#865): a new agentd server opens on an empty Overview, so an
// owner sees four items above it (add or invite a node, register a repository, invite a
// person, run a first task), each ticked from GET /api/teamsetup, which reads the ledger,
// never from a click; each open item shows the command and links the place that completes
// it, and the list hides itself once all are done or off agentd server. A developer or viewer
// never reads the route; a refusal or failure shows nothing. Names are text, not markup.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_teamsetup.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>',html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
// ledger is what the server holds; reply builds GET /api/teamsetup from it as the real route does.
function reply(l){const items=[
  {id:'node',done:l.nodes.length>0,count:l.nodes.length,names:l.nodes,command:'agentd server enroll --worker NAME',then:'agentd worker --server URL --ticket-file -',or:'agentd join LINK --worker NAME',place:'nodes'},
  {id:'repository',done:l.repos.length>0,count:l.repos.length,names:l.repos,command:'agentd repo add DIR --route on',place:'settings_repositories'},
  {id:'person',done:l.people>1,count:l.people,pending_invites:l.invites,command:'agentd user invite NAME --email EMAIL',place:'settings_users'},
  {id:'task',done:!!l.task,handoff:l.task,state:l.task?'done':null,command:'agentd new "GOAL" --budget 30m',place:'new_task'}];
  const done=items.every(i=>i.done);return {server:l.server,show:l.server&&!done,done,items}}
function boot(role,ledger,status=200){const requests=[],errors=[];
  const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
  const json=(body,st=200)=>({ok:st<400,status:st,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)});
  const dash={user:'ann',role,now,team:true,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],waiting:[],claims:[],messages:[],inbox:[],checkouts:[]};
  const dom=new JSDOM(html,{url:'http://127.0.0.1:21620/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
    w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
    w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
    w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href),m=opts.method||'GET';requests.push(m+' '+u.pathname);
      if(u.pathname==='/api/auth')return {ok:true,status:204};
      if(u.pathname==='/api/dash')return json(dash);
      if(u.pathname==='/api/teamsetup'){assert.equal(m,'GET','the checklist wrote');if(role!=='owner')return json({ok:false,error:'The setup checklist is for a signed-in owner'},403);return status===200?json(reply(ledger)):json({error:'down'},status)}
      if(u.pathname==='/api/load'||u.pathname==='/api/running')return json({at:now,running:[],tasks:{},agents:{},server:{}});
      if(u.pathname==='/api/issues')return json({issues:[]});
      if(u.pathname==='/api/team')return json({roles:[],members:[],problems:[],handoff_roles:{}});
      if(u.pathname==='/api/chat')return json({chats:[],roles:[],gateway_ready:false});
      return json({})}}});
  return {w:dom.window,doc:dom.window.document,requests,errors}}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<8;i++)await tick()};
(async()=>{
 // A new server: an owner lands on Overview and sees the four items above it, none done.
 const ledger={server:true,nodes:[],repos:[],people:1,invites:0,task:null};
 let t=boot('owner',ledger),{w,doc}=t;await settle();assert(!t.errors.length,t.errors.join('\n'));
 assert(!doc.getElementById('page-overview').hidden,'not on Overview');
 const box=()=>doc.getElementById('teamsetup'),item=id=>box().querySelector('[data-ts-item="'+id+'"]');
 assert(box(),'no checklist on a new server');assert.equal(box().nextElementSibling&&box().nextElementSibling.id,'ov-body','the checklist is not above Overview');
 assert(t.requests.includes('GET /api/teamsetup'),'the checklist was not read');
 assert.deepEqual([...box().querySelectorAll('[data-ts-item]')].map(n=>n.dataset.tsItem),['node','repository','person','task']);
 assert.deepEqual([...box().querySelectorAll('.ts-title')].map(n=>n.textContent),['Add or invite a node','Register a repository','Invite a person','Run a first task']);
 assert.equal(box().querySelector('[data-ts-count]').textContent.split('.')[0],'0 of 4 done');
 const cmd=id=>{const c=item(id).querySelector('[data-setup-command] code');return c&&c.textContent},place=id=>{const a=item(id).querySelector('[data-ts-place]');return a&&a.getAttribute('href')};
 assert.equal(cmd('node'),'agentd server enroll --worker NAME');assert(item('node').textContent.includes('agentd worker --server URL --ticket-file -'),'the node step lacks what runs on the node');
 assert.equal(cmd('repository'),'agentd repo add DIR --route on');assert.equal(cmd('person'),'agentd user invite NAME --email EMAIL');assert.equal(cmd('task'),'agentd new "GOAL" --budget 30m');
 assert.deepEqual(['node','repository','person','task'].map(place),['#team/nodes','#settings/repositories','#team/users','#new']);
 for(const id of ['node','repository','person','task'])assert.equal(item(id).dataset.tsDone,'false',id+' done on a new server');
 // The page writes nothing: every request to the route is a GET (the fixture asserts it).
 // The ledger moves (a node registers, an invitation is pending, a person joins): the next visit ticks them.
 ledger.nodes=['build-1',evil];ledger.invites=1;ledger.people=2;
 w.location.hash='#issues';await settle();w.location.hash='#overview';await settle();
 assert.equal(item('node').dataset.tsDone,'true','a registered node is not ticked');assert(item('node').classList.contains('done'));
 assert(!item('node').querySelector('[data-setup-command]'),'a done item still shows its command');assert(item('node').textContent.includes(evil),'the node name is not shown as text');assert(!box().querySelector('img'),'a name became markup');
 assert.equal(item('person').dataset.tsDone,'true');assert(item('person').querySelector('[data-ts-detail]').textContent.includes('1 invitation pending'));
 assert.equal(item('repository').dataset.tsDone,'false');assert.equal(box().querySelector('[data-ts-count]').textContent.split('.')[0],'2 of 4 done');
 // A first task links to its workspace.
 ledger.task='hof-first';
 w.location.hash='#issues';await settle();w.location.hash='#overview';await settle();
 assert.equal(item('task').querySelector('[data-ts-detail] a').getAttribute('href'),'#issues/hof-first');
 // The last item done: the checklist hides itself.
 ledger.repos=['app'];w.location.hash='#issues';await settle();w.location.hash='#overview';await settle();
 assert(!box(),'the checklist shows with every item done');assert(!t.errors.length,t.errors.join('\n'));
 // Not agentd server (show false): nothing.
 t=boot('owner',{server:false,nodes:[],repos:[],people:1,invites:0,task:null});await settle();assert(!t.doc.getElementById('teamsetup'),'shown off agentd server');
 // A developer or viewer never reads it; a refusal or a failure shows nothing.
 for(const role of ['dev','viewer']){t=boot(role,{server:true,nodes:[],repos:[],people:1,invites:0,task:null});await settle();
   assert(!t.requests.includes('GET /api/teamsetup'),role+' read the checklist');assert(!t.doc.getElementById('teamsetup'),role+' sees the checklist');assert(!t.errors.length,t.errors.join('\n'))}
 t=boot('owner',{server:true,nodes:[],repos:[],people:1,invites:0,task:null},500);await settle();assert(!t.doc.getElementById('teamsetup'),'a failed read shows a checklist');assert(!t.errors.length,t.errors.join('\n'));
 console.log('teamsetup ok');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
