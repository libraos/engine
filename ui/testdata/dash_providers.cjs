// Settings > Agents > Worker providers (libraos/engine#172; agentd-core providerbinding.go, docs/settings.md
// "Worker providers from Settings"): an owner signed in sees each worker tool's binding (provider_status)
// under the three choices (Always use this provider, Ask again if the endpoint changes, Revoke access), and
// binds, approves, cancels and revokes, each one POST /api/settings with exactly the documented body. A
// request whose endpoint differs from the one bound shows the re-confirm state; endpoints show as origins;
// the server's message is shown on a refusal; a pasted key is cleared after every try and is never in the
// page or browser storage, and a key typed where a key file's path belongs is cleared and never sent. The
// person who filed a request is not offered Approve. A developer, a viewer and the shared token see no
// control and send nothing. Runs in every mode:
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_providers.cjs dash.html
const fs=require('fs'),assert=require('assert');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const now=new Date().toISOString(),phone=process.env.DASH_UI_PHONE==='1';
const KEY='sk-provider-key-0123456789abcdef',KEY2='sk-second-provider-key-9876543210',evil='<img src=x onerror=alert(1)>',SCOPE='every project and repository on this root';
const html=fs.readFileSync(process.argv[2],'utf8');
function tools(){return [
 {tool:'claude',base_url:null,key_file:null,usable:false,effective:'direct',why:'claude’s own sign-in: no gateway is bound',applies_to:SCOPE,
  requests:[{approval:'apr-claude',tool:'claude',url:'https://claude-gw.example',key_file:null,requested_by:'person-alice',requester:'alice',requester_is_person:true,created:now,current_url:null,applies_to:SCOPE}]},
 {tool:'codex',base_url:'https://gw.example:8443/v1',key_file:'/home/x/.secrets/codex-key',usable:true,effective:'gateway',why:'workers send their model requests to https://gw.example:8443/v1',applies_to:SCOPE,
  requests:[{approval:'apr-codex',tool:'codex',url:'https://other.example/llm/v1',key_file:'/home/x/.secrets/other',requested_by:'claude-1234',requester:'bob',requester_is_person:true,created:now,current_url:'https://gw.example:8443/v1',applies_to:SCOPE}]},
 {tool:'opencode',base_url:'https://oc.example/v1',key_file:'/home/x/.secrets/oc',usable:false,key_problem:'mode 644, not 600',effective:'none for provider gateway',why:'the gateway is bound but its key cannot be used',applies_to:SCOPE,requests:[]},
 {tool:'pi',base_url:null,key_file:null,usable:false,effective:'direct',why:'pi’s own sign-in: no gateway is bound',applies_to:SCOPE,
  requests:[{approval:'apr-pi',tool:'pi',url:'https://pi-gw.example/v1',key_file:null,requested_by:'codex-77',requester:'carol',requester_is_person:false,created:now,current_url:null,applies_to:SCOPE}]}]}
function page(who){
 const state={who,tools:tools(),posts:[],gets:0};
 const dash={user:who.user,role:who.role,now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{}};
 const owner=who.role==='owner'&&!!who.user||!!who.token;// the shared token on a host that is not a team server reads Settings as an owner
 const status=()=>({tools:state.tools,fix:'Settings > Worker providers (an owner, signed in to the dash or the app)'});
 const settings=()=>({owner,config:{'dispatch.default_tool':'claude','sync.repos':[],'mcp.tools':'core','mcp.allowed_origins':[],'dash.terminal':false},
  models:{configured:[],used:[],prices:{}},members:[{name:'alice',role:'owner'}],invites:[],personal:null,email:{},telegram:{},telegram_personal:null,history:[],chat_roles:[],
  ...(owner?{worker_providers:status()}:{})});
 const tool=t=>state.tools.find(x=>x.tool===t);
 const bound=(t,url,file)=>{const x=tool(t);x.base_url=url;x.key_file=file;x.usable=true;x.effective='gateway';x.why='workers send their model requests to '+url;x.requests=[]};
 const answer=p=>{
  if(p.action==='provider_status')return [200,status()];
  if(p.action==='provider_bind'){if(p.url.includes('fail'))return [400,{error:'the gateway https://fail.example did not pass the compatibility test (refused: bad key '+evil+'); nothing was changed (provider_compat_failed)'}];
   const file=p.gateway_key?'/root/.secrets/worker-gateway-key-'+p.tool+'-k1':p.key_file||null,prev=tool(p.tool);const previous={base_url:prev.base_url,key_file:prev.key_file};bound(p.tool,p.url,file);
   return [200,{changed:true,tool:p.tool,base_url:p.url,key_file:file,key:p.gateway_key?'pasted':file?'file '+file:'none',previous,test:{status:'available',gateway:new URL(p.url).origin,message:null,models:3},applies_to:SCOPE,history:'h-1'}]}
  if(p.action==='provider_approve'){if(p.id==='apr-stale')return [403,{error:'the request is not what was shown (tool, URL or key file differ); nothing was changed: open it again and approve what it says now (provider_changed_since_shown)'}];
   const r=tool(p.tool).requests.find(x=>x.approval===p.id);if(!r)return [400,{error:'request '+p.id+' is rejected, so nothing was changed; a new request asks again (provider_not_pending)'}];
   const file=p.gateway_key?'/root/.secrets/worker-gateway-key-'+p.tool+'-k2':p.key_file||r.key_file;bound(p.tool,r.url,file);
   return [200,{changed:true,tool:p.tool,base_url:r.url,key_file:file,key:p.gateway_key?'pasted':'file '+file,previous:{},test:{status:'available',gateway:new URL(r.url).origin,message:null,models:1},applies_to:SCOPE,history:'h-2',approval:p.id,state:'approved'}]}
  if(p.action==='provider_cancel'){for(const t of state.tools)t.requests=t.requests.filter(r=>r.approval!==p.id);return [200,{approval:p.id,state:'rejected',tool:'codex'}]}
  if(p.action==='provider_revoke'){const x=tool(p.tool),previous={base_url:x.base_url};x.base_url=x.key_file=null;x.usable=false;x.effective='direct';return [200,{changed:true,tool:p.tool,base_url:null,key_file:null,previous,history:'h-3',effective:'direct: '+p.tool+'’s own sign-in'}]}
  return [400,{error:'unknown Settings action'}]};
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
 const dom=new JSDOM(html,{url:'http://127.0.0.1:21620/#chat',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  if(who.token)w.localStorage.setItem('dash-token','fixture');w.localStorage.setItem('dash-theme',process.env.DASH_UI_THEME||'light');
  if(!who.token)w.document.cookie='agentd_dash_signed_in=1';
  w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);let body={},code=200;
   if(u.pathname==='/api/auth')return {ok:true,status:204};
   if(u.pathname==='/api/dash')body=dash;
   else if(u.pathname==='/api/chat')body={chats:[],roles:[],gateway_ready:false,role_problems:[]};
   else if(u.pathname==='/api/settings'){
    if(opts.method==='POST'){const p=JSON.parse(opts.body);state.posts.push({body:p,headers:opts.headers||{}});[code,body]=answer(p)}
    else if(u.searchParams.get('agents'))body={agents:[]};else{state.gets++;body=settings()}}
   else if(u.pathname.startsWith('/api/'))body={};
   return {ok:code<400,status:code,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
 return {dom,state,errors};
}
const tick=()=>new Promise(r=>setTimeout(r,25)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
// keyNowhere: neither key is in the page's markup, its form values or this browser's storage.
function keyNowhere(w,where){const doc=w.document,outer=doc.documentElement.outerHTML;
 for(const k of [KEY,KEY2]){assert(!outer.includes(k),'the key is in the page '+where);
  for(const n of doc.querySelectorAll('input,textarea'))assert(!String(n.value).includes(k),'the key stayed in a field '+where);
  for(const s of [w.localStorage,w.sessionStorage])for(let i=0;i<s.length;i++)assert(!String(s.getItem(s.key(i))).includes(k),'the key is in browser storage '+where)}}
(async()=>{
 // An owner signed in by name.
 {const {dom,state,errors}=page({user:'alice',role:'owner'}),w=dom.window,doc=w.document;await settle();
  w.eval("COOKIE=true;USER='alice';ROLE='owner';TOKEN=''");w.location.hash='#settings/agents';await settle();
  const box=()=>doc.getElementById('set-providers'),card=t=>box().querySelector('[data-provider="'+t+'"]');
  const sent=()=>state.posts.map(p=>p.body).filter(b=>b.action!=='provider_status'),statusReads=()=>state.posts.filter(p=>p.body.action==='provider_status').length;
  assert(!doc.getElementById('set-agents').hidden,'Settings > Agents is not shown');
  assert(box().textContent.includes('Worker providers'),'no Worker providers section');
  assert.deepEqual([...box().querySelectorAll('[data-provider]')].map(n=>n.dataset.provider),['claude','codex','opencode','pi']);
  assert(box().querySelector('[data-provider-scope]').textContent.includes('applies to '+SCOPE),'the scope is not said');
  // The three choices, named as the issue names them, in every card.
  for(const t of ['claude','codex','opencode','pi'])assert.deepEqual([...card(t).querySelectorAll('[data-provider-choice] > b')].map(b=>b.textContent),['Always use this provider','Ask again if the endpoint changes','Revoke access'],t);
  // Each tool's status from provider_status, endpoints as origins only.
  const st=t=>card(t).querySelector('[data-provider-status]');
  assert.equal(st('claude').textContent,'Own sign-in · no gateway is bound');
  assert.equal(st('codex').textContent,'Gateway · https://gw.example:8443');
  assert(st('opencode').textContent.startsWith('Gateway https://oc.example · its key cannot be used (mode 644, not 600)'),st('opencode').textContent);assert(st('opencode').classList.contains('set-failure'),'an unusable key does not read as a failure');
  assert(card('codex').textContent.includes('/home/x/.secrets/codex-key'),'the key file path is not shown');
  for(const path of ['gw.example:8443/v1','other.example/llm','oc.example/v1','pi-gw.example/v1'])assert(!box().textContent.includes(path),'an endpoint shown with its path: '+path);
  // Revoke only where something is bound; nothing is sent by rendering.
  assert(!card('claude').querySelector('[data-provider-revoke]')&&!card('pi').querySelector('[data-provider-revoke]'),'Revoke offered with nothing bound');
  assert(card('codex').querySelector('[data-provider-revoke]')&&card('opencode').querySelector('[data-provider-revoke]'),'no Revoke on a bound tool');
  assert.deepEqual(sent(),[],'rendering sent an action');
  // Ask again if the endpoint changes: codex's request moves the endpoint, so it reads as a re-confirm.
  const req=id=>box().querySelector('[data-provider-request="'+id+'"]');
  assert.equal(req('apr-codex').dataset.change,'endpoint');const rc=req('apr-codex').querySelector('[data-provider-reconfirm]');
  assert(rc,'no re-confirm state on an endpoint change');assert(rc.textContent.includes('from https://gw.example:8443 to https://other.example'),rc.textContent);
  assert(req('apr-codex').textContent.includes('Approve again: the endpoint changes'),'no Approve again title');
  assert.equal(req('apr-pi').dataset.change,'new');assert(!req('apr-pi').querySelector('[data-provider-reconfirm]'),'a new binding reads as an endpoint change');
  assert(req('apr-pi').textContent.includes('carol’s agent session'),'an agent session’s request does not say so');
  assert(card('opencode').querySelector('[data-provider-noreq]'),'no "No request is waiting"');
  // The person who filed a request is not offered Approve; Cancel stays.
  assert(!req('apr-claude').querySelector('[data-provider-approve]'),'alice may approve her own request');
  assert(req('apr-claude').querySelector('[data-provider-own]'),'no note on an own request');assert(req('apr-claude').querySelector('[data-provider-cancel]'),'no Cancel on an own request');
  const dlg=()=>doc.querySelector('dialog.sheet'),field=label=>[...dlg().querySelectorAll('label')].find(l=>l.textContent.startsWith(label)).control,submit=()=>dlg().querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  // Bind with a pasted key: the documented body, then provider_status; the key field is cleared.
  card('claude').querySelector('[data-provider-bind]').click();await settle();
  assert(dlg()&&dlg().open,'no Bind dialog');assert.equal(dlg().querySelector('h2').textContent,'Bind a gateway for Claude Code');
  assert.equal(field('Key').type,'password','the key is not a password field');assert.equal(field('Key').getAttribute('autocomplete'),'off');
  // An address with a user is stopped here, and nothing is sent.
  field('Gateway base URL').value='https://user:pw@claude-gw.example';field('Key').value=KEY;submit();await settle();
  assert(dlg().querySelector('.field-error:not([hidden])'),'a url with a user was taken');assert.deepEqual(sent(),[]);
  // A key typed where the key file's path belongs is cleared and never sent.
  field('Gateway base URL').value='https://claude-gw.example';field('Key').value='';field('Or a key file').value=KEY;submit();await settle();
  assert.deepEqual(sent(),[],'a key typed as a key file was sent');assert.equal(field('Or a key file').value,'','the key typed as a key file stayed');
  const fe=doc.getElementById(field('Or a key file').id+'-error');assert(!fe.hidden&&fe.textContent.includes('not sent'),'no field error for a key typed as a key file');
  // Both a key and a key file: refused here.
  field('Key').value=KEY;field('Or a key file').value='~/.secrets/k';submit();await settle();assert.deepEqual(sent(),[],'both a key and a key file were sent');
  field('Or a key file').value='';let reads=statusReads();submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_bind',tool:'claude',url:'https://claude-gw.example',gateway_key:KEY});
  assert(statusReads()>reads,'provider_status was not read after Bind');assert(!dlg(),'the Bind dialog stayed open');
  assert.equal(st('claude').textContent,'Gateway · https://claude-gw.example');
  assert(doc.getElementById('toast').textContent.includes('Claude Code workers now use https://claude-gw.example (test passed, 3 models)'),doc.getElementById('toast').textContent);
  keyNowhere(w,'after Bind');
  // Bind (Change) with a key file: the key file path, no gateway_key.
  card('codex').querySelector('[data-provider-bind]').click();await settle();assert.equal(dlg().querySelector('h2').textContent,'Change the gateway for Codex');
  field('Gateway base URL').value='https://gw2.example/v1';field('Or a key file').value='~/.secrets/codex-key';submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_bind',tool:'codex',url:'https://gw2.example/v1',key_file:'~/.secrets/codex-key'});
  // A refused Bind keeps the dialog with the server's message as text, and the key is cleared.
  card('pi').querySelector('[data-provider-bind]').click();await settle();
  field('Gateway base URL').value='https://fail.example/v1';field('Key').value=KEY2;submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_bind',tool:'pi',url:'https://fail.example/v1',gateway_key:KEY2});
  assert(dlg().open,'a refused Bind closed the dialog');const err=dlg().querySelector('.sheet-error');
  assert(err.textContent.includes('did not pass the compatibility test')&&err.textContent.includes('(provider_compat_failed)'),'the server’s message is not shown: '+err.textContent);
  assert(!dlg().querySelector('img'),'a server message became markup');assert.equal(field('Key').value,'','the key stayed after a refusal');
  keyNowhere(w,'after a refused Bind');
  dlg().querySelector('.sheet-foot button').click();await settle();assert(!dlg(),'Cancel did not close the dialog');
  // Approve the pi request with a pasted key: the request as shown, shown_key_file empty for none.
  state.tools.find(t=>t.tool==='codex').requests=tools()[1].requests;state.tools.find(t=>t.tool==='codex').base_url='https://gw.example:8443/v1';
  await w.eval('provLoad()');await settle();
  req('apr-pi').querySelector('[data-provider-approve]').click();await settle();
  assert(dlg().querySelector('h2').textContent==='Approve Pi at https://pi-gw.example','approve title: '+dlg().querySelector('h2').textContent);
  field('Key').value=KEY;submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_approve',id:'apr-pi',tool:'pi',url:'https://pi-gw.example/v1',shown_key_file:'',gateway_key:KEY});
  assert(!dlg(),'the Approve dialog stayed open');assert.equal(st('pi').textContent,'Gateway · https://pi-gw.example');keyNowhere(w,'after Approve');
  // Approve codex's endpoint change: the sheet says it again; the request's own key file is used.
  req('apr-codex').querySelector('[data-provider-approve]').click();await settle();
  assert(dlg().querySelector('[data-provider-reconfirm]').textContent.includes('from https://gw.example:8443 to https://other.example'),'the Approve sheet has no re-confirm line');
  assert(!dlg().textContent.includes('other.example/llm'),'the Approve sheet shows the endpoint’s path');
  submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_approve',id:'apr-codex',tool:'codex',url:'https://other.example/llm/v1',shown_key_file:'/home/x/.secrets/other'});
  // A request changed since it was shown: the server's refusal is shown and the list read again.
  state.tools.find(t=>t.tool==='opencode').requests=[{approval:'apr-stale',tool:'opencode',url:'https://oc2.example/v1',key_file:'/k/oc2',requester:'bob',requester_is_person:true,created:now,current_url:'https://oc.example/v1',applies_to:SCOPE}];
  await w.eval('provLoad()');await settle();
  req('apr-stale').querySelector('[data-provider-approve]').click();await settle();reads=statusReads();submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_approve',id:'apr-stale',tool:'opencode',url:'https://oc2.example/v1',shown_key_file:'/k/oc2'});
  assert(dlg().querySelector('.sheet-error').textContent.includes('(provider_changed_since_shown)'),'the changed-since-shown refusal is not shown');assert(statusReads()>reads,'the list was not read again after a stale approve');
  dlg().querySelector('.sheet-foot button').click();await settle();
  // Cancel a request: its id only.
  req('apr-stale').querySelector('[data-provider-cancel]').click();await settle();
  assert.equal(dlg().querySelector('.sheet-foot button').textContent,'Keep it');submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_cancel',id:'apr-stale'});assert(!req('apr-stale'),'a cancelled request is still listed');
  // Revoke: the tool only; the card then reads own sign-in and offers no Revoke.
  card('opencode').querySelector('[data-provider-revoke]').click();await settle();
  assert(dlg().querySelector('h2').textContent==='Revoke access for opencode');submit();await settle();
  assert.deepEqual(sent().at(-1),{action:'provider_revoke',tool:'opencode'});
  assert.equal(st('opencode').textContent,'Own sign-in · no gateway is bound');assert(!card('opencode').querySelector('[data-provider-revoke]'),'Revoke still offered after revoking');
  // Every action was sent once, in order, with the person's cookie (no shared token, no agent header).
  assert.deepEqual(sent().map(b=>b.action),['provider_bind','provider_bind','provider_bind','provider_approve','provider_approve','provider_approve','provider_cancel','provider_revoke']);
  for(const p of state.posts){assert(!p.headers['X-Dash-Token']&&!p.headers['Mcp-Session-Id']&&!p.headers['X-Agentd-Session'],'a provider action carried a token or an agent header')}
  keyNowhere(w,'at the end');
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 // A developer, a viewer and the shared token: no control, nothing sent.
 for(const who of [{user:'dev',role:'dev'},{user:'viewer',role:'viewer'},{token:true,user:'',role:''}]){
  const {dom,state,errors}=page(who),w=dom.window,doc=w.document;await settle();
  w.eval(who.token?"COOKIE=false;USER='';ROLE='';TOKEN='fixture'":`COOKIE=true;USER='${who.user}';ROLE='${who.role}';TOKEN=''`);w.location.hash='#settings/agents';await settle();
  const box=doc.getElementById('set-providers'),name=who.user||'the shared token';
  assert(box.textContent.includes('Worker providers'),name+': no Worker providers section');
  assert(!box.querySelector('button'),name+' sees a provider control');
  assert(box.querySelector(who.token?'[data-provider-signin]':'[data-owner-note]'),name+': no note on who binds');
  assert(!box.querySelector('[data-provider]'),name+' sees the bindings');
  assert(!box.textContent.includes('gw.example'),name+' sees an endpoint');
  for(const f of ["provBind({tool:'codex'})","provApprove({tool:'codex'},{approval:'apr-codex',tool:'codex',url:'https://x.example'})","provCancel({tool:'codex'},{approval:'apr-codex',tool:'codex'})","provRevoke({tool:'codex'})"]){w.eval(f);await settle();assert(!doc.querySelector('dialog.sheet'),name+' opened '+f)}
  assert(!state.posts.some(p=>String(p.body.action).startsWith('provider_')),name+' sent a provider action');
  assert(!errors.length,errors.join('\n'));dom.window.close()}
 console.log('dash_providers: ok',phone?'phone':'desktop',process.env.DASH_UI_THEME||'light');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
