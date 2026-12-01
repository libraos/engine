// libraos/core#864: diff review with inline comments. On a task's Changes, a person who may message the
// worker (GET /api/taskmsg's may) clicks a line of the new side and comments on it; comments on several
// files are kept until Send review, which sends one task_review action with each comment's path, line
// and the line quoted. A refused send keeps them; a person who may not, or a task nobody would read it
// on, gets the plain diff with no review. Text stays text.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_diffreview.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const base={from:'s-alice',from_user:'alice',to:'any',updated_ago:'1m',age:'1m',project:'acme/alpha'};
const run={...base,id:'hof-run',goal:'Add the greeting',state:'claimed',claimer:'s-w',worker:'claude',dispatched:true,may_stop:true,branch:'agentd/hof-run',change:{files:2,added:3,deleted:1},mark:'working'};
const nope={...base,id:'hof-nope',goal:'Someone else\'s task',from_user:'bob',state:'claimed',claimer:'s-b',worker:'claude',dispatched:true,may_stop:false,mark:'working'};
const sessions=[{id:'s-w',tool:'claude',status:'active',host_state:'busy',cwd:'/srv/alpha',user:'alice'}];
const dash={user:'alice',role:'owner',now,handoff_list:[run,nope],done:[],sessions,left:[],waiting:[],claims:[],messages:[],inbox:[],dispatch:true,checkouts:['/srv/alpha'],terminal:false};
const files=[{path:'internal/a.go',added:2,deleted:1,diff:'diff --git a/internal/a.go b/internal/a.go\n--- a/internal/a.go\n+++ b/internal/a.go\n@@ -10,3 +10,4 @@ func f() {\n ctx := 1\n-old()\n+fresh() '+evil+'\n+more()\n }'},
 {path:'docs/b.md',added:1,deleted:0,diff:'@@ -0,0 +1 @@\n+# Title'}];
const review={'hof-run':{handoff:'hof-run',enabled:true,state:'claimed',branch:'agentd/hof-run',head:'abc1234',files,added:3,deleted:1,proposed:false,may:false},
 'hof-nope':{handoff:'hof-nope',enabled:true,state:'claimed',branch:'agentd/hof-nope',head:'abc9999',files,added:3,deleted:1,proposed:false,may:false}};
const taskmsg={'hof-run':{may:true,live:true},'hof-nope':{may:false,why_not:'only the handoff sender, claimer or an owner may message its worker'}};
const errors=[],posts=[];let refuse='';
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const json=(body,status=200)=>({ok:status<400,status,json:async()=>body,text:async()=>JSON.stringify(body)});
function load(url){return new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};
 w.fetch=async(url,opt)=>{const u=new URL(url,w.location.href),id=u.searchParams.get('id');
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')return json(dash);
  if(u.pathname==='/api/issues')return json({issues:[]});
  if(u.pathname==='/api/action'){const b=JSON.parse(opt.body);posts.push(b);if(refuse)return json({ok:false,error:refuse},400);return json({ok:true,handoff:b.id,to:'s-w',comments:(b.comments||[]).length})}
  if(u.pathname==='/api/issue'){const ref=u.searchParams.get('ref'),h=dash.handoff_list.find(x=>x.id===ref);return json({kind:'handoff',ref,title:h.goal,body:{goal:h.goal},tree:[{...h,focus:true,log:[]}],prs:[]})}
  if(u.pathname==='/api/review')return json(review[id]);
  if(u.pathname==='/api/log')return json({lines:[],running:true});
  if(u.pathname==='/api/files')return json({files:[],changed:0});
  if(u.pathname==='/api/checks')return json({runs:[]});
  if(u.pathname==='/api/taskmsg')return json(taskmsg[id]);
  if(u.pathname==='/api/team')return json({roles:[],members:[],handoff_roles:{}});
  return json({})}}})}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<8;i++)await tick()};
(async()=>{
 const dom=load('http://127.0.0.1:21620/#issues/hof-run'),w=dom.window,doc=w.document;await settle();
 assert(!errors.length,errors.join('\n'));
 const ch=()=>doc.querySelector('#issue-detail .tw-panel[data-tab="changes"]');
 const pre=()=>ch().querySelector('pre.rv-diff'),bar=()=>ch().querySelector('[data-k="review-bar"]');
 const btn=(root,text)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
 assert(ch(),'no Changes panel');assert(pre(),'Changes has no reviewable diff for a person who may message the worker');
 assert(bar()&&/Click a line/.test(bar().textContent),'no review bar');assert.equal(btn(bar(),'Send review').getAttribute('aria-disabled'),'true','Send review is on with no comments');
 // New-side numbers from the hunk header; removed lines and headers have none; text stays text.
 const nums=[...pre().querySelectorAll('span[data-n]')].map(s=>s.dataset.n+':'+s.textContent);
 assert.deepEqual(nums,['10: ctx := 1','11:+fresh() '+evil,'12:+more()','13: }'],'line numbers: '+nums.join(' | '));
 assert(!ch().querySelector('img'),'a diff line became markup');
 // Comment on line 11.
 pre().querySelector('span[data-n="11"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 let edit=pre().querySelector('[data-k="review-edit"]');assert(edit,'a click opened no comment box');
 edit.querySelector('textarea').value='handle the error '+evil;btn(edit,'Add comment').click();
 assert(!pre().querySelector('[data-k="review-edit"]'),'the comment box stayed');
 const marks=[...pre().querySelectorAll('[data-k="review-comment"]')];assert.equal(marks.length,1);
 assert.equal(marks[0].previousElementSibling.dataset.n,'11','the comment is not under its line');assert(marks[0].textContent.includes('handle the error '+evil)&&!ch().querySelector('img'),'comment text');
 assert(/1 comment not sent yet/.test(bar().textContent),'bar: '+bar().textContent);
 // An empty comment is not kept.
 pre().querySelector('span[data-n="10"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 edit=pre().querySelector('[data-k="review-edit"]');btn(edit,'Add comment').click();assert.equal(pre().querySelectorAll('[data-k="review-comment"]').length,1,'an empty comment was kept');btn(edit,'Cancel').click();
 // Another file: the comment there joins the same review.
 [...ch().querySelectorAll('button.changes-file')].find(b=>b.title==='docs/b.md').click();await settle();
 assert.equal(pre().querySelector('span[data-n]').textContent,'+# Title','the second file is not shown');
 pre().querySelector('span[data-n="1"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 edit=pre().querySelector('[data-k="review-edit"]');edit.querySelector('textarea').value='say what it is';btn(edit,'Add comment').click();
 assert(/2 comments on 2 files not sent yet/.test(bar().textContent),'bar: '+bar().textContent);
 // A refused send keeps the comments and says why.
 refuse='only the handoff sender, claimer or an owner may send a review to its worker';btn(bar(),'Send review').click();await settle();
 assert.equal(posts.length,1);assert(/2 comments/.test(bar().textContent),'a refused send dropped the comments');
 assert(doc.getElementById('toast').textContent.includes(refuse),'the refusal is not shown: '+doc.getElementById('toast').textContent);
 // Send: one action with both comments, each with path, line and the line quoted.
 refuse='';posts.length=0;btn(bar(),'Send review').click();await settle();
 assert.deepEqual(posts,[{action:'task_review',id:'hof-run',comments:[{path:'internal/a.go',line:11,quote:'fresh() '+evil,text:'handle the error '+evil},{path:'docs/b.md',line:1,quote:'# Title',text:'say what it is'}]}]);
 assert(/Review sent to the worker/.test(doc.getElementById('toast').textContent),'no confirmation');
 assert(bar()&&/Click a line/.test(bar().textContent),'the review was not cleared after sending');assert(!pre().querySelector('[data-k="review-comment"]'),'sent comments are still shown');
 // A person who may not message the worker: the plain diff, no review.
 w.location.hash='#issues/hof-nope';await settle();
 assert(ch().querySelector('pre.openpr-patch'),'no diff for hof-nope');assert(!pre()&&!bar(),'a review is offered to a person who may not message the worker');
 assert(!errors.length,errors.join('\n'));
 console.log('ok');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
