const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

const chrome=process.env.PATROL_CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const args=['--enable-unsafe-swiftshader'];
if(process.env.PATROL_AMD_LUID) args.push('--enable-gpu','--use-angle=d3d11','--use-adapter-luid='+process.env.PATROL_AMD_LUID);
const file=pathToFileURL(resolve(__dirname,'../dist/Patrol.html')).href;

async function main(){
  const browser=await chromium.launch({executablePath:chrome,headless:true,args});
  try{
    const context=await browser.newContext({offline:true,viewport:{width:1280,height:720}});
    await context.addInitScript(()=>{
      for(const key of ['getItem','setItem']) Storage.prototype[key]=()=>{throw new DOMException('Blocked for fallback test','SecurityError');};
    });
    const page=await context.newPage(), errors=[], remote=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('request',r=>{if(r.url().startsWith('http'))remote.push(r.url());});
    await page.goto(file);
    await page.waitForFunction('ready');
    const routeResults=[];
    for(const id of ['patrol','time']){
      await page.evaluate(mission=>game.startRound({mode:'dogfight',difficulty:'normal',count:2,mission,seed:83721}),id);
      await page.waitForFunction('game.playing');
      const outcome=await page.evaluate(()=>{
        for(let i=0;i<60*68&&game.playing;i++){
          const goal=game.goals[game.run.currentMission.stage];
          const [dx,dy,dz]=sub(goal.p,ship.p);
          const yaw=Math.atan2(dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));
          input.x=clamp(nearAngle(ship.yaw,yaw)*2.15,-1,1);
          input.y=-clamp(pitch/.36,-1,1);
          clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
        }
        return {time:game.run.time,passed:game.run.currentMission.stage,won:game.run.finish?.won,hp:ship.hp};
      });
      routeResults.push({id,...outcome});
      assert.equal(outcome.won,true);
    }
    const adaptive=await page.evaluate(()=>{
      options.quality='high';game.adjustQuality(0);
      options.quality='auto';game.adjustQuality(0);
      const initial=resolution;
      frameRate=25;
      for(let i=0;i<18;i++)game.adjustQuality(.1);
      const lower=resolution;
      frameRate=73;
      for(let i=0;i<132;i++)game.adjustQuality(.1);
      return {initial,lower,recovered:resolution,savedMissions:store.get('stats').missions,gl:gl.getError()};
    });
    assert.ok(adaptive.lower<adaptive.initial&&adaptive.recovered>adaptive.lower);
    assert.equal(adaptive.savedMissions,2);
    assert.equal(adaptive.gl,0);

    await page.evaluate(()=>game.startRound({mode:'free',difficulty:'normal',enemies:false,seed:72383}));
    await page.waitForFunction('game.playing');
    const randomRun=await page.evaluate(()=>{
      const steps=60*420;
      let seed=237917, min=Infinity, reduced=0, impacts=0, max=0;
      const visited=new WeakSet();
      function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;}
      for(let i=0;i<steps;i++){
        if(i%61===0){
          input.x=rnd()*2-1;input.y=rnd()*2-1;
          input.u=(input.x+1)*.5;input.v=(input.y+1)*.5;
          if(rnd()>.68)input.keys.add(options.keys.boost);else input.keys.delete(options.keys.boost);
          game.pointerGun=rnd()>.64;
        }
        if(i%260===0)game.launch();
        if(i%437===0)requestRoll();
        if(i%547===0)selectCamera((cameraMode+1)%3);
        clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
        camera=cameraAt(STEP);
        for(const m of marks)if(!visited.has(m)){visited.add(m);impacts++;}
        min=Math.min(min,ship.p[1]-surface(ship.p[0],ship.p[2]));
        max=Math.max(max,particles.length+missiles.length+game.shots.length);
        if(ship.low) reduced++;
        if(!ship.p.every(Number.isFinite)||!camera.p.every(Number.isFinite)||!camera.f.every(Number.isFinite)) throw Error('Nonfinite aircraft or camera');
      }
      return {seconds:Math.round(game.run.time),minClearance:min,terrainWarnings:reduced,impacts,peakEffects:max};
    });
    assert.equal(randomRun.seconds,420);
    assert.ok(randomRun.minClearance>=4.49&&randomRun.impacts>0);

    await page.evaluate(()=>game.startRound({mode:'dogfight',difficulty:'easy',count:1,seed:27262}));
    await page.waitForFunction('game.playing');
    const ai=await page.evaluate(()=>{
      const actor=game.enemies()[0];
      actor.recheck=0;
      game.hurt(actor,actor.hp*.83,false);
      clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
      const leaving=actor.state;
      actor.stateAge=4.45;actor.recheck=0;
      clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
      return {leaving,state:actor.state,clearance:actor.p[1]-surface(actor.p[0],actor.p[2])};
    });
    assert.equal(ai.leaving,'RETREAT');assert.equal(ai.state,'REGROUP');
    assert.ok(ai.clearance>=3.79);
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log(JSON.stringify({routeResults,adaptive,randomRun,ai,remoteRequests:remote.length,errors},null,2));
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
