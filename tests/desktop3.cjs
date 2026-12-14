const {_electron}=require('playwright-core');
const {join,resolve}=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const chooseMode=require('./mode-select.cjs');
const profile=fs.mkdtempSync(resolve('test-results/desktop-test-'));
const executablePath=resolve('dist/desktop/Patrol-3/Patrol 3.exe');
let app;
async function run(first){
  app=await _electron.launch({executablePath,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--patrol-hidden-test','--user-data-dir='+profile],timeout:25000});
  try{
    const page=await app.firstWindow();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.waitForURL('http://127.0.0.1:*/',{timeout:35000});
    await page.waitForFunction(()=>typeof ready!=='undefined'&&ready&&ui.view==='account');
    assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
    if(!first) await page.locator('[data-cmd=account-login]').click();
    await page.fill('[name=username]','desktop_pilot');
    await page.fill('[name=password]','Flight-81-valley');
    if(first) await page.fill('[name=confirmation]','Flight-81-valley');
    await page.click('[data-account-form] button[type=submit]');
    await page.waitForFunction(()=>account.profile?.username==='desktop_pilot'&&ui.view!=='account');
    if(first){
      await page.locator('[data-cmd=back]').last().click();
      await page.click('#launch');await chooseMode(page,'campaign');
      await page.click('[data-cmd=campaign]');await page.click('[data-cmd=level-launch]');
      await page.waitForFunction(()=>game.playing);
      assert.equal(await page.evaluate(()=>getComputedStyle(skybox).cursor),'none');
      await page.waitForFunction(()=>game.run.settlement||game.run.settlementError,null,{timeout:125000});
      assert.equal(await page.evaluate(()=>game.run.settlementError),'');
      await page.waitForFunction(()=>!game.run.settling);
    }
    assert.equal(await page.evaluate(()=>account.profile.coins),3375);
    assert.equal(await page.evaluate(()=>account.campaign.stars[1]),3);
    assert.deepEqual(errors,[]);
  }finally{await app.close();}
}
(async()=>{
  console.log(profile);
  await run(true);
  await new Promise(resolve=>setTimeout(resolve,1200));
  await run(false);
  console.log('Desktop: sandboxed renderer, cursor hidden, verified flight and persistence across server restart passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
