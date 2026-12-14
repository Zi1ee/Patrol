const {chromium}=require('playwright-core');
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const executablePath=process.env.PATROL_CHROME||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'
].find(existsSync);

async function main(){
  const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:780}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve('dist/Patrol-3.html')).href);
    await page.waitForFunction(()=>ready);
    await page.evaluate(()=>{replay.manual=true;options.quality='low';});
    const start=async(config)=>{
      await page.evaluate(config=>game.startRound({seed:7341,...config}),config);
      await page.waitForFunction(()=>game.playing,null,{timeout:6000});
    };
    const tick=(commands)=>page.evaluate(commands=>{
      for(const [actions,count] of commands){
        const frame=actions.reduce((bits,action)=>bits|replay.queued(action),replay.idle);
        for(let i=0;i<count&&game.playing;i++) flightTick(frame);
      }
      const r=game.run;
      return {won:r.finish?.won,stars:r.finish?.stars,time:r.time,objective:r.campaign?.readout,phase:game.phase};
    },commands);
    const solutions=[
      [[[],380]],[[['up','left'],100]],[[['down'],145],[['boost'],120]],
      [[['camera','target'],1],[[],8],[['camera'],1],[[],70]],[[['cannon'],50]],
      null,[[['target'],1],[[],53],[['launch'],1],[[],65]]
    ];
    for(let i=1;i<=30;i++){
      await start({mode:'campaign',level:i,formal:true});
      const status=await tick(solutions[i-1]||[[[],12]]);
      if(solutions[i-1]) assert.ok(status.won,'level '+i+' '+JSON.stringify(status));
      assert.ok(status.objective,'no live objective at '+i);
    }
    console.log('30 campaign launches and live objectives, verified simulated controls for 1–5 and 7.');
    const regions=[];
    for(const region of ['lake','fjord','isles','lake']){
      await start({mode:'free',region});
      regions.push(await page.evaluate(()=>terrainData[14513]));
    }
    assert.equal(new Set(regions).size,3);assert.equal(regions[0],regions[3]);
    const terrain=await page.evaluate(()=>{
      for(let z=145;z<1000;z+=4)for(let x=50;x<975;x+=5){
        const y=Math.max(surface(x,z),surface(x,z-115))+9;
        if(surface(x,z-60)>y+20){
          ship.p=V(x,y,z);ship.yaw=0;ship.pitch=0;
          game.createActor('enemy',V(x,y,z-115),{dummy:true,hp:80});
          for(let i=0;i<15;i++) game.afterStep(1/60);
          return {target:!!game.run.gunTarget,ready:game.run.gunReady};
        }
      }
    });
    assert.deepEqual(terrain,{target:false,ready:false});
    await start({mode:'free',loadout:{aircraft:'guardian',fitted:['shield','ward','bumper','plate'],level:1,ammo:-1,missiles:-1}});
    const defense=await page.evaluate(()=>{
      const hp=ship.hp,r=game.run;
      const hit=kind=>game.hurt(ship,80,false,ship.p,kind);
      hit('collision');hit('missile');
      const one=hp-ship.hp;
      hit('missile');
      return {one,two:hp-ship.hp,shield:r.shield,bump:r.bumpShield,ward:r.ward,armor:r.build.armor};
    });
    assert.equal(defense.one,0);
    assert.ok(Math.abs(defense.two-56*(1-defense.armor))<.001,JSON.stringify(defense));
    assert.equal(defense.ward+defense.shield+defense.bump,0);
    console.log('Map restoration, obstructed target, armor, finite shield and one-use defenses passed.');
    for(const [lesson,command] of [[17,'photo'],[18,'skill'],[19,'repair'],[20,''],[21,'craft'],[22,''],[23,'upgrade1'],[24,'discard']]){
      await start({mode:'training',lesson,singleLesson:true});
      const status=await page.evaluate(command=>{
        for(let i=0;i<420&&game.playing;i++){
          if(i===1&&game.run.training===22) game.perform('extract');
          if(i===1&&command==='photo') game.command(command);
          if(i===(command==='craft'?163:13)&&command) game.command(command);
          flightTick();
        }
        return [game.phase,game.run.trainProgress];
      },command);
      assert.deepEqual(status,['end',1],'lesson '+lesson+' '+status);
    }
    const replayStates=[];
    for(const seed of [2855,5924,2855]){
      await start({mode:'survival',formal:true,insured:true,seed,difficulty:'easy'});
      const data=await tick([[['extract'],1600]]);
      assert.ok(data.won,JSON.stringify(data));
      replayStates.push(await page.evaluate(()=>[Array.from(terrainData.slice(42,70)),ship.p,survival.result(game.run)]));
    }
    assert.deepEqual(replayStates[0],replayStates[2]);
    assert.notDeepEqual(replayStates[0],replayStates[1]);
    await start({mode:'survival',formal:true,seed:634});
    const field=await page.evaluate(()=>{
      const r=game.run,s=r.expedition;
      for(let i=0;i<12;i++) survival.kill(r,{p:ship.p,params:{threat:0},team:'enemy'});
      r.kills=2;survival.tick(r,1/60);
      const bag=s.cargo.length,before=survival.choiceNames(s).length;
      survival.action(r,'upgrade1');
      s.exit={active:true,p:ship.p,closes:30,radius:70};s.hold=2.5;r.lastDamage=r.time;
      survival.tick(r,1/60);
      const hold=s.hold;
      s.cargo=['parts','parts','parts','bastion'];
      return [bag,before,s.upgrades,hold,survival.result(r).cargo];
    });
    assert.deepEqual(field,[10,3,1,0,{parts:2}]);
    await start({mode:'free'});
    assert.equal(await page.evaluate(()=>game.run.build.hp===100&&!game.run.expedition&&gl.getError()===0),true);
    assert.deepEqual(errors,[]);
    console.log('New lessons, seeded extraction, cargo limit, field improvement, release interruption and safety pocket passed.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
