'use strict';
// Isolated desktop regression. Usage: node tests/title-menu.cjs
// A unique temporary profile is essential: never launch against a live pilot database.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const exe=process.env.PATROL_TEST_EXE;
assert(exe&&fs.existsSync(exe),'Set PATROL_TEST_EXE to the isolated integrated Patrol 4 build');
const selectMode=require('./mode-select.cjs');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Patrol4-title-menu-test-'));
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
const snap=async name=>{
  await sleep(150);await page.screenshot({path:path.join(dir,'menu-'+name+'.png'),timeout:9000});
};
const group='#brief-nav ',active=group+'[aria-current=true]';
const at=()=>page.locator(active).evaluate(b=>b.dataset.cmd||b.id);
const key=k=>page.keyboard.press(k);
const wheel=async delta=>{
  await page.mouse.move(6,119);await page.mouse.wheel(0,delta);await sleep(120);
};
const cues=()=>page.evaluate(()=>window.moves);
async function main(){
 try{
  fs.mkdirSync(dir,{recursive:true});await open();
  assert(await page.locator('#pilot-name').isHidden());
  await page.focus('[name=username]');await key('w');await key('s');await wheel(120);
  assert.equal(await page.inputValue('[name=username]'),'ws');
  await sign('menu_pilot',true);
  if(await page.evaluate(()=>ui.view==='lessons'))await cmd('back');
  await wait(()=>!ui.view&&game.phase==='menu');
  await page.evaluate(()=>{options.quality='medium';game.adjustQuality(0);drawWorld();});
  await snap('start');
  assert.equal(await page.locator(active).count(),1,'No selected menu entry');
  const names=await page.locator(group+'button').evaluateAll(bs=>bs.map(b=>b.dataset.cmd||b.id));
  assert.deepEqual(names,['launch','lessons','hangar','account-warehouse','shop','achievements','stats','controls','perspective','menu-sound','settings']);
  assert.equal((await page.locator(group+'button').last().innerText()).trim(),'设置');
  console.log('Actual order:',(await page.locator(group+'button').allInnerTexts()).join(' > '));
  assert.equal(await at(),'launch');
  assert.deepEqual(await page.locator('#pilot-tools > button').evaluateAll(bs=>bs.map(b=>b.id)),['pilot-coins','pilot-diamonds','pilot-mail','pilot-name']);
  assert.deepEqual(await page.locator('#pilot-name > span').evaluateAll(bs=>bs.map(b=>b.textContent)),['Lv.1','menu_pilot']);
  assert(await page.locator('#pilot-coins').getAttribute('aria-label').then(s=>s.includes('3000')));
  assert(await page.locator('.bottom').isHidden()&&await page.locator('.views').isHidden());
  assert((await page.locator('#pilot-card').innerText()).includes('雀鹰'));
  const cdp=await page.context().newCDPSession(page);
  async function resize(width,height){
    await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await sleep(140);await page.evaluate(()=>drawWorld());await snap(String(width));
    const layout=await page.evaluate(()=>{
      const inside=s=>{const r=document.querySelector(s).getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;};
      const frame=document.querySelector('#brief-nav'),r=frame.getBoundingClientRect(),b=frame.querySelector('[aria-current=true]').getBoundingClientRect();
      return {within:['.brand','.launch h1','#pilot-card','#brief-nav','#pilot-tools'].every(inside),
        left:r.left<innerWidth*.21,bottom:r.bottom>innerHeight*.74,scroll:frame.scrollHeight>frame.clientHeight,
        active:b.top>=r.top-1&&b.bottom<r.bottom+1,clean:!scrollX&&!scrollY&&frame.scrollWidth<=frame.clientWidth+1};
    });
    assert(Object.values(layout).every(Boolean),width+' '+JSON.stringify(layout));
  }
  for(const dims of [[1366,768],[1024,576],[390,720],[700,360],[1280,800]])await resize(...dims);
  await page.evaluate(()=>{options.quality='low';game.adjustQuality(0);});
  const pilot=page.locator('button#pilot-name[data-cmd=account]');
  assert.equal(await pilot.count(),1);
  assert.equal(await page.locator('#brief-nav [data-cmd=account]').count(),0);
  await pilot.click();await wait(()=>ui.view==='account');
  assert((await page.locator('#dialog-title').innerText()).includes('飞行员资料'));
  await key('Escape');await wait(()=>!ui.view);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'pilot-name');
  await key('Enter');await wait(()=>ui.view==='account');
  await cmd('back');await wait(()=>!ui.view);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'pilot-name');
  assert.equal(await at(),'launch');
  console.log('PASS: ordered wallet/mail/name tools, profile click/Enter and focus restoration.');
  for(const [button,view] of [['#pilot-coins','coins'],['#pilot-diamonds','diamonds'],['#pilot-mail','mailbox']]){
    await page.locator(button).press('Enter');await wait(v=>ui.view===v,view);
    if(view!=='mailbox')assert.equal(await page.locator('.currency-columns li').count(),5);
    else assert(await page.locator('.pilot-mailbox').isVisible());
    await key('Escape');await wait(()=>!ui.view);
    assert.equal(await page.evaluate(()=>document.activeElement.id),button.slice(1));
  }
  await page.locator('#home-down').click();assert.equal(await at(),names[1]);
  await page.locator('#home-up').click();assert.equal(await at(),'launch');
  await page.evaluate(()=>{
    window.moves=0;const real=game.playCue;
    game.playCue=function(type,...args){if(type==='cursor')window.moves++;return real(type,...args);};
  });
  await key('w');await wheel(-120);assert.equal(await at(),'launch');
  await key('s');assert.equal(await at(),names[1]);
  await key('Enter');await wait(n=>ui.view===n,names[1]);
  await key('s');await wheel(-120);assert.equal(await at(),names[1]);await key('Escape');await wait(()=>!ui.view);
  await wheel(120);assert.equal(await at(),names[2]);
  await wheel(-120);assert.equal(await at(),names[1]);
  assert.equal(await cues(),0);
  await page.locator(group+'[data-cmd=menu-sound]').click();
  await wait(()=>!options.muted&&sound.enabled&&sound.audio.state==='running');
  await page.evaluate(()=>{
    window.tones=0;const context=sound.audio,osc=context.createOscillator.bind(context);
    context.createOscillator=()=>{window.tones++;return osc();};
  });
  const start=await cues(),index=names.indexOf('menu-sound');
  for(let i=index;i<names.length-1;i++)await key('s');
  await key('s');await wheel(120);assert.equal(await at(),'settings');await snap('end');
  assert.equal(await cues(),start+names.length-index-1);
  assert.equal(await page.evaluate(()=>window.tones),names.length-index-1);
  await key('Enter');await wait(()=>ui.view==='settings');await key('Escape');await wait(()=>!ui.view);
  await wheel(-120);assert.equal(await at(),'menu-sound');
  await wheel(120);assert.equal(await at(),'settings');await wheel(-120);assert.equal(await at(),'menu-sound');
  const before=await cues();await key('w');await key('s');assert.equal(await cues(),before+2);
  for(let i=0;i<names.length;i++)await key('w');
  assert.equal(await at(),'launch');const high=await cues();await wheel(-120);assert.equal(await cues(),high);
  await key('Enter');await wait(()=>ui.view==='setup');await snap('carousel-wide');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:720,deviceScaleFactor:1,mobile:false});
  const cards=[];
  for(const [i,mode] of ['free','dogfight','campaign','survival'].entries()){
    assert.equal(await page.locator('.mode-card').getAttribute('data-open-mode'),mode);
    const bg=await page.locator('.mode-carousel').evaluate(e=>e.style.getPropertyValue('--mode-background'));
    assert(bg.includes('data:image/svg+xml'));cards.push(bg);
    assert(await page.locator('.mode-card').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;}));
    if(i===0)await snap('carousel-narrow');
    if(i===1)await page.locator('[data-mode-step="1"]').click();else await key('d');
  }
  assert.equal(new Set(cards).size,4);assert.equal(await page.locator('.mode-card').getAttribute('data-open-mode'),'free');
  await key('a');assert.equal(await page.locator('.mode-card').getAttribute('data-open-mode'),'survival');
  await page.locator('.mode-card').click();await wait(()=>ui.view==='mode-rules');
  assert((await page.locator('.mode-rules').innerText()).includes('2.5'));
  await key('Escape');await wait(()=>ui.view==='setup');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.openMode),'survival');
  await key('Escape');await wait(()=>!ui.view);
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  for(const action of ['hangar','account-warehouse','shop','controls','stats','achievements','settings','lessons']){
    await page.locator(group+'[data-cmd='+action+']').click();await wait(n=>ui.view===n,action);
    assert.equal(await at(),action);
    if(action==='settings'){
      await click('[data-tab=audio]');await click('[data-opt=muted]');await wait(()=>options.muted);
    }
    await key('Escape');await wait(()=>!ui.view);
  }
  const quiet=await cues();await key('s');await wheel(120);assert.equal(await cues(),quiet);
  await page.locator(group+'[data-cmd=perspective]').click();await wait(()=>ui.view==='perspective');
  await click('[data-start-view="0"]');await wait(()=>ui.view==='setup');
  await selectMode(page,'free');await cmd('launch');await wait(()=>game.playing);
  assert.equal(await page.evaluate(()=>cameraMode),0);
  assert(await page.locator('.bottom').isVisible()&&await page.locator('.views').isVisible()&&await page.locator('#sound').isVisible());
  await page.keyboard.down('w');assert(await page.evaluate(()=>input.keys.has('KeyW')));await page.keyboard.up('w');
  assert.equal(await cues(),quiet);
  await key('Escape');await wait(()=>ui.view==='pause');await cmd('menu');await wait(()=>!ui.view&&!game.run);
  assert.equal(await at(),'launch');assert(await page.locator('.bottom').isHidden());
  await page.locator('#pilot-name').click();await cmd('account-logout');
  await wait(()=>!account.profile&&ui.view==='account');
  assert(await page.locator('#pilot-name').isHidden());
  assert.deepEqual(errors,[]);
  console.log('PASS: menu routes, login, W/S, Enter, click, wheel, bounds, actual audio oscillator, mute, 5 layouts, flight controls and return.');
 }catch(err){if(page&&!page.isClosed())await snap('failure').catch(()=>{});throw err;}
 finally{if(app)await close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
