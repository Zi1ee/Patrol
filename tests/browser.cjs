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
  if(config.mission) await page.locator('[data-cfg=mission]').selectOption(config.mission);
  if(config.count) await page.locator('[data-cfg=count]').selectOption(String(config.count));
  if(config.enemies) await page.locator('[data-cfg=enemies]').check();
  await page.locator('[data-cmd=launch]').click();
  await until("game.playing && game.run.config.mode==='"+mode+"'");
}
async function view(mode){
  await page.locator('[data-camera="'+mode+'"]').click();
  await until('cameraMode==='+mode+' && blendTime>=1 && (cameraMode!==2||cockpitOpacity>.94)');
}
async function center(){await page.mouse.move(720,447);}
function addErrorListeners(p){
  p.on('pageerror',error=>errors.push(error.stack||String(error)));
  p.on('console',message=>{if(message.type()==='error') errors.push(message.text());});
}
const glState=()=>({error:gl.getError(),renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),resolution:world.height,fps:Math.round(frameRate)});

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
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await snap('01-main-menu');
  await start('free');
  await center();
  await until('game.run.time>.35');
  await snap('03-chase');
  await view(0);await snap('02-overhead');
  await view(2);await snap('04-cockpit');
  await view(1);await center();
  await page.mouse.click(720,447);
  await until('ship.rollRemaining>0');
  await page.mouse.down({button:'left'});await until('ship.boost');
  await snap('08-afterburner');
  await page.mouse.down({button:'right'});
  await until('missiles.length>0 && game.run.reserve===15 && ship.boost');
  await snap('10-missile-launch');
  await page.mouse.up({button:'right'});await page.mouse.up({button:'left'});
  await until('engineSlots.every(x=>x===0)');
  await page.keyboard.down('g');await until('game.run.ammo<260');await page.keyboard.up('g');
  await page.keyboard.press('Escape');await until("game.phase==='paused'");
  const pauseTime=await evaluate(()=>game.run.time);
  await page.waitForTimeout(250);
  assert.equal(await evaluate(()=>game.run.time),pauseTime);
  await page.locator('[data-cmd=map]').click();await until("ui.view==='map'");
  assert.ok(await page.locator('#tactical-map').isVisible());
  await page.locator('[data-cmd=resume]').click();await until('game.playing');
  await start('dogfight',{count:2,difficulty:'easy'});
  await until("game.actors.length===2 && (game.run.events.SEARCH||0)>0");
  await page.keyboard.press('Tab');await until('Boolean(game.run.target)');
  await snap('09-dogfight');
  await evaluate(()=>{
    input.active=true;input.x=input.y=0;ship.pitch=0;ship.bank=0;
    const a=game.run.target;
    a.drone=true;a.speed=25;a.yaw=ship.yaw;a.p=add(ship.p,mul(frameAxes(ship.yaw,0,0).f,80));a.home=add(a.p,V(0,0,-70));a.hp=30;
  });
  await until('game.run.lockConfirmed',5000);
  await snap('12-radar-lock');
  await page.keyboard.press('f');
  await until('game.run.hits>0',6500);
  await until('game.run.kills===1');
  await snap('11-airburst');
  await evaluate(()=>game.hurt(ship,Math.max(1,ship.hp-32),false));await until('ship.hp<=32');
  await page.waitForTimeout(330);await snap('13-damage');
  await evaluate(()=>{for(const a of game.enemies()) game.hurt(a,200,true);});
  await until("game.phase==='end' && game.run.finish.won");await snap('15-victory');
  await page.locator('[data-cmd=restart]').click();
  await until('game.playing && game.run.kills===0 && game.run.ammo===260 && game.run.taken===0');
  await evaluate(()=>game.hurt(ship,120,false));
  await until("game.phase==='end' && !game.run.finish.won");await snap('16-defeat');
  await page.locator('[data-cmd=menu]').click();await until("game.phase==='menu'");
  await start('training');await page.keyboard.down('ArrowLeft');
  await until('game.run.training===1');await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Space');await until('game.run.training===2');
  await page.keyboard.down('Shift');await until('game.run.training>=3');await page.keyboard.up('Shift');
  await until('game.enemies().length===1');
  await center();
  await evaluate(()=>{
    const a=game.enemies()[0];a.p=add(ship.p,mul(frameAxes(ship.yaw,0,0).f,95));
    a.home=add(a.p,V(0,0,-40));a.yaw=ship.yaw;a.hp=30;
  });
  await page.keyboard.press('Tab');await until('game.run.training===4',6500);
  await page.keyboard.press('g');await page.keyboard.press('f');await until('game.run.training>=5');
  await until("game.phase==='end' && game.run.finish.won",7000);
  await start('survival',{difficulty:'easy'});
  await until('game.run.wave===1 && game.enemies().length>=2');
  await evaluate(()=>{for(const a of game.enemies())game.hurt(a,200,true);});
  await until('game.run.wave===2',9000);
  await evaluate(()=>game.hurt(ship,120,false));await until("game.phase==='end'");
  assert.ok(await evaluate(()=>stats.score>0&&stats.survival>0&&stats.achievements.includes('first')));
  await page.locator('[data-cmd=menu]').click();
  assert.equal((await evaluate(glState)).error,0);
  console.log('P0 browser suite passed',await evaluate(glState));
  assert.deepEqual(errors,[]);
}

main().catch(async error=>{
  console.error(error);console.error('Browser errors',errors);
  if(page) console.error(await evaluate(()=>({phase:game?.phase,time:game?.run?.time,training:game?.run?.training,target:game?.run?.target?.title,
    lock:game?.run?.lock,kills:game?.run?.kills,actor:game?.actors?.map(a=>({title:a.title,p:a.p,hp:a.hp,state:a.state})),
    player:ship?.p,shot:game?.shots?.length,mission:game?.run?.currentMission?.data?.id})).catch(()=>null));
  process.exitCode=1;
}).finally(()=>browser?.close());
