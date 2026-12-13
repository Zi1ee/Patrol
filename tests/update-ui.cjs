'use strict';
const {chromium}=require('playwright-core');
const {existsSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const browserPath=process.env.PATROL_CHROME||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(existsSync);
const url=pathToFileURL(resolve(__dirname,'../patrol.html')).href;
(async()=>{
  const browser=await chromium.launch({executablePath:browserPath,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error));
    await page.addInitScript(()=>{
      const base={phase:'idle',current:'3.0.0-preview.3',latest:'',progress:0,managed:true,trusted:true,reason:''};
      let current={...base},callback=()=>{};
      window.calls=[];
      window.pushUpdate=s=>{current={...base,...s};callback(current);return current;};
      window.patrolUpdates={
        state:async()=>current,subscribe(fn){callback=fn;return ()=>{callback=()=>{};};},
        check:async()=>(calls.push('check'),pushUpdate({phase:'available',latest:'3.0.0-preview.4'})),
        download:async()=>(calls.push('download'),pushUpdate({phase:'downloading',latest:'3.0.0-preview.4',progress:10})),
        cancel:async()=>(calls.push('cancel'),pushUpdate({phase:'available',latest:'3.0.0-preview.4',reason:'cancelled'})),
        install:async()=>(calls.push('install'),pushUpdate({phase:'installing',latest:'3.0.0-preview.4'})),
        releases:async()=>(calls.push('releases'),current)
      };
    });
    const shown=selector=>page.locator(selector).waitFor({state:'visible',timeout:5000});
    const hidden=selector=>page.locator(selector).waitFor({state:'hidden',timeout:5000});
    const push=s=>page.evaluate(s=>window.pushUpdate(s),s);
    const button=name=>page.locator('[data-update-action='+name+']');
    await page.goto(url);
    await page.waitForFunction('ready',null,{timeout:30000});
    const settings=page.locator('#brief-nav [data-cmd=settings]');
    const tab=page.locator('[data-tab=updates]');
    const badge='#home-update-badge';
    await hidden(badge);
    assert.equal(await settings.count(),1);
    assert.equal(await page.locator('#brief-nav button').last().getAttribute('data-cmd'),'settings');
    // This settings button can be offscreen in the scroller. Navigate with real key input.
    for(let n=0;n<8;n++) await page.keyboard.press('s');
    await page.keyboard.press('Enter');
    await tab.click();
    await shown('#desktop-updates[data-phase=idle]');
    await button('check').click();
    await shown('#desktop-updates[data-phase=available]');
    await shown(badge);
    await page.setViewportSize({width:800,height:580});
    assert.ok(await page.locator('#desktop-updates').evaluate(panel=>panel.scrollWidth<=panel.clientWidth));
    assert.equal(await button('install').count(),0);
    await button('download').click();
    await shown('#desktop-updates progress[value="10"]');
    await button('cancel').click();
    await shown('#desktop-updates[data-phase=available]');
    await push({phase:'ready',latest:'3.0.0-preview.4',progress:100});
    await button('install').click();
    await shown('#desktop-updates[data-phase=installing]');
    await page.keyboard.press('Escape');
    await shown('#desktop-updates[data-phase=installing]');
    assert.equal(await page.locator('[data-view=settings] [data-tab=flight]').isDisabled(),true);
    await push({phase:'error',reason:'save'});
    await shown('#desktop-updates[data-phase=error]');
    assert.equal(await page.locator('[data-view=settings] [data-tab=flight]').isDisabled(),false);
    await push({phase:'manual',managed:false,trusted:false,latest:'3.0.0-preview.4',reason:'portable'});
    await button('releases').click();
    assert.equal(await button('download').count(),0);
    assert.equal(await button('install').count(),0);
    await push({phase:'ready',managed:true,trusted:false,latest:'3.0.0-preview.4'});
    assert.equal(await button('install').count(),0);
    await push({phase:'error',reason:'offline'});
    await shown('#desktop-updates[data-phase=error]');
    assert.equal(await button('check').isEnabled(),true);
    await push({phase:'error',reason:'invalid',latest:'"><img id=bad>'});
    await shown('#desktop-updates[data-phase=error]');
    assert.equal(await page.locator('#bad').count(),0);
    assert.deepEqual(await page.evaluate(()=>window.calls),['check','download','cancel','install','releases']);
    await page.keyboard.press('Escape');
    await page.locator('#launch').click();
    await page.locator('[data-mode=free]').click();
    await page.locator('dialog [data-cmd=launch]').click();
    await page.waitForFunction('game.playing');
    await push({phase:'available',latest:'3.0.0-preview.4'});
    await hidden(badge);
    await page.keyboard.press('Escape');
    await page.locator('dialog [data-cmd=settings]').click();
    await hidden('#desktop-updates');
    assert.equal(await tab.count(),0);
    assert.equal(errors.length,0,errors.map(String).join('\n'));
    await page.close();

    const standalone=await browser.newPage();
    await standalone.goto(url);
    await standalone.waitForFunction('ready',null,{timeout:30000});
    await standalone.evaluate(()=>ui.open('settings'));
    assert.equal(await standalone.locator('[data-tab=updates]').count(),0);
    assert.equal(await standalone.locator(badge).isVisible(),false);
    console.log('Update UI: bridge-only badge and settings; explicit check/download/cancel/install; lock, failure recovery, manual fallback, untrusted state, no flight or browser controls.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
