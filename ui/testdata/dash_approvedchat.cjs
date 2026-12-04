// libraos/core#1580: the whole "approved in chat by PERSON (prm-...)" label appears in both Inboxes,
// in both task Details views, and on the approval's history line. The person and prompt stay as written.
// Unanswered lines keep their own section, and a prompt from another channel does not get a chat label.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_approvedchat.cjs dash.html
'use strict';
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const approver='alice_with_a_long_account_name_that_would_otherwise_clip_the_approval_prompt_id',prompt='prm-7f3a9c';
const label='approved in chat by '+approver+' ('+prompt+')',ask='Raise the budget for the login retry.\nRun the test again with '+evil;
const inbox=[
  {id:'answered:apr-chat1',kind:'answered',approval:'apr-chat1',handoff:'hof-c1',from:approver,age:'1m',answer_via:'chat',answer_prompt:prompt,answer_label:label,title:label+': '+ask},
  {id:'answered:apr-chat3',kind:'answered',approval:'apr-chat3',from:'dana_test',age:'2m',answer_via:'chat',answer_prompt:'prm-abc123',title:'Open a draft pull request'},
  {id:'answered:apr-old',kind:'answered',approval:'apr-old',from:'bob',age:'3m',title:'approved by bob: Raise the budget'}];
const fallback='approved in chat by dana_test (prm-abc123)';
const task=id=>({id,title:'Fix login '+id,goal:'Fix the login retry '+id,state:'claimed',claimer:'w-'+id,from:'s-alice',from_user:'alice',worker:'claude',worker_tool:'claude',to:'any',project:'acme/demo-repo',
  stage:'implement',source:'interactive',updated_ago:'1m',dispatched:now,check:'go test ./...'});
const list=[task('hof-c1'),task('hof-c2')];
const snap={user:'alice',role:'owner',now,attention_version:1,handoff_list:list,done:[],sessions:[],left:[],unlinked:[],inbox,waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},checkouts:['/r/demo'],
  dispatch:true,terminal:true,watchdog:{running:true},spend_today:{usd:0,workers:0,unpriced:0,pending:0}};
const records={
  // The server's approval records for hof-c1 (approvalRecords): one approved in chat, one in the dash, one
  // with a prompt but answered elsewhere, one in chat with no label (an older server), one lapsed.
  'hof-c1':[
    {approval:'apr-chat1',state:'approved',delivery:'delivered',answer_by:approver,answer_via:'chat',answer_prompt:prompt,answer_label:label},
    {approval:'apr-dash1',state:'approved',delivery:'delivered',answer_by:'bob',answer_via:'dash'},
    {approval:'apr-odd1',state:'approved',delivery:'delivered',answer_by:'carol',answer_via:'telegram',answer_prompt:'prm-should-not-show'},
    {approval:'apr-chat2',state:'approved',delivery:'answered',answer_by:'dana '+evil,answer_via:'chat',answer_prompt:'prm-b2c4'},
    {approval:'apr-lap1',state:'lapsed',delivery:'lapsed',reason:'attempt ended without an answer',at:now}],
  'hof-c2':[{approval:'apr-dash2',state:'approved',delivery:'delivered',answer_by:'bob',answer_via:'dash'}]};
const lines={'hof-c1':['hof-c1 claimed; approval apr-lap1 lapsed unanswered at '+now+': attempt ended without an answer. If it is still needed, open a follow-up.']};
const historyLine='approval apr-chat1 '+label;
const oldLine='approval apr-chat2 approved by dana '+evil+' (chat); owner override recorded';
const restoredLine='approval apr-chat2 approved in chat by dana '+evil+' (prm-b2c4); owner override recorded';
const unprovenLine='approval apr-unknown approved by alice (chat)';
const tree=id=>[{...list.find(h=>h.id===id),id,focus:true,log:id==='hof-c1'?[oldLine,unprovenLine,historyLine].map(note=>({state:'claimed',actor:approver,ago:'1m',note})):[]}];
const detail=id=>({handoff:id,state:'claimed',show:'agentd handoff show '+id,tool:'claude',model:'claude-opus-5-5',branch:'agentd/'+id,cost:{minutes:3,usd:0.4},
  budget:{cap:'30m',used:'3 of 30 min',fraction:0.1,raise:'agentd handoff budget '+id+' --budget 30m'},delivery:{outcome:'open',reason:'Still claimed.',report:'agentd factory report'},
  approval_records:records[id],...(lines[id]?{approval_lines:lines[id]}:{})});
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
function load(mode,hash=''){return new JSDOM(html,{url:'http://127.0.0.1:21470/'+hash,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.WebSocket=class{constructor(u){this.url=u;this.readyState=0}send(){}close(){this.readyState=3}};
 w.Terminal=class{open(){}onData(){}resize(){}write(){}focus(){}dispose(){}};
 w.fetch=async(url)=>{const u=new URL(url,w.location.href),id=u.searchParams.get('id')||u.searchParams.get('ref');let body={};
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/action')body={ok:true};
  else if(u.pathname==='/api/dash')body={...snap,mode};
  else if(u.pathname==='/api/taskdetail')body=detail(id);
  else if(u.pathname==='/api/review')body={handoff:id,enabled:true,may:true,branch:'agentd/'+id,base_branch:'main',files:[]};
  else if(u.pathname==='/api/files')body={files:[]};
  else if(u.pathname==='/api/checks')body={runs:[]};
  else if(u.pathname==='/api/issue')body={kind:'handoff',ref:id,tree:tree(id),prs:[]};
  else if(u.pathname==='/api/workitem')body={tree:tree(id)};
  else if(u.pathname==='/api/taskmsg')body={may:true,live:true};
  else if(u.pathname==='/api/log')body={lines:[],running:false};
  return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}})}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
const q=(s,n)=>n.querySelector(s),qa=(s,n)=>[...n.querySelectorAll(s)];
function assertDetails(dt){
 assert(dt,'no Details panel');
 const sec=q('[data-sec="approvals-chat"]',dt);assert(sec,'no Approved in chat section: '+dt.textContent);
 const rows=qa('[data-k="approval-chat"]',sec);
 assert.deepEqual(rows.map(r=>r.dataset.approval),['apr-chat1','apr-chat2'],'only chat answers with a prompt are shown as approved in chat');
 assert.deepEqual(rows.map(r=>r.dataset.prompt),[prompt,'prm-b2c4']);
 assert.equal(rows[0].textContent,'apr-chat1 '+label);
 assert.equal(q('code',rows[0]).textContent,'apr-chat1');
 assert.equal(rows[1].textContent,'apr-chat2 approved in chat by dana '+evil+' (prm-b2c4)');
 assert(!q('img',dt),'text went in as HTML');
 assert.equal(q('[data-sec="approvals"] [data-k="approval-record"]',dt).textContent,lines['hof-c1'][0]);
}
function assertHistory(history){
 assert(history.textContent.includes(historyLine),'task history lost the chat approval line');
 assert(history.textContent.includes(restoredLine),'an older chat approval line lost its recorded prompt ID');
 assert(history.textContent.includes(unprovenLine),'the browser rewrote a line without an approval record');
 assert(!q('img',history),'approval history became markup');
}
async function serverDash(){
 const {window:w}=load('server','#inbox?item=answered%3Aapr-chat1'),doc=w.document;
 const go=async hash=>{w.location.hash=hash;await settle()};
 await settle();
 const row=id=>q('#inbox-rows [data-id="answered:'+id+'"] .ib-title',doc);
 assert(row('apr-chat1').textContent.includes(label),'Inbox row clipped or changed the approval: '+row('apr-chat1').textContent);
 assert(row('apr-chat3').textContent.includes(fallback),'Inbox row did not build the label from the prompt and person');
 assert.equal(row('apr-old').textContent,'approved by bob: Raise the budget');
 const item=q('#inbox-detail',doc);
 assert.equal(q('h3',item).textContent,label);
 assert.equal(q('.ib-msg',item).textContent,ask,'Inbox detail lost the original request');
 assert(!q('img',item),'Inbox request text became markup');
 await go('#agents');
 assert(qa('#agents-rows .ag-notice',doc).some(n=>n.textContent.includes(fallback)),'the Agents Inbox notice lost its approval label');
 await go('#overview');
 assert.equal(q('[data-ov-need-row="hof-c1"] .tm-why',doc).textContent,label,'Overview lost the approval label');
 assert(qa('[data-ov-need-row] a',doc).some(n=>n.textContent===fallback),'Overview lost the standalone approval label');
 await go('#issues?view=all&layout=list');
 assert(qa('#board .krow .why',doc).some(n=>n.textContent.includes(fallback)),'Tasks lost the standalone approval label');
 await go('#issues/hof-c1');
 assertHistory(q('.tw-conv',doc));
 assert(q('.tw-main .krow',doc).textContent.includes(label),'the task activity row lost its approval label');
 q(phone?'.tw-main .tw-more[data-tab="details"]':'.tw-side .tw-tab[data-tab="details"]',doc).click();await settle();
 const details=()=>q('.tw-side .tw-panel[data-tab="details"]',doc);
 assertDetails(details());
 await go('#issues/hof-c2');
 assert(!q('[data-sec="approvals-chat"]',details()),'the previous task’s approval stayed in Details');
 w.close();
}
async function personalApp(){
 const {window:w}=load('app'),doc=w.document;
 await settle();assert(doc.body.classList.contains('app-mode'),'app mode is off');
 q('#app-shell [data-app-nav="home"]',doc).click();await settle();
 const by=q('#home-by-app',doc);by.value='';by.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert(q('[data-home-row="answered:apr-chat3"] .home-open',doc).textContent.includes(fallback),'Home lost the approval label');
 q('#app-shell [data-app-nav="inbox"]',doc).click();await settle();
 const row=id=>q('#app-page [data-id="'+id+'"] .ap-ntext',doc);
 assert(row('apr-chat1').textContent.includes(label+': '+ask),'app Inbox changed the approval text: '+row('apr-chat1').textContent);
 assert(row('apr-chat3').textContent.includes(fallback),'app Inbox did not build the label from the prompt and person');
 assert(!row('apr-old').textContent.includes('in chat'),'an ordinary approval got the chat label');
 const open=async id=>{doc.dispatchEvent(new w.CustomEvent('app-task',{detail:{id,mine:true,readOnly:false}}));await settle()};
 await open('hof-c1');
 assertHistory(q('.app-feed[aria-label="History"]',doc));
 const details=q('#app-panel-details',doc);
 q('#app-rtab-details',doc).click();
 assert(!details.hidden,'the app’s Details tab did not open');
 assertDetails(details);
 assert.equal(q('[data-sec="approvals-chat"] h4',details).textContent,'Approved in chat');
 await open('hof-c2');
 assert(!q('[data-sec="approvals-chat"]',details),'Approved in chat shown with no chat answer');
 w.close();
}
(async()=>{
 await serverDash();await personalApp();
 assert(!errors.length,errors.join('\n'));
 console.log('dash approved in chat: ok ('+(phone?'phone':'desktop')+', '+(process.env.DASH_UI_THEME||'light')+')');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
