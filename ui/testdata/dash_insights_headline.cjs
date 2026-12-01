// Insights > Outcomes opens on one headline: cost per accepted task with the previous
// period of the same length beside it, and the first-pass acceptance and intervention
// rates, all from /api/metrics (the computation status --metrics prints) with its
// coverage. Too little data reads "Not enough data", never 0. The Repository filter
// is sent to /api/metrics as repo= and kept in the address.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_insights_headline.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString();
const none={not_enough_data:true,n:0,of:3,coverage:{decided:3,all:4,pct:75},rule:'Fixture first-pass rule'};
const rate=(pct,n,of)=>({pct,n,of,coverage:{decided:of,all:of+1,pct:100*of/(of+1)},rule:'Fixture rule'});
const cost=(usd,n,of)=>usd===null?{not_enough_data:true,n,of,usd:0,left_out:of-n,floors:0,unpriced_or_missing:of-n,coverage:{decided:of,all:of},rule:'Fixture cost rule'}:
  {usd_per_task:usd,n,of,usd:usd*n,left_out:of-n,floors:1,unpriced_or_missing:of-n+1,coverage:{decided:12,all:16,pct:75},rule:'Fixture cost rule'};
let withPrevious=true,prevCost=3,curCost=2.5;
const lat={n:0},exec={not_enough_data:true,n:0,of:0,running:0,rule:'Fixture rule'};
const metrics=u=>{const m={from:'2026-11-24T00:00:00Z',to:'2026-12-01T00:00:00Z',repo:u.searchParams.get('repo')||'',
  tasks:{all:16,accepted:10,failed:2,undecided:4},
  outcomes:{autonomous_task_success_rate:rate(50,6,12),first_pass_acceptance_rate:none,human_execution_intervention_rate:rate(25,3,12),cost_per_accepted_task:cost(curCost,curCost===null?0:8,10)},
  workflow:{latency:{open_to_merge:lat,open_to_first_review:lat,first_review_to_merge:lat},task_execution_time:exec,merged_without_review:{repos:[{repo:'o/here',count:0,of:1},{repo:'o/other',count:0,of:1}]}},
  reference:{ai_only_commit_rate:none,infra_failure_rate:none},cost:{},coverage:{covered:true},merged:0,chart:{unit:'day',opened:0,points:[]}};
  if(withPrevious)m.previous={from:'2026-11-17T00:00:00Z',to:'2026-11-24T00:00:00Z',tasks:{all:5},outcomes:{first_pass_acceptance_rate:rate(80,8,10),human_execution_intervention_rate:none,cost_per_accepted_task:cost(prevCost,5,6)}};
  return m};
const factory={factory:1,since:'2026-11-24T00:00:00Z',until:'2026-12-01T00:00:00Z',handoffs:0,total:{handoffs:0,dispatched:0,outcomes:{}},by_week:[],by_tool:[],by_stage:[],failure_classes:{attempts:0,classes:[]},by_agent_model:[],load:{max_workers:2,peak_workers:0,days:[],averages:{}}};
const requests=[];
const dash={user:'alice',role:'owner',now,team:true,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{}};
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#insights/success?range=7d&repo=o/here',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:process.env.DASH_UI_PHONE==='1'&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);requests.push((opts.method||'GET')+' '+u.pathname+u.search);let body={};
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')body=dash;
  else if(u.pathname==='/api/issues')body={issues:[]};
  else if(u.pathname==='/api/metrics')body=metrics(u);
  else if(u.pathname==='/api/bench')body={rounds:[]};
  else if(u.pathname==='/api/factory')body=factory;
  else if(u.pathname==='/api/insights')body={since:'2026-11-24T00:00:00Z',until:'2026-12-01T00:00:00Z',scope:'all',handoffs:0,total:{handoffs:0,coverage:{attempts:0}},by_person:[],by_model:[],by_project:[],rules:{}};
  else if(u.pathname==='/api/history')body={rows:[],total:0,groups:0,next:null,limit:50,facets:{states:[],sources:[],creators:[]}};
  return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()},route=async h=>{w.location.hash=h;await settle()};
const last=p=>{const r=requests.filter(x=>x.startsWith('GET '+p+'?')).pop();return r?new URL('http://x'+r.slice(4)).searchParams:null};
const hashParams=()=>new URLSearchParams(w.location.hash.split('?')[1]||'');
const card=k=>doc.querySelector('#ins-headline [data-headline-card="'+k+'"]');
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 // The link's repository is in the field, sent to the PR metrics and kept in the address.
 const repo=doc.getElementById('ix-repo');assert.equal(repo.value,'o/here','the repository in the link was dropped');
 assert.equal(last('/api/metrics').get('repo'),'o/here','PR metrics were read without the repository');
 assert.equal(hashParams().get('repo'),'o/here','the repository left the address: '+w.location.hash);
 assert(!last('/api/insights').has('repo')&&!last('/api/factory').has('repo'),'a repository was sent where it is not read');
 assert(doc.getElementById('ix-bar').contains(repo),'Repository is not in the control row');
 // The headline opens Outcomes, under the controls and above everything else.
 const h=doc.getElementById('ins-headline'),page=doc.getElementById('page-success');assert(page.contains(h),'no headline on Outcomes');
 assert(doc.getElementById('ix-bar').compareDocumentPosition(h)&w.Node.DOCUMENT_POSITION_FOLLOWING,'the headline is above its controls');
 assert(h.compareDocumentPosition(doc.getElementById('ix-success'))&w.Node.DOCUMENT_POSITION_FOLLOWING,'the headline is not first');
 // Cost per accepted task with the previous period beside it.
 const main=card('cost');assert(main,'no cost per accepted task');
 assert.equal(main.querySelector('b').textContent,'~$2.50');assert(/over 8 priced of 10 accepted/.test(main.textContent),main.textContent);
 assert.equal(main.querySelector('[data-prev]').textContent,'Previous period: ~$3.00');
 // Too little data says so, never 0, now and in the previous period.
 const fp=card('first_pass');assert.equal(fp.querySelector('b').textContent,'Not enough data');assert(!/^0/.test(fp.querySelector('b').textContent));
 assert.equal(fp.querySelector('[data-prev]').textContent,'Previous period: 80.0%');
 const iv=card('intervention');assert.equal(iv.querySelector('b').textContent,'25.0%');assert.equal(iv.querySelector('[data-prev]').textContent,'Previous period: not enough data');
 // Coverage, as status --metrics gives it.
 const cov=h.querySelector('[data-headline-coverage]').textContent;
 for(const want of ['12 of 16 tasks decided (75.0%)','3 with unpriced or missing usage','repository o/here','Previous period: 2026-11-17 to 2026-11-24','status --metrics'])assert(cov.includes(want),'coverage lacks '+want+': '+cov);
 // Clearing the repository reads every repository and drops it from the address; the
 // repositories the PR metrics name are offered.
 repo.value='';repo.dispatchEvent(new w.Event('change'));await settle();
 assert(!last('/api/metrics').has('repo'),'a cleared repository was still sent');assert(!hashParams().has('repo'),'a cleared repository stayed in the address');
 assert.deepEqual([...doc.querySelectorAll('#ix-repos option')].map(o=>o.value),['o/here','o/other']);
 // A new one is read at once.
 repo.value='o/other';repo.dispatchEvent(new w.Event('change'));await settle();
 assert.equal(last('/api/metrics').get('repo'),'o/other');assert.equal(hashParams().get('repo'),'o/other');
 // Not enough data for the cost itself, and a server that sends no previous period.
 withPrevious=false;curCost=null;await route('#insights/success?range=30d');
 assert.equal(repo.value,'','a link without a repository kept the old one');assert(!last('/api/metrics').has('repo'));
 assert.equal(card('cost').querySelector('b').textContent,'Not enough data');assert(/no priced spend on 10 accepted/.test(card('cost').textContent),card('cost').textContent);
 assert.equal(card('cost').querySelector('[data-prev]').textContent,'Previous period: not reported by this server');
 // Usage & cost has no Repository filter: it would narrow nothing there.
 await route('#insights/usage?range=7d');assert(doc.getElementById('ix-repo-box').hidden,'Repository shows on Usage & cost');
 assert(!requests.some(r=>!r.startsWith('GET ')&&!r.includes('/api/auth')),'Insights wrote: '+requests.filter(r=>!r.startsWith('GET ')));
 assert(!errors.length,errors.join('\n'));
 console.log('dash_insights_headline: ok');w.close()})().catch(e=>{console.error(e);process.exit(1)});
