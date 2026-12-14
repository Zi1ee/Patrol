'use strict';
// Isolated desktop regression. Usage: node tests/flightdeck.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const exe=process.env.PATROL_TEST_EXE;
assert(exe&&fs.existsSync(exe),'Set PATROL_TEST_EXE to the isolated integrated Patrol 4 build');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol4-flightdeck-test-'));
const password=randomBytes(12).toString('hex')+'-7A';
const errors=[];
let app,page;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,arg){
  await page.waitForFunction(fn,arg,{polling:75,timeout:25000});
}
async function open(){
  app=await _electron.launch({executablePath:exe,cwd:process.env.PATROL_TEST_WD||path.dirname(exe),args:[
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
async function logout(){
  await page.evaluate(()=>game.menu());
  await click('#pilot-name');
  await cmd('account-logout');
  await wait(()=>!account.profile&&ui.view==='account');
}
const dir=path.resolve(__dirname,'../test-results');
const snap=async name=>{
  await sleep(180);await page.screenshot({path:path.join(dir,'flightdeck-'+name+'.png'),timeout:8000});
};
const section=id=>click('[data-market4=tab][data-item="'+id+'"]');
async function scale(a,b,c){
  await page.evaluate(values=>{
    const keys=['hudMap','hudStatus','hudTask'];
    values.forEach((value,i)=>{
      const field=document.querySelector('[data-opt="'+keys[i]+'"]');
      field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
    });
  },[a,b,c]);
}
const scales=()=>page.evaluate(()=>[options.hudMap,options.hudStatus,options.hudTask]);
let cdp;
const resize=async(width,height)=>{
  if(!cdp)cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await sleep(150);
};
async function checkPanels(){
  const v=await page.evaluate(()=>{
    const box=el=>{const {left,top,right,bottom,width,height}=el.getBoundingClientRect();return {left,top,right,bottom,width,height};};
    const bounds=box(skybox);
    const entries=['#radar-module','#combat-instruments','#mission-info','.views','#sortie-tools'].map(s=>box(document.querySelector(s)));
    return {bounds,entries};
  });
  const b=v.bounds,[map,info,task]=v.entries;
  assert(map.left-b.left<30&&map.top-b.top<30&&info.left-b.left<30&&b.bottom-info.bottom<30&&b.right-task.right<30&&task.top-b.top<30,JSON.stringify(v));
  for(const [i,x] of v.entries.entries()){
    assert(x.width>0&&x.height>0&&x.left>=b.left-1&&x.right<=b.right+1&&x.top>=b.top-1&&x.bottom<=b.bottom+1,JSON.stringify(v));
    for(const y of v.entries.slice(0,i)) assert(x.right<=y.left||x.left>=y.right||x.bottom<=y.top||x.top>=y.bottom,JSON.stringify(v));
  }
  console.log('HUD',b.width,b.height,v.entries.slice(0,3).map(el=>Math.round(el.width)));
}
async function main(){
  try{
    fs.mkdirSync(dir,{recursive:true});
    await open();await resize(1200,820);await sign('deck_test',true);
    await snap('home');
    const coverage=await page.evaluate(()=>{
      const expected=[...Object.keys(patrolCatalog.items),...Object.keys(patrolCatalog.aircraft),
        'default','coins','diamonds','mail','parts',...Object.keys(survival.supplies),...survival.upgrades.map((_,i)=>'upgrade'+i)];
      const paths=expected.map(id=>itemArt.icon(id).split('crispEdges">')[1]);
      return [expected.length,new Set(paths).size,paths.every(p=>p?.includes('<path')&&!p.includes('undefined')),expected.every(id=>itemArt.ids.includes(id))];
    });
    assert(coverage[0]===coverage[1]&&coverage[2]&&coverage[3]);
    await click('#brief-nav [data-cmd=hangar]');
    assert.deepEqual(await page.locator('[data-aircraft]').evaluateAll(es=>es.map(e=>e.dataset.aircraft)),['sparrow']);
    assert((await page.locator('.hangar4-skill').innerText()).includes('推进'));
    assert((await page.locator('.aircraft-spec + .hangar4-skill').count())===1);
    await snap('planes');
    await page.locator('#skin-picker').selectOption('forest');
    assert.equal(await page.locator('.preview-controls [data-art=forest]').count(),1);
    await cmd('back');await click('#brief-nav [data-cmd=shop]');
    await wait(()=>document.querySelectorAll('[data-daily-offer]').length===3);
    const offerIds=await page.locator('[data-daily-offer]').evaluateAll(es=>es.map(e=>e.dataset.dailyOffer));
    assert.equal(new Set(offerIds).size,3);assert(!offerIds.includes('sparrow'));
    assert.equal(await page.locator('[data-daily-offer] [data-currency=coins]').count(),3);
    assert.equal(await page.locator('[data-daily-offer] [data-currency=diamonds]').count(),3);
    await snap('shop');
    await section('equipment');
    assert.equal(await page.locator('.market4-stock [data-art]').count(),await page.evaluate(()=>Object.values(patrolCatalog.items).filter(i=>i.mods).length));
    await page.locator('#market4-category').selectOption('armor');
    assert.equal(await page.locator('.market4-stock [data-art]').count(),await page.evaluate(()=>Object.values(patrolCatalog.items).filter(i=>i.mods&&i.tag==='armor').length));
    await section('supplies');assert.equal(await page.locator('.market4-stock [data-art]').count(),3);
    await cmd('back');await click('#brief-nav [data-cmd=account-warehouse]');await snap('warehouse');
    await section('recipes');
    assert.equal(await page.locator('article[data-recipe]').count(),10);
    assert.equal(await page.locator('[data-material] summary').count(),40);
    assert.equal(await page.locator('[data-material] .sources').count(),40);
    assert.equal(await page.locator('[data-material] .sources:has-text("暂无获取")').count(),0);
    const recipe='[data-recipe=bastion] ',plate=recipe+'[data-material=plate]',alloy=recipe+'[data-material=alloy]';
    assert.equal(await page.locator(plate).getAttribute('data-state'),'short');
    assert.equal(await page.locator(alloy).getAttribute('data-state'),'ready');
    assert(await page.locator(recipe+'[data-market4=craft]').isDisabled());
    assert((await page.locator(plate+' summary').innerText()).includes('还差 1'));
    await page.locator(plate+' summary').focus();await page.keyboard.press('Enter');
    await wait(selector=>document.querySelector(selector).open,plate);
    const src=await page.locator(plate+' .sources').innerText();
    assert(src.includes('780')&&src.includes('随机补给'));
    await snap('recipes');
    await page.keyboard.press('Space');await wait(selector=>!document.querySelector(selector).open,plate);
    await page.locator(recipe+'[data-material=parts] summary').evaluate(el=>el.click());
    assert((await page.locator(recipe+'[data-material=parts] .sources').innerText()).includes('拆解'));
    await resize(390,750);await snap('narrow');
    assert(await page.evaluate(()=>{const el=document.querySelector('#patrol-dialog');return el.scrollWidth<=el.clientWidth;}));
    await resize(1200,820);
    const demo=await page.evaluate(()=>{
      const real=account.inventory,copy=structuredClone(real),s=copy.hangar,gear=patrolCatalog.items.bastion;
      copy.parts=4;copy.coins=220;s.items.plate=1;s.items.alloy=1;
      const missing=()=>flightDeck.needs(gear,copy).map(n=>n.missing);
      const test=[missing()];s.fitted=['plate'];test.push(missing());s.items.plate++;test.push(missing());
      s.locked=['plate'];test.push(missing());s.locked=[];copy.coins=170;copy.parts=1;test.push(missing());return test;
    });
    assert.deepEqual(demo,[[0,0,0,0],[0,1,0,0],[0,0,0,0],[0,1,0,0],[0,0,3,50]]);
    await section('gear');
    const gearTab=page.locator('[data-market4=tab][data-item=gear]');
    assert.equal(await gearTab.getAttribute('aria-pressed'),'true');
    const row=page.locator('[data-gear-row=alloy][data-gear-side=spare]'),actions=row.locator('[data-market4=context]');
    assert.equal(await page.locator('#market4-menu').isVisible(),false);
    assert.equal(await row.locator('[data-market4=protect]').count(),0);
    const sort=page.locator('th:has([data-market4=sort][data-item=name])');
    await click('[data-market4=sort][data-item=name]');
    assert.equal(await sort.getAttribute('aria-sort'),'ascending');
    await actions.focus();await page.keyboard.press('Shift+F10');
    assert(await page.locator('#market4-menu').isVisible());
    assert.deepEqual(await page.locator('#market4-menu [role=menuitem]').evaluateAll(es=>es.map(e=>e.dataset.market4)),['toggle','protect','sell','recycle','compare']);
    await page.keyboard.press('Escape');assert(await page.locator('#market4-menu').isHidden());
    assert(await actions.evaluate(el=>document.activeElement===el));
    await row.click({button:'right'});await snap('warehouse-context');
    await click('#market4-menu [data-market4=protect][data-item=alloy]');
    await wait(()=>account.inventory.hangar.locked.includes('alloy')&&!account.inventoryPending);
    assert.equal(await sort.getAttribute('aria-sort'),'ascending');
    assert(await actions.evaluate(el=>document.activeElement===el));
    await resize(390,750);await snap('warehouse-narrow');
    assert(await page.evaluate(()=>document.querySelector('#patrol-dialog').scrollWidth<=document.querySelector('#patrol-dialog').clientWidth+1));
    await resize(1200,820);
    await section('recipes');assert.equal(await page.locator(alloy).getAttribute('data-state'),'short');
    assert((await page.locator(alloy+' summary').innerText()).includes('锁定'));
    console.log('PASS: unique catalog images, persistent daily offers, owned-only Hangar, recipes and materials, keyboard, lock and costs');
    await cmd('back');await click('#brief-nav [data-cmd=controls]');
    assert.equal(await page.locator('.guide-item .material').count(),40);await cmd('back');
    await click('#brief-nav [data-cmd=settings]');await click('[data-tab=hud]');
    assert.deepEqual(await scales(),[1,1,1]);
    await scale(.7,1.4,1.2);await cmd('hud-reset');assert.deepEqual(await scales(),[1,1,1]);
    await scale(1.25,.85,1.15);await snap('settings');await cmd('back');
    await page.evaluate(()=>ui.open('survival-prep'));
    await click('.field-guide summary');assert.equal(await page.locator('.field-guide .item-art').count(),9);await snap('prep');await cmd('back');
    await page.evaluate(()=>game.startRound({mode:'survival',insured:true,difficulty:'easy',loadout:{...loadout.starter,repairs:1}}));
    await wait(()=>game.playing&&!!game.run?.expedition);
    await page.evaluate(()=>{flightTick();game.present(.12);});
    await sleep(150);await checkPanels();await snap('survival');
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');await cmd('settings');await click('[data-tab=hud]');await scale(1.4,1.4,1.4);
    await cmd('back');await cmd('resume');await wait(()=>game.playing);
    await page.evaluate(()=>{
      const s=game.run.expedition;
      s.cargo=['alloy','plate','cell','parts','feeder','firechip'];s.choices=[{id:0},{id:3},{id:5}];
      selectCamera(2);game.present(.12);
    });
    assert.equal(await page.locator('#survival-cargo .item-art').count(),9);
    for(const [w,h] of [[1280,820],[800,560],[600,540],[390,760],[1080,690]]){
      await resize(w,h);await page.evaluate(()=>game.present(.12));await sleep(100);
      await snap('hud-'+w);await checkPanels();
    }
    await page.evaluate(()=>game.menu());assert(await page.evaluate(()=>!skybox.classList.contains('expedition')&&document.querySelector('.readout').parentNode===skybox));
    await click('#brief-nav [data-cmd=settings]');await click('[data-tab=hud]');await scale(1.25,.85,1.15);await cmd('back');
    assert(await page.evaluate(()=>account.flushPreferences()));await close();
    await open();await sign('deck_test');assert.deepEqual(await scales(),[1.25,.85,1.15]);
    await logout();await sign('deck_other',true);assert.deepEqual(await scales(),[1,1,1]);
    assert.deepEqual(errors,[]);console.log('PASS: reset, paused controls, 5 window sizes, cockpit, menu restore, restart and account isolation');
  }catch(err){console.error(err);if(page&&!page.isClosed())await snap('failure').catch(()=>{});throw err;}
  finally{if(app)await close();}
}
main().catch(()=>{process.exitCode=1;});