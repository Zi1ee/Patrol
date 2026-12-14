'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright-core');
(async()=>{
const executablePath=process.env.PATROL_CHROME||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(fs.existsSync);
const b=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await b.newPage({offline:true,viewport:{width:1280,height:760}});
 const errors=[];page.on('pageerror',x=>errors.push(x.message));
 await page.goto(pathToFileURL(path.resolve('patrol.html')).href);await page.waitForFunction(()=>ready);
 await page.evaluate(()=>{replay.manual=true;options.quality='low';});
 async function start(cfg){await page.evaluate(cfg=>game.startRound({seed:521,...cfg}),cfg);await page.waitForFunction(()=>game.playing);}
 async function tick(n){return page.evaluate(n=>{for(let i=0;i<n&&game.playing;i++)flightTick();if(game.playing)game.present(.15);return [ship.throttle,ship.speed,game.phase];},n);}
 await start({mode:'free'});
 await tick(45);
 const bounds=await page.locator('#skybox').boundingBox();
 const camBefore=await page.evaluate(()=>cameraMode);
 await page.mouse.move(bounds.x+bounds.width*.58,bounds.y+bounds.height*.48);await page.mouse.down();
 await tick(15);await page.mouse.up();
 await page.mouse.click(bounds.x+bounds.width*.58,bounds.y+bounds.height*.48,{button:'right'});
 assert.deepEqual(await page.evaluate(()=>[input.keys.size,input.axisX,input.axisY,document.pointerLockElement]),[0,0,0,null]);
 assert.equal(await page.evaluate(()=>cameraMode),camBefore);
 const speed=(await tick(30))[1];
 await page.keyboard.down('e');const held=await tick(90);assert(held[0]<.23&&held[1]<speed-1,JSON.stringify(held));
 await page.keyboard.up('e');assert((await tick(90))[0]>.48);
 await page.keyboard.press('Space');assert.notEqual(await page.evaluate(()=>cameraMode),camBefore);
 console.log('PASS actual keyboard brake and camera; pointer does not affect flight.');
 await start({mode:'training',lesson:4,singleLesson:true});await page.keyboard.down('e');await tick(90);await page.keyboard.up('e');assert.equal(await page.evaluate(()=>game.run.finish?.won),true);
 await start({mode:'training',lesson:13,singleLesson:true});await page.keyboard.down('AltLeft');await tick(3);await page.keyboard.up('AltLeft');assert.equal(await page.evaluate(()=>game.run.finish?.won),true);
 console.log('PASS Academy brake and keyboard look lessons retain their original course IDs.');
 await start({mode:'survival',insured:true,formal:true,difficulty:'easy'});
 await page.keyboard.down('e');await tick(40);await page.keyboard.up('e');await tick(10);
 const good=await page.evaluate(()=>game.run.trace[0][0]);
 assert(await page.evaluate(frame=>!!(frame&replay.bit('brake'))&&replay.valid(frame)&&!replay.valid(frame^1<<20)&&!replay.valid(frame|replay.bit('reserved')),good));
 console.log('PASS actual key press is encoded as deterministic brake; pointer/removed-control frames rejected.');
 assert.deepEqual(errors,[]);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});