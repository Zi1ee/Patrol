'use strict';
// Isolated desktop regression. Usage: node tests/field-settlement.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const chooseMode=require('./mode-select.cjs');
const {randomBytes}=require('node:crypto');
let exe=process.env.PATROL_TEST_EXE||path.resolve(__dirname,'../dist/desktop/Patrol-3/Patrol 3.exe');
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
const next=exe;
async function main(){
  try{
    exe=process.env.PATROL_PREVIOUS_EXE||next;
    await open();await sign('field_pilot',true);
    await page.evaluate(()=>{store.set('tutorial3',{completed:tutorial.steps.slice(0,8).map(step=>step.id),next:8});});
    await close();exe=next;await open();await sign('field_pilot');
    assert.equal(await page.evaluate(()=>tutorial.saves().next),8);
    console.log('PASS existing pilot profile and tutorial restored.');
    await click('#launch');await chooseMode(page,'survival');await cmd('survival-prep');
    await cmd('survival-launch');await wait(()=>game.playing&&game.run.expedition);
    const start=Date.now();
    const opening=await page.evaluate(()=>{
      for(let i=0;i<17*60;i++)flightTick();
      const r=game.run,s=r.expedition;
      return {cargo:s.cargo,credits:s.credits,formal:r.config.formal,insured:r.config.insured,ready:fieldBay.ready(s)};
    });
    console.log('Opening',opening);
    assert(opening.formal&&opening.insured&&opening.ready.includes('overclock'));
    const order=async id=>{await click('[data-bay-action="'+id+'"]');await click('[data-bay-confirm]');};
    await page.keyboard.press('b');await wait(()=>ui.view==='warehouse');
    await click('[data-bay-slot="2"]');
    await order(-120);await click('[data-bay-slot="2"]');await order(-12);await order(-5);
    await click('[data-bay-slot="0"]');await order(-30);
    await click('[data-bay-tab="shop"]');await order(-1);
    const dest=await page.evaluate(()=>{const r=game.run,s=r.expedition;
      return [s.capacity,s.cargo,s.ranks,s.credits,r.trace.filter(op=>op[0]<0),Math.round(60*r.time)];
    });
    assert.deepEqual(dest,[14,['parts','overclock'],[0,3],22,[-120,-12,-5,-30,-1].map(id=>[id,0]),1020]);
    console.log('PASS paused zero-time craft, upgrade, expansion, discard and resupply.');
    // Let real time catch up with the fixed-step clock before requesting settlement.
    await sleep(Math.max(0,26000-(Date.now()-start)));
    await page.keyboard.press('b');await wait(()=>game.playing);
    await page.keyboard.down('q');
    const result=await page.evaluate(()=>{
      for(let i=0;i<600&&game.playing;i++)flightTick();
      const r=game.run;
      return [r.finish?.won,r.expedition.extracted,r.expedition.hold,r.time];
    });
    await page.keyboard.up('q');
    console.log('Flight result',result);
    assert.deepEqual(result.slice(0,3),[true,true,2.5]);
    await wait(()=>!game.run.settling);
    const end=await page.evaluate(()=>[game.run.settlement?.stars,game.run.settlement?.cargo,game.run.settlementError]);
    console.log('Settlement',end);
    assert.deepEqual(end,[1,{parts:1,overclock:1},'']);
    await close();await open();await sign('field_pilot');
    await wait(()=>account.inventory?.hangar?.items?.overclock===1);
    assert.equal(await page.evaluate(()=>tutorial.saves().next),8);
    assert.deepEqual(errors,[]);
    console.log('PASS official verified extraction and warehouse loot persisted after app restart.');
  }finally{if(app)await close().catch(()=>app?.close());}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
