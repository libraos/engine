'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'dash-ui-runner-'));
const runner=path.join(scratch,'runner');
const preload=path.join(scratch,'npm-fixture.cjs');
try{
  fs.mkdirSync(path.join(runner,'testdata'),{recursive:true});
  for(const name of ['test.cjs','package.json']){
    fs.copyFileSync(path.join(__dirname,'..',name),path.join(runner,name));
  }

  // Exercise the runner in an empty checkout without reaching the registry from the test suite.
  fs.writeFileSync(preload,`
    const assert=require('node:assert/strict');
    const fs=require('node:fs');
    const path=require('node:path');
    const {devDependencies}=require(${JSON.stringify(path.join(runner,'package.json'))});
    require('node:child_process').spawnSync=(command,args,options)=>{
      assert.equal(command,'npm');
      assert.equal(args[0],'install');
      assert.ok(args.includes('--ignore-scripts'));
      assert.ok(args.includes('jsdom@'+devDependencies.jsdom));
      assert.equal(path.dirname(options.cwd),${JSON.stringify(scratch)});
      if(process.env.DASH_TEST_INSTALL_FAIL)return {status:1};
      const jsdom=path.join(options.cwd,'node_modules','jsdom');
      fs.mkdirSync(jsdom,{recursive:true});
      fs.writeFileSync(path.join(jsdom,'package.json'),'{}');
      fs.writeFileSync(path.join(jsdom,'index.js'),'module.exports = "fixture jsdom";');
      return {status:0};
    };
  `);
  fs.writeFileSync(path.join(runner,'testdata','dash_ui.cjs'),`
    require('node:assert/strict').equal(require(process.env.DASH_UI_DOM_MODULE),'fixture jsdom');
    console.log('DOM dependency passed to test process');
    process.exitCode=7;
  `);

  function run(installFails){
    return spawnSync(process.execPath,['--no-global-search-paths','--require',preload,'test.cjs'],{
      cwd:runner,encoding:'utf8',
      env:{...process.env,NODE_PATH:'',DASH_UI_DOM_MODULE:'',DASH_UI_JOBS:'1',
        TMPDIR:scratch,TMP:scratch,TEMP:scratch,DASH_TEST_INSTALL_FAIL:installFails?'1':''}
    });
  }

  const testFailure=run(false);
  assert.equal(testFailure.status,7,testFailure.stdout+testFailure.stderr);
  assert.match(testFailure.stdout,/DOM dependency passed to test process/);
  assert.deepEqual(fs.readdirSync(scratch).sort(),['npm-fixture.cjs','runner']);

  const installFailure=run(true);
  assert.equal(installFailure.status,2,installFailure.stdout+installFailure.stderr);
  assert.match(installFailure.stderr,/Could not prepare jsdom: npm install exited with 1/);
  assert.doesNotMatch(installFailure.stdout,/DOM dependency passed to test process/);
  assert.deepEqual(fs.readdirSync(scratch).sort(),['npm-fixture.cjs','runner']);
  console.log('dash_test_runner: ok');
}finally{
  fs.rmSync(scratch,{recursive:true,force:true});
}
