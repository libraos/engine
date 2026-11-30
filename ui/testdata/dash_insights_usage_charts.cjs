// Insights > Usage & cost (the old Cost, Usage and Worker usage views in one): the period is 24 hours, 7 days or 30 days (7 days first, kept in
// the address as range=), an older link's 28 or 90 days still opens, and three charts (tasks,
// tokens stacked, cost) are drawn above the tables from total.usage.series, one bucket per hour
// for 24 hours and per day otherwise, with axis labels on the clock of the zone the server
// answered in, a By hour or By day table with every bucket, tables by user, project, tool and
// model with cost, token, minute and error columns, errors by end reason, and an empty period said
// in a line, not drawn as empty axes. Old Cost and Worker usage links land here with their period.
// Dates asks for From and To (the last day included): since is From, until the day after To, both
// kept in the address; a missing From or a From after To asks again and reads nothing. Nothing is written.
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_insights_usage_charts.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString(),phone=process.env.DASH_UI_PHONE==='1',ZONE='Asia/Shanghai',OFF=8*60;
const pad=n=>String(n).padStart(2,'0');
// stamp: ms as RFC 3339 on the +08:00 clock, as the server writes a bucket start in that zone.
const stamp=ms=>{const d=new Date(ms+OFF*60000);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())+':00+08:00'};
const END=Date.UTC(2026,10,20,4,0,0); // 2026-11-20 12:00 in Shanghai
let mode='full',answers=0;
function series(since,until){if(/^\d{4}-\d\d-\d\d$/.test(since)){const a=Date.parse(since+'T00:00:00Z'),b=until?Date.parse(until+'T00:00:00Z'):a+86400e3,n=Math.round((b-a)/86400e3);
    return Array.from({length:n},(_,i)=>{const d=new Date(a+i*86400e3).toISOString().slice(0,10);return {start:d+'T00:00:00+08:00',handoffs:i===0?2:0,attempts:i===0?1:0,input_tokens:0,output_tokens:0,cache_read_tokens:0,worker_minutes:0,usd:i===0?0.5:0,unpriced_attempts:0,running_attempts:0}})}
  const hourly=/h$/.test(since),n=hourly?parseInt(since):parseInt(since),step=hourly?3600e3:86400e3,last=hourly?END:Date.UTC(2026,10,19,16,0,0);
  return Array.from({length:n},(_,i)=>{const start=stamp(last-(n-1-i)*step),busy=mode==='full'&&(i===n-1||i===n-3);
    const unpriced_attempts=busy?(i===n-1?1:2):0,running_attempts=mode==='full'&&i===n-2?1:0;
    return {start,handoffs:busy?(i===n-1?3:1):0,attempts:busy?1+unpriced_attempts:running_attempts,input_tokens:busy?5000:0,output_tokens:busy?400:0,cache_read_tokens:busy?3000:0,worker_minutes:busy?12.5:0,usd:busy?(i===n-1?1.5:0.25):0,unpriced_attempts,running_attempts}})}
function insights(q){answers++;const since=q.get('since')||'7d',s=series(since,q.get('until')),hourly=/h$/.test(since),sum=k=>s.reduce((a,p)=>a+p[k],0);
  const usage={attempts:sum('attempts'),input_tokens:sum('input_tokens'),output_tokens:sum('output_tokens'),cache_read_tokens:sum('cache_read_tokens'),cache_write_tokens:0,worker_minutes:sum('worker_minutes'),
    tasks_per_day:mode==='full'?[{day:'2026-11-20',start:'2026-11-20T00:00:00+08:00',handoffs:4}]:[],bucket:hourly?'hour':'day',series:s};
  usage.errors=mode==='full'?2:0;usage.errors_by_reason=mode==='full'?[{reason:'budget_stopped',attempts:2}]:[];
  usage.unpriced_models=sum('unpriced_attempts')?[{name:'helper-model',workers:2},{name:'model-<b>literal</b>',workers:1}]:[];
  if(mode==='old'){delete usage.series;delete usage.bucket;delete usage.errors_by_reason;delete usage.unpriced_models}
  if(mode==='long'){usage.series=[];usage.series_note='the period is longer than 1000 days, the most the series cuts by day; the totals and tables cover it all'}
  return {since:s[0].start,until:stamp(END+3600e3),scope:'all',tz:ZONE,handoffs:sum('handoffs'),rules:{usage:'Fixture usage rule'},
    total:{handoffs:sum('handoffs'),cost:{usd:sum('usd'),lower_bound:sum('unpriced_attempts')+sum('running_attempts')>0,unpriced_attempts:sum('unpriced_attempts'),running_attempts:sum('running_attempts')},usage,coverage:{attempts:usage.attempts,priced:usage.attempts,with_tokens:usage.attempts,priced_pct:100,with_tokens_pct:100}},
    by_person:[grp('person','alice')],by_model:[grp('model','model-x')],by_project:[grp('project','o/one')],by_tool:[grp('tool','claude')]}}
function grp(key,name){return {[key]:name,handoffs:4,usage:{attempts:5,input_tokens:10000,output_tokens:800,cache_read_tokens:6000,worker_minutes:25,errors:1},cost:{usd:1.75,lower_bound:true,unpriced_attempts:1,running_attempts:1,cost_per_accepted:{median_usd:0.5,priced:2}},
  coverage:{attempts:5,priced:3,with_tokens:4,priced_pct:60,with_tokens_pct:80,handoffs_in_period:4,key_known_in_period:4}}}
const dash={user:'alice',role:'owner',now,team:true,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{}};
const requests=[],errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
function open(hash){return new JSDOM(fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8'),{url:'http://127.0.0.1:21620/'+hash,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
  w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);requests.push((opts.method||'GET')+' '+u.pathname+u.search);let body={};
    if(u.pathname==='/api/auth')return {ok:true,status:204};
    if(u.pathname==='/api/dash')body=dash;else if(u.pathname==='/api/insights')body=insights(u.searchParams);else if(u.pathname==='/api/issues')body={issues:[]};
    return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}})}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
const reads=()=>requests.filter(r=>r.startsWith('GET /api/insights?')).map(r=>new URL('http://x'+r.slice(4)).searchParams);
(async()=>{
 let dom=open('#insights/usage'),w=dom.window,doc=w.document;await settle();assert(!errors.length,errors.join('\n'));
 const $=id=>doc.getElementById(id),charts=()=>doc.querySelector('#ix-usage [data-ix-charts]'),pick=async v=>{const r=$('ix-range');r.value=v;r.dispatchEvent(new w.Event('change'));await settle()};
 // The period: 24 hours, 7 days and 30 days, 24 hours first.
 assert.deepEqual([...$('ix-range').options].map(o=>o.value),['24h','7d','30d','dates']);assert.equal($('ix-range').value,'24h');
 assert.deepEqual([...doc.querySelectorAll('#ix-range-segments button')].map(b=>b.textContent),['24 hours','7 days','30 days','Dates']);
 assert($('ix-from').hidden&&$('ix-to').hidden,'the date fields show before Dates is chosen');
 assert.equal(reads().at(-1).get('since'),'24h');
 const unpriced=()=>doc.querySelector('#ix-usage [data-ix-unpriced-models]');
 assert(unpriced(),'missing pricing guidance');
 assert.equal(unpriced().textContent,'Models without prices: helper-model (2 workers), model-<b>literal</b> (1 worker). Set their prices in [budget.prices].');
 assert(!unpriced().querySelector('b'),'a model name was interpreted as HTML');
 // Seven days: seven day buckets, labels the bucket's date on the answer's clock.
 await pick('7d');assert(/range=7d/.test(w.location.hash),w.location.hash);
 let c=charts();assert(c,'no charts on Usage');assert.deepEqual([...c.querySelectorAll('[data-ix-chart]')].map(x=>x.dataset.ixChart),['tasks','tokens','cost']);
 assert.equal(c.querySelectorAll('[data-ix-chart="tasks"] [data-ix-bucket]').length,7);
 assert.deepEqual([...c.querySelectorAll('[data-ix-chart="tasks"] [data-ix-tick]')].map(t=>t.textContent).slice(0,1),['11-14']);
 assert.equal(c.querySelector('.colhead [data-tz]').textContent,'per day, days in '+ZONE);
 // Above the tables, after the cards.
 const firstTable=doc.querySelector('#ix-usage [data-ix-group]');assert(c.compareDocumentPosition(firstTable)&w.Node.DOCUMENT_POSITION_FOLLOWING,'the charts are not above the tables');
 assert(doc.querySelector('#ix-usage [data-ix-cards]').compareDocumentPosition(c)&w.Node.DOCUMENT_POSITION_FOLLOWING,'the charts are above the cards');
 // 24 hours: read again, kept in the address, 24 hour buckets labelled on the Shanghai clock.
 await pick('24h');assert.equal(reads().at(-1).get('since'),'24h');assert(/range=24h/.test(w.location.hash),'the period is not in the address: '+w.location.hash);
 c=charts();const hits=[...c.querySelectorAll('[data-ix-chart="tasks"] [data-ix-bucket]')];assert.equal(hits.length,24);
 assert.equal(hits[0].dataset.ixBucket,'2026-11-19T13:00:00+08:00');assert.equal(hits[23].dataset.ixBucket,'2026-11-20T12:00:00+08:00');
 const ticks=[...c.querySelectorAll('[data-ix-chart="tasks"] [data-ix-tick]')].map(t=>t.textContent);assert.equal(ticks[0],'13:00');assert(ticks.every(t=>/^\d\d:00$/.test(t)),ticks.join(' '));
 assert.equal(c.querySelector('.colhead [data-tz]').textContent,'per hour, hours in '+ZONE);assert(/Hours are in Asia\/Shanghai\.$/.test($('ix-coverage').textContent),$('ix-coverage').textContent);
 assert(/^2026-11-20 12:00 Asia\/Shanghai\nHandoffs: 3$/.test(hits[23].querySelector('title').textContent),hits[23].querySelector('title').textContent);
 // Bars: one per busy bucket, as high as its value; tokens stacked (input not cached, cache read, output).
 const bars=[...c.querySelectorAll('[data-ix-chart="tasks"] rect[data-ix-part="handoffs"]')].map(r=>r.dataset.ixValue);assert.deepEqual(bars,['1','3']);
 const tok=[...c.querySelectorAll('[data-ix-chart="tokens"] rect[data-ix-part]')].slice(-3).map(r=>r.dataset.ixPart+'='+r.dataset.ixValue);assert.deepEqual(tok,['fresh=2000','cache_read_tokens=3000','output_tokens=400']);
 assert.deepEqual([...c.querySelectorAll('[data-ix-chart="tokens"] .mchart-key span')].map(s=>s.textContent),['Input, not cached','Cache read','Output']);
 for(const r of c.querySelectorAll('rect[data-ix-part]'))assert(Number(r.getAttribute('height'))>0&&Number(r.getAttribute('y'))>=0,'a bar outside the chart');
 // Totals in the headings; cost with an unpriced attempt is a lower bound.
 assert.equal(c.querySelector('[data-ix-chart="tasks"] h4').textContent,'Tasks · 4');assert.equal(c.querySelector('[data-ix-chart="cost"] h4').textContent,'Cost · ≥ $1.75');
 assert(/A lower bound: 3 unpriced, 1 running attempts/.test(c.querySelector('[data-ix-chart="cost"] .ov-chart-note').textContent));
 // Accessible: each chart is an image with a label, and a data table has every bucket.
 for(const svg of c.querySelectorAll('svg'))assert.equal(svg.getAttribute('role'),'img');
 assert(/^Tokens per hour, 24 hours in Asia\/Shanghai, 10\.8k in all\./.test(c.querySelector('[data-ix-chart="tokens"] svg').getAttribute('aria-label')),c.querySelector('[data-ix-chart="tokens"] svg').getAttribute('aria-label'));
 const table=doc.querySelector('#ix-usage [data-ix-series-table]');assert.equal(table.querySelector('h2').textContent,'By hour');assert.equal(table.querySelectorAll('tbody tr').length,24);
 assert.deepEqual([...table.querySelectorAll('tbody tr:last-child td')].map(t=>t.textContent),['2026-11-20 12:00','3','2','5.0k','3.0k','400','13 min','≥ $1.50']);
 const costs=[...table.querySelectorAll('tbody tr td:last-child')].map(td=>td.textContent);
 assert.deepEqual(costs,[...Array(21).fill('$0.00'),'≥ $0.25','≥ $0.00','≥ $1.50']);
 const tips=[...c.querySelectorAll('[data-ix-chart="cost"] [data-ix-bucket] title')].map(tooltip=>tooltip.textContent.split('\n').at(-1));
 assert.deepEqual(tips,costs.map(cost=>'USD: '+cost));
 assert(/lower bound: 3 unpriced, 1 running attempts/.test(table.querySelector('.colhead [data-tz]').textContent));
 assert(!doc.querySelector('#ix-usage [data-ix-days]'),'tasks per day beside the By hour table');
 // Tables by user, project, tool and model with cost, tokens, minutes and errors; errors by end reason.
 assert.deepEqual([...doc.querySelectorAll('#ix-usage [data-ix-group]')].map(g=>g.dataset.ixGroup),['person','project','tool','model']);
 assert.deepEqual([...doc.querySelectorAll('#ix-usage [data-ix-group="tool"] thead th')].map(t=>t.textContent),['Tool','Handoffs','Attempts','Spend','Cost per accepted','Input tokens','Output tokens','Cache read','Worker minutes','Errors','Priced attempts','With tokens']);
 assert.deepEqual([...doc.querySelectorAll('#ix-usage [data-ix-group="tool"] tbody td')].map(t=>t.textContent),['claude','4','5','≥ $1.75','$0.50 median','10.0k','800','6.0k','25 min','1','60% (3 of 5)','80% (4 of 5)']);
 assert.deepEqual([...doc.querySelectorAll('#ix-usage [data-ix-errors] tbody tr')].map(r=>r.textContent),['Stopped at its budget2']);
 assert(doc.querySelector('#ix-usage [data-ix-card="spend"]')&&doc.querySelector('#ix-usage [data-ix-card="per_accepted"]')&&doc.querySelector('#ix-usage [data-ix-card="fully_loaded"]')&&doc.querySelector('#ix-usage [data-ix-card="input"]')&&doc.querySelector('#ix-usage [data-ix-card="minutes"]'),'a cost or usage card is missing');
 // 30 days: thirty day buckets, a By day table.
 await pick('30d');assert.equal(reads().at(-1).get('since'),'30d');assert(/range=30d/.test(w.location.hash));assert.equal(charts().querySelectorAll('[data-ix-chart="cost"] [data-ix-bucket]').length,30);
 assert.equal(doc.querySelector('#ix-usage [data-ix-series-table] h2').textContent,'By day');assert.equal(doc.querySelectorAll('#ix-usage [data-ix-series-table] tbody tr').length,30);
 // Success shares the period with the same three choices, and draws no charts.
 w.location.hash='#insights/success?range=30d';await settle();assert.deepEqual([...doc.querySelectorAll('#ix-range-segments button')].map(b=>b.textContent),['24 hours','7 days','30 days','Dates']);assert(!doc.querySelector('#ix-success [data-ix-charts]'),'usage charts on Outcomes');
 assert(!doc.querySelector('#ix-success [data-ix-unpriced-models]'),'pricing guidance on Outcomes');
 // Old Cost and Worker usage links land on Usage & cost with their period.
 w.location.hash='#insights/cost?range=24h';await settle();assert(!$('page-usage').hidden,'#insights/cost does not open Usage & cost');assert(/^#insights\/usage\?range=24h/.test(w.location.hash),w.location.hash);assert.equal(reads().at(-1).get('since'),'24h');
 w.location.hash='#insights/workers?range=30d';await settle();assert(!$('page-usage').hidden,'#insights/workers does not open Usage & cost');assert(/^#insights\/usage\?range=30d/.test(w.location.hash),w.location.hash);assert.equal(reads().at(-1).get('since'),'30d');
 assert.deepEqual([...doc.querySelectorAll('#ins-tabs a')].map(a=>a.textContent),['Outcomes','Usage & cost','History']);
 // An empty period says so in a line, with no axes drawn.
 mode='empty';await pick('7d');w.location.hash='#insights/usage?range=24h';await settle();c=charts();
 assert(c,'no charts section for an empty period');assert(!c.querySelector('svg'),'an empty period drew a chart');
 assert.equal(c.querySelector('[data-ix-charts-empty]').textContent,'Nothing in this period: no handoff was created and no worker attempt started.');
 assert(/No worker attempt ended in error/.test(doc.querySelector('#ix-usage [data-ix-errors]').textContent),'no errors is not said');
 assert(!unpriced(),'pricing guidance with no unpriced models');
 // A period too long for the series says why.
 mode='long';await pick('30d');assert(/^No charts: the period is longer than 1000 days/.test(charts().querySelector('[data-ix-charts-empty]').textContent));
 // An older server with no series: no charts, the tables as before.
 mode='old';await pick('7d');assert(!charts(),'charts from an answer with no series');assert(doc.querySelector('#ix-usage [data-ix-group]'));
 assert(!unpriced(),'pricing guidance from an answer with no unpriced_models');
 assert(!errors.length,errors.join('\n'));w.close();
 // Older links: range=28d and range=90d still open that period, shown as a choice while it is the period.
 for(const [old,n] of [['28d',28],['90d',90]]){mode='full';dom=open('#insights/usage?range='+old);w=dom.window;doc=w.document;await settle();
  assert.equal(doc.getElementById('ix-range').value,old);assert.equal(reads().at(-1).get('since'),old);
  assert.equal(doc.querySelectorAll('#ix-usage [data-ix-chart="tasks"] [data-ix-bucket]').length,n);
  assert.deepEqual([...doc.querySelectorAll('#ix-range-segments button')].map(b=>b.textContent),['24 hours','7 days','30 days','Dates',n+' days']);
  const r=doc.getElementById('ix-range');r.value='7d';r.dispatchEvent(new w.Event('change'));await settle();
  assert.deepEqual([...r.options].map(o=>o.value),['24h','7d','30d','dates'],'the old period stays a choice');assert(/range=7d/.test(w.location.hash));w.close()}
 // An old Worker usage link with 90 days opens Usage & cost on 90 days.
 dom=open('#insights/workers?range=90d');w=dom.window;doc=w.document;await settle();assert(!doc.getElementById('page-usage').hidden);assert.equal(doc.getElementById('ix-range').value,'90d');assert.equal(reads().at(-1).get('since'),'90d');assert(/^#insights\/usage\?range=90d/.test(w.location.hash),w.location.hash);w.close();
 // A range that is no period is ignored.
 dom=open('#insights/usage?range=evil%3Cb%3E');w=dom.window;doc=w.document;await settle();assert.equal(doc.getElementById('ix-range').value,'24h');assert.equal([...doc.getElementById('ix-range').options].length,4);w.close();
 // Dates: From and To show; with no From nothing is read and the view asks for one.
 dom=open('#insights/usage');w=dom.window;doc=w.document;await settle();{const $=id=>doc.getElementById(id),n0=reads().length;
  const set=async(id,v)=>{$(id).value=v;$(id).dispatchEvent(new w.Event('change'));await settle()};
  $('ix-range').value='dates';$('ix-range').dispatchEvent(new w.Event('change'));await settle();
  assert(!$('ix-from').hidden&&!$('ix-to').hidden,'Dates does not show From and To');assert.equal(reads().length,n0,'Dates read with no From');
  assert.equal(doc.querySelector('#ix-usage [data-ix-ask]').textContent,'Choose a start date.');assert(/range=dates/.test(w.location.hash),w.location.hash);
  // From and To: since is From, until the day after To (the last day included), both in the address.
  await set('ix-from','2026-11-10');assert.equal(reads().at(-1).get('since'),'2026-11-10');assert.equal(reads().at(-1).get('until'),null);
  await set('ix-to','2026-11-12');let q=reads().at(-1);assert.equal(q.get('since'),'2026-11-10');assert.equal(q.get('until'),'2026-11-13');
  assert(/range=dates&from=2026-11-10&to=2026-11-12/.test(w.location.hash),w.location.hash);
  assert.equal(doc.querySelectorAll('#ix-usage [data-ix-chart="tasks"] [data-ix-bucket]').length,3);assert.equal(doc.querySelector('#ix-usage [data-ix-series-table] h2').textContent,'By day');
  // To across a month end.
  await set('ix-to','2026-11-30');assert.equal(reads().at(-1).get('until'),'2026-12-01');
  // From after To asks again and reads nothing.
  const n1=reads().length;await set('ix-from','2026-12-05');assert.equal(reads().length,n1,'read with From after To');
  assert.equal(doc.querySelector('#ix-usage [data-ix-ask]').textContent,'The start date is after the end date.');
  // Back to 7 days: the fields hide and leave the address.
  $('ix-range').value='7d';$('ix-range').dispatchEvent(new w.Event('change'));await settle();assert($('ix-from').hidden&&$('ix-to').hidden);
  assert.equal(reads().at(-1).get('since'),'7d');assert(!/from=|to=/.test(w.location.hash),w.location.hash);w.close()}
 // A Dates link opens those dates; a from that is no date is dropped.
 dom=open('#insights/usage?range=dates&from=2026-11-01&to=2026-11-01');w=dom.window;doc=w.document;await settle();
 assert.equal(doc.getElementById('ix-range').value,'dates');assert.equal(doc.getElementById('ix-from').value,'2026-11-01');
 assert.equal(reads().at(-1).get('since'),'2026-11-01');assert.equal(reads().at(-1).get('until'),'2026-11-02');w.close();
 dom=open('#insights/success?range=dates&from=x%3Cb%3E');w=dom.window;doc=w.document;await settle();
 assert.equal(doc.getElementById('ix-from').value,'');assert.equal(doc.querySelector('#ix-success [data-ix-ask]').textContent,'Choose a start date.');w.close();
 assert(!requests.some(r=>!r.startsWith('GET ')),'Insights wrote: '+requests.filter(r=>!r.startsWith('GET ')));
 assert(!requests.some(request=>request.startsWith('GET /api/usage?')),'legacy links loaded the retired usage view');
 assert(!errors.length,errors.join('\n'));
 console.log('dash_insights_usage_charts: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
