// The Audit log page, for owners: Settings > Access links to it; it reads GET /api/audit
// newest first under the filters, marks agent actors with the person they acted for,
// pages by id (Older, Newer, Newest), downloads the same filters' rows as CSV, and shows
// the chain's verify state. Every request it makes is a GET. Anyone else reads that it is
// owner-only and the page asks the server nothing. Runs in every mode:
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_audit.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
// 250 records, ids 1..250; the page reads them newest first, 100 a page.
const all=[];for(let i=1;i<=250;i++)all.push({id:i,ts:now,actor:i%2?'alice':'',actor_kind:i%2?'agent':'token',device:i%2?'host:h session:claude-'+i:'ip:127.0.0.1',via:'cli',action:i%3?'cli:handoff_done':'POST /api/action:approve',target:'hof-'+i+evil,project:'o/r',result:i%5?'ok':'refused',reason:i%5?'':'403 forbidden',
 agent:i%2===1,on_behalf_of:i%2?'alice':'',session:i%2?'claude-'+i:''});
let role='owner',verify={ok:true,records:250,links:249,keyed:250,first_id:1,last_id:250};const requests=[];
const dash=()=>({user:role==='owner'?'alice':'bob',role,now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},members:[{name:'alice',role:'owner'}]});
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#inbox',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:process.env.DASH_UI_PHONE==='1'&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.URL.createObjectURL=b=>{w.exported=b;return 'blob:x'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){w.downloaded=this.getAttribute('download')};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);let body={},status=200,text=null;requests.push({path:u.pathname,method:opts.method||'GET',q:u.searchParams});
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')body=dash();
  else if(u.pathname==='/api/issues')body={issues:[]};
  else if(u.pathname==='/api/audit'){const q=u.searchParams;if(role!=='owner'){status=403;text='the audit log is for owners'}
   else{let recs=all.filter(r=>(!q.get('actor')||r.actor===q.get('actor'))&&(!q.get('result')||r.result===q.get('result'))&&(!q.get('action')||r.action.startsWith(q.get('action'))));
    if(q.get('order')==='desc')recs=recs.slice().reverse();const before=+q.get('before')||0;if(before)recs=recs.filter(r=>r.id<before);
    if(q.get('format')==='csv')text='id,actor\n'+recs.map(r=>r.id+','+r.actor).join('\n');
    else{const lim=+q.get('limit')||200;body={records:recs.slice(0,lim),more:recs.length>lim};if(q.get('verify')==='1')body.verify=verify}}}
  const t=text===null?JSON.stringify(body):text;
  return {ok:status<400,status,json:async()=>JSON.parse(t),text:async()=>t,blob:async()=>({csv:t})}}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<4;i++)await tick()},go=async h=>{w.location.hash=h;await settle()};
const ids=()=>[...doc.querySelectorAll('#aud-body tbody tr[data-aud-id]')].map(r=>+r.dataset.audId),btn=k=>doc.querySelector('[data-aud-page="'+k+'"]'),audits=()=>requests.filter(r=>r.path==='/api/audit'&&r.q.get('verify')!=='1');
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 // Settings > Access links to it, for an owner.
 assert(doc.querySelector('#settings-sections a[data-section="audit"][href="#audit"]'),'Settings has no Audit log link');
 await go('#audit');
 assert(!doc.getElementById('page-audit').hidden,'the Audit page is hidden');
 assert(doc.getElementById('page-title').textContent.includes('Audit log'));
 // Newest first, a page of 100, and the verify state.
 assert.deepEqual(ids().slice(0,3),[250,249,248]);assert.equal(ids().length,100);
 const v=doc.getElementById('aud-verify');assert.equal(v.dataset.audVerify,'ok');assert(/^Chain intact: 250 records, ids 1 to 250\.$/.test(v.textContent),v.textContent);
 assert(audits().every(r=>r.q.get('order')==='desc'||r.q.get('verify')==='1'),'a page read is not newest first');
 // Agent actors are marked with the person they act for; others are not.
 const row=id=>doc.querySelector('#aud-body tr[data-aud-id="'+id+'"]'),cells=id=>[...row(id).children].map(c=>c.textContent);
 assert(row(249).querySelector('[data-aud-agent]'),'an agent actor is not marked');assert.equal(cells(249)[3],'alice');assert(cells(249)[2].includes('claude-249'));
 assert(!row(250).querySelector('[data-aud-agent]'),'a token is marked as an agent');assert.equal(cells(250)[2],'No');assert.equal(cells(250)[3],'—');
 // Target text stays text.
 assert(!doc.querySelector('#aud-body img'),'a target was read as HTML');
 // Paging: Older, then Newer and Newest come back.
 assert(btn('newer').disabled&&btn('newest').disabled&&!btn('older').disabled);
 btn('older').click();await settle();assert.deepEqual([ids()[0],ids().at(-1)],[150,51]);assert.equal(audits().at(-1).q.get('before'),'151');
 btn('older').click();await settle();assert.deepEqual([ids()[0],ids().at(-1)],[50,1]);assert(btn('older').disabled,'Older on the last page');
 btn('newer').click();await settle();assert.deepEqual(ids()[0],150);
 btn('newest').click();await settle();assert.deepEqual(ids()[0],250);assert(btn('newest').disabled);
 // Filters: into the request, and the address.
 doc.getElementById('aud-actor').value='alice';doc.getElementById('aud-result').value='refused';doc.getElementById('aud-action').value='cli:';
 doc.getElementById('aud-since').value='7d';doc.getElementById('aud-target').value='hof-5';doc.getElementById('aud-project').value='o/r';doc.getElementById('aud-until').value='2030-01-01';
 doc.getElementById('aud-apply').click();await settle();
 const q=audits().at(-1).q;for(const [k,val] of Object.entries({actor:'alice',result:'refused',action:'cli:',since:'7d',until:'2030-01-01',target:'hof-5',project:'o/r',order:'desc'}))assert.equal(q.get(k),val,k);
 assert(/^#audit\?/.test(w.location.hash)&&w.location.hash.includes('actor=alice'),'the filters are not in the address: '+w.location.hash);
 // Export: the same filters, as CSV.
 doc.getElementById('aud-export').click();await settle();
 const x=audits().at(-1).q;assert.equal(x.get('format'),'csv');for(const k of ['actor','result','action','since','until','target','project'])assert.equal(x.get(k),q.get(k),'export lost '+k);assert(!x.get('limit')&&!x.get('before'),'the export is cut to a page');
 assert(/^audit-\d{8}-\d{6}\.csv$/.test(w.downloaded),'no CSV download: '+w.downloaded);assert(w.exported&&w.exported.csv.startsWith('id,actor'));
 // A reload keeps the filters from the address.
 await go('#inbox');await go('#audit?actor=alice&result=ok');assert.equal(doc.getElementById('aud-actor').value,'alice');assert.equal(audits().at(-1).q.get('result'),'ok');
 // Clear empties them.
 doc.getElementById('aud-clear').click();await settle();assert.equal(doc.getElementById('aud-actor').value,'');assert(!audits().at(-1).q.get('actor'));
 // A broken chain says so.
 verify={ok:false,records:3,problems:['record 2: hash does not match'+evil]};doc.getElementById('aud-refresh').click();await settle();
 assert.equal(v.dataset.audVerify,'failed');assert(v.textContent.startsWith('Chain check failed: record 2'),v.textContent);
 // Every request is a read.
 assert(requests.every(r=>r.method==='GET'),'the page wrote');
 // Anyone else: no link, a card, and no request.
 role='dev';w.eval('refresh()');await settle();await go('#inbox');const before=audits().length;await go('#audit');
 assert(!doc.querySelector('#settings-sections a[data-section="audit"]'),'a non-owner sees the Audit log link');
 assert(/^The audit log is owner-only\. Ask an owner.* to read it\.$/.test(doc.querySelector('#aud-body [data-aud="owner-only"]').textContent),'no owner-only card');
 assert(doc.getElementById('aud-controls').hidden,'a non-owner has the filters');assert.equal(audits().length,before,'a non-owner\'s page asked the server');
 assert(!errors.length,errors.join('\n'));
 console.log('dash_audit: ok',process.env.DASH_UI_PHONE==='1'?'phone':'desktop',process.env.DASH_UI_THEME||'light');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
