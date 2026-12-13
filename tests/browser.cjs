const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

const root=resolve(__dirname,'..');
const out=join(root,'docs','screenshots','2.0');
const chrome=process.env.PATROL_CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe',
 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const flags=['--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader'];
if(process.env.PATROL_AMD_LUID) flags.push('--enable-gpu','--use-angle=d3d11','--use-adapter-luid='+process.env.PATROL_AMD_LUID);
const previewOnly=process.argv.includes('--preview');
const noScreens=process.argv.includes('--no-screens');
const errors=[];
let browser,page,context;

async function evaluate(source,arg){return page.evaluate(source,arg);}
async function until(source,timeout=9000){await page.waitForFunction(source,null,{timeout});}
async function snap(name){
  if(!noScreens) await page.screenshot({path:join(out,name+'.png'),animations:'disabled'});
}
async function start(mode,config={}){
  if(await evaluate(()=>Boolean(game.run))) await evaluate(()=>game.menu());
  await page.locator('#launch').click();
  await page.locator('[data-mode="'+mode+'"]').click();
  if(config.difficulty) await page.locator('[data-cfg=difficulty]').selectOption(config.difficulty);
  if(mode==='dogfight' && await page.locator('[data-cfg=mission]').count()) await page.locator('[data-cfg=mission]').selectOption(config.mission||'');
  if(config.enemies) await page.locator('[data-cfg=enemies]').check();
  if(config.count) await page.locator('[data-cfg=count]').selectOption(String(config.count));
  await page.locator('[data-cmd=launch]').click();
  await until("game.playing && game.run.config.mode==='"+mode+"'");
}
async function view(mode){
  if(await evaluate(()=>document.pointerLockElement===skybox)){
    const current=await evaluate(()=>cameraMode);
    for(let i=0;i<(mode-current+3)%3;i++) await page.keyboard.press('Space');
  }else await page.locator('[data-camera="'+mode+'"]').click();
  await until('cameraMode==='+mode+' && blendTime>=1 && (cameraMode!==2||cockpitOpacity>.94)');
}
async function center(){await page.mouse.move(720,447);}
async function fireMissile(){await page.mouse.click(720,447,{button:'right'});}
async function sideClick(cdp,button,x=720,y=447){
  await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button,buttons:button==='back'?8:16,x,y,clickCount:1});
  await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button,buttons:0,x,y,clickCount:1});
}
function addErrorListeners(p){
  p.on('pageerror',error=>errors.push(error.stack||String(error)));
  p.on('console',message=>{if(message.type()==='error') errors.push(message.text());});
}
const glState=()=>({error:gl.getError(),renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),resolution:world.height,fps:Math.round(frameRate)});

async function extended(file){
  for(const mission of ['patrol','time','intercept','escort','defense','strike']){
    await start('dogfight',{difficulty:'normal',mission});
    await until("game.run.currentMission?.data.id==='"+mission+"'");
    const info=await evaluate(()=>({kind:game.run.currentMission.data.kind,objects:game.run.currentMission.objects.length,goals:game.goals.length,actors:game.actors.length}));
    assert.ok(info.goals>0);
    switch(mission){
      case 'patrol':
      case 'time':
        for(let i=0;i<(mission==='patrol'?3:5);i++){
          await evaluate(index=>{ship.p=[...game.goals[index].p];},i);
          await until('game.run.currentMission.stage>='+Number(i+1));
        }
        break;
      case 'intercept':
        await evaluate(()=>game.hurt(game.run.currentMission.asset,300,false));
        break;
      case 'escort':
        assert.ok(info.actors>=3);
        await evaluate(()=>{const m=game.run.currentMission;m.asset.p=[...m.marker.p];});
        break;
      case 'defense':
        assert.ok(info.objects===1);
        await evaluate(()=>{for(const a of game.enemies())game.hurt(a,200,false);});
        await until('game.run.currentMission.stage===1 && game.enemies().length===3',9000);
        await evaluate(()=>{for(const a of game.enemies())game.hurt(a,200,false);});
        break;
      case 'strike':
        await evaluate(()=>game.hurt(game.run.currentMission.asset,300,false));
        await until('game.run.currentMission.stage===1');
        await evaluate(()=>{ship.p=[...game.run.currentMission.marker.p];});
        break;
    }
    await until("game.phase==='end' && game.run.finish.won");
  }
  assert.ok(await evaluate(()=>stats.missions===6 && stats.rating>0));
  console.log('Six mission outcomes and rewards passed');
  await start('dogfight',{mission:'escort'});
  await evaluate(()=>game.hurt(game.run.currentMission.asset,300,false));
  await until("game.phase==='end' && !game.run.finish.won");
  await start('dogfight',{mission:'time'});
  await evaluate(()=>{game.run.time=game.run.currentMission.data.time+1;});
  await until("game.phase==='end' && !game.run.finish.won");
  await start('free');
  await center();
  await snap('05-sunset-lake');
  await evaluate(()=>{
    const site=game.sites[0];ship.p=add(site.p,V(0,12,0));ship.hp=57;ship.fuel=41;game.run.ammo=101;game.run.reserve=3;game.run.hasFuel=true;
  });
  await until('game.run.refuelling');
  await until('ship.fuel>45 && ship.hp>59 && game.run.ammo>110 && game.run.reserve>3.4');
  await evaluate(()=>{wingTrails.forEach(t=>{t.length=0;});particles.length=0;ship.p=V(518,34.7,795);ship.yaw=.39;ship.pitch=0;input.x=input.y=0;});
  await page.waitForTimeout(220);
  await snap('06-cloud-crossing');
  await evaluate(()=>{wingTrails.forEach(t=>{t.length=0;});particles.length=0;ship.p=V(501,7.6,823);ship.yaw=.03;ship.pitch=0;input.x=input.y=0;});
  await until("ship.clearance<9.8 && particles.some(p=>p.style==='spray')");
  await snap('07-water-skimming');

  await page.keyboard.press('Escape');await until("game.phase==='paused'");
  await page.locator('#patrol-dialog [data-cmd=settings]').click();
  await page.locator('[data-tab=graphics]').click();
  await page.locator('[data-opt=day]').selectOption('night');
  await page.locator('[data-opt=quality]').selectOption('fullhd');
  await until('resolution===1080 && world.height===1080 && panel.height===1080');
  const viewport=page.viewportSize();
  await page.setViewportSize({width:1920,height:900});
  await until('world.width>2560 && world.height===1080 && panel.height===1080');
  await page.setViewportSize(viewport);
  await page.locator('[data-opt=quality]').selectOption('low');
  await until('resolution===196 && world.height===196');
  await page.locator('[data-opt=weather]').selectOption('storm');
  await page.locator('[data-opt=debug]').check();
  await page.locator('[data-tab=audio]').click();
  await page.locator('[data-opt=muted]').uncheck();await until("sound.audio.state==='running'");
  await page.locator('[data-opt=muted]').check();
  await page.locator('[data-tab=controls]').click();
  const desktopInput=await context.newCDPSession(page);
  await page.locator('[data-bind=cannon]').click();
  const bindBox=await page.locator('[data-bind=cannon]').boundingBox();
  const bindAt=[bindBox.x+bindBox.width/2,bindBox.y+bindBox.height/2];
  await page.mouse.click(...bindAt,{button:'right'});
  await until("options.keys.cannon==='Mouse2' && options.keys.launch==='Mouse0'");
  await page.locator('[data-bind=cannon]').click();
  await page.mouse.click(...bindAt);
  await until("options.keys.cannon==='Mouse0' && options.keys.launch==='Mouse2'");
  await page.locator('[data-bind=roll]').click();
  await sideClick(desktopInput,'back',...bindAt);
  await until("options.keys.roll==='Mouse3'");
  await page.locator('[data-bind=gear]').click();
  await sideClick(desktopInput,'forward',...bindAt);
  await until("options.keys.gear==='Mouse4'");
  await page.locator('[data-bind=cannon]').click();
  await page.keyboard.press('KeyC');await until("options.keys.cannon==='KeyC'");
  await page.locator('[data-tab=flight]').click();
  await page.locator('[data-opt=language]').selectOption('zh');
  assert.equal(await page.locator('#dialog-title').textContent(),'设置');
  await page.locator('[data-opt=flight]').selectOption('advanced');
  await page.locator('[data-opt=protect]').uncheck();
  await evaluate(()=>{ui.close();game.togglePause();wingTrails.forEach(t=>{t.length=0;});particles.length=0;ship.p=V(484,65,844);ship.yaw=.01;ship.pitch=0;});
  await until('patrolWorld.env.night>.9 && patrolWorld.env.rain>.9');
  await snap('night-storm');
  await evaluate(()=>{options.weather='clear';options.quality='high';options.debug=false;});
  await until("patrolWorld.env.rain===0 && world.height===QUALITY.high && panel.height===QUALITY.high");
  await page.waitForTimeout(220);await snap('14-night-flight');
  await evaluate(()=>{ship.p=V(484,1,840);ship.pitch=-.3;});
  await until("game.phase==='end' && !game.run.finish.won");
  const saved=await evaluate(()=>store.get('stats').missions);
  await context.setOffline(true);
  await page.reload();
  await until('ready');
  assert.equal(await evaluate(()=>stats.missions),saved);
  assert.equal(await evaluate(()=>options.language),'zh');
  assert.equal(await evaluate(()=>options.flight),'advanced');
  assert.equal(await evaluate(()=>options.keys.cannon),'KeyC');
  assert.equal(await evaluate(()=>options.keys.roll),'Mouse3');
  assert.equal(await evaluate(()=>options.keys.gear),'Mouse4');
  assert.ok(await evaluate(()=>stats.achievements.includes('flight')));
  await start('free');
  await until('game.run.time>.15');
  await evaluate(()=>{history.pushState({},'', '#before-flight');history.pushState({},'', '#in-flight');});
  await sideClick(desktopInput,'back');await until('ship.rollRemaining>0');
  await sideClick(desktopInput,'forward');await until('ship.gearDown');
  assert.equal(await evaluate(()=>location.hash),'#in-flight');
  await page.keyboard.press('Escape');await until("game.phase==='paused'");
  await page.locator('#patrol-dialog [data-cmd=settings]').click();
  await page.locator('[data-tab=controls]').click();
  await page.locator('[data-bind=boost]').click();
  await page.keyboard.press('Escape');
  assert.equal(await evaluate(()=>options.keys.boost),'ControlLeft');
  await page.locator('[data-cmd=resetkeys]').click();
  assert.ok(await evaluate(()=>Object.keys(DEFAULT_KEYS).every(action=>options.keys[action]===DEFAULT_KEYS[action])));
  await evaluate(()=>{ui.close();game.togglePause();});
  console.log('P1/P2, settings, and offline reload passed',await evaluate(glState));

  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const desktop=page;
  page=await mobile.newPage();addErrorListeners(page);
  await page.goto(file);await until('ready');
  await start('free');
  assert.ok(await page.locator('[data-action=target]').isVisible());
  const cdp=await mobile.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:174,y:383,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:237,y:352,id:1}]});
  await until('input.touchId!==null && input.x>.25');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until('input.touchId===null && input.x===0');
  await page.locator('[data-action=fire]').tap();await until('game.run.reserve===15');
  await page.locator('[data-action=cannon]').tap();await until('game.run.ammo<260');
  await view(2);await page.locator('#compact-avionics').click();
  await until('!document.querySelector("#engine-scope").hidden');
  await snap('mobile-cockpit');
  assert.ok(await evaluate(()=>document.documentElement.scrollWidth===window.innerWidth));
  await mobile.close();page=desktop;

  await page.evaluate(()=>{options.flight='arcade';options.quality='auto';options.language='en';});
  await start('free',{enemies:true,count:4,difficulty:'ace'});
  const randomRun=await evaluate(()=>{
    let seed=416731,seconds=0,peak=0,minClear=Infinity;
    const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
    for(let i=0;i<60*420;i++){
      if(!game.playing)break;
      if(i%95===0){
        input.x=rnd()*2-1;input.y=rnd()*1.8-.9;
        input.u=(input.x+1)*.5;input.v=(input.y+1)*.5;
        if(rnd()>.6)input.keys.add(options.keys.boost);else input.keys.delete(options.keys.boost);
        game.pointerGun=rnd()>.56;
      }
      if(i%172===0)game.nextTarget();
      if(i%248===0)game.launch();
      if(i%441===0)selectCamera((cameraMode+1)%3);
      clock+=STEP;game.beforeStep(STEP);stepFlight(STEP);updateEffects(STEP);game.afterStep(STEP);
      seconds+=STEP;
      minClear=Math.min(minClear,ship.p[1]-surface(ship.p[0],ship.p[2]));
      peak=Math.max(peak,game.actors.length+particles.length+missiles.length+game.shots.length);
      if(!ship.p.every(Number.isFinite)||missiles.length>32||particles.length>360||game.shots.length>180) throw Error('Invalid world state');
    }
    return {seconds:Math.round(seconds),peak,minClear,states:game.run.events,kills:game.run.kills};
  });
  assert.ok(randomRun.minClear>=4.49||!await evaluate(()=>ship.alive));
  for(let i=0;i<10;i++){
    await evaluate(()=>game.restart());
    await until('game.playing && game.run.time<.25');
    assert.ok(await evaluate(()=>missiles.length===0&&game.shots.length===0&&game.wrecks.length===0&&game.actors.length===4));
  }
  console.log('Touch, randomized inputs, and 10 sequential restarts passed',randomRun,await evaluate(glState));
}

async function main(){
  await fs.mkdir(out,{recursive:true});
  browser=await chromium.launch({executablePath:chrome,headless:true,args:flags});
  context=await browser.newContext({viewport:{width:1440,height:900}});
  page=await context.newPage();
  addErrorListeners(page);
  const file=pathToFileURL(join(root,previewOnly?'patrol.html':'dist/Patrol.html')).href;
  await page.goto(file);
  await until('ready || !document.querySelector("#error").hidden',18000);
  assert.equal(await evaluate(()=>ready),true,errors.join('\n'));
  assert.equal(await evaluate(()=>getComputedStyle(document.documentElement).overscrollBehaviorX),'none');
  assert.equal(await page.locator('[data-control=launch] kbd').textContent(),'RMB');
  assert.equal(await page.locator('[data-control=cannon] kbd').textContent(),'LMB');
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await snap('01-main-menu');
  await start('free');
  await until('document.pointerLockElement===skybox');
  assert.equal(await evaluate(()=>getComputedStyle(skybox).cursor),'none');
  await center();
  await until('game.run.time>.35');
  const heading=await evaluate(()=>ship.yaw);
  const planeForward=await evaluate(()=>[ship.yaw,ship.pitch]);
  await page.mouse.move(1160,350,{steps:5});
  await page.waitForTimeout(100);
  assert.ok(await evaluate(([yaw,pitch])=>ship.yaw===yaw&&Math.abs(ship.pitch-pitch)<.04,planeForward));
  const forward=await evaluate(()=>camera.f);
  await page.keyboard.down('AltLeft');
  await page.mouse.move(300,540,{steps:4});
  await page.waitForFunction(f=>game.looking&&dot(camera.f,f)<.96,forward);
  assert.equal(await evaluate(()=>ship.yaw),heading);
  await page.keyboard.up('AltLeft');
  await page.keyboard.down('d');await until('ship.yaw>.08');await page.keyboard.up('d');
  const throttle=await evaluate(()=>ship.throttle);
  await page.keyboard.down('1');await until('ship.throttle>.53');await page.keyboard.up('1');
  assert.ok(await evaluate(()=>ship.throttle)>throttle);
  await snap('03-chase');
  await view(0);await snap('02-overhead');
  await view(2);await snap('04-cockpit');
  await view(1);await center();
  await page.keyboard.press('r');
  await until('ship.rollRemaining>0');
  await page.keyboard.down('ControlLeft');await until('ship.boost');
  await page.keyboard.down('w');await until('input.axisY===1 && ship.boost');await page.keyboard.up('w');
  await snap('08-afterburner');
  await page.mouse.down({button:'left'});
  await until('game.run.ammo<258 && ship.boost');
  await page.mouse.down({button:'right'});
  await until('missiles.length>0 && game.run.reserve===15 && ship.boost');
  await snap('10-missile-launch');
  await page.mouse.up({button:'right'});await page.mouse.up({button:'left'});
  await page.keyboard.up('ControlLeft');
  const remaining=await evaluate(()=>game.run.ammo);
  await until('engineSlots.every(x=>x===0)');
  assert.equal(await evaluate(()=>game.run.ammo),remaining);
  await page.keyboard.press('g');await until('!options.radar');
  await page.keyboard.press('g');await until('options.radar');
  await page.keyboard.press('Escape');await until("game.phase==='paused'");
  await until('document.pointerLockElement===null');
  assert.notEqual(await page.locator('[data-cmd=resume]').evaluate(button=>getComputedStyle(button).cursor),'none');
  const pauseTime=await evaluate(()=>game.run.time);
  await page.waitForTimeout(250);
  assert.equal(await evaluate(()=>game.run.time),pauseTime);
  await page.locator('[data-cmd=map]').click();await until("ui.view==='map'");
  assert.ok(await page.locator('#tactical-map').isVisible());
  await page.locator('[data-cmd=resume]').click();await until('game.playing');
  await until('document.pointerLockElement===skybox');
  await start('dogfight',{count:2,difficulty:'easy'});
  await until("game.actors.length===2 && (game.run.events.SEARCH||0)>0");
  await page.keyboard.press('Tab');await until('Boolean(game.run.target)');
  await snap('09-dogfight');
  await evaluate(()=>{
    input.x=input.y=0;ship.pitch=0;ship.bank=0;
    const a=game.run.target;
    a.drone=true;a.speed=25;a.yaw=ship.yaw;a.p=add(ship.p,mul(frameAxes(ship.yaw,0,0).f,80));a.home=add(a.p,V(0,0,-70));a.hp=30;
  });
  await until('game.run.lockConfirmed',5000);
  await until('document.querySelector("#air-target").dataset.locked==="true"');
  await snap('12-radar-lock');
  await fireMissile();
  await until('game.run.hits>0',6500);
  await until('game.run.kills===1');
  await snap('11-airburst');
  await evaluate(()=>game.hurt(ship,Math.max(1,ship.hp-32),false));await until('ship.hp<=32');
  await page.waitForTimeout(330);await snap('13-damage');
  await evaluate(()=>{for(const a of game.enemies()) game.hurt(a,200,false);});
  await until("game.phase==='end' && game.run.finish.won");await snap('15-victory');
  await page.locator('[data-cmd=restart]').click();
  await until('game.playing && game.run.kills===0 && game.run.ammo===260 && game.run.taken===0');
  await evaluate(()=>game.hurt(ship,120,false));
  await until("game.phase==='end' && !game.run.finish.won");await snap('16-defeat');
  await page.locator('[data-cmd=menu]').click();await until("game.phase==='menu'");
  await start('training');await page.keyboard.down('a');
  await until('game.run.training===1');await page.keyboard.up('a');
  await page.keyboard.press('Space');await until('game.run.training===2');
  await page.keyboard.down('ControlLeft');await until('game.run.training>=3');await page.keyboard.up('ControlLeft');
  await until('game.enemies().length===1');
  await center();
  await evaluate(()=>{
    const a=game.enemies()[0];a.p=add(ship.p,mul(frameAxes(ship.yaw,0,0).f,95));
    a.home=add(a.p,V(0,0,-40));a.yaw=ship.yaw;a.hp=30;
  });
  await page.keyboard.press('Tab');await until('game.run.training===4',6500);
  await page.mouse.click(720,447);await fireMissile();await until('game.run.training>=5');
  await until("game.phase==='end' && game.run.finish.won",7000);
  await start('survival',{difficulty:'easy'});
  await until('game.run.wave===1 && game.enemies().length>=2');
  await evaluate(()=>{for(const a of game.enemies())game.hurt(a,200,false);});
  await until('game.run.wave===2',9000);
  await evaluate(()=>game.hurt(ship,120,false));await until("game.phase==='end'");
  assert.ok(await evaluate(()=>stats.score>0&&stats.survival>0&&stats.achievements.includes('first')));
  await page.locator('[data-cmd=menu]').click();
  assert.equal((await evaluate(glState)).error,0);
  console.log('P0 browser suite passed',await evaluate(glState));
  if(!previewOnly) await extended(file);
  assert.deepEqual(errors,[]);
}

main().catch(async error=>{
  console.error(error);console.error('Browser errors',errors);
  if(page) console.error(await evaluate(()=>({phase:game?.phase,time:game?.run?.time,training:game?.run?.training,target:game?.run?.target?.title,
    lock:game?.run?.lock,kills:game?.run?.kills,actor:game?.actors?.map(a=>({title:a.title,p:a.p,hp:a.hp,state:a.state})),
    player:ship?.p,shot:game?.shots?.length,mission:game?.run?.currentMission?.data?.id})).catch(()=>null));
  process.exitCode=1;
}).finally(()=>browser?.close());
