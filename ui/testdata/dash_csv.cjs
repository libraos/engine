// Every table on Insights (Outcomes, Usage & cost) and on History has a Download CSV button
// that exports the rows the table shows now, filters applied: a header row, the same rows in
// the same order, dates and times as ISO 8601, and a value that starts with =, +, - or @
// prefixed with ' so a spreadsheet does not run it. The file is made in the page from what it
// already read: a download asks the server for nothing.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_csv.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString(),phone=process.env.DASH_UI_PHONE==='1';
const cov=(a,p,t,extra)=>({attempts:a,priced:p,with_tokens:t,priced_pct:a?100*p/a:0,with_tokens_pct:a?100*t/a:0,...extra});
const group=(key,name,o)=>({[key]:name,handoffs:o.h,dispatched:o.d,success:{autonomous_completion:{n:o.ac,of:o.d,pct:o.d?100*o.ac/o.d:0},delivered:{n:o.dl,of:o.h,pct:100*o.dl/o.h},false_accept:{not_computable:'no accepted handoff'},unverified:0},
 cost:{usd:o.usd,lower_bound:false,unpriced_attempts:0,running_attempts:0,cost_per_accepted:{median_usd:2,priced:1}},usage:{attempts:o.a,input_tokens:1000,output_tokens:100,cache_read_tokens:0,cache_write_tokens:0,worker_minutes:10},
 coverage:cov(o.a,o.a,o.a,{handoffs_in_period:3,key_known_in_period:3})});
const insights=q=>({since:'2026-11-11T00:00:00Z',until:'2026-11-18T00:00:00Z',scope:q.get('scope')||'all',handoffs:3,
 rules:{success:'Fixture success rule.',cost:'Fixture cost rule',usage:'Fixture usage rule',coverage:'Fixture coverage rule'},
 total:{handoffs:3,dispatched:3,success:{autonomous_completion:{n:2,of:3,pct:66.7},delivered:{n:2,of:3,pct:66.7},false_accept:{not_computable:'none'},unverified:0},
  cost:{usd:5,lower_bound:false,unpriced_attempts:0,running_attempts:0,cost_per_accepted:{median_usd:2,priced:2}},
  usage:{attempts:3,input_tokens:3000,output_tokens:300,cache_read_tokens:0,cache_write_tokens:0,worker_minutes:30,tasks_per_day:[{day:'2026-11-16',start:'2026-11-16T00:00:00Z',handoffs:2},{day:'2026-11-17',start:'2026-11-17T00:00:00Z',handoffs:1}]},
  coverage:cov(3,3,3)},
 by_person:[group('person','alice',{h:2,d:2,ac:2,dl:2,usd:4,a:2}),group('person','=HYPERLINK("http://x")',{h:1,d:1,ac:0,dl:0,usd:1,a:1})],
 by_model:[],by_project:[]});
// History: a goal that is a formula, one with a comma and quotes, and the filter that drops one.
const rows=[{id:'hof-1',state:'done',goal:'=cmd|"/c calc"!A1',worker:'claude',minutes:2.5,end_reasons:['exited'],updated:'2026-11-17T10:20:30Z'},
 {id:'hof-2',state:'cancelled',goal:'+1, "quoted" and -2',minutes:0,updated:'2026-11-16T08:00:00Z'},
 {id:'hof-3',state:'done',goal:'@SUM(A1) fails',failed:true,check:'failed',worker:'codex',minutes:7,updated:'2026-11-15T23:59:59Z'}];
const requests=[];let csvBlobs=[];
const dash={user:'alice',role:'owner',now,team:true,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},
 runs:[{key:'k1',project:'-proj',arm:'a',status:'ok',checks:'3/3',minutes:1.25,usd:0.5,started:'2026-11-17T09:00:00Z'}]};
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/#inbox',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.URL.createObjectURL=b=>{csvBlobs.push(b);return 'blob:fixture/'+csvBlobs.length};w.URL.revokeObjectURL=()=>{};
 w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);requests.push((opts.method||'GET')+' '+u.pathname+u.search);let body={},status=200;
  if(u.pathname==='/api/auth')return {ok:true,status:204};
  if(u.pathname==='/api/dash')body=dash;
  else if(u.pathname==='/api/issues')body={issues:[]};
  else if(u.pathname==='/api/insights')body=insights(u.searchParams);
  else if(u.pathname==='/api/factory'){status=500;body='no report in this fixture'}
  else if(u.pathname==='/api/history'){const q=u.searchParams.get('q')||'',shown=rows.filter(r=>!q||r.goal.includes(q));body={rows:shown,total:shown.length,groups:shown.length,next:null,limit:50,facets:{states:['done','cancelled'],sources:[],creators:[]}}}
  return {ok:status<400,status,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>typeof body==='string'?body:JSON.stringify(body)}}}});
const w=dom.window,doc=w.document,tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()},route=async h=>{w.location.hash=h;await settle()};
const $=id=>doc.getElementById(id);
// readBlob: the file's bytes as UTF-8, the byte order mark kept (readAsText would drop it).
const readBlob=b=>new Promise((res,rej)=>{const r=new w.FileReader();r.onload=()=>res(new TextDecoder('utf-8',{ignoreBOM:true}).decode(new Uint8Array(r.result)));r.onerror=rej;r.readAsArrayBuffer(b)});
// download: click the table's own button, take the one file it made and parse it back.
async function download(table){const box=table.closest('.tablewrap')||table.parentElement,btn=box.querySelector('button.csvdl')||table.previousElementSibling&&table.previousElementSibling.querySelector('button.csvdl');
 assert(btn,'no Download CSV button for '+(table.id||table.className||'a table'));const before=csvBlobs.length,reads=requests.length;btn.click();await tick();
 assert.equal(csvBlobs.length,before+1,'the button made no file');assert.equal(requests.length,reads,'a download asked the server: '+requests.slice(reads).join(', '));
 const blob=csvBlobs[csvBlobs.length-1];assert.match(blob.type,/^text\/csv/);let text=await readBlob(blob);assert(text.startsWith('﻿'),'no byte order mark for spreadsheets');text=text.slice(1);
 assert(text.endsWith('\r\n'));return parse(text)}
// parse: RFC 4180, enough to read back what the page wrote.
function parse(text){const out=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c;continue}
  if(c==='"')q=true;else if(c===',')row.push(cell),cell='';else if(c==='\r'&&text[i+1]==='\n'){row.push(cell);out.push(row);row=[];cell='';i++}else cell+=c}
 return out}
const shown=table=>[...table.tBodies].flatMap(b=>[...b.rows]).filter(r=>!r.hidden&&!(r.cells.length===1&&r.cells[0].colSpan>1));
(async()=>{
 await settle();assert(!errors.length,errors.join('\n'));
 // History: header, the rows shown in their order, the whole goal escaped, ISO finish times.
 await route('#insights/history');assert(!$('page-history').hidden);
 const hist=$('h-table').querySelector('table');assert.equal(shown(hist).length,3);
 const btn=$('h-table').querySelector('button.csvdl');assert(btn,'History has no Download CSV button');assert.equal(btn.textContent,'Download CSV');assert.equal(btn.type,'button');
 assert.equal(btn.getAttribute('aria-label'),'Download history as CSV');
 let csv=await download(hist);
 assert.deepEqual(csv[0],['State','Goal','Worker','End reason','Min','Finished']);
 assert.deepEqual(csv.slice(1).map(r=>r[1]),["'=cmd|\"/c calc\"!A1","'+1, \"quoted\" and -2","'@SUM(A1) fails"]);
 assert.deepEqual(csv.slice(1).map(r=>r[5]),['2026-11-17T10:20:30.000Z','2026-11-16T08:00:00.000Z','2026-11-15T23:59:59.000Z']);
 assert.deepEqual(csv.slice(1).map(r=>r[0]),['Done','Cancelled','Failed']);assert.deepEqual(csv.slice(1).map(r=>r[4]),['2.5','0.0','7.0']);
 for(const r of csv)assert.equal(r.length,6,'a row is not six columns: '+JSON.stringify(r));
 // Filters applied: only what the table shows after a search.
 $('h-q').value='SUM';$('h-filters').dispatchEvent(new w.Event('submit',{cancelable:true}));await settle();
 assert.equal(shown(hist).length,1);csv=await download(hist);assert.equal(csv.length,2);assert.equal(csv[1][1],"'@SUM(A1) fails");
 assert.equal(doc.querySelectorAll('#h-table button.csvdl').length,1,'a redraw added a second button');
 // Outcomes: every table drawn there has its button; Latest runs exports its ISO start and escapes its project.
 await route('#insights/success');assert(!$('page-success').hidden);
 const tables=[...$('page-success').querySelectorAll('table')];assert(tables.length>=2,'Outcomes drew no tables');
 for(const t of tables)assert(t.hasAttribute('data-csv-ready'),'an Outcomes table has no Download CSV button');
 const runs=$('t-runs').closest('table');csv=await download(runs);
 assert.deepEqual(csv[0],['Project and arm','Status','Checks','Min','$','Failure step','Started']);
 assert.deepEqual(csv[1],["'-proj a",'Passed','3/3','1.3','0.50','','2026-11-17T09:00:00.000Z']);
 const people=tables.find(t=>/User/.test(t.tHead&&t.tHead.textContent||''));assert(people,'no table by user on Outcomes');
 csv=await download(people);assert.equal(csv.length,1+shown(people).length);assert.equal(csv[0].length,people.tHead.rows[people.tHead.rows.length-1].cells.length);
 assert(csv.some(r=>r[0]==='\'=HYPERLINK("http://x")'),'a formula in a person name is not escaped: '+JSON.stringify(csv));
 // Usage & cost: its tables too, Tasks per day with ISO days.
 await route('#insights/usage');assert(!$('page-usage').hidden);
 const usage=[...$('page-usage').querySelectorAll('table')];assert(usage.length>=1,'Usage drew no tables');
 for(const t of usage)assert(t.hasAttribute('data-csv-ready'),'a Usage table has no Download CSV button');
 const days=usage.find(t=>/Day/.test(t.tHead.textContent)&&/Handoffs/.test(t.tHead.textContent));assert(days,'no Tasks per day table');
 csv=await download(days);assert.deepEqual(csv,[['Day','Handoffs'],['2026-11-16','2'],['2026-11-17','1']]);
 // Nothing was written.
 assert(!requests.some(r=>!r.startsWith('GET ')),'a write: '+requests.filter(r=>!r.startsWith('GET ')).join(', '));
 assert(!errors.length,errors.join('\n'));
 console.log('dash_csv: ok');process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)});
