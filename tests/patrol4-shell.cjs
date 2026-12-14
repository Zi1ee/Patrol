'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const shots=path.resolve(__dirname,'../test-results/patrol4-shell');fs.mkdirSync(shots,{recursive:true});
const executablePath=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(fs.existsSync);
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1152,height:740}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../patrol.html')).href);
  await page.waitForFunction(()=>ready);
  await page.evaluate(()=>{
    account.profile={username:'pilot_demo',level:4,coins:1240,diamonds:50,xp:1500};
    account.inventory={coins:1240,diamonds:50,hangar:{active:'sparrow',aircraft:{sparrow:1},items:{},fitted:[]}};
    window.mailReads=0;const m={id:'notes-v4',title:'Patrol 4.0',body:'本次更新加入仓库与商店。',read:false,kind:'release',level:null};
    account.request=async(p,opt={})=>{
      if(p==='/mailbox'&&opt.method!=='PUT')return {messages:[{...m}],unread:m.read?0:1};
      if(p==='/mailbox/notes-v4/read'&&opt.method==='PUT'){m.read=true;mailReads++;return null;}
      throw Error('Unexpected fixture endpoint '+p);
    };
    ui.refresh();
  });
  assert.deepEqual(await page.locator('#pilot-tools > button').evaluateAll(b=>b.map(x=>x.dataset.cmd)),['coins','diamonds','mailbox','account']);
  assert.deepEqual(await page.locator('#pilot-name span').allTextContents(),['Lv.4','pilot_demo']);
  await page.locator('#pilot-coins').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>ui.view==='coins');
  assert((await page.locator('.currency-guide').innerText()).includes('获得途径'));
  await page.keyboard.press('Escape');
  await page.locator('#pilot-mail').click();
  await page.waitForFunction(()=>ui.view==='mailbox'&&!!document.querySelector('[data-mail-id]'));
  await page.locator('[data-mail-id=notes-v4]').click();
  assert((await page.locator('.mail-reader').innerText()).includes('本次更新'));
  await page.screenshot({path:path.join(shots,'mailbox.png')});
  await page.waitForFunction(()=>window.mailReads===1);
  await page.locator('[data-mail-id=notes-v4]').click();
  assert.equal(await page.evaluate(()=>window.mailReads),1);
  await page.keyboard.press('Escape');
  await page.locator('#launch').click();
  assert(await page.locator('.mode-card[data-open-mode=free]').isVisible());
  const freeArt=await page.locator('.mode-carousel').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
  assert(freeArt.includes('data:image/svg+xml'),'Free card must paint its illustration');
  await page.screenshot({path:path.join(shots,'modes.png')});
  await page.keyboard.press('d');assert(await page.locator('.mode-card[data-open-mode=dogfight]').isVisible());
  await page.keyboard.press('ArrowRight');assert(await page.locator('.mode-card[data-open-mode=campaign]').isVisible());
  assert.notEqual(await page.locator('.mode-carousel').evaluate(el=>getComputedStyle(el,'::before').backgroundImage),freeArt);
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>ui.view==='mode-rules');
  assert((await page.locator('.mode-rules').innerText()).includes('章节'));
  await page.keyboard.press('Escape');assert(await page.locator('.mode-card[data-open-mode=campaign]').isVisible());
  await page.setViewportSize({width:390,height:680});
  for(const selector of ['#pilot-tools','.mode-carousel','#patrol-dialog']){
    assert(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector);
  }
  await page.keyboard.press('Escape');
  assert(await page.locator('#pilot-tools').evaluate(el=>el.getBoundingClientRect().right<innerWidth));
  await page.screenshot({path:path.join(shots,'menu-narrow.png')});
  await page.locator('#pilot-mail').focus();
  await page.evaluate(()=>{window.userChoice='pending';pilotDialogs.confirm({title:'确认',body:'保留原文件？',destructive:true}).then(v=>window.userChoice=v);});
  assert(await page.locator('#pilot-prompt[open]').isVisible());
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.promptAnswer),'no');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.userChoice===false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'pilot-mail');
  assert.deepEqual(errors,[]);
  console.log('PASS Patrol 4 pilot strip, live currency help, mailbox idempotency, mode carousel, styled focus and narrow layout.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});