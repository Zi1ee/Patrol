const {chromium}=require('playwright-core');
const {existsSync}=require('node:fs');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

const root=resolve(__dirname,'..');
const executablePath=process.env.PATROL_CHROME||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'
].find(existsSync);
const output=resolve(root,'docs/screenshots/3.0');
const screenshots=process.argv.includes('--screens');

async function main(){
  const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',error=>{console.error(error);errors.push(error.message);});
  page.on('console',msg=>{if(msg.type()==='error') console.error(msg.text());});
  const check=(predicate,arg)=>page.waitForFunction(predicate,arg,{timeout:10000});
  const snap=async name=>{if(screenshots) await page.screenshot({path:resolve(output,name+'.png')});};
  try{
    if(screenshots) await mkdir(output,{recursive:true});
    await page.goto(pathToFileURL(resolve(root,'dist/Patrol-3.html')).href);
    await check(()=>ready);
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN');
    await page.locator('#brief-nav [data-cmd=lessons]').click();
    await snap('academy');

    async function lesson(index,action='practice'){
      await page.evaluate(()=>game.menu());
      await page.locator('#brief-nav [data-cmd=lessons]').click();
      await page.locator('[data-lesson="'+index+'"]').click();
      await page.locator('[data-cmd="'+action+'"]').click();
      await check(()=>game.playing);
    }

    await lesson(1);
    await page.keyboard.down('a');
    await check(()=>game.run.practice.left>.26);
    await page.keyboard.up('a');
    assert.equal(await page.evaluate(()=>game.phase),'playing');
    await page.keyboard.down('d');
    await check(()=>game.phase==='end'&&tutorial.saves().completed.includes('turn'));
    await page.keyboard.up('d');

    await lesson(11,'demonstrate');
    await check(()=>game.phase==='end');
    assert.equal(await page.evaluate(()=>game.run.kills),1);
    assert.ok(!await page.evaluate(()=>tutorial.saves().completed.includes('gun')));
    await lesson(11);
    await check(()=>game.run.gunReady&&document.pointerLockElement===skybox);
    await check(()=>document.querySelector('#air-target').dataset.locked==='true');
    await page.waitForTimeout(270);
    const overlay=await page.evaluate(()=>{
      const pixels=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
      let solid=0;
      for(let i=3;i<pixels.length;i+=4) if(pixels[i]>200) solid++;
      return solid/(pixels.length/4);
    });
    assert.ok(overlay<.08,'HUD covers too much of the flight scene: '+overlay);
    await snap('cannon-lock');
    await page.mouse.down();
    await check(()=>game.phase==='end'&&tutorial.saves().completed.includes('gun'));
    await page.mouse.up();
    assert.equal(await page.evaluate(()=>game.run.ammo),256);
    assert.equal(await page.evaluate(()=>game.run.damage),29);
    await snap('lesson-complete');

    await lesson(12);
    await page.keyboard.press('Tab');
    await check(()=>game.run.lockConfirmed);
    await page.mouse.click(640,400,{button:'right'});
    await check(()=>game.phase==='end'&&tutorial.saves().completed.includes('missile'));

    await page.reload();
    await check(()=>ready);
    assert.deepEqual(await page.evaluate(()=>tutorial.saves().completed),['turn','gun','missile']);
    await page.locator('#brief-nav [data-cmd=settings]').click();
    await page.locator('[data-tab=controls]').click();
    await page.locator('[data-bind=left]').click();
    await page.keyboard.press('KeyQ');
    await lesson(1);
    await check(()=>document.querySelector('#lesson-keys').textContent.includes('Q'));
    await page.keyboard.down('q');
    await check(()=>game.run.practice.left>.25);
    await page.keyboard.up('q');

    await page.evaluate(()=>game.startRound({mode:'free'}));
    await check(()=>game.playing&&game.run.config.mode==='free');
    for(const [test,angle,range,team] of [
      ['in cone',13,125,'enemy'],['outside cone',16,125,'enemy'],['out of range',0,185,'enemy'],['friendly',0,90,'friend']
    ]){
      await page.evaluate(({angle,range,team})=>{
        game.actors.length=0;
        const yaw=ship.yaw+angle*Math.PI/180;
        game.createActor(team,add(ship.p,mul(frameAxes(yaw,0,0).f,range)),{dummy:true,hp:50});
      },{angle,range,team});
      await page.waitForTimeout(270);
      assert.equal(await page.evaluate(()=>game.run.gunReady),test==='in cone',test);
    }
    assert.equal(await page.evaluate(()=>gl.getError()),0);
    assert.deepEqual(errors,[]);
    console.log('3.0 academy, real maneuvers, demos, actual missile and cannon hits, rebind, persistence, and cone boundaries passed.');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
