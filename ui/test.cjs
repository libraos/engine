// Runs the page tests the way agentd's own test suite does: the plain
// checks, then the DOM suite in every mode, then the time zone test under two zones.
// jsdom comes from DASH_UI_DOM_MODULE, an existing install, or a temporary npm install.
// Each test is its own process with its own jsdom and its own mode in its environment, so they
// run side by side: DASH_UI_JOBS at once (default: up to 8, fewer on a small machine). A test's
// output is printed whole when it ends; the first failure stops the run with that output.
'use strict';
const {spawn,spawnSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
process.chdir(__dirname);
function jsdomModule(){
  if(process.env.DASH_UI_DOM_MODULE)return process.env.DASH_UI_DOM_MODULE;
  try{return path.dirname(require.resolve('jsdom/package.json'))}catch(error){
    if(error.code!=='MODULE_NOT_FOUND')throw error;
  }

  const version=require('./package.json').devDependencies.jsdom;
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'dash-ui-jsdom-'));
  process.once('exit',()=>fs.rmSync(directory,{recursive:true,force:true}));
  console.log(`Installing jsdom@${version} for the UI tests`);
  const npmArgs=['install','--prefix','.','--cache','.npm-cache','--ignore-scripts','--no-package-lock','--no-audit','--no-fund',`jsdom@${version}`];
  const install=spawnSync('npm',npmArgs,{cwd:directory,shell:process.platform==='win32',stdio:'inherit'});
  if(install.error)throw install.error;
  if(install.status!==0)throw new Error(`npm install exited with ${install.signal||install.status}`);
  return path.dirname(require.resolve('jsdom/package.json',{paths:[directory]}));
}
try{process.env.DASH_UI_DOM_MODULE=jsdomModule()}catch(error){
  console.error(`Could not prepare jsdom: ${error.message}. Run npm install in ui or set DASH_UI_DOM_MODULE.`);
  process.exit(2);
}

const jobs=[],add=(script,env)=>jobs.push({script,env});
for(const s of ['dash_ui','dash_openpr','dash_chat','dash_contrast','dash_docs','dash_test_runner'])add(`testdata/${s}.cjs`);
for(const phone of ['0','1'])for(const theme of ['light','dark'])for(const s of ['dash_dom','dash_mirror','dash_voice','dash_changes','dash_checks','dash_log','dash_search','dash_notify','dash_newtask','dash_marks','dash_env','dash_filter','dash_keys','dash_templates','dash_files','dash_filter_marks','dash_linear','dash_triggers','dash_connect','dash_install','dash_brandmark','dash_terminal','dash_shell','dash_workspace','dash_inbox','dash_foreman_inbox','dash_chat_sources','dash_insights','dash_team','dash_settings','dash_gateway','dash_lessons','dash_setup','dash_layout','dash_preload','dash_taskactions','dash_appwatchdog','dash_app','dash_appnewtask','dash_appsidebar','dash_apponboard','dash_appworkspace','dash_appkeys','dash_apprunning','dash_appsession','dash_apptriggers','dash_appfollowup','dash_appstartfail','dash_appmessages','dash_apppanel','dash_users','dash_nodes','dash_presence','dash_presence_dots','dash_presence_hosts','dash_home','dash_issueanyway','dash_feedstale','dash_insights_scope','dash_insights_tabs','dash_home_links','dash_overview','dash_permissions','dash_appserverpage','dash_community','dash_taskpage','dash_apptriggers_triage','dash_triggers_triage','dash_triggers_where','dash_apptriggers_where','dash_livespend','dash_appshellfix','dash_brand','dash_relay','dash_appinbox','dash_appresult','dash_appcli','dash_appcli_places','dash_appsettings','dash_triggers_hosts','dash_approvedchat','dash_stalerestore','dash_inbox_groups','dash_providers','dash_sshenvs'])add(`testdata/${s}.cjs`,{DASH_UI_PHONE:phone,DASH_UI_THEME:theme});
// Times in the viewer's zone: under two zones (Intl in jsdom follows TZ), desktop and phone.
for(const tz of ['Asia/Shanghai','America/New_York'])for(const phone of ['0','1'])add('testdata/dash_timezone.cjs',{TZ:tz,DASH_UI_PHONE:phone,DASH_UI_THEME:'light'});
const width=Math.max(1,Number(process.env.DASH_UI_JOBS)||Math.min(8,Math.max(1,(os.availableParallelism?os.availableParallelism():os.cpus().length)-1)));
let next=0,running=0,failed=false;const kids=new Set();
const start=()=>{while(!failed&&running<width&&next<jobs.length){const {script,env}=jobs[next++];running++;
  const out=[],c=spawn(process.execPath,[script,'dash.html'],{env:{...process.env,...env},stdio:['ignore','pipe','pipe']});kids.add(c);
  c.stdout.on('data',b=>out.push(b));c.stderr.on('data',b=>out.push(b));
  c.on('close',(code,sig)=>{kids.delete(c);running--;if(failed)return;process.stdout.write(Buffer.concat(out));
    if(code!==0){failed=true;console.error(`${script} failed`,env||'',sig||'');for(const k of kids)k.kill();process.exit(code||1)}
    if(next>=jobs.length&&running===0){console.log('ui: all page tests passed');return}start()})}};
start();
