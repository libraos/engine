// libraos/core#1580: an approval the person gave by typing yes in an agent conversation shows on the task's
// Details panel as "approved in chat by PERSON (prm-...)", the server's own label, under Approved in chat,
// with the approval id and the prompt id as data. One answered in the dash (no answer_prompt, another
// answer_via) or a record with a prompt but not via chat is not shown as approved in chat; a record whose
// label is missing falls back to the same words built from answer_by and answer_prompt. Text goes in as
// text, never HTML. The lapsed and decided lines (#948) stay in their own section.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_approvedchat.cjs dash.html
'use strict';
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const task=(id,o)=>({id,title:'Fix login '+id,goal:'Fix the login retry '+id,state:'claimed',claimer:'w-'+id,from:'s-alice',from_user:'alice',worker:'claude',worker_tool:'claude',to:'any',project:'acme/demo-repo',
  stage:'implement',source:'interactive',updated_ago:'1m',dispatched:now,check:'go test ./...',...o});
const list=[task('hof-c1'),task('hof-c2')];
const snap={user:'alice',role:'owner',now,handoff_list:list,done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},checkouts:['/r/demo'],
  dispatch:true,terminal:true,mode:'app',watchdog:{running:true},spend_today:{usd:0,workers:0,unpriced:0,pending:0}};
const records={
  // The server's approval records for hof-c1 (approvalRecords): one approved in chat, one in the dash, one
  // with a prompt but answered elsewhere, one in chat with no label (an older server), one lapsed.
  'hof-c1':[
    {approval:'apr-chat1',state:'approved',delivery:'delivered',answer_by:'alice',answer_via:'chat',answer_prompt:'prm-7f3a9c',answer_label:'approved in chat by alice (prm-7f3a9c)'},
    {approval:'apr-dash1',state:'approved',delivery:'delivered',answer_by:'bob',answer_via:'dash'},
    {approval:'apr-odd1',state:'approved',delivery:'delivered',answer_by:'carol',answer_via:'telegram',answer_prompt:'prm-should-not-show'},
    {approval:'apr-chat2',state:'approved',delivery:'answered',answer_by:'dana '+evil,answer_via:'chat',answer_prompt:'prm-b2c4'},
    {approval:'apr-lap1',state:'lapsed',delivery:'lapsed',reason:'attempt ended without an answer',at:now}],
  'hof-c2':[{approval:'apr-dash2',state:'approved',delivery:'delivered',answer_by:'bob',answer_via:'dash'}]};
const lines={'hof-c1':['hof-c1 claimed; approval apr-lap1 lapsed unanswered at '+now+': attempt ended without an answer. If it is still needed, open a follow-up.']};
const detail=id=>({handoff:id,state:'claimed',show:'agentd handoff show '+id,tool:'claude',model:'claude-opus-5-5',branch:'agentd/'+id,cost:{minutes:3,usd:0.4},
  budget:{cap:'30m',used:'3 of 30 min',fraction:0.1,raise:'agentd handoff budget '+id+' --budget 30m'},delivery:{outcome:'open',reason:'Still claimed.',report:'agentd factory report'},
  approval_records:records[id],...(lines[id]?{approval_lines:lines[id]}:{})});
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21470/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.WebSocket=class{constructor(u){this.url=u;this.readyState=0}send(){}close(){this.readyState=3}};
 w.Terminal=class{open(){}onData(){}resize(){}write(){}focus(){}dispose(){}};
 w.fetch=async(url)=>{const u=new URL(url,w.location.href),id=u.searchParams.get('id')||u.searchParams.get('ref');let body={};
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/action')body={ok:true};
  else if(u.pathname==='/api/dash')body=snap;
  else if(u.pathname==='/api/taskdetail')body=detail(id);
  else if(u.pathname==='/api/review')body={handoff:id,enabled:true,may:true,branch:'agentd/'+id,base_branch:'main',files:[]};
  else if(u.pathname==='/api/files')body={files:[]};
  else if(u.pathname==='/api/checks')body={runs:[]};
  else if(u.pathname==='/api/workitem')body={tree:[{id,log:[]}]};
  else if(u.pathname==='/api/taskmsg')body={may:true,live:true};
  else if(u.pathname==='/api/log')body={lines:[],running:false};
  return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
const q=(s,n)=>(n||doc).querySelector(s),qa=(s,n)=>[...(n||doc).querySelectorAll(s)],panel=n=>doc.getElementById('app-panel-'+n);
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));assert(doc.body.classList.contains('app-mode'),'app mode is off');
 doc.dispatchEvent(new w.CustomEvent('app-task',{detail:{id:'hof-c1',mine:true,readOnly:false}}));await settle();
 const dt=panel('details');assert(dt,'no Details panel');
 const sec=q('[data-sec="approvals-chat"]',dt);assert(sec,'no Approved in chat section: '+dt.textContent);
 assert.equal(q('h4',sec).textContent,'Approved in chat');
 const rows=qa('[data-k="approval-chat"]',sec);
 assert.deepEqual(rows.map(r=>r.dataset.approval),['apr-chat1','apr-chat2'],'only chat answers with a prompt are shown as approved in chat');
 assert.deepEqual(rows.map(r=>r.dataset.prompt),['prm-7f3a9c','prm-b2c4']);
 // The server's label, word for word: who approved and the prompt that proves it.
 assert(rows[0].textContent.includes('approved in chat by alice (prm-7f3a9c)'),'row 1: '+rows[0].textContent);
 assert.equal(q('code',rows[0]).textContent,'apr-chat1');
 // No label from the server: the same words from answer_by and answer_prompt, as text.
 assert(rows[1].textContent.includes('approved in chat by dana '+evil+' (prm-b2c4)'),'row 2: '+rows[1].textContent);
 assert(!q('img',dt),'text went in as HTML');
 // Dash, Telegram and lapsed answers are not called approved in chat.
 assert(!/apr-dash1|apr-odd1|prm-should-not-show/.test(sec.textContent),'a non-chat answer is shown as approved in chat');
 // The #948 lines keep their own section.
 const closed=q('[data-sec="approvals"]',dt);assert(closed&&/apr-lap1 lapsed unanswered/.test(closed.textContent),'the lapsed line is gone');
 assert(!/approved in chat/.test(closed.textContent),'the chat label went into the lapsed section');
 // A task with no chat answer has no such section.
 doc.dispatchEvent(new w.CustomEvent('app-task',{detail:{id:'hof-c2',mine:true,readOnly:false}}));await settle();
 assert(!q('[data-sec="approvals-chat"]',panel('details')),'Approved in chat shown with no chat answer');
 assert(!errors.length,errors.join('\n'));
 console.log('dash approved in chat: ok ('+(phone?'phone':'desktop')+', '+(process.env.DASH_UI_THEME||'light')+')');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
