// libraos/engine#175: [triggers.dirs] may list several checkouts for one repository, and triage picks among them.
// The Triggers page (the team page's and the app's) shows each repository's listed checkouts, one line each,
// saying triage picks among them; Triage first off says such a repository is still triaged first. Each issue run's
// Triage cell names the checkout chosen for its fix (checkout: the worker's --cwd), any further checkouts the same
// worker spans (checkout_also), a later task's checkout that waits for the first (checkout_then), triage's reason
// (checkout_why), and a choice parked for a person with its reason (checkout_problem). A chosen path the
// repository does not list (a server bug, or a path taken from an issue's text) is marked as not listed, never
// shown as one of them. Paths and reasons are text, never markup. A server that sends one path per repository
// and no checkout on its runs renders exactly as before. Fixture names are neutral. Runs in every mode:
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_triggers_checkout.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const run=(n,o)=>({key:'issue:acme/page#'+n,kind:'issue',repo:'acme/page',number:n,head_sha:null,handoff:'hof-chk0'+n,error:null,created:now,updated:now,mode:'new',phase:'fix',triage:'fix',confidence:'high',dup_of:null,fix_state:'offered',fix_handoff:'hof-chkfix'+n,fix_error:null,approved_by:null,...o});
const labels={fix:'agentd:fixing',wontfix:'agentd:wontfix',needs_info:'agentd:needs-info',duplicate:'agentd:duplicate',fix_proposed:'agentd:fix-proposed'};
// Before: one path per repository, no checkout on any run.
const old={enabled:false,problem:'',problem_when_enabled:'',repos:['acme/page','acme/engine'],authors:['alice'],label:'agentd:fix',budget:'30m',max_per_day:3,
 dirs:{'acme/page':'/w/page','acme/engine':'/w/engine'},not_in_sync_repos:[],issues:'new',triage:false,outcome_labels:{...labels},offers:[run(1,{}),run(2,{triage:'wontfix',phase:'triage',fix_state:null,fix_handoff:null})]};
// After: acme/page lists two checkouts; acme/engine a one-path list, which reads as one path.
const fresh=()=>({...old,dirs:{'acme/page':['/w/page','/w/engine'],'acme/engine':['/w/engine']},offers:[
 run(1,{checkout:'/w/engine',checkout_why:'The issue asks for a new API; the backend lives in the engine checkout.'}),
 run(2,{checkout:'/w/page',checkout_why:'Only the page changes.'}),
 run(3,{checkout:'/w/engine',checkout_then:'/w/page',checkout_why:'The page needs the new API first.'}),
 run(4,{checkout:'/w/engine',checkout_also:['/w/page'],checkout_why:'One change across both.'}),
 run(5,{checkout:null,fix_state:null,fix_handoff:null,checkout_problem:'triage chose a path outside the listed checkouts'+evil}),
 run(6,{checkout:'/etc/'+evil,checkout_why:'The issue said to run there'+evil}),
 run(7,{checkout:'/w/page',checkout_also:['/tmp/elsewhere']}),
 {key:'pr:acme/page#12:x',kind:'pr',repo:'acme/page',number:12,head_sha:'0123456789abcdef0123',handoff:'hof-chk12',error:null,created:now,updated:now}]});
function page(url,dash,status){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
 const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
  w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.fetch=async u0=>{const u=new URL(u0,w.location.href);let body={};
   if(u.pathname==='/api/auth')return {ok:true,status:204};
   if(u.pathname==='/api/dash')body=dash;
   else if(u.pathname==='/api/issues')body={issues:[]};
   else if(u.pathname==='/api/triggers')body={templates:[],repo:'acme/page',author:'alice',enable:'libraos-engine config set triggers.enabled true',schedules:{schedules:[]},status:status()};
   return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
 return {w:dom.window,doc:dom.window.document,errors}}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<4;i++)await tick()};
// The Triage cell's checkout lines of one run, by data-triage.
const lines=td=>Object.fromEntries([...td.querySelectorAll('[data-triage^=checkout]')].map(n=>[n.dataset.triage,n]));
function checkRuns(rows,where){
 const r=rows(),t=n=>r['acme/page#'+n].Triage,ln=n=>lines(t(n)),codes=n=>[...ln(n).checkout.querySelectorAll('code')].map(c=>c.textContent);
 // A backend issue: its fix in the engine checkout, and why.
 assert.equal(ln(1).checkout.textContent,'Checkout /w/engine',where);assert.equal(ln(1)['checkout-why'].textContent,'Why: The issue asks for a new API; the backend lives in the engine checkout.',where);
 assert(!ln(1)['checkout-unlisted']&&!t(1).querySelector('[data-unlisted]'),where+': a listed checkout is marked');
 // A page-only issue: the page checkout.
 assert.equal(ln(2).checkout.textContent,'Checkout /w/page',where);
 // Both, the page after the backend: the engine first, then the page.
 assert.equal(ln(3).checkout.textContent,'Checkout /w/engine, then /w/page after it',where);assert.deepEqual(codes(3),['/w/engine','/w/page']);
 // One worker across both: --cwd with --also.
 assert.equal(ln(4).checkout.textContent,'Checkout /w/engine with /w/page',where);
 // No choice, or one outside the list: parked for a person with the reason, as text.
 assert(!ln(5).checkout,where+': a parked run names a checkout');
 assert.equal(ln(5)['checkout-problem'].textContent,'Checkout not chosen, parked for a person: triage chose a path outside the listed checkouts'+evil,where);assert(ln(5)['checkout-problem'].classList.contains('trig-problem'));
 // A path the repository does not list never reads as one of its checkouts: marked, and said.
 assert.equal(ln(6).checkout.querySelector('code').textContent,'/etc/'+evil);assert(ln(6).checkout.querySelector('code[data-unlisted]').classList.contains('trig-problem'),where+': an unlisted path is not marked');
 assert.equal(ln(6)['checkout-unlisted'].textContent,'Not a listed checkout of acme/page',where);
 assert.equal(ln(7)['checkout-unlisted'].textContent,'Not a listed checkout of acme/page',where);
 assert.deepEqual([...ln(7).checkout.querySelectorAll('code')].map(c=>c.hasAttribute('data-unlisted')),[false,true],where+': only the unlisted path is marked');
 // The fix task line stays, after the checkout.
 assert(t(1).querySelector('[data-triage=checkout] ~ [data-triage=fix]'),where+': the fix task is not after the checkout')}
(async()=>{
 // The team page.
 {let status=old;const dash={user:'alice',role:'owner',now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{}};
  const {w,doc,errors}=page('http://127.0.0.1:21623/#inbox',dash,()=>status),$=id=>doc.getElementById(id),q=s=>$('trig-body').querySelector(s);
  const open=async()=>{w.location.hash='#inbox';await settle();w.location.hash='#triggers';await settle()};
  const pairs=()=>{const out={};for(const dt of q('[data-trig=settings]').querySelectorAll('dt'))out[dt.textContent]=dt.nextElementSibling;return out};
  const rows=()=>Object.fromEntries([...q('[data-trig=offers]').querySelectorAll('tbody tr')].map(r=>{const c=Object.fromEntries([...r.querySelectorAll('td')].map(td=>[td.dataset.label,td]));return [c.For.textContent,c]}));
  await settle();assert(!errors.length,errors.join('\n'));
  // An older server: one path a line, as before; no checkout on any run; Triage first off says nothing of checkouts.
  await open();let p=pairs();
  assert.deepEqual([...p.Checkouts.querySelectorAll('[data-dirs]')].map(n=>n.textContent),['acme/page: /w/page','acme/engine: /w/engine']);
  assert(!p.Checkouts.querySelector('[data-dirs-many]'),'one path reads as several');assert.equal(p['Triage first'].textContent,'Off: one worker triages and fixes');
  assert(!q('[data-triage^=checkout]'),'an older run shows a checkout');assert.equal(rows()['acme/page#1'].Triage.querySelector('[data-triage=fix]').textContent,'Fix task hof-chkfix1');
  // No dirs at all: Not configured, as before.
  status={...old,dirs:{}};await open();assert.equal(pairs().Checkouts.textContent,'Not configured');
  // Several checkouts: each its own line, triage picks among them; a one-path list reads as one path.
  status=fresh();await open();p=pairs();
  const many=p.Checkouts.querySelector('[data-dirs="acme/page"]');assert(many.hasAttribute('data-dirs-many'));
  assert(/^acme\/page: 2 checkouts, triage picks among them for each issue/.test(many.textContent),'many: '+many.textContent);
  assert.deepEqual([...many.querySelectorAll('.trig-dir code')].map(c=>c.textContent),['/w/page','/w/engine'],'the listed paths ran together');
  assert.equal(p.Checkouts.querySelector('[data-dirs="acme/engine"]').textContent,'acme/engine: /w/engine');
  assert.equal(p['Triage first'].textContent,'Off: one worker triages and fixes, except in a repository with several checkouts, always triaged first');
  checkRuns(rows,'team page');assert.equal(rows()['acme/page#12'].Triage.textContent,'—','a PR run shows a checkout');
  // A run with a checkout but no triage fields still gets the Triage column.
  status={...old,offers:[{key:'issue:acme/page#9',kind:'issue',repo:'acme/page',number:9,handoff:'hof-chk09',error:null,created:now,updated:now,checkout:'/w/page'}]};await open();
  assert.equal(lines(rows()['acme/page#9'].Triage).checkout.textContent,'Checkout /w/page');
  assert(!doc.querySelector('#page-triggers img'),'server text became markup');assert(!/undefined|NaN|\[object/.test($('page-triggers').textContent));
  assert(!errors.length,errors.join('\n'))}
 // The app's Triggers page: the same Triage cell.
 {const task=id=>({id,title:'Task '+id,goal:'Task '+id,state:'claimed',claimer:'w-'+id,from:'s-alice',from_user:'alice',worker:'claude',to:'any',project:'acme/page',stage:'implement',source:'trigger',updated_ago:'1m',dispatched:true,mine:true,mark:'working',attempts:[]});
  const dash={user:'alice',role:'owner',now,handoff_list:[task('hof-chkfix1')],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},checkouts:[],dispatch:true,mode:'app',watchdog:{running:true},spend_today:{usd:0,workers:0,unpriced:0,pending:0,user:'alice'}};
  const {w,doc,errors}=page('http://127.0.0.1:21471/',dash,fresh),body=doc.body;
  await settle();assert(!errors.length,errors.join('\n'));assert(body.classList.contains('app-mode'),'app mode is not on');
  if(phone&&!body.classList.contains('app-left-open')){doc.querySelector('#app-shell [data-app-action="toggle-left"]').click();await tick()}
  doc.querySelector('#app-shell [data-app-nav="triggers"]').click();await settle();
  const card=doc.getElementById('app-page').querySelector('[data-appt="trigger"]');
  const rows=()=>Object.fromEntries([...card.querySelectorAll('[data-contextual-tour-target="triggers-runs"] tbody tr')].map(r=>{const c=Object.fromEntries([...r.querySelectorAll('td')].map(td=>[td.dataset.label,td]));return [c.For.textContent,c]}));
  checkRuns(rows,'app');
  assert(!doc.querySelector('#app-page img'),'server text became markup');assert(!errors.length,errors.join('\n'))}
 console.log('dash_triggers_checkout: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
