// libraos/core#863: the team server's Triggers page at the level of the app's (#680), with run health. An
// owner pauses triggers (trigger_pause, the app's route and sheet; nothing turns them on), runs, pauses and
// enables each schedule (schedule_run, schedule_disable, schedule_enable, the app's routes), and sees the
// newest 20 runs of the triggers and of each schedule with their cost, a link to their task, each skip
// reason named, and a run-health chart: one mark and one word per run, oldest first, never colour alone.
// A server that sends no tasks (older) gets no Cost column and no chart. Runs in every mode:
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_triggers_runs.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const ago=m=>new Date(Date.now()-m*60000).toISOString();
// 20 trigger runs, newest first: run i started hof-i, except an error at 3 and a skip at 5.
const offers=[...Array(20).keys()].map(i=>({key:'pr:o/r#'+i,kind:'pr',repo:'o/r',number:100+i,head_sha:null,handoff:i===3||i===5?null:'hof-'+i,
 error:i===3?'git fetch failed'+evil:null,skipped:i===5?'skipped: open work on it already':null,created:ago(i*10),updated:ago(i*10)}));
// The tasks the runs started: 0 running, 1 done with a measured cost, 2 done with some dollars missing, 4 not measured, 6 cancelled, the rest done.
const tasks={};for(let i=0;i<20;i++){if(i===3||i===5)continue;tasks['hof-'+i]={state:'done',worker_state:'exited',usd:0.5,usd_floor:false}}
Object.assign(tasks,{'hof-0':{state:'claimed',worker_state:'running',usd:0.12,usd_floor:false},'hof-1':{state:'done',worker_state:'exited',usd:1.25,usd_floor:false},
 'hof-2':{state:'done',worker_state:'exited',usd:0.4,usd_floor:true},'hof-4':{state:'done',worker_state:'exited',usd:null,usd_floor:true},'hof-6':{state:'cancelled',worker_state:'stopped',usd:0.05,usd_floor:false},
 'hof-s0':{state:'done',worker_state:'exited',usd:2,usd_floor:false}});
// A nightly schedule, enabled, with 20 runs: one that started a task, the rest skipped with their reasons.
const runs=[{id:'r0',scheduled_for:ago(60),status:'offered',reason:null,handoff:'hof-s0',usd:null,handoff_state:'done'},
 ...[...Array(19).keys()].map(i=>({id:'r'+(i+1),scheduled_for:ago(60*(i+2)),status:i%2?'skipped_overlap':'skipped_precheck',reason:(i%2?'a run was still open':'the precheck exited 1')+(i===0?evil:''),handoff:null,usd:null}))];
const nightly={schedule:'o/r:nightly',name:'nightly'+evil,dir:'/w/r',enabled:true,next_run:'2030-01-02T03:00:00Z',waiting_on:null,definition:{name:'nightly',cron:'0 3 * * *',timezone:'UTC',goal:'Update the dependencies'+evil},runs};
const weekly={schedule:'o/r:weekly',name:'weekly',dir:'/w/r',enabled:false,definition:{name:'weekly',cron:'0 4 * * 1',timezone:'UTC',goal:'Weekly report'},runs:[]};
let mode='on',older=false;const posts=[],requests=[];
const page=()=>{const p={scope:'all',status:{enabled:mode==='on',problem:'',problem_when_enabled:'',repos:['o/r'],authors:['alice'],label:'',budget:'30m',max_per_day:3,dirs:{'o/r':'/w/r'},not_in_sync_repos:[],offers},
 templates:[],repo:'o/r',author:'alice',dir:'/w/r',enable:'agentd config set triggers.enabled true',schedules:{schedules:[nightly,weekly],skip_reasons:['skipped_missed','skipped_overlap','skipped_precheck','skipped_unavailable','skipped_budget','skipped_policy']}};
 if(!older)p.tasks=tasks;return p};
const dash={user:'alice',role:'owner',now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{}};
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#triggers',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:process.env.DASH_UI_PHONE==='1'&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);let body={},status=200;requests.push({path:u.pathname,method:opts.method||'GET',body:opts.body||''});
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')body=dash;
  else if(u.pathname==='/api/issues')body={issues:[]};
  else if(u.pathname==='/api/triggers')body=page();
  else if(u.pathname==='/api/settings'&&opts.method==='POST'){const b=JSON.parse(opts.body);posts.push(b);if(b.action==='trigger_pause')mode='off';body={changed:true}}
  return {ok:status<400,status,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<4;i++)await tick()};
const body=()=>doc.getElementById('trig-body'),button=(root,text)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
const refresh=async()=>{button(doc.getElementById('page-triggers'),'Refresh').click();await settle()};
const cells=r=>Object.fromEntries([...r.querySelectorAll('td')].map(td=>[td.dataset.label,td.textContent]));
const submit=async()=>{const dlg=doc.querySelector('dialog');assert(dlg,'no sheet');dlg.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await settle()};
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 assert(!doc.getElementById('page-triggers').hidden,'the Triggers page is hidden');
 // The triggers' runs: all 20 the server sent, each with its cost, linked to its task.
 const runsSec=()=>body().querySelector('[data-trig=offers]');
 assert.deepEqual([...runsSec().querySelectorAll('th')].map(n=>n.textContent),['When','Kind','For','Commit','Task','Cost','Error']);
 const rows=[...runsSec().querySelectorAll('tbody tr')];assert.equal(rows.length,20,'not the newest 20 runs');
 assert.equal(cells(rows[0]).Cost,'$0.12');assert.equal(cells(rows[1]).Cost,'$1.25');assert.equal(cells(rows[2]).Cost,'≥ $0.40');assert.equal(cells(rows[4]).Cost,'Not measured');
 assert.equal(cells(rows[3]).Cost,'—');assert.equal(cells(rows[3]).Error,'git fetch failed'+evil);assert.equal(cells(rows[5]).Error,'skipped: open work on it already');
 assert(rows[1].querySelector('a[href="#issues/hof-1"]'),'a run does not link to its task');
 // Its run-health chart: 20 marks, oldest first, each a mark and its word; the counts in words.
 const health=sec=>sec.querySelector('[data-trig=health]'),marks=sec=>[...health(sec).querySelectorAll('.trig-health-run')];
 assert(health(runsSec()),'no run-health chart for the triggers');assert.equal(marks(runsSec()).length,20);
 const want=['done','done','done','done','done','done','done','done','done','done','done','done','done','stopped','skipped','done','failed','done','done','open'];
 assert.deepEqual(marks(runsSec()).map(n=>n.dataset.health),want,'the chart is not the runs oldest first');
 for(const n of marks(runsSec())){assert(n.title,'a mark has no word');assert.equal(n.querySelector('.trig-sr').textContent,n.title);assert(n.querySelector('[aria-hidden=true]').textContent.trim(),'a mark is colour alone')}
 assert.equal(health(runsSec()).querySelector('[data-trig=health-summary]').textContent,'Last 20: 16 done, 1 in progress, 1 cancelled, 1 skipped, 1 failed.');
 // Pause, while on: the app's sheet, then trigger_pause and nothing else.
 const state=()=>body().querySelector('[data-trig=state]');const pause=button(state(),'Pause');assert(pause,'no Pause while triggers are on');assert.equal(pause.getAttribute('aria-disabled'),'false');
 pause.click();await settle();const dlg=doc.querySelector('dialog');assert(dlg&&/enabled = false/.test(dlg.textContent)&&/from a terminal/.test(dlg.textContent),'the Pause sheet does not say what it writes');
 await submit();assert.deepEqual(posts,[{action:'trigger_pause'}]);
 // Off now: no Pause, and nothing on the page turns triggers on.
 assert(!button(state(),'Pause'),'Pause shows while triggers are off');assert(!button(body(),'Turn on')&&!button(body(),'Enable triggers'),'the page offers to turn triggers on');
 // Schedules: a card each, under the runs.
 const sched=()=>body().querySelector('[data-trig=schedules]');assert(sched(),'no Schedules section');assert.equal(body().lastElementChild,sched(),'Schedules is not under the runs');
 const card=()=>sched().querySelector('[data-schedule="nightly'+evil+'"]'),off=()=>sched().querySelector('[data-schedule=weekly]');
 assert(card()&&off(),'a schedule has no card');assert.equal(card().querySelector('h4').textContent,'nightly'+evil);assert.equal(card().querySelector('[data-sched=goal]').textContent,'Update the dependencies'+evil);
 assert(/0 3 \* \* \* \(UTC\)/.test(card().textContent),'no cron');assert(/libraos-engine schedule run nightly.* --repo \/w\/r/.test(card().textContent),'no CLI twin');
 // Its runs: all 20, each skip named by its reason code with the reason, the task linked with its cost.
 const srows=[...card().querySelectorAll('tbody tr')];assert.equal(srows.length,20,'not the newest 20 schedule runs');
 assert.deepEqual([...card().querySelectorAll('th')].map(n=>n.textContent),['Due','Status','Why','Cost','Task']);
 assert.deepEqual({...cells(srows[0]),Due:''},{Due:'',Status:'Done',Why:'—',Cost:'$2.00',Task:'hof-s0'});assert(srows[0].querySelector('a[href="#issues/hof-s0"]'));
 assert.deepEqual({...cells(srows[1]),Due:''},{Due:'',Status:'Skipped',Why:'skipped_precheck the precheck exited 1'+evil,Cost:'—',Task:'—'});
 assert.equal(srows[2].querySelector('[data-skip] code').textContent,'skipped_overlap');
 assert.equal(health(card()).querySelector('[data-trig=health-summary]').textContent,'Last 20: 1 done, 19 skipped.');assert.equal(marks(card()).at(-1).dataset.health,'done','the newest run is not last');
 // Run now and Pause on an enabled schedule, Enable on one that is off: the app's routes, with dir and name.
 assert(!button(off(),'Run now')&&!button(off(),'Pause'),'a schedule that is off can be run or paused');
 button(card(),'Run now').click();await settle();button(card(),'Pause').click();await settle();button(off(),'Enable').click();await settle();
 assert.deepEqual(posts.slice(1),[{action:'schedule_run',dir:'/w/r',name:'nightly'+evil},{action:'schedule_disable',dir:'/w/r',name:'nightly'+evil},{action:'schedule_enable',dir:'/w/r',name:'weekly'}]);
 // Every write went to the Settings route, with one of the app's actions; none sends enabled.
 const writes=requests.filter(r=>r.method!=='GET');assert.equal(writes.length,4);
 for(const r of writes){assert.equal(r.path,'/api/settings');assert(['trigger_pause','schedule_run','schedule_disable','schedule_enable'].includes(JSON.parse(r.body).action),r.body);assert(!/"enabled"/.test(r.body),r.body)}
 // Read-only (the shared token on a team): the writes are refused on the page, saying why.
 mode='on';await refresh();w.eval('ON_TEAM=true;TOKEN="fixture";USER="";lockState()');
 for(const b of [button(state(),'Pause'),button(card(),'Run now')]){assert.equal(b.getAttribute('aria-disabled'),'true','a write is live without the right to make it');const n=posts.length;b.click();await settle();assert.equal(posts.length,n,'a refused write was sent')}
 w.eval('USER="alice";lockState()');
 // An older server sends no tasks: no Cost column and no chart for the triggers' runs.
 older=true;await refresh();
 assert.deepEqual([...runsSec().querySelectorAll('th')].map(n=>n.textContent),['When','Kind','For','Commit','Task','Error']);assert(!health(runsSec()),'a chart without tasks');
 assert(!doc.querySelector('#page-triggers img'),'server text became markup');
 assert(!errors.length,errors.join('\n'));
 console.log('dash_triggers_runs: ok',process.env.DASH_UI_PHONE==='1'?'phone':'desktop',process.env.DASH_UI_THEME||'light');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
