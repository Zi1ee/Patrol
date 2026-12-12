const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

const chrome=process.env.PATROL_CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const args=['--enable-unsafe-swiftshader'];
if(process.env.PATROL_AMD_LUID) args.push('--enable-gpu','--use-angle=d3d11','--use-adapter-luid='+process.env.PATROL_AMD_LUID);

async function main(){
  const b=await chromium.launch({executablePath:chrome,headless:true,args});
  try{
    const context=await b.newContext({viewport:{width:1280,height:720},offline:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    await page.goto(pathToFileURL(resolve(__dirname,'../dist/Patrol.html')).href);
    await page.waitForFunction('ready');
    const client=await context.newCDPSession(page);
    await client.send('HeapProfiler.enable');
    await client.send('Performance.enable');

    async function prepare(seed){
      await page.evaluate(n=>game.startRound({mode:'dogfight',difficulty:'ace',count:8,seed:n}),seed);
      await page.waitForFunction('game.playing');
      const fresh=await page.evaluate(()=>({actors:game.actors.length,bullets:game.shots.length,missiles:missiles.length,wrecks:game.wrecks.length}));
      assert.deepEqual(fresh,{actors:8,bullets:0,missiles:0,wrecks:0});
      await page.evaluate(()=>{
        input.active=true;input.x=input.y=0;game.pointerGun=true;game.nextTarget();game.launch();
        for(let i=0;i<80;i++){
          clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
        }
        game.pointerGun=false;
        if(game.enemies().length) game.hurt(game.enemies()[0],108,false);
      });
    }
    async function snapshot(restarts){
      await page.evaluate(()=>game.menu());
      await client.send('HeapProfiler.collectGarbage');
      const metrics=(await client.send('Performance.getMetrics')).metrics;
      return {restarts,heapBytes:metrics.find(m=>m.name==='JSHeapUsedSize').value,
        listeners:metrics.find(m=>m.name==='JSEventListeners').value,nodes:metrics.find(m=>m.name==='Nodes').value};
    }
    for(let i=0;i<12;i++) await prepare(i+1);
    const samples=[await snapshot(0)];
    for(let i=1;i<=100;i++){
      await prepare(i+300);
      if(i%25===0) samples.push(await snapshot(i));
    }
    assert.ok(samples.every(s=>s.listeners===samples[0].listeners));
    assert.ok(samples.at(-1).heapBytes-samples[0].heapBytes<1024*1024,
      'Live heap grew by more than 1 MiB after garbage collection');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browserErrors:errors,samples},null,2));
  }finally{await b.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
