const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const now=new Date().toISOString(),phone=process.env.DASH_UI_PHONE==='1',goal='<img src=x onerror=alert(1)>';
const dash={user:'alice',role:'dev',now,team:true,handoff_list:[],done:[],sessions:[],left:[],waiting:[],claims:[],messages:[],inbox:[],checkouts:[]};
const requests=[],errors=[],vc=new VirtualConsole();let signedIn=true;
vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
const dom=new JSDOM(html,{url:'http://dash.test/#insights/success',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
 w.matchMedia=query=>({matches:phone&&query.includes('max-width'),addEventListener(){}});
 w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:value=>value};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const json=(body,status=200)=>({ok:status<300,status,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)});
 w.fetch=async(url,opts={})=>{const path=new URL(url,w.location.href);
  if(path.pathname==='/api/auth')return {ok:true,status:204};
  if(path.pathname==='/api/dash')return dash.role==='analytics'?json({error:'analytics_only'},403):json(dash);
  if(path.pathname!=='/api/analytics')return json({});
  const period=path.searchParams.get('since'),person=path.searchParams.get('person');
  requests.push({method:opts.method||'GET',period,person});
  if(!signedIn)return json({error:'sign_in_required'},401);
  const tasks=person?[]:[{id:'hof-own',project:'acme/repo',state:'done',goal}];
  return json({period,self:!person,person:person||dash.user,may_read_others:dash.role!=='dev',handoffs:tasks.length,tasks,
   total:{success:{delivered:{pct:50}},cost:{usd:2.5,lower_bound:true},usage:{input_tokens:100,output_tokens:25,cache_read_tokens:10,cache_write_tokens:5,worker_minutes:4}}});
 }}});
const w=dom.window,doc=w.document,byId=id=>doc.getElementById(id),settle=()=>new Promise(resolve=>setTimeout(resolve,60));
const change=(id,value)=>{byId(id).value=value;byId(id).dispatchEvent(new w.Event('change',{bubbles:true}))};
(async()=>{
 await settle();
 const panel=byId('my-analytics'),body=byId('ma-body'),open=byId('ix-mine');
 assert(panel?.hidden,'the analytics panel should start closed');
 assert(byId('ix-bar').contains(open)&&byId('ix-bar').contains(byId('ix-repo')),'My analytics displaced the Insights filter');
 open.click();await settle();
 assert(!panel.hidden&&byId('ma-person').hidden,'a developer should only see their own analytics');
 assert.deepEqual(requests,[{method:'GET',period:'7d',person:null}]);
 assert.deepEqual([...body.querySelectorAll('.tile strong')].map(value=>value.textContent),['1','50%','≥ $2.5','140','4']);
 assert.equal(body.querySelector('a').getAttribute('href'),'#task/hof-own');
 assert(body.textContent.includes(goal)&&!body.querySelector('img'),'a task goal became markup');
 change('ma-range','30d');await settle();assert.deepEqual(requests.at(-1),{method:'GET',period:'30d',person:null});
 byId('ma-close').click();assert(panel.hidden,'Close did not close the panel');

 dash.role='owner';await w.eval('refresh()');open.click();await settle();assert(!byId('ma-person').hidden,'owners cannot name another person');
 change('ma-person',' bob & co ');await settle();assert.deepEqual(requests.at(-1),{method:'GET',period:'30d',person:'bob & co'});
 assert(body.textContent.includes("bob & co's work, last 30 days")&&body.textContent.includes('No tasks in this period.'));
 signedIn=false;change('ma-range','90d');await settle();assert.equal(requests.at(-1).period,'90d');
 assert.equal(body.textContent,'Sign in as yourself to see your analytics.');

 signedIn=true;byId('ma-person').value='';byId('ma-close').click();dash.role='analytics';await w.eval('refresh()');await settle();
 assert(!panel.hidden&&byId('ma-close').hidden&&!byId('ma-person').hidden,'an analytics-only viewer did not land in analytics');
 for(const id of ['main','rail','side'])assert(byId(id).hidden,'analytics-only role sees '+id);
 assert.equal(requests.at(-1).person,null);assert(requests.every(request=>request.method==='GET'),'analytics wrote to the server');
 assert(!errors.length,errors.join('\n'));console.log('dash_my_analytics: ok');w.close();
})().catch(error=>{console.error(error);w.close();process.exitCode=1});
