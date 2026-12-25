// SSH environments (region:sshenvs; the server's docs/cli.md, "SSH environments from the dash"): a signed-in
// person lists, adds and removes their own hosts in Settings > Workers and in the personal app's Settings.
//   Add      two sheets. The form sends ssh_env_check; the next sheet shows that answer's host, key type and whole
//            fingerprint, and only its button sends ssh_env_add, with exactly the fingerprint shown and the token of
//            the same answer. Going back to the form, or a refused add, needs a new check.
//   Refused  the server's own message for each code, at the check and at the add; a wait for rate_limited.
//   Remove   asks first; the server's note is shown.
//   Token    in memory only: never in the markup, a field, storage, an address or a log.
//   Text     every value from the server or the form is text, never markup.
// Runs in every mode, each in the team layout and the app layout:
// DASH_UI_DOM_MODULE=/path/to/jsdom DASH_UI_PHONE=0|1 DASH_UI_THEME=light|dark node testdata/dash_sshenvs.cjs dash.html
const fs=require('fs'),assert=require('assert').strict,{inspect}=require('util');
const {JSDOM,VirtualConsole}=require(process.env.DASH_UI_DOM_MODULE||'jsdom');
const phone=process.env.DASH_UI_PHONE==='1',theme=process.env.DASH_UI_THEME||'light',now=new Date().toISOString(),evil='<img src=x onerror=alert(1)>';
const html=fs.readFileSync(process.argv[2]||__dirname+'/../dash.html','utf8');
const fp=c=>'SHA256:'+c.repeat(43),OLD=fp('o'),TOKEN='sshenv-token-';
const env=(name,o)=>({name,user:'ann',host:'build.example.org',port:22,workdir:'/home/ann/work',fingerprint:OLD,added:now,last_connect:now,allowed:true,...o});
// The codes of the doc's table each call can answer with.
const CHECK_CODES=[['bad_request',400],['key_file_unusable',400],['host_unreachable',400],['busy',400],['failed',400],['host_not_allowed',403],['address_not_allowed',403],['name_taken',403],['not_yours',403],['sign_in',403],['not_owner',403],['not_host_person',403],['person_only',403]];
const ADD_CODES=[['fingerprint_mismatch',403],['token_invalid',403],['host_key_changed',403],['entry_changed',403],['login_failed',400],['workdir_needed',400],['host_unreachable',400],['busy',400],['failed',400]];
const tick=()=>new Promise(r=>setTimeout(r,20)),settle=async()=>{for(let i=0;i<6;i++)await tick()};
async function boot(app,o={}){
 const st={list:o.list||[env('box'),env('far',{host:'far'+evil,port:2222,allowed:false,refused:'far is not allowed '+evil,last_connect:''})],listAnswer:o.listAnswer||null,listHold:o.listHold||null,posts:[],urls:[],logs:[],n:0,check:null,add:null,remove:null,hold:null};
 const snap={user:'alice',role:o.role||'owner',now,handoff_list:[],done:[],sessions:[],left:[],unlinked:[],inbox:[],waiting:[],claims:[],messages:[],counts:{},handoffs:{},host_states:{},checkouts:[],...(app?{mode:'app',watchdog:{running:true}}:{})};
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Could not parse CSS|Not implemented:.*(scroll|navigation)/.test(e.message))errors.push(e.message)});
 for(const k of ['log','info','warn','error','debug'])vc.on(k,(...a)=>st.logs.push(a.join(' ')));
 const refuse=([code,status],more)=>[status,{ok:false,error:'refused as '+code+' '+evil,code,...more}];
 const answer=b=>{
  if(b.action==='ssh_env_check'){if(st.check)return st.check(b);st.n++;const had=st.list.find(x=>x.name===b.name);const f=fp(String.fromCharCode(64+st.n));
   return [200,{ok:true,token:TOKEN+st.n,expires_at:new Date(Date.now()+6e5).toISOString(),name:b.name,user:'ann',host:'resolved.example.org',port:b.port||22,workdir:b.workdir||'',key_type:'ssh-ed25519',fingerprint:f,replaces:!!had,key_changed:!!had,...(had?{old_fingerprint:had.fingerprint}:{})}]}
  if(b.action==='ssh_env_add'){if(st.add)return st.add(b);st.list=[...st.list.filter(x=>x.name!==b.name),env(b.name,{fingerprint:b.fingerprint})];return [200,{ok:true,environment:env(b.name),replaced_key:false}]}
  if(b.action==='ssh_env_remove'){if(st.remove)return st.remove(b);st.list=st.list.filter(x=>x.name!==b.name);return [200,{ok:true,removed:b.name,note:'files stay on the host '+evil}]}
  return [200,{ok:true}]};
 const dom=new JSDOM(html,{url:'http://127.0.0.1:21620/'+(app?'':'#overview'),runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.localStorage.setItem('dash-theme',theme);if(app)w.localStorage.setItem('dash-token','fixture');else w.document.cookie='agentd_dash_signed_in=1';
  w.matchMedia=q=>({matches:phone&&q.includes('max-width'),addEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.CSS={escape:x=>x};w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.fetch=async(url,opts={})=>{const u=new URL(url,w.location.href);let body={},code=200;st.urls.push(u.href);
   if(u.pathname==='/api/auth')return {ok:true,status:204};
   if(u.pathname==='/api/dash')body=snap;
   else if(u.pathname==='/api/onboarding')body={user:'alice',state:{flowVersion:4,closedAt:1,outcome:'completed',lastCompletedStep:5,checklist:{},surface:'terminal',defaultAgent:'codex',theme:'system',sound:'system',guideHidden:true,toursSeen:['tasks'],toastShown:true},facts:{os:'linux',repositories:[],clients:[],gh:'connected',commands:{}}};
   else if(u.pathname==='/api/settings')body=u.searchParams.has('agents')?{agents:[]}:{owner:snap.role==='owner',config:{},models:{},members:[],invites:[],email:{},telegram:{},history:[],chat_roles:[]};
   else if(u.pathname==='/api/chat')body={chats:[],roles:[],gateway_ready:false,role_problems:[]};
   else if(u.pathname==='/api/sshenvs'){if(st.listHold)await st.listHold;if(st.listAnswer==='offline')throw new TypeError('Failed to fetch');[code,body]=st.listAnswer||[200,{ok:true,environments:st.list,model_access:{}}]}
   else if(u.pathname==='/api/action'){const b=JSON.parse(opts.body);if(/^ssh_env_/.test(b.action))st.posts.push(b);if(st.hold)await st.hold;[code,body]=answer(b)}
   return {ok:code<400,status:code,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body)}}}});
 const w=dom.window,doc=w.document;await settle();
 if(app){assert(doc.body.classList.contains('app-mode'),'app mode is off');if(phone){doc.querySelector('[data-app-action="toggle-left"]').click();await settle()}doc.querySelector('[data-app-action="settings"]').click()}
 else{w.eval("COOKIE=true;USER='alice';ROLE='"+snap.role+"'");w.location.hash='#settings/workers'}await settle();
 const t={w,doc,st,errors,refuse,box:()=>doc.querySelector(app?'#app-page [data-app-sshenvs]':'#set-sshenvs'),dlg:()=>doc.querySelector('dialog.sheet'),
  q:s=>(t.dlg()||t.box()).querySelector(s),sent:a=>st.posts.filter(p=>p.action===a),
  field:l=>{const x=[...t.dlg().querySelectorAll('label')].find(n=>n.textContent.startsWith(l));assert(x,'no field '+l);return x.control},
  fill:v=>{for(const [k,x] of Object.entries(v))t.field(k).value=x},
  submit:async()=>{t.dlg().querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await settle()},
  cancel:async()=>{t.dlg().querySelector('.sheet-foot button').click();await settle()},
  open:async()=>{t.box().querySelector('[data-sshenv-add]').click();await settle();assert(t.dlg(),'Add opened no form')},
  lists:()=>st.urls.filter(u=>u.endsWith('/api/sshenvs')).length,
  shown:()=>t.dlg().querySelector('[data-sshenv-fingerprint]').textContent,
  // clean: nothing became markup, and no token or fingerprint-bearing state is anywhere it could be read back.
  clean:where=>{assert(!doc.querySelector('img[src="x"]'),'a value became markup '+where);assert(!doc.documentElement.outerHTML.includes(TOKEN),'the token is in the page '+where);
   assert(!inspect(w.eval('({...SSHENV,box:null})'),{depth:9,maxStringLength:null,maxArrayLength:null}).includes(TOKEN),'the token is kept on the page’s list state '+where);
   for(const n of doc.querySelectorAll('input,textarea'))assert(!n.value.includes(TOKEN),'the token is in a field '+where);
   for(const s of [w.localStorage,w.sessionStorage])for(let i=0;i<s.length;i++){const v=s.key(i)+s.getItem(s.key(i));assert(!v.includes(TOKEN)&&!v.includes('SHA256:'),'a check is in storage '+where)}
   assert(![w.location.href,JSON.stringify(w.history.state),doc.cookie,...st.urls,...st.logs].some(x=>String(x).includes(TOKEN)||String(x).includes('SHA256:')),'a check is in an address, a cookie or a log '+where)}};
 return t}
async function run(app){const where=app?'app':'team';
 let t=await boot(app),{doc,st}=t;assert(t.box(),where+': no SSH environments');
 // The list: every entry's host, whole fingerprint and refusal, as text.
 assert.deepStrictEqual([...t.box().querySelectorAll('[data-sshenv]')].map(n=>n.dataset.sshenv),['box','far']);
 assert(t.box().textContent.includes('ann@build.example.org')&&t.box().textContent.includes('ann@far'+evil+':2222'),'hosts: '+t.box().textContent);
 assert.equal(t.box().querySelector('[data-sshenv-key]').textContent,OLD);assert.equal(t.box().querySelector('[data-sshenv-refused]').textContent,'far is not allowed '+evil);
 assert.equal(st.posts.length,0,'opening Settings sent an action');t.clean('in the list');
 if(app)assert(t.box().closest('[data-app-section="sshenvs"]').querySelector('h2').textContent==='SSH environments');else assert(!doc.getElementById('set-workers').hidden,'not in Settings > Workers');
 // The app's Terminal commands preference reaches this section too.
 if(app){const pref=async()=>{doc.querySelector('#app-page [data-app-pref="cli"]').click();await settle()},same=()=>t.box().querySelector('[data-cli-same]');assert.equal(same().tagName,'DETAILS');await pref();assert.equal(same().dataset.cliSame,'inline','the command is not shown inline');await pref();assert.equal(same().tagName,'DETAILS')}
 // The form is checked here first; a pasted key is cleared and never sent.
 await t.open();await t.submit();assert.equal(st.posts.length,0,'an empty form was sent');
 for(const [k,v] of [['Name','Bad Name'],['Port','70000'],['Port','22x'],['Key file','id_ed25519'],['Key file','-----BEGIN OPENSSH '+'PRIVATE KEY-----']]){t.fill({Name:'new',Host:'ann@h',Port:'','Key file':''});t.fill({[k]:v});await t.submit();
  assert.equal(st.posts.length,0,k+' '+v+' was sent');assert(!doc.getElementById(t.field(k).id+'-error').hidden,'no message for '+k+' '+v)}
 assert.equal(t.field('Key file').value,'','a pasted key stayed in its field');
 // Each code a check answers: the server's message in the form, which stays as filled; nothing to trust.
 t.fill({Name:'new',Host:'ann@h'+evil,Port:'2200','Key file':'~/.ssh/k','Work directory':'/w'});
 for(const c of CHECK_CODES){st.check=()=>t.refuse(c);await t.submit();const e=t.q('.sheet-error');assert(!e.hidden&&e.textContent==='refused as '+c[0]+' '+evil,where+' '+c[0]+': '+e.textContent);
  assert(!t.q('[data-sshenv-fingerprint]')&&t.q('[data-sshenv-busy]').hidden,'a refused check went on');assert.equal(t.field('Host').value,'ann@h'+evil,'the form was lost');assert(!t.field('Host').disabled)}
 st.check=()=>t.refuse(['rate_limited',429],{retry_after:42});await t.submit();assert(/Try again in 42 seconds\./.test(t.q('.sheet-error').textContent),'no wait shown');
 st.check=()=>t.refuse(['key_file_unusable',400]);await t.submit();assert.equal(doc.activeElement,t.field('Key file'),'the field a refusal is about has no focus');
 st.check=()=>[200,{ok:true,token:TOKEN+'x',fingerprint:'MD5:aa'}];await t.submit();assert(/no host key fingerprint/.test(t.q('.sheet-error').textContent)&&!t.q('[data-sshenv-fingerprint]'),'an answer with no SHA256 fingerprint was offered');
 // A check that is accepted: busy while it runs, then the question. Exactly the documented fields go.
 st.check=null;let release;st.hold=new Promise(r=>release=r);const k0=st.posts.length;await t.submit();
 assert(!t.q('[data-sshenv-busy]').hidden&&/30 seconds/.test(t.q('[data-sshenv-busy]').textContent)&&t.q('button[type=submit]').disabled&&t.field('Host').disabled,'no busy state for the check');
 await t.submit();assert.equal(st.posts.length,k0+1,'a second click checked twice');st.hold=null;release();await settle();
 assert.deepStrictEqual(st.posts.at(-1),{action:'ssh_env_check',name:'new',host:'ann@h'+evil,port:2200,key_file:'~/.ssh/k',workdir:'/w'});
 assert.equal(t.shown(),fp('A'),'not the whole fingerprint');assert.equal(t.q('[data-sshenv-fingerprint]').tagName,'CODE','not monospace');
 assert.equal(t.q('[data-sshenv-host]').textContent,'ann@resolved.example.org');assert.equal(t.q('[data-sshenv-port]').textContent,'2200');assert.equal(t.q('[data-sshenv-keytype]').textContent,'ssh-ed25519');
 assert.equal(t.q('[data-sshenv-question]').textContent,'Do you trust this host?');assert(!t.q('input'),'a fingerprint can be typed');
 assert.equal(doc.activeElement.textContent,'Cancel','the question opens on its yes');t.clean('at the question');
 assert.equal(t.sent('ssh_env_add').length,0,'added before the click');
 // No sends nothing, and forgets the check.
 await t.cancel();assert(!t.dlg());assert.equal(t.sent('ssh_env_add').length,0,'Cancel added it');
 // A changed form needs a new check, and what is sent is the new check's answer, not the earlier one's.
 await t.open();assert.equal(t.field('Host').value,'','a cancelled form came back');t.fill({Name:'new',Host:'ann@one'});await t.submit();assert.equal(t.shown(),fp('B'));
 t.q('[data-sshenv-change]').click();await settle();assert(!t.q('[data-sshenv-fingerprint]'),'the old fingerprint stays by the form');assert.equal(t.field('Host').value,'ann@one');
 t.fill({Host:'ann@two'});const c1=t.sent('ssh_env_check').length;await t.submit();assert.equal(t.sent('ssh_env_check').length,c1+1,'a changed form was not checked again');
 assert.deepStrictEqual(st.posts.at(-1),{action:'ssh_env_check',name:'new',host:'ann@two'},'empty optional fields were sent');assert.equal(t.shown(),fp('C'));
 // Neither the address nor the page's markup can change what is sent.
 t.w.history.replaceState(null,'',t.w.location.pathname+'?fingerprint=SHA256-url'+t.w.location.hash);
 st.hold=new Promise(r=>release=r);await t.submit();assert(!t.q('[data-sshenv-busy]').hidden&&/3 minutes/.test(t.q('[data-sshenv-busy]').textContent)&&t.q('button[type=submit]').disabled&&t.q('[data-sshenv-change]').disabled,'no busy state for the add');
 await t.submit();st.hold=null;release();await settle();
 assert.deepStrictEqual(t.sent('ssh_env_add'),[{action:'ssh_env_add',name:'new',token:TOKEN+3,fingerprint:fp('C')}]);
 assert(!t.dlg(),'the sheet stayed after the add');assert(t.box().querySelector('[data-sshenv="new"]'),'the list was not read again');assert(/new added/.test(doc.getElementById('toast').textContent));t.clean('after the add');
 // Each code an add answers (a fingerprint mismatch and an expired token among them): back at the form with the
 // server's message, and only a new check, with a new token and fingerprint, leads to another add.
 await t.open();t.fill({Name:'again',Host:'ann@h'});await t.submit();
 for(const c of ADD_CODES){st.add=()=>t.refuse(c);const adds=t.sent('ssh_env_add').length,seen=t.shown();await t.submit();
  assert.equal(t.sent('ssh_env_add').length,adds+1);assert.equal(t.sent('ssh_env_add').at(-1).fingerprint,seen);
  const r=t.q('[data-sshenv-refusal]');assert(r&&r.dataset.sshenvRefusal===c[0]&&r.textContent==='refused as '+c[0]+' '+evil,where+' '+c[0]+': '+t.dlg().textContent);
  assert(!t.q('[data-sshenv-fingerprint]'),c[0]+' can be tried again without a check');assert.equal(t.field('Name').value,'again');t.clean('after '+c[0]);
  await t.submit();assert.notEqual(t.shown(),seen);assert.equal(t.shown(),fp(String.fromCharCode(64+st.n)))}
 st.add=null;await t.submit();assert.deepStrictEqual(t.sent('ssh_env_add').at(-1),{action:'ssh_env_add',name:'again',token:TOKEN+st.n,fingerprint:fp(String.fromCharCode(64+st.n))});
 const tokens=t.sent('ssh_env_add').map(p=>p.token);assert.equal(new Set(tokens).size,tokens.length,'a token was sent twice');
 // A host whose key changed: both fingerprints, said plainly, on a danger button.
 await t.open();t.fill({Name:'box',Host:'ann@h'});await t.submit();assert.equal(t.q('[data-sshenv-old]').textContent,OLD);assert(/key changed/.test(t.q('[data-sshenv-changed]').textContent));
 assert.notEqual(t.shown(),OLD);assert(t.q('button[type=submit]').classList.contains('danger'));assert(!t.q('[data-sshenv-replaces]'));
 // Trusted, it sends the new fingerprint, the one shown as such, never the old one.
 {const seen=t.shown();await t.submit();assert(!t.dlg());assert.deepStrictEqual(st.posts.at(-1),{action:'ssh_env_add',name:'box',token:TOKEN+st.n,fingerprint:seen});assert.equal(t.box().querySelectorAll('[data-sshenv="box"]').length,1)}
 // Every value of a check's answer is text, in both wordings of the question; a replaced environment is said.
 {const odd={user:'u'+evil,host:'h'+evil,port:'p'+evil,workdir:'w'+evil,key_type:'k'+evil},reply=more=>[200,{ok:true,token:TOKEN+'odd',expires_at:now,name:'box',fingerprint:fp('Q'),replaces:true,...odd,...more}];
  st.check=()=>reply({key_changed:true,old_fingerprint:'o'+evil});await t.open();t.fill({Name:'box',Host:'ann@h'});await t.submit();
  assert.equal(t.q('[data-sshenv-old]').textContent,'o'+evil);assert.equal(t.q('[data-sshenv-host]').textContent,odd.user+'@'+odd.host);assert.equal(t.q('[data-sshenv-port]').textContent,odd.port);assert.equal(t.q('[data-sshenv-keytype]').textContent,odd.key_type);
  assert([...t.dlg().querySelectorAll('dd')].some(n=>n.textContent===odd.workdir),'no work directory');assert(!t.dlg().querySelector('img'),'a value of the answer became markup');t.clean('at a question full of markup');await t.cancel();
  st.check=()=>reply({key_changed:false,old_fingerprint:fp('Q')});await t.open();t.fill({Name:'box',Host:'ann@h'});await t.submit();
  assert(/^This replaces your environment box\./.test(t.q('[data-sshenv-replaces]')?.textContent),'a replaced environment is not said');assert(!t.q('[data-sshenv-changed]'));t.clean('at a replacement');await t.cancel();st.check=null}
 // A sign-in that changed while the check ran: its answer is not offered.
 {const u=t.w.eval('USER');await t.open();t.fill({Name:'box',Host:'ann@h'});st.hold=new Promise(r=>release=r);await t.submit();t.w.eval("USER='bob'");st.hold=null;release();await settle();
  assert(!t.q('[data-sshenv-fingerprint]')&&/sign-in changed during the check/.test(t.q('.sheet-error').textContent),'another sign-in’s check was offered');t.w.eval("USER='"+u+"'");await t.cancel()}
 await t.open();t.fill({Name:'box',Host:'ann@h'});await t.submit();
 // A sign-in that changed since the check sends nothing.
 {const adds=t.sent('ssh_env_add').length,u=t.w.eval('USER');t.w.eval("USER='bob'");await t.submit();assert.equal(t.sent('ssh_env_add').length,adds,'added for another sign-in');assert(/sign-in changed/.test(t.q('[data-sshenv-refusal]').textContent));t.w.eval("USER='"+u+"'");await t.cancel()}
 // Remove asks first; Cancel keeps it; a refusal shows; then it is gone, with the server's note.
 const rm=async()=>{t.box().querySelector('[data-sshenv-remove="box"]').click();await settle()};
 await rm();assert.equal(t.sent('ssh_env_remove').length,0,'removed without asking');assert(/Remove box\?/.test(t.q('h2').textContent)&&/ann@build\.example\.org/.test(t.dlg().textContent));await t.cancel();assert.equal(t.sent('ssh_env_remove').length,0);
 await rm();st.remove=()=>t.refuse(['not_found',400]);await t.submit();assert.equal(t.q('.sheet-error').textContent,'refused as not_found '+evil);st.remove=null;await t.submit();
 assert.deepStrictEqual(st.posts.at(-1),{action:'ssh_env_remove',name:'box'});assert(!t.dlg()&&!t.box().querySelector('[data-sshenv="box"]'),'box is still listed');assert.equal(t.box().querySelector('[data-sshenv-note]').textContent,'box: files stay on the host '+evil);t.clean('after Remove');
 assert(!t.errors.length,t.errors.join('\n'));t.w.close();
 // Nothing yet; a refused list; a server without the calls; a failed read; no connection. Add is there unless the server refuses the person or has no such calls.
 for(const [o,sel,add] of [[{list:[]},'[data-sshenv-none]',true],[{listAnswer:[403,{ok:false,code:'not_host_person',error:'another person’s account '+evil}]},'[data-sshenv-denied]',false],[{listAnswer:[404,{}]},'[data-sshenv-missing]',false],[{listAnswer:[500,{ok:false,error:'could not be read '+evil}]},'[data-sshenv-error]',true],[{listAnswer:'offline'},'[data-sshenv-error]',true]]){
  t=await boot(app,o);const n=t.box().querySelector(sel);assert(n,where+' no '+sel+': '+t.box().textContent);if(o.listAnswer&&o.listAnswer[1].error)assert.equal(n.textContent,o.listAnswer[1].error);
  assert.equal(!!t.box().querySelector('[data-sshenv-add]'),add,sel);t.clean(sel);assert(!t.errors.length,t.errors.join('\n'));
  if(o.listAnswer&&add){await t.open();t.fill({Name:'new',Host:'ann@h'});t.st.listAnswer=null;await t.submit();await t.submit();assert(!t.dlg()&&t.box().querySelector('[data-sshenv="new"]'),where+': no add after a failed list')}t.w.close()}
 // A slow list: Add is there and opens, a redraw does not ask again, and the list that arrives keeps the focus.
 {let arrive;t=await boot(app,{listHold:new Promise(r=>arrive=r)});const add=()=>t.box().querySelector('[data-sshenv-add]');assert(/Reading SSH environments/.test(t.box().textContent));assert(add(),where+': no Add while the list is read');
  await t.open();await t.cancel();const n=t.lists();if(app){t.w.eval('appSettingsPage()');await settle();assert.equal(t.lists(),n,'a redraw asked again')}
  add().focus();t.st.listHold=null;arrive();await settle();assert(t.box().querySelector('[data-sshenv="box"]'),where+': the slow list was dropped');assert.equal(t.doc.activeElement,add(),'the list took the focus from Add');assert(!t.errors.length,t.errors.join('\n'));t.w.close()}
 // A role that changed and changed back on another page: Settings reads the list again.
 {t=await boot(app);const {w}=t,n=t.lists();if(app)w.eval("appPage('home')");else w.location.hash='#overview';await settle();for(const r of ['viewer','owner']){w.eval("ROLE='"+r+"';settingsAccess()");await settle()}
  if(app)w.eval("appPage('settings')");else w.location.hash='#settings/workers';await settle();assert(t.lists()>n,where+': the list was not read again');assert(t.box().querySelector('[data-sshenv="box"]')&&t.box().querySelector('[data-sshenv-add]'),where+': '+t.box().textContent);assert(!t.errors.length,t.errors.join('\n'));t.w.close()}}
(async()=>{await run(false);await run(true);
 const css=html.match(/\.sshenv-fp\{[^}]*\}/);assert(css&&/overflow-wrap:anywhere/.test(css[0])&&!/ellipsis|nowrap/.test(css[0]),'a fingerprint can be cut off');
 console.log('dash_sshenvs: ok',phone?'phone':'desktop',theme);process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
