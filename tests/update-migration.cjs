'use strict';
// Isolated desktop regression. Usage: node tests/update-migration.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const prior=process.env.PATROL_PREVIOUS_3,installed=process.env.PATROL_MANAGED_3;
assert(prior&&installed,'Point PATROL_PREVIOUS_3 at the earlier ZIP directory and PATROL_MANAGED_3 at the extracted installer directory');
const tmpRoot=path.resolve(__dirname,'../test-results');
fs.mkdirSync(tmpRoot,{recursive:true});
const sandbox=fs.mkdtempSync(path.join(tmpRoot,'update-fixture-'));
const profile=path.join(sandbox,'profile');fs.mkdirSync(profile);
const password=randomBytes(12).toString('hex')+'-7A';
const errors=[];
let app,page;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,arg){
  await page.waitForFunction(fn,arg,{polling:75,timeout:25000});
}
async function open(dir){
  const exe=path.join(dir,'Patrol 3.exe');
  app=await _electron.launch({executablePath:exe,cwd:dir,args:[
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

const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const meta=dir=>json(path.join(dir,'resources','app','package.json'));
const digest=file=>require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const database=path.join(profile,'patrol.mv.db'),backups=path.join(profile,'PatrolBackups');
const readProgress=()=>page.evaluate(async()=>({
  user:account.profile.username,next:tutorial.saves().next,
  server:(await account.request('/profile')).preferences.tutorial.next,radar:options.radar
}));
const save=n=>page.evaluate(n=>{
  options.radar=false;store.set('options',options);
  store.set('tutorial3',{completed:tutorial.steps.slice(0,n).map(s=>s.id),next:n});
},n);
const user='update_migration';
async function installedSession(dir,version,n,hash){
  await open(dir);
  const versionInfo=await app.evaluate(({app})=>[app.getName(),app.getVersion(),app.isPackaged]);
  assert.deepEqual(versionInfo,['Patrol 3',version,true]);
  assert.equal(await page.evaluate(()=>typeof require),'undefined');
  assert.equal(await page.evaluate(()=>typeof process),'undefined');
  const initial=await page.evaluate(()=>patrolUpdates.state());
  assert.equal(initial.current,version);
  assert(initial.managed);assert(!initial.trusted);assert.equal(initial.phase,'idle');
  assert.equal(digest(path.join(backups,'before-'+version+'-'+hash+'.mv.db')),hash);
  await sign(user);if(await page.evaluate(()=>ui.view==='lessons'))await cmd('back');
  await wait(()=>!ui.view&&game.phase==='menu');
  assert.deepEqual(await readProgress(),{user,next:n,server:n,radar:false});
  await click('#brief-nav [data-cmd=settings]');await click('[data-tab=updates]');
  await wait(()=>document.querySelector('#desktop-updates')?.dataset.phase==='idle');
  const panel=page.locator('#desktop-updates');
  assert((await panel.innerText()).includes(version));
  assert.equal(await panel.locator('[data-update-action=install],[data-update-action=download]').count(),0);
  await click('[data-update-action=check]');
  await wait(()=>document.querySelector('#desktop-updates')?.dataset.phase==='error');
  const after=await page.evaluate(async()=>{
    await patrolUpdates.download('https://example.invalid/file');
    await patrolUpdates.install('C:/not_a_path');
    return patrolUpdates.state();
  });
  assert.equal(after.phase,'error');assert.equal(after.reason,'offline');
  assert.equal(await panel.locator('[data-update-action=releases]').count(),1);
  await page.keyboard.press('Escape');await wait(()=>!ui.view);
  await page.evaluate(()=>game.startRound({mode:'training',lesson:0,singleLesson:true}));
  await wait(()=>game.playing);
  const still=await page.evaluate(async()=>{await patrolUpdates.install();await patrolUpdates.check();return game.playing;});
  assert(still);await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');
  await cmd('settings');assert.equal(await page.locator('[data-tab=updates]').count(),0);
  await page.evaluate(()=>game.menu());await wait(()=>!ui.view);
  console.log('PASS',version,'restored academy step',n+1,'and preferences. Matched exact cold backup; no unsigned activation or in-flight interruption.');
}
async function main(){
  try{
    const old=meta(prior),now=meta(installed);
    assert.equal(old.name,'patrol-3');assert.equal(old.productName,now.productName);
    assert.equal(now.name,old.name);assert.equal(now.version,require('../package.json').version);
    const next=now.version.replace(/preview\.(\d+)$/,(_,number)=>'preview.'+(Number(number)+1));
    assert.notEqual(next,now.version);
    const fixture=path.join(sandbox,'next-managed-test');
    // Only the copied fixture's two version fields change. No registry access, signing or installer execution.
    fs.cpSync(installed,fixture,{recursive:true,filter:s=>{
      assert(!fs.lstatSync(s).isSymbolicLink());
      return !/^(?:\$|Uninstall )/.test(path.basename(s))&&!fs.statSync(s).isSymbolicLink();
    }});
    for(const f of ['app/package.json','managed-install.json']){
      const target=path.join(fixture,'resources',f),data=json(target);
      assert.equal(data.version,now.version);data.version=next;fs.writeFileSync(target,JSON.stringify(data));
    }
    await open(prior);await sign(user,true);await save(4);await close();
    const oldHash=digest(database);assert(!fs.existsSync(backups));
    console.log('PASS',old.version,'clean earlier ZIP registered a throwaway account, wrote progress and closed.');
    await installedSession(installed,now.version,4,oldHash);await save(6);await close();
    const newHash=digest(database);assert.notEqual(newHash,oldHash);
    await installedSession(fixture,next,6,newHash);await close();
    assert.equal(fs.readdirSync(backups).filter(x=>x.endsWith('.db')).length,2);
    assert.deepEqual(errors,[]);
    console.log('PASS earlier ZIP → extracted NSIS payload → next-version metadata fixture, same isolated profile, zero page errors.');
  }finally{
    if(app)await close();
    if(path.dirname(sandbox)===tmpRoot&&path.basename(sandbox).startsWith('update-fixture-')&&fs.realpathSync(sandbox).toLowerCase()===sandbox.toLowerCase())
      fs.rmSync(sandbox,{recursive:true,force:true,maxRetries:8,retryDelay:350});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
