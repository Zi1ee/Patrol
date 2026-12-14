'use strict';
// Browser-only, isolated local simulation. No account or network access required.
const {chromium}=require('playwright-core');
const {existsSync,mkdirSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const chrome=process.env.PATROL_CHROME||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(existsSync);
const dir=path.join(__dirname,'../test-results');mkdirSync(dir,{recursive:true});
async function main(){
 const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:760}});
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('Page error:',e.message);});
  await page.goto(pathToFileURL(path.join(__dirname,'../patrol.html')).href);
  await page.waitForFunction(()=>ready);
  const click=s=>page.locator(s).last().click({timeout:5000}),key=k=>page.keyboard.press(k);
  await page.evaluate(()=>{replay.manual=true;options.quality='low';});
  const begin=async (exercise=false,demo=false)=>{
    await page.evaluate(({exercise,demo})=>{
      game.startRound(exercise?{mode:'training',lesson:22,singleLesson:true,seed:521,demo}:
        {mode:'survival',formal:true,insured:true,seed:521,difficulty:'easy'});
    },{exercise,demo});
    await page.waitForFunction(()=>game.playing);
    await page.evaluate(()=>{
      for(let n=0;n<1550&&game.playing&&!game.run.expedition.inExit;n++)flightTick();
      if(!game.run.expedition.inExit)throw Error('EXIT never reached');
    });
  };
  const tick=n=>page.evaluate(n=>{
    for(let i=0;i<n&&game.playing;i++)flightTick();
    if(game.playing)game.present(.16);
    const r=game.run,s=r.expedition;
    return [s.hold,s.extracted,r.finish?.won??null,ship.alive];
  },n);
  const down=()=>page.keyboard.down('q'),up=()=>page.keyboard.up('q');
  await begin();assert.deepEqual(await tick(160),[0,false,null,true]);
  await begin();await down();await tick(60);
  const meter=page.locator('#exit-progress');
  assert(await meter.isVisible());assert((await meter.innerText()).includes('Q'));
  assert(Math.abs((await meter.locator('progress').evaluate(el=>el.value))-.4)<.0001);
  await page.screenshot({path:path.join(dir,'bay-exit.png')});
  await up();assert.equal((await tick(0))[0],0);await down();assert.equal((await tick(1))[0],0);
  await tick(12);
  await page.evaluate(()=>{game.run.expedition.exit.p[1]+=200;});
  assert.deepEqual(await tick(1),[0,false,null,true]);assert(!await meter.isVisible());await up();
  await begin();await down();await tick(37);await key('b');await up();
  assert.equal(await page.evaluate(()=>game.run.expedition.hold),0);await key('b');
  assert.deepEqual(await tick(1),[0,false,null,true]);
  await begin();await down();
  const first=await tick(149);assert(first[0]>2.48&&first[0]<2.5&&!first[1]);
  assert(await page.evaluate(()=>{const hp=ship.hp;game.hurt(ship,5,false);return ship.alive&&ship.hp<hp;}));
  assert.deepEqual(await tick(1),[2.5,true,true,true]);await up();
  await begin();await down();await tick(149);await page.evaluate(()=>game.hurt(ship,999,false));
  const lost=await tick(240);assert.deepEqual(lost.slice(1),[false,false,false]);await up();
  console.log('PASS 150 held frames, visible meter, no passive extraction, release, leave, pause, nonfatal hit, death on final tick.');
  await page.evaluate(()=>changeBinding(options.keys,'extract','KeyE'));
  await begin(true);await down();assert.equal((await tick(12))[0],0);await up();
  assert((await meter.innerText()).includes('E'));
  await page.keyboard.down('e');assert.deepEqual(await tick(150),[2.5,true,true,true]);await page.keyboard.up('e');
  await begin(true,true);assert.equal((await tick(152))[1],true);
  assert.deepEqual(errors,[]);
  console.log('PASS remapped academy extraction key, label and demonstration.');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
