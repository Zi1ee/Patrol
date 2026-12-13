'use strict';
// Isolated desktop regression. Usage: node tests/academy-progress.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const exe=process.env.PATROL_TEST_EXE||path.resolve(__dirname,'../dist/desktop/Patrol-3/Patrol 3.exe');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol3-academy-test-'));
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
  await click('#brief-nav [data-cmd=account]');
  await cmd('account-logout');
  await wait(()=>!account.profile&&ui.view==='account');
}
async function readyAt(index){
  await wait(i=>game.playing&&game.run?.training===i,index);
  await tick();
}
async function tick(n=1){
  return page.evaluate(count=>{
    for(let i=0;i<count&&game.playing;i++) flightTick();
    game.present(.11);
    if(!Number.isFinite(game.run.trainProgress)) throw Error('Invalid lesson progress');
    return game.run.training;
  },n);
}
async function key(code){await page.keyboard.press(code);return tick();}
async function keys(){
  return page.locator('#lesson-keys kbd').allTextContents();
}
const saved=()=>page.evaluate(()=>tutorial.saves());
const server=()=>page.evaluate(async()=>(await account.request('/profile')).preferences?.tutorial);
async function main(){
  try{
    await open();await sign('academy_a',true);
    // Simulate an existing player with the first eight lessons, and a hidden radar preference.
    await page.evaluate(()=>{
      options.radar=false;store.set('options',options);
      store.set('tutorial3',{completed:tutorial.steps.slice(0,8).map(step=>step.id),next:8});
    });
    await cmd('course');await readyAt(8);
    assert.deepEqual(await keys(),['Space']);
    await key('Space');assert.equal(await key('Space'),9);
    assert.deepEqual(await keys(),['G','G','Tab']);
    assert.equal(await page.evaluate(()=>game.run.trainProgress),0);
    assert.equal(await page.evaluate(()=>game.run.radar&&!options.radar),true);
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');
    await cmd('restart');await readyAt(9);
    assert.deepEqual(await keys(),['G','G','Tab']);
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');
    await cmd('menu');await click('#brief-nav [data-cmd=lessons]');
    assert.equal(await page.locator('[data-lesson][aria-pressed=true]').getAttribute('data-lesson'),'9');
    await cmd('course-start');await readyAt(0);
    assert.equal((await saved()).next,9);
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');
    await cmd('menu');await click('#brief-nav [data-cmd=lessons]');await cmd('course');await readyAt(9);
    await key('g');assert.deepEqual(await keys(),['G','Tab']);
    await key('g');assert.deepEqual(await keys(),['Tab']);
    assert.equal(await page.evaluate(()=>Promise.all([account.flushPreferences(),account.flushPreferences()]).then(v=>v.every(Boolean))),true);
    assert.equal((await server()).next,9);
    console.log('PASS 9 to 10, live lesson hints, retry current, replay from 1, resume 10, saved preference');
    // Delay the real database write, then close as soon as lesson 10 finishes.
    await page.route('**/api/account/preferences',async route=>{
      await sleep(700);await route.continue().catch(()=>{});
    });
    assert.equal(await key('Tab'),10);
    await close();
    await open();await sign('academy_a');
    assert.equal((await saved()).next,10);
    assert.equal((await server()).next,10);
    assert.equal(await page.evaluate(()=>options.radar),false);
    await click('#brief-nav [data-cmd=lessons]');await cmd('course');await readyAt(10);
    console.log('PASS delayed write + immediate quit -> fresh server + same account resumes lesson 11');
    await logout();await sign('academy_b',true);
    assert.deepEqual(await saved(),{next:0,completed:[]});
    await cmd('course');await readyAt(0);
    assert.equal(await page.evaluate(()=>account.flushPreferences()),true);
    await page.route('**/api/account/preferences',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
    assert.equal(await tick(250),1);
    await wait(()=>document.querySelector('[data-save-state=compact]').textContent.length>0);
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');
    await page.unroute('**/api/account/preferences');
    await Promise.all([
      page.waitForResponse(r=>r.url().endsWith('/api/account/preferences')&&r.status()===204),
      cmd('save-retry')
    ]);
    await wait(()=>document.querySelector('[data-save-state=full]')?.textContent===textFor('Saved to this account','已保存到当前账号'));
    assert.equal((await server()).next,1);
    await logout();await sign('academy_a');assert.equal((await saved()).next,10);
    await logout();await sign('academy_b');assert.equal((await saved()).next,1);
    console.log('PASS interrupted write -> retry, logout, login, account isolation in both directions');
    await page.evaluate(()=>game.startRound({mode:'training',lesson:15}));await readyAt(15);
    await page.keyboard.press('m');await wait(()=>ui.view==='map');await cmd('resume');assert.equal(await tick(),16);
    await page.keyboard.press('Escape');await wait(()=>ui.view==='pause');await cmd('resume');assert.equal(await tick(),17);
    await key('p');assert.equal(await key('p'),18);
    assert.equal(await page.evaluate(()=>account.flushPreferences()),true);
    const completed=(await server()).completed;
    for(const id of ['map','pause','photo']) assert.ok(completed.includes(id));
    // Verify every lesson can present its first frame, including data imported from an older profile.
    const count=await page.evaluate(()=>{
      game.menu();return tutorial.steps.length;
    });
    for(let index=0;index<count;index++){
      await page.evaluate(lesson=>game.startRound({mode:'training',lesson,singleLesson:true}),index);
      await readyAt(index);
      assert.equal(await page.evaluate(()=>Number.isFinite(document.querySelector('#lesson-meter').value)),true);
    }
    await page.evaluate(()=>{
      game.menu();changeBinding(options.keys,'radar','KeyQ');changeBinding(options.keys,'target','KeyT');
      game.startRound({mode:'training',lesson:9,singleLesson:true});
    });
    await readyAt(9);assert.deepEqual(await keys(),['Q','Q','T']);
    await key('q');await key('q');await key('t');assert.equal(await page.evaluate(()=>game.phase),'end');
    assert.deepEqual(errors,[]);
    console.log('PASS 16-18 progress, all '+count+' lesson first frames, custom radar/target bindings, zero page errors');
  }finally{if(app)await close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
