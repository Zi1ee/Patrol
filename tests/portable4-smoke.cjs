'use strict';
// Isolated desktop regression. Usage: node tests/field-settlement.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
assert(process.env.PATROL_TEST_EXE&&process.env.PATROL_TEST_PORTABLE&&process.env.PATROL_PORTABLE_TEST_DIR,'Supply immutable ZIP executable, portable artifact, and separate scratch root.');
const exe=fs.realpathSync.native(process.env.PATROL_TEST_EXE);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol3-field-test-'));
const password=randomBytes(12).toString('hex')+'-7A';
const errors=[];
let app,page;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,arg){
  await page.waitForFunction(fn,arg,{polling:75,timeout:25000});
}
async function open(){
  app=await _electron.launch({executablePath:exe,cwd:path.dirname(exe),args:[
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
    '--patrol-hidden-test','--user-data-dir='+profile],timeout:30000});
  page=await app.firstWindow({timeout:30000});
  page.on('pageerror',err=>{errors.push(err.message);console.error('Page error:',err.message);});
  await page.waitForURL('http://127.0.0.1:*/',{timeout:60000});
  await wait(()=>typeof ready!=='undefined'&&ready&&ui.view==='account');
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile);
  await page.evaluate(()=>{replay.manual=true;options.quality='low';});
}
async function close(){
  // Close the real window. app.close() tears down Playwright's network routes before
  // Electron gets the close event and cancels a deliberately delayed test response.
  const ended=app.waitForEvent('close',{timeout:26000});
  await app.evaluate(({BrowserWindow})=>{setTimeout(()=>BrowserWindow.getAllWindows()[0].close(),5);});
  await ended;app=null;await sleep(1400);
}
async function click(selector){
  await page.locator(selector).last().evaluate(el=>{
    if(!el||el.disabled) throw Error('Action unavailable');
    el.click();
  },undefined,{timeout:7000});
}
const cmd=action=>click('[data-cmd="'+action+'"]');
async function sign(name,register=false){
  const type=register?'register':'login';
  if(!await page.locator('[data-account-form="'+type+'"]').count()) await cmd('account-'+type);
  await page.fill('[name=username]',name);
  await page.fill('[name=password]',password);
  if(register) await page.fill('[name=confirmation]',password);
  await click('[data-account-form] button[type=submit]');
  await wait(n=>account.profile?.username===n&&ui.view!=='account',name);
  await page.evaluate(()=>{options.quality='low';});
}
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process'),{createServer}=require('node:net');
const {createHash}=require('node:crypto');
const expected=JSON.parse(fs.readFileSync(path.join(path.dirname(exe),'resources','app','package.json'),'utf8')).version;
const filename='Patrol-'+expected+'-windows-x64-portable.exe';
const candidate=fs.realpathSync.native(process.env.PATROL_TEST_PORTABLE);
assert.equal(path.basename(candidate),filename);
assert.equal(expected,'4.1.0');
const download=fs.mkdtempSync(path.join(fs.realpathSync.native(process.env.PATROL_PORTABLE_TEST_DIR),'isolated-patrol-download-'));
const standalone=path.join(download,filename);
fs.copyFileSync(candidate,standalone,fs.constants.COPYFILE_EXCL);
assert.deepEqual(fs.readdirSync(download),[filename]);
const standard=process.env.SystemRoot;
const env={...process.env,Path:standard+'\\System32;'+standard};
for(const k of Object.keys(env)) {
 if((/^path$/i.test(k)&&k!=='Path')||['ELECTRON_RUN_AS_NODE','NODE_OPTIONS','PATROL_CHROME','PATROL_NODE'].includes(k))delete env[k];
}
function launchOuter(extra=[]){
  const args=['--patrol-hidden-test','--user-data-dir='+profile,...extra];
  const child=spawn(standalone,args,{cwd:download,env,windowsHide:true,stdio:'ignore'});
  const end=new Promise((ok,fail)=>{child.once('error',fail);child.once('exit',(code,signal)=>ok([code,signal]));});
  end.catch(()=>{});
  return {child,end};
}
const limit=(promise,ms,desc)=>{
  let t;return Promise.race([promise,new Promise((_,fail)=>t=setTimeout(()=>fail(Error(desc)),ms))]).finally(()=>clearTimeout(t));
};
async function until(fn,desc,ms=90000){
  const start=Date.now();let last;
  while(Date.now()-start<ms){
    try{const value=await fn();if(value)return value;}catch(e){last=e.message;}
    await sleep(150);
  }
  throw Error(desc+(last?' ('+last+')':''));
}
async function port(){
 return new Promise((ok,fail)=>{
   const s=createServer();s.on('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>ok(p));});
 });
}
async function wire(url,notify=undefined){
 const ws=new WebSocket(url);
 await limit(new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});}),5000,'debug connect');
 let seq=0;const inFlight=new Map();
 ws.addEventListener('message',event=>{
   const m=JSON.parse(event.data);
   if(m.id){
     const done=inFlight.get(m.id);inFlight.delete(m.id);done?.(m);
   } else notify?.(m);
 });
 return {close:()=>ws.close(),post:(method,params={})=>limit(new Promise((ok,fail)=>{
   const id=++seq;inFlight.set(id,m=>m.error?fail(Error(m.error.message)):ok(m.result));
   ws.send(JSON.stringify({id,method,params}));
 }),8000,method)};
}
const digest=async f=>{const h=createHash('sha256');for await(const b of fs.createReadStream(f))h.update(b);return h.digest('hex');};
function manifest(dir,relative=''){
  return fs.readdirSync(path.join(dir,relative),{withFileTypes:true}).flatMap(item=>{
    const f=path.join(relative,item.name);
    assert(!item.isSymbolicLink(),'unexpected symlink '+f);
    return item.isDirectory()?manifest(dir,f):[f];
  }).sort();
}
async function portable(priorDir=null){
 const marker=path.join(profile,'DevToolsActivePort');
 if(fs.existsSync(marker)){
    assert(fs.lstatSync(marker).isFile());fs.unlinkSync(marker); // one owned test marker, never a save
 }
 const debugPort=await port(),started=Date.now(),run=launchOuter(['--remote-debugging-port=0','--inspect='+debugPort]);
 console.log('Single EXE started with Windows-only PATH, PID',run.child.pid);
 const info=await until(()=>fetch('http://127.0.0.1:'+debugPort+'/json/list',{signal:AbortSignal.timeout(1800)}).then(r=>r.json()).then(ls=>ls.find(x=>x.webSocketDebuggerUrl)),
   'Inner Electron debug endpoint',125000);
 const inspector=await wire(info.webSocketDebuggerUrl);
 const evaluate=async(expression,wait=false)=>{
   const response=await inspector.post('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:wait});
   if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
   return response.result.value;
 };
 const runtime=await until(()=>evaluate("(()=>{const {app}=process.mainModule.require('electron');return app&&{exe:process.execPath,res:process.resourcesPath,home:app.getPath('userData'),appId:app.getName(),version:app.getVersion(),source:process.env.PORTABLE_EXECUTABLE_FILE}})()"),'actual app identity');
 assert.equal(runtime.home,profile);assert.equal(runtime.version,expected);assert.equal(runtime.appId,'Patrol 3');assert.equal(runtime.source,standalone);
 const dir=path.dirname(runtime.exe),safe=path.relative(fs.realpathSync.native(os.tmpdir()),fs.realpathSync.native(dir));
 assert(safe&&!safe.startsWith('..')&&!path.isAbsolute(safe)&&safe.endsWith('\\app'),JSON.stringify({dir,safe}));
 if(priorDir)assert.notEqual(dir,priorDir,'Must unpack to a distinct directory');
 console.log('Fresh per-launch app directory:',dir);
 const target=await until(async()=>{
   const dev=Number(fs.readFileSync(marker,'utf8').split(/\r?\n/)[0]);
   if(!(dev>0))return null;
   const list=await fetch('http://127.0.0.1:'+dev+'/json/list',{signal:AbortSignal.timeout(1800)}).then(r=>r.json());
   return list.find(x=>x.type==='page'&&x.url.startsWith('http://127.0.0.1:'));
 },'Running game renderer',90000);
 const renderer=await wire(target.webSocketDebuggerUrl,m=>{
   if(m.method==='Runtime.exceptionThrown'){
     const e=m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text;
     errors.push(e);console.error('Renderer:',e);
   }
 });
 await renderer.post('Runtime.enable');
 const js=async expression=>{
   const r=await renderer.post('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
 };
 const quoted=value=>JSON.stringify(value)??'undefined';
 const setKey=(type,k)=>{
   const upper=k.toUpperCase(),keyCode=upper.charCodeAt(0);
   return renderer.post('Input.dispatchKeyEvent',{type,
     windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode,key:k,code:'Key'+upper});
 };
 page={
   evaluate:(fn,arg)=>js('('+fn.toString()+')('+quoted(arg)+')'),
   waitForFunction:(fn,arg,opt={})=>until(()=>js('('+fn.toString()+')('+quoted(arg)+')'),'Renderer wait '+fn.toString(),opt.timeout),
   locator:s=>({
      last:()=>({evaluate:(fn,arg)=>js('('+fn.toString()+')(document.querySelectorAll('+quoted(s)+').item(document.querySelectorAll('+quoted(s)+').length-1),'+quoted(arg)+')')}),
      count:()=>js('document.querySelectorAll('+quoted(s)+').length')
   }),
   fill:(selector,value)=>js('(()=>{const e=document.querySelector('+quoted(selector)+');if(!e)throw Error("missing input");e.value='+quoted(value)+';e.dispatchEvent(new Event("input",{bubbles:true}));})()'),
   keyboard:{down:k=>setKey('rawKeyDown',k),up:k=>setKey('keyUp',k),
      press:async k=>{await setKey('rawKeyDown',k);await setKey('keyUp',k);}}
 };
 await wait(()=>typeof ready!=='undefined'&&ready&&ui.view==='account');
 await page.evaluate(()=>{options.quality='low';replay.manual=true;});
 console.log('Real packaged game ready in',Math.round((Date.now()-started)/1000),'seconds');
 const shutdown=async()=>{
    try{await evaluate("(()=>{setTimeout(()=>process.mainModule.require('electron').BrowserWindow.getAllWindows()[0]?.close(),50);return true})()");}
    finally{renderer.close();inspector.close();}
    const code=await limit(run.end,45000,'Portable launcher quit');
    assert.deepEqual(code,[0,null]);
    await until(()=>!fs.existsSync(dir),'Temporary extraction directory cleanup',15000);
    console.log('Portable app closed, process exited and extraction cleaned up.');
 };
 return {dir,shutdown,runtime};
}
async function persistence(){
 let instance;
 try{
   await open();await sign('portable_test',true);
   await page.evaluate(()=>{options.hudMap=1.25;store.set('options',options);store.set('tutorial3',{completed:tutorial.steps.slice(0,8).map(s=>s.id),next:8});});
   assert(await page.evaluate(()=>account.flushPreferences()));
   console.log('Fixture ZIP pilot and academy progress saved.');
   const duplicate=launchOuter();
   assert.deepEqual(await limit(duplicate.end,125000,'Duplicate did not yield to the running ZIP'),[0,null]);
   assert.equal(await page.evaluate(()=>account.profile.username),'portable_test');
   console.log('PASS single EXE yields to an already open ZIP using the same profile.');
   await close();
   instance=await portable();await sign('portable_test');
   assert.deepEqual(await page.evaluate(()=>[tutorial.saves().next,options.hudMap]),[8,1.25]);
   console.log('PASS no new account needed; Academy and HUD preferences migrated.');
   const files=manifest(path.dirname(exe)),found=manifest(instance.dir);
   const helper=path.join('resources','elevate.exe');
   const portableOnly=found.filter(file=>!files.includes(file));
   if(portableOnly.length){
     assert.deepEqual(portableOnly,[helper],'The pinned Electron Builder wrapper may add exactly its one support helper');
     assert.equal(await digest(path.join(instance.dir,helper)),
       '9b1fbf0c11c520ae714af8aa9af12cfd48503eedecd7398d8992ee94d1b4dc37','Known helper bytes only');
   }
   assert.deepEqual(found.filter(file=>!portableOnly.includes(file)),files,'All ZIP game files must match exactly');
   for(const file of files)assert.equal(await digest(path.join(instance.dir,file)),await digest(path.join(path.dirname(exe),file)),file);
   console.log('PASS byte-for-byte equivalence to matching Patrol 4 ZIP payload:',files.length,'files.');
   const update=await page.evaluate(()=>window.patrolUpdates.state());
   assert.deepEqual([update.current,update.managed,update.trusted],[expected,false,false]);
   const firstDir=instance.dir;
   await instance.shutdown();instance=null;
   instance=await portable(firstDir);await sign('portable_test');
   assert.deepEqual(await page.evaluate(()=>[tutorial.saves().next,options.hudMap]),[8,1.25]);
   assert.deepEqual(fs.readdirSync(download),[filename]);
   assert.deepEqual(errors,[]);
   console.log('PASS ZIP-to-EXE, restart, same save, and no files required beside EXE.');
 }finally{
   if(instance)await instance.shutdown().catch(e=>console.error('Clean test shutdown:',e.message));
   if(app)await close().catch(()=>app?.close());
 }
}
persistence().catch(e=>{console.error(e);process.exitCode=1;});