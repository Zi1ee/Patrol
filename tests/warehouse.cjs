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
  await page.evaluate(()=>{replay.manual=true;options.quality='low';game.startRound({mode:'survival',formal:true,insured:true,
    loadout:{...loadout.starter,ammo:140,missiles:4,repairs:1},difficulty:'easy',seed:849});});
  await page.waitForFunction(()=>game.playing);
  assert.equal(await page.evaluate(()=>survival.rules.cargo),10);
  const pickups=await page.evaluate(()=>{
    const r=game.run,s=r.expedition;
    const add=(item,count=1)=>{
      s.drops.push({p:[...ship.p],item,count,active:true,expires:r.time+3,radius:18});
      flightTick();game.present(.12);
      return [s.hint,document.querySelector('#survival-cargo').textContent];
    };
    const first=add('alloy'),second=add('plate');add('cell');add('parts',7);
    const atFull=add('thruster');
    return {first,second,atFull,size:s.cargo.length,left:s.drops.length};
  });
  assert(pickups.first[1].includes('重装防御系统')&&pickups.first[1].includes('装甲板'));
  assert(pickups.second[1].includes('可合成'));assert.equal(pickups.size,10);assert.equal(pickups.left,1);
  await key('b');await page.waitForFunction(()=>game.phase==='paused'&&ui.view==='warehouse');
  const frozen=await page.evaluate(()=>[game.run.time,clock,game.run.expedition.credits]);
  await page.evaluate(()=>{replay.manual=false;});await page.waitForTimeout(360);
  assert.deepEqual(await page.evaluate(()=>[game.run.time,clock,game.run.expedition.credits]),frozen);
  await page.evaluate(()=>{replay.manual=true;});
  const command=async k=>{await click('[data-bay-action="'+k+'"]');await click('[data-bay-confirm]');};
  await click('[data-bay-slot="1"]');
  await page.screenshot({path:path.join(dir,'bay-gear.png')});
  await command(-5);assert.equal(await page.evaluate(()=>game.run.expedition.capacity),14);
  await command(-11);assert.equal(await page.evaluate(()=>game.run.expedition.ranks[1]),1);
  await click('[data-bay-action="-31"]');await click('[data-bay-cancel]');
  assert.equal(await page.evaluate(()=>game.run.expedition.cargo[1]),'plate');
  await command(-31);assert.equal(await page.evaluate(()=>game.run.expedition.cargo[1]),'cell');
  assert.equal(await page.evaluate(()=>game.run.expedition.cargo[0]),'alloy');
  await page.setViewportSize({width:730,height:480});
  await click('[data-bay-tab="shop"]');await page.screenshot({path:path.join(dir,'bay-shop.png')});
  assert(await page.evaluate(()=>document.querySelector('#patrol-dialog').scrollWidth<=document.querySelector('#patrol-dialog').clientWidth+1));
  const before=await page.evaluate(()=>game.run.expedition.credits);
  await command(-1);assert.equal(await page.evaluate(()=>game.run.ammo),200);
  assert.equal(await page.evaluate(()=>game.run.expedition.credits),before-15);
  await key('Escape');await page.waitForFunction(()=>ui.view==='pause');
  await click('[data-cmd=warehouse]');assert.equal(await page.evaluate(()=>game.run.expedition.credits),before-15);
  await key('b');await page.waitForFunction(()=>game.playing);
  const picked=await page.evaluate(()=>{flightTick();return game.run.expedition.cargo.includes('thruster');});assert(picked);
  console.log('PASS full crate retained, 10 cargo, B pause frozen, specific upgrade/drop, confirmation, wallet, narrow layout.');
  const checked=await page.evaluate(()=>{
    const r=game.run,s=r.expedition;
    game.togglePause();s.credits=900;
    const buy=n=>fieldBay.submit(r,n);
    const bounded=[-5,-1,-2,-3,-4].map(id=>{
      for(let i=0;i<20&&buy(id);i++);
      const old=s.credits;return !buy(id)&&s.credits===old;
    });
    const cap=s.capacity,health=r.repairs;
    const count=r.trace.length;
    s.credits=0;r.ammo=2;const empty=!buy(-1)&&s.credits===0&&r.ammo===2&&count===r.trace.length;
    const invalid=[0,-9,-281,-99,1.2,NaN].every(k=>!buy(k));
    return {bounded,cap,health,empty,invalid,operationCount:r.trace.filter(v=>v[0]<0&&v[1]===0).length};
  });
  assert(checked.bounded.every(Boolean)&&checked.cap===18&&checked.health===4&&checked.empty&&checked.invalid&&checked.operationCount>4);
  console.log('PASS all shop and capacity caps, no charges for rejected actions, replay commands with zero simulation time.');
  await page.evaluate(()=>{game.menu();game.startRound({mode:'survival',insured:true,difficulty:'easy',formal:true,seed:138,
    loadout:{...loadout.starter,ammo:0,missiles:0,repairs:0}});});
  await page.waitForFunction(()=>game.playing);
  const result=await page.evaluate(()=>{
    const r=game.run,s=r.expedition;
    // Remain in the field instead of extracting early. Use only normal in-game controls.
    let peak=0;const samples=[];
    for(let frame=0;frame<60*205&&game.playing;frame++){
      if(frame===60*130){game.togglePause();fieldBay.submit(r,-5);game.togglePause();}
      if(frame<60*187&&frame%60===0&&ship.alive){
         if(ship.hp<78&&r.repairs)game.perform('repair');
         if(s.stars&&game.enemies().length){if(!r.target?.alive)game.perform('target');game.perform('discard');}
         if((s.stars<1||!r.repairs)&&s.credits>35){
           game.togglePause();if(s.stars<1)fieldBay.submit(r,-4);if(!r.repairs)fieldBay.submit(r,-3);game.togglePause();
         }
      }
      // Keep Q held for the fourth gate. Stop purchasing before that gate
      // so the fixture is not tied to one pre-balance store opening frame.
      if(frame===60*187) game.perform('extract');
      if(frame>=60*187&&s.inExit) game.perform('brake');
      flightTick();game.release('repair');game.release('target');game.release('discard');
      peak=Math.max(peak,game.enemies().length);
      if([0,59,117,175].includes(frame/60))samples.push({wave:r.wave,time:r.time,turn:r.build.turn,ammo:r.ammo,kits:r.repairs,reserve:r.reserve,credits:s.credits});
    }
    return {samples,peak,report:survival.result(r),
      tape:{level:0,insured:r.config.insured,seed:r.config.seed,loadout:r.config.loadout,trace:r.trace}};
  });
  console.log('Progression snapshot',JSON.stringify(result.samples),result.report);
  assert(result.samples.length===4&&result.samples[2].turn>result.samples[0].turn&&result.samples[2].reserve>0&&result.samples[2].kits>0&&result.peak<=3);
  assert.equal(result.report.capacity,14);
  assert.equal(result.report.extracted,true);
  const count=Object.values(result.report.cargo).reduce((a,b)=>a+b,0);
  assert(count>6);
  // Replay the complete recording using the same standalone verifier as Java.
  const build=require('node:crypto').createHash('sha256')
    .update(require('node:fs').readFileSync(path.resolve(__dirname,'../dist/Patrol-3.html'))).digest('hex');
  const proof=JSON.parse(require('node:child_process').execFileSync(process.execPath,
    [path.resolve(__dirname,'../scripts/verify-flight.cjs')],{input:JSON.stringify({...result.tape,build}),encoding:'utf8',timeout:30000}));
  assert.equal(proof.valid,true);assert.deepEqual(proof.survival,result.report);
  console.log('PASS: independently reproduced',proof.frames,'ticks and',count,'items, including mid-flight expansion.');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
