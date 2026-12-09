// Approvals from a phone and plain wording: the page side of the server's plain summaries,
// grouped Inbox rows, batch answers and standing approvals. Done when:
//  1. Inbox rows come from inbox_groups: three lines led by the task's name, details collapsed,
//     a count on a grouped row, and information-only items in their own list, not counted as open;
//  2. a grouped row is answered with inbox_group_answer naming exactly the approvals it listed; a
//     row that changed since the sheet opened is refused and reloaded, and so is a server refusal;
//  3. old approvals are answered together: approval_batch_list, the list shown, then
//     approval_batch_answer with that list's id alone; a spent list is refused; a server without
//     the action loses the button;
//  4. Approve and trust the rest of this epic asks a budget and an expiry, sends
//     approval_standing_add, lists standing approvals with Revoke; it is absent for a viewer and
//     when the server sends no standing_scope (a server without the action);
//  5. task cards show task_name and one status with its progress, never the worker's prompt;
//  6. text from the server is text, never markup; a server without the new fields renders as before;
//  7. on a phone every new control is a 44px touch target.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_inbox_groups.cjs dash.html
'use strict';
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const now=new Date().toISOString(),later=new Date(Date.now()+7*864e5).toISOString(),evil='<img src=x onerror=alert(1)>',phone=process.env.DASH_UI_PHONE==='1';
const prompt='Your directory is a new worktree on a local branch from the default branch. Read the issue and implement it.';
const base={from:'s-alice',from_user:'alice',to:'any',project:'acme/repo',updated_ago:'1m'};
const statuses=['waiting for you','not started','queued','running','checking','in review','merged','done','stopped'];
const open=[
 {...base,id:'hof-a',goal:prompt,goal_for_worker:true,task_name:'Fix login '+evil,task_name_from:'issue',issue:'acme/repo#4',issues:['acme/repo#4'],status:'waiting for you',status_reason:'a change to the files its check runs needs your approval',progress:'waiting for you: a change to the files its check runs needs your approval',state:'claimed',claimer:'s-work',claimer_user:'alice',mark:'needs_you'},
 {...base,id:'hof-b',goal:prompt,goal_for_worker:true,task_name:'',issue:'acme/repo#5',issues:['acme/repo#5'],status:'running',status_reason:'',progress:'running',state:'claimed',claimer:'s-work',claimer_user:'alice'},
 {...base,id:'hof-c',goal:'Old server task with a plain goal',state:'claimed',claimer:'s-work',claimer_user:'alice',worker:'claude',dispatched:now,worker_state:'blocked',worker_wait:'Which branch?',attempts:[{running:true,minutes:3}]}];
const sum=(task,what,why,choices,details,extra)=>({task,task_from:'issue',what,why,choices,lines:[what,why,choices],details,needs_action:true,built_from:'records',...(extra||{})});
const aSum=sum('Fix login '+evil,'“Fix login '+evil+'”: the worker changed files that its check runs.','The check runs those files on this computer, so a person looks at the change first.','Approve: the check runs with the changed files. Reject: nothing runs and the task waits.',['repository command: check inputs changed (scripts/ci.sh)','hash 366d6dfa0000','libraos-engine command approve --hash 366d6dfa']);
const bSum=sum('','A task asks to raise its budget.','Its budget is spent.','Approve: it may spend $20 more. Reject: it stops.',['approval apr-4','Approves exactly: $20'],{quote:'Can I have more time? '+evil,quote_by:'the worker'});
const cSum=sum('','A task: the worker is waiting for input.','It cannot go on without an answer.','Answer it, or open its session.',[]);
const infoSum={...sum('Fix login '+evil,'“Fix login '+evil+'”: a worker ran with full access and no container around it.','Full access is meant to run inside a container, and none was found.','Nothing was stopped.',[]),needs_action:false};
const approval=(id,handoff,summary,extra)=>({what:'approval',ref:id,title:'repository command: its branch changed files its check runs '+id,from:'s-work',handoff,about:'acme/repo#4',can_answer:true,age:'2d',summary,...(extra||{})});
let waiting,inbox,groups,standing;
const reset=()=>{
 waiting=[approval('apr-1','hof-a',aSum),approval('apr-2','hof-a',aSum),approval('apr-3','hof-a',aSum),approval('apr-4','hof-b',bSum,{standing_scope:'acme/repo#5'}),{what:'issue',ref:'acme/repo#7',title:'Reply needed',age:'3d'}];
 inbox=[{id:'blocked:hof-c:1',kind:'blocked',title:'claude worker waiting: input',handoff:'hof-c',claimer:'s-work',from:'s-work',worker:'claude',age:'5m',summary:cSum},
  {id:'notice:1',kind:'notice',title:'claude worker in yolo mode with no container found',handoff:'hof-a',from:'s-work',age:'1h',summary:infoSum},
  {id:'notice:2',kind:'notice',title:'claude worker in yolo mode with no container found',handoff:'hof-a',from:'s-work',age:'2h',summary:infoSum}];
 groups=[{id:'group:aaa',kind:'approval',handoff:'hof-a',summary:aSum,needs_action:true,count:3,items:['approval:apr-1','approval:apr-2','approval:apr-3'],approvals:['apr-1','apr-2','apr-3'],age:'2h'},
  {id:'group:bbb',kind:'approval',handoff:'hof-b',summary:bSum,needs_action:true,count:1,items:['approval:apr-4'],approvals:['apr-4'],age:'2d'},
  {id:'group:ccc',kind:'blocked',handoff:'hof-c',summary:cSum,needs_action:true,count:1,items:['blocked:hof-c:1'],approvals:[],age:'5m'},
  {id:'group:ddd',kind:'notice',handoff:'hof-a',summary:infoSum,needs_action:false,count:2,items:['notice:1','notice:2'],approvals:[],age:'1h'}];
 standing=undefined};
reset();
const sessions=[{id:'s-work',label:'worker',tool:'claude',status:'active',user:'alice',cwd:'/src/acme',seen_ago:'1m'},{id:'s-alice',label:'alice',tool:'claude',status:'active',user:'alice',cwd:'/src/acme',seen_ago:'1m'}];
let role='owner',grouped=true;
const dash=()=>({user:'alice',role,team:true,now,dispatch:true,checkouts:['/src/acme'],handoff_list:open,done:[],sessions,left:[],waiting,claims:[],messages:[],inbox,
 ...(grouped?{inbox_groups:groups,inbox_counts:{action:3,info:1,items:7},task_statuses:statuses}:{}),...(standing?{standing_approvals:standing}:{})});
const errors=[],requests=[],writes=[];let answer=null;
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const json=(body,status=200)=>({ok:status<300,status,json:async()=>body,text:async()=>JSON.stringify(body)});
const dom=new JSDOM(html,{url:'http://127.0.0.1:21620/#inbox',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};
 w.HTMLElement.prototype.scrollIntoView=()=>{};w.HTMLElement.prototype.getClientRects=function(){return this.hidden?[]:[{}]};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.navigator.clipboard={writeText:async()=>{}};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);requests.push(u.pathname+u.search);
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')return json(dash());
  if(u.pathname==='/api/inboxitem')return json({handoff:u.searchParams.get('id'),check:{cmd:''},runs:0,minutes:0});
  if(u.pathname==='/api/action'){const b=JSON.parse(opts.body);writes.push(b);if(answer){const a=answer(b);if(a)return a}return json({ok:true})}
  if(u.pathname==='/api/chat')return json({chats:[],roles:[],gateway_ready:true});
  if(u.pathname==='/api/team')return json({roles:[],members:[],handoff_roles:{}});
  return json({})}}});
const w=dom.window,d=w.document,$=id=>d.getElementById(id),tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<4;i++)await tick()};
const go=async hash=>{w.location.hash=hash;await settle()};
const refresh=async()=>{await w.eval('refresh()');await settle()};
const detail=()=>$('inbox-detail'),rows=()=>[...$('inbox-rows').querySelectorAll('.ib-row')].map(r=>r.dataset.id);
const button=(root,text)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
const dlg=()=>d.querySelector('dialog');
const submitSheet=async(values)=>{const g=dlg();assert(g,'no sheet');for(const [k,v] of Object.entries(values||{})){const i=[...g.querySelectorAll('input,textarea,select')].find(n=>n.id.endsWith('-'+k));assert(i,'no field '+k);i.value=v;i.dispatchEvent(new w.Event('input'))}
 g.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await settle()};
const cancelSheet=async()=>{const g=dlg();if(!g)return;button(g,'Cancel').click();await settle()};
const noMarkup=(root,what)=>assert(!root.querySelector('img,b img,script'),what+' became markup');
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));

 // 1. Grouped rows: three of one kind are one row with a count; information is listed apart and not counted.
 assert.deepEqual(rows(),['blocked:hof-c:1','group:aaa','apr-4','acme/repo#7','group:ddd'],rows().join());
 const tabs=Object.fromEntries([...$('inbox-tabs').querySelectorAll('a')].map(a=>[a.dataset.tab,a.querySelector('.n').textContent]));
 assert.equal(tabs.needs,'4','information counted as open work: '+JSON.stringify(tabs));assert.equal(tabs.approvals,'2',JSON.stringify(tabs));
 assert.equal($('inbox-count').textContent.split(' ')[0],'4');
 const head=$('inbox-rows').querySelector('[data-info-head]');assert(head&&head.textContent==='For your information (1)','no separate information list');
 const info=$('inbox-rows').querySelector('.ib-row[data-info]');assert.equal(info.dataset.id,'group:ddd');assert(info.textContent.includes('2 times'),'an information row lost its count');
 assert(head.compareDocumentPosition(info)&w.Node.DOCUMENT_POSITION_FOLLOWING,'the information row is not under its heading');
 const g=$('inbox-rows').querySelector('.ib-row[data-group="group:aaa"]');assert(g,'no grouped row');
 assert(g.querySelector('[data-count="3"]').textContent==='3 times','a grouped row has no count');
 assert(g.querySelector('.ib-title').textContent.includes('Fix login '+evil),'the row is not led by the task’s name');
 assert.equal(g.querySelectorAll('.ib-line').length,2,'a row lacks lines two and three');
 noMarkup($('inbox-rows'),'a row');

 // The grouped row's detail: three lines, details collapsed, and the group answer.
 await go('#inbox?item=group%3Aaaa');assert.equal(detail().dataset.id,'group:aaa');
 assert.equal(detail().querySelector('h3').textContent,aSum.lines[0]);
 const lines=[...detail().querySelectorAll('.plain-line')].map(p=>p.textContent);assert.deepEqual(lines,aSum.lines.slice(1));
 const det=detail().querySelector('details[data-details]');assert(det&&!det.open,'details are not collapsed');
 assert(det.textContent.includes('hash 366d6dfa0000')&&det.querySelector('summary').textContent==='Details (3)');
 assert(!lines.join(' ').includes('366d6dfa'),'a hash is in the summary lines');
 assert(detail().querySelector('[data-count="3"]'),'the detail does not say how many');
 noMarkup(detail(),'the detail');

 // 2. Approve all 3: exactly the listed approvals, by the row's id.
 button(detail(),'Approve all 3').click();await settle();
 assert.equal(dlg().querySelector('[data-listed]').dataset.listed,'apr-1 apr-2 apr-3');noMarkup(dlg(),'the group sheet');
 await submitSheet({note:'ok'});
 assert.deepEqual(writes.at(-1),{action:'inbox_group_answer',id:'group:aaa',approvals:['apr-1','apr-2','apr-3'],decision:'approve',note:'ok'});
 assert(!dlg(),'the sheet stayed open');
 // A row that changed while the sheet was open is refused and reloaded: nothing is sent.
 button(detail(),'Approve all 3').click();await settle();
 groups[0]={...groups[0],count:4,items:[...groups[0].items,'approval:apr-9'],approvals:[...groups[0].approvals,'apr-9']};waiting.splice(3,0,approval('apr-9','hof-a',aSum));
 await refresh();assert(dlg(),'the redraw closed the sheet');
 let n=writes.length,dashReads=requests.filter(r=>r.startsWith('/api/dash')).length;await submitSheet({note:'late'});
 assert.equal(writes.length,n,'a changed row was answered');assert(dlg().querySelector('.sheet-error').textContent.includes('changed since you opened it'),'no refusal shown');
 assert(requests.filter(r=>r.startsWith('/api/dash')).length>dashReads,'the page did not reload');
 await cancelSheet();
 // The server's refusal (the row changed there) is shown, and the page reloads.
 answer=b=>b.action==='inbox_group_answer'?json({ok:false,error:'this Inbox row has changed or is gone: open the Inbox again and answer what it shows now'},409):null;
 await go('#inbox?item=group%3Aaaa');button(detail(),'Reject all 4').click();await settle();await submitSheet({note:'no'});
 assert.deepEqual(writes.at(-1),{action:'inbox_group_answer',id:'group:aaa',approvals:['apr-1','apr-2','apr-3','apr-9'],decision:'reject',note:'no'});
 assert(dlg().querySelector('.sheet-error').textContent.includes('has changed or is gone'));await cancelSheet();answer=null;

 // 4. Approve and trust the rest of this epic, on an approval whose task belongs to an issue.
 await go('#inbox?item=apr-4');assert.equal(detail().dataset.id,'apr-4');
 const q=detail().querySelector('blockquote.plain-quote');assert(q&&q.textContent.includes('Can I have more time? '+evil)&&q.textContent.includes('Written by the worker'),'the worker’s words are not a quotation');
 noMarkup(detail(),'the quotation');
 const trust=button(detail(),'Approve and trust the rest of this epic');assert(trust,'no trust button');assert.equal(trust.dataset.trust,'apr-4');
 trust.click();await settle();assert(dlg().textContent.includes('issue acme/repo#5 and its sub-issues'),'the sheet does not name the scope');
 n=writes.length;await submitSheet({budget:'fifty'});assert.equal(writes.length,n,'a bad budget was sent');
 await submitSheet({budget:'$50',expires:'120d'});assert.equal(writes.length,n,'an expiry past 90 days was sent');
 answer=b=>b.action==='approval_standing_add'?json({ok:true,approval:{},standing:{id:'sta-1',person:'alice',scope:'acme/repo#5',budget:'$50',expires:later,state:'active'}}):null;
 await submitSheet({budget:'$50',expires:'14d'});answer=null;
 assert.deepEqual(writes.at(-1),{action:'approval_standing_add',id:'apr-4',budget:'$50',expires:'14d'});
 let st=$('inbox-rows').querySelector('[data-standing]');assert(st,'the added standing approval is not listed');
 assert(st.querySelector('[data-standing-id="sta-1"]').textContent.includes('acme/repo#5'));
 assert(st.textContent.includes('libraos-engine approval standing revoke sta-1'),'no way to revoke it');
 // A server that lists standing approvals gets Revoke.
 standing=[{id:'sta-2',person:'alice',scope:'plan hof-root',budget:'$20',state:'active',expires:later,answered:2},{id:'sta-3',person:'alice',scope:'acme/repo#9',budget:'$5',state:'expired',expires:now,answered:0}];
 await refresh();st=$('inbox-rows').querySelector('[data-standing]');
 assert.deepEqual([...st.querySelectorAll('[data-standing-id]')].map(x=>x.dataset.standingId),['sta-2'],'an expired standing approval is listed as active');
 button(st,'Revoke').click();await settle();await submitSheet();assert.deepEqual(writes.at(-1),{action:'approval_standing_revoke',id:'sta-2'});
 // Absent where no standing_scope comes (another approval, or a server without the action).
 await go('#inbox?item=group%3Aaaa');assert(!button(detail(),'Approve and trust the rest of this epic'));
 const scoped=waiting.find(x=>x.ref==='apr-4');delete scoped.standing_scope;await refresh();await go('#inbox?item=apr-4');
 assert(!button(detail(),'Approve and trust the rest of this epic'),'trust offered by a server that sent no scope');
 scoped.standing_scope='acme/repo#5';await refresh();assert(button(detail(),'Approve and trust the rest of this epic'));

 // 3. Old approvals answered together, by the list the server made and showed.
 await go('#inbox/approvals');const tools=$('inbox-rows').querySelector('[data-batch-tools]');assert(tools,'no batch control');
 answer=b=>b.action==='approval_batch_list'?json({ok:true,kind:b.kind,repo:b.repo,count:2,list:'apb-1',expires:later,approvals:[{id:'apr-1',handoff:'hof-a',created:now,text:'repository command '+evil},{id:'apr-2',handoff:'hof-a',created:now,text:'repository command two'}]}):
  b.action==='approval_batch_answer'?json({ok:true,list:b.list,answered:['apr-1'],refused:[],skipped:[{approval:'apr-2',why:'no longer pending'}],not_in_list:1,note:'1 pending approval(s) of this kind in acme/repo were not in the list'}):null;
 button(tools,'Answer old approvals together').click();await settle();
 await submitSheet();assert.deepEqual(writes.at(-1),{action:'approval_batch_list',kind:'check_inputs',repo:'acme/repo'});
 const list=dlg()&&dlg().querySelector('[data-batch-list]');assert(list,'the list is not shown before answering');
 assert.deepEqual([...list.querySelectorAll('[data-approval]')].map(x=>x.dataset.approval),['apr-1','apr-2']);
 assert(list.textContent.includes('repository command '+evil)&&list.textContent.includes('Fix login '+evil));noMarkup(dlg(),'the batch list');
 await submitSheet();assert.deepEqual(writes.at(-1),{action:'approval_batch_answer',list:'apb-1',decision:'approve'},'the answer is not the list’s id alone');
 assert($('toast').textContent.includes('1 answered')&&$('toast').textContent.includes('not in the list'),$('toast').textContent);
 // A spent list is refused, and the refusal is shown.
 answer=b=>b.action==='approval_batch_list'?json({ok:true,kind:b.kind,repo:b.repo,count:1,list:'apb-2',expires:later,approvals:[{id:'apr-3',handoff:'hof-a',created:now,text:'x'}]}):
  b.action==='approval_batch_answer'?json({ok:false,error:'list apb-2 is unknown or already answered; show the list again and answer that one'},403):null;
 button($('inbox-rows'),'Answer old approvals together').click();await settle();await submitSheet();await submitSheet();
 assert.deepEqual(writes.at(-1),{action:'approval_batch_answer',list:'apb-2',decision:'approve'});assert(dlg().querySelector('.sheet-error').textContent.includes('show the list again'));await cancelSheet();
 // A server without the action: the sheet says so and the button goes.
 answer=b=>b.action==='approval_batch_list'?json({ok:false,error:'unknown action "approval_batch_list"'},400):null;
 button($('inbox-rows'),'Answer old approvals together').click();await settle();await submitSheet();
 assert(dlg().querySelector('.sheet-error').textContent.includes('does not answer approvals together'));await cancelSheet();answer=null;
 assert(!$('inbox-rows').querySelector('[data-batch-tools]'),'the batch control stayed on a server without the action');

 // A viewer gets no trust, group or batch controls.
 role='viewer';await refresh();await go('#inbox/approvals?item=apr-4');
 assert(!button(detail(),'Approve and trust the rest of this epic'),'a viewer is offered trust');
 assert(!$('inbox-rows').querySelector('[data-standing-revoke]'),'a viewer is offered Revoke');
 role='owner';await refresh();

 // 5. Task cards: the task's name and one status with its progress, never the worker's prompt.
 await go('#issues?view=all&layout=board');
 const card=id=>d.querySelector('#board .kcard[data-ref="'+id+'"]');
 const a=card('hof-a');assert(a,'no card');assert(a.querySelector('.ktitle').textContent.includes('Fix login '+evil));noMarkup(a,'a task name');
 assert(!d.getElementById('board').textContent.includes('Your directory is a new worktree'),'a card shows the worker’s prompt');
 assert.equal(a.querySelector('[data-status]').dataset.status,'waiting for you');assert.equal(a.querySelector('[data-progress]').textContent,open[0].progress);
 const b=card('hof-b');assert.equal(b.querySelector('.ktitle').textContent,'Issue repo#5','a prompt-only task is not named by its issue');
 assert.equal(b.querySelector('[data-status]').textContent,'Running');assert(!b.querySelector('[data-progress]'),'a status with no reason has a progress line');
 const c=card('hof-c');assert(c.querySelector('.ktitle').textContent.includes('Old server task with a plain goal'),'a task without the new fields lost its title');assert(!c.querySelector('[data-status]'));

 // 6. A server without the new fields renders as before: one row per approval, no information list.
 grouped=false;await refresh();await go('#inbox');
 const old=rows();for(const id of ['apr-1','apr-2','apr-3','apr-9','apr-4','blocked:hof-c:1','notice:1','notice:2'])assert(old.includes(id),'without inbox_groups the Inbox lacks '+id+': '+old);
 assert(!$('inbox-rows').querySelector('[data-info-head],[data-group]'),'without inbox_groups rows are grouped');
 grouped=true;await refresh();
 // A plain summary on a ready-for-review item is not read as its change figures.
 assert.equal(w.eval("openPRSummaryText({lines:['a','b','c'],details:[]})"),'');assert.equal(w.eval("openPRSummaryText({files:2,added:3,deleted:1})"),'2 files changed, +3 −1');

 // 8. Grouped or not, an approval seen only by role, raised in another person's session on no task, needs an answer
 //    but is not My work; a group is someone else's only when every approval in it is.
 const mineOf=x=>{const v=JSON.parse(w.eval('JSON.stringify(inboxSets('+JSON.stringify(x)+'))'));return {approvals:v.approvals.map(r=>r.approval||r.ref).sort(),mine:v.mine.filter(r=>r.what==='approval'||r.approvalOnly).map(r=>r.approval||r.ref).sort()}};
 const roleOnly=(id,from)=>({what:'approval',ref:id,title:'merge it? '+id,from,can_answer:true,age:'1d',summary:sum('','A merge waits for an answer.','Your role may answer it.','Approve: it merges. Reject: it does not.',[])});
 const people=[{id:'s-bob',user:'bob'},{id:'s-alice',user:'alice'}];
 const roleDash=(g)=>({user:'alice',handoff_list:[],sessions:people,left:[],inbox:[],waiting:[roleOnly('apr-x','s-bob'),roleOnly('apr-y','s-bob'),roleOnly('apr-z','s-alice')],
  ...(g?{inbox_groups:g,inbox_counts:{action:g.length,info:0,items:3}}:{})});
 const gr=(id,approvals)=>({id,kind:'approval',handoff:'',needs_action:true,count:approvals.length,items:approvals.map(a=>'approval:'+a),approvals,age:'1d'});
 let r=mineOf(roleDash(null));assert.deepEqual(r.approvals,['apr-x','apr-y','apr-z'],'role-only approvals left Approvals');assert.deepEqual(r.mine,['apr-z'],'ungrouped: another person’s approval is Mine: '+r.mine);
 r=mineOf(roleDash([gr('group:x',['apr-x']),gr('group:y',['apr-y']),gr('group:z',['apr-z'])]));assert.equal(r.approvals.length,3);assert.deepEqual(r.mine,['apr-z'],'grouped: another person’s approval is Mine: '+r.mine);
 r=mineOf(roleDash([gr('group:xy',['apr-x','apr-y']),gr('group:z',['apr-z'])]));assert.equal(r.approvals.length,2);assert.deepEqual(r.mine,['apr-z'],'a group of another person’s approvals is Mine: '+r.mine);
 r=mineOf(roleDash([gr('group:xz',['apr-x','apr-z']),gr('group:y',['apr-y'])]));assert.equal(r.mine.length,1,'a group holding one of my approvals left Mine: '+r.mine);
 // Approvals on a task of my own stay Mine, grouped.
 r=JSON.parse(w.eval('JSON.stringify(inboxSets(lastDash).mine.map(x=>x.approval||x.ref))'));assert(r.includes('apr-1')&&r.includes('apr-4'),'my own task’s approvals left Mine: '+r);

 // 7. Phone: every new control is a 44px touch target, and the detail's back link and actions too.
 assert(/@media\(max-width:860px\),\(pointer:coarse\)\{\[data-group-answer\],\[data-trust\],\[data-batch\],\[data-standing-revoke\],\[data-standing-copy\],\.plain-details>summary,\.ib-tools button,\.ib-standing button\{min-height:44px;min-width:44px\}/.test(html),'the new controls are not tap-sized on a phone');
 assert(/\.ib-back\{display:inline-block;min-height:44px\}/.test(html)&&/\.ib-detail \.kact button,\.ib-detail \.kact a\{min-height:44px\}/.test(html),'the Inbox detail is not tap-sized on a phone');
 if(phone){await go('#inbox?item=group%3Aaaa');assert($('inbox-panes').classList.contains('picked'),'the phone does not show the opened item');
  for(const t of ['Approve all 4','Reject all 4'])assert(button(detail(),t)&&button(detail(),t).getClientRects().length,t+' is not reachable on a phone')}
 assert(!errors.length,errors.join('\n'));
 console.log('dash_inbox_groups: ok');process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)});
