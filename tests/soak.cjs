const {chromium}=require('playwright-core');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {existsSync}=require('node:fs');
const {writeFile,mkdir}=require('node:fs/promises');
const assert=require('node:assert/strict');

const root=resolve(__dirname,'..');
const result=join(root,'test-results');
const filename=process.env.PATROL_SOAK_BUILD||'Patrol.html';
const duration=Number(process.env.PATROL_SOAK_SECONDS||1800);
const chrome=process.env.PATROL_CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const flags=['--disable-renderer-backgrounding','--disable-background-timer-throttling','--enable-unsafe-swiftshader'];
if(process.env.PATROL_AMD_LUID) flags.push('--enable-gpu','--use-angle=d3d11','--use-adapter-luid='+process.env.PATROL_AMD_LUID);
const errors=[];
let browser;

async function main(){
  assert.ok(Number.isFinite(duration)&&duration>0);
  await mkdir(result,{recursive:true});
  browser=await chromium.launch({executablePath:chrome,headless:true,args:flags});
  const context=await browser.newContext({viewport:{width:1440,height:900},offline:true});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('crash',()=>errors.push('Browser page crashed'));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(pathToFileURL(join(root,'dist',filename)).href);
  await page.waitForFunction('ready',null,{timeout:20000});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.evaluate(()=>{
    options.day='cycle';options.weather='cycle';options.quality='auto';
    game.startRound({mode:'free',difficulty:'normal',enemies:true,count:5,seed:49911});
  });
  await page.waitForFunction('game.playing');
  const gpu=await page.evaluate(()=>gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL));
  const start=performance.now();
  const samples=[];let restarts=0,round=0,noted=0;
  let entropy=0x90b8aab1;
  function random(){entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;return entropy/2**32;}
  while(performance.now()-start<duration*1000){
    const wallSeconds=(performance.now()-start)/1000;
    const entropy=[random(),random(),random(),random()];
    const sample=await page.evaluate(({n,p,t})=>{
      if(game.playing){
        input.x=(p[0]-.5)*1.75; input.y=(p[1]-.49)*1.25;
        input.u=(input.x+1)*.5;input.v=(input.y+1)*.5;
        game.pointerGun=p[2]>.52;
        if(p[3]>.78) input.keys.add(options.keys.boost);else input.keys.delete(options.keys.boost);
        if(n%2===0) game.nextTarget();
        if(n%3===0) game.launch();
        if(n%4===0) requestRoll();
        if(n%6===0) selectCamera((cameraMode+1)%3);
      }
      const phase=(t%180)/180;
      options.quality=phase<.2?'low':phase<.55?'high':'auto';
      return {elapsed:t,phase:game.phase,fps:frameRate,width:world.width,height:world.height,quality:options.quality,
        mode:game.run?.config.mode,seconds:game.run?.time,actors:game.actors.length,particles:particles.length,
        projectiles:missiles.length+game.shots.length,wrecks:game.wrecks.length,gl:gl.getError(),
        finite:ship.p.every(Number.isFinite), states:game.run?.events};
    },{n:round++,p:entropy,t:wallSeconds});
    assert.ok(sample.finite&&sample.gl===0&&sample.actors<=12&&sample.projectiles<=212&&sample.particles<=360);
    assert.deepEqual(errors,[]);
    if(sample.phase==='end'||round%23===0){
      await page.evaluate(({seed,mode,foes})=>game.startRound({mode,difficulty:'hard',count:foes,enemies:true,seed}),
        {seed:49911+round,mode:round%4===0?'survival':'free',foes:round%5+3});
      await page.waitForFunction('game.playing');
      restarts++;
    }
    const metrics=(await cdp.send('Performance.getMetrics')).metrics;
    sample.heap=metrics.find(m=>m.name==='JSHeapUsedSize')?.value;
    sample.listeners=metrics.find(m=>m.name==='JSEventListeners')?.value;
    samples.push(sample);
    if(wallSeconds-noted>=30||samples.length===1){
      noted=wallSeconds;
      await save(false);console.log(JSON.stringify({elapsed:Math.round(wallSeconds),fps:Math.round(sample.fps),restarts,actors:sample.actors,heap:sample.heap}));
    }
    await page.waitForTimeout(4200);
  }
  await save(true);
  const mean=(quality)=>{
    const values=samples.filter(s=>s.quality===quality && (quality!=='low'||s.height<=196)).map(x=>x.fps);
    return values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null;
  };
  console.log(JSON.stringify({gpu,elapsed:Math.round((performance.now()-start)/1000),restarts,samples:samples.length,
    highFps:mean('high'),lowFps:mean('low'),errors}));
  async function save(complete){
    const payload={complete,gpu,duration,elapsed:(performance.now()-start)/1000,restarts,errors,samples};
    await writeFile(join(result,'soak.json'),JSON.stringify(payload,null,2));
  }
}
main().catch(e=>{console.error(e);console.error(errors);process.exitCode=1;}).finally(()=>browser?.close());
