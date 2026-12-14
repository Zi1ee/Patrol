'use strict';
// Isolated desktop regression. Usage: node tests/hangar-preview.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const exe=process.env.PATROL_TEST_EXE||path.resolve(__dirname,'../dist/desktop/Patrol-3-Hangar/Patrol 3.exe');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol3-hangar-preview-test-'));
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
const dir=path.resolve(__dirname,'../test-results');
const snap=async(name)=>page.locator('#aircraft-preview').screenshot({path:path.join(dir,'hangar-'+name+'.png'),timeout:8000});
const shot=async()=>page.locator('#aircraft-preview').evaluate(el=>el.toDataURL());
async function main(){
  try{
    await open();await sign('hangar_test',true);
    if(await page.evaluate(()=>ui.view==='lessons'))await cmd('back');
    await page.locator('#brief-nav [data-cmd=hangar]').click({timeout:8000});
    assert.deepEqual(await page.locator('[data-aircraft]').evaluateAll(els=>els.map(el=>el.dataset.aircraft)),['sparrow']);
    // In-memory visual catalog fixture, not an account purchase or persisted write.
    const authored=await page.evaluate(()=>{const ids=Object.keys(patrolCatalog.aircraft);account.inventory.hangar.aircraft=Object.fromEntries(ids.map(id=>[id,1]));ui.redraw();return ids;});
    fs.mkdirSync(dir,{recursive:true});
    const choices=await page.locator('[data-aircraft]').evaluateAll(els=>els.map(el=>el.dataset.aircraft));
    const previews=new Set(),models=new Set();
    for(const id of choices){
      const button=page.locator('[data-aircraft="'+id+'"]');
      await button.click({timeout:8000});
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      const hash=await shot();previews.add(hash);
      if(await page.locator('#aircraft-preview').getAttribute('data-aircraft-id')===id)models.add(id);
      if(id==='titan')await snap(models.size?'titan':'before');
    }
    console.log('Aircraft:',choices.length,'distinct right canvases:',previews.size,'ID matches:',models.size);
    assert.deepEqual(choices,authored);assert.equal(previews.size,choices.length);assert.equal(models.size,choices.length);
    const base=await shot();
    await click('[data-preview=right]');assert.notEqual((await shot())===base,true);
    await click('[data-preview=left]');assert((await shot())===base);
    await click('[data-preview=zoom]');assert((await shot())!==base);
    await click('[data-preview=zoom]');assert((await shot())===base);
    const skins=await page.locator('#skin-picker option').evaluateAll(els=>els.map(el=>el.value));
    const paints=new Set();
    for(const skin of skins){
      await page.locator('#skin-picker').selectOption(skin);
      paints.add(await shot());
      if(skin==='forest')await snap('forest');
    }
    assert.equal(skins.length,1+await page.evaluate(()=>Object.keys(loadout.skins).length));assert.equal(paints.size,skins.length);
    await page.locator('#skin-picker').selectOption('default');assert((await shot())===base);
    await page.locator('[data-aircraft=phoenix]').click({timeout:8000});await snap('phoenix');
    await page.locator('[data-aircraft=titan]').click({timeout:8000});assert((await shot())===base);
    await page.screenshot({path:path.join(dir,'hangar-final.png'),timeout:8000});
    assert.equal(await page.evaluate(()=>account.inventory.hangar.active),'sparrow');
    assert.equal(await page.evaluate(()=>account.inventory.hangar.skin),'default');
    assert.deepEqual(errors,[]);console.log('PASS: all planes, 6 skins, rotate, zoom, reselection, inventory unchanged');
  }finally{if(app)await close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});