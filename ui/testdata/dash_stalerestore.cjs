// Tasks retired as stale (libraos/core#1563): a finished, undelivered task nothing changed for
// [delivery] stale_after is marked retired (stale_retired), never deleted. The page leaves it out of
// Needs you and of Review (In review), along with an open pull request whose every linked task is
// retired (stale_retired: true on the PR), and offers Restore where the snapshot allows it
// (stale_retired.restore.may): in the Stale group, the task workspace's top bar and agentd app's Details.
// Restore posts restore_stale after a confirmation that shows its command; someone who may not sees it
// disabled with the server's reason, and a mirrored or read-only row has no Restore.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_stalerestore.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',theme=process.env.DASH_UI_THEME||'light',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const base={from:'s-alice',from_user:'alice',mine:true,to:'any',updated_ago:'15d',age:'15d',project:'acme/alpha',source:'interactive'};
const restoreCmd=id=>'libraos-engine handoff restore '+id;
const retired=(id,o={})=>({since:'2026-11-20T10:00:00Z',was:'needs_you',restore:{may:true,command:restoreCmd(id)},...o});
const old={...base,id:'hof-old',goal:'Retired after its review '+evil,state:'claimed',claimer:'s-w',worker:'claude',dispatched:true,mark:'waiting',prs:['acme/alpha#7'],
 attention_status:'stale',stale_at:'2026-11-05T10:00:00Z',stale_age:'29d',waiting_person:false,stale_retired:retired('hof-old'),
 cancel:{may:true,cli:'agentd handoff done hof-old --cancel --reason TEXT'}};
const bobs={...base,id:'hof-bob',goal:'Bob’s retired task',from:'s-bob',from_user:'bob',mine:false,state:'claimed',claimer:'s-b',worker:'codex',dispatched:true,mark:'waiting',
 attention_status:'stale',stale_at:'2026-11-05T10:00:00Z',stale_age:'29d',waiting_person:false,
 stale_retired:retired('hof-bob',{restore:{may:false,why_not:'only the handoff’s sender, claimer or an owner may restore it',command:restoreCmd('hof-bob')}}),
 cancel:{may:false,why_not:'only the handoff’s sender or an owner may cancel it',cli:'agentd handoff done hof-bob --cancel --reason TEXT'}};
const hosted={...base,id:'hof-host',goal:'Retired on another host',state:'claimed',origin:'host',host:'box-2',read_only:true,mark:'waiting',
 attention_status:'stale',stale_at:'2026-11-05T10:00:00Z',stale_age:'29d',stale_retired:retired('hof-host',{restore:{may:false,why_not:'restore it on its host',command:restoreCmd('hof-host')}})};
const stopped={...base,id:'hof-stop',goal:'A stopped worker that needs you',state:'claimed',claimer:'s-x',worker:'claude',dispatched:true,worker_state:'stopped',mark:'needs_you',attention_status:'needs',
 cancel:{may:true,cli:'agentd handoff done hof-stop --cancel --reason TEXT'}};
const waiting=[
 {what:'PR',ref:'acme/alpha#7',title:'The retired task’s pull request',age:'15d',handoffs:['hof-old'],stale_retired:true},
 {what:'PR',ref:'acme/alpha#8',title:'A live pull request',age:'1h',handoffs:['hof-live']}];
const snap=o=>({user:'alice',role:'dev',now,attention_version:1,handoff_list:[old,bobs,hosted,stopped],done:[],sessions:[],left:[],unlinked:[],waiting,claims:[],messages:[],inbox:[],
 counts:{},handoffs:{},host_states:{},dispatch:true,checkouts:['/srv/alpha'],terminal:false,...o});
const detail=id=>({handoff:id,tool:'claude',state:'claimed',branch:'agentd/'+id,cost:{usd:0.5,minutes:5},budget:{none:'No budget.'},delivery:{outcome:'abandoned',reason:'Retired as stale.'},
 ...(id==='hof-old'||id==='hof-bob'?{stale_retired:{since:'2026-11-20T10:00:00Z',was:'needs_you',restore:{command:restoreCmd(id)}}}:{})});
function load(path,dash){const errors=[],posts=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
 let failNext='';
 const dom=new JSDOM(html,{url:'http://127.0.0.1:21620'+path,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',theme);
  w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.HTMLElement.prototype.getClientRects=function(){return this.hidden?[]:[{}]};
  w.WebSocket=class{constructor(){this.readyState=0}send(){}close(){this.readyState=3}};w.Notification=undefined;
  w.fetch=async(url,opt)=>{const u=new URL(url,w.location.href),id=u.searchParams.get('id')||u.searchParams.get('ref');let body={},status=200;
   if(u.pathname==='/api/auth')return {ok:true,status:204};
   if(u.pathname==='/api/action'){const b=JSON.parse(opt.body);posts.push(b);if(failNext){body={ok:false,error:failNext};status=400;failNext=''}else body={ok:true,handoff:b.id,restored:true}}
   else if(u.pathname==='/api/dash')body=dash;
   else if(u.pathname==='/api/taskdetail')body=detail(id);
   else if(u.pathname==='/api/issue'){const h=dash.handoff_list.find(x=>x.id===id);body={kind:'handoff',ref:id,title:h.goal,body:{goal:h.goal},tree:[{...h,focus:true,log:[]}],prs:[]}}
   else if(u.pathname==='/api/review')body={handoff:id,enabled:true,branch:null,why_not:'no worker branch'};
   else if(u.pathname==='/api/checks')body={check:'',runs:[],none:'This task has no check.'};
   else if(u.pathname==='/api/taskmsg')body={may:true,live:false};
   else if(u.pathname==='/api/log')body={lines:[],running:false};else if(u.pathname==='/api/files')body={files:[]};else if(u.pathname==='/api/issues')body={issues:[]};
   else if(u.pathname==='/api/workitem')body={tree:[{id,log:[]}]};else if(u.pathname==='/api/session')body={turns:[]};
   else if(u.pathname==='/api/team')body={roles:[],members:[],handoff_roles:{}};
   return {ok:status<300,status,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
 const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<8;i++)await tick()};
 return {dom,w,doc,errors,posts,settle,refuse:e=>{failNext=e},q:(s,n)=>(n||doc).querySelector(s),qa:(s,n)=>[...(n||doc).querySelectorAll(s)]}}
(async()=>{
 // The board: retired tasks and their pull request are in neither Needs you nor Review.
 {const {dom,w,doc,errors,posts,settle,refuse,q,qa}=load('/#issues?view=all',snap());await settle();assert(!errors.length,errors.join('\n'));
  const items=w.eval('issueItems(lastDash,true).map(i=>({ref:i.src.id||i.src.ref,kind:i.kind,status:i.status,attention:!!i.attention,openPR:!!i.openPR,home:homeGroupOf(i)}))');
  const it=ref=>items.find(i=>i.ref===ref);
  for(const id of ['hof-old','hof-bob','hof-host'])assert(!it(id),id+' is a card on the board: '+JSON.stringify(it(id)));
  assert(it('hof-stop')&&it('hof-stop').attention,'the task that needs you is not in Needs you: '+JSON.stringify(items));
  const pr7=it('acme/alpha#7'),pr8=it('acme/alpha#8');
  assert.equal(pr7.status,'stale','a pull request whose task is retired reads '+pr7.status);assert(!pr7.openPR,'a retired task’s pull request stays in Needs you');assert.notEqual(pr7.home,'review','a retired task’s pull request is in Review');
  assert.equal(pr8.status,'review','a live pull request does not read In review');assert(pr8.openPR);assert.equal(pr8.home,'review');
  assert(!w.eval('openPRSet(lastDash)').has('acme/alpha#7'),'openPRSet keeps the retired task’s pull request');
  // A finished task retired as stale reads Stale, not In review, though its pull request is open.
  assert.equal(w.eval("statusOf({what:'handoff',state:'done',prs:['acme/alpha#8'],attention_status:'stale'},[],openPRSet(lastDash))"),'stale');
  // Needs you: the stopped worker, never a retired task; the badge agrees.
  const needIds=w.eval('[...attentionModel(lastDash).needs.keys()]');assert.deepEqual(needIds,['hof-stop'],'Needs you holds '+needIds);
  assert.deepEqual(w.eval('attentionModel(lastDash).stale.map(h=>h.id)'),['hof-old','hof-bob','hof-host']);
  // The Stale group: Restore beside Cancel for alice's task, none for bob's or the host's.
  w.location.hash='#issues?view=needs';await settle();
  const g=q('[data-attention-group="stale"]');assert(g,'no Stale group: '+doc.body.textContent.slice(0,400));
  const row=id=>q('li[data-ref="'+id+'"]',g);
  assert(row('hof-old')&&row('hof-bob')&&row('hof-host'),'the Stale group lacks a retired task');
  const rb=q('[data-restore="hof-old"]',row('hof-old'));assert(rb,'no Restore on alice’s retired task');assert.equal(rb.textContent,'Restore');assert(rb.hasAttribute('data-write'),'Restore is not a write');
  assert(rb.title.includes(restoreCmd('hof-old')),'Restore does not show its command');
  assert(!q('[data-restore]',row('hof-bob')),'Restore offered on bob’s task to alice');assert(!q('[data-restore]',row('hof-host')),'Restore offered on a task read from another host');
  assert(!q('img',g),'a goal became markup');
  // Restore: a confirmation with the command; Keep writes nothing; Restore posts restore_stale.
  const dialog=()=>q('dialog.sheet'),foot=label=>qa('.sheet-foot button',dialog()).find(b=>b.textContent===label);
  rb.click();await settle();assert(dialog(),'Restore has no confirmation');assert.equal(q('.task-cli code',dialog()).textContent,restoreCmd('hof-old'),'the sheet lacks the command');
  assert(/retired as stale on 2026-11-20/.test(dialog().textContent),'the sheet does not say when it was retired: '+dialog().textContent);
  foot('Cancel').click();await settle();assert(!dialog());assert.equal(posts.length,0,'closing the sheet wrote something');
  q('[data-restore="hof-old"]').click();await settle();refuse('hof-old is not retired as stale');foot('Restore').click();await settle();
  assert(dialog()&&/not retired as stale/.test(q('.sheet-error',dialog()).textContent),'a refusal is not shown in the sheet');posts.pop();foot('Cancel').click();await settle();
  q('[data-restore="hof-old"]').click();await settle();foot('Restore').click();await settle();
  assert.deepEqual(posts.pop(),{action:'restore_stale',id:'hof-old'});assert(!dialog(),'the sheet stayed open');
  assert(/Task restored/.test(doc.getElementById('toast').textContent),'no toast after Restore');
  // A viewer has no Restore at all.
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 {const {dom,doc,errors,settle,q}=load('/#issues?view=needs',snap({role:'viewer'}));await settle();
  const g=q('[data-attention-group="stale"]');assert(g,'no Stale group for a viewer');assert(!q('[data-restore]',g),'a viewer is offered Restore');
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 // The task workspace's top bar: Restore first, primary, with its command; bob's disabled with the server's reason.
 {const {dom,w,doc,errors,posts,settle,q,qa}=load('/#issues/hof-old',snap());await settle();assert(!errors.length,errors.join('\n'));
  const acts=()=>qa('#issue-detail .tw-top [data-task-act]'),btn=k=>acts().find(b=>b.dataset.taskAct===k);
  assert.deepEqual(acts().map(b=>b.dataset.taskAct),['restore','cancel'],'top bar: '+acts().map(b=>b.dataset.taskAct));
  assert(btn('restore').classList.contains('primary'),'Restore is not primary');assert.equal(btn('restore').dataset.cli,restoreCmd('hof-old'));
  btn('restore').click();await settle();const d=q('dialog.sheet');assert(d,'no confirmation from the top bar');
  [...d.querySelectorAll('.sheet-foot button')].find(b=>b.textContent==='Restore').click();await settle();assert.deepEqual(posts.pop(),{action:'restore_stale',id:'hof-old'});
  w.location.hash='#issues/hof-bob';await settle();
  assert.equal(btn('restore').getAttribute('aria-disabled'),'true','bob’s Restore is not disabled for alice');assert(/sender, claimer or an owner may restore/.test(btn('restore').title),'no reason on the disabled Restore');
  btn('restore').click();await settle();assert(!q('dialog.sheet[open]'),'a disabled Restore opened a sheet');assert.equal(posts.length,0,'a disabled Restore wrote something');
  // A task that is not retired has no Restore.
  w.location.hash='#issues/hof-stop';await settle();assert(!btn('restore'),'Restore on a task that is not retired');
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 // agentd app's Details: Retired as stale, its command, and Restore for the person who may.
 {const {dom,w,doc,errors,posts,settle,q}=load('/',snap({mode:'app',role:'owner',watchdog:{running:true,start:'agentd install'}}));await settle();assert(!errors.length,errors.join('\n'));
  w.appTaskOpen('hof-old');await settle();
  const sec=q('#app-panel-details [data-sec="stale"]');assert(sec,'no Retired as stale section in Details');
  assert(/until 2026-11-20/.test(sec.textContent)&&/counted as abandoned/.test(sec.textContent),'Details does not say it was retired: '+sec.textContent);
  assert.equal(q('h4 .cli-copy',sec).dataset.cli,restoreCmd('hof-old'),'Details lacks the restore command');
  const b=q('[data-restore="hof-old"]',sec);assert(b,'no Restore in Details');b.click();await settle();
  [...q('dialog.sheet').querySelectorAll('.sheet-foot button')].find(x=>x.textContent==='Restore').click();await settle();assert.deepEqual(posts.pop(),{action:'restore_stale',id:'hof-old'});
  w.appTaskOpen('hof-bob');await settle();const sb=q('#app-panel-details [data-sec="stale"]');assert(sb,'no Retired as stale section for bob’s task');assert(!q('[data-restore]',sb),'Details offers Restore to someone who may not');
  w.appTaskOpen('hof-stop');await settle();assert(!q('#app-panel-details [data-sec="stale"]'),'a task that is not retired reads retired');
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 // Insights > Metrics: the Outcomes line counts tasks retired as stale as abandoned, apart from failed and undecided.
 {const {dom,w,errors,settle}=load('/#issues',snap());await settle();
  const rate={not_enough_data:true,n:0,of:0,coverage:{decided:0,all:0},rule:'Fixture rule'},lat={n:0},exec={not_enough_data:true,n:0,of:0,running:0,rule:'Fixture rule'};
  const m=tasks=>({tasks,outcomes:{autonomous_task_success_rate:rate,first_pass_acceptance_rate:rate,human_execution_intervention_rate:rate,cost_per_accepted_task:rate},workflow:{latency:{open_to_merge:lat,open_to_first_review:lat,first_review_to_merge:lat},task_execution_time:exec},reference:{ai_only_commit_rate:rate,infra_failure_rate:rate},cost:{},coverage:{covered:false},merged:0});
  w.__m=m;const line=t=>w.eval('metricsGroups(__m('+JSON.stringify(t)+')).map(n=>n.textContent).join(" | ")');
  const with3=line({all:7,accepted:2,failed:1,failed_check_failed:1,abandoned:3,undecided:1,undecided_running:1});
  assert(with3.includes('7 tasks: 2 accepted, 1 failed (1 check failed), 3 abandoned (retired as stale), 1 undecided (1 running)'),'Outcomes line: '+with3);
  const none=line({all:3,accepted:2,failed:1,abandoned:0,undecided:0});
  assert(none.includes('3 tasks: 2 accepted, 1 failed, 0 undecided')&&!/abandoned/.test(none),'Outcomes line with nothing abandoned: '+none);
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 console.log('dash_stalerestore: ok',phone?'phone':'desktop',theme);
})().catch(e=>{console.error(e);process.exit(1)});
